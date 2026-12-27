// Independent G3b CPU-only research, no official world or visible canvas ownership.
import * as THREE from './vendor/three.module.min.js';
import {compileLiveWorldArt} from './m10-live-world-art.mjs';
import {buildTerrain} from './terrain-mosaic.mjs';
import {buildObjects} from './objects-mosaic.mjs';
import {buildAtmosphere} from './atmosphere-mosaic.mjs';
import {prepareChunkedLiveCpuScene,paintChunkedLiveCpuFrame} from './m10-live-cpu-chunk-painter.mjs';
const VERSION='soundrium.live-offscreen-painter.v1',assert=(x,m)=>{if(!x)throw Error(m)},pause=()=>new Promise(r=>setTimeout(r,0)),finite=Number.isFinite;
let token=null,active=null,staged=null,busy=null,highest=-1;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function release(h){if(!h)return;for(const g of [h.terrain,h.objects,h.atmosphere]){if(!g)continue;const geos=new Set(),mats=new Set();g.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])mats.add(m);if(o.isInstancedMesh)o.dispose();});geos.forEach(x=>x.dispose());mats.forEach(x=>x.dispose());}}
function worldFor(art,p,rows){
 const ns=new Map((p.numericWorld?.nodes??[]).map(n=>[n.id,n])),rs=new Map(rows.map(o=>[o.occurrenceId,o]));
 return {nodes:art.candidates.map(c=>{const n=ns.get(c.occurrenceId),r=rs.get(c.occurrenceId);assert(n&&r&&n.liveSourceKey===c.sourceKey,'Missing art support');return {...structuredClone(r.observation),id:c.occurrenceId,sourceKey:c.sourceKey,...c.position,zone:c.zone,notComparable:false,palette:n.palette,geometry:structuredClone(n.geometry),recipe:structuredClone(c.recipe),sceneIntent:structuredClone(c.sceneIntent)};}),stats:{lens:art.lens},sceneStats:{recipeVersion:'soundrium.world-recipe.m2.2-mosaic-v1'}};
}
function cameraFor(v,w,h){assert(v&&[v.azimuth,v.elevation,v.zoom].every(finite)&&v.elevation>=.2&&v.elevation<=1.43&&v.zoom>=.65&&v.zoom<=2.25,'Invalid camera');const aspect=w/h,span=95/v.zoom,cam=new THREE.OrthographicCamera(-span*aspect/2,span*aspect/2,span/2,-span/2,.1,500),d=130,target=new THREE.Vector3(0,2.5,0);cam.position.set(target.x+d*Math.cos(v.elevation)*Math.sin(v.azimuth),target.y+d*Math.sin(v.elevation),target.z+d*Math.cos(v.elevation)*Math.cos(v.azimuth));cam.lookAt(target);cam.updateMatrixWorld();cam.updateProjectionMatrix();return cam;}
const status=()=>({version:VERSION,epochToken:token,highest,committedSequence:active?.sequence??null,stagedSequence:staged?.sequence??null,busy:!!busy});
const metadata=h=>({sequence:h.sequence,observationCount:h.art.occurrenceStates.length,candidateCount:h.art.candidates.length,addedCandidateIds:h.art.addedCandidateIds,acousticPositions:h.art.candidates.map(c=>({occurrenceId:c.occurrenceId,sourceKey:c.sourceKey,...c.position})),displayedAnchors:[...h.objects.userData.positions].map(([occurrenceId,p])=>({occurrenceId,x:p.x,y:p.y,z:p.z}))});
function guard(op){assert(busy===op&&!op.ac.signal.aborted,'Operation cancelled');}
async function task(e,fn){assert(!busy,'Worker busy');const op={ac:new AbortController(),sequence:e.sequence,requestId:e.requestId};busy=op;try{return await fn(op);}finally{if(busy===op)busy=null;}}
async function prepare(e){
 assert(Number.isSafeInteger(e.sequence)&&e.sequence>highest&&e.baseSequence===(active?.sequence??null)&&!staged,'Stale or foreign scene base');highest=e.sequence;
 return task(e,async op=>{
  const {snapshot,projection,observations,lens}=e.input??{},style=e.style??'garden';assert(['garden','abstract'].includes(style),'Invalid style');let h=null;const timings=[];
  async function step(name,fn){guard(op);self.postMessage({version:VERSION,epochToken:token,event:'stage',sequence:e.sequence,stage:name});await pause();guard(op);const t=performance.now(),v=fn();timings.push({stage:name,ms:performance.now()-t});guard(op);return v;}
  try{
   const art=await step('art',()=>compileLiveWorldArt({snapshot:()=>snapshot,project:()=>projection,canonicalObservations:()=>observations},{lens,previous:active?.art??null,maxObservations:360}));
   if(!art.candidates.length)return {status:'held',observationCount:art.occurrenceStates.length,rank:art.rank,timings};
   if(active&&!art.addedCandidateIds.length)return {status:'replayed',observationCount:art.occurrenceStates.length,timings};
   h={sequence:e.sequence,art,style,world:null,terrain:null,objects:null,atmosphere:null,cpuScene:null};
   await step('world',()=>{h.world=worldFor(art,projection,observations);});
   await step('terrain',()=>{h.terrain=buildTerrain(h.world,style,{macroEnabled:false});});
   await step('objects',()=>{h.objects=buildObjects(h.world,h.terrain,style);h.objects.userData.update(.5,true);});
   await step('atmosphere',()=>{h.atmosphere=buildAtmosphere(h.world,style);h.atmosphere.userData.update?.(.5);});
   const t=performance.now();h.cpuScene=await prepareChunkedLiveCpuScene({world:h.world,terrain:h.terrain,style},{signal:op.ac.signal,guard:()=>guard(op),yieldFrame:pause});guard(op);timings.push({stage:'cpu-prepare',ms:performance.now()-t});staged=h;h=null;return {status:'prepared',...metadata(staged),timings};
  }finally{release(h);}
 });
}
async function paint(e){
 const h=e.target==='active'?active:staged;
 assert(h&&h.sequence===e.sequence&&Number.isSafeInteger(e.viewGeneration)&&e.viewGeneration>=0&&Number.isSafeInteger(e.width)&&e.width>=160&&e.width<=1920&&Number.isSafeInteger(e.height)&&e.height>=120&&e.height<=1080,'Invalid scene/view');
 return task(e,async op=>{
  let canvas=new OffscreenCanvas(e.width,e.height),bitmap=null;const t=performance.now();
  try{const q=await paintChunkedLiveCpuFrame(h.cpuScene,canvas,cameraFor(e.view,e.width,e.height),{signal:op.ac.signal,guard:()=>guard(op),yieldFrame:pause,onChunk:m=>{if(m.phase==='terrain-paint'&&m.offset===0)self.postMessage({version:VERSION,epochToken:token,event:'paint-start',sequence:e.sequence,viewGeneration:e.viewGeneration});}});guard(op);bitmap=canvas.transferToImageBitmap();guard(op);
   const result={status:'painted',sequence:e.sequence,viewGeneration:e.viewGeneration,view:e.view,width:e.width,height:e.height,stats:q.stats,paintMs:performance.now()-t,bitmap};bitmap=null;
   h.lastPaintGeneration=e.viewGeneration;return result;
  }finally{bitmap?.close();canvas.width=0;canvas.height=0;}
 });
}
self.onmessage=async({data:e})=>{
 if(e?.version!==VERSION)return;
 const send=(result,transfer=[])=>self.postMessage({version:VERSION,epochToken:token,requestId:e.requestId,result},transfer);
 try{
  if(e.type==='init'){assert(token===null&&/^[A-Za-z0-9_-]{1,100}$/.test(e.epochToken)&&typeof OffscreenCanvas==='function'&&typeof OffscreenCanvas.prototype.transferToImageBitmap==='function','Offscreen CPU unsupported');token=e.epochToken;send(status());return;}
  assert(token===e.epochToken,'Foreign painter epoch');
  if(e.type==='abort'){if(busy?.requestId===e.targetRequestId)busy.ac.abort();send({status:'abort-requested'});return;}
  if(e.type==='status'){send(status());return;}
  if(e.type==='prepare'){send(await prepare(e));return;}
  if(e.type==='paint'){const r=await paint(e);try{send(r,[r.bitmap]);}catch(x){r.bitmap.close();throw x;}return;}
  assert(!busy,'Worker busy');
  if(e.type==='discard'){if(staged?.sequence===e.sequence){release(staged);staged=null;}send({status:'discarded',sequence:e.sequence});return;}
  if(e.type==='commit'){if(active?.sequence===e.sequence){send({status:'replayed',sequence:e.sequence});return;}assert(staged?.sequence===e.sequence&&staged.lastPaintGeneration===e.viewGeneration,'No matching painted stage');const old=active;active=staged;staged=null;release(old);send({status:'committed',sequence:e.sequence});return;}
  throw Error('Unsupported painter operation');
 }catch(error){self.postMessage({version:VERSION,epochToken:token,requestId:e.requestId,error:String(error?.message??error)});}
};
