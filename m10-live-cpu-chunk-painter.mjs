// G3b.2 research-only detached Canvas2D painter. Never alters the frozen
// cpu-landscape-paper/mosaic functions, geometry, app, or existing preview.
// Exact port of paperTerrainCells/drawPaperTerrain and G3b flat CPU painter;
// all coordinates, stable depth ordering and frame-global caps are retained.
// No partial terrain appears on the visible canvas. Browser timing is still
// an empirical gate (budget cannot preempt an individual Canvas operation).
import * as THREE from './vendor/three.module.min.js';
import {MOSAIC_TERRAIN_VERSION} from './terrain-mosaic.mjs';
import {drawPaperSky} from './cpu-landscape-paper.mjs';
import {planMosaicObject,mosaicAnchorPose} from './objects-mosaic.mjs';
import {drawMosaicPlant,drawMosaicSky} from './mosaic-objects-cpu.mjs';
import {stateAt} from './scene-recipe-mosaic.mjs';
import {m6SkyState} from './m6-sky-objects.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_CPU_CHUNK_PAINTER_VERSION='soundrium.live-cpu-chunk-painter.v1';
const assert=(x,msg)=>{if(!x)throw Error(msg)},finite=Number.isFinite,int=Number.isSafeInteger;
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const V=(x,y,z)=>new THREE.Vector3(x,y,z),css=c=>'#'+c.getHexString();
const defaultYield=()=>new Promise(r=>setTimeout(r,0));
const cloneCamera=cam=>{assert(cam?.isCamera&&cam.isOrthographicCamera,'Research painter requires the existing flat orthographic camera');return cam.clone();};
const abortError=()=>Object.assign(Error('CPU描画を中断しました。'),{name:'AbortError'});
const line=(ctx,a,b,color,width)=>{ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
const path=(ctx,pts)=>{ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.closePath();};
function lerp(a,b,t){return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,h:a.h+(b.h-a.h)*t,support:a.support+(b.support-a.support)*t,c:a.c.clone().lerp(b.c,t),v:a.v+(b.v-a.v)*t};}
function cut(a,b,val,key='v'){const va=a[key],vb=b[key];if((va>=val)===(vb>=val))return null;return lerp(a,b,C((val-va)/(vb-va)));}
const mixColor=(a,b,t)=>a.clone().lerp(b,t);
// Cooperative hard item limits + soft time limit. A single item/Canvas call
// can exceed budget; timings expose that, never advertise a guaranteed bound.
// Each phase boundary yields too, so short adjacent phases cannot accumulate
// into a single long task. Sort gets its own bounded item ceiling.
function scheduler({signal,guard=()=>{},yieldFrame=defaultYield,clock=()=>performance.now(),onChunk=()=>{},chunkItems=128,sortItems=2048,budgetMs=6}={}){
 assert(int(chunkItems)&&chunkItems>=1&&chunkItems<=512&&int(sortItems)&&sortItems>=1&&sortItems<=4096&&finite(budgetMs)&&budgetMs>0&&budgetMs<=16&&[guard,yieldFrame,clock,onChunk].every(x=>typeof x==='function'),'Invalid CPU chunk scheduler');
 const metrics=[];
 function check(){checkAbort(signal);guard();checkAbort(signal);}
 async function boundary(){check();await yieldFrame();check();}
 async function run(phase,count,work,limit=chunkItems){
  assert(int(count)&&count>=0&&int(limit)&&limit>=1,'Invalid work count');
  let i=0;check();
  while(i<count){const start=i,t=clock();do{work(i++);}while(i<count&&i-start<limit&&clock()-t<budgetMs);
   const r=Object.freeze({phase,offset:start,items:i-start,total:count,ms:clock()-t});metrics.push(r);onChunk(r);check();
   if(i<count)await boundary();
  }
  // Last chunk and next phase are separate tasks (except final commit fence).
  if(count)await boundary();
 }
 return {run,boundary,check,metrics,sortItems};
}
// Exact stable order equivalent to ECMAScript stable Array.sort. Merge pass
// is independently chunked; ties always take left/original source order.
async function stableSort(values,compare,s,phase){
 let src=values.slice(),dst=new Array(src.length);const n=src.length;
 for(let width=1;width<n;width*=2){
  let left=0,mid=Math.min(width,n),right=Math.min(width*2,n),a=left,b=mid;
  await s.run(phase,n,k=>{
   if(k===right){left=right;mid=Math.min(left+width,n);right=Math.min(left+2*width,n);a=left;b=mid;}
   if(a<mid&&(b>=right||!(compare(src[a],src[b])>0)))dst[k]=src[a++];else dst[k]=src[b++];
  },s.sortItems);
  [src,dst]=[dst,src];
 }
 return src;
}
// Exact original grid/shore/color geometry, split across actual vertices and
// original triangle order. No invented cell, simplification or LOD.
async function buildCells(terrain,map,s){
 if(terrain?.userData?.mosaicVersion!==MOSAIC_TERRAIN_VERSION)return [];
 const td=terrain.userData,geo=td?.supportedGroundMesh?.geometry,p=geo?.attributes?.position,col=geo?.attributes?.color,idx=geo?.index?.array;
 if(!p||!col||!idx||!td.supportAt)return [];
 assert(p.count<=10201&&idx.length<=60000&&idx.length%3===0,'Research raster budget exceeded');
 const water=td.waterLevel??-.08,pts=[],out=[];
 await s.run('mesh-vertices',p.count,i=>{const x=p.getX(i),z=p.getZ(i),h=p.getY(i),support=td.supportAt(x,z);pts.push({x,z,h,support,c:new THREE.Color().fromBufferAttribute(col,i),v:Math.min(support-.008,(h-water-.022)*.35)});});
 await s.run('mesh-cells',idx.length/3,i=>{
  const t=i*3,raw=[pts[idx[t]],pts[idx[t+1]],pts[idx[t+2]]];if(raw.some(a=>!finite(a.v)))return;const polygon=[],shore=[];
  for(let i=0;i<3;i++){const a=raw[i],b=raw[(i+1)%3];if(a.v>=0)polygon.push(a);const q=cut(a,b,0);if(q){shore.push(q);polygon.push(q);}}
  if(polygon.length<3)return;
  const q=polygon.map(a=>map(a.x,a.z,a.h)),mid=q.reduce((a,b)=>a.add(b),V(0,0,0)).multiplyScalar(1/q.length),c=polygon.reduce((a,b)=>a.add(b.c),new THREE.Color(0,0,0)).multiplyScalar(1/q.length);
  const n=q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(),sun=.83+.22*Math.abs(n.dot(V(-.4,.84,.3).normalize()));c.multiplyScalar(sun);
  const low=polygon.reduce((a,b)=>a.h<b.h?a:b),high=polygon.reduce((a,b)=>a.h>b.h?a:b),lines=[],step=.64;
  for(let l=Math.ceil((low.h-water-.1)/step);l<=(high.h-water-.1)/step&&lines.length<3;l++){if(l<1)continue;const h=water+.1+l*step,seg=[];for(let k=0;k<polygon.length;k++){const v=cut(polygon[k],polygon[(k+1)%polygon.length],h,'h');if(v)seg.push(map(v.x,v.z,v.h));}if(seg.length===2)lines.push(seg);}
  out.push({p:q,mid,c,low:map(low.x,low.z,low.h),high:map(high.x,high.z,high.h),lowColor:low.c.clone().multiplyScalar(sun*.94),highColor:high.c.clone().multiplyScalar(sun*1.02),shore:shore.length===2?shore.map(s=>map(s.x,s.z,s.h)):null,lines});
 });
 return out;
}
export async function buildChunkedMosaicTerrainCells(terrain,{map=(x,z,h)=>V(x,h,z),...options}={}){
 const s=scheduler(options),cells=await buildCells(terrain,map,s);s.check();return {cells,metrics:s.metrics};
}
// Frozen painting math and global counters: DO NOT call drawPaperTerrain on
// each chunk (would re-sort independent pieces and reset caps incorrectly).
async function drawTerrain(ctx,cells,projectPoly,project,style,outer,camera,mosaic,s){
 const patches=[],fog=new THREE.Color(style==='abstract'?'#c4cbe2':'#dce5ca');let shoreline=0,strata=0,gradients=0;
 await s.run('terrain-project',cells.length,i=>{const cell=cells[i],pts=projectPoly(cell.p);if(!pts)return;const depth=pts.reduce((s,p)=>s+p.d,0)/pts.length;patches.push({pts,cell,depth});});
 const ordered=await stableSort(patches,(a,b)=>b.depth-a.depth,s,'terrain-depth-sort');
 await s.run('terrain-paint',ordered.length,i=>{
  const {pts,cell,depth}=ordered[i],front=outer&&cell.mid.dot(camera.position)>34*34;ctx.globalAlpha=outer?(front?(mosaic?.48:.34):.92):1;
  const f=outer?(mosaic?.06:.10):mosaic?C(depth/235,0,.30):C(depth/150,0,.56),col=mixColor(cell.c,fog,f);path(ctx,pts);
  const a=project(cell.low),b=project(cell.high),span=a&&b?Math.hypot(b.x-a.x,b.y-a.y):0;
  if(span>5&&gradients<750){const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,css(mixColor(cell.lowColor,fog,f)));g.addColorStop(1,css(mixColor(cell.highColor,fog,f)));ctx.fillStyle=g;gradients++;}else ctx.fillStyle=css(col);
  ctx.fill();ctx.strokeStyle=css(col);ctx.lineWidth=.55;ctx.stroke();
  for(const [u,v] of cell.lines){const q=project(u),r=project(v);if(q&&r&&Math.hypot(q.x-r.x,q.y-r.y)>1.4&&strata<1600){line(ctx,q,r,style==='abstract'?'#e6e7ff58':'#f6efc55e',.8);strata++;}}
  if(cell.shore&&shoreline<1500){const q=project(cell.shore[0]),r=project(cell.shore[1]);if(q&&r){line(ctx,q,r,style==='abstract'?'#e0f3e3c8':'#f8edc7ce',1.15);shoreline++;}}
 });
 ctx.globalAlpha=1;
 return {cells:ordered.length,shoreline,strata,gradients};
}
export async function drawChunkedMosaicTerrain(ctx,cells,projectPoly,project,style,{outer=false,camera=null,mosaic=true,...options}={}){
 const s=scheduler({...options,guard:()=>{options.guard?.();assert(ctx.canvas?.isConnected!==true,'Refuse to paint visible terrain canvas');}}),stats=await drawTerrain(ctx,cells,projectPoly,project,style,outer,camera,mosaic,s);s.check();return {stats,metrics:s.metrics};
}
// prepare once per immutable scene; safe to reuse this detached scene data on
// camera changes, but never mutate world/terrain/recipe while a frame is pending.
export async function prepareChunkedLiveCpuScene({world,terrain,style='garden'},{...options}={}){
 assert(world&&Array.isArray(world.nodes)&&world.nodes.length<=360&&['garden','abstract'].includes(style),'Invalid bounded CPU scene');
 const s=scheduler(options),cells=await buildCells(terrain,(x,z,h)=>V(x,h,z),s);
 assert(cells.length>0||!world.nodes.some(n=>n.zone!=='sky'),'Missing supported terrain cells');
 const local=[];await s.run('object-plan',world.nodes.length,i=>{const n=world.nodes[i],recipe=n.sceneIntent.projection;local.push({n,recipe,plan:planMosaicObject(n,recipe,style==='abstract',terrain)});});
 s.check();return Object.freeze({version:LIVE_CPU_CHUNK_PAINTER_VERSION,world,terrain,style,cells:Object.freeze(cells),local:Object.freeze(local),metrics:s.metrics});
}
// Exact G3b CPU painter, flat only, fresh detached Canvas2D context. The old
// synchronous painter's phase .5 and style are intentionally fixed here.
async function paintFrame(scene,canvas,cam,s){
 assert(scene?.version===LIVE_CPU_CHUNK_PAINTER_VERSION&&int(canvas?.width)&&canvas.width>=160&&canvas.width<=1920&&int(canvas.height)&&canvas.height>=120&&canvas.height<=1080,'Invalid detached canvas');
 assert(canvas.isConnected!==true,'Refuse to paint visible canvas');
 const {world,terrain,style,cells,local}=scene,w=canvas.width,h=canvas.height;let ctx;
 await s.run('canvas-context',1,()=>{ctx=canvas.getContext('2d',{alpha:false});assert(ctx,'CPU canvas unavailable');});
 const project=v=>{const q=new THREE.Vector3(v.x,v.y,v.z).project(cam);if(![q.x,q.y,q.z].every(finite)||q.z< -1||q.z>1)return null;return {x:(q.x+1)*w/2,y:(1-q.y)*h/2,d:cam.position.distanceTo(new THREE.Vector3(v.x,v.y,v.z))};};
 const poly=vs=>{const out=vs.map(project);return out.every(Boolean)?out:null};
 await s.run('background',1,()=>{const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#d3e4ec');grad.addColorStop(.44,'#f2e7d4');grad.addColorStop(1,'#b4d3ce');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);});
 await s.run('sky',1,()=>drawPaperSky(ctx,world,project,w,h,style,.5,stateAt,{mosaic:true}));
 const ts=await drawTerrain(ctx,cells,poly,project,style,false,cam,true,s),items=[];
 await s.run('object-project',local.length,i=>{
  const {n,recipe,plan}=local[i];if(!plan?.parts?.length)return;
  const base=n.zone==='sky'?n.y:terrain.userData.heightAt(n.x,n.z),st=m6SkyState(n,recipe,stateAt(recipe,.5)),anchor=mosaicAnchorPose(n,recipe,st,base,plan.anchorY);
  const p=project(anchor),b=project({x:n.x,y:base,z:n.z}),r=recipe.scale*h/(cam.top-cam.bottom);if(p)items.push({n,recipe,plan,st,b,p,r});
 });
 const ordered=await stableSort(items,(a,b)=>b.p.d-a.p.d,s,'object-depth-sort');
 await s.run('object-paint',ordered.length,i=>{const {n,recipe,plan,st,b,p,r}=ordered[i];if(n.zone==='sky')drawMosaicSky(ctx,p,r,null,style==='abstract',recipe,st,n,plan);else drawMosaicPlant(ctx,b,p,r,null,style==='abstract',recipe,st,n,plan);});
 s.check();assert(canvas.isConnected!==true,'Canvas became visible before completion');return {terrainCells:ts.cells,drawableObjects:ordered.length,terrainStats:ts};
}
export async function paintChunkedLiveCpuFrame(scene,canvas,camera,options={}){
 const cam=cloneCamera(camera),s=scheduler({...options,guard:()=>{options.guard?.();assert(canvas.isConnected!==true,'Canvas became visible before completion');}}),stats=await paintFrame(scene,canvas,cam,s);return {stats,metrics:s.metrics,camera:cam};
}
// Side-effect boundary: makeCanvas returns a brand new detached canvas;
// commit is synchronous and atomic with respect to external visible state
// (e.g. host.replaceChildren(canvas)); dispose never edits attached canvas.
// If a callback mutates external state before throwing, this module cannot
// reverse such arbitrary side effects. Use honest host implementation.
export function createChunkedLiveCpuStager({makeCanvas,commit,dispose=canvas=>{canvas.width=0;canvas.height=0;},isCurrent=()=>true,...options}={}){
 assert([makeCanvas,commit,dispose,isCurrent].every(x=>typeof x==='function')&&commit.constructor?.name!=='AsyncFunction','Invalid CPU frame stager');
 let closed=false,highestScene=-1,highestView=-1,pending=null,active=null,running=false,currentCanvas=null,currentFrame=null;
 const current=r=>{try{return isCurrent({sceneSequence:r.sceneSequence,viewGeneration:r.viewGeneration})===true;}catch{return false;}};
 const isLatest=r=>!closed&&r.sceneSequence===highestScene&&r.viewGeneration===highestView&&current(r);
 const result=(status,r,extra={})=>({status,sceneSequence:r?.sceneSequence??null,viewGeneration:r?.viewGeneration??null,...extra});
 const settle=(r,v)=>{r.signal?.removeEventListener('abort',r.onAbort);r.resolve(v);};
 const rejectPending=status=>{if(pending){const r=pending;pending=null;r.ac.abort();settle(r,result(status,r));}};
 async function release(canvas){try{await dispose(canvas);return null;}catch(e){return String(e?.message??e)}}
 async function render(r){let canvas=null;try{
  const guard=()=>{if(!isLatest(r)||r.ac.signal.aborted)throw abortError();assert(canvas?.isConnected!==true,'Canvas became visible before completion');};guard();
  const allocationStart=performance.now();canvas=makeCanvas(r.width,r.height);const allocationMs=performance.now()-allocationStart;if(!canvas||canvas===currentCanvas||canvas.isConnected===true){canvas=null;throw Error('Fresh detached canvas required');}assert(canvas.width===r.width&&canvas.height===r.height,'Canvas dimensions mismatch');
  const s=scheduler({...options,signal:r.ac.signal,guard,onChunk:p=>{options.onChunk?.({...p,sceneSequence:r.sceneSequence,viewGeneration:r.viewGeneration});}});
  const alloc=Object.freeze({phase:'canvas-allocate',offset:0,items:1,total:1,ms:allocationMs});s.metrics.push(alloc);options.onChunk?.({...alloc,sceneSequence:r.sceneSequence,viewGeneration:r.viewGeneration});await s.boundary();
  const stats=await paintFrame(r.scene,canvas,r.camera,s);guard();
  // No await between last generation check and actual swap. Once the host
  // synchronous commit starts, the completed frame has been linearized.
  const prev=currentCanvas,commitResult=commit({canvas,previousCanvas:prev,stats,sceneSequence:r.sceneSequence,viewGeneration:r.viewGeneration,camera:r.camera});
  assert(commitResult!==false&&!(commitResult&&typeof commitResult.then==='function'),'Commit must be synchronous and atomic');
  currentCanvas=canvas;canvas=null;currentFrame={sceneSequence:r.sceneSequence,viewGeneration:r.viewGeneration,stats};
  const cleanupError=prev?await release(prev):null;
  return result('adopted',r,{stats,metrics:s.metrics,cleanupError});
 }catch(e){const cleanupError=canvas?await release(canvas):null;return result(r.ac.signal.aborted||e?.name==='AbortError'||!isLatest(r)?'cancelled':'failed',r,{error:String(e?.message??e),cleanupError});}}
 async function pump(){if(running)return;running=true;try{while(pending){const r=pending;pending=null;active=r;const out=await render(r);active=null;settle(r,out);}}finally{running=false;if(pending)void pump();}}
 function submit({sceneSequence,viewGeneration,scene,camera,width,height}={}, {signal}={}){
  const r={sceneSequence,viewGeneration};
  if(closed||!int(sceneSequence)||sceneSequence<0||!int(viewGeneration)||viewGeneration<0||sceneSequence<highestScene||viewGeneration<highestView||(sceneSequence===highestScene&&viewGeneration===highestView)||!current(r))return Promise.resolve(result('stale',r));
  if(signal?.aborted)return Promise.resolve(result('cancelled',r));
  let snapshot;try{assert(scene?.version===LIVE_CPU_CHUNK_PAINTER_VERSION&&int(width)&&width>=160&&width<=1920&&int(height)&&height>=120&&height<=1080,'Invalid CPU request');snapshot=cloneCamera(camera);}catch(e){return Promise.resolve(result('failed',r,{error:String(e?.message??e)}));}
  highestScene=sceneSequence;highestView=viewGeneration;rejectPending('superseded');active?.ac.abort();
  return new Promise(resolve=>{const ac=new AbortController(),onAbort=()=>ac.abort();signal?.addEventListener('abort',onAbort,{once:true});if(signal?.aborted)onAbort();pending={...r,scene,camera:snapshot,width,height,signal,ac,onAbort,resolve};void pump();});
 }
 function cancel(){rejectPending('cancelled');active?.ac.abort();}
 function close(){closed=true;cancel();} // last visible canvas stays until host explicitly detaches it
 return Object.freeze({submit,cancel,close,get current(){return currentFrame?structuredClone(currentFrame):null;},get busy(){return !!active||!!pending}});
}
