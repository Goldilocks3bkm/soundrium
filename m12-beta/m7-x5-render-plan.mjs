// Shared completed X5 presentation geometry: original X3 terrain components,
// new regional components, and owner-local triangles. This is a transport
// envelope only; component version and original owner/observation stay explicit.
import * as T from './vendor/three.module.min.js';
import {visualRecipe} from './scene-intent.mjs';
import {stateAt} from './scene-recipe-mosaic.mjs';
import {m6SkyState} from './m6-sky-objects.mjs';
import {planMosaicObject,mosaicLeanAngle} from './objects-mosaic.mjs';
import {worldriumLayout} from './worldrium-mosaic.mjs';
import {M7_SHEETS_VERSION,buildM7SheetPlan} from './m7-terrain-sheets-plan.mjs';
import {buildM7X5RegionPlan} from './m7-x5-region-plan.mjs';
import {M7_X5_VERSION} from './m7-x5-scene-intent.mjs';
import {M7_R2B_LAYER_VERSION} from './m7-r2b-local-layer.mjs';
import {M7_R1_LOCAL_REPAIR_VERSION} from './m7r1-local-plan.mjs';
const C=(x,a,b)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite,V=(...a)=>new T.Vector3(...a);
export const M7_X5_RENDER_VERSION='soundrium.structures-render.v0a';
const zAxis=V(0,0,1);
function finalState(n,r){
 const st=m6SkyState(n,r,stateAt(r,1));
 return {st,angle:mosaicLeanAngle(r,st,n.zone),sky:n.zone==='sky'};
}
function completedPose(n,r,base){
 const {st,angle,sky}=finalState(n,r);
 const q=new T.Quaternion().setFromAxisAngle(zAxis,angle);
 const offset=V(n.x+(sky?st.bend*.7:0),base,n.z);
 const v=(a,scale=st.growthScale)=>V(...a).multiplyScalar(scale).applyQuaternion(q).add(offset);
 return {st,angle,sky,q,offset,v};
}
function triples(a){
 if(Array.isArray(a)&&a.every(v=>Array.isArray(v)&&v.length===3&&v.every(finite)))return a;
 if((Array.isArray(a)||ArrayBuffer.isView(a))&&a.length%3===0&&Array.from(a).every(finite)){
  const out=[];for(let i=0;i<a.length;i+=3)out.push([a[i],a[i+1],a[i+2]]);return out;
 }return null;
}
const triArea=(a,b,c)=>V(...b).sub(V(...a)).cross(V(...c).sub(V(...a))).length()*.5;
function validatedTriangles(vertices,indices,faceColors,sphereVertices,solidEnds){
 if(!vertices.length||!Array.isArray(indices)||indices.length%3||!indices.length||sphereVertices.length!==vertices.length||
  !vertices.every(v=>v.every(finite))||!sphereVertices.every(v=>v.every(finite))||indices.some(i=>!Number.isInteger(i)||i<0||i>=vertices.length)||
  !Array.isArray(faceColors)||faceColors.length!==indices.length/3||faceColors.some(c=>!Array.isArray(c)||c.length!==3||c.some(x=>!finite(x)||x<0||x>1+1e-6))||
  !Array.isArray(solidEnds)||solidEnds.at(-1)!==indices.length||solidEnds.some((v,i)=>!Number.isInteger(v)||v%3||v<=(solidEnds[i-1]??0)))return false;
 for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];if(!(triArea(vertices[a],vertices[b],vertices[c])>1e-12&&triArea(sphereVertices[a],sphereVertices[b],sphereVertices[c])>1e-12))return false;}
 return true;
}
function toSphere(vertices,matrix){
 if(!matrix)return [];
 return vertices.map(a=>V(...a).applyMatrix4(matrix).toArray().map(Math.fround));
}
function finiteLocalBudget(vertices,sphereVertices,n,base,r){
 const maxRadius=1.35*r.scale+1e-5,maxY=1.18*r.height+1e-5,minY=-.16*r.scale-1e-5,sky=n.zone==='sky';
 return vertices.every(v=>Math.hypot(v[0]-n.x,v[2]-n.z)<=maxRadius&&(!sky?v[1]-base>=minY&&v[1]-base<=maxY:Math.abs(v[1]-base)<=maxRadius))&&
   sphereVertices.every(v=>{const rad=Math.hypot(...v);return rad>=12-1e-5&&rad<=34.1+1e-5});
}
const geomCache=new Map();
function nativePrimitive(type,low){
 const factories={
  prism:()=>new T.CylinderGeometry(1,1,1,6),stem:()=>new T.CylinderGeometry(.68,1,1,low?5:7),
  gem:()=>new T.OctahedronGeometry(1,0),cap:()=>new T.SphereGeometry(1,low?12:16,low?6:8,0,Math.PI*2,0,Math.PI/2),
  sphere:()=>new T.SphereGeometry(1,low?8:11,low?6:8)
 };
 const f=factories[type];if(!f)return null;
 const key=type+'|'+low;if(geomCache.has(key))return geomCache.get(key);
 const g=f(),p=g.attributes.position,a=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);
 const indices=g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i);
 g.dispose();const o={vertices:a,indices};geomCache.set(key,o);return o;
}
// Same matrix as objects-mosaic's actual completed instance, including legacy
// lean, opening, state/growth and sky displacement. New primaries normally
// do not have bloom/band but preserving this calculation avoids a false gate.
export function completedM7X5RigidPartMatrix(n,r,base,part){
 const {st,angle,sky}=finalState(n,r),g=part.groundRing?1:st.growthScale,sway=new T.Quaternion().setFromAxisAngle(zAxis,part.groundRing?0:angle);
 const delta=Number.isInteger(part.band)&&st.bandDelta?st.bandDelta[part.band]:0,localScale=1+.40*C(delta??0,-.7,.7),bloom=part.bloom?st.open:1,extra=part.rain?st.spread*.7:0;
 const v=V(part.x,part.y-extra,part.z).multiplyScalar(g).applyQuaternion(sway);
 if(sky)v.x+=st.bend*.7;if(part.groundRing)v.set(0,part.y,0);
 const position=V(n.x+v.x,base+v.y,n.z+v.z);
 const scale=V(part.sx*g*bloom*localScale*(part.groundRing?1+st.glow*.3:1),part.sy*g*(part.bloom?.7+.3*bloom:1)*(part.groundRing?1+st.glow*.3:1),part.sz*g*bloom*localScale);
 const q=part.q?.isQuaternion?part.q.clone():new T.Quaternion().setFromEuler(new T.Euler(part.rx||0,part.ry||0,part.rz||0));
 return new T.Matrix4().compose(position,sway.multiply(q),scale);
}
const colorOf=p=>p.c?.isColor?[p.c.r,p.c.g,p.c.b]:null;
function component({key,ownerId,vertices,sphereVertices,indices,faceColors,solidEnds,cpuOnly=false,role,partIds=[]}){
 if(!validatedTriangles(vertices,indices,faceColors,sphereVertices,solidEnds))return null;
 return {valid:true,version:M7_X5_RENDER_VERSION,key,ownerId,role,vertices,sphereVertices,indices,faceKinds:faceColors.map(()=>role),faceColors,solidEnds,
  // Transport's existing regional color fields are not used for local faceColors.
  colors:{h:0,s:0,l:.7,conditional:null,surface:null},cpuOnly,partIds,stats:{triangles:indices.length/3},selectable:false,walkable:false};
}
/** Actual rigid descriptor triangles for CPU fallback. Keep native GPU
 * instanced meshes and their source owner; this projection never adds a pick. */
