// M8 G1–G4: exact finite observed comparison metric only, no PCM, audio,
// layout or display mutation. Minimax bridge is a relation on observations,
// not a causal claim, geographic route or perceptual distance.
import {validateSupportedSecond} from './m7-motion-covariance.mjs';
import {hellinger} from './audio-analysis.mjs';
export const M8_BRIDGE_VERSION='soundrium.m8-bridge-bottleneck.v1';
export const M8_BRIDGE_RULES=Object.freeze({maxVertices:360,maxWitnesses:32,maxUnits:16,maxDeclaredSubsets:24,maxCounterfactualSets:64,improvementEpsilon:1e-10});
const R=M8_BRIDGE_RULES,cmp=(a,b)=>a<b?-1:a>b?1:0,F=Number.isFinite;
const bad=(reason,detail=null)=>({version:M8_BRIDGE_VERSION,valid:false,reason,detail});
const sorted=a=>a.slice().sort(cmp),same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const validIds=a=>Array.isArray(a)&&a.every(x=>typeof x==='string'&&x)&&new Set(a).size===a.length;
function distanceMatrix(ids,distance){
 const n=ids.length,m=Array.from({length:n},()=>new Float64Array(n));
 for(let i=0;i<n;i++){
  let z;try{z=distance(ids[i],ids[i]);}catch{return {reason:'distance-unavailable',pair:[ids[i],ids[i]]};}
  if(z!==0)return {reason:'distance-unavailable-or-invalid-diagonal',pair:[ids[i],ids[i]]};
  for(let j=i+1;j<n;j++){
   let a,b;try{a=distance(ids[i],ids[j]);b=distance(ids[j],ids[i]);}catch{return {reason:'distance-unavailable',pair:[ids[i],ids[j]]};}
   if(!F(a)||!F(b)||a<0||b<0)return {reason:'distance-unavailable',pair:[ids[i],ids[j]]};
   if(a!==b)return {reason:'asymmetric-distance',pair:[ids[i],ids[j]]};
   m[i][j]=m[j][i]=a;
  }
 }
 return {m};
}
// Prim on a complete finite graph. Equal edge weights use fixed lexical
// vertices. Any MST yields exact minimax for EVERY pair, not just tree edges.
function tree(matrix,active){
 const n=matrix.length,inside=new Uint8Array(n),nearest=new Float64Array(n),pred=new Int32Array(n),adj=Array.from({length:n},()=>[]);
 nearest.fill(Number.MAX_VALUE);pred.fill(-1);nearest[active[0]]=0;
 for(let step=0;step<active.length;step++){
  let k=-1;for(const i of active)if(!inside[i]&&(k<0||nearest[i]<nearest[k]||nearest[i]===nearest[k]&&i<k))k=i;
  if(k<0)throw Error('complete metric invariant');
  inside[k]=1;if(pred[k]>=0){adj[k].push([pred[k],nearest[k]]);adj[pred[k]].push([k,nearest[k]]);}
  for(const i of active)if(!inside[i]&&(matrix[k][i]<nearest[i]||matrix[k][i]===nearest[i]&&(pred[i]<0||k<pred[i]))){nearest[i]=matrix[k][i];pred[i]=k;}
 }
 for(const row of adj)row.sort((a,b)=>a[0]-b[0]);
 return adj;
}
function bottlenecks(adj,origins){
 const n=adj.length,rows=new Map();
 for(const a of origins){
  const values=new Float64Array(n);values.fill(NaN);values[a]=0;
  const stack=[[a,-1]];while(stack.length){const [i,parent]=stack.pop();for(const [j,d] of adj[i])if(j!==parent){values[j]=Math.max(values[i],d);stack.push([j,i]);}}
  rows.set(a,values);
 }
 return rows;
}
function pathWitness(adj,a,b,ids,matrix){
 const pred=new Int32Array(ids.length);pred.fill(-1);pred[a]=a;const todo=[a];
 while(todo.length&&pred[b]<0){const i=todo.pop();for(const [j] of adj[i])if(pred[j]<0){pred[j]=i;todo.push(j);}}
 if(pred[b]<0)throw Error('complete metric path invariant');
 const route=[b];while(route.at(-1)!==a)route.push(pred[route.at(-1)]);route.reverse();
 const edges=route.slice(1).map((v,i)=>({a:ids[route[i]],b:ids[v],distance:matrix[route[i]][v]}));
 return {ids:route.map(i=>ids[i]),edges,bottleneck:Math.max(0,...edges.map(e=>e.distance))};
}
function partition(adj,active,threshold){
 const groups=new Map(),visited=new Set();
 for(const a of active){if(visited.has(a))continue;const queue=[a];visited.add(a);const group=[];
  while(queue.length){const i=queue.pop();group.push(i);for(const [j,d] of adj[i])if(d<=threshold&&!visited.has(j)){visited.add(j);queue.push(j);}}
  group.sort((a,b)=>a-b);for(const i of group)groups.set(i,group);
 }return groups;
}
const atMost=(a,b)=>a<=b+R.improvementEpsilon;
function attribution(witnesses,oldIndices,active,newIndices,ids,matrix,unitByIndex,declared){
 const units=sorted([...new Set(newIndices.map(i=>unitByIndex.get(i)))]);
 if(!Array.isArray(declared)||declared.length>R.maxDeclaredSubsets||declared.some(s=>!validIds(s)||s.length===0||s.some(u=>!units.includes(u))))return {valid:false,reason:'invalid-declared-subsets',units};
 if(units.length>R.maxUnits)return {valid:false,reason:'recording-unit-budget-exceeded',units};
 const key=s=>JSON.stringify(sorted(s)),setMap=new Map(),track=s=>{const a=sorted(s);setMap.set(key(a),a);};
 track([]);track(units);
 for(const u of units){track([u]);track(units.filter(x=>x!==u));}
 const explicit=[...new Map(declared.map(s=>[key(s),sorted(s)])).values()].sort((a,b)=>cmp(key(a),key(b)));
 for(const s of explicit){track(s);for(const u of s)track(s.filter(x=>x!==u));}
 if(setMap.size>R.maxCounterfactualSets)return {valid:false,reason:'counterfactual-set-budget-exceeded',units};
 const results=new Map(),origin=[...new Set(witnesses.map(w=>w._a))];
 for(const [k,s] of setMap){const keep=new Set(s),group=active.filter(i=>!unitByIndex.has(i)||keep.has(unitByIndex.get(i))),rows=bottlenecks(tree(matrix,group),origin);results.set(k,rows);}
 const rows=witnesses.map(w=>{
  const evalSet=s=>results.get(key(s)).get(w._a)[w._b],target=w.after,old=w.before;
  const perUnit=units.map(u=>{const alone=evalSet([u]),without=evalSet(units.filter(x=>x!==u));return {unit:u,alone,without,aloneSufficient:atMost(alone,target),aloneImproves:alone<old-R.improvementEpsilon,necessaryForFinalBottleneck:!atMost(without,target),necessaryForAnyImprovement:without>=old-R.improvementEpsilon};});
  const perSubset=explicit.map(s=>{const value=evalSet(s),removals=s.map(u=>({unit:u,bottleneck:evalSet(s.filter(x=>x!==u))}));
   const minimalAtTarget=s.length>1&&atMost(value,target)&&removals.every(r=>!atMost(r.bottleneck,target));
   return {units:s,bottleneck:value,attainsFinal:atMost(value,target),improves:value<old-R.improvementEpsilon,removals,minimalAtTarget};
  });
  const sufficient=perUnit.filter(x=>x.aloneSufficient).map(x=>x.unit);
  return {a:w.a,b:w.b,target,perUnit,sufficientSingletons:sufficient,alternativeSingletons:sufficient.length>1?sufficient:[],necessaryUnits:perUnit.filter(x=>x.necessaryForFinalBottleneck).map(x=>x.unit),declaredSubsets:perSubset};
 });
 return {valid:true,reason:null,units,evaluatedSets:[...setMap.values()].sort((a,b)=>cmp(key(a),key(b))),scope:'only declared subsets, full set, singletons and their single-unit removals; no exhaustive combination claim',rows};
}
/** Pure complete finite symmetric metric adapter. Distance callbacks must
 * express the same metric on the old and new supports. Unknown -> fail closed. */
