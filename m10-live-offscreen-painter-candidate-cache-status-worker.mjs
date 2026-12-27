// G3b-A v2 status/commit evidence variant, research only. No official runtime changes.
// Trusted suffix cache v2 + immutable M6 art candidate cache; all later world,
// terrain, object, atmosphere and Canvas operations deliberately unchanged.
import * as THREE from './vendor/three.module.min.js';
import {createLiveArtPrefixInputCache} from './m10-live-art-prefix-input-v2.mjs';
import {createLiveArtCandidateCache} from './m10-live-art-candidate-cache.mjs';
import {createLiveArtContentDigestCache} from './m10-live-art-candidate-digest-v2.mjs';
import {projectLiveArtSlim} from './m10-live-art-slim-projection.mjs';
import {canonicalObservationData} from './m10-live-observation-store.mjs';
import {buildTerrain} from './terrain-mosaic.mjs';
import {buildObjects} from './objects-mosaic.mjs';
import {buildAtmosphere} from './atmosphere-mosaic.mjs';
import {prepareChunkedLiveCpuScene,paintChunkedLiveCpuFrame} from './m10-live-cpu-chunk-painter.mjs';
const VERSION='soundrium.live-offscreen-painter.candidate-cache-status.v2',assert=(x,m)=>{if(!x)throw Error(m)},pause=()=>new Promise(r=>setTimeout(r,0)),finite=Number.isFinite;
let token=null,active=null,staged=null,busy=null,highest=-1,prefixBusy=false,prefix=null,artCache=null,lens=null;
const digester=createLiveArtContentDigestCache(),same=(a,b)=>canonicalObservationData(a)===canonicalObservationData(b);
function release(h){if(!h)return;for(const g of [h.terrain,h.objects,h.atmosphere]){if(!g)continue;const geos=new Set(),mats=new Set();g.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])mats.add(m);if(o.isInstancedMesh)o.dispose();});geos.forEach(x=>x.dispose());mats.forEach(x=>x.dispose());}}
function worldFor(art,p,rows){
 const ns=new Map((p.numericWorld?.nodes??[]).map(n=>[n.id,n])),rs=new Map(rows.map(o=>[o.occurrenceId,o]));
 return {nodes:art.candidates.map(c=>{const n=ns.get(c.occurrenceId),r=rs.get(c.occurrenceId);assert(n&&r&&n.liveSourceKey===c.sourceKey,'Missing art support');return {...structuredClone(r.observation),id:c.occurrenceId,sourceKey:c.sourceKey,...c.position,zone:c.zone,notComparable:false,palette:n.palette,geometry:structuredClone(n.geometry),recipe:structuredClone(c.recipe),sceneIntent:structuredClone(c.sceneIntent)};}),stats:{lens:art.lens},sceneStats:{recipeVersion:'soundrium.world-recipe.m2.2-mosaic-v1'}};
}
function cameraFor(v,w,h){assert(v&&[v.azimuth,v.elevation,v.zoom].every(finite)&&v.elevation>=.2&&v.elevation<=1.43&&v.zoom>=.65&&v.zoom<=2.25,'Invalid camera');const aspect=w/h,span=95/v.zoom,cam=new THREE.OrthographicCamera(-span*aspect/2,span*aspect/2,span/2,-span/2,.1,500),d=130,target=new THREE.Vector3(0,2.5,0);cam.position.set(target.x+d*Math.cos(v.elevation)*Math.sin(v.azimuth),target.y+d*Math.sin(v.elevation),target.z+d*Math.cos(v.elevation)*Math.cos(v.azimuth));cam.lookAt(target);cam.updateMatrixWorld();cam.updateProjectionMatrix();return cam;}
// Independently verified prefix is not a visual commit: expose both roles
// with the exact immutable candidate head and digest identity. Paint
// generation can advance independently from original commit generation.
const sceneEvidence=h=>h?{epochToken:token,sequence:h.sequence,verifiedHead:h.head,
 digestVersion:h.candidateDigest.version,candidateContentRoot:h.candidateDigest.candidateContentRoot,
 observedRoot:h.candidateDigest.observedRoot,nativeJournalRoot:h.candidateDigest.nativeJournalRoot,candidateCount:h.candidateDigest.candidateCount,
 lastPaintGeneration:h.lastPaintGeneration??null,committedGeneration:h.committedGeneration??null}:null;