export function buildM7X5CpuRigidComponent(n,r,base,parts,matrix,low=false){
 const vertices=[],indices=[],faceColors=[],solidEnds=[],partIds=[];
 for(const p of parts){
  const native=nativePrimitive(p.type,low),col=colorOf(p);
  if(!native||!col||!p.partId)return null;
  const pose=completedM7X5RigidPartMatrix(n,r,base,p),o=vertices.length;
  for(const a of native.vertices)vertices.push(V(...a).applyMatrix4(pose).toArray().map(Math.fround));
  const before=indices.length;
  for(let i=0;i<native.indices.length;i+=3){const ids=native.indices.slice(i,i+3).map(k=>k+o);
   // Native sphere poles may contain coincident degenerate edges; WebGL has
   // no area there. Don't draw nonexistent CPU triangles.
   if(triArea(...ids.map(k=>vertices[k]))<=1e-12)continue;
   indices.push(...ids);faceColors.push(col);
  }
  if(indices.length===before)return null;solidEnds.push(indices.length);partIds.push(p.partId);
 }
 const sphereVertices=toSphere(vertices,matrix);
 if(!finiteLocalBudget(vertices,sphereVertices,n,base,r))return null;
 return component({key:n.id+'|x5-cpu-rigid',ownerId:n.id,vertices,sphereVertices,indices,faceColors,solidEnds,cpuOnly:true,role:'x5-local-rigid',partIds});
}
export function buildM7X5IndexedComponent(n,r,base,mesh,matrix){
 if(mesh?.ownerId!==n.id||!mesh.key)return null;
 const raw=triples(mesh.vertices),rgb=triples(mesh.colors);if(!raw||!rgb||rgb.length!==raw.length)return null;
 const indices=Array.from(mesh.indices??[]),solidEnds=Array.from(mesh.solidEnds??[]),pose=completedPose(n,r,base);
 const vertices=raw.map(v=>pose.v(v).toArray().map(Math.fround)),sphereVertices=toSphere(vertices,matrix);
 if(!finiteLocalBudget(vertices,sphereVertices,n,base,r))return null;
 const faceColors=[];for(let i=0;i<indices.length;i+=3){
  const a=rgb[indices[i]],b=rgb[indices[i+1]],c=rgb[indices[i+2]];
  if(!a||!b||!c)return null;faceColors.push(a.map((x,k)=>(x+b[k]+c[k])/3));
 }
 return component({key:n.id+'|x5-indexed|'+mesh.key,ownerId:n.id,vertices,sphereVertices,indices,faceColors,solidEnds,cpuOnly:false,role:'x5-local-indexed'});
}
// R2b admission is atomic. Build all actual final transformed triangles
// before the native owner is replaced. One joined transport shares the
// same indexed triangles between WebGL and CPU; no subset can slip through.
export function buildM7R2BTransport(n,r,base,plan,matrix){
 if(!['complete','complete-with-pending'].includes(plan?.r2LayerTransition?.status)||!matrix)return null;
 const root=buildM7X5CpuRigidComponent(n,r,base,plan.parts,matrix,false);
 if(!root||plan.parts.length!==1||!plan.indexedMeshes?.length)return null;
 const indexed=plan.indexedMeshes.map(m=>buildM7X5IndexedComponent(n,r,base,m,matrix));
 if(indexed.some(v=>!v))return null;
 // The ideal owner pose is an invertible similarity. Quantify the actual
 // Float32 transport error in that frame and reject any lost layer gap or
 // mismatched support plane. Both display spaces are checked.
 const pose=completedPose(n,r,base),invQ=pose.q.clone().invert(),invM=matrix.clone().invert();
 if(!(pose.st.growthScale>0))return null;
 const unpose=(v,sphere)=>{const p=V(...v);if(sphere)p.applyMatrix4(invM);return p.sub(pose.offset).applyQuaternion(invQ).divideScalar(pose.st.growthScale).toArray();};
 const postAudit={};
 for(const sphere of [false,true]){
  const key=sphere?'sphereVertices':'vertices',rows=[root,...indexed].map(c=>c[key].map(p=>unpose(p,sphere)));
  const yspan=v=>[Math.min(...v.map(p=>p[1])),Math.max(...v.map(p=>p[1]))];
  const spans=rows.map(yspan),minGap=Math.min(...Array.from({length:(spans.length-1)/2},(_,i)=>spans[i*2+2][0]-spans[i*2][1]));
  let maxSeam=0,maxVertexError=0;
  for(let i=0;i<spans.length-1;i++)maxSeam=Math.max(maxSeam,Math.abs(spans[i][1]-spans[i+1][0]));
  for(let i=0;i<indexed.length;i++)for(let j=0;j<rows[i+1].length;j++)maxVertexError=Math.max(maxVertexError,Math.hypot(...rows[i+1][j].map((v,k)=>v-plan.indexedMeshes[i].vertices[j*3+k])));
  const minSupportGap=Math.min(...spans.slice(1).map(v=>v[1]-v[0]));
  const eps=Math.max(2e-5,4*maxVertexError);
  if(!(minGap>eps&&minSupportGap>eps&&maxSeam<=eps&&maxVertexError<2e-5))return null;
  postAudit[sphere?'sphere':'flat']={minGap,minSupportGap,maxSeam,maxVertexError,epsilon:eps};
 }
 const vertices=[],sphereVertices=[],indices=[],faceColors=[],solidEnds=[];
 for(const c of indexed){
  const o=vertices.length,oi=indices.length;
  vertices.push(...c.vertices);sphereVertices.push(...c.sphereVertices);indices.push(...c.indices.map(i=>i+o));faceColors.push(...c.faceColors);solidEnds.push(...c.solidEnds.map(i=>i+oi));
 }
 const merged=component({key:n.id+'|r2b-shelf-assembly',ownerId:n.id,vertices,sphereVertices,indices,faceColors,solidEnds,role:'x5-local-indexed',partIds:plan.indexedMeshes.map(m=>m.key)});
 if(!merged)return null;
 const keys=new Set([...root.partIds,...merged.partIds]);
 if(!plan.structureWitnesses?.length||!plan.structureWitnesses.every(w=>w.valid&&w.partIds?.length&&w.partIds.every(id=>keys.has(id))))return null;
 return {root,merged,meshCount:indexed.length,keys:[...keys],postAudit};
}
// This helper is also used by historical CPU previews. An old world has an
// exact unchanged path: no extra plan, geometry, or observer computation.
export function summarizeM7R2BTransitions(rows){
 const out={eligible:0,pending:0,complete:0,completeWithPending:0,unsupported:0,none:0};
 for(const row of rows){const t=row?.r2LayerTransition;if(t?.version!==M7_R2B_LAYER_VERSION)continue;out.eligible++;
  if(t.status==='complete-with-pending')out.completeWithPending++;else if(Object.hasOwn(out,t.status)&&t.status!=='eligible')out[t.status]++;else out.unsupported++;
 }return out;
}
export function summarizeM7R1Transitions(rows){
 const out={eligible:0,pending:0,complete:0,completeWithPending:0,unsupported:0,none:0};
 for(const row of rows){
  const t=row?.r1LocalTransition;
  if(t?.version!==M7_R1_LOCAL_REPAIR_VERSION)continue;
  out.eligible++;
  if(t.status==='complete-with-pending')out.completeWithPending++;
  else if(Object.hasOwn(out,t.status)&&t.status!=='eligible')out[t.status]++;
  else out.unsupported++;
 }
 return out;
}
export function buildM7X5RenderPlan(world,terrain,style='garden',{includeRegional=true}={}){
 if(world?.m7X5Version!==M7_X5_VERSION)return buildM7SheetPlan(world,terrain);
 const empty={version:M7_SHEETS_VERSION,components:[],rejected:[],stats:{}};
 const x3=includeRegional?(buildM7SheetPlan(world,terrain)??empty):empty;
 const region=includeRegional?(buildM7X5RegionPlan(world,terrain,x3)??{components:[],rejected:[]}):{components:[],rejected:[]};
 const components=[...x3.components,...region.components],rejected=[...x3.rejected,...region.rejected],cpuReplacedPartIds=new Map(),localWitnesses=[],kindOwners=new Map();
 const record=(kind,owner)=>{if(!kind)return;if(!kindOwners.has(kind))kindOwners.set(kind,new Set());kindOwners.get(kind).add(owner);};
 for(const c of x3.components){const a=c.centerline?.angles??[];record(a[0]<45&&a.at(-1)>=70?'tower':'folded-layer',c.ownerId);}
 for(const c of region.components)record(c.geometryKind,c.ownerId);
 const matrix=worldriumLayout(world,terrain,null).transforms;
 const low=world.nodes.filter(n=>n.valid===true&&!n.notComparable&&n.zone).length>64,abstract=style==='abstract';
 for(const n of world.nodes){
  const r=visualRecipe(n);if(!r?.m7x5?.valid||!n.valid||n.notComparable)continue;
  const base=n.zone==='sky'?n.y:terrain.userData.heightAt(n.x,n.z),m=matrix.get(n.id);
  if(!finite(base)||!m){rejected.push({valid:false,ownerId:n.id,reason:'x5-local-placement-unavailable'});continue;}
  const plan=planMosaicObject(n,r,abstract,terrain);
  const parts=plan?.parts??[];
  // Local planner declares true X5 structural primaries; never substitute
  // legacy marks solely because they share a gem or cap primitive.
  const primary=parts.filter(p=>p.x5Structural===true);
  const atomic=plan?.r2Transport??null;
  if(atomic){
   components.push(atomic.root,atomic.merged);cpuReplacedPartIds.set(n.id,new Set(atomic.root.partIds));
  }else if(primary.length){
   const rigid=buildM7X5CpuRigidComponent(n,r,base,primary,m,low);
   if(rigid){components.push(rigid);cpuReplacedPartIds.set(n.id,new Set(rigid.partIds));}
   else rejected.push({valid:false,ownerId:n.id,reason:'x5-rigid-cpu-final-geometry-unproved'});
  }
  let meshAccepted=atomic?.meshCount??0;const acceptedKeys=new Set(atomic?.keys??cpuReplacedPartIds.get(n.id)??[]);
  for(const mesh of atomic?[]:plan?.indexedMeshes??[]){
   const result=buildM7X5IndexedComponent(n,r,base,mesh,m);
   if(result){components.push(result);meshAccepted++;acceptedKeys.add(mesh.key);}
   else rejected.push({valid:false,ownerId:n.id,reason:'x5-indexed-final-geometry-unproved',key:mesh?.key??null});
  }
  const accepted=(plan?.structureWitnesses??[]).filter(w=>w.valid&&w.partIds?.length&&w.partIds.every(id=>acceptedKeys.has(id)));
  for(const w of accepted)record(w.kind,n.id);
  if(plan?.m7x5Fallback&&plan.m7x5Fallback!=='no-supported-new-structure')rejected.push({valid:false,ownerId:n.id,role:'x5-local',reason:plan.m7x5Fallback});
  const acceptedKinds=accepted.map(w=>w.kind);
  let r1Ledger=r.m7x5.repairVersion===M7_R1_LOCAL_REPAIR_VERSION?plan?.r1LocalTransition??{version:M7_R1_LOCAL_REPAIR_VERSION,status:'unsupported',reason:'missing-corrective-plan-ledger'}:null;
  if(r1Ledger&&r1Ledger.provedKinds?.some(k=>!acceptedKinds.includes(k)))r1Ledger={...r1Ledger,status:'unsupported',reason:'renderer-structural-witness-incomplete',acceptedKinds};
  localWitnesses.push({ownerId:n.id,acceptedStructures:acceptedKinds,structures:plan?.structureWitnesses??[],primaryParts:primary.length,cpuPrimitiveAccepted:cpuReplacedPartIds.has(n.id),indexedAccepted:meshAccepted,indexedRequested:plan?.indexedMeshes?.length??0,fallback:plan?.m7x5Fallback??null,
   ...(r1Ledger?{r1LocalTransition:r1Ledger}:{}),...(plan?.r2LayerTransition?{r2LayerTransition:plan.r2LayerTransition}:{}),...(plan?.r3WallTransition?{r3WallTransition:plan.r3WallTransition}:{})});
 }
 return {version:M7_SHEETS_VERSION,x5Version:M7_X5_RENDER_VERSION,components,rejected,cpuReplacedPartIds,localWitnesses,
  stats:{kinds:Object.fromEntries([...kindOwners].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,v.size])),structureOwners:new Set([...kindOwners.values()].flatMap(v=>[...v])).size,originalX3:x3.components.length,newRegional:region.components.length,localRigid:components.filter(c=>c.cpuOnly).length,localIndexed:components.filter(c=>c.role==='x5-local-indexed').length,renderable:components.length,rejected:rejected.length,
   ...(['b','c','r3'].includes(world.m7R2Stage)?{r2LayerTransitions:summarizeM7R2BTransitions(localWitnesses)}:{}),
   ...(world.m7R2Stage==='r3'?{r3WallTransitions:localWitnesses.reduce((a,w)=>{const k=w.r3WallTransition?.status??'none';a[k]=(a[k]??0)+1;return a;},{complete:0,unsupported:0,pending:0,none:0})}:{}),
   ...(world.nodes.some(n=>visualRecipe(n)?.m7x5?.repairVersion===M7_R1_LOCAL_REPAIR_VERSION)?{r1Transitions:summarizeM7R1Transitions(localWitnesses)}:{})}};
}
// CPU only: old glyph must not re-fill a proved opening or draw a second
// copy over the actual depth-projected primary triangles.
export function filterM7X5CpuPlan(plan,ownerId,sheetPlan){
 const ids=sheetPlan?.cpuReplacedPartIds?.get?.(ownerId);
 if(!ids?.size||!plan?.parts)return plan;
 return {...plan,parts:plan.parts.filter(p=>!ids.has(p.partId))};
}
