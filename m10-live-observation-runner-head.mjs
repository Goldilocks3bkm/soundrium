// G3 private coordinator; journal remains capture authority. No microphone,
// legacy asset/world mutation, or auto-resume. Events are merely wake hints.
// A single coordinator per epoch is expected; competing writers fail closed.
import {createLivePrefixVerifier} from './m10-live-prefix-verifier.mjs';
import {createLiveObservationPlan} from './m10-live-observation-plan.mjs';
import {expectedObservationToken,canonicalObservationData} from './m10-live-observation-store.mjs';
import {analyzeLiveWindow,readLiveWindows} from './m10-live-analysis-reader.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_OBSERVATION_RUNNER_VERSION='soundrium.live-observation-runner.v1';
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const same=(a,b)=>canonicalObservationData(a)===canonicalObservationData(b);
const pause=()=>new Promise(r=>setTimeout(r,0));
export function createLiveObservationRunner({journal,store,descriptor,analyze=analyzeLiveWindow,batchWindows=2,priorRuler,seed=177,maxObservations=360,maxObservationBytes,isCurrent=()=>true,onStatus=()=>{}}={}){
 assert(Number.isSafeInteger(batchWindows)&&batchWindows>=1&&batchWindows<=16&&typeof analyze==='function'&&typeof isCurrent==='function'&&typeof onStatus==='function','Invalid observation runner options');
 const d=structuredClone(descriptor),{sessionId,epoch,sampleRate}=d;
 const verifier=createLivePrefixVerifier(journal,d),ac=new AbortController(),signal=ac.signal;
 let active=null,pending=false,plan=null,meta=null,receipt=null,phase='idle',error=null,closed=false;
 let count=0,analyzedFrames=0,verifiedFrames=0,journalState=null;
 function status(){return {version:LIVE_OBSERVATION_RUNNER_VERSION,sessionId,epoch,phase,error,busy:!!active,pending,verifiedFrames,analyzedFrames,observationCount:count,journalState,residualFrames:verifiedFrames%sampleRate,wholeBacklog:Math.max(0,Math.floor(verifiedFrames/sampleRate)-count),projectionOnly:true};}
 function guard(){checkAbort(signal);if(!isCurrent()){ac.abort();checkAbort(signal)}}
 function publish(){if(!signal.aborted&&isCurrent())try{onStatus(status())}catch{}}
 function setPhase(v){phase=v;publish()}
 function updateMeta(m){meta=m;count=m.observationCount;analyzedFrames=m.analyzedThroughFrame;}
 function updateReceipt(r){receipt=r;verifiedFrames=r.verifiedFrames;journalState=r.state;}
 // On restart both ledgers must independently verify before saved observations
 // enter a projection. The prior receipt is structurally re-bound to the fresh
 // verified G2 lineage; underlying authorship remains the store trust boundary.
 async function restore(){
  setPhase('cold-verify');guard();
  const started=await store.startEpoch(d,{maxObservations,maxObservationBytes,signal});guard();
  const m=started.meta,r=await verifier.cold({signal});guard();
  const verified=await store.verify(sessionId,epoch,{snapshot:m,signal});
  guard();assert(verified.isCurrent,'Concurrent observation writer during restore');
  const candidate=createLiveObservationPlan({seed,maxObservations,maxEpochs:1});
  candidate.registerEpoch(d,{priorRuler});
  if(m.verifiedReceipt){
   const old=m.verifiedReceipt,snap=verifier.snapshotFor(r);
   candidate.advanceVerifiedPrefix(old);
   if(old.revision<r.revision){
    assert(old.state==='open'&&old.revision<=snap.nextSeq,'Old receipt cannot extend to current journal');
    const p=await journal.readPage(sessionId,epoch,{snapshot:snap,cursorSeq:old.revision,limit:1});guard();
    const anchor=p.records[0]?.previousRoot??p.lastLeafRoot;
    const boundary=p.records[0]?.startFrame??snap.committedFrames;
    assert(p.prefixRoot===r.root&&anchor===old.root&&boundary===old.verifiedFrames,'Stored observation receipt not on current journal lineage');
   }
  }
  candidate.advanceVerifiedPrefix(r);
  let frame=0;
  while(frame<m.analyzedThroughFrame){
   const p=await store.readPage(sessionId,epoch,{snapshot:m,cursorFrame:frame,signal});guard();
   for(const rec of p.records){assert(rec.startFrame===frame,'Observation restoration gap');candidate.addVerifiedObservation(rec.observation);frame=rec.endFrame;}
   assert(p.nextCursor===(frame<m.analyzedThroughFrame?frame:null),'Observation restoration cursor mismatch');
   await pause();guard();
  }
  assert(frame===m.analyzedThroughFrame,'Observation restoration watermark mismatch');
  const current=(await store.advanceVerifiedPrefix(expectedObservationToken(m),r,{signal})).meta;guard();
  assert(current.analyzedThroughFrame===m.analyzedThroughFrame,'Concurrent observation writer');
  plan=candidate;updateMeta(current);updateReceipt(r);publish();
 }
 async function refresh(){
  setPhase('verify-prefix');guard();
  const r=await verifier.advance(receipt,{signal});guard();
  if(r!==receipt){
   const m=(await store.advanceVerifiedPrefix(expectedObservationToken(meta),r,{signal})).meta;guard();
   assert(m.analyzedThroughFrame===meta.analyzedThroughFrame,'Concurrent observation writer');
   plan.advanceVerifiedPrefix(r);updateMeta(m);updateReceipt(r);publish();
  }
 }
 async function persist(o){
  const before=meta;
  try{return (await store.append(expectedObservationToken(before),o,{signal})).meta;}
  catch(e){
   guard();
   // A lost ACK is distinguishable only by verifying the exact newly saved
   // occurrence and exactly one revision advance; never assume success.
   const m=await store.metadata(sessionId,epoch,{signal});guard();
   if(!m||m.revision!==before.revision+1||m.analyzedThroughFrame!==o.endFrame||m.observationCount!==before.observationCount+1)throw e;
   const v=await store.verify(sessionId,epoch,{snapshot:m,signal});guard();
   assert(v.isCurrent,'Concurrent observation writer after ambiguous commit');
   const p=await store.readPage(sessionId,epoch,{snapshot:m,cursorFrame:o.startFrame,limit:1,signal});guard();
   assert(p.records.length===1&&same(p.records[0].observation,o),'Ambiguous observation commit mismatch');
   return m;
  }
 }
 async function batch(){
  // The detailed-observation count cap is deliberate, not a storage or
  // analysis failure. Keep verifying later raw PCM receipt extensions and
  // seals, but never request an unsupported detail window beyond this cap.
  // wholeBacklog reports the unprocessed complete windows separately.
  const target=Math.min(Math.floor(receipt.verifiedFrames/sampleRate),maxObservations)*sampleRate;
  if(meta.analyzedThroughFrame>=target)return false;
  const stop={};let n=0;
  const snapshot=verifier.snapshotFor(receipt);
  setPhase('analyze');
  try{
   await readLiveWindows(journal,{snapshot,fromFrame:meta.analyzedThroughFrame,signal,limit:4,onWindow:async w=>{
    guard();assert(w.startFrame===meta.analyzedThroughFrame&&w.endFrame<=target,'Unexpected reader watermark');
    const keys=['sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','occurrenceId','pcmSha256'];
    const expected=Object.fromEntries(keys.map(k=>[k,w[k]]));
    const o=structuredClone(await analyze(w,{signal}));guard();
    // Worker can transfer the PCM buffer or mutate its received object, but
    // the result must describe exactly the original occurrence identity.
    for(const k of keys)assert(o?.[k]===expected[k],'Analysis result belongs to another window');
    setPhase('preserve');const m=await persist(o);guard();
    assert(m.analyzedThroughFrame===o.endFrame&&m.observationCount===meta.observationCount+1,'Concurrent observation writer');
    plan.addVerifiedObservation(o);updateMeta(m);publish();n++;
    if(n>=batchWindows||meta.analyzedThroughFrame>=target)throw stop;
    setPhase('analyze');
   }});
  }catch(e){if(e!==stop)throw e;}
  return meta.analyzedThroughFrame<target;
 }
 async function run(){
  try{
   do{
    pending=false;guard();
    if(!plan)await restore();else await refresh();
    if(await batch())pending=true;
    await pause();guard();
   }while(pending);
   setPhase('drained');
  }catch(e){phase=signal.aborted||!isCurrent()?'aborted':'failed';error=phase==='failed'?String(e?.message??e):null;pending=false;publish();}
 }
 function notifyDurable(){
  if(closed||signal.aborted||!isCurrent()||phase==='failed')return false;
  pending=true;
  if(!active){
   active=Promise.resolve().then(run).finally(()=>{active=null;publish();if(pending&&!closed)notifyDurable()});
  }
  return true;
 }
 async function drain(){
  notifyDurable();while(active)await active;return status();
 }
 async function abort(){closed=true;pending=false;ac.abort();if(active)await active;phase='aborted';return status();}
 function project(options){guard();assert(plan,'Observation prefix not restored');return plan.project(options)}
 function projectPreview(options){guard();assert(plan,'Observation prefix not restored');return plan.projectPreview(options)}
 // Return only the ledger snapshot actually accepted by this runner after
 // raw journal verification and plan admission. No mutable store or raw bytes.
 // The consumer must independently verify suffix pages against this snapshot.
 function verifiedObservationHead(){
  guard();if(closed||phase==='failed'||phase==='aborted'||!meta||!receipt||!plan)return null;
  assert(same(meta.verifiedReceipt,plan.snapshot().epochs[0].receipt)&&meta.observationCount===count&&meta.analyzedThroughFrame===analyzedFrames&&receipt.verifiedFrames===verifiedFrames,'Unbound observation head');
  return structuredClone(meta);
 }
 return Object.freeze({notifyDurable,drain,abort,status,project,projectPreview,verifiedObservationHead});
}
