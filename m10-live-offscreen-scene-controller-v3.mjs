// Research-only v3 host controller for verified suffix + cached art + dirty CPU cells + Offscreen
// painter Worker. It does not own capture, the official world, or audio.
// Authority boundary: submit(meta) must receive the active session's
// transaction-acknowledged G3 meta whose verifiedReceipt was accepted by G2.
// Required isCurrent callback checks active source generation and session phase.
// A root/readback proves local stored feature consistency, not actual capture,
// rendering authenticity, or a VA cue receipt. No PCM/source-file identity.
// The viewport owns the Worker. Its independently opened read-only store can
// be owned (ownsStore=true) or borrowed (default); never close capture's store.
// Display adapter contract (all calls SYNCHRONOUS):
//   prepareBitmap({bitmap,frame}) copies transferred pixels to DETACHED handle;
//     caller closes bitmap immediately after return (do not retain bitmap).
//   swap({next,previous,frame,rollback}) atomically makes next visible (or
//     removes controller-owned surface when next=null). Throws/false must leave
//     previous unchanged. Must support restoring old detached handle.
//   dispose(handle) releases only detached controller-owned handle.
// No external DOM evidence or asynchronous user action is implied. The host
// MUST NOT replace this controller's surface while it is active.
import {readLiveArtPrefixPages,LIVE_ART_PREFIX_INPUT_VERSION} from './m10-live-art-prefix-input-v2.mjs';
import {LIVE_ART_CONTENT_DIGEST_VERSION} from './m10-live-art-candidate-digest-v2.mjs';
import {LIVE_ART_CANDIDATE_CACHE_VERSION} from './m10-live-art-candidate-cache.mjs';
import {LIVE_CPU_DIRTY_CELL_CACHE_VERSION} from './m10-live-cpu-dirty-cell-cache-hardened.mjs';
import {expectedObservationToken,canonicalObservationData,LIVE_OBSERVATION_STORE_VERSION} from './m10-live-observation-store.mjs';
import {liveSourceKey} from './m10-live-observation-plan.mjs';

export const LIVE_OFFSCREEN_SCENE_CONTROLLER_VERSION='soundrium.live-offscreen-scene-controller.v3';
export const LIVE_OFFSCREEN_PAINTER_PROTOCOL='soundrium.live-offscreen-painter.dirty-cell-status.v3';
const VERSION=LIVE_OFFSCREEN_PAINTER_PROTOCOL;
const int=Number.isSafeInteger,finite=Number.isFinite,id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)},copy=structuredClone,same=(a,b)=>canonicalObservationData(a)===canonicalObservationData(b);
const pause=ms=>new Promise(r=>setTimeout(r,ms)),thenable=x=>x&&typeof x.then==='function';
const timeoutError=type=>Object.assign(Error('Offscreen Worker timeout: '+type),{name:'TimeoutError'});
const abortError=()=>Object.assign(Error('Offscreen scene cancelled'),{name:'AbortError'});
const closeBitmap=b=>{try{b?.close?.();}catch{}};
const SCOPE=['sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame'];
const DEFAULT_VIEW={azimuth:.72,elevation:.68,zoom:1,width:960,height:640};
function validatedView(raw){
 assert(raw&&Object.keys(raw).length===5&&Object.keys(DEFAULT_VIEW).every(k=>Object.hasOwn(raw,k))&&finite(raw.azimuth)&&finite(raw.elevation)&&raw.elevation>=.2&&raw.elevation<=1.43&&finite(raw.zoom)&&raw.zoom>=.65&&raw.zoom<=2.25&&int(raw.width)&&raw.width>=160&&raw.width<=1920&&int(raw.height)&&raw.height>=120&&raw.height<=1080,'Invalid offscreen scene view');
 return copy(raw);
}
const viewOf=v=>({azimuth:v.azimuth,elevation:v.elevation,zoom:v.zoom});
const nonneg=x=>int(x)&&x>=0;
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const coords=x=>x&&typeof x.occurrenceId==='string'&&[x.x,x.y,x.z].every(finite);

