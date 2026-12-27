// G3b isolated candidate, not an official render/persistence/adoption path.
// The G3 plan supplied here must already come from independently verified
// native PCM and durable occurrence observations. This module does not
// re-verify storage or introduce any WAV identity, file layer, or playback.
import {LIVE_PLAN_VERSION,liveSourceKey} from './m10-live-observation-plan.mjs';
import {LIVE_OBSERVATION_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {attachRecipes} from './scene-recipe-mosaic.mjs';
import {attachSwirlForms} from './swirl-forms.mjs';
import {compileM6SceneIntents,visualRecipe} from './scene-intent.mjs';
import {M6_APPEARANCE} from './m6-visual-affinity.mjs';
import {terrainMaterialRecipe,ownerTerrainSampler,MOSAIC_TERRAIN_VERSION} from './terrain-mosaic.mjs';
import {TERRAIN_COMPOSITION_VERSION} from './m6-terrain-composition.mjs';
export const LIVE_WORLD_ART_VERSION='soundrium.live-world-art.v1';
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
/** Scope is exactly one epoch. No cross-epoch overlay/position. A previous
 * candidate (if supplied) is checked against a fresh deterministic oracle;
 * no old supported position, recipe, terrain intent or identity may change.
 * Same-prefix repeat is a no-op in addedCandidateIds. Prior held observations
 * can first acquire art at ruler freeze, but never get invented coordinates. */
export function compileLiveWorldArt(plan,{sourceKey=null,lens='coarse',previous=null,maxObservations=360}={}){
 assert(plan&&typeof plan.snapshot==='function'&&typeof plan.project==='function'&&typeof plan.canonicalObservations==='function'&&['coarse','detail'].includes(lens)&&integer(maxObservations)&&maxObservations>0&&maxObservations<=360,'Invalid G3 live art scope');
 const snap=plan.snapshot(),p=plan.project({lens}),rows=plan.canonicalObservations();
 assert(snap.version===LIVE_PLAN_VERSION&&p.version===LIVE_PLAN_VERSION&&p.projectionOnly===true&&p.lens===lens&&Array.isArray(snap.epochs)&&Array.isArray(rows),'Invalid G3 projection contract');
 assert(sourceKey!==null||snap.epochs.length===1,'Choose one native source epoch');
 const s=sourceKey===null?snap.epochs[0]:snap.epochs.find(x=>x.descriptor.sourceKey===sourceKey);
 assert(s&&s.descriptor.sourceKey===liveSourceKey(s.descriptor),'Unknown native epoch source');
 sourceKey=s.descriptor.sourceKey;
 const d=s.descriptor,domain=p.domains.find(q=>q.sourceKey===sourceKey);
 assert(domain&&domain.projectionDomain===d.projectionDomain&&integer(s.canonicalObservations)&&s.canonicalObservations<=maxObservations&&s.canonicalThroughFrame===s.canonicalObservations*d.sampleRate&&domain.canonicalObservations===s.canonicalObservations,'Invalid or oversized epoch support');
 const list=rows.filter(r=>r.sessionId===d.sessionId&&r.epoch===d.epoch);
 assert(list.length===s.canonicalObservations&&list.every((r,i)=>r.startFrame===i*d.sampleRate&&r.occurrenceId===s.canonicalOccurrenceIds[i]),'Incomplete canonical occurrence lineage');
 const receipt=s.receipt;
 assert(!list.length||(receipt&&receipt.sessionId===d.sessionId&&receipt.epoch===d.epoch&&receipt.sampleRate===d.sampleRate&&receipt.channels===d.channels&&receipt.firstContextFrame===d.firstContextFrame&&receipt.verifiedFrames>=s.canonicalThroughFrame&&HASH.test(receipt.root)),'Missing verified epoch prefix');
 const rank=s.ruler?.rankByLens[lens]??null,cal=s.ruler?.calibration??null;
 const eligible=domain.geometryEligible===true&&rank>=3&&s.ruler?.status==='frozen'&&cal!==null;
 assert(domain.rank===rank&&(!eligible||same(cal,p.calibrationByDomain[d.projectionDomain])),'Ruler eligibility or frozen calibration inconsistent');
 const ruler=cal?{origin:s.ruler.origin,rankByLens:s.ruler.rankByLens,referenceOccurrenceIds:s.ruler.referenceOccurrenceIds,referenceWindowIds:s.ruler.referenceWindowIds,calibration:cal}:null;
 const byId=new Map((p.numericWorld?.nodes??[]).filter(n=>n.liveSourceKey===sourceKey).map(n=>[n.id,n]));
 const coords=new Map(p.supportedCoordinates.filter(n=>n.sourceKey===sourceKey).map(n=>[n.occurrenceId,n]));
 if(eligible)assert(byId.size===list.length&&coords.size===list.length&&p.numericWorld.stats.calibrationEvents.length===0,'Incomplete G3 numeric projection');
 const occurrenceStates=[],candidates=[];
 for(const row of list){
  const support=rowSupport(row,s),n=byId.get(row.occurrenceId),coord=coords.get(row.occurrenceId);
  let status='held-ruler';
  if(row.observation.valid!==true)status='held-noncomparable';
  else if(eligible){
   assert(n&&coord&&n.id===row.occurrenceId&&n.liveOccurrenceId===row.occurrenceId&&n.liveSourceKey===sourceKey&&n.comparisonDomain===d.projectionDomain&&n.startFrame===row.startFrame&&n.endFrame===row.endFrame&&n.livePcmSha256===row.pcmSha256&&Object.keys(row.observation).every(k=>same(row.observation[k],k==='comparisonDomain'?n.measurementDomain:n[k])),'Native/numeric observation mismatch');
   assert(coord.projectionDomain===d.projectionDomain&&coord.rank===3&&coord.notComparable===false&&n.notComparable===false&&['x','y','z'].every(k=>finite(coord[k])&&Object.is(coord[k],n[k])),'Unsupported or mismatched G3 coordinates');
   candidates.push(compileOne(row,n,coord,s,lens));status='candidate';
  }else if(rank!==null&&rank<3)status='held-rank-deficient';
  if(row.observation.valid!==true&&eligible)assert(n?.notComparable===true&&coord?.notComparable===true&&['x','y','z'].every(k=>coord[k]===null),'Invalid observation incorrectly placed');
  occurrenceStates.push({...support,status});
 }
 let oldCount=0;
 if(previous!==null){
  assert(previous.version===LIVE_WORLD_ART_VERSION&&previous.sourceKey===sourceKey&&previous.lens===lens&&previous.appearance===M6_APPEARANCE&&Array.isArray(previous.occurrenceStates)&&previous.occurrenceStates.length<=occurrenceStates.length&&Array.isArray(previous.candidates)&&(!previous.ruler||same(previous.ruler,ruler)),'Foreign/regressed live art candidate');
  const priorSupport=previous.sourceSupport;
  assert(priorSupport&&priorSupport.sessionId===d.sessionId&&priorSupport.epoch===d.epoch&&priorSupport.sampleRate===d.sampleRate&&priorSupport.channels===d.channels&&priorSupport.firstContextFrame===d.firstContextFrame&&priorSupport.canonicalThroughFrame===previous.occurrenceStates.length*d.sampleRate&&priorSupport.verifiedPrefixFrames<= (receipt?.verifiedFrames??0)&&
   (priorSupport.journalRevision===null||receipt&&receipt.revision>=priorSupport.journalRevision&&(receipt.revision!==priorSupport.journalRevision||receipt.root===priorSupport.verifiedRoot)),'Regressed or mismatched native prior prefix');
  const currentById=new Map(candidates.map(c=>[c.occurrenceId,c]));
  for(let i=0;i<previous.occurrenceStates.length;i++){
   const {status:before,...old}=previous.occurrenceStates[i],{status:after,...now}=occurrenceStates[i];
   assert(same(old,now)&&(before===after||before==='held-ruler'&&['candidate','held-rank-deficient'].includes(after)),'Changed prior occurrence support');
  }
  assert(previous.candidates.every(c=>same(c,currentById.get(c.occurrenceId))),'Prior art/position changed');
  assert(same(previous.candidates.map(c=>c.occurrenceId),previous.occurrenceStates.filter(c=>c.status==='candidate').map(c=>c.occurrenceId))&&new Set(previous.candidates.map(c=>c.occurrenceId)).size===previous.candidates.length,'Missing/duplicate/out-of-prefix prior candidate');
  oldCount=previous.candidates.length;
 }
 const priorIds=new Set(previous?.candidates.map(c=>c.occurrenceId)??[]);
 const result={version:LIVE_WORLD_ART_VERSION,projectionOnly:true,scope:'single-native-epoch',sourceKey,lens,appearance:M6_APPEARANCE,
  sourceSupport:{sessionId:d.sessionId,epoch:d.epoch,sampleRate:d.sampleRate,channels:d.channels,firstContextFrame:d.firstContextFrame,verifiedPrefixFrames:receipt?.verifiedFrames??0,
   canonicalThroughFrame:s.canonicalThroughFrame,verifiedRoot:receipt?.root??null,journalRevision:receipt?.revision??null,journalState:receipt?.state??null,
   unknownTail:s.unknownTail,knownGap:s.knownGap,verifiedResidualFrames:s.residualVerifiedFrames},
  ruler,rulerStatus:s.rulerStatus,rank,geometryEligible:eligible,occurrenceStates,candidates,priorCandidateCount:oldCount,
  addedCandidateIds:candidates.filter(c=>!priorIds.has(c.occurrenceId)).map(c=>c.occurrenceId),held:HOLD};
 return copy(result);
}
