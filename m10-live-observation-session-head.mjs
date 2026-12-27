// Private G3 host adapter. Events are hints, never evidence: the dedicated
// reader independently verifies the durable G2 journal. No capture or map writes.
// One epoch generation at a time; new epoch retires old workers/resources.
import {createLiveJournal,expectedToken,MAX_EPOCH_SECONDS} from './m10-live-journal.mjs';
import {createLiveObservationStore} from './m10-live-observation-store.mjs';
import {createLiveObservationWorkerClient} from './m10-live-observation-worker-client.mjs';
import {createLivePrefixVerifier} from './m10-live-prefix-verifier.mjs';
import {createLiveObservationRunner} from './m10-live-observation-runner-head.mjs';
import {LIVE_BOOTSTRAP_SECONDS} from './m10-live-observation-plan.mjs';
export const LIVE_OBSERVATION_SESSION_VERSION='soundrium.live-observation-session.v1';
const int=Number.isSafeInteger;
const id=/^[A-Za-z0-9_-]{1,100}$/;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const descriptor=m=>Object.fromEntries(['sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame'].map(k=>[k,m[k]]));
const sameDescriptor=(a,b)=>!!a&&!!b&&Object.keys(a).every(k=>a[k]===b[k]);
const key=d=>d.sessionId+':'+d.epoch;
function validMeta(m){try{expectedToken(m);return true}catch{return false}}
function actualHint(e){
 const m=e?.meta,r=e?.receipt;
 if(!validMeta(m)||m.state!=='open'||m.committedFrames<=0||!r||!int(r.seq)||r.seq!==m.nextSeq-1||r.sessionId!==m.sessionId||r.epoch!==m.epoch||r.root!==m.root||r.endFrame!==m.committedFrames||r.startFrame!==r.seq*m.blockFrames||r.contextStart!==m.firstContextFrame+r.startFrame||r.contextEnd!==m.contextWatermark||!(/^[a-f0-9]{64}$/).test(r.pcmSha256)||e.durableFrames!==m.committedFrames)return null;
 return m;
}
function compact(p){
 // Keep only exact fields needed by the isolated scene stager, no legacy world
 // graph traversal or sourceHash. A projection is never a persisted source.
 return structuredClone({version:p.version,projectionOnly:true,lens:p.lens,domains:p.domains,supportedCoordinates:p.supportedCoordinates,calibrationByDomain:p.calibrationByDomain,geometryEligible:p.geometryEligible});
}
export function createLiveObservationSession({
 journalFactory=()=>createLiveJournal(),storeFactory=()=>createLiveObservationStore(),
 workerFactory=o=>createLiveObservationWorkerClient(o),runnerFactory=o=>createLiveObservationRunner(o),
 onStatus=()=>{},onProjection=()=>{},onVerifiedHead=()=>{},maxObservations=360,maxObservationBytes,batchWindows=2,projectionEvery=5,
 lens='coarse',seed=177,priorRuler=null
}={}){
 assert(int(maxObservations)&&maxObservations>=1&&maxObservations<=MAX_EPOCH_SECONDS&&int(projectionEvery)&&projectionEvery>=5&&projectionEvery<=60&&['coarse','detail'].includes(lens)&&[journalFactory,storeFactory,workerFactory,runnerFactory,onStatus,onProjection,onVerifiedHead].every(f=>typeof f==='function'),'Invalid observation session options');
 let current=null,disposed=false,generation=0;const retired=new Set(),cleanupTasks=new Set();
 const alive=s=>!disposed&&current===s&&!s.retired;
 const baseState=()=>({version:LIVE_OBSERVATION_SESSION_VERSION,descriptor:null,epochToken:null,phase:disposed?'disposed':'idle',runner:null,maxObservations,pcmJournalUntouched:true,projectionOnly:true,projectionAvailable:false,holdReason:null,recoveryNeeded:false,error:null,verifiedDurableFrames:null,verifiedJournalState:null,journalReadError:null});
 function state(s=current){
  if(!s)return baseState();
  return {...baseState(),descriptor:{...s.d},epochToken:s.epochToken,phase:s.phase,runner:s.status?structuredClone(s.status):null,projectionAvailable:!!s.projection,holdReason:s.holdReason,recoveryNeeded:s.recoveryNeeded,error:s.error,capReached:s.status?.observationCount>=maxObservations,verifiedDurableFrames:s.finalVerified?.verifiedFrames??s.status?.verifiedFrames??null,verifiedJournalState:s.finalVerified?.state??s.status?.journalState??null,journalReadError:s.journalReadError??null};
 }
 function publish(s){if(alive(s))try{onStatus(state(s))}catch{}}
 function updateProjection(s,force=false){
  if(!alive(s)||!s.runner||!s.status)return;
  const count=s.status.observationCount;
  // First supported frozen ruler may exist already when explicitly supplied.
  const minimum=priorRuler?1:LIVE_BOOTSTRAP_SECONDS;
  if((!force&&count<minimum)||(!force&&s.lastProjectionCount>=0&&count-s.lastProjectionCount<projectionEvery))return;
  if(count===s.lastProjectionCount&&!force)return;
  try{
   // Five-or-more-window cadence remains bounded; never assemble the full
   // O(n²) diagnostic graph or clone complete observations for a live preview.
   // Explicit compact runner method required; failure holds previous display.
   const p=s.runner.projectPreview({lens});
   s.lastProjectionCount=count;s.holdReason=p.domains[0]?.status??null;
   if(!p.geometryEligible)return;
   // A same-count terminal receipt can advance the ledger metadata without
   // advancing geometry. Preserve the visible sequence while offering only
   // the actual newer root token after exact verified receipt binding.
   // Optional viewer offer is independent: failure cannot suppress the
   // existing compact projection or change raw observation/capture status.
   let head=null;
   try{
    const h=s.runner.verifiedObservationHead?.();
    assert(h&&h.observationCount===count&&h.analyzedThroughFrame===s.status.analyzedFrames&&h.verifiedReceipt.verifiedFrames===s.status.verifiedFrames,'Runner head/projection mismatch');
    head=h;
   }catch{}
   const sameGeometry=s.projection?.revision===count;
   if(!sameGeometry){const projection=compact(p);s.projection={descriptor:{...s.d},epochToken:s.epochToken,sequence:++s.sequence,revision:count,projection};}
   if(head&&s.head?.metadata.metadataDigest!==head.metadataDigest){
    s.head={descriptor:{...s.d},epochToken:s.epochToken,sequence:s.projection.sequence,revision:count,metadata:head,lens,geometryEligible:true};
    if(alive(s))try{onVerifiedHead(structuredClone(s.head))}catch{}
   }
   if(!sameGeometry&&alive(s))try{onProjection(structuredClone(s.projection))}catch{}
  }catch(e){s.holdReason='projection-failed';s.error=String(e?.message??e);}
 }
 async function release(s){
  if(s.release)return s.release;
  s.release=(async()=>{
   // Stop active analysis first. The worker's AbortSignal is tied to the runner.
   try{await s.runner?.abort()}catch{}try{s.worker?.close()}catch{}
   try{await s.store?.close()}catch{}try{await s.journal?.close()}catch{}
  })();
  cleanupTasks.add(s.release);s.release.finally(()=>cleanupTasks.delete(s.release));return s.release;
 }
 function retire(s){if(!s||s.retired)return;s.retired=true;retired.add(key(s.d));void s.ready?.finally(()=>release(s));}
 function ensure(m){
  const d=descriptor(m),k=key(d);
  if(disposed||retired.has(k))return null;
  if(current&&key(current.d)===k){if(!sameDescriptor(current.d,d))return null;return current;}
  if(current&&current.d.sessionId===d.sessionId&&d.ordinal<=current.d.ordinal)return null;
  // A completely new capture epoch must not revive an old retired generation.
  // Bound page-lifetime identity retention instead of forgetting stale keys.
  if(retired.size>=128)return null;
  retire(current);
  const s={d,epochToken:'live-'+(++generation),phase:'initializing',status:null,projection:null,head:null,holdReason:'waiting-first-30',sequence:0,lastProjectionCount:-1,error:null,recoveryNeeded:false,retired:false,settled:false,lastHintRevision:-1};
  current=s;publish(s);
  s.ready=(async()=>{
   try{
    s.journal=await journalFactory();if(!alive(s))return;
    // Read real metadata before constructing observation ledger or worker.
    const actual=await s.journal.metadata(d.sessionId,d.epoch);
    assert(validMeta(actual)&&actual.committedFrames>0&&sameDescriptor(d,descriptor(actual))&&actual.originRoot===m.originRoot&&actual.committedFrames>=m.committedFrames&&actual.revision>=m.revision&&(actual.revision!==m.revision||actual.root===m.root),'Durable event not present in journal');
    if(!alive(s))return;
    s.store=await storeFactory();if(!alive(s))return;
    s.worker=await workerFactory({isCurrent:()=>alive(s)});if(!alive(s))return;
    s.runner=runnerFactory({journal:s.journal,store:s.store,descriptor:d,analyze:s.worker.analyze,batchWindows,maxObservations,maxObservationBytes,seed,priorRuler,isCurrent:()=>alive(s),onStatus:r=>{
     if(!alive(s))return;
     s.status=r;s.phase=r.phase;s.error=r.error;
     updateProjection(s);
     if(r.observationCount>=maxObservations&&r.wholeBacklog>0)s.holdReason='observation-cap-reached';
     publish(s);
    }});
    s.runner.notifyDurable();
   }catch(e){if(alive(s)){s.phase='failed';s.error=String(e?.message??e);s.recoveryNeeded=true;publish(s)}}
   finally{if(!alive(s))void release(s)}
  })();
  return s;
 }
 function notifyDurable(e){
  const m=actualHint(e);if(!m)return false;
  const s=ensure(m);if(!s||s.settled)return false;
  if(m.revision<s.lastHintRevision)return false;
  s.lastHintRevision=m.revision;
  s.runner?.notifyDurable();return true;
 }
 async function settle(result){
  if(disposed||!result||!id.test(result.sessionId??'')||!id.test(result.epoch??''))return state();
  const m=result.meta;
  let s=current&&key(current.d)===key(result)?current:null;
  // Missing all notifications: an ACKed terminal metadata snapshot is sufficient
  // wake evidence (the journal itself must still be independently verified).
  if(!s&&validMeta(m)&&m.sessionId===result.sessionId&&m.epoch===result.epoch&&(m.committedFrames>0||result.status==='recovery-needed'||result.receiptUncertain===true)&&result.durableFrames===m.committedFrames)s=ensure(m);
  if(!s||!alive(s))return state();
  if(s.settlePromise)return s.settlePromise;
  s.settlePromise=(async()=>{
   await s.ready;if(!alive(s))return state();
   s.recoveryNeeded=result.status==='recovery-needed'||result.receiptUncertain===true;
   if(s.runner){
    const r=await s.runner.drain();if(!alive(s))return state();
    s.status=r;s.phase=r.phase;s.error=r.error;
    // An apparently complete UI result is not a sealed journal unless reader
    // sees it. Do not write a seal or falsely claim completion.
    if(r.phase==='failed'||r.phase==='aborted'){
     // A cap or failed analysis may stop receipt advances before capture stops.
     // Reconcile once at finalization with an independent cold read; never
     // claim these newly verified PCM frames are analyzed observations.
     try{s.finalVerified=await createLivePrefixVerifier(s.journal,s.d).cold();}
     catch(e){s.journalReadError=String(e?.message??e);}
     if(!alive(s))return state();
    }
    const sealed=['complete','interrupted'].includes(s.finalVerified?.state??r.journalState);
    if(!sealed||r.phase==='failed'||r.phase==='aborted')s.recoveryNeeded=true;
    updateProjection(s,true);
    if(r.observationCount>=maxObservations&&Math.floor((s.finalVerified?.verifiedFrames??r.verifiedFrames)/s.d.sampleRate)>r.observationCount)s.holdReason='observation-cap-reached';
    s.settled=true;
    if(sealed&&r.phase==='drained')s.phase='settled';
    await release(s);
   }else{s.recoveryNeeded=true;s.settled=true;await release(s);}
   publish(s);return state();
  })();
  return s.settlePromise;
 }
 async function abort(){const s=current;if(s){retire(s);current=null;await s.ready;await release(s)}return state();}
 async function dispose(){disposed=true;await abort();await Promise.all([...cleanupTasks]);return state();}
 function lastProjection(){return current?.projection?structuredClone(current.projection):null}
 // A stale, failed, or retired epoch cannot make a new scene candidate.
 // On normal settle release() may close the runner, but the accepted frozen
 // head remains valid and an independent read-only store can reopen it.
 function lastVerifiedHead(){
  const s=current;if(!s||!alive(s)||!s.head||['failed','aborted'].includes(s.status?.phase))return null;
  return structuredClone(s.head);
 }
 return Object.freeze({notifyDurable,settle,abort,dispose,state,lastProjection,lastVerifiedHead});
}