export function createLiveOffscreenSceneControllerV3({
 descriptor,epochToken,store,ownsStore=false,display,
 workerFactory=()=>new Worker(new URL('./m10-live-offscreen-painter-dirty-cell-status-worker.mjs',import.meta.url),{type:'module'}),
 isCurrent,onStatus=()=>{},onStage=()=>{},initialView=DEFAULT_VIEW,lens='coarse',style='garden',seed=177,maxObservations=360,pageLimit=5,requestTimeoutMs=30000,recoveryTimeoutMs=3000,pollIntervalMs=10,maxRepaints=4
}={}){
 const d=Object.fromEntries(SCOPE.map(k=>[k,descriptor?.[k]])),sourceKey=liveSourceKey(d);
 assert(id(epochToken)&&nonneg(d.ordinal)&&int(d.sampleRate)&&d.sampleRate>=8000&&d.sampleRate<=192000&&[1,2].includes(d.channels)&&nonneg(d.firstContextFrame)&&typeof ownsStore==='boolean'&&typeof store?.metadata==='function'&&typeof store?.readPage==='function'&&(!ownsStore||typeof store.close==='function')&&display&&['prepareBitmap','swap','dispose'].every(k=>typeof display[k]==='function')&&[workerFactory,isCurrent,onStatus,onStage].every(x=>typeof x==='function')&&['coarse','detail'].includes(lens)&&['garden','abstract'].includes(style)&&int(seed)&&int(maxObservations)&&maxObservations>=1&&maxObservations<=360&&int(pageLimit)&&pageLimit>=1&&pageLimit<=32&&finite(requestTimeoutMs)&&requestTimeoutMs>0&&finite(recoveryTimeoutMs)&&recoveryTimeoutMs>0&&finite(pollIntervalMs)&&pollIntervalMs>=0&&int(maxRepaints)&&maxRepaints>=1&&maxRepaints<=32,'Invalid offscreen controller options');
 let view=validatedView(initialView),viewGeneration=0,worker=null,initialized=false,closed=false,blocked=null,flight=null,sequence=0,nextRequest=0,cacheHead=null,lastRequested=null,committed=null,provisional=null,phase='idle',disposePromise=null,storeClosed=false,cleanupErrors=0;
 const pending=new Map();

 // Explicitly separate independently verified Worker cache from actual
 // adopted+ACKed display. In a provisional window neither new nor historical
 // evidence is reported as CURRENT. Last committed is for rollback/history.
 function status(){
  const current=!!committed&&!provisional&&!closed&&!blocked&&currentEpoch();
  return {version:LIVE_OFFSCREEN_SCENE_CONTROLLER_VERSION,epochToken,descriptor:copy(d),phase,busy:!!flight,closed,blocked,cleanupErrors,view:copy(view),viewGeneration,
   cachedHead:copy(cacheHead),requestedHead:copy(lastRequested),lastCommittedEvidence:committed?copy(committed.evidence):null,currentEvidence:current?copy(committed.evidence):null,
   provisional:provisional?{sequence:provisional.sequence,viewGeneration:provisional.viewGeneration}:null,
   basis:'independent display candidate and locally checked observation suffix + exact dirty-cell witness; not a formal terrain/VA authoritative renderer receipt'};
 }
 function currentEpoch(){try{return isCurrent({epochToken,descriptor:copy(d)})===true;}catch{return false;}}
 function publish(next){if(next)phase=next;try{onStatus(status())}catch{}}
 function guard(op,{allowCancel=false}={}){
  if(closed||!currentEpoch()||(!allowCancel&&op?.ac.signal.aborted))throw abortError();
  assert(!blocked,'Offscreen worker fenced: '+blocked);
 }
 function fence(reason){
  blocked??=String(reason?.message??reason);
  initialized=false;
  if(worker){try{worker.terminate()}catch{}worker=null;}
  for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Offscreen Worker fenced: '+blocked));}
  pending.clear();
  publish('blocked');
 }
 function connect(){
  assert(!worker&&!blocked&&!closed,'Offscreen Worker unavailable');
  worker=workerFactory();
  assert(worker&&typeof worker.postMessage==='function'&&typeof worker.terminate==='function','Invalid Offscreen Worker');
  worker.onmessage=({data:e})=>{
   if(!e||e.version!==VERSION||e.epochToken!==epochToken||closed||blocked){closeBitmap(e?.result?.bitmap);return;}
   if(e.event){try{onStage(copy(e))}catch{}return;}
   const p=pending.get(e.requestId);if(!p){closeBitmap(e?.result?.bitmap);return;}
   pending.delete(e.requestId);clearTimeout(p.timer);
   if(e.error){closeBitmap(e.result?.bitmap);p.reject(Error(String(e.error)));}
   else if(!e.result){p.reject(Error('Missing Offscreen Worker response'));}
   else p.resolve(e.result);
  };
  worker.onerror=e=>{if(!closed&&!blocked)fence(e?.message??'Offscreen Worker crashed');};
  worker.onmessageerror=()=>{if(!closed&&!blocked)fence('Offscreen Worker message decode failed');};
 }
 function request(type,fields={},ms=requestTimeoutMs){
  assert(worker&&!closed&&!blocked,'Offscreen Worker unavailable');
  const requestId=++nextRequest;
  const promise=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(requestId);reject(timeoutError(type));},ms);
   pending.set(requestId,{resolve,reject,timer});
   try{worker.postMessage({version:VERSION,epochToken,type,requestId,...fields});}
   catch(e){clearTimeout(timer);pending.delete(requestId);reject(e);}
  });
  return {requestId,promise};
 }
 const ask=(type,fields={},ms=requestTimeoutMs)=>request(type,fields,ms).promise;
 // An abort is the protocol's control message, not a second scene operation.
 // Wait for the original response or bounded timeout before reuse/cleanup.
 async function cancellable(type,fields,op){
  guard(op);
  const r=request(type,fields);
  const abort=()=>{try{worker?.postMessage({version:VERSION,epochToken,type:'abort',requestId:++nextRequest,targetRequestId:r.requestId})}catch{}};
  op.ac.signal.addEventListener('abort',abort,{once:true});if(op.ac.signal.aborted)abort();
  try{return await r.promise;}finally{op.ac.signal.removeEventListener('abort',abort);}
 }
 // All displayed evidence is keyed by an exact observation token and
 // immutable candidate digest. Active generation is original scene commit;
 // lastPaintGeneration may advance on camera-only paints without changing it.
 function checkHead(t){assert(t?.sessionId===d.sessionId&&t.epoch===d.epoch&&nonneg(t.revision)&&nonneg(t.analyzedThroughFrame)&&nonneg(t.observationCount)&&t.analyzedThroughFrame===t.observationCount*d.sampleRate&&t.observationCount<=maxObservations&&hash(t.root)&&hash(t.metadataDigest),'Foreign or malformed scene observation head');return t;}
 function checkDirtyEvidence(z,seq,head,nativeJournalRoot){
  const w=z?.witness;
  assert(z?.version===LIVE_CPU_DIRTY_CELL_CACHE_VERSION&&z.epochToken===epochToken&&z.sequence===seq&&w?.sourceKey===sourceKey&&w.lens===lens&&w.style===style&&same(w.head,head)&&w.nativeJournalRoot===nativeJournalRoot&&hash(w.rulerDigest),'Dirty-cell scene witness/root mismatch');
  assert(nonneg(z.vertexCount)&&z.vertexCount>0&&z.vertexCount<=10201&&nonneg(z.triangleCount)&&z.triangleCount<=20000&&nonneg(z.cellCount)&&z.cellCount>0&&z.cellCount<=z.triangleCount,'Malformed dirty-cell extent');
  return z;
 }
 function checkSceneEvidence(e,seq,role){
  assert(e&&e.epochToken===epochToken&&e.sequence===seq&&nonneg(seq),'Foreign scene epoch/sequence');
  const t=checkHead(e.verifiedHead);
  assert(e.digestVersion===LIVE_ART_CONTENT_DIGEST_VERSION&&hash(e.candidateContentRoot)&&e.observedRoot===t.root&&hash(e.nativeJournalRoot)&&nonneg(e.candidateCount)&&e.candidateCount>0&&e.candidateCount<=t.observationCount,'Malformed scene candidate evidence');
  checkDirtyEvidence(e.dirtyEvidence,seq,t,e.nativeJournalRoot);
  assert(e.lastPaintGeneration===null||nonneg(e.lastPaintGeneration),'Malformed paint generation');
  assert(role==='active'?nonneg(e.committedGeneration)&&nonneg(e.lastPaintGeneration)&&e.lastPaintGeneration>=e.committedGeneration:e.committedGeneration===null,'Malformed scene commit generation');return e;
 }
 function matchSceneEvidence(e,seq,head,meta,{role='active',committedGeneration,paintGeneration}={}){
  checkSceneEvidence(e,seq,role);const d=meta.candidateDigest;
  assert(same(e.verifiedHead,head)&&e.digestVersion===d.version&&e.candidateContentRoot===d.candidateContentRoot&&e.observedRoot===d.observedRoot&&e.nativeJournalRoot===d.nativeJournalRoot&&e.candidateCount===d.candidateCount&&same(e.dirtyEvidence,meta.dirtyEvidence),'Scene candidate/dirty root/head does not match accepted stage');
  if(committedGeneration!==undefined)assert(e.committedGeneration===committedGeneration,'Scene committed generation mismatch');
  if(paintGeneration!==undefined)assert(e.lastPaintGeneration===paintGeneration,'Scene paint generation mismatch');
  return e;
 }
 function checkPainter(s){
  assert(s?.version===VERSION&&s.epochToken===epochToken&&int(s.highest)&&s.highest>=-1&&(s.committedSequence===null||nonneg(s.committedSequence))&&(s.stagedSequence===null||nonneg(s.stagedSequence))&&typeof s.busy==='boolean'&&(initialized?s.lens===lens&&s.style===style:(s.lens===null&&s.style===null)||(s.lens===lens&&s.style===style))&&s.fencedError===null,'Malformed or fenced painter status');
  assert(s.committedSequence===null?s.activeScene===null:!!checkSceneEvidence(s.activeScene,s.committedSequence,'active'),'Inconsistent active painter status');
  assert(s.stagedSequence===null?s.stagedScene===null:!!checkSceneEvidence(s.stagedScene,s.stagedSequence,'staged'),'Inconsistent staged painter status');
  assert((s.committedSequence??-1)<=s.highest&&(s.stagedSequence??-1)<=s.highest&&(s.stagedSequence===null||s.stagedSequence>(s.committedSequence??-1)),'Painter scene order is inconsistent');
  if(s.lens===null)assert(s.artCache===null&&s.dirtyCache===null&&s.activeScene===null&&s.stagedScene===null,'Unexpected uninitialized caches');
  else{
   const a=s.artCache,b=s.dirtyCache;
   assert(a?.version===LIVE_ART_CANDIDATE_CACHE_VERSION&&b?.version===LIVE_CPU_DIRTY_CELL_CACHE_VERSION&&b.epochToken===epochToken&&b.sourceKey===sourceKey&&b.lens===lens&&b.style===style&&typeof b.busy==='boolean'&&int(a.highest)&&int(b.highest)&&a.highest<=s.highest&&b.highest<=s.highest&&a.committedSequence===s.committedSequence&&b.committedSequence===s.committedSequence,'Art/dirty committed cache status mismatch');
   if(!s.busy)assert(!b.busy&&a.stagedSequence===s.stagedSequence&&b.stagedSequence===s.stagedSequence,'Idle art/dirty staged cache status mismatch');
   else for(const x of [a.stagedSequence,b.stagedSequence])assert(x===null||nonneg(x)&&x===s.highest,'Foreign busy cache draft');
   if(s.activeScene)assert(a.committedCandidateCount===s.activeScene.candidateCount&&same(b.committedWitness,s.activeScene.dirtyEvidence.witness)&&b.committedCells===s.activeScene.dirtyEvidence.cellCount,'Active dirty-cache witness/count mismatch');
   else assert(a.committedCandidateCount===0&&b.committedWitness===null&&b.committedCells===0,'Unexpected committed cache data');
  }
  sequence=Math.max(sequence,s.highest);return s;
 }
 function matchBase(s){
  try{if(committed){assert(s.committedSequence===committed.sequence,'Painter active base sequence changed');matchSceneEvidence(s.activeScene,committed.sequence,committed.head,committed.meta,{committedGeneration:committed.committedGeneration});}
  else assert(s.committedSequence===null&&s.activeScene===null,'Unexpected painter active base');
  return s;}catch(e){if(!closed&&!blocked)fence(e);throw e;}
 }
 function checkPrefix(s){
  assert(s?.version===LIVE_ART_PREFIX_INPUT_VERSION&&typeof s.busy==='boolean'&&typeof s.fenced==='boolean'&&nonneg(s.observationCount)&&nonneg(s.verifiedRecordCount)&&nonneg(s.stagedRecords)&&s.verifiedRecordCount===s.observationCount,'Malformed prefix cache status');
  if(s.fenced)throw Error('Worker observation cache fenced');
  const t=s.head;if(t!==null){assert(t?.sessionId===d.sessionId&&t.epoch===d.epoch&&nonneg(t.revision)&&nonneg(t.analyzedThroughFrame)&&t.analyzedThroughFrame===t.observationCount*d.sampleRate&&t.observationCount===s.observationCount&&t.observationCount<=maxObservations&&hash(t.root)&&hash(t.metadataDigest),'Foreign or malformed prefix cache head');}
  else assert(s.observationCount===0,'Empty prefix cache head inconsistent');
  cacheHead=copy(t);return s;
 }
 const painterStatus=async(ms=recoveryTimeoutMs)=>checkPainter(await ask('status',{},ms));
 const prefixStatus=async(ms=recoveryTimeoutMs)=>checkPrefix(await ask('prefix-status',{},ms));
 async function initialize(op){
  if(initialized)return;
  guard(op);
  try{
   connect();let s;
   try{s=checkPainter(await ask('init'));}
   catch(e){if(e.name!=='TimeoutError')throw e;s=await painterStatus();}
   assert(s.committedSequence===null&&s.stagedSequence===null&&!s.busy,'New viewport worker not empty');
   let p;
   try{p=checkPrefix(await ask('prefix-init',{descriptor:d,seed,maxObservations,lens,style}));}
   catch(e){if(e.name!=='TimeoutError')throw e;p=await prefixStatus();}
   assert(p.head===null&&p.observationCount===0&&!p.busy&&!p.stagedRecords,'New viewport prefix not empty');
   const bound=await painterStatus();assert(bound.lens===lens&&bound.style===style&&bound.committedSequence===null&&bound.stagedSequence===null&&!bound.busy,'Immutable painter lens not confirmed');
   initialized=true;
  }catch(e){fence(e);throw e;}
  guard(op);
 }
 function candidate(raw){
  assert(raw,'Missing accepted verified observation metadata');const m=copy(raw),t=expectedObservationToken(m);
  assert(m.version===LIVE_OBSERVATION_STORE_VERSION&&SCOPE.every(k=>m[k]===d[k])&&m.observationCount<=maxObservations&&m.analyzedThroughFrame===m.observationCount*d.sampleRate&&m.verifiedReceipt&&m.verifiedReceipt.sessionId===d.sessionId&&m.verifiedReceipt.epoch===d.epoch&&m.verifiedReceipt.sampleRate===d.sampleRate&&m.verifiedReceipt.channels===d.channels&&m.verifiedReceipt.firstContextFrame===d.firstContextFrame&&nonneg(m.verifiedReceipt.revision)&&nonneg(m.verifiedReceipt.verifiedFrames)&&m.verifiedReceipt.verifiedFrames>=m.analyzedThroughFrame&&m.verifiedReceipt.endContextFrame===d.firstContextFrame+m.verifiedReceipt.verifiedFrames&&hash(m.verifiedReceipt.root),'Foreign or unverified session observation head');
  return {m,t};
 }
 // The live session is the authority for prior ACKed metadata/accepted G2
 // receipt. A later legitimate append may coexist with this frozen candidate.
 // Confirm its actual epoch, monotonic durable head and same revision exact
 // token; each suffix page proves the historical root back to cached anchor.
 async function checkStore(m,t,op){
  guard(op);
  const now=await store.metadata(d.sessionId,d.epoch,{signal:op.ac.signal});guard(op);
  assert(now&&SCOPE.every(k=>now[k]===d[k])&&now.originRoot===m.originRoot&&now.revision>=m.revision&&now.observationCount>=m.observationCount&&now.analyzedThroughFrame>=m.analyzedThroughFrame&&now.observationBytes>=m.observationBytes&&(now.revision!==m.revision||same(t,expectedObservationToken(now)))&&(now.observationCount!==m.observationCount||now.root===m.root&&now.observationBytes===m.observationBytes),'Accepted observation head missing or inconsistent with actual read-only storage');
 }
 async function idleStatus({prefix=false}={}){
  const end=Date.now()+recoveryTimeoutMs;
  for(;;){
   const budget=Math.max(1,end-Date.now());
   const s=await painterStatus(budget),p=prefix?await prefixStatus(Math.max(1,end-Date.now())):null;
   if(!s.busy&&!p?.busy)return {s,p};
   if(Date.now()>=end)throw Error('Offscreen Worker did not become idle');
   await pause(pollIntervalMs);
  }
 }
 async function discardPrefix(){
  // A zero-row draft cannot be inferred from stagedRecords; explicit discard
  // is safe even when none exists and must leave a verified cache head intact.
  const {s,p}=await idleStatus({prefix:true});
  matchBase(s);
  try{const r=checkPrefix(await ask('prefix-discard',{},recoveryTimeoutMs));assert(same(r.head,p.head)&&r.stagedRecords===0,'Prefix discard changed verified cache');return r;}
  catch(e){if(e.name!=='TimeoutError')throw e;
   // Status cannot distinguish a zero-record draft from no draft. Repeat
   // discard idempotently (never guess by status alone).
   await idleStatus({prefix:true});const r=checkPrefix(await ask('prefix-discard',{},recoveryTimeoutMs));assert(same(r.head,p.head)&&r.stagedRecords===0,'Prefix discard uncertain');return r;}
 }
 async function syncPrefix(m,t,op){
  guard(op);const p=await prefixStatus();guard(op);
  const base=p.head;
  if(base&&same(base,t))return;
  assert(!base||base.revision<=t.revision&&base.observationCount<=t.observationCount&&(base.revision!==t.revision||same(base,t)),'Stale candidate versus retained Worker prefix');
  publish('prefix-transfer');let finishStarted=false;
  try{
   const b=checkPrefix(await ask('prefix-begin',{metadata:m,expectedBase:base}));assert(same(b.head,base),'Prefix begin advanced verified cache');guard(op);
   for await(const page of readLiveArtPrefixPages(store,m,{expectedBase:base,limit:pageLimit,signal:op.ac.signal})){
    guard(op);const r=checkPrefix(await ask('prefix-page',{page}));assert(same(r.head,base),'Prefix page advanced verified cache');guard(op);
   }
   guard(op);finishStarted=true;
   const r=checkPrefix(await ask('prefix-finish'));assert(same(r.head,t)&&r.stagedRecords===0,'Worker verified prefix differs from requested head');guard(op);
  }catch(e){
   // If finish ACK was lost, a matching verified cache head is sufficient:
   // never retransmit those rows. A pending/incomplete draft is discarded.
   if(closed||blocked)throw e;
   try{
    const p=await discardPrefix();
    if(finishStarted&&same(p.head,t)&&!op.ac.signal.aborted&&currentEpoch()&&e.name==='TimeoutError')return;
   }catch(recovery){fence(recovery);}
   throw e;
  }
 }
 function validatedDigest(r,t,receipt,count){
  assert(same(r.verifiedHead,t),'Prepared candidate verifiedHead mismatch');
  const z=r.candidateDigest;
  assert(z?.version===LIVE_ART_CONTENT_DIGEST_VERSION&&hash(z.candidateContentRoot)&&z.observedRoot===t.root&&z.nativeJournalRoot===receipt.root&&nonneg(z.candidateCount)&&z.candidateCount===count,'Candidate content digest is not bound to verified observation/native journal roots');
  return copy(z);
 }
 function preparedMeta(r,seq,t,receipt){
  assert(r.status==='prepared'&&r.sequence===seq&&r.observationCount===t.observationCount&&int(r.candidateCount)&&r.candidateCount>0&&r.candidateCount<=r.observationCount&&Array.isArray(r.acousticPositions)&&r.acousticPositions.length===r.candidateCount&&Array.isArray(r.displayedAnchors)&&r.displayedAnchors.length===r.candidateCount&&Array.isArray(r.addedCandidateIds),'Malformed prepared scene metadata');
  const ids=new Set(r.acousticPositions.map(x=>{assert(coords(x)&&x.sourceKey===sourceKey,'Foreign or invalid acoustic candidate');return x.occurrenceId}));
  const anchors=new Set(r.displayedAnchors.map(x=>{assert(coords(x)&&ids.has(x.occurrenceId),'Foreign or invalid displayed anchor');return x.occurrenceId}));
  assert(ids.size===r.candidateCount&&anchors.size===r.candidateCount,'Duplicate art/anchor candidates');
  const prev=committed?.meta?.acousticPositions??[],old=new Map(prev.map(x=>[x.occurrenceId,x]));
  for(const x of r.acousticPositions)if(old.has(x.occurrenceId))assert(same(old.get(x.occurrenceId),x),'Retained acoustic coordinate changed');
  assert(prev.every(x=>ids.has(x.occurrenceId)),'Missing retained acoustic coordinate');
  const added=new Set(r.addedCandidateIds);
  assert(added.size===r.addedCandidateIds.length&&added.size===r.candidateCount-prev.length&&r.acousticPositions.every(x=>old.has(x.occurrenceId)!==added.has(x.occurrenceId)),'Candidate addition mismatch');
  const candidateDigest=validatedDigest(r,t,receipt,r.candidateCount),dirtyEvidence=checkDirtyEvidence(r.dirtyEvidence,seq,t,receipt.root);
  if(committed)assert(dirtyEvidence.witness.rulerDigest===committed.meta.dirtyEvidence.witness.rulerDigest,'Frozen dirty-cell ruler changed');
  return copy({sequence:seq,observationCount:r.observationCount,candidateCount:r.candidateCount,verifiedHead:t,candidateDigest,dirtyEvidence,acousticPositions:r.acousticPositions,displayedAnchors:r.displayedAnchors,addedCandidateIds:r.addedCandidateIds});
 }
 async function discardScene(seq){
  if(closed||blocked)return;
  const expected=committed?.sequence??null,{s}=await idleStatus();
  matchBase(s);assert(s.stagedSequence===null||s.stagedSequence===seq,'Unexpected retained painter scene during recovery');
  if(s.stagedSequence===null)return;
  try{const r=await ask('discard',{sequence:seq},recoveryTimeoutMs);assert(r.status==='discarded'&&r.sequence===seq,'Malformed discard result');}
  catch(e){if(e.name!=='TimeoutError')throw e;
   const {s:now}=await idleStatus();matchBase(now);assert(now.stagedSequence===null||now.stagedSequence===seq,'Uncertain discard scene state');
   if(now.stagedSequence===seq){const r=await ask('discard',{sequence:seq},recoveryTimeoutMs);assert(r.status==='discarded'&&r.sequence===seq,'Uncertain scene discard');}
  }
  const {s:after}=await idleStatus();matchBase(after);assert(after.stagedSequence===null,'Staged scene not discarded');
 }
 async function paintLatest(seq,target,op,meta,head,verifiedReceipt){
  publish('paint');
  for(let i=0;i<maxRepaints;i++){
   guard(op);const generation=viewGeneration,v=copy(view),wanted=viewOf(v);
   let q;
   try{q=await cancellable('paint',{sequence:seq,target,viewGeneration:generation,view:wanted,width:v.width,height:v.height},op);}
   catch(e){
    if(e.name!=='TimeoutError'||closed||blocked||op.ac.signal.aborted||!currentEpoch())throw e;
    // An ACK of a bitmap may be lost after a complete Worker paint. Wait
    // until no work remains; a new paint of the same retained target is safe.
    const {s}=await idleStatus();
    matchBase(s);matchSceneEvidence(target==='active'?s.activeScene:s.stagedScene,seq,head,meta,{role:target==='active'?'active':'staged',...(target==='active'?{committedGeneration:committed.committedGeneration}:{})});continue;
   }
   let bitmap=q?.bitmap,handle=null;
   try{
    guard(op);
    assert(q.status==='painted'&&q.sequence===seq&&q.viewGeneration===generation&&same(q.view,wanted)&&q.width===v.width&&q.height===v.height&&bitmap&&typeof bitmap.close==='function'&&q.stats&&finite(q.stats.terrainCells)&&q.stats.terrainCells>0&&q.stats.terrainCells<=meta.dirtyEvidence.cellCount&&finite(q.stats.drawableObjects)&&q.stats.drawableObjects>0&&q.stats.drawableObjects<=meta.candidateCount,'Malformed paint frame');
    matchSceneEvidence(q.sceneEvidence,seq,head,meta,{role:target==='active'?'active':'staged',paintGeneration:generation,...(target==='active'?{committedGeneration:committed.committedGeneration}:{})});
    if(generation!==viewGeneration)continue;
    const frame={version:LIVE_OFFSCREEN_SCENE_CONTROLLER_VERSION,epochToken,sourceKey,sequence:seq,viewGeneration:generation,view:v,observationHead:copy(head),verifiedReceipt:copy(verifiedReceipt),scene:copy(meta),paintStats:copy(q.stats),projectionOnly:true};
    // Synchronous copy to a DETACHED handle; bitmap is always closed here.
    handle=display.prepareBitmap({bitmap,frame:copy(frame)});
    assert(handle!=null&&!thenable(handle)&&handle!==committed?.handle,'Detached synchronous display handle required');
    guard(op);if(generation!==viewGeneration)continue;
    const ready={handle,frame};handle=null;return ready;
   }finally{
    closeBitmap(bitmap);bitmap=null;
    if(handle!=null&&handle!==committed?.handle)disposeHandle(handle);
   }
  }
  throw Error('View changed repeatedly or paint ACK lost; request latest camera again');
 }
 function disposeHandle(h){try{display.dispose(h)}catch(e){cleanupErrors++;/* detached resource cleanup failure must not fabricate a new adoption */}}
 function swap(next,previous,frame,rollback=false){
  const r=display.swap({next,previous,frame:copy(frame),rollback});
  assert(!thenable(r)&&r!==false,'Display swap not confirmed synchronously');
 }
 function acceptDisplay(ready,seq,head,meta,receipt){
  const prev=committed;
  committed={sequence:seq,committedGeneration:receipt==='camera-only'?prev.committedGeneration:ready.frame.viewGeneration,meta:copy(meta),head:copy(head),verifiedReceipt:copy(ready.frame.verifiedReceipt),handle:ready.handle,evidence:{...copy(ready.frame),workerCommit:receipt,displayAdopted:true,
   authority:'locally adopted independent Offscreen surface; caller owns actual renderer confirmation'}};
  provisional=null;publish('adopted');if(prev)disposeHandle(prev.handle);return status();
 }
 async function commitWorker(seq,generation,meta,head){
  const expected=committed?.sequence??null,z=meta.candidateDigest;
  const payload={sequence:seq,viewGeneration:generation,verifiedHead:copy(head),candidateContentRoot:z.candidateContentRoot,observedRoot:z.observedRoot,nativeJournalRoot:z.nativeJournalRoot,dirtyEvidence:copy(meta.dirtyEvidence)};
  const exactCommitted=s=>{
   assert(!s.busy&&s.committedSequence===seq&&s.stagedSequence===null,'Worker commit state does not match ACK');
   matchSceneEvidence(s.activeScene,seq,head,meta,{committedGeneration:generation,paintGeneration:generation});return true;
  };
  const validateAck=r=>{
   assert(['committed','replayed'].includes(r.status)&&r.sequence===seq,'Malformed Worker commit ACK');
   matchSceneEvidence(r.activeScene,seq,head,meta,{committedGeneration:generation,paintGeneration:generation});
  };
  // If an ACK is actually received but contradicts the prepared root/head,
  // fail closed, not reconcile away the contradiction. Only missing ACK or
  // an explicit Worker operation error can require status reconciliation.
  const receive=async(ms=requestTimeoutMs)=>{
   let r;try{r=await ask('commit',payload,ms);}catch(e){return {error:e};}
   validateAck(r);let rawStatus;try{rawStatus=await ask('status',{},recoveryTimeoutMs)}catch(e){return {error:e};}exactCommitted(checkPainter(rawStatus));return {ok:true};
  };
  let first=await receive();if(first.ok)return 'ack';
  if(closed||blocked)throw first.error;
  let {s}=await idleStatus();
  if(s.committedSequence===seq){exactCommitted(s);return 'reconciled-status';}
  matchBase(s);assert(s.committedSequence===expected&&s.stagedSequence===seq,'Uncertain Worker scene commit');
  matchSceneEvidence(s.stagedScene,seq,head,meta,{role:'staged',paintGeneration:generation});
  const retry=await receive(recoveryTimeoutMs);if(retry.ok)return 'retry-ack';
  if(closed||blocked)throw retry.error;
  ({s}=await idleStatus());
  if(s.committedSequence===seq){exactCommitted(s);return 'reconciled-retry-status';}
  throw retry.error;
 }
 function rollback(ready){
  // Cannot release a visible surface if host rollback violates its contract.
  try{swap(committed?.handle??null,ready.handle,committed?.evidence??null,true);provisional=null;disposeHandle(ready.handle);}
  catch(e){fence('Display rollback failed: '+String(e?.message??e));return false;}
  return true;
 }
 async function submitWork(raw,op){
  const {m,t}=candidate(raw);guard(op);
  assert(!lastRequested||t.revision>=lastRequested.revision&&t.observationCount>=lastRequested.observationCount&&(t.revision!==lastRequested.revision||same(t,lastRequested)),'Stale or conflicting observation candidate');
  await checkStore(m,t,op);lastRequested=copy(t);await initialize(op);
  let seq=null,ready=null,swapped=false;
  try{
   await syncPrefix(m,t,op);guard(op);
   seq=++sequence;publish('scene-prepare');
   const r=await cancellable('prefix-prepare',{sequence:seq,baseSequence:committed?.sequence??null,expectedHead:t,lens,style},op);
   guard(op);
   if(['held','replayed'].includes(r.status)){
    assert(r.observationCount===t.observationCount,'Held or replayed observation count mismatch');
    validatedDigest(r,t,m.verifiedReceipt,r.status==='held'?0:committed?.meta.candidateCount);
    const s=await painterStatus();matchBase(s);assert(!s.busy&&s.stagedSequence===null,'Held scene mutated painter base');
    publish(r.status);return {status:r.status,scene:status()};
   }
   const meta=preparedMeta(r,seq,t,m.verifiedReceipt);
   const stagedStatus=await painterStatus();guard(op);matchBase(stagedStatus);assert(!stagedStatus.busy&&stagedStatus.stagedSequence===seq,'Prepared stage status missing');matchSceneEvidence(stagedStatus.stagedScene,seq,t,meta,{role:'staged'});
   ready=await paintLatest(seq,'staged',op,meta,t,m.verifiedReceipt);guard(op);
   if(ready.frame.viewGeneration!==viewGeneration)throw Error('View changed before display adoption');
   // Actual swap precedes worker commit. Report no *current* evidence while
   // provisional surface is visible until ACK/reconcile. Retain old handle.
   swap(ready.handle,committed?.handle??null,ready.frame);
   swapped=true;provisional={sequence:seq,viewGeneration:ready.frame.viewGeneration,handle:ready.handle};publish('commit-pending');
   const receipt=await commitWorker(seq,ready.frame.viewGeneration,meta,t);
   if(closed||!currentEpoch())throw abortError();
   assert(!blocked,'Painter fenced during scene commit');
   const state=acceptDisplay(ready,seq,t,meta,receipt);ready=null;
   return {status:'adopted',scene:state};
  }catch(e){
   if(swapped&&ready){
    rollback(ready);ready=null;
    // Painter may already have adopted this rejected scene: cannot reuse its
    // base against old display. Re-create a fresh controller after fence.
    fence(e);
   }else{
    if(ready)disposeHandle(ready.handle);
    if(seq!==null&&!closed&&!blocked){try{await discardScene(seq);}catch(err){fence(err);}}
   }
   throw e;
  }
 }
 async function repaintWork(op){
  guard(op);assert(committed&&initialized&&!provisional,'No committed independent scene for camera-only paint');
  const {sequence:seq,head,meta,verifiedReceipt}=committed;let ready=null,swapped=false;
  try{
   ready=await paintLatest(seq,'active',op,meta,head,verifiedReceipt);guard(op);
   const s=await painterStatus();guard(op);matchBase(s);assert(!s.busy&&s.stagedSequence===null,'Camera paint changed committed scene');matchSceneEvidence(s.activeScene,seq,head,meta,{committedGeneration:committed.committedGeneration,paintGeneration:ready.frame.viewGeneration});
   if(ready.frame.viewGeneration!==viewGeneration)throw Error('View changed before camera adoption');
   // No prefix/prepare/commit request. Paint targets already committed scene.
   swap(ready.handle,committed.handle,ready.frame);swapped=true;
   if(!currentEpoch()||closed)throw abortError();
   const state=acceptDisplay(ready,seq,head,meta,'camera-only');ready=null;
   return {status:'adopted-camera',scene:state};
  }catch(e){
   if(ready){if(swapped)rollback(ready);else disposeHandle(ready.handle);}
   if(!closed&&!blocked&&currentEpoch()&&!op.ac.signal.aborted){
    try{const {s}=await idleStatus();matchBase(s);assert(s.stagedSequence===null,'Unexpected stage during camera recovery');}catch(recovery){if(!blocked)fence(recovery);}
   }
   throw e;
  }
 }
 function run(fn,{signal}={}){
  assert(!closed&&!blocked,'Offscreen controller closed or fenced');
  if(flight)return Promise.resolve({status:'busy',scene:status()});
  const ac=new AbortController(),abort=()=>ac.abort(),op={ac,promise:null};flight=op;
  signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
  op.promise=(async()=>{
   let result;
   try{guard(op);result=await fn(op);}
   catch(e){const cancelled=op.ac.signal.aborted||closed||!currentEpoch()||e.name==='AbortError';publish(blocked?'blocked':cancelled?'cancelled':'failed');result={status:blocked?'blocked':cancelled?'cancelled':'failed',error:String(e?.message??e)};}
   finally{signal?.removeEventListener('abort',abort);if(flight===op)flight=null;publish();}
   return {...result,scene:status()};
  })();
  return op.promise;
 }
 function submit(meta,options={}){
  // Clone while accepting caller request, before any queued async step.
  return run(op=>submitWork(copy(meta),op),options);
 }
 function repaint(options={}){return run(repaintWork,options);}
 function setView(changes){
  assert(!closed&&!blocked&&changes&&Object.keys(changes).every(k=>Object.hasOwn(DEFAULT_VIEW,k)),'Invalid view change');
  const v=validatedView({...view,...changes});if(!same(v,view)){view=v;viewGeneration++;publish();}
  return {view:copy(view),viewGeneration};
 }
 function cancel(){flight?.ac.abort();}
 function dispose(){
  if(disposePromise)return disposePromise;
  closed=true;cancel();
  // Force private Worker shutdown immediately; late image messages still
  // close through the retained handler. Reject requests; current task rolls
  // back any provisional swap and waits no indefinitely missing ACK.
  if(worker){try{worker.terminate()}catch{}worker=null;}
  for(const p of pending.values()){clearTimeout(p.timer);p.reject(abortError())}pending.clear();
  disposePromise=(async()=>{
   await flight?.promise;
   if(provisional){
    // Rollback normally occurs inside work. If host violated contract avoid
    // deleting a potentially visible handle; still report teardown failure.
    blocked??='Unresolved provisional display during dispose';
   }
   if(committed&&!provisional){
    try{swap(null,committed.handle,committed.evidence,true);disposeHandle(committed.handle);committed=null;}
    catch(e){blocked??='Display release failed: '+String(e?.message??e);}
   }
   if(ownsStore&&!storeClosed){storeClosed=true;try{await store.close()}catch(e){blocked??='Read-only store release failed: '+String(e?.message??e);}}
   publish('disposed');return status();
  })();
  return disposePromise;
 }
 return Object.freeze({submit,repaint,setView,cancel,status,dispose});
}
