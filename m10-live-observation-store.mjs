// G3 experimental, append-only numeric observation ledger. Separate IndexedDB
// from both the G2 PCM journal and M9 assets. No PCM duplication or projection.
// Hashes verify persisted numeric payloads/links, not authenticity of a caller's
// G2 receipt. Before supplying it, the supervisor must run G2 journal.verify
// and analyze only the corresponding verified native complete-second windows.
// A future live integration needs a versioned incremental verified-prefix
// extension contract: verify new G2 leaves against the previous verified
// root on the same handle. Full origin-to-head G2 verification here is a cold
// recovery/fixture policy, NOT a per-quarter-second capture-loop strategy.
import {LIVE_PLAN_VERSION,createLiveObservationPlan} from './m10-live-observation-plan.mjs';
import {LIVE_OBSERVATION_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {MAX_EPOCH_SECONDS} from './m10-live-journal.mjs';
import {checkAbort} from './long-source-io.mjs';

export const LIVE_OBSERVATION_STORE_VERSION='soundrium.live-observation-store.v1';
export const LIVE_OBSERVATION_STORE_DB='soundrium-live-observation-store-v1';
export const MAX_OBSERVATION_RECORD_BYTES=512*1024;
export const MAX_OBSERVATION_EPOCH_BYTES=512*1024**2;
export const MAX_OBSERVATION_PAGE_BYTES=8*1024**2;
export const MAX_OBSERVATION_PAGE_ROWS=32;
const DEFAULT_OBSERVATION_COUNT=360,DEFAULT_OBSERVATION_BYTES=20*1024**2;
const ID=/^[A-Za-z0-9_-]{1,100}$/,HASH=/^[0-9a-f]{64}$/;
const int=Number.isSafeInteger,nonneg=x=>int(x)&&x>=0,natural=x=>int(x)&&x>0;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const plain=x=>!!x&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const clone=structuredClone,encoder=new TextEncoder();
const isHash=x=>typeof x==='string'&&HASH.test(x);
const isID=x=>typeof x==='string'&&ID.test(x);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);

// Canonical data encoding: object key order is irrelevant, arrays retain
// order, each finite binary64 has a round-trippable decimal encoding and -0
// remains distinguishable. Tagged grammar disambiguates all JSON-like types.
// No JSON stringify coercions of NaN, Infinity, holes, undefined, or -0.
export function canonicalObservationData(value){
 if(value===null)return 'n';
 if(typeof value==='string')return 's'+JSON.stringify(value);
 if(typeof value==='boolean')return value?'b1':'b0';
 if(finite(value))return 'd'+(Object.is(value,-0)?'-0':JSON.stringify(value))+';';
 if(Array.isArray(value)){
  assert(Object.keys(value).length===value.length&&Object.getOwnPropertySymbols(value).length===0,'Noncanonical array');
  for(let i=0;i<value.length;i++)assert(own(value,i),'Noncanonical sparse array');
  return '['+value.map(canonicalObservationData).join(',')+']';
 }
 assert(plain(value)&&Object.getOwnPropertySymbols(value).length===0,'Noncanonical observation value');
 return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonicalObservationData(value[k])).join(',')+'}';
}
const sameData=(a,b)=>canonicalObservationData(a)===canonicalObservationData(b);
async function digest(encoded){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoded)),v=>v.toString(16).padStart(2,'0')).join('');}
const hashData=value=>digest(encoder.encode(canonicalObservationData(value)));
const key=(s,e)=>{assert(isID(s)&&isID(e),'Invalid observation epoch identity');return [s,e]};
const descriptor=m=>({sessionId:m.sessionId,epoch:m.epoch,ordinal:m.ordinal,sampleRate:m.sampleRate,channels:m.channels,firstContextFrame:m.firstContextFrame});
// Reuse the G3 plan's exact pinned G2 receipt/native support contract without
// compiling, calibrating or storing its projection. A one-row checker cannot
// elect a ruler; it is discarded immediately after validation.
function checker(m){
 return createLiveObservationPlan({epochs:[descriptor(m)],maxObservations:1,maxEpochs:1});
}
function validatedDescriptor(raw){
 const p=checker(raw),d=p.snapshot().epochs[0].descriptor;
 return {...descriptor(d),measurementVersion:d.measurementVersion,observerVersion:d.observerVersion,measurementDomain:d.measurementDomain};
}
function normalizeReceipt(m,receipt,previous=null){
 const p=checker(m);
 if(previous)p.advanceVerifiedPrefix(previous);
 p.advanceVerifiedPrefix(receipt);
 return p.snapshot().epochs[0].receipt;
}
function validateObservation(m,r,receipt=m.verifiedReceipt){
 assert(receipt,'Live observation requires a G2 verified prefix');
 const p=checker(m);p.advanceVerifiedPrefix(receipt);p.addVerifiedObservation(r);
 return r;
}

