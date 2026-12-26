// Soundrium M1.5 structure-to-visual adapter. Measurements stay separate from
// appearance: no changes to original feature vectors, distances, projections,
// calibration, existing graph edges, source PCM or recording metadata.
import {observeTimeline,STRUCTURE_VERSION} from "./observer-structure.mjs";
export const STRUCTURE_VISUAL_VERSION="soundrium.structure-visual.v1";
const cache=new WeakMap();
const finite=Number.isFinite;
const unit=x=>finite(x)&&x>=0&&x<=1?x:null;
const idOf=f=>f?.id??f?.fragmentId??null;
const EMPTY=Object.freeze([]);

// Contract: committed fragments are immutable; a changed feature payload must
// be replaced by a new fragment or array, or explicitly invalidate the cache.
function stamps(f){return [f,idOf(f),f?.sourceHash,f?.comparisonDomain,f?.startFrame,f?.endFrame,
 f?.valid,f?.rms,f?.detail,f?.observers,f?.observers?.shape,f?.observers?.motion,f?.visitGroup,
 f?.visitGroupConfirmed,f?.gapBefore,f?.gapAfter,f?.numericOnly,f?.start,f?.end,
 f?.gapWithin,f?.partial,f?.missing,f?.deviceMuted];}
function timeline(fragments){
 const prev=cache.get(fragments);
 if(prev&&prev.rows.length===fragments.length&&fragments.every((f,i)=>{
  const row=stamps(f),old=prev.rows[i];return row.every((x,j)=>Object.is(x,old[j]));
 }))return prev;
 const analysis=observeTimeline(fragments),byMember=new Map();
 for(const w of analysis.windows)for(const id of w.memberIds){
  if(!byMember.has(id))byMember.set(id,[]);
  byMember.get(id).push(w);
 }
 const entry={rows:fragments.map(stamps),analysis,byMember};cache.set(fragments,entry);
 return entry;
}
export function structureTimeline(fragments){return timeline(fragments).analysis;}
export function invalidateStructureCache(fragments){return cache.delete(fragments);}

/** Only the causal prefix of an explicit archive observation supplies links.
 * No inferred location/age/maturity and no new graph edges. */
function archiveVisual(obs){
 if(!obs?.valid||!Array.isArray(obs.nearEvidence))return null;
 const evidence=obs.nearEvidence.filter(e=>typeof e?.id==="string"&&unit(e.distance)!==null)
  .map(e=>({id:e.id,distance:e.distance,source:e.source??null}))
  .sort((a,b)=>a.distance-b.distance||(a.id<b.id?-1:a.id>b.id?1:0));
 const s=obs.visitSupport;
 return {state:obs.state,nearCount:evidence.length,evidence,nearest:obs.nearest?
  {id:obs.nearest.id,distance:obs.nearest.d,source:obs.nearest.source??null}:null,
  visitSupport:s?.valid===true?{comparableVisits:s.comparableVisits,supportingVisits:s.supportingVisits,
   exposureK:s.exposureK,evidence:s.evidence}:null,
  relationKind:"confirmed within prior comparable prefix; not a location or calibrated rarity"};
}
function rhythmVisual(obs){
 const c=obs?.strongest,s=obs?.support;
 if(obs?.valid!==true||s?.scaleSeconds!==1||!c||!finite(c.periodSeconds)||c.periodSeconds<=0||
    unit(c.acf)===null||!finite(c.cycles)||c.cycles<3)return null;
 return {periodSeconds:c.periodSeconds,acf:c.acf,cyclesInOneSecond:1/c.periodSeconds,
  amplitude:.04+.16*c.acf,phaseKnown:false,interpretation:"illustrative motion from candidate period; not measured phase or musical tempo",
  supportSeconds:1};
}
function recurrenceVisual(obs){
 if(obs?.valid!==true||obs.support?.scaleSeconds!==1||obs.observer!=="recurrence-local")return null;
 const RR=unit(obs.RR),DET=unit(obs.DET),LAM=unit(obs.LAM);
 if(RR===null)return null;
 return {RR,DET,LAM,repeatCount:RR===0?0:Math.ceil(12*RR),layerCount:LAM===null?null:LAM===0?0:Math.ceil(5*LAM),
  diagonalContinuity:DET,holdDensity:LAM,supportSeconds:1,
  surfaceKind:"visual repetition from local TV recurrence, no source-count inference"};
}
function predictionVisual(obs){
 if(obs?.valid!==true||obs.support?.targetSeconds!==1)return null;
 const previousError=unit(obs.previousError),medianError=unit(obs.medianError);
 if(previousError===null||medianError===null)return null;
 return {previousError,medianError,accentHue:.08+.76*previousError,
  strength:.5*Math.sqrt(medianError),supportSeconds:1,
  interpretation:"retrospective display of two baseline prediction errors; not physical color or prediction of future audio"};
}
/** Annotation contains optional visual properties. Null means no effect.
 * The large windows stay on the measurement side; their IDs may be shown as
 * supported bands/links, but are not silently mapped to one-second motion.
 */
