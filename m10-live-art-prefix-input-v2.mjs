// Research-only v2 trusted canonical-ref interface. Verification math is identical to v1.
// Research-only verified append transport. The Worker retains its own
// observation prefix independently of visual art commit. The authoritative
// G2 receipt must already be verified by the trusted live supervisor: this
// verifies stored feature bytes/chain, not microphone authenticity.
import {canonicalObservationData,expectedObservationToken,LIVE_OBSERVATION_STORE_VERSION,MAX_OBSERVATION_RECORD_BYTES,MAX_OBSERVATION_PAGE_BYTES,MAX_OBSERVATION_PAGE_ROWS} from './m10-live-observation-store.mjs';
import {createLiveObservationPlan} from './m10-live-observation-plan.mjs';
import {liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {projectLiveArtSlim} from './m10-live-art-slim-projection.mjs';
const assert=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>canonicalObservationData(a)===canonicalObservationData(b),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),encoder=new TextEncoder(),copy=structuredClone;
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const hashData=x=>digest(encoder.encode(canonicalObservationData(x)));
const scope=['sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame'];
const rootTuple=r=>[LIVE_OBSERVATION_STORE_VERSION,'observation',r.sessionId,r.epoch,r.startFrame,r.endFrame,r.occurrenceId,r.pcmSha256,r.observationSha256,r.observationBytes,r.verification,r.previousRoot];
const originTuple=m=>[LIVE_OBSERVATION_STORE_VERSION,'origin',m.sessionId,m.epoch,m.ordinal,m.sampleRate,m.channels,m.firstContextFrame,m.measurementVersion,m.observerVersion,m.measurementDomain,m.maxObservations,m.maxObservationBytes,m.validationVersion,m.observationVersion];
const RECORD_FIELDS=['version','sessionId','epoch','startFrame','endFrame','occurrenceId','pcmSha256','observation','observationSha256','observationBytes','verification','previousRoot','root'].sort();
const freezeData=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))freezeData(v);Object.freeze(x);}return x;};
const receiptAdvance=(d,old,next)=>{
 const p=createLiveObservationPlan({epochs:[d],maxObservations:1});
 if(old)p.advanceVerifiedPrefix(old);
 if(next)p.advanceVerifiedPrefix(next);else assert(!old,'Missing prior G2 receipt');
 if(next)assert(same(p.snapshot().epochs[0].receipt,next),'Noncanonical G2 receipt');
};
export const LIVE_ART_PREFIX_INPUT_VERSION='soundrium.live-art-prefix-input.v2';
/** Cache must be owned by a single Worker, not externally mutated. Transport
 * stages may be canceled and keep prior feature cache; visual cancellation
 * does not rewind an already verified observation prefix. No raw storage
 * mutation, no official world, no fabricated WAV hashes.
 */
