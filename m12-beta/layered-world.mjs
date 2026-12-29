// Independent comparison domains, overlaid solely for display.
// Source visibility never enters calibration or distance computation.
import {compileWorld} from './world-field.mjs';
const LENSES=['coarse','detail'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const kindFor=l=>{if(l==='coarse'||l==='texture-coarse')return 'coarse';if(['detail','detailed','texture','texture-detail'].includes(l))return 'detail';throw new RangeError('Unsupported texture lens: '+l)};
const keyFor=d=>d===null?'':d;
const zeroZones=()=>({ground:0,sky:0,horizon:0});
function sliceVisible(w,hidden){
  const shown=w.nodes.filter(n=>!hidden.has(n.sourceHash)),ids=new Set(shown.map(n=>n.id));
  const nodes=shown.map(n=>{
    const neighborDistances=n.neighborDistances.filter(e=>ids.has(e.id));
    return {...n,neighborDistances,neighbors:neighborDistances.map(e=>e.id),
      geometry:n.geometry?{...n.geometry,degree:neighborDistances.length}:null,
      allDegree:n.neighborDistances.length};
  });
  const edges=w.edges.filter(e=>ids.has(e.a)&&ids.has(e.b));
  let comparableNodes=0,displayClampedNodes=0,zones=zeroZones();
  for(const n of nodes)if(!n.notComparable){comparableNodes++;zones[n.zone]++;if(n.displayClamped)displayClampedNodes++}
  const comparablePairs=comparableNodes*(comparableNodes-1)/2;
  return {nodes,edges,stats:{...w.stats,comparableNodes,notComparableNodes:nodes.length-comparableNodes,
    comparablePairs,nearPairs:edges.length,thresholdEvaluatedPairs:w.calibration?.threshold!=null?comparablePairs:0,
    displayClampedNodes,zones}};
}
function aggregate(domains,kind,seed,which){
  const items=domains.map(d=>d[which]);
  const fields=['referenceCount','comparableNodes','notComparableNodes','comparablePairs','nearPairs','thresholdEvaluatedPairs','displayClampedNodes'];
  const stats=Object.fromEntries(fields.map(k=>[k,items.reduce((s,x)=>s+x[k],0)]));
  stats.zones=zeroZones();
  for(const x of items)for(const k of Object.keys(stats.zones))stats.zones[k]+=x.zones[k];
  return {...stats,version:'field-sonar-world/1+layers/1',lens:kind,uncalibrated:true,
    threshold:domains.length===1?items[0].threshold:null,thresholdQuantile:.15,
    projectionRank:domains.length===1?items[0].projectionRank:null,
    graphCompleteForComparablePairs:items.length>0&&items.every(x=>x.graphCompleteForComparablePairs),
    geometrySeed:Number(seed)>>>0,worldLimits:[35,12,35],
    projection:'independent fixed PCA per comparisonDomain; overlaid display, not a shared metric scale'};
}
export function compileLayeredWorld(fragments,{lens='texture',calibrationByDomain={},hiddenSourceHashes=[],seed=177}={}){
  if(!Array.isArray(fragments))throw new TypeError('fragments must be an array');
  if(!calibrationByDomain||typeof calibrationByDomain!=='object'||Array.isArray(calibrationByDomain))throw new TypeError('Invalid calibrationByDomain');
  const kind=kindFor(lens);
  const hidden=new Set(hiddenSourceHashes??[]);
  const domains=new Map(),globalIds=new Set();
  for(let i=0;i<fragments.length;i++){
    const f=fragments[i];if(!f||typeof f!=='object')throw new TypeError('Invalid fragment at '+i);
    const d=f.comparisonDomain??null;
    if(d!==null&&(typeof d!=='string'||d===''))throw new TypeError('comparisonDomain must be a nonempty string or null');
    const id=f.id??f.fragmentId??('fragment-'+i);
    if(globalIds.has(id))throw new TypeError('Duplicate fragment id '+id);globalIds.add(id);
    if(!domains.has(d))domains.set(d,[]);
    domains.get(d).push({...f,id});
  }
  // Do not drop dormant domains from saved calibration. Null domain uses empty key.
  const cals=Object.create(null);
  for(const k of Object.keys(calibrationByDomain))cals[k]=calibrationByDomain[k];
  const domainStats=[],allEdges=[],edges=[],map=new Map(),calibrationEvents=[];
  for(const [d,group] of domains){
    const key=keyFor(d),prior=own(cals,key)?cals[key]:null;
    const pair={};
    for(const l of LENSES){
      const cal=prior?.[l]??null;
      let w=compileWorld(group,{lens:l,calibration:cal,seed});
      if(cal?.referenceCount===1&&w.stats.comparableNodes>=2){
        w=compileWorld(group,{lens:l,seed});
        calibrationEvents.push({domain:d,lens:l,reason:'bootstrap-1-to-2',previousReferenceCount:1,referenceCount:w.calibration.referenceCount});
      }else if(cal===null&&w.calibration!==null){
        calibrationEvents.push({domain:d,lens:l,reason:'initial-reference',referenceCount:w.calibration.referenceCount});
      }
      pair[l]=w.calibration;
      if(l!==kind)continue;
      const v=sliceVisible(w,hidden);
      for(const n of v.nodes)map.set(n.id,n);
      edges.push(...v.edges);allEdges.push(...w.edges);
      domainStats.push({domain:d,calibration:w.calibration,all:w.stats,visible:v.stats,
        totalNodes:w.nodes.length,visibleNodes:v.nodes.length,hiddenNodes:w.nodes.length-v.nodes.length});
    }
    cals[key]=pair;
  }
  const nodes=fragments.map((f,i)=>map.get(f.id??f.fragmentId??('fragment-'+i))).filter(Boolean);
  const stats=aggregate(domainStats,kind,seed,'visible'),all=aggregate(domainStats,kind,seed,'all');
  const totalPairs=all.comparableNodes*(all.comparableNodes-1)/2;
  Object.assign(stats,{domains:domainStats,domainCount:domainStats.length,visibleDomainCount:domainStats.filter(d=>d.visibleNodes>0).length,
    hiddenNodes:fragments.length-nodes.length,totalNodes:fragments.length,all,
    crossDomainPairsExcluded:stats.comparableNodes*(stats.comparableNodes-1)/2-stats.comparablePairs,
    allCrossDomainPairsExcluded:totalPairs-all.comparablePairs,calibrationEvents,
    sameDisplayScale:false});
  return {world:{nodes,edges,allEdges,calibration:domainStats.length===1?domainStats[0].calibration:null,stats},calibrationByDomain:cals};
}