export function auditMinimaxMetric({oldIds,newIds,oldDistance,newDistance,unitOfNew,declaredSubsets=[],witnessLimit=R.maxWitnesses}={}){
 if(!validIds(oldIds)||!validIds(newIds)||oldIds.length<2||newIds.length>R.maxVertices||!Number.isSafeInteger(witnessLimit)||witnessLimit<0||witnessLimit>R.maxWitnesses||typeof oldDistance!=='function'||typeof newDistance!=='function'||typeof unitOfNew!=='function')return bad('invalid-or-over-budget-input');
 const ids=sorted(newIds),old=sorted(oldIds),index=new Map(ids.map((x,i)=>[x,i])),oldSet=new Set(old);
 if(old.some(x=>!index.has(x)))return bad('old-set-not-subset');
 const o=distanceMatrix(old,oldDistance),n=distanceMatrix(ids,newDistance);if(!o.m)return bad(o.reason,o.pair);if(!n.m)return bad(n.reason,n.pair);
 const m=n.m,oi=old.map(x=>index.get(x)),active=ids.map((_,i)=>i),ni=active.filter(i=>!oldSet.has(ids[i]));
 for(let i=0;i<old.length;i++)for(let j=i+1;j<old.length;j++)if(o.m[i][j]!==m[oi[i]][oi[j]])return bad('old-distance-changed',[old[i],old[j]]);
 const unitByIndex=new Map();for(const i of ni){let u;try{u=unitOfNew(ids[i]);}catch{return bad('recording-unit-unavailable',ids[i]);}if(typeof u!=='string'||!u)return bad('recording-unit-unavailable',ids[i]);unitByIndex.set(i,u);}
 const oldTree=tree(m,oi),newTree=tree(m,active),before=bottlenecks(oldTree,oi),after=bottlenecks(newTree,oi);
 const pairs=[],improvements=[];let maxReduction=0;
 for(let i=0;i<oi.length;i++)for(let j=i+1;j<oi.length;j++){
  const a=oi[i],b=oi[j],v=before.get(a)[b],w=after.get(a)[b],d=v-w;
  if(!F(v)||!F(w)||d< -R.improvementEpsilon)return bad('minimax-invariant-failed',[ids[a],ids[b]]);
  const improved=d>R.improvementEpsilon,row={a:ids[a],b:ids[b],before:v,after:w,reduction:d,improved};pairs.push(row);
  maxReduction=Math.max(maxReduction,d);if(improved)improvements.push({...row,_a:a,_b:b});
 }
 let nearestOldMax=0,exactDuplicateCount=0;
 for(const i of ni){const nearest=Math.min(...oi.map(j=>m[i][j]));nearestOldMax=Math.max(nearestOldMax,nearest);if(nearest===0)exactDuplicateCount++;}
 // For a true metric replacing each new vertex by a nearest old vertex can
 // add ≤2ε to each edge, hence improvement ≤2ε. A test of the declared metric
 // contract, not evidence of cross-domain or missing distances.
 if(maxReduction>2*nearestOldMax+R.improvementEpsilon)return bad('nearest-old-bound-violated');
 const byStage=new Map();
 for(const x of improvements){const a=byStage.get(x.after)??[];a.push(x);byStage.set(x.after,a);}
 const stages=[];
 for(const [level,rows] of [...byStage].sort((a,b)=>a[0]-b[0])){
  const oldGroup=partition(oldTree,oi,level),newGroup=partition(newTree,active,level),components=new Map();
  for(const row of rows){const group=newGroup.get(row._a);if(group!==newGroup.get(row._b))return bad('merge-witness-invariant');
   const k=group[0],g=components.get(k)??{group,rows:[],oldGroups:new Map()};g.rows.push(row);for(const i of [row._a,row._b]){const p=oldGroup.get(i);g.oldGroups.set(p[0],p);}components.set(k,g);
  }
  for(const g of components.values()){
   stages.push({level,oldGroups:[...g.oldGroups.values()].map(a=>a.map(i=>ids[i])),newComponent:g.group.map(i=>ids[i]),improvedPairCount:g.rows.length,endpointPair:[g.rows[0].a,g.rows[0].b]});
  }
 }
 const rank=(a,b)=>b.reduction-a.reduction||cmp(a.a,b.a)||cmp(a.b,b.b),stagePairs=new Set(stages.map(s=>JSON.stringify(s.endpointPair))),pairKey=r=>JSON.stringify([r.a,r.b]);
 const ranked=improvements.slice().sort(rank),chosen=[...ranked.filter(r=>stagePairs.has(pairKey(r))),...ranked.filter(r=>!stagePairs.has(pairKey(r)))].slice(0,witnessLimit);
 const shown=new Set(chosen.map(pairKey));for(const stage of stages)stage.pathWitnessStatus=shown.has(JSON.stringify(stage.endpointPair))?'verified':'omitted-by-display-budget';
 // Detailed display cap is explicit. All old-pair reductions and stage
 // members remain exact even when not all paths/counterfactuals are emitted.
 const witnesses=chosen.map(({_a,_b,...r})=>({...r,oldPath:pathWitness(oldTree,_a,_b,ids,m),newPath:pathWitness(newTree,_a,_b,ids,m),stageRepresentative:stagePairs.has(JSON.stringify([r.a,r.b]))}));
 // Recalculate the chosen actual edges independently through the supplied
 // metric callback. A mutable callback is a failed proof, not a bridge.
 const verifyFresh=(path,distance,value)=>{try{return path.bottleneck===value&&path.edges.every(e=>distance(e.a,e.b)===e.distance&&distance(e.b,e.a)===e.distance);}catch{return false;}};
 if(witnesses.some(w=>!verifyFresh(w.oldPath,oldDistance,w.before)||!verifyFresh(w.newPath,newDistance,w.after)))return bad('fresh-path-distance-proof-failed');
 const counterfactuals=attribution(chosen,oi,active,ni,ids,m,unitByIndex,declaredSubsets);
 return {version:M8_BRIDGE_VERSION,valid:true,reason:null,rules:R,oldIds:old,newIds:ids,addedIds:ni.map(i=>ids[i]),pairs,improvedCount:improvements.length,maxReduction,nearestOldMax,exactDuplicateCount,duplicateBound:2*nearestOldMax,stages,witnesses,witnessOmitted:improvements.length-witnesses.length,counterfactuals};
}
/** Detail32 only, one complete second, identical source-rate domain and
 * numeric/recorded class. A changed observation/ruler or missing old support
 * is not an event. Core operates on complete append snapshots, not views. */