export function createLiveArtPrefixInputCache({descriptor,seed=177,maxObservations=360}={}){
 const raw=Object.fromEntries(scope.map(k=>[k,descriptor?.[k]])),plan=createLiveObservationPlan({epochs:[raw],seed,maxObservations,maxEpochs:1}),d=plan.snapshot().epochs[0].descriptor;
 let head=null,rows=[],lastVerification=null,draft=null,busy=false,fenced=false,verifiedRecordCount=0;
 function state(){return {version:LIVE_ART_PREFIX_INPUT_VERSION,head:head?expectedObservationToken(head):null,observationCount:rows.length,verifiedRecordCount,stagedRecords:draft?.rows.length??0,busy,fenced};}
 function usable(){assert(!busy&&!fenced,'Prefix verifier busy or fenced');}
 async function begin(meta,{expectedBase=null}={}){
  usable();assert(!draft&&same(expectedBase,head?expectedObservationToken(head):null),'Wrong cached prefix base');busy=true;
  try{
   meta=copy(meta);const token=expectedObservationToken(meta);
   assert(scope.every(k=>meta[k]===d[k])&&['measurementVersion','observerVersion','measurementDomain'].every(k=>meta[k]===d[k])&&meta.observationCount<=maxObservations,'Foreign or oversized observation metadata');
   const {metadataDigest,...body}=meta;assert(await hashData(body)===metadataDigest&&await hashData(originTuple(meta))===meta.originRoot,'Corrupt metadata/origin digest');
   if(head){assert(meta.originRoot===head.originRoot&&meta.revision>=head.revision&&meta.observationCount>=head.observationCount&&meta.observationBytes>=head.observationBytes,'Regressed observation prefix');if(meta.revision===head.revision)assert(same(token,expectedObservationToken(head)),'Conflicting same-revision observation head');if(meta.observationCount===head.observationCount)assert(meta.root===head.root&&meta.observationBytes===head.observationBytes,'Changed retained observation root');}
   receiptAdvance(raw,head?.verifiedReceipt??null,meta.verifiedReceipt);
   draft={meta,rows:[],root:head?.root??meta.originRoot,frame:head?.analyzedThroughFrame??0,bytes:head?.observationBytes??0,verification:lastVerification};
   return state();
  }finally{busy=false;}
 }
 async function pushPage(page){
  usable();assert(draft,'No staged metadata');busy=true;
  try{
   const t=draft,meta=t.meta,records=page?.records;
   assert(page?.prefixRoot===meta.root&&page.prefixRevision===meta.revision&&page.cursorFrame===t.frame&&Array.isArray(records)&&records.length>0&&records.length<=MAX_OBSERVATION_PAGE_ROWS,'Invalid suffix page');
   let frame=t.frame,root=t.root,bytes=t.bytes,verification=t.verification,pageBytes=0;const suffix=[];
   for(const r0 of records){
    const r=copy(r0),o=r.observation;
    assert(Object.keys(r).sort().join(',')===RECORD_FIELDS.join(',')&&r.version===LIVE_OBSERVATION_STORE_VERSION&&r.sessionId===d.sessionId&&r.epoch===d.epoch&&r.startFrame===frame&&r.endFrame===frame+d.sampleRate&&r.endFrame<=meta.analyzedThroughFrame&&r.previousRoot===root&&r.occurrenceId===liveOccurrenceId(r)&&o?.occurrenceId===r.occurrenceId&&o?.pcmSha256===r.pcmSha256&&o.startFrame===r.startFrame&&o.endFrame===r.endFrame&&hash(r.pcmSha256)&&hash(r.root)&&hash(r.observationSha256),'Broken observation suffix identity or prior root');
    receiptAdvance(raw,verification,r.verification);receiptAdvance(raw,r.verification,meta.verifiedReceipt);
    const one=createLiveObservationPlan({epochs:[raw],maxObservations:1});one.advanceVerifiedPrefix(r.verification);one.addVerifiedObservation(o);
    const encoded=encoder.encode(canonicalObservationData(o));assert(encoded.byteLength===r.observationBytes&&encoded.byteLength<=MAX_OBSERVATION_RECORD_BYTES&&await digest(encoded)===r.observationSha256&&await hashData(rootTuple(r))===r.root,'Corrupt observation features or record root');
    suffix.push(freezeData(o));frame=r.endFrame;root=r.root;verification=r.verification;bytes+=encoded.byteLength;pageBytes+=encoded.byteLength;
   }
   assert(pageBytes<=MAX_OBSERVATION_PAGE_BYTES&&page.lastRecordRoot===root&&page.nextCursor===(frame<meta.analyzedThroughFrame?frame:null)&&bytes<=meta.observationBytes,'Invalid page extent or head');
   assert(frame<meta.analyzedThroughFrame||root===meta.root,'New head root mismatch');
   t.rows.push(...suffix);Object.assign(t,{frame,root,bytes,verification});return state();
  }finally{busy=false;}
 }
 function discard(){usable();draft=null;return state();}
 function finish(){
  usable();assert(draft,'No staged prefix');const t=draft,m=t.meta;
  assert(t.frame===m.analyzedThroughFrame&&t.root===m.root&&t.bytes===m.observationBytes&&rows.length+t.rows.length===m.observationCount,'Incomplete suffix; retained prefix not advanced');
  // All new rows verified before changing plan; unexpected plan failure
  // permanently fences this cache (cold rebuild required), never use partial.
  try{if(m.verifiedReceipt)plan.advanceVerifiedPrefix(m.verifiedReceipt);for(const row of t.rows)plan.addVerifiedObservation(row);}
  catch(e){fenced=true;throw e;}
  rows.push(...t.rows);verifiedRecordCount+=t.rows.length;lastVerification=t.verification;head=m;draft=null;return state();
 }
 // Worker-local only. No postMessage of old rows; use this input immediately
 // for compileLiveWorldArt inside the SAME Worker. Features are never supplied
 // by a caller-projected node or coordinate.
 function artInput(lens='detail'){usable();assert(head&&!draft,'No completed verified prefix');return projectLiveArtSlim({snapshot:plan.snapshot(),observations:rows.slice(),lens});}
 // Worker-local trusted refs, same recursively frozen rows/head as artInput.
 // No full projected nodes or observation clone. The receiver MUST remain in
 // this Worker and may never mutate or post these refs as a trusted input.
 function canonicalArtInput(lens='detail'){
  usable();assert(head&&!draft&&['coarse','detail'].includes(lens),'No completed verified prefix or unsupported lens');
  return {snapshot:plan.snapshot(),observations:rows.slice(),lens,verifiedHead:expectedObservationToken(head)};
 }
 return {state,begin,pushPage,discard,finish,artInput,canonicalArtInput};
}
/** Host fetches only page suffix from an authorized observed store. Caller
 * passes worker-supplied expectedBase token (or null initially), sends begin
 * and each yielded page, awaits ACK, then finish. No plan public full clone.
 * If a response is lost, query state; never assume visual scene commit.
 */
export async function* readLiveArtPrefixPages(store,metadata,{expectedBase=null,limit=5,signal}={}){
 assert(store&&typeof store.readPage==='function'&&Number.isSafeInteger(limit)&&limit>=1&&limit<=MAX_OBSERVATION_PAGE_ROWS,'Invalid prefix source');
 const tok=expectedObservationToken(metadata);let frame=expectedBase?.analyzedThroughFrame??0,root=expectedBase?.root??metadata.originRoot;
 assert(frame<=metadata.analyzedThroughFrame&&(!expectedBase||expectedBase.sessionId===metadata.sessionId&&expectedBase.epoch===metadata.epoch),'Foreign cached token');
 while(frame<metadata.analyzedThroughFrame){
  if(signal?.aborted)throw Error('Suffix transfer cancelled');
  const q=await store.readPage(metadata.sessionId,metadata.epoch,{cursorFrame:frame,limit,snapshot:metadata,signal});
  assert(q.prefixRoot===tok.root&&q.prefixRevision===tok.revision&&q.cursorFrame===frame&&q.records.length>0&&q.records[0].previousRoot===root,'Suffix storage anchor mismatch');
  frame=q.records.at(-1).endFrame;root=q.lastRecordRoot;yield q;
 }
 assert(root===tok.root,'Suffix storage head mismatch');
}
