// G3 experimental live-garden DISPLAY contract only. No PCM, observations,
// M9 world, asset or project persistence enters this module. A host must bind
// a genuine verified runner projection and a detached renderer to it.
import {LIVE_PLAN_VERSION,liveSourceKey} from './m10-live-observation-plan.mjs';
import {liveOccurrenceId,LIVE_WINDOW_VERSION} from './m10-live-analysis-reader.mjs';
import {OBSERVER_VERSION} from './observer-motion.mjs';
import {MAX_EPOCH_SECONDS} from './m10-live-journal.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_SCENE_REVISION_VERSION='soundrium.live-scene-revision.v1';
export const MAX_LIVE_SCENE_CHUNK=64;
const int=Number.isSafeInteger,nonneg=x=>int(x)&&x>=0,finite=Number.isFinite;
const assert=(v,m)=>{if(!v)throw Error(m)};
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const keys=(o,expected)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===expected.length&&expected.every(k=>Object.prototype.hasOwnProperty.call(o,k));
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const tuple=x=>Array.isArray(x)?'['+x.map(tuple).join(',')+']':typeof x==='number'?'d'+(Object.is(x,-0)?'-0':String(x))+';':JSON.stringify(x);
const equal=(a,b)=>tuple(a)===tuple(b);
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(tuple(value)))),x=>x.toString(16).padStart(2,'0')).join('');
const CAL_KEYS=['version','lens','dimension','center','basis','bounds','worldLimits','eigenvalues','threshold','thresholdQuantile','referenceCount','referencePairCount','referenceIds','uncalibrated','thresholdDefinition','rank','comparisonDomain'];
const COORD_KEYS=['occurrenceId','sourceKey','projectionDomain','x','y','z','rank','notComparable'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const worldLimits=[35,12,35];
function fixedDescriptor(raw,lens){
 assert(raw&&typeof raw.sessionId==='string'&&ID.test(raw.sessionId)&&typeof raw.epoch==='string'&&ID.test(raw.epoch)&&int(raw.sampleRate)&&raw.sampleRate>=8000&&raw.sampleRate<=192000&&[1,2].includes(raw.channels)&&['coarse','detail'].includes(lens),'Invalid live-garden identity/lens');
 const {sessionId,epoch,sampleRate,channels}=raw;
 return Object.freeze({sessionId,epoch,sampleRate,channels,lens,sourceKey:liveSourceKey(raw)});
}
function domainFor(value,d){
 assert(typeof value==='string'&&value.length<=2048,'Invalid live projection domain');
 let x;try{x=JSON.parse(value);}catch{throw Error('Invalid live projection domain');}
 assert(Array.isArray(x)&&x.length===8&&x[0]===LIVE_PLAN_VERSION&&x[1]==='epoch-domain'&&x[2]===d.sessionId&&x[3]===d.epoch&&x[4]===d.sampleRate&&x[5]===d.channels&&typeof x[6]==='string'&&x[7]===OBSERVER_VERSION&&JSON.stringify(x)===value,'Foreign live projection domain');
 const rate=d.sampleRate,w=Math.round(rate*.064),hop=Math.round(rate*.016),fftSize=2**Math.ceil(Math.log2(w));
 assert(x[6]==='m0.source-rate.erb32-nested8.v1|fs='+rate+'|band=20:'+Math.min(7000,rate/2)+'|w='+w+'|hop='+hop+'|fft='+fftSize,'Incompatible live measurement domain');
 return value;
}
// A ruler digest is not a source/PCM hash. Explicitly enumerate the frozen
// calibration fields, with exact binary64 decimal round trips (including -0).
function rulerTuple(c,d,domain,rank,max){
 const n=d.lens==='coarse'?8:32;
 assert(keys(c,CAL_KEYS)&&c.version==='field-sonar-world/1'&&c.lens===d.lens&&c.comparisonDomain===domain&&c.dimension===n&&c.rank===rank&&int(rank)&&rank>=3&&rank<=n&&vec(c.center,n)&&Array.isArray(c.basis)&&c.basis.length===3&&c.basis.every(v=>vec(v,n))&&vec(c.bounds,3)&&c.bounds.every(x=>x>0)&&equal(c.worldLimits,worldLimits)&&vec(c.eigenvalues,n)&&c.eigenvalues.every((x,i)=>x>=0&&(!i||x<=c.eigenvalues[i-1]))&&c.eigenvalues.filter(x=>x>1e-12).length===rank&&finite(c.threshold)&&c.threshold>=0&&c.threshold<=1+1e-12&&finite(c.thresholdQuantile)&&c.thresholdQuantile===.15&&c.uncalibrated===true&&typeof c.thresholdDefinition==='string'&&c.thresholdDefinition.length<=256&&int(c.referenceCount)&&c.referenceCount>=rank+1&&c.referenceCount<=max&&c.referencePairCount===c.referenceCount*(c.referenceCount-1)/2&&Array.isArray(c.referenceIds)&&c.referenceIds.length===c.referenceCount&&c.referenceIds.every(x=>typeof x==='string'&&x.length>0&&x.length<=512)&&new Set(c.referenceIds).size===c.referenceCount,'Invalid or rank-deficient frozen live ruler');
 for(let i=0;i<3;i++)for(let j=i;j<3;j++)assert(Math.abs(dot(c.basis[i],c.basis[j])-Number(i===j))<1e-7,'Invalid ruler basis');
 return structuredClone(CAL_KEYS.map(k=>c[k]));
}
function occurrence(row,d,domain){
 assert(keys(row,COORD_KEYS)&&row.sourceKey===d.sourceKey&&row.projectionDomain===domain&&typeof row.occurrenceId==='string'&&row.occurrenceId.length<=512&&typeof row.notComparable==='boolean','Foreign/invalid supported coordinate');
 const prefix=LIVE_WINDOW_VERSION+':'+d.sessionId+':'+d.epoch+':';assert(row.occurrenceId.startsWith(prefix),'Foreign occurrence identity');
 const [start,end,...extra]=row.occurrenceId.slice(prefix.length).split(':'),startFrame=Number(start),endFrame=Number(end);
 assert(!extra.length&&nonneg(startFrame)&&int(endFrame)&&startFrame%d.sampleRate===0&&endFrame===startFrame+d.sampleRate&&row.occurrenceId===liveOccurrenceId({sessionId:d.sessionId,epoch:d.epoch,startFrame,endFrame}),'Invalid live occurrence support');
 if(row.notComparable)assert(row.rank===0&&[row.x,row.y,row.z].every(x=>x===null),'Unsupported observation must not acquire coordinates');
 else assert(row.rank===3&&[row.x,row.y,row.z].every((x,i)=>finite(x)&&Math.abs(x)<=worldLimits[i]),'Unsupported axes or invalid coordinates');
 return {occurrenceId:row.occurrenceId,startFrame,endFrame,position:row.notComparable?null:[row.x,row.y,row.z]};
}
// Extract a compact snapshot synchronously before any async stage or hash.
// Deliberately never traverse numericWorld (quadratic graph, legacy names),
// nor treat supported coordinate input as journal-authoritative observations.
function compactProjection(projection,d,max){
 assert(projection?.version===LIVE_PLAN_VERSION&&projection.projectionOnly===true&&projection.lens===d.lens&&Array.isArray(projection.domains)&&projection.domains.length===1&&Array.isArray(projection.supportedCoordinates),'Live runner projection must contain one isolated epoch');
 const q=projection.domains[0],domain=domainFor(q.projectionDomain,d),count=q.canonicalObservations,rank=q.rank;
 assert(q.sourceKey===d.sourceKey&&nonneg(count)&&count<=max&&nonneg(q.comparableObservations)&&q.comparableObservations<=count&&(rank===null||nonneg(rank)&&rank<=(d.lens==='coarse'?8:32))&&q.unsupportedAxes===(rank===null?null:3-Math.min(rank,3))&&typeof q.geometryEligible==='boolean'&&typeof q.status==='string'&&q.status.length<=128&&typeof projection.geometryEligible==='boolean'&&projection.geometryEligible===q.geometryEligible,'Invalid live domain summary');
 if(!q.geometryEligible){
  assert(rank===null||rank<3||count===0||q.comparableObservations===0,'Contradictory held live domain');
  // No geometry, no surrogate occurrence IDs. Numeric-only coordinates may
  // have fewer supported axes, but they never enter the geometry stage.
  assert(projection.supportedCoordinates.length<=count,'Oversized held projection');
  const selected=projection.calibrationByDomain?.[domain]?.[d.lens];
  const ruler=rank>=3&&selected?rulerTuple(selected,d,domain,rank,MAX_EPOCH_SECONDS):null;
  return {held:true,domain,rank,count,comparable:q.comparableObservations,reason:q.status,rows:[],ruler};
 }
 assert(int(rank)&&rank>=3&&count>0&&q.comparableObservations>0&&q.status==='rank-supported-numeric-plan'&&projection.supportedCoordinates.length===count&&projection.calibrationByDomain&&Object.keys(projection.calibrationByDomain).length===1&&own(projection.calibrationByDomain,domain),'Invalid geometry-eligible live domain');
 const rows=projection.supportedCoordinates.map(r=>occurrence(r,d,domain)).sort((a,b)=>a.startFrame-b.startFrame);
 for(let i=0;i<rows.length;i++)assert(rows[i].startFrame===i*d.sampleRate,'Missing, duplicate or noncontiguous occurrence');
 assert(rows.filter(r=>r.position!==null).length===q.comparableObservations,'Comparable coordinate count mismatch');
 return {held:false,domain,rank,count,comparable:q.comparableObservations,reason:null,rows,ruler:rulerTuple(projection.calibrationByDomain[domain]?.[d.lens],d,domain,rank,MAX_EPOCH_SECONDS)};
}
async function sealCandidate(p,d,epochToken,sequence,revision){
 const rulerHash=p.ruler===null?null:await digest([LIVE_SCENE_REVISION_VERSION,'ruler',p.ruler]);
 const occurrenceHash=p.held?null:await digest([LIVE_SCENE_REVISION_VERSION,'display-occurrences',p.rows.map(r=>r.occurrenceId)]);
 const contentHash=await digest([LIVE_SCENE_REVISION_VERSION,'display-only',d.sourceKey,d.lens,p.domain,p.rank,p.count,p.comparable,p.held,p.reason,rulerHash,occurrenceHash,p.rows.map(r=>[r.occurrenceId,r.startFrame,r.endFrame,r.position])]);
 const revisionHash=await digest([LIVE_SCENE_REVISION_VERSION,'display-revision',revision,contentHash]);
 const rows=Object.freeze(p.rows.map(r=>Object.freeze({...r,position:r.position===null?null:Object.freeze(r.position.slice())})));
 const points=Object.freeze(rows.filter(r=>r.position!==null));
 return Object.freeze({version:LIVE_SCENE_REVISION_VERSION,projectionOnly:true,epochToken,sequence,revision,sourceKey:d.sourceKey,projectionDomain:p.domain,lens:d.lens,rank:p.rank,observationCount:p.count,comparableObservationCount:p.comparable,drawableCount:points.length,heldCount:p.count-points.length,held:p.held,holdReason:p.reason,rulerHash,occurrenceHash,contentHash,revisionHash,rows,points});
}
function assertExtension(old,next){
 if(!old)return;
 assert(next.revision>=old.revision,'Stale display revision');
 assert(next.observationCount>=old.observationCount,'Display occurrence rollback');
 if(next.revision===old.revision)assert(next.contentHash===old.contentHash,'Conflicting display revision');
 assert(next.projectionDomain===old.projectionDomain&&(old.rank===null||old.rank===next.rank),'Frozen domain rank changed');
 if(old.held){assert(old.rulerHash===null||old.rulerHash===next.rulerHash,'Frozen held ruler changed');return;}
 assert(!next.held&&next.rulerHash===old.rulerHash&&next.projectionDomain===old.projectionDomain&&next.rows.length>=old.rows.length,'Frozen ruler or held-domain conflict');
 for(let i=0;i<old.rows.length;i++){
  const a=old.rows[i],b=next.rows[i];assert(a.occurrenceId===b.occurrenceId&&a.startFrame===b.startFrame&&a.endFrame===b.endFrame&&equal(a.position,b.position),'Existing live coordinate moved or disappeared');
 }
}
const defaultYield=()=>new Promise(r=>setTimeout(r,0));
const thenable=x=>x!=null&&typeof x.then==='function';
// Host contract:
// prepare({candidate,signal}) returns a new DETACHED handle, never visible.
// draw({handle,points,offset,candidate,signal}) writes detached handle only.
// commit({handle,previousHandle,candidate,view}) is synchronous and atomic
// (e.g. a single detached-canvas swap); on failure it changes nothing visible.
// dispose({handle,reason,candidate}) releases only that handle; must never
// mutate the live scene. If prepare throws before returning, clean its own
// partial allocations. Cancellation cannot undo arbitrary host side effects.
// getView() is synchronous and sampled once immediately before commit.
export function createLiveSceneStager({descriptor,epochToken,lens='coarse',maxObservations=360,chunkSize=MAX_LIVE_SCENE_CHUNK,prepare,draw,commit,dispose,getView=()=>null,yieldFrame=defaultYield,isCurrent=()=>true}={}){
 const d=fixedDescriptor(descriptor,lens);
 assert(typeof epochToken==='string'&&ID.test(epochToken)&&int(maxObservations)&&maxObservations>=1&&maxObservations<=MAX_EPOCH_SECONDS&&int(chunkSize)&&chunkSize>=1&&chunkSize<=MAX_LIVE_SCENE_CHUNK&&[prepare,draw,commit,dispose,getView,yieldFrame,isCurrent].every(x=>typeof x==='function'),'Invalid live-scene staging config');
 assert(commit.constructor?.name!=='AsyncFunction'&&getView.constructor?.name!=='AsyncFunction','Commit and view capture must be synchronous');
 let highest=-1,highestRevision=-1,pending=null,active=null,running=false,closed=false,adopted=null,adoptedHandle=null,lastAccepted=null;
 const result=(status,request,extra={})=>Object.freeze({status,epochToken,sequence:request?.sequence??null,revision:request?.revision??null,...extra});
 const current=()=>{try{return isCurrent()===true;}catch{return false;}};
 const guard=req=>{checkAbort(req.ac.signal);if(closed||req.sequence!==highest||!current()){req.ac.abort();checkAbort(req.ac.signal)}};
 const canceled=req=>req.ac.signal.aborted||closed||req.sequence!==highest||!current();
 function settle(req,value){req.externalSignal?.removeEventListener('abort',req.onAbort);req.resolve(value);}
 function cancelPending(reason){if(pending){const req=pending;pending=null;req.ac.abort();settle(req,result(reason,req));}}
 async function release(handle,reason,candidate){try{await dispose({handle,reason,candidate});return null;}catch(e){return String(e?.message??e)}}
 async function stage(req){
  let handle=null,candidate=null;
  try{
   guard(req);candidate=await sealCandidate(req.compact,d,epochToken,req.sequence,req.revision);guard(req);
   if(lastAccepted&&candidate.revision<lastAccepted.revision)return result('stale-revision',req);
   assertExtension(lastAccepted,candidate);if(adopted&&adopted!==lastAccepted)assertExtension(adopted,candidate);
   if(candidate.held){lastAccepted=candidate;return result('held',req,{candidate,current:adopted});}
   if(adopted&&candidate.contentHash===adopted.contentHash){lastAccepted=candidate;return result('replayed',req,{candidate,current:adopted});}
   handle=await prepare({candidate,signal:req.ac.signal});
   if(handle===adoptedHandle||handle===null||typeof handle!=='object'){handle=null;throw Error('Prepare did not return a new detached handle');}guard(req);
   for(let offset=0;offset<candidate.points.length;offset+=chunkSize){
    const points=Object.freeze(candidate.points.slice(offset,offset+chunkSize));
    await draw({handle,points,offset,candidate,signal:req.ac.signal});guard(req);
    await yieldFrame();guard(req);
   }
   // Commit fence: no await between latest view read, stale/abort guard and
   // atomic synchronous commit. Once commit starts, the swap is linearized.
   const view=getView();assert(!thenable(view),'View capture must be synchronous');guard(req);
   const old=adopted,oldHandle=adoptedHandle;
   const committed=commit({handle,previousHandle:oldHandle,candidate,view});
   assert(!thenable(committed)&&committed!==false,'Commit must be synchronous and atomic');
   adopted=candidate;adoptedHandle=handle;lastAccepted=candidate;handle=null;
   const cleanupError=oldHandle==null?null:await release(oldHandle,'retired',old);
   return result('adopted',req,{candidate,cleanupError});
  }catch(e){
   const cleanupError=handle==null?null:await release(handle,'discarded',candidate);
   return result(canceled(req)||e?.name==='AbortError'?'cancelled':'failed',req,{error:String(e?.message??e),cleanupError,current:adopted});
  }
 }
 async function pump(){
  if(running)return;running=true;
  try{while(pending){const req=pending;pending=null;active=req;const out=await stage(req);active=null;settle(req,out);}}finally{running=false;if(pending)void pump();}
 }
 function submit({epochToken:token,sequence,revision,projection}={}, {signal}={}){
  const request={sequence,revision};
  if(closed||token!==epochToken||!current())return Promise.resolve(result('stale-epoch',request));
  if(!nonneg(sequence)||!nonneg(revision))return Promise.resolve(result('failed',request,{error:'Invalid live scene sequence/revision'}));
  if(sequence<=highest)return Promise.resolve(result('stale-sequence',request));
  if(signal?.aborted)return Promise.resolve(result('cancelled',request));
  if(revision<highestRevision)return Promise.resolve(result('stale-revision',request));
  let compact;try{compact=compactProjection(projection,d,maxObservations);assert(revision>=compact.count,'Revision precedes canonical observations');}catch(e){return Promise.resolve(result('failed',request,{error:String(e?.message??e),current:adopted}));}
  // Keep one active and at most the most recent pending compact snapshot.
  // A malformed request never displaces a healthy in-flight candidate.
  highest=sequence;highestRevision=revision;cancelPending('superseded');active?.ac.abort();
  return new Promise(resolve=>{
   const ac=new AbortController(),onAbort=()=>ac.abort(),req={sequence,revision,compact,ac,resolve,externalSignal:signal,onAbort};
   signal?.addEventListener('abort',onAbort,{once:true});if(signal?.aborted)onAbort();pending=req;void pump();
  });
 }
 function cancel(){cancelPending('cancelled');active?.ac.abort();}
 function close(){closed=true;cancel();} // intentionally keeps last visible scene intact
 return Object.freeze({submit,cancel,close,get current(){return adopted},get latestAccepted(){return lastAccepted},get busy(){return !!active||!!pending},get highestSequence(){return highest}});
}
