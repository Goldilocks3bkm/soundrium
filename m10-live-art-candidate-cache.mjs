// G3b-A experimental immutable per-observation M6 art cache. The numerical
// and local art math below is copied from the existing complete oracle; only
// ownership/reuse differs. The verified row refs/head must come directly from
// the trusted Worker-local G3 suffix cache, not a caller's claimed hashes.
// No official world, M7, PCM or persistence effects.
import {LIVE_PLAN_VERSION,liveSourceKey,createLiveObservationPlan} from './m10-live-observation-plan.mjs';
import {projectLiveArtSlim} from './m10-live-art-slim-projection.mjs';
import {LIVE_OBSERVATION_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {attachRecipes} from './scene-recipe-mosaic.mjs';
import {attachSwirlForms} from './swirl-forms.mjs';
import {compileM6SceneIntents,visualRecipe} from './scene-intent.mjs';
import {M6_APPEARANCE} from './m6-visual-affinity.mjs';
import {terrainMaterialRecipe,ownerTerrainSampler,MOSAIC_TERRAIN_VERSION} from './terrain-mosaic.mjs';
import {TERRAIN_COMPOSITION_VERSION} from './m6-terrain-composition.mjs';
const LIVE_WORLD_ART_VERSION='soundrium.live-world-art.v1';
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const finite=Number.isFinite,integer=Number.isSafeInteger,copy=structuredClone;
const HASH=/^[0-9a-f]{64}$/;
const same=(a,b)=>{
 if(Object.is(a,b))return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]));
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return false;
 const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
 return ak.length===bk.length&&ak.every((k,i)=>k===bk[i]&&same(a[k],b[k]));
};
const HOLD=Object.freeze({
 context:'held: prefix-local appearance freezes each individual; no full-record/contextual neighbor pigment claim',
 m7Shape:'held: frozen M7 measured-second validator requires actual full-WAV SHA/span/domain identity; no synthetic identity or numeric-only bypass',
 macro:'held: frozen 5/30s macro ledger requires actual full-WAV source, exact member IDs and end extent; open/interrupted native epoch is not a WAV',
 regional:'held: M7 sheet/region/structure witnesses require admitted macro/structure and/or actual geometry; not sampled or meshed here',
 combinedTerrain:'held: no combined field, geometry, object support, world revision, rendering or nondecrease proof'
});
const IDENTITY_FIELDS=['pcmSha256','sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','measurementVersion','observerVersion'];
function rowSupport(row,s){
 const d=s.descriptor;
 assert(row.version===LIVE_OBSERVATION_VERSION&&row.occurrenceId===liveOccurrenceId(row)&&row.sessionId===d.sessionId&&row.epoch===d.epoch&&row.sampleRate===d.sampleRate&&row.channels===d.channels&&row.firstContextFrame===d.firstContextFrame&&row.startFrame>=0&&row.startFrame%d.sampleRate===0&&row.endFrame===row.startFrame+d.sampleRate&&row.endFrame<=s.canonicalThroughFrame&&row.contextStart===d.firstContextFrame+row.startFrame&&row.contextEnd===d.firstContextFrame+row.endFrame&&row.measurementVersion===d.measurementVersion&&row.observerVersion===d.observerVersion&&HASH.test(row.pcmSha256),'Live art occurrence does not match native support');
 return {occurrenceId:row.occurrenceId,sourceKey:d.sourceKey,...Object.fromEntries(IDENTITY_FIELDS.map(k=>[k,row[k]]))};
}
function compileOne(row,n,coordinate,s,lens){
 // Only measured native fields from the canonical row and verified geometry
 // from G3. Deliberately do not copy the layered compiler's compatibility
 // sourceHash or its changing graph/degree. Context is intentionally held.
 const {occurrenceId,observation}=row,{x,y,z}=coordinate;
 assert(n.zone===(y>3?'sky':y< -3?'ground':'horizon')&&finite(n.palette)&&n.geometry&&['spectralCentroid','spectralSpread','spectralEntropy'].every(k=>finite(n.geometry[k])),'Missing supported numeric art geometry');
 const temp={...copy(observation),id:occurrenceId,sourceKey:s.descriptor.sourceKey,
  startFrame:row.startFrame,endFrame:row.endFrame,start:row.startFrame/row.sampleRate,end:row.endFrame/row.sampleRate,sourceRate:row.sampleRate,
  comparisonDomain:s.descriptor.projectionDomain,x,y,z,zone:n.zone,palette:n.palette,
  geometry:Object.fromEntries(['spectralCentroid','spectralSpread','spectralEntropy'].map(k=>[k,n.geometry[k]])),
  notComparable:false,neighbors:[],neighborDistances:[]};
 const w={nodes:[temp],allEdges:[],edges:[],stats:{lens}};
 // Existing M9.8 default appearance uses this Mosaic→Swirl→M6 transfer
 // before M7. M7 proof cannot validate native epoch identity unchanged, so
 // stop at M6, use its actual local fallback anatomy and pigment.
 attachSwirlForms(attachRecipes(w));compileM6SceneIntents(w,{allFragments:[temp]});
 const recipe=visualRecipe(temp);
 assert(recipe?.m6&&temp.recipe&&recipe.id===occurrenceId&&recipe.m6.affinity.contextMix===0&&recipe.m6.affinity.usedNeighbors.length===0,'Unsupported individual presentation');
 const material=terrainMaterialRecipe(temp);
 const sampler=ownerTerrainSampler(temp,lens);
 const terrainIntent=sampler?{status:'owner-local-intent-only',terrainVersion:MOSAIC_TERRAIN_VERSION,compositionVersion:TERRAIN_COMPOSITION_VERSION,
  anchor:{x,y,z},material,centerIllustrativeHeight:sampler.heightAt(x,z),grid:sampler.grid,combinedTerrain:false,macroEnabled:false}:
  {status:'held-no-ground-intent',reason:'sky-placement',anchor:null,material:null,centerIllustrativeHeight:null,combinedTerrain:false,macroEnabled:false};
 return {occurrenceId,sourceKey:s.descriptor.sourceKey,position:{x,y,z},zone:n.zone,displayClamped:n.displayClamped===true,recipe:temp.recipe,sceneIntent:temp.sceneIntent,terrainIntent};
}
export const LIVE_ART_CANDIDATE_CACHE_VERSION='soundrium.live-art-candidate-cache.v1';
const immutableData=x=>{
 if(x!==null&&typeof x==='object'){
  assert(Object.isFrozen(x)&&[Object.prototype,Array.prototype,null].includes(Object.getPrototypeOf(x)),'Expected recursively immutable canonical observation row');
  for(const v of Object.values(x))immutableData(v);
 }
};
const deepFreeze=x=>{if(x!==null&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))deepFreeze(v);Object.freeze(x);}return x;};
const frozenCopy=x=>deepFreeze(copy(x));
function checkHead(head,s,rows){
 const d=s.descriptor;
 assert(head&&head.sessionId===d.sessionId&&head.epoch===d.epoch&&integer(head.revision)&&head.revision>=rows.length&&head.observationCount===rows.length&&head.analyzedThroughFrame===s.canonicalThroughFrame&&HASH.test(head.root)&&HASH.test(head.metadataDigest),'Invalid verified observation head token');
}
function receiptTransition(d,old,next){
 const probe=createLiveObservationPlan({epochs:[d],maxObservations:1});
 if(old)probe.advanceVerifiedPrefix(old);
 if(next)probe.advanceVerifiedPrefix(next);else assert(!old,'Missing verified G2 receipt');
 if(next)assert(same(probe.snapshot().epochs[0].receipt,next),'Noncanonical G2 receipt');
}
function localStatus(row,s,domain){
 if(row.observation.valid!==true)return 'held-noncomparable';
 if(domain.geometryEligible===true&&domain.rank>=3&&s.ruler?.status==='frozen'&&s.ruler.calibration!==null)return 'candidate';
 if(domain.rank!==null&&domain.rank<3)return 'held-rank-deficient';
 return 'held-ruler';
}
function verifyNumeric(row,n,coord,s){
 const d=s.descriptor;
 assert(n&&coord&&n.id===row.occurrenceId&&n.liveOccurrenceId===row.occurrenceId&&n.liveSourceKey===d.sourceKey&&n.comparisonDomain===d.projectionDomain&&n.startFrame===row.startFrame&&n.endFrame===row.endFrame&&n.livePcmSha256===row.pcmSha256&&Object.keys(row.observation).every(k=>same(row.observation[k],k==='comparisonDomain'?n.measurementDomain:n[k])),'Native/numeric observation mismatch');
 assert(coord.projectionDomain===d.projectionDomain&&coord.rank===3&&coord.notComparable===false&&n.notComparable===false&&['x','y','z'].every(k=>finite(coord[k])&&Object.is(coord[k],n[k])),'Unsupported or mismatched G3 coordinates');
}
/** Trusted Worker-local contract only:
 * const local = verifiedPrefixCache.artInput(lens);
 * const stage = cache.prepare({snapshot:local.snapshot,
 *    observations:local.observations,lens,verifiedHead:verifiedPrefixCache.state().head},
 *    {sequence,baseSequence});
 * 
 * Prefix cache's recursively frozen row objects must be passed by IDENTICAL
 * reference, not re-cloned or supplied over postMessage. This is necessary to
 * justify not rehashing every old row; source authenticity/append proof is
 * the existing verified prefix cache's responsibility. The head token itself
 * is not a signature. This module derives its own numeric projection, never
 * accepts a caller-projected geometry, and rejects identity/ruler changes.
 * 
 * Retained derived items may be cached after prepare even if visual adoption
 * cancels. Only explicit commit advances visual base; cancelled/held stages
 * may be discarded. Exact old output is immutable data which callers must
 * not mutate. A separately constructed official world remains untouched.
 */