export function visualForStructure(obs){
 return {version:STRUCTURE_VISUAL_VERSION,
  rhythm:rhythmVisual(obs?.rhythm),recurrence:recurrenceVisual(obs?.recurrence),
  prediction:predictionVisual(obs?.predictability),archive:archiveVisual(obs?.archive),
  supportWindows:(obs?.longWindows??EMPTY).map(w=>({id:w.id,scaleSeconds:w.scaleSeconds,memberIds:w.memberIds,
   rhythmValid:w.rhythm?.valid===true,recurrenceValid:w.recurrence?.valid===true}))};
}
/** Evaluate the editorial visual motion within a known recorded local second.
 * phase is the 0..1 local display fraction, not real wall time or PCM phase.
 * Explicit active:true is required, e.g. when the user scrubs/plays that
 * interval's known visual preview. Outside the interval, no rhythmic effect.
 */
export function structureAt(visual,phase,{active=false}={}){
 const v=visual??{},r=v.rhythm;
 let rhythmPulse=null,rhythmDisplacement=null;
 if(active===true&&finite(phase)&&phase>=0&&phase<=1&&r?.supportSeconds===1&&finite(r.periodSeconds)&&r.periodSeconds>0){
  // Artistic phase chosen zero: ACF only measures candidate period.
  rhythmPulse=.5-.5*Math.cos(2*Math.PI*phase/r.periodSeconds);
  rhythmDisplacement=rhythmPulse*r.amplitude;
 }
 return {rhythmPulse,rhythmDisplacement,recurrence:v.recurrence??null,
  prediction:v.prediction??null,archive:v.archive??null,supportWindows:v.supportWindows??EMPTY,
  interpretation:"static completed observations plus optional local illustrative motion"};
}
function counts(items){
 const stats={total:items.length,numericOnly:0,
  rhythm:{supported:0,candidatePresent:0,candidateAbsent:0,undefined:0},
  recurrence:{supported:0,noRecurrence:0,detSupported:0,lamSupported:0,undefined:0},
  prediction:{supported:0,undefined:0},
  archive:{supported:0,exists:0,absent:0,unknown:0,visitSupportConfirmed:0,visitSupportUnknown:0}};
 for(const {obs,numericOnly} of items){
  if(numericOnly)stats.numericOnly++;
  if(obs?.rhythm?.valid===true){stats.rhythm.supported++;stats.rhythm[obs.rhythm.strongest?"candidatePresent":"candidateAbsent"]++;}
  else stats.rhythm.undefined++;
  if(obs?.recurrence?.valid===true){stats.recurrence.supported++;if(obs.recurrence.RR===0)stats.recurrence.noRecurrence++;
   if(unit(obs.recurrence.DET)!==null)stats.recurrence.detSupported++;
   if(unit(obs.recurrence.LAM)!==null)stats.recurrence.lamSupported++;}
  else stats.recurrence.undefined++;
  stats.prediction[obs?.predictability?.valid===true?"supported":"undefined"]++;
  if(obs?.archive?.valid===true)stats.archive.supported++;
  const state=obs?.archive?.state;
  stats.archive[state==="exists-in-comparable-prefix"?"exists":state==="absent-in-comparable-prefix"?"absent":"unknown"]++;
  stats.archive[obs?.archive?.visitSupport?.valid===true?"visitSupportConfirmed":"visitSupportUnknown"]++;
 }
 return stats;
}
function windowStats(windows,visibleIds,scale){
 const s={total:0,allVisible:0,partiallyVisible:0,hidden:0,rhythmSupported:0,rhythmCandidatePresent:0,rhythmCandidateAbsent:0,
  rhythmUndefined:0,recurrenceSupported:0,recurrenceUndefined:0,detSupported:0,lamSupported:0};
 for(const w of windows)if(w.scaleSeconds===scale){
  s.total++;const visible=w.memberIds.filter(id=>visibleIds.has(id)).length;
  s[visible===w.memberIds.length?"allVisible":visible?"partiallyVisible":"hidden"]++;
  if(w.rhythm?.valid===true){s.rhythmSupported++;s[w.rhythm.strongest?"rhythmCandidatePresent":"rhythmCandidateAbsent"]++;}
  else s.rhythmUndefined++;
  if(w.recurrence?.valid===true){s.recurrenceSupported++;if(unit(w.recurrence.DET)!==null)s.detSupported++;
   if(unit(w.recurrence.LAM)!==null)s.lamSupported++;}
  else s.recurrenceUndefined++;
 }
 return s;
}
/** Adds only structure, structureVisual and structureStats. No geometry/PCA,
 * recipe rewriting, edge mutations or new distances. Source visibility does
 * not enter observations: only their presentation summary is filtered.
 */
