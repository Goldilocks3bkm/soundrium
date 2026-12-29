// M7 X2 candidate A. Pure detached presentation, never writes new observations.
import {shapeForSilhouette,silhouetteFor} from './m6-silhouette.mjs';
import {detailWitness} from './m6-visual-affinity.mjs';
import {deriveMotionCovariance,validateSupportedSecond,MOTION_COVARIANCE_VERSION} from './m7-motion-covariance.mjs';
export const M7_APPEARANCE='soundrium.world-recipe.m7-x2-shape-grammar';
export const M7_SILHOUETTE_VERSION='soundrium.silhouette.v1';
export const M7_SHAPE_RULE_VERSION='soundrium.silhouette.v1-candidate-a1';
export const M7_SHAPE_RULES=Object.freeze({
 rankMin:1,rankMax:12,
 slotRanges:Object.freeze({radial:Object.freeze([2,6]),branch:Object.freeze([2,6]),layer:Object.freeze([3,7]),shell:Object.freeze([0,4])}),
 legacyCounts:Object.freeze({radial:6,branch:3,layer:5,shell:0}),
 bendX:.14,twistRadians:.30,alternateAngle:.14,layerOffset:.18,layerDepthOffset:.13,layerBendX:.28,layerTwistRadians:.55,layerCurveHeightFactor:1.5,areaMin:.55,areaMax:1,extendMin:.80,extendMax:1,
 budgetRadius:1.35,budgetHeight:1.18,geometryTolerance:1e-8,
 boundaryTolerance:1e-9, prefixBins:20,prefixStemRadius:.035,prefixStemHeight:.40
});
const R=M7_SHAPE_RULES;
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite;
const sum=a=>a.reduce((s,x)=>s+x,0);
const smooth=x=>x*x*(3-2*x);
const scalar=(x,a,b)=>finite(x)&&x>=a-1e-9&&x<=b+1e-9;
const val=(value,reason=null)=>({value,valid:value!==null,reason});
function parentSupport(f){
 const p=validateSupportedSecond(f);
 return p.reason===null&&!f.notComparable&&!f.visualUnsupported;
}
function missing(reason,legacy){return {version:M7_SILHOUETTE_VERSION,ruleVersion:M7_SHAPE_RULE_VERSION,featureVersion:MOTION_COVARIANCE_VERSION,valid:false,reason,kind:legacy?.kind??null,legacyKind:legacy?.kind??null,legacyMargin:legacy?.margin??null,writers:{} };}
/** Slot activation is piecewise-continuous at integer boundaries. All slot
 * angles/ordinal addresses fixed by grammar independent of active count. */
export function slotSchedule(kind,rank){
 const limits=R.slotRanges[kind],old=R.legacyCounts[kind];
 if(!limits)throw TypeError('Unknown M7 slot topology');
 const valid=scalar(rank,R.rankMin,31+1e-6);
 const f=valid?C((rank-R.rankMin)/(R.rankMax-R.rankMin)):null;
 const value=f===null?old:limits[0]+f*(limits[1]-limits[0]);
 // Exactly round near integer only when numerical roundoff (machine epsilon)
 // would otherwise append an unmeasurable positive-volume slot.
 const k=Math.abs(value-Math.round(value))<Number.EPSILON*8?Math.round(value):value;
 const slots=[];for(let j=0;j<limits[1];j++){
  const weight=smooth(C(k-j));if(weight>0)slots.push({ordinal:j,activation:weight,complete:weight===1});
 }
 const margins=Array.from({length:limits[1]-limits[0]+1},(_,i)=>({threshold:limits[0]+i,margin:k-(limits[0]+i)}));
 return {valid,rank:valid?rank:null,value:k,limits:[...limits],completeCount:slots.filter(x=>x.complete).length,visibleCount:slots.length,slots,margins};
}
/** This function accepts the original node and detached M6 visual projection;
 * writer evidence is small, serializable, owner-ID-free and deterministic. */