const originTuple=m=>[LIVE_OBSERVATION_STORE_VERSION,'origin',m.sessionId,m.epoch,m.ordinal,m.sampleRate,m.channels,m.firstContextFrame,m.measurementVersion,m.observerVersion,m.measurementDomain,m.maxObservations,m.maxObservationBytes,m.validationVersion,m.observationVersion];
const rootTuple=r=>[LIVE_OBSERVATION_STORE_VERSION,'observation',r.sessionId,r.epoch,r.startFrame,r.endFrame,r.occurrenceId,r.pcmSha256,r.observationSha256,r.observationBytes,r.verification,r.previousRoot];
function metaPayload(m){const {metadataDigest,...fields}=m;return fields;}
const META_KEYS=['version','validationVersion','observationVersion','sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame','measurementVersion','observerVersion','measurementDomain','maxObservations','maxObservationBytes','revision','verifiedReceipt','analyzedThroughFrame','observationCount','observationBytes','originRoot','root','metadataDigest'].sort();
const RECORD_KEYS=['version','sessionId','epoch','startFrame','endFrame','occurrenceId','pcmSha256','observation','observationSha256','observationBytes','verification','previousRoot','root'].sort();
const keysMatch=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&Object.keys(o).sort().every((k,i)=>k===keys[i]);
function checkMeta(m){
 assert(keysMatch(m,META_KEYS)&&m.version===LIVE_OBSERVATION_STORE_VERSION&&m.validationVersion===LIVE_PLAN_VERSION&&m.observationVersion===LIVE_OBSERVATION_VERSION&&isID(m.sessionId)&&isID(m.epoch)&&nonneg(m.ordinal)&&int(m.sampleRate)&&m.sampleRate>=8000&&m.sampleRate<=192000&&[1,2].includes(m.channels)&&nonneg(m.firstContextFrame)&&typeof m.measurementVersion==='string'&&typeof m.observerVersion==='string'&&typeof m.measurementDomain==='string'&&natural(m.maxObservations)&&m.maxObservations<=MAX_EPOCH_SECONDS&&natural(m.maxObservationBytes)&&m.maxObservationBytes<=MAX_OBSERVATION_EPOCH_BYTES&&nonneg(m.revision)&&nonneg(m.observationCount)&&m.observationCount<=m.maxObservations&&nonneg(m.observationBytes)&&m.observationBytes<=m.maxObservationBytes&&nonneg(m.analyzedThroughFrame)&&m.analyzedThroughFrame===m.observationCount*m.sampleRate&&int(m.firstContextFrame+m.analyzedThroughFrame)&&m.revision>=m.observationCount&&isHash(m.originRoot)&&isHash(m.root)&&isHash(m.metadataDigest),'Corrupt live observation metadata');
 assert(m.observationCount===0?(m.observationBytes===0&&m.root===m.originRoot):(m.observationBytes>0&&m.root!==m.originRoot),'Inconsistent live observation metadata');
 if(m.verifiedReceipt===null)assert(m.observationCount===0&&m.revision===0,'Missing verified-prefix receipt');
 else assert(plain(m.verifiedReceipt)&&nonneg(m.verifiedReceipt.verifiedFrames)&&m.analyzedThroughFrame<=m.verifiedReceipt.verifiedFrames&&m.revision>m.observationCount,'Analyzed watermark exceeds verified prefix');
}
async function verifyMeta(m){
 checkMeta(m);
 const d=validatedDescriptor(m);
 assert(['measurementVersion','observerVersion','measurementDomain'].every(k=>d[k]===m[k]),'Live observation measurement version mismatch');
 if(m.verifiedReceipt)assert(sameData(normalizeReceipt(m,m.verifiedReceipt),m.verifiedReceipt),'Noncanonical verified receipt');
 assert(await hashData(originTuple(m))===m.originRoot&&await hashData(metaPayload(m))===m.metadataDigest,'Corrupt live observation metadata digest');
 return m;
}
async function withDigest(m){
 const candidate={...metaPayload(m),metadataDigest:null};
 candidate.metadataDigest=await hashData(metaPayload(candidate));
 checkMeta(candidate);return candidate;
}
export function expectedObservationToken(m){
 checkMeta(m);return {sessionId:m.sessionId,epoch:m.epoch,revision:m.revision,root:m.root,metadataDigest:m.metadataDigest,analyzedThroughFrame:m.analyzedThroughFrame,observationCount:m.observationCount};
}
const sameToken=(a,b)=>!!a&&!!b&&['sessionId','epoch','revision','root','metadataDigest','analyzedThroughFrame','observationCount'].every(k=>a[k]===b[k]);
const sameEpoch=(a,b)=>!!a&&!!b&&a.sessionId===b.sessionId&&a.epoch===b.epoch&&a.originRoot===b.originRoot;

