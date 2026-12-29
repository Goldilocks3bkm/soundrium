// G3a compact DISPLAY projection only. This is the pinned coordinate transform
// of world-field.mjs (field-sonar-world/1) with an ALREADY FROZEN ruler. It
// never fits a ruler, computes acoustic distances/edges, builds numericWorld,
// changes observations, or adopts a formal scene/world. The full existing
// plan.project remains a correctness oracle and formal graph diagnostic.
// Integrate only inside the verified observation plan after durable append;
// pass canonicalRows(s) by reference, not plan.canonicalObservations() (which
// clones whole numeric measurements). This module reads only compact fields.
import {LIVE_WINDOW_VERSION,LIVE_OBSERVATION_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {OBSERVER_VERSION} from './observer-motion.mjs';
import {MAX_EPOCH_SECONDS,LIVE_JOURNAL_VERSION} from './m10-live-journal.mjs';
export const LIVE_PREVIEW_PROJECTION_VERSION='soundrium.live-preview-projection.v1';
// Pinned output contract, deliberately not imported from observation-plan to
// avoid a module cycle when that plan opts into this compact function.
const PLAN_VERSION='soundrium.live-observation-plan.v1',SOURCE_VERSION='soundrium.live-source.v1',MEASUREMENT_VERSION='m0.source-rate.erb32-nested8.v1',CAL_VERSION='field-sonar-world/1';
const BOOTSTRAP_SECONDS=30,DIMENSIONS={coarse:8,detail:32},WORLD_LIMITS=[35,12,35],LENSES=['coarse','detail'];
const int=Number.isSafeInteger,nonneg=x=>int(x)&&x>=0,finite=Number.isFinite;
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const vec=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(finite);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const order=(a,b)=>cmp(a.descriptor.sessionId,b.descriptor.sessionId)||a.descriptor.ordinal-b.descriptor.ordinal||cmp(a.descriptor.epoch,b.descriptor.epoch);
function lensName(l){return l==='coarse'||l==='texture-coarse'?'coarse':l==='detail'||l==='texture-detail'||l==='texture'?'detail':null;}
function validDescriptor(d){
 assert(d&&typeof d.sessionId==='string'&&ID.test(d.sessionId)&&typeof d.epoch==='string'&&ID.test(d.epoch)&&nonneg(d.ordinal)&&int(d.sampleRate)&&d.sampleRate>=8000&&d.sampleRate<=192000&&[1,2].includes(d.channels)&&nonneg(d.firstContextFrame),'Invalid verified epoch descriptor');
 const fs=d.sampleRate,w=Math.round(fs*.064),hop=Math.round(fs*.016),fft=2**Math.ceil(Math.log2(w));
 const md=MEASUREMENT_VERSION+'|fs='+fs+'|band=20:'+Math.min(7000,fs/2)+'|w='+w+'|hop='+hop+'|fft='+fft;
 const sk=SOURCE_VERSION+':'+d.sessionId+':'+d.epoch,domain=JSON.stringify([PLAN_VERSION,'epoch-domain',d.sessionId,d.epoch,fs,d.channels,md,OBSERVER_VERSION]);
 assert(d.sourceKey===sk&&d.projectionDomain===domain&&d.measurementVersion===MEASUREMENT_VERSION&&d.measurementDomain===md&&d.observerVersion===OBSERVER_VERSION,'Foreign plan descriptor/domain');
}
function validateCal(c,kind,d,rank){
 const n=DIMENSIONS[kind],refs=c?.referenceIds;
 assert(c?.version===CAL_VERSION&&c.lens===kind&&c.dimension===n&&c.comparisonDomain===d.projectionDomain&&int(rank)&&rank>=0&&rank<=n&&c.rank===rank&&vec(c.center,n)&&Array.isArray(c.basis)&&c.basis.length===3&&c.basis.every(v=>vec(v,n))&&vec(c.bounds,3)&&c.bounds.every(x=>x>0)&&vec(c.worldLimits,3)&&c.worldLimits.every((x,i)=>x===WORLD_LIMITS[i])&&vec(c.eigenvalues,n)&&c.eigenvalues.every((x,i)=>x>=0&&(!i||x<=c.eigenvalues[i-1]))&&c.eigenvalues.filter(x=>x>1e-12).length===rank&&finite(c.threshold)&&c.threshold>=0&&c.threshold<=1+1e-12&&int(c.referenceCount)&&c.referenceCount>=2&&c.referencePairCount===c.referenceCount*(c.referenceCount-1)/2&&Array.isArray(refs)&&refs.length===c.referenceCount&&refs.every(x=>typeof x==='string'&&x.length>0)&&new Set(refs).size===refs.length,'Invalid frozen live ruler');
 for(let i=0;i<3;i++)for(let j=i;j<3;j++)assert(Math.abs(dot(c.basis[i],c.basis[j])-Number(i===j))<=1e-7,'Invalid frozen basis');
}
function validateRow(r,d,i){
 const startFrame=i*d.sampleRate,endFrame=startFrame+d.sampleRate;
 assert(r&&r.version===LIVE_OBSERVATION_VERSION&&r.sessionId===d.sessionId&&r.epoch===d.epoch&&r.sampleRate===d.sampleRate&&r.channels===d.channels&&r.firstContextFrame===d.firstContextFrame&&r.startFrame===startFrame&&r.endFrame===endFrame&&r.contextStart===d.firstContextFrame+startFrame&&r.contextEnd===d.firstContextFrame+endFrame&&r.occurrenceId===liveOccurrenceId({sessionId:d.sessionId,epoch:d.epoch,startFrame,endFrame})&&r.occurrenceId.startsWith(LIVE_WINDOW_VERSION+':')&&r.measurementVersion===d.measurementVersion&&r.observerVersion===d.observerVersion&&r.observation?.comparisonDomain===d.measurementDomain&&typeof r.observation.valid==='boolean','Noncanonical or foreign saved observation');
}
// This intentionally mirrors world-field.mjs prob -> rootProb -> unscaled
// -> scaled -> clamp operation-for-operation (including normalization order,
// array reduction order, and -0). Never substitute a different PCA/distance.
function supportedCoordinate(r,d,kind,cal,rank){
 const base={occurrenceId:r.occurrenceId,sourceKey:d.sourceKey,projectionDomain:d.projectionDomain};
 const f=r.observation;
 if(f.valid===false||f.notComparable===true)return {...base,x:null,y:null,z:null,rank:0,notComparable:true};
 let p=f[kind]??f.texture?.[kind];
 if((!Array.isArray(p)&&!ArrayBuffer.isView(p))||p.length!==DIMENSIONS[kind])return {...base,x:null,y:null,z:null,rank:0,notComparable:true};
 const a=Array.from(p);
 if(a.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<0))return {...base,x:null,y:null,z:null,rank:0,notComparable:true};
 const max=Math.max(...a);if(max===0)return {...base,x:null,y:null,z:null,rank:0,notComparable:true};
 const b=a.map(v=>v/max),sum=b.reduce((x,y)=>x+y,0);
 p=b.map(v=>v/sum);const q=p.map(Math.sqrt);
 const raw=cal.basis.map(v=>dot(v,q.map((x,i)=>x-cal.center[i])));
 const scaled=raw.map((v,i)=>v/cal.bounds[i]*WORLD_LIMITS[i]);
 const pos=scaled.map((v,i)=>clamp(v,-WORLD_LIMITS[i],WORLD_LIMITS[i]));
 assert(pos.every(finite),'Invalid frozen coordinate');
 return {...base,x:rank>=1?pos[0]:null,y:rank>=2?pos[1]:null,z:rank>=3?pos[2]:null,rank,notComparable:false};
}
// epochs: [{descriptor:s.d, rows:canonicalRows(s), ruler:s.ruler,
//           receipt:s.receipt}], i.e. the plan's already validated in-memory
// records after observation ledger transaction ACK. No full observation clone.
// This function is synchronous/pure; caller still owns durable provenance.
// It returns the existing compact G3 projection contract, no numericWorld.
export function projectLivePreviewCoordinates({epochs,lens='coarse'}={}){
 const kind=lensName(lens);assert(kind&&Array.isArray(epochs)&&epochs.length<=128,'Invalid compact preview inputs');
 const ordered=epochs.slice();for(const e of ordered)validDescriptor(e?.descriptor);ordered.sort(order);
 const seenKeys=new Set(),seenOrdinals=new Set(),domains=[],supportedCoordinates=[],calibrationByDomain=Object.create(null);let total=0;
 for(const {descriptor:d,rows,ruler=null,receipt=null} of ordered){
  const ordinalKey=d.sessionId+':'+d.ordinal;assert(!seenKeys.has(d.sourceKey)&&!seenOrdinals.has(ordinalKey),'Duplicate epoch identity');seenKeys.add(d.sourceKey);seenOrdinals.add(ordinalKey);
  assert(Array.isArray(rows)&&total+rows.length<=MAX_EPOCH_SECONDS,'Invalid bounded canonical rows');total+=rows.length;
  if(receipt){assert(receipt.version===LIVE_JOURNAL_VERSION&&receipt.sessionId===d.sessionId&&receipt.epoch===d.epoch&&receipt.sampleRate===d.sampleRate&&receipt.channels===d.channels&&receipt.firstContextFrame===d.firstContextFrame&&nonneg(receipt.verifiedFrames)&&receipt.endContextFrame===d.firstContextFrame+receipt.verifiedFrames&&['open','complete','interrupted'].includes(receipt.state)&&rows.length<=Math.floor(receipt.verifiedFrames/d.sampleRate),'Rows exceed verified prefix');}
  else assert(rows.length===0,'Missing verified prefix');
  let comparable=0;for(let i=0;i<rows.length;i++){validateRow(rows[i],d,i);if(rows[i].observation.valid)comparable++;}
  if(ruler?.pair){for(const l of LENSES)validateCal(ruler.pair[l],l,d,ruler.rankByLens?.[l]);assert(ruler.pair.coarse.referenceIds.length===ruler.pair.detail.referenceIds.length&&ruler.pair.coarse.referenceIds.every((x,i)=>x===ruler.pair.detail.referenceIds[i]),'Inconsistent frozen reference IDs');}
  else assert(ruler==null||ruler.rankByLens?.coarse===null&&ruler.rankByLens?.detail===null,'Missing frozen ruler');
  const rank=ruler?.rankByLens?.[kind]??null,eligible=!!ruler?.pair&&rank>0&&rows.length>0,geometryEligible=eligible&&rank>=3&&comparable>0;
  const status=eligible?(comparable===0?'calibrated-no-comparable-support':geometryEligible?'rank-supported-numeric-plan':'rank-deficient-numeric-only'):ruler?.pair&&rank===0?'held-rank-zero':ruler?.pair&&rows.length===0?'awaiting-first-canonical-observation':ruler?.status??(receipt&&receipt.state!=='open'&&Math.floor(receipt.verifiedFrames/d.sampleRate)<BOOTSTRAP_SECONDS?'held-sealed-before-30':'waiting-first-30');
  domains.push({sourceKey:d.sourceKey,projectionDomain:d.projectionDomain,rank,unsupportedAxes:rank===null?null:3-Math.min(3,rank),status,geometryEligible,canonicalObservations:rows.length,comparableObservations:comparable});
  if(!eligible)continue;
  calibrationByDomain[d.projectionDomain]=structuredClone(ruler.pair);
  for(const row of rows)supportedCoordinates.push(supportedCoordinate(row,d,kind,ruler.pair[kind],Math.min(3,rank)));
 }
 return {version:PLAN_VERSION,projectionOnly:true,lens:kind,domains,supportedCoordinates,calibrationByDomain,geometryEligible:domains.some(d=>d.geometryEligible)&&domains.every(d=>d.geometryEligible)};
}