export function auditM8Bridges(oldRows,newRows,{oldDefinition,newDefinition,declaredSubsets=[],witnessLimit=R.maxWitnesses}={}){
 if(typeof oldDefinition!=='string'||!oldDefinition||oldDefinition!==newDefinition)return bad('comparison-definition-changed-or-missing');
 if(!Array.isArray(oldRows)||!Array.isArray(newRows)||newRows.length>R.maxVertices)return bad('invalid-or-over-budget-input');
 const make=rows=>{const map=new Map(),spans=new Set();let domain=null,kind=null,grid=null;for(const f of rows){
  const c=validateSupportedSecond(f);if(c.reason)return {reason:c.reason,id:f?.id??null};const s=c.support,key=JSON.stringify([s.sourceHash,s.startFrame,s.endFrame]);
  if(map.has(f.id)||spans.has(key))return {reason:'duplicate-observation-id-or-span',id:f.id};
  const g=JSON.stringify([s.sourceRate,s.windowFrames,s.hopFrames,s.expectedFrames,s.scaleSeconds]);
  if(domain!==null&&(domain!==s.comparisonDomain||kind!==s.numericOnly||grid!==g))return {reason:'mixed-comparison-domain-or-class',id:f.id};
  domain=s.comparisonDomain;kind=s.numericOnly;grid=g;spans.add(key);map.set(f.id,{support:s,detail:f.detail.slice()});
 }return {map,domain,kind,grid};};
 const o=make(oldRows),n=make(newRows);if(!o.map)return bad(o.reason,o.id);if(!n.map)return bad(n.reason,n.id);
 if(o.domain!==n.domain||o.kind!==n.kind||o.grid!==n.grid)return bad('comparison-domain-or-class-changed');
 for(const [id,a] of o.map){const b=n.map.get(id);if(!b)return bad('old-set-not-subset',id);if(JSON.stringify(a.support)!==JSON.stringify(b.support)||!same(a.detail,b.detail))return bad('old-observation-changed',id);}
 const result=auditMinimaxMetric({oldIds:[...o.map.keys()],newIds:[...n.map.keys()],oldDistance:(a,b)=>hellinger(o.map.get(a).detail,o.map.get(b).detail),newDistance:(a,b)=>hellinger(n.map.get(a).detail,n.map.get(b).detail),unitOfNew:id=>n.map.get(id).support.sourceHash,declaredSubsets,witnessLimit});
 return {...result,comparisonDefinition:oldDefinition,comparisonDomain:o.domain,metric:'detail32 Hellinger',numericOnly:o.kind};
}