const status=()=>({version:VERSION,epochToken:token,highest,lens,committedSequence:active?.sequence??null,stagedSequence:staged?.sequence??null,activeScene:sceneEvidence(active),stagedScene:sceneEvidence(staged),busy:!!busy,artCache:artCache?.state()??null,prefix:prefix?.state()??null});
const matchCommit=(e,h)=>!!h&&e.sequence===h.sequence&&same(e.verifiedHead,h.head)&&e.candidateContentRoot===h.candidateDigest.candidateContentRoot&&e.observedRoot===h.candidateDigest.observedRoot&&e.nativeJournalRoot===h.candidateDigest.nativeJournalRoot;
const metadata=h=>({sequence:h.sequence,observationCount:h.art.occurrenceStates.length,candidateCount:h.art.candidates.length,addedCandidateIds:h.art.addedCandidateIds,acousticPositions:h.art.candidates.map(c=>({occurrenceId:c.occurrenceId,sourceKey:c.sourceKey,...c.position})),displayedAnchors:[...h.objects.userData.positions].map(([occurrenceId,p])=>({occurrenceId,x:p.x,y:p.y,z:p.z})),verifiedHead:h.head,candidateDigest:h.candidateDigest,artCacheMetrics:h.artStage.metrics});
function guard(op){assert(busy===op&&!op.ac.signal.aborted,'Operation cancelled');}
async function task(e,fn){assert(!busy,'Worker busy');const op={ac:new AbortController(),sequence:e.sequence,requestId:e.requestId};busy=op;try{return await fn(op);}finally{if(busy===op)busy=null;}}
async function prepare(e){
 assert(prefix&&artCache&&!prefixBusy&&!busy&&Number.isSafeInteger(e.sequence)&&e.sequence>highest&&e.baseSequence===(active?.sequence??null)&&!staged,'Stale or foreign scene base / busy');
 assert((e.lens??lens)===lens&&same(prefix.state().head,e.expectedHead),'Stale requested verified prefix or wrong lens');
 const input=prefix.canonicalArtInput(lens);highest=e.sequence;
 return task(e,async op=>{
  const style=e.style??'garden';assert(['garden','abstract'].includes(style),'Invalid style');let h=null,artStage=null;const timings=[];
  async function step(name,fn){guard(op);self.postMessage({version:VERSION,epochToken:token,event:'stage',sequence:e.sequence,stage:name});await pause();guard(op);const t=performance.now(),v=fn();timings.push({stage:name,ms:performance.now()-t});guard(op);return v;}
  try{
   // Track ownership inside the synchronous callback before guard() can throw.
   await step('art',()=>{artStage=artCache.prepare(input,{sequence:e.sequence,baseSequence:e.baseSequence});});
   const art=artStage.art;
   const tDigest=performance.now(),candidateDigest=await digester.describe(art,input.verifiedHead,{guard:()=>guard(op)});guard(op);timings.push({stage:'candidate-digest',ms:performance.now()-tDigest});
   if(!art.candidates.length||active&&!art.addedCandidateIds.length){
    const result={status:art.candidates.length?'replayed':'held',observationCount:art.occurrenceStates.length,rank:art.rank,timings,candidateDigest,artCacheMetrics:artStage.metrics,verifiedHead:input.verifiedHead};
    artCache.discard(artStage);artStage=null;return result;
   }
   h={sequence:e.sequence,art,artStage,head:input.verifiedHead,candidateDigest,style,world:null,terrain:null,objects:null,atmosphere:null,cpuScene:null};
   // Keep the old world adapter/clones exactly for this A-only comparison.
   // The second compact projection is only for the unchanged mesh adapter.
   // No whole graph or public full-observation clone.
   const p=await step('world-projection',()=>projectLiveArtSlim(input).projection);
   await step('world',()=>{h.world=worldFor(art,p,input.observations);});
   await step('terrain',()=>{h.terrain=buildTerrain(h.world,style,{macroEnabled:false});});
   await step('objects',()=>{h.objects=buildObjects(h.world,h.terrain,style);h.objects.userData.update(.5,true);});
   await step('atmosphere',()=>{h.atmosphere=buildAtmosphere(h.world,style);h.atmosphere.userData.update?.(.5);});
   const t=performance.now();h.cpuScene=await prepareChunkedLiveCpuScene({world:h.world,terrain:h.terrain,style},{signal:op.ac.signal,guard:()=>guard(op),yieldFrame:pause});guard(op);timings.push({stage:'cpu-prepare',ms:performance.now()-t});
   staged=h;h=null;artStage=null;return {status:'prepared',...metadata(staged),timings};
  }finally{if(artStage)artCache.discard(artStage);release(h);}
 });
}
async function paint(e){
 assert(e.target==='active'||e.target==='staged','Invalid paint target');
 const h=e.target==='active'?active:staged;
 assert(h&&h.sequence===e.sequence&&Number.isSafeInteger(e.viewGeneration)&&e.viewGeneration>=0&&e.viewGeneration>=(h.lastPaintGeneration??-1)&&Number.isSafeInteger(e.width)&&e.width>=160&&e.width<=1920&&Number.isSafeInteger(e.height)&&e.height>=120&&e.height<=1080,'Invalid scene/view');
 return task(e,async op=>{
  let canvas=new OffscreenCanvas(e.width,e.height),bitmap=null;const t=performance.now();
  try{const q=await paintChunkedLiveCpuFrame(h.cpuScene,canvas,cameraFor(e.view,e.width,e.height),{signal:op.ac.signal,guard:()=>guard(op),yieldFrame:pause,onChunk:m=>{if(m.phase==='terrain-paint'&&m.offset===0)self.postMessage({version:VERSION,epochToken:token,event:'paint-start',sequence:e.sequence,viewGeneration:e.viewGeneration});}});guard(op);bitmap=canvas.transferToImageBitmap();guard(op);
   h.lastPaintGeneration=e.viewGeneration;const result={status:'painted',sequence:e.sequence,viewGeneration:e.viewGeneration,view:e.view,width:e.width,height:e.height,sceneEvidence:sceneEvidence(h),stats:q.stats,paintMs:performance.now()-t,bitmap};bitmap=null;return result;
  }finally{bitmap?.close();canvas.width=0;canvas.height=0;}
 });
}
self.onmessage=async({data:e})=>{
 if(e?.version!==VERSION)return;
 const send=(result,transfer=[])=>self.postMessage({version:VERSION,epochToken:token,requestId:e.requestId,result},transfer);
 try{
  if(e.type==='init'){assert(token===null&&/^[A-Za-z0-9_-]{1,100}$/.test(e.epochToken)&&typeof OffscreenCanvas==='function'&&typeof OffscreenCanvas.prototype.transferToImageBitmap==='function','Offscreen CPU unsupported');token=e.epochToken;send(status());return;}
  assert(token&&token===e.epochToken,'Foreign painter epoch');
  if(e.type==='prefix-init'){
   assert(!prefix&&!artCache&&!prefixBusy&&!busy,'Already initialized');
   const kind=e.lens,seed=e.seed??177,cap=e.maxObservations??360;assert(['coarse','detail'].includes(kind),'Explicit immutable prefix lens required');
   const nextPrefix=createLiveArtPrefixInputCache({descriptor:e.descriptor,seed,maxObservations:cap}),nextArt=createLiveArtCandidateCache({lens:kind,seed,maxObservations:cap});
   prefix=nextPrefix;artCache=nextArt;lens=kind;send(prefix.state());return;
  }
  if(e.type==='prefix-status'){assert(prefix,'Prefix not initialized');send(prefix.state());return;}
  if(['prefix-begin','prefix-page','prefix-finish','prefix-discard'].includes(e.type)){
   assert(prefix&&!prefixBusy,'Prefix transfer busy or not initialized');prefixBusy=true;
   try{if(e.type==='prefix-begin')send(await prefix.begin(e.metadata,{expectedBase:e.expectedBase}));else if(e.type==='prefix-page')send(await prefix.pushPage(e.page));else if(e.type==='prefix-finish')send(prefix.finish());else send(prefix.discard());}
   finally{prefixBusy=false;}return;
  }
  if(e.type==='abort'){if(busy?.requestId===e.targetRequestId)busy.ac.abort();send({status:'abort-requested'});return;}
  if(e.type==='status'){send(status());return;}
  if(e.type==='prefix-prepare'){send(await prepare(e));return;}
  if(e.type==='paint'){const r=await paint(e);try{send(r,[r.bitmap]);}catch(x){r.bitmap.close();throw x;}return;}
  assert(!busy,'Worker busy');
  if(e.type==='discard'){
   if(staged?.sequence===e.sequence){const old=staged;artCache.discard(old.artStage);staged=null;release(old);}
   send({status:'discarded',sequence:e.sequence});return;
  }
  if(e.type==='commit'){
   if(active?.sequence===e.sequence){assert(matchCommit(e,active)&&active.committedGeneration===e.viewGeneration,'Wrong replayed commit identity or generation');send({status:'replayed',sequence:e.sequence,activeScene:sceneEvidence(active)});return;}
   assert(matchCommit(e,staged)&&staged.lastPaintGeneration===e.viewGeneration,'No matching painted stage identity');
   const old=active;artCache.commit(staged.artStage);active=staged;active.committedGeneration=e.viewGeneration;staged=null;release(old);
   send({status:'committed',sequence:e.sequence,activeScene:sceneEvidence(active)});return;
  }
  throw Error('Unsupported candidate painter operation');
 }catch(error){self.postMessage({version:VERSION,epochToken:token,requestId:e.requestId,error:String(error?.message??error)});}
};
