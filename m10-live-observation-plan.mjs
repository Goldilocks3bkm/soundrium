// M10 G3 groundwork, NOT an M9 project source or a scene/persistence path.
// Pure in-memory experiment; G2 caller must provide journal-verified native
// observations and receipts. We check their contract, not re-read PCM here.
// Deterministic full recomputation is a correctness oracle, not scaling work.
import {LIVE_OBSERVATION_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {LIVE_JOURNAL_VERSION,MAX_EPOCH_SECONDS,MAX_EPOCH_BYTES} from './m10-live-journal.mjs';
import {OBSERVER_VERSION} from './observer-motion.mjs';
import {compileLayeredWorld} from './layered-world.mjs';
import {projectLivePreviewCoordinates} from './m10-live-preview-projection.mjs';

export const LIVE_PLAN_VERSION='soundrium.live-observation-plan.v1';
export const LIVE_SOURCE_VERSION='soundrium.live-source.v1';
export const LIVE_BOOTSTRAP_SECONDS=30;
const MEASUREMENT_VERSION='m0.source-rate.erb32-nested8.v1';
const LENSES=['coarse','detail'],DIM={coarse:8,detail:32};
const ID=/^[A-Za-z0-9_-]{1,100}$/,HASH=/^[0-9a-f]{64}$/;
const int=Number.isSafeInteger,nonneg=x=>int(x)&&x>=0;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const validID=x=>typeof x==='string'&&ID.test(x);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const plain=x=>!!x&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const sum=a=>a.reduce((s,n)=>s+n,0);
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const clone=structuredClone;
const equal=(a,b)=>{
 if(Object.is(a,b))return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 if(!plain(a)||!plain(b))return false;
 const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
 return ak.length===bk.length&&ak.every((k,i)=>k===bk[i]&&equal(a[k],b[k]));
};
function plainData(x){
 if(x===null||typeof x==='string'||typeof x==='boolean'||finite(x))return true;
 if(Array.isArray(x))return x.every(plainData)&&Object.keys(x).length===x.length;
 return plain(x)&&Object.keys(x).every(k=>plainData(x[k]))&&Object.getOwnPropertySymbols(x).length===0;
}
const vec=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(finite);
const distribution=(x,n)=>vec(x,n)&&x.every(v=>v>=0)&&near(sum(x),1);

export function liveSourceKey({sessionId,epoch}){
 assert(validID(sessionId)&&validID(epoch),'Invalid live source identity');
 return LIVE_SOURCE_VERSION+':'+sessionId+':'+epoch;
}
function measurementSpec(rate){
 assert(int(rate)&&rate>=8000&&rate<=192000,'Unsupported native live rate');
 const windowFrames=Math.round(rate*.064),hopFrames=Math.round(rate*.016),fftSize=2**Math.ceil(Math.log2(windowFrames));
 return {measurementVersion:MEASUREMENT_VERSION,observerVersion:OBSERVER_VERSION,
  measurementDomain:MEASUREMENT_VERSION+'|fs='+rate+'|band=20:'+Math.min(7000,rate/2)+'|w='+windowFrames+'|hop='+hopFrames+'|fft='+fftSize,
  windowFrames,hopFrames,fftSize,frameCount:Math.floor((rate-windowFrames)/hopFrames)+1};
}
function descriptor(d){
 assert(d&&validID(d.sessionId)&&validID(d.epoch)&&nonneg(d.ordinal)&&int(d.sampleRate)&&d.sampleRate>=8000&&d.sampleRate<=192000&&[1,2].includes(d.channels)&&nonneg(d.firstContextFrame),'Invalid live epoch descriptor');
 const {sessionId,epoch,ordinal,sampleRate,channels,firstContextFrame}=d;
 const spec=measurementSpec(sampleRate),sourceKey=liveSourceKey(d);
 const projectionDomain=JSON.stringify([LIVE_PLAN_VERSION,'epoch-domain',sessionId,epoch,sampleRate,channels,spec.measurementDomain,OBSERVER_VERSION]);
 return {sessionId,epoch,ordinal,sampleRate,channels,firstContextFrame,sourceKey,projectionDomain,...spec};
}
function normalizeReceipt(r,d){
 assert(r&&r.version===LIVE_JOURNAL_VERSION&&r.sessionId===d.sessionId&&r.epoch===d.epoch&&r.sampleRate===d.sampleRate&&r.channels===d.channels&&r.firstContextFrame===d.firstContextFrame&&typeof r.root==='string'&&HASH.test(r.root)&&nonneg(r.revision)&&nonneg(r.verifiedFrames)&&r.verifiedFrames<=d.sampleRate*MAX_EPOCH_SECONDS&&r.verifiedFrames*d.channels*4<=MAX_EPOCH_BYTES&&int(d.firstContextFrame+r.verifiedFrames)&&r.endContextFrame===d.firstContextFrame+r.verifiedFrames&&['open','complete','interrupted'].includes(r.state)&&r.unknownTail===(r.state!=='complete'),'Invalid G2 verified-prefix receipt');
 assert(r.knownGap===null||(r.state==='interrupted'&&plain(r.knownGap)&&r.knownGap.contextStart===r.endContextFrame&&int(r.knownGap.contextEnd)&&r.knownGap.contextEnd>r.endContextFrame),'Unverified or inconsistent gap');
 return {version:r.version,sessionId:r.sessionId,epoch:r.epoch,sampleRate:r.sampleRate,channels:r.channels,firstContextFrame:r.firstContextFrame,root:r.root,revision:r.revision,verifiedFrames:r.verifiedFrames,endContextFrame:r.endContextFrame,state:r.state,unknownTail:r.unknownTail,knownGap:r.knownGap===null?null:{contextStart:r.knownGap.contextStart,contextEnd:r.knownGap.contextEnd}};
}
const OBS_KEYS=['rmsDb','rms','peak','referenceOverFraction','coarse','detail','valid','observers','reason','centroid','comparisonDomain','support'].sort();
const ENVELOPE_KEYS=['version','occurrenceId','pcmSha256','sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','measurementVersion','observerVersion','observation'].sort();
const keysMatch=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&Object.keys(o).sort().every((x,i)=>x===k[i]);
function normalizeObservation(row,d,receipt){
 assert(keysMatch(row,ENVELOPE_KEYS)&&plainData(row)&&row.version===LIVE_OBSERVATION_VERSION&&row.sessionId===d.sessionId&&row.epoch===d.epoch&&row.sampleRate===d.sampleRate&&row.channels===d.channels&&row.firstContextFrame===d.firstContextFrame&&row.measurementVersion===d.measurementVersion&&row.observerVersion===d.observerVersion&&nonneg(row.startFrame)&&row.startFrame%d.sampleRate===0&&int(row.endFrame)&&row.endFrame===row.startFrame+d.sampleRate&&row.contextStart===d.firstContextFrame+row.startFrame&&row.contextEnd===d.firstContextFrame+row.endFrame&&int(row.contextEnd)&&typeof row.pcmSha256==='string'&&HASH.test(row.pcmSha256)&&row.occurrenceId===liveOccurrenceId(row),'Invalid complete live-observation envelope');
 assert(receipt&&row.endFrame<=receipt.verifiedFrames,'Observation lies beyond the journal-verified prefix');
 const o=row.observation;
 assert(keysMatch(o,OBS_KEYS)&&o.comparisonDomain===d.measurementDomain&&o.support?.frameCount===d.frameCount&&o.support?.windowFrames===d.windowFrames&&o.support?.hopFrames===d.hopFrames&&typeof o.valid==='boolean'&&finite(o.rms)&&o.rms>=0&&finite(o.peak)&&o.peak+1e-12>=o.rms&&finite(o.referenceOverFraction)&&o.referenceOverFraction>=0&&o.referenceOverFraction<=1&&(o.rms===0?o.rmsDb===null:near(o.rmsDb,20*Math.log10(o.rms)))&&plain(o.observers),'Invalid native one-second measurement support');
 if(o.valid){
  assert(o.reason===null&&distribution(o.coarse,8)&&distribution(o.detail,32)&&o.coarse.every((v,i)=>near(v,sum(o.detail.slice(i*4,i*4+4))))&&finite(o.centroid)&&o.centroid>=20&&o.centroid<Math.min(7000,d.sampleRate/2),'Invalid comparable texture');
 }else{
  // Retain the actual measured level and invalid reason. No zero fill.
  assert(typeof o.reason==='string'&&o.reason.length>0&&o.centroid===null&&vec(o.coarse,8)&&vec(o.detail,32)&&o.coarse.every(v=>v>=0)&&o.detail.every(v=>v>=0),'Invalid unavailable-texture measurement');
 }
 return clone(row);
}
// This is the ONLY adapter to legacy's numeric compiler field names. Its
// sourceHash is a namespaced source KEY, explicitly not 64hex WAV SHA-256.
// The canonical ledger retains the G2 occurrence envelope, no sourceHash/id.
function projectionRow(row,d){
 return {...clone(row.observation),id:row.occurrenceId,liveOccurrenceId:row.occurrenceId,
  liveSourceKey:d.sourceKey,sourceHash:d.sourceKey,sourceKeyKind:'live-epoch-key-not-wav-sha256',
  projectionOnly:true,comparisonDomain:d.projectionDomain,measurementDomain:d.measurementDomain,
  startFrame:row.startFrame,endFrame:row.endFrame,start:row.startFrame/d.sampleRate,end:row.endFrame/d.sampleRate,
  sourceRate:d.sampleRate,livePcmSha256:row.pcmSha256};
}
function compatibleSourceDomain(source,d){
 if(source===d.measurementDomain)return true;
 try{
  const k=JSON.parse(source);
  return Array.isArray(k)&&k.length===8&&k[0]===LIVE_PLAN_VERSION&&k[1]==='epoch-domain'&&validID(k[2])&&validID(k[3])&&k[4]===d.sampleRate&&k[5]===d.channels&&k[6]===d.measurementDomain&&k[7]===d.observerVersion;
 }catch{return false;}
}
function validateCal(c,lens,domain){
 const n=DIM[lens];
 assert(plain(c)&&plainData(c)&&c.version==='field-sonar-world/1'&&c.lens===lens&&c.dimension===n&&c.comparisonDomain===domain&&int(c.referenceCount)&&c.referenceCount>=2&&c.referencePairCount===c.referenceCount*(c.referenceCount-1)/2&&Array.isArray(c.referenceIds)&&c.referenceIds.length===c.referenceCount&&c.referenceIds.every(x=>typeof x==='string'&&x.length>0)&&new Set(c.referenceIds).size===c.referenceIds.length&&vec(c.center,n)&&Array.isArray(c.basis)&&c.basis.length===3&&c.basis.every(v=>vec(v,n))&&vec(c.bounds,3)&&c.bounds.every(v=>v>0)&&equal(c.worldLimits,[35,12,35])&&vec(c.eigenvalues,n)&&c.eigenvalues.every((v,i)=>v>=0&&(i===0||v<=c.eigenvalues[i-1]))&&c.rank===c.eigenvalues.filter(v=>v>1e-12).length&&finite(c.threshold)&&c.threshold>=0&&c.threshold<=1+1e-12,'Invalid or unfrozen prior calibration');
 for(let i=0;i<3;i++)for(let j=i;j<3;j++)assert(Math.abs(dot(c.basis[i],c.basis[j])-Number(i===j))<=1e-7,'Prior calibration basis not orthonormal');
}
function priorFor(p,d){
 assert(p&&p.measurementVersion===d.measurementVersion&&p.observerVersion===d.observerVersion&&p.measurementDomain===d.measurementDomain&&p.sampleRate===d.sampleRate&&p.channels===d.channels&&typeof p.sourceComparisonDomain==='string'&&compatibleSourceDomain(p.sourceComparisonDomain,d),'Prior frozen ruler is not compatible with epoch measurement');
 assert(plain(p.calibration)&&plain(p.calibration.coarse)&&plain(p.calibration.detail),'Both prior texture rulers required');
 for(const lens of LENSES)validateCal(p.calibration[lens],lens,p.sourceComparisonDomain);
 assert(equal(p.calibration.coarse.referenceIds,p.calibration.detail.referenceIds),'Prior ruler references do not match');
 // Domain *label* alone is adapted so the same frozen numeric ruler is used
 // independently in the new epoch. Never claim prior reference IDs are its
 // new occurrences, nor compare edges across epochs.
 const pair=Object.fromEntries(LENSES.map(l=>[l,{...clone(p.calibration[l]),comparisonDomain:d.projectionDomain}]));
 return {pair,origin:'explicit-compatible-prior',sourceComparisonDomain:p.sourceComparisonDomain,referenceWindowIds:null,referenceOccurrenceIds:pair.coarse.referenceIds.slice(),rankByLens:Object.fromEntries(LENSES.map(l=>[l,pair[l].rank])),status:LENSES.every(l=>pair[l].rank===0)?'held-rank-zero':'frozen'};
}
function elect(s,seed){
 if(s.ruler||s.throughFrame<s.d.sampleRate*LIVE_BOOTSTRAP_SECONDS)return;
 const first=Array.from({length:LIVE_BOOTSTRAP_SECONDS},(_,i)=>s.rows.get(i*s.d.sampleRate));
 assert(first.every(Boolean),'Contiguous bootstrap supporter missing');
 const supporters=first.filter(r=>r.observation.valid);
 const referenceWindowIds=first.map(r=>r.occurrenceId),referenceOccurrenceIds=supporters.map(r=>r.occurrenceId).sort(cmp);
 if(supporters.length<2){
  s.ruler={pair:null,origin:'first-30-native-complete-seconds',sourceComparisonDomain:s.d.projectionDomain,referenceWindowIds,referenceOccurrenceIds,rankByLens:{coarse:null,detail:null},status:'held-insufficient-comparable'};return;
 }
 const fit=compileLayeredWorld(first.map(r=>projectionRow(r,s.d)),{lens:'coarse',calibrationByDomain:{},hiddenSourceHashes:[],seed});
 const pair=fit.calibrationByDomain[s.d.projectionDomain];
 for(const l of LENSES){
  validateCal(pair[l],l,s.d.projectionDomain);
  assert(equal(pair[l].referenceIds,referenceOccurrenceIds),'Bootstrap reference support mismatch');
 }
 const rankByLens=Object.fromEntries(LENSES.map(l=>[l,pair[l].rank]));
 s.ruler={pair,origin:'first-30-native-complete-seconds',sourceComparisonDomain:s.d.projectionDomain,referenceWindowIds,referenceOccurrenceIds,rankByLens,status:LENSES.every(l=>pair[l].rank===0)?'held-rank-zero':'frozen'};
}
function canonicalRows(s){return Array.from({length:s.throughFrame/s.d.sampleRate},(_,i)=>s.rows.get(i*s.d.sampleRate));}
const order=(a,b)=>cmp(a.d.sessionId,b.d.sessionId)||a.d.ordinal-b.d.ordinal||cmp(a.d.epoch,b.d.epoch);
const lensName=l=>l==='coarse'||l==='texture-coarse'?'coarse':l==='detail'||l==='texture-detail'||l==='texture'?'detail':null;
function stateView(s){
 const {d,receipt,ruler,throughFrame}=s,verifiedFrames=receipt?.verifiedFrames??0,completeVerified=Math.floor(verifiedFrames/d.sampleRate);
 const describe=ruler?{origin:ruler.origin,status:ruler.status,sourceComparisonDomain:ruler.sourceComparisonDomain,referenceWindowIds:ruler.referenceWindowIds,referenceOccurrenceIds:ruler.referenceOccurrenceIds,rankByLens:ruler.rankByLens,
  unsupportedAxesByLens:Object.fromEntries(LENSES.map(l=>[l,ruler.rankByLens[l]===null?null:3-Math.min(3,ruler.rankByLens[l])])),calibration:ruler.pair}:null;
 return {descriptor:d,receipt,canonicalThroughFrame:throughFrame,acceptedObservations:s.rows.size,canonicalObservations:throughFrame/d.sampleRate,
  awaitingFirstBootstrapWindows:ruler?0:Math.max(0,LIVE_BOOTSTRAP_SECONDS-throughFrame/d.sampleRate),
  verifiedCompleteWindows:completeVerified,verifiedButNotCanonicalWindows:completeVerified-throughFrame/d.sampleRate,
  bufferedOccurrenceIds:[...s.rows.values()].filter(r=>r.startFrame>=throughFrame).sort((a,b)=>a.startFrame-b.startFrame).map(r=>r.occurrenceId),
  canonicalOccurrenceIds:canonicalRows(s).map(r=>r.occurrenceId),
  residualVerifiedFrames:verifiedFrames%d.sampleRate,unknownTail:receipt?.unknownTail??true,knownGap:receipt?.knownGap??null,
  rulerStatus:ruler?.status??(receipt&&receipt.state!=='open'&&completeVerified<LIVE_BOOTSTRAP_SECONDS?'held-sealed-before-30':'waiting-first-30'),ruler:describe};
}

export function createLiveObservationPlan({epochs=[],priorRulers=[],seed=177,maxObservations=360,maxEpochs=32}={}){
 assert(int(seed)&&seed>=0&&seed<=0xffffffff&&int(maxObservations)&&maxObservations>=1&&maxObservations<=MAX_EPOCH_SECONDS&&int(maxEpochs)&&maxEpochs>=1&&maxEpochs<=128,'Invalid bounded live-plan experiment configuration');
 const epochsByKey=new Map();let total=0;
 const sorted=()=>[...epochsByKey.values()].sort(order);
 function get(s,e){const found=epochsByKey.get(liveSourceKey({sessionId:s,epoch:e}));assert(found,'Unknown live epoch');return found;}
 function registerEpoch(raw,{priorRuler=raw?.priorRuler??null}={}){
  const d=descriptor(raw),prior=priorRuler===null?null:priorFor(priorRuler,d),old=epochsByKey.get(d.sourceKey);
  if(old){assert(equal(old.d,d)&&equal(old.prior,prior),'Conflicting epoch registration');return {replayed:true,sourceKey:d.sourceKey};}
  assert(epochsByKey.size<maxEpochs,'Live-plan epoch cap reached');
  assert(![...epochsByKey.values()].some(e=>e.d.sessionId===d.sessionId&&e.d.ordinal===d.ordinal),'Conflicting epoch ordinal within session');
  epochsByKey.set(d.sourceKey,{d,prior,receipt:null,rows:new Map(),throughFrame:0,ruler:prior});
  return {replayed:false,sourceKey:d.sourceKey};
 }
 function advanceVerifiedPrefix(report){
  const s=get(report?.sessionId,report?.epoch),next=normalizeReceipt(report,s.d),old=s.receipt;
  if(old){
   if(next.revision===old.revision){assert(equal(old,next),'Conflicting verified receipt');return {replayed:true,verifiedFrames:old.verifiedFrames};}
   assert(old.state==='open'&&next.revision>old.revision&&next.verifiedFrames>=old.verifiedFrames&&next.root!==old.root&&(next.verifiedFrames!==old.verifiedFrames||next.state!=='open'),'Stale, conflicting or post-seal verified prefix');
  }
  s.receipt=next;
  return {replayed:false,verifiedFrames:next.verifiedFrames};
 }
 function addVerifiedObservation(input){
  const s=get(input?.sessionId,input?.epoch),row=normalizeObservation(input,s.d,s.receipt),old=s.rows.get(row.startFrame);
  if(old){assert(equal(old,row),'Conflicting live occurrence (PCM or measurement changed)');return {replayed:true,occurrenceId:row.occurrenceId,canonicalThroughFrame:s.throughFrame};}
  assert(total<maxObservations,'Live-plan observation cap reached; preserve journal, do not drop or invent rows');
  // Build a candidate before committing state. If deterministic election fails
  // due to invalid data, neither the row nor the canonical prefix is advanced.
  const candidate={...s,rows:new Map(s.rows)};candidate.rows.set(row.startFrame,row);
  while(candidate.rows.has(candidate.throughFrame))candidate.throughFrame+=s.d.sampleRate;
  elect(candidate,seed);
  s.rows=candidate.rows;s.throughFrame=candidate.throughFrame;s.ruler=candidate.ruler;total++;
  return {replayed:false,occurrenceId:row.occurrenceId,canonicalThroughFrame:s.throughFrame};
 }
 function snapshot(){
  return clone({version:LIVE_PLAN_VERSION,seed,maxObservations,maxEpochs,acceptedObservations:total,
   canonicalObservations:sorted().reduce((n,s)=>n+s.throughFrame/s.d.sampleRate,0),epochs:sorted().map(stateView)});
 }
 function canonicalObservations(){return clone(sorted().flatMap(canonicalRows));}
 function project({lens='coarse'}={}){
  const kind=lensName(lens);assert(kind,'Unsupported live texture lens');
  const calibration=Object.create(null),fragments=[],domains=[];
  for(const s of sorted()){
   const rank=s.ruler?.rankByLens[kind]??null,rows=canonicalRows(s);
   const eligible=!!s.ruler?.pair&&rank>0&&rows.length>0,comparable=rows.filter(r=>r.observation.valid).length,geometryEligible=eligible&&rank>=3&&comparable>0;
   const status=eligible?(comparable===0?'calibrated-no-comparable-support':geometryEligible?'rank-supported-numeric-plan':'rank-deficient-numeric-only'):s.ruler?.pair&&rank===0?'held-rank-zero':s.ruler?.pair&&rows.length===0?'awaiting-first-canonical-observation':s.ruler?.status??(s.receipt&&s.receipt.state!=='open'&&Math.floor(s.receipt.verifiedFrames/s.d.sampleRate)<LIVE_BOOTSTRAP_SECONDS?'held-sealed-before-30':'waiting-first-30');
   domains.push({sourceKey:s.d.sourceKey,projectionDomain:s.d.projectionDomain,rank,unsupportedAxes:rank===null?null:3-Math.min(3,rank),status,geometryEligible,canonicalObservations:rows.length,comparableObservations:comparable});
   if(!eligible)continue;
   calibration[s.d.projectionDomain]=clone(s.ruler.pair);
   fragments.push(...rows.map(r=>projectionRow(r,s.d)));
  }
  if(!fragments.length)return {version:LIVE_PLAN_VERSION,projectionOnly:true,lens:kind,domains,numericWorld:null,supportedCoordinates:[],calibrationByDomain:Object.create(null),geometryEligible:false};
  const result=compileLayeredWorld(fragments,{lens:kind,calibrationByDomain:calibration,hiddenSourceHashes:[],seed});
  // Existing compiler has a bootstrap-1-to-2 pathway. The live policy must
  // never enter that pathway or implicitly fit an unapproved new domain.
  assert(result.world.stats.calibrationEvents.length===0&&equal(result.calibrationByDomain,calibration),'Live ruler unexpectedly changed');
  // The unchanged compiler's null-eigenvector axes may acquire nonzero
  // coordinates from later points. Its exact numericWorld remains a
  // diagnostic oracle, NOT the authoritative supported-position interface.
  // The latter explicitly masks the dimensions without reference support.
  const byDomain=new Map(domains.map(d=>[d.projectionDomain,d]));
  const supportedCoordinates=result.world.nodes.map(n=>{
   const rank=Math.min(3,byDomain.get(n.comparisonDomain).rank);
   return {occurrenceId:n.id,sourceKey:n.liveSourceKey,projectionDomain:n.comparisonDomain,
    x:!n.notComparable&&rank>=1?n.x:null,y:!n.notComparable&&rank>=2?n.y:null,z:!n.notComparable&&rank>=3?n.z:null,
    rank:n.notComparable?0:rank,notComparable:n.notComparable};
  });
  return {version:LIVE_PLAN_VERSION,projectionOnly:true,lens:kind,domains,numericWorld:result.world,supportedCoordinates,calibrationByDomain:result.calibrationByDomain,
   geometryEligible:domains.some(d=>d.geometryEligible)&&domains.every(d=>d.geometryEligible)};
 }
 // The independent preview uses the exact already-frozen coordinate transform.
 // Only canonical, transaction-acknowledged plan rows enter; these are internal
 // references, not the public full-measurement clone. Keep project() unchanged
 // as the full graph/geometry diagnostic oracle. No fallback to it here.
 function projectPreview({lens='coarse'}={}){
  return projectLivePreviewCoordinates({lens,epochs:sorted().map(s=>({descriptor:s.d,rows:canonicalRows(s),ruler:s.ruler,receipt:s.receipt}))});
 }
 const priors=new Map();
 assert(Array.isArray(epochs)&&Array.isArray(priorRulers),'Epoch/prior lists required');
 for(const p of priorRulers){const key=liveSourceKey(p);assert(!priors.has(key),'Duplicate target prior ruler');priors.set(key,p);}
 for(const e of epochs){
  const key=liveSourceKey(e),p=priors.get(key);
  assert(!p||!e.priorRuler,'Conflicting target prior rulers');
  registerEpoch(e,{priorRuler:p??e.priorRuler??null});
  priors.delete(key);
 }
 assert(priors.size===0,'Prior ruler target epoch is not registered');
 return {registerEpoch,advanceVerifiedPrefix,addVerifiedObservation,snapshot,canonicalObservations,project,projectPreview};
}
