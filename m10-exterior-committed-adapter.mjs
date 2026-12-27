// Research adapter: ordinary R7 committed display only. No app/UI/renderer,
// storage, source, calibration, camera, audio, or geometry writes.
// The digest binds copied DISPLAY inputs only; it is not a WAV hash,
// observation token, terrain proof or authority to navigate/land/play.
import {projectExteriorTerrain,projectExteriorNodes} from './m10-exterior-projection.mjs';
export const EXTERIOR_COMMITTED_ADAPTER_VERSION='soundrium.exterior-committed-display.v1';
const assert=(ok,msg)=>{if(!ok)throw Error(msg)},F=Number.isFinite;
const MAX_NODES=360,MAX_INSTANCES=40000,MAX_ARRAY=3000000;
export const EXTERIOR_COMMITTED_APPEARANCES=Object.freeze(['soundrium.world-recipe.m7-r3-vertical-weave']);
const copy=(a,label,limit=MAX_ARRAY)=>{assert(ArrayBuffer.isView(a)&&!(a instanceof DataView)&&a.length<=limit,label+' invalid buffer');const b=a.slice();assert(b.every(F),label+' contains nonfinite values');return b;};
const plainXYZ=p=>({x:p?.x,y:p?.y,z:p?.z});
const point=p=>p&&[p.x,p.y,p.z].every(F);
const identity=m=>!m||m.length===16&&m.every((x,i)=>x===(i%5===0?1:0));
const exactScope=(a,b)=>a&&b&&['world','renderWorld','terrain','objects','projectRevision','historyEpoch','geometrySerial','geometryToken','appearance','style','lens','scale','phase','poseGeneration','view','sphereMode'].every(k=>a[k]===b[k]);
function validate(s){
 assert(s&&s.storageMode==='ready'&&s.coreReady===true&&!s.pendingImport&&!s.demo&&!s.placement&&!s.renderingHalted&&!s.recording&&!s.playing&&!s.autoStrolling&&!s.documentHidden&&!s.animate&&s.completedPoseConfirmed===true&&s.sphereMode==='off'&&['walk','bird'].includes(s.view)&&s.scale===1000&&s.phase===1,'Exterior requires a committed, still, ordinary flat completed scene');
 assert(s.world&&s.world===s.renderWorld&&Array.isArray(s.world.nodes)&&s.world.nodes.length<=MAX_NODES&&s.world.nodes.length>0&&s.terrain?.userData&&s.objects?.userData?.positions instanceof Map&&Array.isArray(s.objects.children),'Unsupported committed display inputs');
 assert(Number.isSafeInteger(s.projectRevision)&&s.projectRevision>=1&&Number.isSafeInteger(s.historyEpoch)&&s.historyEpoch>=0&&Number.isSafeInteger(s.geometrySerial)&&s.geometrySerial>=0&&Number.isSafeInteger(s.poseGeneration)&&s.poseGeneration>=0&&typeof s.geometryToken==='string'&&s.geometryToken.length>0&&EXTERIOR_COMMITTED_APPEARANCES.includes(s.appearance)&&['garden','abstract'].includes(s.style)&&['coarse','detail'].includes(s.lens),'Invalid committed display identity');
 // Actual mosaic terrain supplies this existing mesh and continuous fields.
 const t=s.terrain.userData;assert(t.mosaicVersion==='soundrium.terrain-mosaic.v1'&&t.supportedGroundMesh?.geometry&&typeof t.heightAt==='function'&&typeof t.supportAt==='function'&&F(t.waterLevel),'Unsupported terrain pipeline; retain old sphere');
 assert(identity(s.terrain.matrixWorld?.elements)&&identity(t.supportedGroundMesh.matrixWorld?.elements)&&identity(s.objects.matrixWorld?.elements),'Unsupported transformed source scene');
 return s;
}
async function sha(bytes){assert(globalThis.crypto?.subtle,'Display digest unavailable');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
const encoder=new TextEncoder(),jsonHash=x=>sha(encoder.encode(JSON.stringify(x)));
const rawHash=x=>sha(new Uint8Array(x.buffer,x.byteOffset,x.byteLength));
function cloneGeometry(g,{terrain=false}={}){
 const p=copy(g?.attributes?.position?.array,'position'),idx=g.index?copy(g.index.array,'index'):null;
 assert(p.length%3===0&&(!idx||idx.length%3===0&&idx.every(i=>Number.isSafeInteger(i)&&i>=0&&i<p.length/3)),'Invalid triangle geometry');
 const colors=g.attributes.color?copy(g.attributes.color.array,'color'):null,normals=g.attributes.normal?copy(g.attributes.normal.array,'normal'):null;
 assert((!colors||colors.length===p.length)&&(!normals||normals.length===p.length)&&(!terrain||idx&&colors),'Invalid geometry attributes');
 return {positions:p,indices:idx,colors,normals};
}
function readMaterial(m){
 assert(m&&!Array.isArray(m)&&F(m.opacity)&&Number.isSafeInteger(m.side)&&[m.color?.r,m.color?.g,m.color?.b].every(F)&&!m.map&&!m.alphaMap,'Unsupported source material');
 return {type:m.type,color:[m.color.r,m.color.g,m.color.b],opacity:m.opacity,side:m.side,transparent:!!m.transparent,depthWrite:!!m.depthWrite,toneMapped:!!m.toneMapped,roughness:F(m.roughness)?m.roughness:null,metalness:F(m.metalness)?m.metalness:null};
}
function snapshot(s){
 const td=s.terrain.userData,geometry=cloneGeometry(td.supportedGroundMesh.geometry,{terrain:true});
 const nodes=s.world.nodes.map(n=>({id:n.id,valid:n.valid,notComparable:!!n.notComparable,visualUnsupported:!!n.visualUnsupported,numericOnly:!!n.numericOnly,x:n.x,y:n.y,z:n.z,zone:n.zone}));
 const ids=new Set(nodes.map(n=>n.id));assert(ids.size===nodes.length,'Duplicate scene owner');
 const anchors=new Map();for(const [id,p] of s.objects.userData.positions){assert(ids.has(id)&&point(p),'Invalid committed anchor');anchors.set(id,plainXYZ(p));}
 const batches=[];let instanceCount=0;
 for(const m of s.objects.children){
  if(!m.visible)continue;
  assert(m.isInstancedMesh&&identity(m.matrixWorld?.elements)&&Number.isSafeInteger(m.count)&&m.count>=0&&Array.isArray(m.userData?.nodeIds)&&m.userData.nodeIds.length===m.count,'Unsupported or unowned visible object');
  instanceCount+=m.count;assert(instanceCount<=MAX_INSTANCES,'Exterior instance budget exceeded');
  const owners=[...m.userData.nodeIds];assert(owners.every(id=>ids.has(id)),'Unknown visible object owner');
  const matrices=copy(m.instanceMatrix?.array,'matrix',16*MAX_INSTANCES).slice(0,m.count*16),colors=copy(m.instanceColor?.array,'instance color',3*MAX_INSTANCES).slice(0,m.count*3);
  assert(matrices.length===m.count*16&&colors.length===m.count*3,'Invalid instance count');
  const g=cloneGeometry(m.geometry),material=readMaterial(m.material);
  batches.push({name:m.name,owners,geometry:g,matrices,colors,material});
 }
 const stamp={projectRevision:s.projectRevision,historyEpoch:s.historyEpoch,geometrySerial:s.geometrySerial,geometryToken:s.geometryToken,poseGeneration:s.poseGeneration,appearance:s.appearance,style:s.style,lens:s.lens,scale:s.scale,phase:s.phase};
 return {geometry,nodes,anchors,batches,stamp,td,instanceCount};
}
function mul(a,b){const out=new Float64Array(16);for(let col=0;col<4;col++)for(let row=0;row<4;row++)for(let k=0;k<4;k++)out[col*4+row]+=a[k*4+row]*b[col*4+k];return out;}
function frameMatrix(n){
 const [e,r,z]=n.basis,scale=n.objectScale,b=n.base,[x,y,w]=n.sourceBase;
 const tx=b.map((v,i)=>v-scale*(e[i]*x+r[i]*y+z[i]*w));
 return new Float64Array([...e.map(v=>v*scale),0,...r.map(v=>v*scale),0,...z.map(v=>v*scale),0,...tx,1]);
}
async function geometryWitness(g){return Object.fromEntries(await Promise.all(Object.entries(g).map(async([k,v])=>[k,v?{type:v.constructor.name,length:v.length,sha:await rawHash(v)}:null])));}
export async function prepareCommittedExterior(getCurrent,{signal=null}={}){
 assert(typeof getCurrent==='function','Current committed scene accessor required');
 const scope={...validate(getCurrent())};
 const check=()=>{assert(!signal?.aborted,'Exterior preparation cancelled');const current=validate(getCurrent());assert(exactScope(scope,current),'Committed scene replaced during exterior preparation');};
 check();const snap=snapshot(scope),{geometry,nodes,anchors,batches,stamp,td}=snap;
 // All copied buffers are detached from the official objects. The same stamp
 // and source references must remain current across every async boundary.
 const rootData={version:EXTERIOR_COMMITTED_ADAPTER_VERSION,stamp,nodes,anchors:[...anchors],geometry:await geometryWitness(geometry),batches:await Promise.all(batches.map(async b=>({name:b.name,owners:b.owners,material:b.material,geometry:await geometryWitness(b.geometry),matrices:await rawHash(b.matrices),colors:await rawHash(b.colors)})))};
 check();const displayInputHash=await jsonHash(rootData);check();
 const ground=projectExteriorTerrain({...geometry,terrain:td});
 const projected=projectExteriorNodes({world:{nodes},worldHash:displayInputHash,terrain:td,flatPositions:anchors});
 const byId=new Map(projected.nodes.map(n=>[n.id,n])),heldInstances=[];
 const detachedBatches=batches.flatMap((b,bi)=>{
  const owners=[],transforms=[],colors=[],sourceInstanceIndices=[];
  for(let j=0;j<b.owners.length;j++){
   const id=b.owners[j],n=byId.get(id);
   // A naked base is not proof of a visible object anchor.
   if(!n||n.anchorKind!=='transformed-existing-anchor'){heldInstances.push({batch:bi,index:j,id});continue;}
   const next=mul(frameMatrix(n),b.matrices.subarray(j*16,j*16+16));assert(next.every(F),'Invalid exterior transformed object');
   owners.push(id);transforms.push(...next);colors.push(...b.colors.subarray(j*3,j*3+3));sourceInstanceIndices.push(j);
  }
  return owners.length?[{name:b.name,owners,sourceInstanceIndices,sourceBatchIndex:bi,geometry:b.geometry,matrices:new Float64Array(transforms),colors:new Float32Array(colors),material:b.material}]:[];
 });
 check();
 // A digest of the admitted display output, including exact source face/instance
 // provenance, is distinct from the actual acoustic ledger/observation identity.
 const counts={sourceNodes:nodes.length,admittedNodes:projected.nodes.length,sourceTriangles:geometry.indices.length/3,admittedTriangles:ground.indices.length/3,heldTriangles:ground.held.length,sourceInstances:snap.instanceCount,admittedInstances:detachedBatches.reduce((sum,b)=>sum+b.owners.length,0),heldInstances:heldInstances.length};
 assert(counts.sourceTriangles===counts.admittedTriangles+counts.heldTriangles&&counts.sourceInstances===counts.admittedInstances+counts.heldInstances,'Exterior receipt mismatch');
 // Detached payload remains renderer-owned mutable buffers. Verify exact
 // content before adopting (or after receiving a Worker transfer), not just
 // the scope stamp. This does not grant authority to navigate or persist.
 const payloadHash=async()=>jsonHash({displayInputHash,stamp,counts,ground:await geometryWitness({positions:ground.positions,indices:ground.indices,colors:ground.colors,normals:ground.normals}),sourceTriangleIndices:ground.sourceTriangleIndices,sourceVertexIndices:ground.sourceVertexIndices,held:ground.held,nodes:projected.nodes,heldNodes:projected.held,heldInstances,batches:await Promise.all(detachedBatches.map(async b=>({name:b.name,sourceBatchIndex:b.sourceBatchIndex,sourceInstanceIndices:b.sourceInstanceIndices,owners:b.owners,geometry:await geometryWitness(b.geometry),material:b.material,matrices:await rawHash(b.matrices),colors:await rawHash(b.colors)})))});
 const projectionHash=await payloadHash();check();
 return {version:EXTERIOR_COMMITTED_ADAPTER_VERSION,projectionOnly:true,walkable:false,measurementChanged:false,sourceIdentityKind:'display-input-digest-not-observation-token',stamp,displayInputHash,projectionHash,ground,nodes:projected.nodes,heldNodes:projected.held,heldInstances,batches:detachedBatches,counts,
  // Host MUST call this immediately before atomic adoption and whenever the
  // official world can change. Scope contains references but is never exported.
  isCurrent:()=>{try{check();return true;}catch{return false;}},
  verifyPayload:async()=>{try{check();const hash=await payloadHash();check();return hash===projectionHash;}catch{return false;}}};
}
