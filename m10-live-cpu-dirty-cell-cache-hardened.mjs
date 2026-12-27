// G3b-B1 hardened scheduler entry; preserves v1 stage/witness wire contract.
// Native-tested original module remains unchanged. Terrain is still
// built by the FULL original buildTerrain, with all global guard/cut behavior.
// No official renderer/terrain/measurement mutation; source witness is caller
// supplied from its verified native scene, not independently proven here.
import * as THREE from './vendor/three.module.min.js';
import {MOSAIC_TERRAIN_VERSION} from './terrain-mosaic.mjs';
import {checkAbort} from './long-source-io.mjs';
import {liveSourceKey} from './m10-live-observation-plan.mjs';
import {canonicalObservationData} from './m10-live-observation-store.mjs';
export const LIVE_CPU_DIRTY_CELL_CACHE_VERSION='soundrium.live-cpu-dirty-cell-cache.v1';
const assert=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,int=Number.isSafeInteger;
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),V=(x,y,z)=>new THREE.Vector3(x,y,z),map=(x,z,h)=>V(x,h,z);
const defaultYield=()=>new Promise(r=>setTimeout(r,0));
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),same=(a,b)=>canonicalObservationData(a)===canonicalObservationData(b);
const freezeTree=x=>{if(x!==null&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freezeTree(v);Object.freeze(x);}return x;};
const immutableCopy=x=>freezeTree(structuredClone(x));
function lerp(a,b,t){return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,h:a.h+(b.h-a.h)*t,support:a.support+(b.support-a.support)*t,c:a.c.clone().lerp(b.c,t),v:a.v+(b.v-a.v)*t};}
function cut(a,b,val,key='v'){const va=a[key],vb=b[key];if((va>=val)===(vb>=val))return null;return lerp(a,b,C((val-va)/(vb-va)));}
// Operation order exactly mirrors original paperTerrainCells and the existing
// chunk painter. A null slot is significant; never compress index membership
// before deciding which original triangles changed.
function cellFor(raw,water){
 if(raw.some(a=>!finite(a.v)))return null;const polygon=[],shore=[];
 for(let i=0;i<3;i++){const a=raw[i],b=raw[(i+1)%3];if(a.v>=0)polygon.push(a);const q=cut(a,b,0);if(q){shore.push(q);polygon.push(q);}}
 if(polygon.length<3)return null;
 const q=polygon.map(a=>map(a.x,a.z,a.h)),mid=q.reduce((a,b)=>a.add(b),V(0,0,0)).multiplyScalar(1/q.length),c=polygon.reduce((a,b)=>a.add(b.c),new THREE.Color(0,0,0)).multiplyScalar(1/q.length);
 const n=q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(),sun=.83+.22*Math.abs(n.dot(V(-.4,.84,.3).normalize()));c.multiplyScalar(sun);
 const low=polygon.reduce((a,b)=>a.h<b.h?a:b),high=polygon.reduce((a,b)=>a.h>b.h?a:b),lines=[],step=.64;
 for(let l=Math.ceil((low.h-water-.1)/step);l<=(high.h-water-.1)/step&&lines.length<3;l++){if(l<1)continue;const h=water+.1+l*step,seg=[];for(let k=0;k<polygon.length;k++){const v=cut(polygon[k],polygon[(k+1)%polygon.length],h,'h');if(v)seg.push(map(v.x,v.z,v.h));}if(seg.length===2)lines.push(seg);}
 return freezeTree({p:q,mid,c,low:map(low.x,low.z,low.h),high:map(high.x,high.z,high.h),lowColor:low.c.clone().multiplyScalar(sun*.94),highColor:high.c.clone().multiplyScalar(sun*1.02),shore:shore.length===2?shore.map(s=>map(s.x,s.z,s.h)):null,lines});
}
function scheduler({signal,guard=()=>{},yieldFrame=defaultYield,clock=()=>performance.now(),onChunk=()=>{},scanItems=1024,workItems=128,budgetMs=6}={}){
 assert(int(scanItems)&&scanItems>=1&&scanItems<=4096&&int(workItems)&&workItems>=1&&workItems<=512&&finite(budgetMs)&&budgetMs>0&&budgetMs<=16&&[guard,yieldFrame,clock,onChunk].every(x=>typeof x==='function'),'Invalid dirty-cell scheduler');
 const metrics=[];
 function check(){checkAbort(signal);guard();checkAbort(signal);}
 async function boundary(){check();await yieldFrame();check();}
 async function run(phase,count,work,limit=scanItems){
  assert(int(count)&&count>=0,'Invalid dirty-cell work count');let i=0;check();
  while(i<count){const start=i,t=clock();do{work(i++);}while(i<count&&i-start<limit&&clock()-t<budgetMs);
   const r=Object.freeze({phase,offset:start,items:i-start,total:count,ms:clock()-t});metrics.push(r);onChunk(r);check();if(i<count)await boundary();
  }
  if(count)await boundary();
 }
 return {run,check,metrics,workItems};
}
function geometryOf(terrain){
 assert(terrain?.userData?.mosaicVersion===MOSAIC_TERRAIN_VERSION,'Expected actual full mosaic terrain');
 const td=terrain.userData,g=td.supportedGroundMesh?.geometry,p=g?.attributes?.position,col=g?.attributes?.color,idx=g?.index?.array,water=td.waterLevel??-.08;
 assert(p&&col&&idx&&typeof td.supportAt==='function'&&int(p.count)&&p.count>0&&p.count<=10201&&col.count===p.count&&p.itemSize>=3&&col.itemSize>=3&&idx.length<=60000&&idx.length%3===0&&finite(water),'Unsupported actual terrain grid');
 return {td,p,col,idx,water};
}
function sameVertex(old,x,z,h,support,r,g,b){return !!old&&Object.is(old.x,x)&&Object.is(old.z,z)&&Object.is(old.h,h)&&Object.is(old.support,support)&&Object.is(old.c.r,r)&&Object.is(old.c.g,g)&&Object.is(old.c.b,b);}
async function derive(terrain,previous,s){
 const {td,p,col,idx,water}=geometryOf(terrain),count=p.count,triCount=idx.length/3;
 const full=!previous||previous.vertices.length!==count||previous.slots.length!==triCount;
 const old=full?null:previous,waterChanged=!!old&&!Object.is(old.water,water);
 const vertices=new Array(count),changed=new Uint8Array(count);
 let changedVertices=0,reusedVertices=0,indexChangedTriangles=0;
 await s.run('vertex-compare',count,i=>{
  // Exactly same actual Float32 position and supportAt call as original,
  // including values between ideal grid points after Float32 rounding.
  const x=p.getX(i),z=p.getZ(i),h=p.getY(i),support=td.supportAt(x,z),r=col.getX(i),g=col.getY(i),b=col.getZ(i),prior=old?.vertices[i];
  assert([x,z,h,r,g,b].every(finite),'Nonfinite actual terrain geometry/color');
  // Existing clipping tests Number.isFinite(v), so nonfinite support retains
  // original held/null behavior rather than inventing support.
  if(!waterChanged&&sameVertex(prior,x,z,h,support,r,g,b)){vertices[i]=prior;reusedVertices++;return;}
  changed[i]=1;changedVertices++;
  vertices[i]=freezeTree({x,z,h,support,c:new THREE.Color().fromBufferAttribute(col,i),v:Math.min(support-.008,(h-water-.022)*.35)});
 });
 const slots=new Array(triCount),indexCopy=new Int32Array(idx.length),dirty=[];
 let reusedCells=0,reusedNullSlots=0,recomputedCells=0,recomputedNullSlots=0,droppedCells=0;
 await s.run('triangle-compare',triCount,i=>{
  const t=i*3,a=idx[t],b=idx[t+1],c=idx[t+2];assert([a,b,c].every(v=>int(v)&&v>=0&&v<count),'Invalid actual triangle index');
  indexCopy[t]=a;indexCopy[t+1]=b;indexCopy[t+2]=c;
  const indexChanged=!!old&&(old.index[t]!==a||old.index[t+1]!==b||old.index[t+2]!==c);if(indexChanged)indexChangedTriangles++;
  if(full||waterChanged||indexChanged||changed[a]||changed[b]||changed[c]){dirty.push(i);return;}
  const prior=old.slots[i];slots[i]=prior;if(prior===null)reusedNullSlots++;else reusedCells++;
 });
 await s.run('dirty-cell-regenerate',dirty.length,k=>{
  const i=dirty[k],t=i*3,next=cellFor([vertices[indexCopy[t]],vertices[indexCopy[t+1]],vertices[indexCopy[t+2]]],water);
  slots[i]=next;if(next===null){recomputedNullSlots++;if(old?.slots[i])droppedCells++;}else recomputedCells++;
 },s.workItems);
 // Rebuild display list by original triangle-index order. No local sort/paint,
 // no change to global depth sort/ties, no hidden reset of painter caps.
 let cells;
 if(old&&dirty.length===0)cells=old.cells;
 else {cells=[];await s.run('ordered-cell-list',triCount,i=>{const c=slots[i];assert(c===null||c&&Array.isArray(c.p),'Uninitialized triangle slot');if(c!==null)cells.push(c);});Object.freeze(cells);}
 s.check();
 return {vertices:changedVertices===0&&old?old.vertices:Object.freeze(vertices),index:indexChangedTriangles===0&&old?old.index:indexCopy,slots:dirty.length===0&&old?old.slots:Object.freeze(slots),cells,water,metrics:{fullRebuild:full,waterChanged,vertexCount:count,changedVertices,reusedVertices,triangleCount:triCount,indexChangedTriangles,dirtyTriangles:dirty.length,reusedTriangles:triCount-dirty.length,reusedCells,reusedNullSlots,recomputedCells,recomputedNullSlots,droppedCells,cellCount:cells.length}};
}
function checkWitness(w,sourceKey,lens,style,maxObservations){
 const h=w?.head;
 assert(w&&w.sourceKey===sourceKey&&w.lens===lens&&w.style===style&&h&&liveSourceKey(h)===sourceKey&&int(h.observationCount)&&h.observationCount>=0&&h.observationCount<=maxObservations&&int(h.revision)&&h.revision>=h.observationCount&&int(h.analyzedThroughFrame)&&h.analyzedThroughFrame>=0&&hash(h.root)&&hash(h.metadataDigest)&&hash(w.nativeJournalRoot)&&hash(w.rulerDigest),'Foreign or malformed verified scene witness');
}
function advanceWitness(old,next){
 if(!old)return;
 assert(next.rulerDigest===old.rulerDigest&&next.head.revision>=old.head.revision&&next.head.observationCount>=old.head.observationCount&&next.head.analyzedThroughFrame>=old.head.analyzedThroughFrame,'Regressed source or changed frozen ruler');
 if(next.head.revision===old.head.revision)assert(same(next.head,old.head)&&next.nativeJournalRoot===old.nativeJournalRoot,'Conflicting same-revision source');
 if(next.head.observationCount===old.head.observationCount)assert(next.head.root===old.head.root&&next.head.analyzedThroughFrame===old.head.analyzedThroughFrame,'Changed prior observation root');
 else assert(next.head.root!==old.head.root&&next.head.revision>old.head.revision,'New scene without new verified observation head');
}
/** Actual detached terrain must not be mutated while prepare runs. The cache
 * assumes caller owns this source and the verified scene witness; it does not
 * hash or infer acoustic observations from mesh cells. A completed stage is
 * immutable candidate data until caller actually swaps a painted frame and
 * calls commit. Only commit changes retained base. New camera paint can reuse
 * stage.cells but must use the existing full-frame painter.
 */