async function makeEpoch(raw,{maxObservations=DEFAULT_OBSERVATION_COUNT,maxObservationBytes=DEFAULT_OBSERVATION_BYTES}={}){
 assert(natural(maxObservations)&&maxObservations<=MAX_EPOCH_SECONDS&&natural(maxObservationBytes)&&maxObservationBytes<=MAX_OBSERVATION_EPOCH_BYTES,'Invalid live observation resource cap');
 const d=validatedDescriptor(raw);
 const m={version:LIVE_OBSERVATION_STORE_VERSION,validationVersion:LIVE_PLAN_VERSION,observationVersion:LIVE_OBSERVATION_VERSION,...d,
  maxObservations,maxObservationBytes,revision:0,verifiedReceipt:null,analyzedThroughFrame:0,observationCount:0,observationBytes:0,originRoot:null,root:null,metadataDigest:null};
 m.originRoot=m.root=await hashData(originTuple(m));
 return withDigest(m);
}
async function prepareRecord(m,o){
 validateObservation(m,o);
 const bytes=encoder.encode(canonicalObservationData(o));
 assert(bytes.byteLength>0&&bytes.byteLength<=MAX_OBSERVATION_RECORD_BYTES,'Live observation record byte cap');
 const r={version:LIVE_OBSERVATION_STORE_VERSION,sessionId:o.sessionId,epoch:o.epoch,startFrame:o.startFrame,endFrame:o.endFrame,occurrenceId:o.occurrenceId,pcmSha256:o.pcmSha256,observation:o,
  observationSha256:await digest(bytes),observationBytes:bytes.byteLength,verification:clone(m.verifiedReceipt),previousRoot:m.root,root:null};
 r.root=await hashData(rootTuple(r));
 return r;
}
function checkRecord(m,r){
 assert(keysMatch(r,RECORD_KEYS)&&r.version===LIVE_OBSERVATION_STORE_VERSION&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&nonneg(r.startFrame)&&r.startFrame%m.sampleRate===0&&r.endFrame===r.startFrame+m.sampleRate&&r.endFrame<=m.analyzedThroughFrame&&r.occurrenceId===liveOccurrenceId(r)&&isHash(r.pcmSha256)&&isHash(r.observationSha256)&&natural(r.observationBytes)&&r.observationBytes<=MAX_OBSERVATION_RECORD_BYTES&&isHash(r.previousRoot)&&isHash(r.root)&&r.observation?.occurrenceId===r.occurrenceId&&r.observation?.pcmSha256===r.pcmSha256&&r.observation?.startFrame===r.startFrame&&r.observation?.endFrame===r.endFrame,'Corrupt or foreign live observation record');
}
async function verifyRecord(m,r){
 checkRecord(m,r);
 const latest=m.verifiedReceipt,verification=normalizeReceipt(m,r.verification);
 assert(sameData(verification,r.verification)&&latest&&verification.revision<=latest.revision&&verification.verifiedFrames<=latest.verifiedFrames&&(verification.revision!==latest.revision||sameData(verification,latest)),'Observation verification binding exceeds or conflicts with ledger receipt');
 validateObservation(m,r.observation,verification);
 const bytes=encoder.encode(canonicalObservationData(r.observation));
 assert(bytes.byteLength===r.observationBytes&&await digest(bytes)===r.observationSha256&&await hashData(rootTuple(r))===r.root,'Corrupt observation payload or chain digest');
 return r;
}
const receiptOf=r=>({version:r.version,sessionId:r.sessionId,epoch:r.epoch,startFrame:r.startFrame,endFrame:r.endFrame,occurrenceId:r.occurrenceId,pcmSha256:r.pcmSha256,observationSha256:r.observationSha256,root:r.root,verifiedJournalRoot:r.verification.root});
const sameOccurrence=(r,o,hash)=>!!r&&r.occurrenceId===o.occurrenceId&&r.pcmSha256===o.pcmSha256&&r.observationSha256===hash&&sameData(r.observation,o);
const snapshotCompatible=(snapshot,current)=>sameEpoch(snapshot,current)&&snapshot.revision<=current.revision&&snapshot.analyzedThroughFrame<=current.analyzedThroughFrame&&(snapshot.revision!==current.revision||sameToken(expectedObservationToken(snapshot),expectedObservationToken(current)));