export function annotateStructure(world,fragments){
 if(!world||!Array.isArray(world.nodes)||!Array.isArray(fragments))throw TypeError("world.nodes and committed fragments required");
 const {analysis,byMember}=timeline(fragments);
 const allIds=new Set(fragments.map(idOf).filter(id=>id!==null));
 const visibleIds=new Set(world.nodes.map(idOf).filter(id=>id!==null));
 for(const node of world.nodes){
  const id=idOf(node),observed=analysis.byId[id]??null;
  const obs=observed?{...observed,longWindows:byMember.get(id)??EMPTY}:null;
  node.structure=obs;
  const visual=visualForStructure(obs);
  if(visual.archive)visual.archive={...visual.archive,
   visibleEvidence:visual.archive.evidence.filter(e=>visibleIds.has(e.id))};
  node.structureVisual=visual;
 }
 const all=counts(fragments.map(f=>({obs:analysis.byId[idOf(f)],numericOnly:f?.numericOnly===true})));
 const visible=counts(world.nodes.map(n=>({obs:analysis.byId[idOf(n)],numericOnly:n?.numericOnly===true})));
 world.structureStats={version:STRUCTURE_VERSION,visualVersion:STRUCTURE_VISUAL_VERSION,
  total:allIds.size,visibleNodes:visibleIds.size,all,visible,
  windows:{5:windowStats(analysis.windows,visibleIds,5),30:windowStats(analysis.windows,visibleIds,30)},
  windowCount5:analysis.windows.filter(w=>w.scaleSeconds===5).length,windowCount30:analysis.windows.filter(w=>w.scaleSeconds===30).length,
  note:"支持された測定・候補なし・未定義／訪問不明は別。全記録から計算、表示選択によって測定値不変。"};
 return world;
}

// Full-ledger record view for independent comparison lenses. This uses the
// same cached temporal observations, including layers currently not visible.
export function structureComparisonRecords(fragments){
 const {analysis}=timeline(fragments);
 return fragments.map(f=>({...f,structure:analysis.byId[idOf(f)]??null}));
}
