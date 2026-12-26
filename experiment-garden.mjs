// Temporary exhibition only. Original coordinates, graph, calibration, source and score untouched.
export const EXPERIMENT_GARDEN_VERSION='soundrium.experiment-garden.v1';
const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const len=v=>Math.hypot(...v);
const key=(a,b)=>JSON.stringify(a<b?[a,b]:[b,a]);
export const MAX_NODES=360, MAX_VISIBLE_EDGES=2000;
const hash32=(s,seed)=>{let h=(2166136261^(seed>>>0))>>>0;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h;};
export const memoryAlpha=(age,H)=>finite(age)&&age>=0&&finite(H)&&H>0?2**(-age/H):null;
export const goalLength=d=>5+30*d;
export function gardenDomains(world){
 const domains=new Map();
 for(const n of world?.nodes??[]){
  if(n.numericOnly||n.notComparable||n.valid!==true||typeof n.id!=='string'||typeof n.comparisonDomain!=='string'||![n.x,n.y,n.z].every(finite))continue;
  if(!domains.has(n.comparisonDomain))domains.set(n.comparisonDomain,[]);
  domains.get(n.comparisonDomain).push(n);
 }
 return [...domains].map(([domain,nodes])=>({domain,count:nodes.length,lens:world?.stats?.lens??null}));
}
export function gardenSnapshot(world,domain,{anchorId=null}={}){
 const rows=(world?.nodes??[]).filter(n=>!n.numericOnly&&!n.notComparable&&n.valid===true&&typeof n.id==='string'&&n.comparisonDomain===domain&&typeof domain==='string'&&[n.x,n.y,n.z].every(finite));
 if(!rows.length||rows.length>MAX_NODES)throw Error('観測済みの同一比較領域（最大360点）だけを実験庭に表示できます。');
 const nodes=rows.map(n=>({id:n.id,domain,position:[n.x,n.y,n.z],zone:n.zone??'horizon',palette:finite(n.palette)?clamp(n.palette,0,1):null}));
 if(new Set(nodes.map(n=>n.id)).size!==nodes.length)throw Error('観測IDの重複');
 const ids=new Set(nodes.map(n=>n.id)),seen=new Map();
 for(const e of world.edges??[]){
  if(!ids.has(e.a)||!ids.has(e.b))continue;
  if(e.a===e.b||!finite(e.d)||e.d<0||e.d>1+1e-12)throw Error('辺の観測距離が不正です。');
  const k=key(e.a,e.b);if(seen.has(k)){if(seen.get(k).d!==e.d)throw Error('同一辺の距離矛盾');continue;}
  seen.set(k,{a:e.a,b:e.b,d:e.d});
 }
 const edges=[...seen.values()].sort((a,b)=>a.d-b.d||key(a.a,a.b).localeCompare(key(b.a,b.b)));
 const totalPairs=nodes.length*(nodes.length-1)/2;
 const record=world.stats?.domains?.find?.(x=>x.domain===domain);
 const baseThreshold=record?.calibration?.threshold??null;
 // Existing world compiler retained numeric d only for confirmed edges. Far values were discarded.
 // We trust exclusion at base threshold only when explicit exact coverage, same visible count,
 // and exact edge count all agree. This never extends coverage above base threshold.
 const coverage=finite(baseThreshold)&&baseThreshold>=0&&baseThreshold<=1&&record?.visible?.graphCompleteForComparablePairs===true
  &&record.visible.comparablePairs===totalPairs&&record.visible.thresholdEvaluatedPairs===totalPairs
  &&record.visible.nearPairs===edges.length&&edges.every(e=>e.d<=baseThreshold+1e-12);
 return {version:EXPERIMENT_GARDEN_VERSION,domain,lens:world.stats?.lens??null,nodes,edges,baseThreshold,coverage,totalPairs,
  anchorId:ids.has(anchorId)?anchorId:null,unknownAge:true};
}
export function sensitivity(s,tau){
 if(!finite(tau)||tau<0||tau>1)throw Error('候補閾値は0–1');
 const edges=s.edges.filter(e=>e.d<=tau);
 const explicitFar=s.edges.length-edges.length;
 const omitted=s.totalPairs-s.edges.length;
 const excludedByProof=s.coverage&&tau<=s.baseThreshold?omitted:0;
 return {tau,edges,knownNear:edges.length,knownFar:explicitFar+excludedByProof,unknown:omitted-excludedByProof,
  totalPairs:s.totalPairs,exactDistancesRetained:s.edges.length,notRetainedNumericDistances:omitted,
  notEvaluatedAtBase:s.coverage?0:null,
  interpretation:'omitted numerical pair distances stay unknown above original threshold; no new edge from projected positions'};
}
function boundedPosition(base,v,delta){
 const d=v.map((x,i)=>x-base[i]),n=len(d);return n>delta?base.map((x,i)=>x+d[i]*(delta/n)):v;
}
export function gardenExperiment(s,settings={}){
 const tau=settings.tau??s.baseThreshold??0,delta=clamp(settings.delta??5,0,12),gravity=clamp(settings.gravity??0,0,1);
 const elapsed=clamp(settings.elapsed??0,0,365),halfLife=clamp(settings.halfLife??30,1,365);
 const seed=(settings.seed??177)>>>0;
 const sens=sensitivity(s,tau);
 // Every redraw starts from canonical position copies; slider changes never accumulate drift.
 const base=new Map(s.nodes.map(n=>[n.id,n.position.slice()])),pos=new Map(s.nodes.map(n=>[n.id,n.position.slice()]));
 const degree=new Map(s.nodes.map(n=>[n.id,0]));sens.edges.forEach(e=>{degree.set(e.a,degree.get(e.a)+1);degree.set(e.b,degree.get(e.b)+1)});
 for(let iter=0;iter<8&&gravity>0&&delta>0;iter++){
  const acc=new Map(s.nodes.map(n=>[n.id,[0,0,0]]));
  for(const e of sens.edges){
   const a=pos.get(e.a),b=pos.get(e.b),v=b.map((x,i)=>x-a[i]),d=len(v),goal=goalLength(e.d);
   if(d<=goal||d===0)continue; // attraction only outside monotonic goal; no invented edge or repulsion
   const step=(d-goal)*gravity*.18;
   for(const [id,sign] of [[e.a,1],[e.b,-1]]){if(id===s.anchorId)continue;const p=acc.get(id);for(let i=0;i<3;i++)p[i]+=sign*v[i]/d*step/Math.max(1,degree.get(id));}
  }
  for(const n of s.nodes){if(n.id===s.anchorId)continue;const p=pos.get(n.id),a=acc.get(n.id);
   pos.set(n.id,boundedPosition(base.get(n.id),p.map((x,i)=>x+a[i]),delta));}
 }
 return {version:EXPERIMENT_GARDEN_VERSION,settings:{tau,delta,gravity,elapsed,halfLife,seed},sensitivity:sens,
  nodes:s.nodes.map(n=>({...n,position:n.position.slice(),displayPosition:pos.get(n.id).slice(),displacement:len(pos.get(n.id).map((x,i)=>x-n.position[i])),
   alpha:memoryAlpha(elapsed,halfLife),ageSource:'explicit shared virtual elapsed, no capture age inferred',
   mutation:{petals:4+hash32(n.id,seed)%5,rotation:hash32(n.id,seed^0x81)/2**32*2*Math.PI,hueShift:(hash32(n.id,seed^0x55)%29)-14}})),
  drawnEdges:sens.edges.slice(0,MAX_VISIBLE_EDGES),drawingLimit:MAX_VISIBLE_EDGES,
  origin:'same original visible domain; positions are presentation only'};
}