export function compileSilhouetteV1(node,projection){
 const legacy=projection?.m6?.topology;
 if(!['ground','horizon'].includes(node?.zone)||!legacy||legacy.version!=='soundrium.silhouette.v0'||!(legacy.kind in R.slotRanges))return missing('legacy-shape-unavailable-or-sky',legacy);
 const m=deriveMotionCovariance(node),{shape,reason}=shapeForSilhouette(node),d=detailWitness(node);
 if(!parentSupport(node))return missing('parent-support-unavailable',legacy);
 if(!shape||d.detail===null)return missing(reason??d.reason??'shape-detail-unavailable',legacy);
 if(silhouetteFor(node).kind!==legacy.kind)return missing('legacy-shape-projection-inconsistent',legacy);
 const power=shape.relativeRms.map(x=>x*x),t=sum(power.map((x,k)=>x*(k+.5)/20))/sum(power);
 if(!node.numericOnly&&(!finite(node.observers?.shape?.temporalCentroid)||Math.abs(node.observers.shape.temporalCentroid-t)>1e-5))return missing('inconsistent-shape-centroid',legacy);
 const e=C(-sum(d.detail.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(32));
 const rank=m.valid&&m.cumulative.valid&&scalar(m.cumulative.effectiveRank,R.rankMin,31+1e-6)?m.cumulative.effectiveRank:null;
 const signed=m.valid&&m.direction.valid&&scalar(m.direction.signedPersistence,-1,1)?C(m.direction.signedPersistence,-1,1):null;
 const corr=m.valid&&m.pair.valid&&scalar(m.pair.aggregateCorrelation,-1,1)?C(m.pair.aggregateCorrelation,-1,1):null;
 return {version:M7_SILHOUETTE_VERSION,ruleVersion:M7_SHAPE_RULE_VERSION,featureVersion:MOTION_COVARIANCE_VERSION,valid:true,reason:null,kind:legacy.kind,legacyKind:legacy.kind,legacyMargin:legacy.margin??null,
  writers:{rank:val(rank,rank===null?m.cumulative.reason??m.reason??'rank-undefined':null),direction:val(signed,signed===null?m.direction.reason??m.reason??'direction-undefined':null),correlation:val(corr,corr===null?m.pair.aggregateReason??m.pair.reason??m.reason??'pair-undefined':null),entropy:val(e),extension:val(C(t))},
  slots:slotSchedule(legacy.kind,rank),
  dependent:{area:R.areaMin+(R.areaMax-R.areaMin)*e,extend:R.extendMin+(R.extendMax-R.extendMin)*t,
   bend:signed===null?0:signed,alternate:corr===null?null:(1-corr)/2},
  diagnostic:{motionValid:m.valid,motionReason:m.reason,rankFloor:m.cumulative.reason??null,winningPair:m.pair.bands??null,selectionMargin:m.pair.selectionMargin??null}
 };
}
export function addM7Projection(node,projection){
 if(!projection?.m6)return projection;
 return {...projection,m7:compileSilhouetteV1(node,projection)};
}
/** M7 pre-completion drawing must not depend on unseen suffix (or on
 * presentation scale/full-level/color/position selected by full measurement).
 * Local prefix geometry depends ONLY on completed bins count. The root is the
 * already registered display location, not a partial observation coordinate.
 * In a genuinely live mode, don't reuse unavailable full-location geometry.
 */
export function m7RevealPhase(phase,{completeMode=false}={}){
 const u=completeMode?1:C(finite(phase)?phase:0);
 const completedBins=u>=1?R.prefixBins:Math.min(R.prefixBins-1,Math.floor(u*R.prefixBins));
 return {mode:completeMode?'completed-static':'recorded-local-reveal',completedBins,revealComplete:completedBins===R.prefixBins,selectable:completedBins===R.prefixBins,
  neutralHeight:R.prefixStemHeight*completedBins/R.prefixBins,neutralRadius:R.prefixStemRadius};
}

export const usesM7LocalReveal=(node,recipe)=>recipe?.m7?.version===M7_SILHOUETTE_VERSION&&recipe.m7.valid===true&&['ground','horizon'].includes(node?.zone);
/** Standalone elapsed clock for M7-only recorded reveal: exact 8s to full
 * support plus 2s completed hold. No extrapolated time during modal/hidden.
 * The existing M6 scheduler remains unchanged. */
export function advanceM7Reveal(phase,holdElapsed,elapsed){
 if(!finite(elapsed)||elapsed<0)throw TypeError('Invalid M7 reveal elapsed');
 const t=(C(finite(phase)?phase:0)*8+(phase===1?C(finite(holdElapsed)?holdElapsed:0,0,2):0)+elapsed)%10;
 return {phase:t>=8?1:t/8,holdElapsed:t>=8?t-8:0};
}
