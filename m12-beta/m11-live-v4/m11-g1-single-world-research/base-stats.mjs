// Exact frozen R10 layered stats from node projections + indexed degrees.
// No edge array allocation. Both lenses' calibration cohorts are immutable.
const zones=()=>({ground:0,sky:0,horizon:0});
function domainStats(nodes,cal,lens,seed,visible){
 let comparableNodes=0,displayClampedNodes=0,degree=0;const z=zones();
 for(const n of nodes)if(!n.notComparable){comparableNodes++;z[n.zone]++;if(n.displayClamped)displayClampedNodes++;degree+=visible?n.geometry.degree:n.allDegree;}
 const comparablePairs=comparableNodes*(comparableNodes-1)/2;
 return {version:'field-sonar-world/1',lens,uncalibrated:true,threshold:cal?.threshold??null,thresholdQuantile:.15,referenceCount:cal?.referenceCount??0,comparableNodes,notComparableNodes:nodes.length-comparableNodes,comparablePairs,nearPairs:degree/2,thresholdEvaluatedPairs:cal?.threshold==null?0:comparablePairs,displayClampedNodes,zones:z,geometrySeed:seed>>>0,worldLimits:[35,12,35],projectionRank:cal?.rank??0,graphCompleteForComparablePairs:cal!==null&&cal.threshold!==null,projection:'fixed PCA of sqrt probability, not metric display distance'};
}
function aggregate(domains,lens,seed,which){
 const items=domains.map(d=>d[which]),fields=['referenceCount','comparableNodes','notComparableNodes','comparablePairs','nearPairs','thresholdEvaluatedPairs','displayClampedNodes'];
 const s=Object.fromEntries(fields.map(k=>[k,items.reduce((a,x)=>a+x[k],0)]));s.zones=zones();for(const x of items)for(const k of Object.keys(s.zones))s.zones[k]+=x.zones[k];
 return {...s,version:'field-sonar-world/1+layers/1',lens,uncalibrated:true,threshold:domains.length===1?items[0].threshold:null,thresholdQuantile:.15,projectionRank:domains.length===1?items[0].projectionRank:null,graphCompleteForComparablePairs:items.length>0&&items.every(x=>x.graphCompleteForComparablePairs),geometrySeed:seed>>>0,worldLimits:[35,12,35],projection:'independent fixed PCA per comparisonDomain; overlaid display, not a shared metric scale'};
}
export function baseStats(index,facade,seed,hidden){
 const allNodes=new Map(facade.all.map(n=>[n.id,n])),domains=[];
 for(const [d,indices] of index.domains){
  const a=indices.map(i=>allNodes.get(index.rows[i].id)),v=a.filter(n=>!hidden.has(n.sourceHash)),cal=index.cals[d]?.[index.lens]??null;
  domains.push({domain:d,calibration:cal,all:domainStats(a,cal,index.lens,seed,false),visible:domainStats(v,cal,index.lens,seed,true),totalNodes:a.length,visibleNodes:v.length,hiddenNodes:a.length-v.length});
 }
 const stats=aggregate(domains,index.lens,seed,'visible'),all=aggregate(domains,index.lens,seed,'all'),totalPairs=all.comparableNodes*(all.comparableNodes-1)/2;
 Object.assign(stats,{domains,domainCount:domains.length,visibleDomainCount:domains.filter(d=>d.visibleNodes>0).length,hiddenNodes:facade.all.length-facade.nodes.length,totalNodes:facade.all.length,all,
 crossDomainPairsExcluded:stats.comparableNodes*(stats.comparableNodes-1)/2-stats.comparablePairs,allCrossDomainPairsExcluded:totalPairs-all.comparablePairs,calibrationEvents:[],sameDisplayScale:false});
 return {stats,calibration:domains.length===1?domains[0].calibration:null};
}