export function createLiveArtCandidateCache({lens='detail',seed=177,maxObservations=360}={}){
 assert(['coarse','detail'].includes(lens)&&integer(seed)&&seed>=0&&seed<=0xffffffff&&integer(maxObservations)&&maxObservations>0&&maxObservations<=360,'Invalid art cache configuration');
 let highest=-1,accepted=null,entries=[],committed=null,staged=null,totalCompileOne=0,totalNewRows=0,totalBootstrapReevaluations=0;
 function state(){return Object.freeze({version:LIVE_ART_CANDIDATE_CACHE_VERSION,highest,retainedObservations:entries.length,retainedCandidates:entries.filter(e=>e.candidate).length,verifiedHead:accepted?.head?copy(accepted.head):null,committedSequence:committed?.sequence??null,stagedSequence:staged?.sequence??null,committedCandidateCount:committed?.art.candidates.length??0,totalCompileOne,totalNewRows,totalBootstrapReevaluations});}
 function prepare(input,{sequence,baseSequence=null}={}){
  assert(!staged&&integer(sequence)&&sequence>=0&&sequence>highest&&baseSequence===(committed?.sequence??null),'Stale or foreign visual base / uncommitted stage');
  assert(input&&input.lens===lens&&!Object.hasOwn(input,'projection'),'Supply trusted canonical input only, not caller-projected geometry');
  const {snapshot:snap,observations:rows,verifiedHead:head}=input;
  assert(snap?.version===LIVE_PLAN_VERSION&&snap.seed===seed&&snap.epochs?.length===1&&Array.isArray(rows)&&rows.length<=maxObservations,'Foreign seed, epoch or oversized prefix');
  const s=snap.epochs[0],d=s.descriptor;
  assert(d?.sourceKey===liveSourceKey(d)&&integer(s.canonicalObservations)&&s.canonicalObservations===rows.length&&snap.canonicalObservations===rows.length&&snap.acceptedObservations===rows.length&&s.acceptedObservations===rows.length&&s.canonicalThroughFrame===rows.length*d.sampleRate&&Array.isArray(s.canonicalOccurrenceIds)&&s.canonicalOccurrenceIds.length===rows.length&&s.bufferedOccurrenceIds.length===0,'Incomplete canonical prefix');
  checkHead(head,s,rows);const receipt=s.receipt;
  assert(!rows.length||(receipt&&receipt.sessionId===d.sessionId&&receipt.epoch===d.epoch&&receipt.sampleRate===d.sampleRate&&receipt.channels===d.channels&&receipt.firstContextFrame===d.firstContextFrame&&receipt.verifiedFrames>=s.canonicalThroughFrame&&HASH.test(receipt.root)),'Missing verified native support');
  if(accepted){
   const old=accepted;
   assert(same(d,old.descriptor)&&rows.length>=entries.length&&head.revision>=old.head.revision,'Regressed or foreign retained origin');
   if(head.revision===old.head.revision)assert(same(head,old.head),'Conflicting same-revision head');
   if(rows.length===entries.length)assert(head.root===old.head.root,'Changed existing retained observation root');
   else assert(head.root!==old.head.root&&head.revision>old.head.revision,'New observations without new verified head');
   assert(old.ruler===null||same(old.ruler,s.ruler),'Frozen ruler changed');
   assert(entries.every((e,i)=>e.row===rows[i]&&e.row.occurrenceId===s.canonicalOccurrenceIds[i]),'Prior canonical immutable row identity or order changed');
  }
  receiptTransition(d,accepted?.receipt??null,receipt);
  // New trusted rows are recursively frozen once. Earlier rows have already
  // had this check, and reference identity guarantees immutability here.
  for(let i=entries.length;i<rows.length;i++)immutableData(rows[i]);
  const projectionStart=performance.now();
  const p=projectLiveArtSlim({snapshot:snap,observations:rows,lens}).projection,projectionMs=performance.now()-projectionStart;
  const domain=p.domains[0],sourceKey=d.sourceKey,rank=s.ruler?.rankByLens[lens]??null,cal=s.ruler?.calibration??null;
  assert(domain&&domain.sourceKey===sourceKey&&domain.projectionDomain===d.projectionDomain&&domain.canonicalObservations===rows.length,'Foreign slim projection domain');
  const eligible=domain.geometryEligible===true&&rank>=3&&s.ruler?.status==='frozen'&&cal!==null;
  assert(domain.rank===rank&&(!eligible||same(cal,p.calibrationByDomain[d.projectionDomain])),'Ruler eligibility or frozen calibration inconsistent');
  const ruler=cal?frozenCopy({origin:s.ruler.origin,rankByLens:s.ruler.rankByLens,referenceOccurrenceIds:s.ruler.referenceOccurrenceIds,referenceWindowIds:s.ruler.referenceWindowIds,calibration:cal}):null;
  const byId=new Map((p.numericWorld?.nodes??[]).map(n=>[n.id,n])),coords=new Map(p.supportedCoordinates.map(n=>[n.occurrenceId,n]));
  if(eligible)assert(byId.size===rows.length&&coords.size===rows.length&&p.numericWorld.stats.calibrationEvents.length===0,'Incomplete exact numeric projection');
  const delta=rows.length-entries.length,nextEntries=[],occurrenceStates=[],candidates=[];
  let compileOneCount=0,reusedCandidates=0,reusedEntries=0,bootstrapReevaluations=0,localCompileMs=0;
  for(let i=0;i<rows.length;i++){
   const row=rows[i],old=entries[i],status=localStatus(row,s,domain),n=byId.get(row.occurrenceId),coord=coords.get(row.occurrenceId);
   assert(row.occurrenceId===s.canonicalOccurrenceIds[i],'Canonical observation order mismatch');
   if(old&&old.status===status){
    // Old row ref is immutable; all inputs controlling the same local art
    // are frozen and derived inside this module. No recompilation.
    assert(!old.candidate||eligible&&status==='candidate'&&coord?.rank===3&&['x','y','z'].every(k=>Object.is(coord[k],old.candidate.position[k]))&&n?.zone===old.candidate.zone&&!!n.displayClamped===old.candidate.displayClamped,'Retained exact coordinates/zone changed');
    nextEntries.push(old);occurrenceStates.push(old.occurrenceState);if(old.candidate){candidates.push(old.candidate);reusedCandidates++;}reusedEntries++;continue;
   }
   if(old){assert(old.status==='held-ruler'&&['candidate','held-rank-deficient'].includes(status),'Prior support state changed');bootstrapReevaluations++;}
   const support=old?.support??deepFreeze(rowSupport(row,s));
   let candidate=null;
   if(status==='candidate'){
    verifyNumeric(row,n,coord,s);const t=performance.now();candidate=deepFreeze(compileOne(row,n,coord,s,lens));localCompileMs+=performance.now()-t;compileOneCount++;
   }else if(eligible&&status==='held-noncomparable'){
    assert(n?.notComparable===true&&coord?.notComparable===true&&['x','y','z'].every(k=>coord[k]===null),'Invalid observation incorrectly placed');
   }
   const occurrenceState=deepFreeze({...support,status}),e=Object.freeze({row,support,status,candidate,occurrenceState});nextEntries.push(e);occurrenceStates.push(occurrenceState);if(candidate)candidates.push(candidate);
  }
  // Committed art is always produced and frozen here. Old candidate refs
  // MUST be retained exactly after bootstrap; caller cannot swap them.
  const previous=committed?.art??null,oldCount=previous?.candidates.length??0;
  if(previous){
   assert(previous.sourceKey===sourceKey&&previous.lens===lens&&previous.appearance===M6_APPEARANCE&&previous.occurrenceStates.length<=occurrenceStates.length&&(!previous.ruler||same(previous.ruler,ruler)),'Regressed visual prefix');
   const cur=new Map(candidates.map(c=>[c.occurrenceId,c]));
   for(let i=0;i<previous.occurrenceStates.length;i++){
    const before=previous.occurrenceStates[i],after=occurrenceStates[i];
    if(before!==after){const {status:a,...old}=before,{status:b,...now}=after;assert(same(old,now)&&a==='held-ruler'&&['candidate','held-rank-deficient'].includes(b),'Prior visual support changed');}
   }
   assert(previous.candidates.every(c=>cur.get(c.occurrenceId)===c),'Prior visual candidate ref changed');
  }
  const priorIds=new Set(previous?.candidates.map(c=>c.occurrenceId)??[]);
  const art=deepFreeze({version:LIVE_WORLD_ART_VERSION,projectionOnly:true,scope:'single-native-epoch',sourceKey,lens,appearance:M6_APPEARANCE,
   sourceSupport:{sessionId:d.sessionId,epoch:d.epoch,sampleRate:d.sampleRate,channels:d.channels,firstContextFrame:d.firstContextFrame,verifiedPrefixFrames:receipt?.verifiedFrames??0,
    canonicalThroughFrame:s.canonicalThroughFrame,verifiedRoot:receipt?.root??null,journalRevision:receipt?.revision??null,journalState:receipt?.state??null,
    unknownTail:s.unknownTail,knownGap:receipt?.knownGap?frozenCopy(receipt.knownGap):null,verifiedResidualFrames:s.residualVerifiedFrames},
   ruler,rulerStatus:s.rulerStatus,rank,geometryEligible:eligible,occurrenceStates,candidates,priorCandidateCount:oldCount,addedCandidateIds:candidates.filter(c=>!priorIds.has(c.occurrenceId)).map(c=>c.occurrenceId),held:HOLD});
  // All validation/recomputation succeeded: advance verified derived cache,
  // NOT visual base, in one synchronous step.
  accepted={descriptor:frozenCopy(d),head:frozenCopy(head),receipt:receipt?frozenCopy(receipt):null,ruler:s.ruler?frozenCopy(s.ruler):null};
  entries=nextEntries;highest=sequence;totalCompileOne+=compileOneCount;totalNewRows+=delta;totalBootstrapReevaluations+=bootstrapReevaluations;
  staged=Object.freeze({sequence,baseSequence,art,metrics:Object.freeze({newRows:delta,compileOneCount,reusedCandidates,reusedEntries,bootstrapReevaluations,projectionMs,localCompileMs})});
  return staged;
 }
 function commit(stage){assert(stage===staged&&stage.baseSequence===(committed?.sequence??null),'Foreign visual draft');committed=stage;staged=null;return {status:'committed',sequence:stage.sequence};}
 function discard(stage){assert(stage===staged,'Foreign visual draft');staged=null;return {status:'discarded',sequence:stage.sequence};}
 return Object.freeze({prepare,commit,discard,state});
}
