// M7 X3 shared display geometry, no picking, no height/collision modifications.
import * as THREE from './vendor/three.module.min.js';
import {M7_SHEETS_VERSION,M7_SHEETS_RULES} from './m7-terrain-sheets-plan.mjs';
const R=M7_SHEETS_RULES,finite=Number.isFinite,C=(x,a,b)=>Math.max(a,Math.min(b,x));
const caches=new WeakMap(),V=v=>new THREE.Vector3(...v);
function geometryView(c,sphere){
 let row=caches.get(c);if(!row){row={};caches.set(c,row)}const key=sphere?'sphere':'flat';if(row[key])return row[key];
 const vertices=(sphere?c.sphereVertices:c.vertices).map(V),tris=[],box=new THREE.Box3().setFromPoints(vertices);
 for(let i=0;i<c.indices.length;i+=3){const a=vertices[c.indices[i]],b=vertices[c.indices[i+1]],d=vertices[c.indices[i+2]];tris.push(new THREE.Triangle(a,b,d));}
 return row[key]={vertices,tris,box};
}
function insideSolid(point,triangles){
 // Generic non-axis direction, hit dedup for shared triangulated edges.
 const ray=new THREE.Ray(point,new THREE.Vector3(.431,.778,.459).normalize()),tmp=new THREE.Vector3(),hits=[];
 for(const t of triangles){const p=ray.intersectTriangle(t.a,t.b,t.c,false,tmp);if(p){const d=p.distanceTo(point);if(d>1e-8)hits.push(d);}}
 hits.sort((a,b)=>a-b);let n=0,last=-Infinity;for(const h of hits)if(h-last>1e-7){n++;last=h}return n%2===1;
}
/** Actual camera, post movement, both renderers. C is a visual protection
 * radius, not a collision radius or a new walk method. Whole component omitted. */
