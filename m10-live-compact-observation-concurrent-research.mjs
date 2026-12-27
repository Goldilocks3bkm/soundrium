// Independent C research ledger. No capture control, D/G3 modification,
// geometry, WAV identities, or raw PCM persistence. Journal handle is borrowed
// and used read-only. Host schedules writes after raw ACK, not in capture loop.
// Current G2 full-prefix verify receipt is trusted from host for hot admission;
// actual frozen native slices + receipt anchors are independently re-read here.
// Cold recovery independently verifies G2 full chain and every C row. Neither
// proves physical recording truth or analyzer authenticity; numerical oracle
// remains a separate test. All storage caps are logical canonical byte budgets.
import {canonicalObservationData as canonical} from './m10-live-observation-store.mjs';
import {LIVE_JOURNAL_VERSION,MAX_EPOCH_SECONDS,expectedToken,sameToken} from './m10-live-journal.mjs';
import {liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {checkAbort} from './long-source-io.mjs';
import {LIVE_COMPACT_VERSION,validateLiveCompactWindow} from './m10-live-compact-analysis.mjs';
export const LIVE_COMPACT_STORE_VERSION='soundrium.live-compact-store.v2';
export const LIVE_COMPACT_STORE_DB='soundrium-live-compact-concurrent-research-v1';
export const MAX_COMPACT_ROW_BYTES=4096;
export const MAX_COMPACT_EPOCH_BYTES=MAX_COMPACT_ROW_BYTES*MAX_EPOCH_SECONDS;
export const MAX_COMPACT_PAGE_ROWS=32;
export const MAX_COMPACT_PAGE_BYTES=MAX_COMPACT_ROW_BYTES*(MAX_COMPACT_PAGE_ROWS+1);
const I=Number.isSafeInteger,nonneg=x=>I(x)&&x>=0,nat=x=>I(x)&&x>0;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const assert=(x,m)=>{if(!x)throw Error(m)},enc=new TextEncoder(),clone=structuredClone;
const equal=(a,b)=>canonical(a)===canonical(b);
const bytes=x=>enc.encode(canonical(x));
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const digest=(tag,x)=>sha(bytes([LIVE_COMPACT_STORE_VERSION,tag,x]));
const key=(s,e)=>{assert(id(s)&&id(e),'Invalid C identity');return [s,e]};
const g2Keys=['sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame','blockFrames','maxFrames','maxBytes','startedAt','originRoot'];
const select=(x,ks)=>Object.fromEntries(ks.map(k=>[k,clone(x[k])]));
const originOf=m=>{expectedToken(m);assert(hash(m.originRoot)&&m.blockFrames>=Math.ceil(m.sampleRate/32),'Unsupported C raw leaf density');return select(m,g2Keys)};
async function assertRawOriginHash(m){
 const value=[LIVE_JOURNAL_VERSION,'origin',m.sessionId,m.epoch,m.ordinal,m.sampleRate,m.channels,m.firstContextFrame,m.blockFrames,m.maxFrames,m.maxBytes,m.startedAt];
 assert(await sha(enc.encode(JSON.stringify(value)))===m.originRoot,'Corrupt native raw origin');
}
const rKeys=['root','revision','verifiedFrames','state','knownGap','unknownTail'];
function receiptFrom(m,r){
 const expectedGap=m.seal?.gapStart!=null?{contextStart:m.seal.gapStart,contextEnd:m.seal.gapEnd}:null;
 assert(r?.version===LIVE_JOURNAL_VERSION&&['sessionId','epoch','sampleRate','channels','firstContextFrame'].every(k=>r[k]===m[k])&&r.root===m.root&&r.revision===m.revision&&r.verifiedFrames===m.committedFrames&&r.endContextFrame===m.contextWatermark&&r.state===m.state&&r.unknownTail===(m.state!=='complete')&&equal(r.knownGap,expectedGap),'Missing or mismatched G2 verified receipt');
 return select(r,rKeys);
}
const metaFields=m=>{const {metadataDigest,...x}=m;return x};
const metaHash=m=>digest('head',metaFields(m));
const originPayload=m=>({rawOrigin:m.rawOrigin,rowVersion:m.rowVersion,maxRows:m.maxRows,maxBytes:m.maxBytes});
async function checkMeta(m){
 assert(m?.version===LIVE_COMPACT_STORE_VERSION&&id(m.rawOrigin?.sessionId)&&id(m.rawOrigin?.epoch)&&hash(m.rawOrigin?.originRoot)&&hash(m.originRoot)&&hash(m.root)&&hash(m.metadataDigest)&&typeof m.rowVersion==='string'&&m.rowVersion.length<=128&&nat(m.maxRows)&&m.maxRows<=MAX_EPOCH_SECONDS&&nat(m.maxBytes)&&m.maxBytes<=MAX_COMPACT_EPOCH_BYTES&&nonneg(m.count)&&m.count<=m.maxRows&&m.revision===m.count&&m.analyzedThroughFrame===m.count*m.rawOrigin.sampleRate&&m.analyzedThroughFrame<=m.rawOrigin.maxFrames&&nonneg(m.rowBytes)&&m.rowBytes<=m.maxBytes&&(m.count>0?m.rowBytes>0&&m.receipt!==null:m.rowBytes===0&&m.receipt===null&&m.root===m.originRoot),'Invalid C head');
 assert(await digest('origin',originPayload(m))===m.originRoot&&await metaHash(m)===m.metadataDigest,'C origin/head digest disagreement');
 return m;
}
export function expectedCompactToken(m){return {sessionId:m.rawOrigin.sessionId,epoch:m.rawOrigin.epoch,originRoot:m.originRoot,revision:m.revision,root:m.root,metadataDigest:m.metadataDigest,count:m.count,analyzedThroughFrame:m.analyzedThroughFrame}}
function exactToken(a,m){return equal(a,expectedCompactToken(m))}
// v2 lossless on-disk representation: scope already committed by the
// fixed epoch and record seq is omitted from the numeric row, not measured
// values. Public records expand the exact original G1 row; recordBytes
// measures the complete persisted representation (including itself).
const omitted=['sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','occurrenceId'];
function packNumeric(row){const out={...row};for(const k of omitted)delete out[k];return out}
function expandNumeric(m,r){
 assert(r.row&&omitted.every(k=>!Object.prototype.hasOwnProperty.call(r.row,k)),'Unexpected stored C scope field');
 const {sessionId,epoch,sampleRate,channels,firstContextFrame}=m.rawOrigin,startFrame=r.seq*sampleRate,endFrame=startFrame+sampleRate;
 const scope={sessionId,epoch,sampleRate,channels,firstContextFrame,startFrame,endFrame,contextStart:firstContextFrame+startFrame,contextEnd:firstContextFrame+endFrame};
 return {...r.row,...scope,occurrenceId:liveOccurrenceId(scope)}
}
const publicRecord=(m,r)=>({...r,row:expandNumeric(m,r)});
const recordKeys=['version','sessionId','epoch','seq','row','receipt','supportDigest','previousRoot','previousMetadataDigest','root','recordBytes'].sort();
const exactKeys=(x,keys)=>x&&Object.keys(x).sort().join('|')===keys.join('|');
const rowPayload=r=>{const {root,recordBytes,...x}=r;return x};
const rowSize=r=>bytes(r).byteLength;
const rowRoot=r=>digest('row',rowPayload(r));
const priorReceiptOK=(a,b)=>!a||(a.revision<=b.revision&&a.verifiedFrames<=b.verifiedFrames&&(a.revision===b.revision?equal(a,b):a.state==='open'));
// Re-read exact historical raw receipt anchor. All journal pages verify payload
// and adjacent links against the frozen actual snapshot. A later append does
// not change historical leaf roots. Sealed receipt can only be the actual seal.
async function verifyReceipt(journal,snapshot,r,signal){
 assert(hash(r?.root)&&nonneg(r.revision)&&nonneg(r.verifiedFrames)&&r.verifiedFrames<=snapshot.committedFrames&&r.revision<=snapshot.revision&&['open','complete','interrupted'].includes(r.state)&&r.unknownTail===(r.state!=='complete'),'Invalid C admission receipt');
 if(r.revision===snapshot.revision){
  assert(r.root===snapshot.root&&r.state===snapshot.state&&r.verifiedFrames===snapshot.committedFrames&&equal(r.knownGap,snapshot.seal?.gapStart!=null?{contextStart:snapshot.seal.gapStart,contextEnd:snapshot.seal.gapEnd}:null),'Conflicting G2 receipt');
 }else if(r.revision===0){assert(r.root===snapshot.originRoot&&r.verifiedFrames===0&&r.state==='open'&&r.knownGap===null,'Invalid G2 origin receipt');}
 else{
  assert(r.state==='open'&&r.knownGap===null&&r.revision<=snapshot.nextSeq,'Invalid historical raw state');
  const p=await journal.readPage(snapshot.sessionId,snapshot.epoch,{snapshot,cursorSeq:r.revision-1,limit:1});checkAbort(signal);
  const leaf=p.records[0];assert(p.verified==='payload-and-adjacent-links-only'&&p.prefixRoot===snapshot.root&&leaf?.seq===r.revision-1&&leaf.root===r.root&&leaf.endFrame===r.verifiedFrames,'Historical G2 receipt anchor mismatch');
 }
}
async function proveWindow(journal,snapshot,receipt,row,signal){
 const {startFrame:a,endFrame:b}=row,rate=snapshot.sampleRate,align=snapshot.channels*4;
 assert(row.sessionId===snapshot.sessionId&&row.epoch===snapshot.epoch&&row.sampleRate===rate&&row.channels===snapshot.channels&&row.firstContextFrame===snapshot.firstContextFrame&&nonneg(a)&&a%rate===0&&b===a+rate&&b<=receipt.verifiedFrames&&row.contextStart===snapshot.firstContextFrame+a&&row.contextEnd===snapshot.firstContextFrame+b&&row.occurrenceId===liveOccurrenceId(row)&&hash(row.pcmSha256),'C native complete-second scope mismatch');
 const raw=new Uint8Array(rate*align),slices=[];
 let cursor=Math.floor(a/snapshot.blockFrames),filled=a,previous=null;
 while(filled<b){
  checkAbort(signal);
  const p=await journal.readPage(snapshot.sessionId,snapshot.epoch,{snapshot,cursorSeq:cursor,limit:Math.min(32,Math.ceil((b-cursor*snapshot.blockFrames)/snapshot.blockFrames))});
  assert(p.verified==='payload-and-adjacent-links-only'&&p.prefixRoot===snapshot.root&&p.cursorSeq===cursor&&p.records.length>0&&p.records.length<=32,'Raw C page mismatch');
  for(const leaf of p.records){
   assert(leaf.seq===cursor++&&(previous===null||leaf.previousRoot===previous)&&leaf.startFrame<=filled&&leaf.endFrame>filled&&leaf.seq<=(receipt.state==='open'?receipt.revision-1:snapshot.nextSeq-1),'C raw slice outside admitted receipt or missing link');
   const end=Math.min(b,leaf.endFrame),offset=(filled-leaf.startFrame)*align,length=(end-filled)*align,payload=await leaf.payload.arrayBuffer();
   checkAbort(signal);assert(await sha(payload)===leaf.pcmSha256,'Raw C slice payload digest mismatch');
   raw.set(new Uint8Array(payload,offset,length),(filled-a)*align);
   slices.push([leaf.seq,leaf.previousRoot,leaf.root,leaf.pcmSha256,leaf.startFrame,leaf.endFrame,filled,end,offset,length]);previous=leaf.root;filled=end;
   if(filled===b)break;
  }
 }
 assert(await sha(raw)===row.pcmSha256,'C native PCM digest mismatch');checkAbort(signal);
 return digest('native-leaf-slices',[snapshot.originRoot,row.occurrenceId,row.pcmSha256,slices]);
}
const denyLegacy=x=>{
 if(x===null||typeof x!=='object')return;
 assert(!(x instanceof ArrayBuffer)&&!ArrayBuffer.isView(x)&&!(x instanceof Blob),'C raw payload forbidden');
 for(const [k,v] of Object.entries(x)){assert(!['sourceHash','numericOnly','bytes','pcm','payload','geometryAdmitted'].includes(k),'C legacy/raw/geometry field forbidden');denyLegacy(v)}
};

async function verifyHotSeal(m,previous){
 const s=m.seal,complete=m.state==='complete',interrupted=new Set(['known-gap','track-ended','track-muted','rate-change','channel-change','processor-error','context-state','hidden','pagehide','timeout','quota','backpressure','order-error','recovered-after-crash','user-stop-unconfirmed','storage-error','clock-gap']);
 assert(s&&s.kind===m.state&&s.previousRoot===previous&&s.root===m.root&&s.unknownTail===!complete&&nonneg(s.at),'Invalid raw seal metadata');
 assert(complete?['stopped','limit'].includes(s.reason)&&m.committedFrames>0&&s.finalFrameCount===m.committedFrames&&s.doneFirstContextFrame===m.firstContextFrame&&s.doneEndContextFrame===m.contextWatermark&&s.doneChannels===m.channels&&s.doneSampleRate===m.sampleRate&&(s.reason!=='limit'||m.committedFrames===m.maxFrames):interrupted.has(s.reason)&&[s.finalFrameCount,s.doneFirstContextFrame,s.doneEndContextFrame,s.doneChannels,s.doneSampleRate].every(x=>x===null),'Invalid raw seal evidence');
 assert(['known-gap','clock-gap'].includes(s.reason)?!complete&&s.gapStart===m.contextWatermark&&I(s.gapEnd)&&s.gapEnd>s.gapStart:s.gapStart===null&&s.gapEnd===null,'Invalid raw seal gap');
 const tuple=[LIVE_JOURNAL_VERSION,'seal',m.sessionId,m.epoch,previous,m.nextSeq,m.committedFrames,m.contextWatermark,s.kind,s.reason,s.at,s.finalFrameCount,s.doneFirstContextFrame,s.doneEndContextFrame,s.doneChannels,s.doneSampleRate,s.gapStart,s.gapEnd,s.unknownTail];
 assert(await sha(enc.encode(JSON.stringify(tuple)))===m.root,'Raw suffix seal hash mismatch');
}

// Same-realm capability; no raw/public JSON can mint T/L authority.
const hotStores=new WeakMap();
export async function acquireHotCompactPin(store,s,e,options={}){
 const f=hotStores.get(store);assert(f,'Foreign compact hot store authority');return f(s,e,options)
}
export function createLiveCompactObservationStore({journal,indexedDB=globalThis.indexedDB,name=LIVE_COMPACT_STORE_DB}={}){
 assert(journal&&['metadata','verify','readPage'].every(k=>typeof journal[k]==='function')&&indexedDB,'C store requires native journal + pinned row validator');
 const rowVersion=LIVE_COMPACT_VERSION;
 let opening=null,closed=false,busy=false,generation=0,authority=null;
 const admissionPins=new WeakMap();
 const invalidateHot=()=>{generation++;authority=null;trusted.clear()};
 const trusted=new Map(),trustKey=m=>JSON.stringify(key(m.rawOrigin.sessionId,m.rawOrigin.epoch)),remember=m=>trusted.set(trustKey(m),m.metadataDigest);
 function db(){
  assert(!closed,'C store closed');return opening??=new Promise((resolve,reject)=>{
   const q=indexedDB.open(name,1);let blocked=false;
   q.onupgradeneeded=()=>{q.result.createObjectStore('epochs',{keyPath:['rawOrigin.sessionId','rawOrigin.epoch']});q.result.createObjectStore('rows',{keyPath:['sessionId','epoch','seq']})};
   q.onerror=()=>{opening=null;reject(q.error)};q.onblocked=()=>{blocked=true;opening=null;reject(Error('C store blocked'))};
   q.onsuccess=()=>{if(closed||blocked){q.result.close();return}q.result.onversionchange=()=>{q.result.close();opening=null;invalidateHot()};resolve(q.result)};
  });
 }
 async function tx(stores,mode,work,signal){
  checkAbort(signal);const d=await db();checkAbort(signal);
  return new Promise((resolve,reject)=>{
   let t;try{t=d.transaction(stores,mode,{durability:'strict'})}catch{t=d.transaction(stores,mode)}
   let output,problem;const fail=e=>{problem??=e;try{t.abort()}catch{}};
   const abort=()=>{const e=Error('C transaction aborted');e.name='AbortError';fail(e)};
   const cleanup=()=>signal?.removeEventListener('abort',abort);
   t.onabort=()=>{cleanup();reject(problem??t.error??Error('C transaction failed'))};t.oncomplete=()=>{cleanup();resolve(output)};
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return}
   const s=n=>t.objectStore(n),get=(n,k,cb)=>{const r=s(n).get(k);r.onsuccess=()=>{try{cb(r.result)}catch(e){fail(e)}}};
   try{work({s,get,result:x=>output=x,durability:t.durability??'unknown'})}catch(e){fail(e)}
  });
 }
 async function exclusive(f){assert(!busy,'C backpressure: await prior operation');busy=true;try{return await f()}finally{busy=false}}
 async function metadata(s,e,{signal}={}){const m=await tx(['epochs'],'readonly',({get,result})=>get('epochs',key(s,e),x=>result(x??null)),signal);return m?checkMeta(m):null}
 async function rawMeta(s,e,origin,signal){checkAbort(signal);const m=await journal.metadata(s,e);assert(m&&equal(originOf(m),origin),'Foreign or changed G2 C origin');await assertRawOriginHash(m);return m}
 async function startEpoch(s,e,{maxRows=MAX_EPOCH_SECONDS,maxBytes=MAX_COMPACT_EPOCH_BYTES,signal}={}){
  return exclusive(async()=>{
   const raw=await journal.metadata(...key(s,e));assert(raw,'C requires existing G2 epoch');const rawOrigin=originOf(raw);await assertRawOriginHash(raw);
   assert(nat(maxRows)&&maxRows<=MAX_EPOCH_SECONDS&&nat(maxBytes)&&maxBytes<=MAX_COMPACT_EPOCH_BYTES,'Invalid C capacity');
   const m={version:LIVE_COMPACT_STORE_VERSION,rawOrigin,rowVersion,maxRows,maxBytes,originRoot:null,root:null,count:0,revision:0,analyzedThroughFrame:0,rowBytes:0,receipt:null,metadataDigest:null};
   m.originRoot=m.root=await digest('origin',originPayload(m));m.metadataDigest=await metaHash(m);
   const out=await tx(['epochs'],'readwrite',({s:store,get,result,durability})=>get('epochs',key(s,e),old=>{
    if(old){assert(old.originRoot===m.originRoot,'C origin already registered with different config');result({meta:old,replayed:true,durability:'prior-commit'});return}
    store('epochs').add(m);result({meta:m,replayed:false,durability})
   }),signal);
   await checkMeta(out.meta);if(!out.replayed)remember(out.meta);return out
  })
 }
 async function checkNumeric(row){denyLegacy(row);assert(row.version===rowVersion,'C row measurement version mismatch');assert(bytes(row).byteLength<=MAX_COMPACT_ROW_BYTES,'C numeric row cap');await validateLiveCompactWindow(clone(row));}
 async function validateRecord(m,r,signal){
  assert(exactKeys(r,recordKeys)&&r.version===LIVE_COMPACT_STORE_VERSION&&r.sessionId===m.rawOrigin.sessionId&&r.epoch===m.rawOrigin.epoch&&nonneg(r.seq)&&r.seq<m.count&&hash(r.root)&&hash(r.previousRoot)&&hash(r.previousMetadataDigest)&&hash(r.supportDigest)&&nat(r.recordBytes)&&r.recordBytes<=MAX_COMPACT_ROW_BYTES&&r.recordBytes===rowSize(r)&&await rowRoot(r)===r.root,'Corrupt C row or digest/cap');
  const expanded=publicRecord(m,r);await checkNumeric(expanded.row);checkAbort(signal);return expanded
 }
 const getRecord=(k,seq,signal)=>tx(['rows'],'readonly',({get,result})=>get('rows',[...k,seq],x=>result(x??null)),signal);
 async function appendInternal(expect,input,{verifiedSnapshot,verifiedReceipt,signal,hotGeneration=null}={}){
  expect=clone(expect);const row=clone(input);verifiedSnapshot=clone(verifiedSnapshot);verifiedReceipt=clone(verifiedReceipt);
  return exclusive(async()=>{
   const k=key(expect.sessionId,expect.epoch),m=await metadata(...k,{signal});assert(m&&m.rowVersion===rowVersion,'Unknown C epoch/version');
   if(hotGeneration!==null)assert(authority&&generation===hotGeneration&&exactToken(expectedCompactToken(authority.meta),m)&&exactToken(expect,m)&&verifiedSnapshot.revision<=authority.raw.revision,'Hot C authority moved; cold verify required');
   assert(expect.originRoot===m.originRoot,'Foreign C token');await checkNumeric(row);
   const native=await rawMeta(...k,m.rawOrigin,signal);
   assert(equal(originOf(verifiedSnapshot),m.rawOrigin)&&verifiedSnapshot.revision<=native.revision&&verifiedSnapshot.committedFrames<=native.committedFrames,'Foreign/future G2 snapshot');
   const receipt=receiptFrom(verifiedSnapshot,verifiedReceipt);await verifyReceipt(journal,native,receipt,signal);
   const supportDigest=await proveWindow(journal,hotGeneration===null?native:verifiedSnapshot,receipt,row,signal),seq=row.startFrame/m.rawOrigin.sampleRate;
   const replay=async(old,head)=>{
    const expanded=await validateRecord(head,old,signal);
    assert(equal(expanded.row,row)&&equal(old.receipt,receipt)&&old.supportDigest===supportDigest&&expect.revision===seq&&expect.count===seq&&expect.analyzedThroughFrame===row.startFrame&&expect.root===old.previousRoot&&expect.metadataDigest===old.previousMetadataDigest,'Conflicting C retry; exact original token and receipt required');
    return {meta:head,record:expanded,recordBytesBasis:'persisted-v2-canonical',replayed:true,durability:'prior-commit'}
   };
   if(seq<m.count)return replay(await getRecord(k,seq,signal),m);
   assert(seq===m.count&&exactToken(expect,m)&&priorReceiptOK(m.receipt,receipt),'Stale C writer, receipt regression or gap');
   assert(trusted.get(trustKey(m))===m.metadataDigest,'Cold C writer; verify before append');
   const record={version:LIVE_COMPACT_STORE_VERSION,sessionId:k[0],epoch:k[1],seq,row:packNumeric(row),receipt,supportDigest,previousRoot:m.root,previousMetadataDigest:m.metadataDigest,root:null,recordBytes:0};
   record.root=await rowRoot(record);for(let i=0;i<8&&record.recordBytes!==rowSize(record);i++)record.recordBytes=rowSize(record);
   assert(record.recordBytes<=MAX_COMPACT_ROW_BYTES&&m.count<m.maxRows&&m.rowBytes+record.recordBytes<=m.maxBytes,'C capacity held; G2 remains preserved');
   const next={...m,root:record.root,count:m.count+1,revision:m.revision+1,analyzedThroughFrame:row.endFrame,rowBytes:m.rowBytes+record.recordBytes,receipt};next.metadataDigest=await metaHash(next);checkAbort(signal);
   const out=await tx(['epochs','rows'],'readwrite',({s,get,result,durability})=>get('epochs',k,head=>{
    get('rows',[...k,seq],old=>{
     if(old){assert(head.count>seq,'Orphan C row');result({meta:head,old});return}
     assert(exactToken(expect,head),'Stale C transaction');s('rows').add(record);s('epochs').put(next);result({meta:next,record:publicRecord(next,record),recordBytesBasis:'persisted-v2-canonical',replayed:false,durability})
    })
   }),signal);
   await checkMeta(out.meta);if(out.old)return replay(out.old,out.meta);remember(out.meta);
   if(hotGeneration!==null){assert(authority&&generation===hotGeneration&&equal(out.meta,next)&&!out.replayed&&out.record.root===record.root&&out.record.previousRoot===m.root&&out.record.previousMetadataDigest===m.metadataDigest&&out.record.supportDigest===supportDigest,'Unknown hot C ACK');authority={...authority,meta:clone(next),freshAcks:authority.freshAcks+1}}
   return out
  })
 }
 async function readPage(s,e,{cursorSeq=0,limit=MAX_COMPACT_PAGE_ROWS,snapshot=null,signal}={}){
  const k=key(s,e),cur=await metadata(...k,{signal});assert(cur,'Unknown C epoch');const m=snapshot?await checkMeta(clone(snapshot)):cur;
  assert(m.rawOrigin.sessionId===s&&m.rawOrigin.epoch===e&&m.originRoot===cur.originRoot&&m.count<=cur.count&&(m.count!==cur.count||exactToken(expectedCompactToken(m),cur))&&nonneg(cursorSeq)&&cursorSeq<=m.count&&nat(limit)&&limit<=MAX_COMPACT_PAGE_ROWS,'Invalid C page/snapshot');
  const end=Math.min(m.count,cursorSeq+limit);
  const stored=await tx(['rows'],'readonly',({get,result})=>{
   let seq=Math.max(0,cursorSeq-1);const out=[];
   const next=()=>{if(seq>=end){result(out);return}get('rows',[...k,seq++],r=>{assert(r,'Missing C row');out.push(r);next()})};next()
  },signal);
  let prev=m.originRoot,records=stored,anchor=null;
  if(cursorSeq){anchor=await validateRecord(m,stored[0],signal);assert(anchor.seq===cursorSeq-1,'C anchor seq mismatch');prev=anchor.root;records=stored.slice(1)}
  let seq=cursorSeq;
  for(let i=0;i<records.length;i++){const r=records[i]=await validateRecord(m,records[i],signal);assert(r.seq===seq++&&r.previousRoot===prev,'Broken C adjacent chain');prev=r.root}
  assert(seq===end&&(end!==m.count||prev===m.root)&&stored.reduce((n,r)=>n+r.recordBytes,0)<=MAX_COMPACT_PAGE_BYTES,'C page boundary/cap mismatch');
  return {records,anchor,cursorSeq,nextCursor:end<m.count?end:null,lastRoot:prev,prefixRoot:m.root,prefixRevision:m.revision,recordBytesBasis:'persisted-v2-canonical',verified:'local row digests and adjacent chain only'}
 }
 async function verify(s,e,{signal,onProgress=()=>{}}={}){
  invalidateHot();const generationAtStart=generation;
  return exclusive(async()=>{
   const k=key(s,e),m=await metadata(...k,{signal});assert(m&&m.rowVersion===rowVersion,'Unknown C epoch/version');trusted.delete(trustKey(m));
   const native=await rawMeta(...k,m.rawOrigin,signal);
   const proof=await journal.verify(...k,{snapshot:native,onProgress:()=>checkAbort(signal)});receiptFrom(native,proof);
   let seq=0,prev=m.originRoot,total=0,lastReceipt=null;
   let head={...m,root:m.originRoot,count:0,revision:0,analyzedThroughFrame:0,rowBytes:0,receipt:null};head.metadataDigest=await metaHash(head);
   do {
    const p=await readPage(...k,{cursorSeq:seq,snapshot:m,signal});
    for(const r of p.records){
     checkAbort(signal);assert(r.seq===seq&&r.previousRoot===prev&&r.previousMetadataDigest===head.metadataDigest&&priorReceiptOK(lastReceipt,r.receipt),'C historical chain/receipt conflict');
     if(!lastReceipt||!equal(lastReceipt,r.receipt))await verifyReceipt(journal,native,r.receipt,signal);
     assert(await proveWindow(journal,native,r.receipt,r.row,signal)===r.supportDigest,'C G2 support digest mismatch');
     seq++;prev=r.root;total+=r.recordBytes;lastReceipt=r.receipt;
     head={...head,root:prev,count:seq,revision:seq,rowBytes:total,analyzedThroughFrame:r.row.endFrame,receipt:lastReceipt};head.metadataDigest=await metaHash(head)
    }
    await onProgress({rows:seq,totalRows:m.count,analyzedThroughFrame:head.analyzedThroughFrame});if(p.nextCursor===null)break
   }while(seq<m.count);
   assert(seq===m.count&&equal(head,m),'C replay head mismatch');
   const current=await metadata(...k,{signal}),rawNow=await rawMeta(...k,m.rawOrigin,signal);
   assert(exactToken(expectedCompactToken(m),current),'C head changed; cold verify retry required');
   const lookaheadLeaves=await proveRawExtension(s,e,native,rawNow,signal);await verifyReceipt(journal,rawNow,receiptFrom(native,proof),signal);
   const finalC=await metadata(...k,{signal});assert(generation===generationAtStart&&exactToken(expectedCompactToken(m),finalC),'C head/generation moved during cold lookahead');
   remember(m);authority={meta:clone(m),raw:clone(native),rawReport:clone(proof),lookahead:clone(rawNow),freshAcks:0,rawSuffixLeaves:lookaheadLeaves,lookaheadLeaves,coldRows:seq,coldRawLeaves:native.nextSeq};return {meta:m,verifiedRawReceipt:proof,verifiedRows:seq,verifiedCBytes:total,locallyVerified:true,numericAuthenticityVerified:false}
  })
 }
 // Verify an actual fixed raw extension. Never chase a moving writer head.
 async function proveRawExtension(s,e,old,native,signal){
  assert(equal(originOf(old),originOf(native))&&native.nextSeq>=old.nextSeq&&native.committedFrames>=old.committedFrames&&native.revision>=old.revision,'Raw rollback or lineage change');
  if(sameToken(expectedToken(native),expectedToken(old))){assert(equal(native,old),'Same token changed metadata');return 0}
  assert(old.state==='open'&&native.revision>old.revision,'Raw state changed incompatibly');
  let seq=old.nextSeq,frame=old.committedFrames,previous=old.root,readLeaves=0;
  while(seq<native.nextSeq){
   checkAbort(signal);const page=await journal.readPage(s,e,{snapshot:native,cursorSeq:seq,limit:32});
   assert(page.verified==='payload-and-adjacent-links-only'&&page.prefixRoot===native.root&&page.cursorSeq===seq&&page.records.length>0,'Raw suffix page invalid');
   for(const r of page.records){assert(r.seq===seq&&r.startFrame===frame&&r.contextStart===native.firstContextFrame+frame&&r.previousRoot===previous,'Raw suffix not linked to prior trusted root');seq++;frame=r.endFrame;previous=r.root;readLeaves++}
   assert(page.lastLeafRoot===previous&&page.nextCursor===(seq<native.nextSeq?seq:null),'Raw suffix page discontinuity');
  }
  assert(seq===native.nextSeq&&frame===native.committedFrames&&native.contextWatermark===native.firstContextFrame+frame,'Raw suffix end mismatch');
  if(native.state==='open')assert(native.root===previous,'Raw suffix root mismatch');else await verifyHotSeal(native,previous);
  return readLeaves;
 }
 function reportFor(native){const report={version:LIVE_JOURNAL_VERSION,sessionId:native.sessionId,epoch:native.epoch,state:native.state,sampleRate:native.sampleRate,channels:native.channels,root:native.root,revision:native.revision,verifiedFrames:native.committedFrames,firstContextFrame:native.firstContextFrame,endContextFrame:native.contextWatermark,unknownTail:native.state!=='complete',knownGap:native.seal?.gapStart!=null?{contextStart:native.seal.gapStart,contextEnd:native.seal.gapEnd}:null,basis:'actual cold seed + verified native suffix chain (research; fixed pin, not full current rescan)'};receiptFrom(native,report);return report}
 function issueAdmission(snapshot,report,readLeaves){const admission=Object.freeze({});admissionPins.set(admission,{generation,snapshot:clone(snapshot),report:clone(report)});return {snapshot:clone(snapshot),report:clone(report),readLeaves,admission}}
 async function advanceRaw(s,e,{signal}={}){
  return exclusive(async()=>{
   assert(authority&&authority.meta.rawOrigin.sessionId===s&&authority.meta.rawOrigin.epoch===e,'Cold C authority required');
   const a=authority,g=generation,k=key(s,e),m=await metadata(...k,{signal});assert(exactToken(expectedCompactToken(a.meta),m),'Other C writer; cold verify required');
   const native=await rawMeta(...k,m.rawOrigin,signal),old=a.lookahead??a.raw;
   const readLeaves=await proveRawExtension(s,e,old,native,signal);
   // Verify one later frozen head, if any. This is lookahead evidence only:
   // the admission snapshot remains the first pinned head. If the writer has
   // progressed again it will be read on the next request; no chase loop.
   const rawNow=await rawMeta(...k,m.rawOrigin,signal),lookaheadLeaves=await proveRawExtension(s,e,native,rawNow,signal);
   const current=await metadata(...k,{signal});checkAbort(signal);
   assert(generation===g&&authority===a&&exactToken(expectedCompactToken(m),current),'Concurrent C head during raw pin; cold verify required');
   // Re-read exact historical receipt anchor against the newer observed head.
   // No newer raw frames become C admission support until a later pin.
   const report=reportFor(native);await verifyReceipt(journal,rawNow,receiptFrom(native,report),signal);
   const finalC=await metadata(...k,{signal});assert(generation===g&&authority===a&&exactToken(expectedCompactToken(m),finalC),'Hot generation or C head invalidated');
   authority={...a,raw:clone(native),rawReport:report,lookahead:clone(rawNow),rawSuffixLeaves:a.rawSuffixLeaves+readLeaves+lookaheadLeaves,lookaheadLeaves:(a.lookaheadLeaves??0)+lookaheadLeaves};
   return issueAdmission(native,report,readLeaves+lookaheadLeaves)
  })
 }
 async function prepareHot(s,e,options={}){try{return await advanceRaw(s,e,options)}catch(e){invalidateHot();throw e}}
 async function appendHot(expect,input,{signal,admission}={}){
  try{assert(authority,'Cold C authority required');const a=authority,g=generation,p=admissionPins.get(admission);
   assert(p&&p.generation===g&&p.snapshot.sessionId===a.raw.sessionId&&p.snapshot.epoch===a.raw.epoch&&p.snapshot.revision<=a.raw.revision,'Foreign/expired fixed raw admission pin');
   const out=await appendInternal(expect,input,{verifiedSnapshot:p.snapshot,verifiedReceipt:p.report,signal,hotGeneration:g});assert(!out.replayed,'Replayed C ACK cannot advance hot authority');return out
  }catch(e){invalidateHot();throw e}
 }
 async function append(expect,input,options={}){generation++;authority=null;try{return await appendInternal(expect,input,options)}catch(e){invalidateHot();throw e}}
 async function pinForBlocks(s,e,{signal}={}){
  try{
   const m=await metadata(s,e,{signal});assert(m,'Unknown C epoch');let mode='hot-raw-suffix-and-c-ack';
   if(!authority){await verify(s,e,{signal});mode='cold-full'}
   else{assert(exactToken(expectedCompactToken(authority.meta),m),'Other C writer; cold verify required');await prepareHot(s,e,{signal});}
   const a=authority,g=generation;assert(a&&a.meta.rawOrigin.sessionId===s&&a.meta.rawOrigin.epoch===e,'Invalid hot pin identity');
   const proof={meta:clone(a.meta),verifiedRawReceipt:clone(a.rawReport),verifiedRows:a.meta.count,verifiedCBytes:a.meta.rowBytes,locallyVerified:true,numericAuthenticityVerified:false};
   const guard=()=>assert(!closed&&generation===g&&authority&&authority.meta.originRoot===a.meta.originRoot,'Hot pin invalidated; cold verify required');
   const checkHead=async()=>{guard();const current=await metadata(s,e,{signal});guard();if(!exactToken(expectedCompactToken(authority.meta),current)){invalidateHot();throw Error('Other C writer changed head; cold verify required')}};
   return {proof,mode,guard,checkHead,generation:g,metrics:{freshAcks:a.freshAcks,rawSuffixLeaves:a.rawSuffixLeaves,coldRows:a.coldRows,coldRawLeaves:a.coldRawLeaves,lookaheadLeaves:a.lookaheadLeaves??0}}
  }catch(e){invalidateHot();throw e}
 }
 async function close(){closed=true;invalidateHot();(await opening?.catch(()=>null))?.close();opening=null}
 const api={startEpoch,metadata,append,appendHot,prepareHot,invalidateHot,readPage,verify,close,get writeInFlight(){return busy}};hotStores.set(api,pinForBlocks);return api
}