export function createLiveCpuDirtyCellCache({epochToken,sourceKey,lens='detail',style='garden',maxObservations=360}={}){
 assert(typeof epochToken==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(epochToken)&&typeof sourceKey==='string'&&sourceKey.length>0&&['coarse','detail'].includes(lens)&&['garden','abstract'].includes(style)&&int(maxObservations)&&maxObservations>0&&maxObservations<=360,'Invalid dirty-cell cache scope');
 let highest=-1,committed=null,staged=null,busy=false;
 function state(){return {version:LIVE_CPU_DIRTY_CELL_CACHE_VERSION,epochToken,sourceKey,lens,style,highest,busy,committedSequence:committed?.public.sequence??null,stagedSequence:staged?.public.sequence??null,committedWitness:committed?.public.witness?structuredClone(committed.public.witness):null,committedCells:committed?.data.cells.length??0};}
 async function prepare({terrain,witness,sequence,baseSequence=null}={},options={}){
  assert(!busy&&!staged&&int(sequence)&&sequence>=0&&sequence>highest&&baseSequence===(committed?.public.sequence??null),'Stale/foreign or busy dirty-cell stage');
  checkWitness(witness,sourceKey,lens,style,maxObservations);const bound=immutableCopy(witness);advanceWitness(committed?.public.witness,bound);
  // Validate construction BEFORE consuming sequence or latching busy. A
  // malformed caller option must not strand the cache or require restart.
  assert(options&&typeof options==='object'&&!Array.isArray(options)&&(options.guard===undefined||typeof options.guard==='function'),'Invalid dirty-cell prepare options');
  const suppliedGuard=options.guard??(()=>{});
  const s=scheduler({...options,guard:()=>{suppliedGuard();assert(busy&&highest===sequence,'Stale dirty-cell stage');}});
  const started=performance.now();highest=sequence;busy=true;
  try{
   const data=await derive(terrain,committed?.data??null,s);s.check();
   if(committed&&bound.head.observationCount===committed.public.witness.head.observationCount)assert(data.metrics.dirtyTriangles===0&&data.metrics.changedVertices===0,'Same observation head changed full terrain');
   const phases=Object.create(null);for(const c of s.metrics){const v=phases[c.phase]??={items:0,chunks:0,workMs:0,maxChunkMs:0};v.items+=c.items;v.chunks++;v.workMs+=c.ms;v.maxChunkMs=Math.max(v.maxChunkMs,c.ms);}
   const publicStage=freezeTree({version:LIVE_CPU_DIRTY_CELL_CACHE_VERSION,epochToken,sequence,baseSequence,witness:bound,cells:data.cells,metrics:{...data.metrics,wallMs:performance.now()-started,phases}});
   staged={public:publicStage,data};return publicStage;
  }finally{busy=false;}
 }
 function commit(stage){assert(!busy&&stage===staged?.public&&stage.baseSequence===(committed?.public.sequence??null),'Foreign dirty-cell visual stage');committed=staged;staged=null;return {status:'committed',sequence:stage.sequence};}
 function discard(stage){assert(!busy&&stage===staged?.public,'Foreign dirty-cell visual stage');staged=null;return {status:'discarded',sequence:stage.sequence};}
 return Object.freeze({prepare,commit,discard,state});
}
