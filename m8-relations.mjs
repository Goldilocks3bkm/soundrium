// M8: three rulers over one common set of complete canonical one-second targets.
// Read-only evidence. Existing observer definitions, graph calibration and source
// data are not modified. No inference from world coordinates or visual proximity.
import {compareObserverContradictions, CONTRADICTION_VERSION} from './contradiction.mjs';
export const M8_RELATIONS_VERSION='soundrium.m8-relations.v1';
export const M8_RELATION_LENSES=Object.freeze(['texture-detail','shape-envelope','motion-signed']);
const ord=(a,b)=>a<b?-1:a>b?1:0;
const rankOrder=(a,b)=>a.distance-b.distance||ord(a.id,b.id);
const collect=r=>new Map([...r.commonCandidates.map(x=>[x.id,{...x,byLens:x.lenses}]),...r.excluded.map(x=>[x.id,x])]);

/** Rank the intersection of all three supported candidate sets. Exact equality
 * (not an engineering margin or a rounded screen value) gives tied competition
 * ranks. Limit counts visible entries, extends across equal-distance cutoff.
 * Hidden entries retain all ranks and raw measurement evidence. No threshold.
 * Input is the trusted observation ledger, not a list of visible scene objects.
 */
export function rankM8Neighborhood(fragments,anchorId,{candidateIds=null,hiddenSourceHashes=[],limit=3}={}) {
 if(!Number.isSafeInteger(limit)||limit<0||limit>360)throw TypeError('Invalid visible candidate limit');
 const opts={candidateIds,hiddenSourceHashes,limit:0,includeTriplets:false};
 const first=compareObserverContradictions(fragments,anchorId,{...opts,lensA:M8_RELATION_LENSES[0],lensB:M8_RELATION_LENSES[1]});
 const second=compareObserverContradictions(fragments,anchorId,{...opts,lensA:M8_RELATION_LENSES[1],lensB:M8_RELATION_LENSES[2]});
 const a=collect(first),b=collect(second),ids=[...a.keys()].sort(ord);
 const commonCandidates=[],excluded=[];
 for(const id of ids){
   const left=a.get(id),right=b.get(id);
   if(!right)throw Error('Inconsistent common candidate identity set');
   const l=left.byLens,r=right.byLens;
   const shape=l[1],shape2=r[0];
   if(shape.distance!==shape2.distance||shape.domain!==shape2.domain||shape.reason!==shape2.reason)throw Error('Inconsistent shared Shape ruler');
   const ls=[l[0],shape,r[1]].map(({rank,...x})=>({...x}));
   const support=left.support,visible=left.visible;
   if(!support||ls.some(x=>x.distance===null)){
     excluded.push({id,support,visible,reason:left.reason??right.reason??'not jointly comparable under all three rulers',byLens:ls});continue;
   }
   commonCandidates.push({id,support,visible,sourceHash:support.sourceHash,lenses:ls});
 }
 const descriptions=[first.lenses[0],first.lenses[1],second.lenses[1]];
 const lenses=descriptions.map((desc,j)=>{
   const sorted=commonCandidates.map(c=>({id:c.id,visible:c.visible,sourceHash:c.sourceHash,support:c.support,...c.lenses[j]})).sort(rankOrder);
   let last,rank;
   for(let i=0;i<sorted.length;i++){
     const x=sorted[i];if(i===0||last!==x.distance)rank=i+1;last=x.distance;x.rank=rank;
   }
   const ranks=new Map(sorted.map(x=>[x.id,x.rank]));
   for(const row of commonCandidates)row.lenses[j].rank=ranks.get(row.id);
   const visible=sorted.filter(x=>x.visible),cutoff=limit>0&&visible.length?visible[Math.min(limit,visible.length)-1]:null;
   const visibleTop=cutoff?visible.filter(x=>x.distance<=cutoff.distance):[];
   return {...desc,all:sorted,visibleTop,cutoffRank:cutoff?.rank??null,cutoffDistance:cutoff?.distance??null,
     hiddenCount:sorted.length-visible.length,omittedVisibleCount:visible.length-visibleTop.length,
     tiedCutoffIncluded:visibleTop.length>limit,threshold:null,calibrated:false};
 });
 const count=commonCandidates.length,visibility=commonCandidates.filter(x=>x.visible).length;
 const state=!first.anchorSupport?first.state:lenses.some(x=>!x.anchorAvailable)?'anchor-observer-unavailable':!count?'no-common-candidates':'ranked';
 return {version:M8_RELATIONS_VERSION,sourceComparisonVersion:first.sourceComparisonVersion,sourceContradictionVersion:CONTRADICTION_VERSION,
   anchorId,anchorSupport:first.anchorSupport,anchorVisible:first.anchorVisible,state,limit,lenses,commonCandidates,excluded,
   candidateCounts:{requested:ids.length,jointlySupported:count,visibleJointlySupported:visibility,excluded:excluded.length},
   rankKind:'exact competition ranks over the joint candidate set; ties use unrounded distance equality',
   omissionKind:'display limit only; all joint candidates and exact ranks retained; cutoff ties included; hidden not removed from rank',
   relationKind:'observer-specific exact distances and ordinal ranks, not threshold edges, perception or physical position',threshold:null,calibrated:false};
}