export function visibleM7Component(component,camera,sphere=false,phase=1){
 if(!(phase>=1))return {visible:false,reason:'completed-window-not-revealed'};
 const p=camera?.position,near=camera?.near;
 if(!p||![p.x,p.y,p.z,near].every(finite)||near<=0)return {visible:false,reason:'unavailable-camera'};
 // CPU rigid triangles mirror the normal GPU local object. Do not apply the
 // regional near-camera removal to an already selectable original owner.
 if(component.cpuOnly===true)return {visible:true,reason:null};
 const g=geometryView(component,sphere),clearance=Math.max(R.nearClearance,3*near);
 if(g.box.distanceToPoint(p)>=clearance)return {visible:true,reason:null,minClearance:clearance};
 let distance=Infinity;const closest=new THREE.Vector3();
 for(const t of g.tris){t.closestPointToPoint(p,closest);distance=Math.min(distance,closest.distanceTo(p));}
 if(distance<clearance)return {visible:false,reason:'near-camera-protection',distance,clearance};
 if(g.box.containsPoint(p)){let start=0;for(const end of component.solidEnds??[component.indices.length]){if(insideSolid(p,g.tris.slice(start/3,end/3)))return {visible:false,reason:'inside-display-solid'};start=end;}}
 return {visible:true,reason:null,distance,clearance};
}
export function m7VisibleSheets(plan,camera,sphere=false,phase=1){
 if(plan?.version!==M7_SHEETS_VERSION)return {components:[],stats:{renderable:0,shown:0,nearHidden:0,incomplete:0}};
 const components=[],stats={renderable:plan.components.length,shown:0,nearHidden:0,incomplete:0};
 for(const c of plan.components){const state=visibleM7Component(c,camera,sphere,phase);if(state.visible){components.push(c);stats.shown++;}else if(state.reason==='completed-window-not-revealed')stats.incomplete++;else stats.nearHidden++;}
 return {components,stats};
}
// Shared pigment values; GPU uses vertex colors and scene lighting, CPU adds a
// fixed normal approximation. Within-TV drives only surface contrast.
export function m7FaceColor(c,k,style='garden'){
 if(c.faceColors?.[k])return new THREE.Color().setRGB(...c.faceColors[k]);
 const role=c.faceKinds[k],w=c.colors,base=w.l;
 const offset=role==='panel-top'?.07:role==='panel-bottom'?-.15:role==='collar'?.035:role==='terminal'?.02:role==='base'?-.10:role==='cap'?-.02:-.075;
 const contrast=w.surface?.contrast??0,pattern=role==='base'?0:(Math.floor(k/2)%2===0?-1:1)*contrast;
 const s=C(w.s+(style==='abstract'?.04:0),0,.85),l=C(base+offset+pattern,.18,.92);
 return new THREE.Color().setHSL(w.h,s,l,THREE.SRGBColorSpace);
}
export function buildM7SheetLayer(plan,style='garden',sphereMode='off'){
 const layer=new THREE.Group();layer.name='M7 folded terrain • visual only';
 const sphere=sphereMode!=='off',meshByKey=new Map();
 for(const c of plan?.components??[]){
  if(c.cpuOnly===true)continue; // its native GPU owner mesh is already present
  const g=geometryView(c,sphere),positions=[],colors=[];
  for(let k=0;k<g.tris.length;k++){const t=g.tris[k],col=m7FaceColor(c,k,style);for(const p of [t.a,t.b,t.c]){positions.push(...p.toArray());colors.push(col.r,col.g,col.b);}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();geo.computeBoundingSphere();
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,emissive:new THREE.Color('#b9b09b'),emissiveIntensity:.10,fog:!sphere,transparent:sphereMode==='outside',opacity:sphereMode==='outside'?.92:1,depthWrite:true});
  const mesh=new THREE.Mesh(geo,mat);mesh.name=c.key;mesh.userData={selectable:false,walkable:false,role:c.role??'presentation-only-sheet',sheetKey:c.key,ownerId:c.ownerId};mesh.raycast=()=>{};layer.add(mesh);meshByKey.set(c.key,mesh);
 }
 layer.userData={role:'M7 visual-only folded terrain',update:(camera,phase)=>{
  const state=m7VisibleSheets(plan,camera,sphere,phase),keys=new Set(state.components.map(c=>c.key));
  for(const [key,mesh] of meshByKey)mesh.visible=keys.has(key);return state.stats;
 },dispose:()=>{for(const m of meshByKey.values()){m.geometry.dispose();m.material.dispose();}}};
 return layer;
}
function cellsOfComponent(c,sphere,style){
 const g=geometryView(c,sphere),light=new THREE.Vector3(-.4,.84,.3).normalize(),normal=new THREE.Vector3();
 return g.tris.map((t,k)=>{
  const p=[t.a,t.b,t.c],mid=t.getMidpoint(new THREE.Vector3()),col=m7FaceColor(c,k,style);
  t.getNormal(normal);col.multiplyScalar(.82+.25*Math.abs(normal.dot(light)));
  const ys=p.slice().sort((a,b)=>a.y-b.y);
  return {p,mid,c:col,low:ys[0],high:ys[2],lowColor:col.clone(),highColor:col.clone(),shore:null,lines:[],visualOnly:true,sheetKey:c.key};
 });
}
/** Paper terrain painter sorts these with original land by actual camera
 * depth; original cells and landing rays remain unchanged. */
export function createM7SheetCpuMerge(){
 let lastBase=null,lastPlan=null,lastStyle=null,lastSphere=null,lastKeys=null,lastCells=null,byKey=new Map();
 return {merge(base,plan,camera,phase,sphere,style){
  if(plan?.version!==M7_SHEETS_VERSION)return {cells:base,stats:{renderable:0,shown:0,nearHidden:0,incomplete:0}};
  const state=m7VisibleSheets(plan,camera,sphere,phase);
  // X5 can contain many native triangles. A conservative camera frustum
  // rejects only entire out-of-view X5 bounding boxes, never a quota or
  // selected family. Earlier X3-only renderer is untouched.
  let visible=state.components;
  if(plan.x5Version&&camera?.projectionMatrix&&camera?.matrixWorldInverse){
   const f=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   visible=visible.filter(c=>!c.role?.startsWith('x5-')||f.intersectsBox(geometryView(c,sphere).box));
   state.stats.outOfView=state.components.length-visible.length;
  }
  const keys=visible.map(c=>c.key).join('\n');
  if(lastBase!==base||lastPlan!==plan||lastStyle!==style||lastSphere!==sphere){lastBase=base;lastPlan=plan;lastStyle=style;lastSphere=sphere;lastKeys=null;byKey=new Map();}
  if(lastKeys!==keys){lastKeys=keys;const extra=[];for(const c of visible){if(!byKey.has(c.key))byKey.set(c.key,cellsOfComponent(c,sphere,style));extra.push(...byKey.get(c.key));}lastCells=extra.length?[...base,...extra]:base;}
  return {cells:lastCells,stats:state.stats};
 }};
}