export function createLiveObservationStore({indexedDB=globalThis.indexedDB,keyRange=globalThis.IDBKeyRange,name=LIVE_OBSERVATION_STORE_DB}={}){
 assert(indexedDB&&keyRange,'Live observation IndexedDB unavailable');
 let opening=null,closed=false,writeInFlight=false;
 // Full verification is a cold-resume gate. Do not overwrite a persisted
 // epoch on a fresh/changed handle until its chain is read and verified.
 const trusted=new Map(),trustKey=m=>JSON.stringify([m.sessionId,m.epoch]);
 const remember=m=>trusted.set(trustKey(m),m.metadataDigest);
 const requireTrusted=m=>assert(trusted.get(trustKey(m))===m.metadataDigest,'Cold or changed observation ledger; verify the current prefix before mutation');
 const verifyRecordChecked=async(m,r)=>{try{return await verifyRecord(m,r);}catch(e){trusted.delete(trustKey(m));throw e;}};
 function db(){
  assert(!closed,'Observation store closed');
  return opening??=new Promise((resolve,reject)=>{
   const req=indexedDB.open(name,1);let blocked=false;
   req.onupgradeneeded=()=>{
    const epochs=req.result.createObjectStore('epochs',{keyPath:['sessionId','epoch']});
    epochs.createIndex('sessionOrdinal',['sessionId','ordinal'],{unique:true});
    req.result.createObjectStore('observations',{keyPath:['sessionId','epoch','startFrame']});
   };
   req.onerror=()=>{opening=null;reject(req.error)};
   req.onblocked=()=>{blocked=true;opening=null;reject(Error('Observation store blocked'))};
   req.onsuccess=()=>{if(closed||blocked){req.result.close();opening=null;reject(Error('Observation store unavailable'));return;}req.result.onversionchange=()=>{req.result.close();opening=null;};resolve(req.result);};
  });
 }
 async function tx(names,mode,work,{signal}={}){
  checkAbort(signal);const connection=await db();checkAbort(signal);
  return new Promise((resolve,reject)=>{
   let t;try{t=connection.transaction(names,mode,mode==='readwrite'?{durability:'strict'}:undefined)}catch{t=connection.transaction(names,mode);}
   let output,problem;
   const fail=e=>{problem??=e;try{t.abort()}catch{};};
   const abort=()=>{const e=Error('Observation store operation aborted');e.name='AbortError';fail(e);};
   const detach=()=>signal?.removeEventListener('abort',abort);
   t.onabort=()=>{detach();reject(problem??t.error??Error('Observation transaction aborted'));};
   t.onerror=()=>{};t.oncomplete=()=>{detach();resolve(output)};
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return;}
   const store=n=>t.objectStore(n),req=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}}};
   try{work({store,req,get:(n,k,f)=>req(store(n).get(k),f),result:x=>{output=x},durability:t.durability??'unknown',fail});}catch(e){fail(e);}
  });
 }
 async function exclusive(work){
  assert(!writeInFlight,'Observation backpressure: await prior transaction receipt');writeInFlight=true;
  try{return await work();}finally{writeInFlight=false;}
 }
 const rawMeta=(s,e,{signal}={})=>tx(['epochs'],'readonly',({get,result})=>get('epochs',key(s,e),m=>result(m??null)),{signal});
 async function metadata(s,e,{signal}={}){
  const m=await rawMeta(s,e,{signal});if(m)await verifyMeta(m);checkAbort(signal);return m;
 }
 async function startEpoch(raw,{maxObservations,maxObservationBytes,signal}={}){
  const input=clone(raw);
  return exclusive(async()=>{
   checkAbort(signal);const proposed=await makeEpoch(input,{maxObservations,maxObservationBytes});checkAbort(signal);
   const result=await tx(['epochs'],'readwrite',({store,get,result,durability})=>get('epochs',key(proposed.sessionId,proposed.epoch),old=>{
    if(old){checkMeta(old);assert(sameEpoch(old,proposed),'Conflicting observation epoch registration');result({meta:old,replayed:true,durability:'prior-commit'});return;}
    store('epochs').add(proposed);result({meta:proposed,replayed:false,durability});
   }),{signal});
   await verifyMeta(result.meta);if(!result.replayed)remember(result.meta);return result;
  });
 }
 async function advanceVerifiedPrefix(expect,report,{signal}={}){
  expect=clone(expect);report=clone(report);
  return exclusive(async()=>{
   const k=key(expect.sessionId,expect.epoch),m=await metadata(...k,{signal});assert(m,'Unknown observation epoch');
   assert(report.sessionId===m.sessionId&&report.epoch===m.epoch,'Foreign verified-prefix receipt');
   const nextReceipt=normalizeReceipt(m,report,m.verifiedReceipt);
   if(m.verifiedReceipt&&sameData(nextReceipt,m.verifiedReceipt))return {meta:m,replayed:true,durability:'prior-commit'};
   assert(nextReceipt.verifiedFrames>=m.analyzedThroughFrame&&sameToken(expect,expectedObservationToken(m)),'Stale verified-prefix observation token');requireTrusted(m);
   const next=await withDigest({...m,revision:m.revision+1,verifiedReceipt:nextReceipt});checkAbort(signal);
   const result=await tx(['epochs'],'readwrite',({store,get,result,durability})=>get('epochs',k,current=>{
    checkMeta(current);
    if(current.verifiedReceipt&&sameData(current.verifiedReceipt,nextReceipt)){result({meta:current,replayed:true,durability:'prior-commit'});return;}
    assert(sameToken(expect,expectedObservationToken(current)),'Stale verified-prefix observation transaction');store('epochs').put(next);result({meta:next,replayed:false,durability});
   }),{signal});
   await verifyMeta(result.meta);if(!result.replayed||sameToken(expectedObservationToken(next),expectedObservationToken(result.meta)))remember(result.meta);return result;
  });
 }
 const readRecord=(s,e,startFrame,{signal}={})=>tx(['observations'],'readonly',({get,result})=>get('observations',[...key(s,e),startFrame],r=>result(r??null)),{signal});
 async function append(expect,input,{signal}={}){
  expect=clone(expect);const o=clone(input);
  return exclusive(async()=>{
   const k=key(expect.sessionId,expect.epoch),m=await metadata(...k,{signal});assert(m,'Unknown observation epoch');
   const proposed=await prepareRecord(m,o);checkAbort(signal);
   if(o.startFrame<m.analyzedThroughFrame){
    const old=await readRecord(...k,o.startFrame,{signal});assert(old,'Missing previously analyzed occurrence');
    await verifyRecordChecked(m,old);assert(sameOccurrence(old,o,proposed.observationSha256),'Conflicting existing observation occurrence');checkAbort(signal);
    return {meta:m,receipt:receiptOf(old),replayed:true,durability:'prior-commit'};
   }
   assert(o.startFrame===m.analyzedThroughFrame,'Out-of-order or missing observation range; persist only contiguous analyzed prefix');
   assert(sameToken(expect,expectedObservationToken(m)),'Stale observation token');requireTrusted(m);
   assert(m.observationCount+1<=m.maxObservations&&m.observationBytes+proposed.observationBytes<=m.maxObservationBytes,'Live observation cap reached; G2 PCM remains preserved');
   const next=await withDigest({...m,revision:m.revision+1,analyzedThroughFrame:o.endFrame,observationCount:m.observationCount+1,observationBytes:m.observationBytes+proposed.observationBytes,root:proposed.root});checkAbort(signal);
   // Record and watermark are ONE transaction. No crypto await inside it:
   // prepare candidate hashes first, then CAS the current persisted metadata.
   const result=await tx(['epochs','observations'],'readwrite',({store,get,result,durability})=>get('epochs',k,current=>{
    checkMeta(current);
    get('observations',[...k,o.startFrame],existing=>{
     if(existing){
      assert(o.startFrame<current.analyzedThroughFrame&&sameOccurrence(existing,o,proposed.observationSha256),'Conflicting existing observation occurrence or orphan record');
      result({meta:current,existing,receipt:receiptOf(existing),replayed:true,durability:'prior-commit'});return;
     }
     assert(sameToken(expect,expectedObservationToken(current)),'Stale observation transaction');
     store('observations').add(proposed);store('epochs').put(next);
     result({meta:next,receipt:receiptOf(proposed),replayed:false,durability});
    });
   }),{signal});
   await verifyMeta(result.meta);
   if(result.existing){await verifyRecordChecked(result.meta,result.existing);delete result.existing;}
   if(!result.replayed||sameToken(expectedObservationToken(next),expectedObservationToken(result.meta)))remember(result.meta);
   return result;
  });
 }
 async function listEpochs(sessionId,{afterOrdinal=null,limit=MAX_OBSERVATION_PAGE_ROWS,signal}={}){
  assert(isID(sessionId)&&natural(limit)&&limit<=MAX_OBSERVATION_PAGE_ROWS&&(afterOrdinal===null||nonneg(afterOrdinal)),'Invalid observation epoch page');
  const range=keyRange.bound([sessionId,afterOrdinal??0],[sessionId,Number.MAX_SAFE_INTEGER],afterOrdinal!==null,false);
  const out=await tx(['epochs'],'readonly',({store,req,result})=>{
   const rows=[],r=store('epochs').index('sessionOrdinal').openCursor(range);
   const next=c=>{if(!c||rows.length>=limit){result({rows,nextOrdinal:c?rows.at(-1).ordinal:null});return;}checkMeta(c.value);rows.push(c.value);c.continue();};req(r,next);
  },{signal});
  for(const m of out.rows){checkAbort(signal);await verifyMeta(m);}return out;
 }
 async function readPage(sessionId,epoch,{cursorFrame=0,limit=MAX_OBSERVATION_PAGE_ROWS,snapshot=null,signal}={}){
  const current=await metadata(sessionId,epoch,{signal});assert(current,'Unknown observation epoch');
  const m=snapshot?await verifyMeta(clone(snapshot)):current;
  assert(snapshotCompatible(m,current),'Foreign or future observation snapshot');
  assert(nonneg(cursorFrame)&&cursorFrame%m.sampleRate===0&&cursorFrame<=m.analyzedThroughFrame&&natural(limit)&&limit<=MAX_OBSERVATION_PAGE_ROWS,'Invalid observation page cursor');
  // The worst-case page includes one preceding anchor; max payload budget
  // applies to canonical observation bytes, not IndexedDB allocator overhead.
  const effective=Math.min(limit,Math.max(1,Math.floor(MAX_OBSERVATION_PAGE_BYTES/MAX_OBSERVATION_RECORD_BYTES)-1));
  const end=Math.min(m.analyzedThroughFrame,cursorFrame+effective*m.sampleRate);
  const rows=await tx(['observations'],'readonly',({get,result})=>{
   let frame=cursorFrame===0?0:cursorFrame-m.sampleRate;const out=[];
   const next=()=>{if(frame>=end){result(out);return;}get('observations',[sessionId,epoch,frame],r=>{assert(r,'Missing analyzed observation');out.push(r);frame+=m.sampleRate;next()});};next();
  },{signal});
  let prev=m.originRoot,records=rows,canonicalBytes=0;
  if(cursorFrame!==0){const anchor=rows[0];await verifyRecordChecked(m,anchor);assert(anchor.endFrame===cursorFrame,'Incorrect observation page anchor');prev=anchor.root;canonicalBytes+=anchor.observationBytes;records=rows.slice(1);}
  let frame=cursorFrame;
  for(const r of records){checkAbort(signal);await verifyRecordChecked(m,r);assert(r.startFrame===frame&&r.previousRoot===prev,'Broken observation page chain');frame=r.endFrame;prev=r.root;canonicalBytes+=r.observationBytes;}
  assert(canonicalBytes<=MAX_OBSERVATION_PAGE_BYTES&&frame===end&&(end!==m.analyzedThroughFrame||prev===m.root),'Observation page budget or prefix root mismatch');
  checkAbort(signal);
  return {records,cursorFrame,nextCursor:end<m.analyzedThroughFrame?end:null,lastRecordRoot:prev,prefixRoot:m.root,prefixRevision:m.revision,canonicalPayloadBytes:canonicalBytes,verified:'record-payload-and-adjacent-links-only'};
 }
 async function boundaryCheck(m,{signal}={}){
  // Detect orphan/extra (including malformed range keys) only against the
  // same metadata revision. A later legitimately appended snapshot can
  // contain more observations without invalidating a historical prefix.
  const out=await tx(['epochs','observations'],'readonly',({store,get,req,result})=>get('epochs',[m.sessionId,m.epoch],current=>{
   checkMeta(current);assert(snapshotCompatible(m,current),'Observation snapshot changed incompatibly');
   if(current.revision!==m.revision){result({current:false,meta:current});return;}
   // The exclusive next-string prefix contains every legal compound key
   // whose first two components equal session/epoch, even if an accidental
   // bad third key is nonnumeric. It never reads payloads into memory.
   const range=keyRange.bound([m.sessionId,m.epoch],[m.sessionId,m.epoch+'\u0000'],false,true);
   req(store('observations').count(range),n=>{assert(n===m.observationCount,'Orphan/extra analyzed observation record');result({current:true,meta:current});});
  }),{signal});
  await verifyMeta(out.meta);return out.current;
 }
 async function verify(sessionId,epoch,{snapshot=null,signal,onProgress=()=>{}}={}){
  key(sessionId,epoch);trusted.delete(JSON.stringify([sessionId,epoch]));
  const current=await metadata(sessionId,epoch,{signal});assert(current,'Unknown observation epoch');
  const m=snapshot?await verifyMeta(clone(snapshot)):current;
  assert(snapshotCompatible(m,current),'Foreign or future observation snapshot');
  let frame=0,prev=m.originRoot,count=0,bytes=0,priorVerification=null;
  // Even an empty epoch must verify origin/root and check for orphan records.
  do{
   checkAbort(signal);const page=await readPage(sessionId,epoch,{cursorFrame:frame,snapshot:m,signal});
   for(const r of page.records){
    assert(r.startFrame===frame&&r.previousRoot===prev,'Broken full observation chain');
    if(priorVerification)normalizeReceipt(m,r.verification,priorVerification);
    priorVerification=r.verification;frame=r.endFrame;prev=r.root;count++;bytes+=r.observationBytes;
   }
   await onProgress({verifiedObservations:count,analyzedThroughFrame:frame,totalObservations:m.observationCount});
   checkAbort(signal);
   if(page.nextCursor===null)break;
   assert(page.nextCursor===frame,'Observation verification cursor discontinuity');
  }while(frame<m.analyzedThroughFrame);
  assert(frame===m.analyzedThroughFrame&&count===m.observationCount&&bytes===m.observationBytes&&prev===m.root,'Observation full-chain watermark mismatch');
  const isCurrent=await boundaryCheck(m,{signal});checkAbort(signal);if(isCurrent)remember(m);
  return {version:LIVE_OBSERVATION_STORE_VERSION,sessionId,epoch,revision:m.revision,root:m.root,metadataDigest:m.metadataDigest,verifiedObservations:count,analyzedThroughFrame:frame,observationBytes:bytes,
   journalVerifiedThroughFrame:m.verifiedReceipt?.verifiedFrames??0,journalVerifiedRoot:m.verifiedReceipt?.root??null,isCurrent,
   basis:'persisted numeric observation payload/chain and supplied G2 verification binding; not independent PCM reattestation or physical storage guarantee'};
 }
 async function close(){closed=true;trusted.clear();const connection=await opening?.catch(()=>null);connection?.close();opening=null;}
 return {startEpoch,metadata,advanceVerifiedPrefix,append,listEpochs,readPage,verify,close,get writeInFlight(){return writeInFlight;}};
}
