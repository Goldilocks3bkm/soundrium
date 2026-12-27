// M10 G3 private live prefix verifier. No journal mutation, world adoption or
// source IO besides the bound journal's metadata/verify/readPage methods.
// A capability is process-local: restart/recovery must cold-verify again.
// Trust boundary: this verifies forward extension of a previously verified
// prefix, using the genuine G2 journal's readPage payload/leaf-hash checks.
// It cannot detect retrospective corruption behind the preceding page anchor;
// offline export/recovery must still perform a complete cold verification.
import {LIVE_JOURNAL_VERSION,MAX_BLOCK_BYTES,MAX_PAGE_BYTES,MAX_PAGE_RECORDS,expectedToken,sameToken} from './m10-live-journal.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_PREFIX_VERIFIER_VERSION='soundrium.live-prefix-verifier.v1';
const assert=(v,m)=>{if(!v)throw Error(m)};
const int=Number.isSafeInteger,nonneg=x=>int(x)&&x>=0;
const hash=/^[a-f0-9]{64}$/;
const id=/^[A-Za-z0-9_-]{1,100}$/;
const interrupted=new Set(['known-gap','track-ended','track-muted','rate-change','channel-change','processor-error','context-state','hidden','pagehide','timeout','quota','backpressure','order-error','recovered-after-crash','user-stop-unconfirmed','storage-error','clock-gap']);
const identityKeys=['version','sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame','blockFrames','maxFrames','maxBytes','startedAt','originRoot'];
const sealKeys=['kind','reason','at','finalFrameCount','doneFirstContextFrame','doneEndContextFrame','doneChannels','doneSampleRate','gapStart','gapEnd','unknownTail','previousRoot','root'];
const compare=(a,b,keys)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const sameIdentity=(a,b)=>compare(a,b,identityKeys);
const sameSnapshot=(a,b)=>sameIdentity(a,b)&&sameToken(expectedToken(a),expectedToken(b))&&a.terminalLeaf===b.terminalLeaf&&(a.seal===null&&b.seal===null||compare(a.seal,b.seal,sealKeys));
const digest=async tuple=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(tuple)))),x=>x.toString(16).padStart(2,'0')).join('');
const originTuple=m=>[LIVE_JOURNAL_VERSION,'origin',m.sessionId,m.epoch,m.ordinal,m.sampleRate,m.channels,m.firstContextFrame,m.blockFrames,m.maxFrames,m.maxBytes,m.startedAt];
const sealTuple=(m,s)=>[LIVE_JOURNAL_VERSION,'seal',m.sessionId,m.epoch,s.previousRoot,m.nextSeq,m.committedFrames,m.contextWatermark,s.kind,s.reason,s.at,s.finalFrameCount,s.doneFirstContextFrame,s.doneEndContextFrame,s.doneChannels,s.doneSampleRate,s.gapStart,s.gapEnd,s.unknownTail];
const leafRoot=m=>m.seal?.previousRoot??m.root;
const freezeSnapshot=m=>Object.freeze({...m,seal:m.seal===null?null:Object.freeze({...m.seal})});
const report=m=>Object.freeze({version:LIVE_JOURNAL_VERSION,sessionId:m.sessionId,epoch:m.epoch,state:m.state,sampleRate:m.sampleRate,channels:m.channels,root:m.root,revision:m.revision,verifiedFrames:m.committedFrames,firstContextFrame:m.firstContextFrame,endContextFrame:m.contextWatermark,unknownTail:m.state!=='complete',knownGap:m.seal?.gapStart!=null?Object.freeze({contextStart:m.seal.gapStart,contextEnd:m.seal.gapEnd}):null,basis:'WebAudio context PCM, transaction-committed contiguous prefix (not hardware clock / not storage guarantee)'});
function assertReport(r,m){
 const made=report(m);
 assert(compare(r,made,Object.keys(made).filter(k=>k!=='knownGap'))&&(r.knownGap===null&&made.knownGap===null||compare(r.knownGap,made.knownGap,['contextStart','contextEnd'])),'Cold verification report mismatch');
}
async function checkSeal(m,prev){
 if(m.state==='open'){assert(m.seal===null&&m.root===prev,'Prefix root mismatch');return;}
 const s=m.seal,complete=m.state==='complete';
 assert(s&&s.kind===m.state&&s.previousRoot===prev&&s.root===m.root&&s.unknownTail===!complete&&nonneg(s.at),'Invalid seal identity');
 if(complete)assert(['stopped','limit'].includes(s.reason)&&m.committedFrames>0&&s.finalFrameCount===m.committedFrames&&s.doneFirstContextFrame===m.firstContextFrame&&s.doneEndContextFrame===m.contextWatermark&&s.doneChannels===m.channels&&s.doneSampleRate===m.sampleRate&&(s.reason!=='limit'||m.committedFrames===m.maxFrames),'Invalid complete seal evidence');
 else assert(interrupted.has(s.reason)&&[s.finalFrameCount,s.doneFirstContextFrame,s.doneEndContextFrame,s.doneChannels,s.doneSampleRate].every(x=>x===null),'Invalid interrupted seal evidence');
 assert(['known-gap','clock-gap'].includes(s.reason)?!complete&&s.gapStart===m.contextWatermark&&int(s.gapEnd)&&s.gapEnd>s.gapStart:s.gapStart===null&&s.gapEnd===null,'Invalid seal gap');
 assert(await digest(sealTuple(m,s))===s.root,'Corrupt seal hash');
}
function checkRecord(m,r){
 const frames=r.endFrame-r.startFrame;
 assert(r.version===LIVE_JOURNAL_VERSION&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&nonneg(r.seq)&&r.seq<m.nextSeq&&r.startFrame===r.seq*m.blockFrames&&int(frames)&&frames>0&&frames<=m.blockFrames&&r.endFrame<=m.committedFrames&&r.contextStart===m.firstContextFrame+r.startFrame&&r.contextEnd===m.firstContextFrame+r.endFrame&&r.sampleRate===m.sampleRate&&r.channels===m.channels&&typeof r.terminal==='boolean'&&(r.terminal?r.seq===m.nextSeq-1&&m.terminalLeaf:frames===m.blockFrames&&!(r.seq===m.nextSeq-1&&m.terminalLeaf))&&r.payload instanceof Blob&&r.payload.size===frames*m.channels*4&&r.payload.size<=MAX_BLOCK_BYTES&&hash.test(r.root)&&hash.test(r.previousRoot)&&hash.test(r.pcmSha256),'Invalid suffix support');
}
// journal must be the genuine G2 journal or a trusted transport to it. Its
// readPage method is responsible for cryptographic payload and leaf checks.
// No receipt can be imported/deserialized. Only exact object identity returned
// from this verifier is accepted in advance()/snapshotFor(). A forward read is
// bounded by page size and rereads <= one preceding anchor per page.
export function createLivePrefixVerifier(journal,{sessionId,epoch}={}){
 assert(journal&&['metadata','verify','readPage'].every(k=>typeof journal[k]==='function')&&typeof sessionId==='string'&&id.test(sessionId)&&typeof epoch==='string'&&id.test(epoch),'Live journal and epoch required');
 let latest=null,latestSnapshot=null,busy=false;
 const ownReceipt=r=>{assert(latest!==null&&r===latest,'Stale or unverified prefix receipt');return latestSnapshot;};
 const finish=m=>{latestSnapshot=freezeSnapshot(m);latest=report(latestSnapshot);return latest;};
 async function captureSnapshot(expectedSnapshot,signal){
  checkAbort(signal);const requested=expectedSnapshot==null?null:structuredClone(expectedSnapshot);
  const m=structuredClone(await journal.metadata(sessionId,epoch));checkAbort(signal);
  expectedToken(m);assert(m.sessionId===sessionId&&m.epoch===epoch,'Wrong journal epoch');
  if(requested!==null)assert(sameSnapshot(m,requested),'Stale or foreign requested snapshot');
  return m;
 }
 async function cold({expectedSnapshot=null,signal,onProgress=()=>{}}={}){
  assert(!busy&&latest===null,'Cold verification already initialized/in progress');busy=true;
  try{
   const m=await captureSnapshot(expectedSnapshot,signal);
   const r=await journal.verify(sessionId,epoch,{snapshot:m,onProgress:async p=>{checkAbort(signal);await onProgress({...p,stage:'cold'});checkAbort(signal)}});checkAbort(signal);
   assertReport(r,m);assert(await digest(originTuple(m))===m.originRoot,'Corrupt origin');
   // Full journal.verify has checked the leaf chain; also make stop/gap
   // contract explicit here. No trusting an arbitrary caller's receipt.
   await checkSeal(m,leafRoot(m));checkAbort(signal);return finish(m);
  }finally{busy=false;}
 }
 // Progress is provisional until advance resolves; it must not trigger an
 // observation/world commit and does not itself grant a receipt.
 async function advance(prior,{expectedSnapshot=null,signal,onProgress=()=>{},limit=MAX_PAGE_RECORDS}={}){
  assert(!busy&&int(limit)&&limit>=1&&limit<=MAX_PAGE_RECORDS,'Invalid or concurrent prefix advance');
  const old=ownReceipt(prior);busy=true;
  try{
   const m=await captureSnapshot(expectedSnapshot,signal);
   assert(sameIdentity(m,old)&&m.revision>=old.revision&&m.nextSeq>=old.nextSeq&&m.committedFrames>=old.committedFrames,'Foreign or rolled-back durable prefix');
   if(old.state!=='open'||m.revision===old.revision){assert(sameSnapshot(m,old),'Divergent or closed durable prefix');return prior;}
   assert(!old.terminalLeaf||m.nextSeq===old.nextSeq,'Terminal PCM cannot be extended');
   assert(m.nextSeq>old.nextSeq||m.state!=='open','Missing extension');
   let cursor=old.nextSeq,prev=leafRoot(old),frames=old.committedFrames;
   // Even a seal-only extension reads the final old anchor; readPage proves
   // that it still agrees with the prior verified leaf root. No older scan.
   do{
    checkAbort(signal);const p=await journal.readPage(sessionId,epoch,{snapshot:m,cursorSeq:cursor,limit});checkAbort(signal);
    assert(p?.verified==='payload-and-adjacent-links-only'&&p.prefixRoot===m.root&&p.cursorSeq===cursor&&Array.isArray(p.records)&&p.records.length<=limit&&p.records.length<=MAX_PAGE_RECORDS&&(p.records.length||cursor===m.nextSeq)&&p.records.reduce((n,r)=>n+(r.payload instanceof Blob?r.payload.size:Infinity),0)<=MAX_PAGE_BYTES,'Unverified/oversized suffix page');
    for(const r of p.records){checkRecord(m,r);assert(r.seq===cursor&&r.startFrame===frames&&r.previousRoot===prev,'Broken suffix continuity');cursor++;frames=r.endFrame;prev=r.root;}
    assert(p.lastLeafRoot===prev&&p.nextCursor===(cursor<m.nextSeq?cursor:null),'Broken suffix cursor/root');
    await onProgress({stage:'suffix',verifiedRecords:cursor-old.nextSeq,totalRecords:m.nextSeq-old.nextSeq,verifiedFrames:frames-old.committedFrames,fromSeq:old.nextSeq});checkAbort(signal);
    if(p.nextCursor===null)break;
   }while(cursor<m.nextSeq);
   assert(cursor===m.nextSeq&&frames===m.committedFrames&&prev===leafRoot(m),'Incomplete durable suffix');
   await checkSeal(m,prev);checkAbort(signal);return finish(m);
  }finally{busy=false;}
 }
 function snapshotFor(receipt){return ownReceipt(receipt);}
 return Object.freeze({cold,advance,snapshotFor,get current(){return latest},get busy(){return busy}});
}
