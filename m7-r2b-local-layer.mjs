// Detached R2b presentation. Only validated one-second X2 layer owners.
// No regional observations, source records, terrain positions or audio.
import {compileM7R1LocalProjection,planM7R1LocalObject} from './m7r1-local-plan.mjs';
import {actualRigidVertices,actualBounds,completeLocalPose,localBudget,M7_X5_INDEXED_VERSION} from './m7-x5-local-mesh.mjs';
export const M7_R2B_LAYER_VERSION='soundrium.m7-r2b.shelf.v1';
export function compileM7R2BLocalProjection(n,r){return {...compileM7R1LocalProjection(n,r),r2LayerVersion:M7_R2B_LAYER_VERSION};}
const F=Number.isFinite,identity={angle:0,growthScale:1,shiftX:0},EPS=1e-9;
const ledger=(status,reason,extra={})=>({version:M7_R2B_LAYER_VERSION,status,reason,...extra});
const height=b=>b.maxY-b.minY;
const close=(a,b)=>Math.abs(a-b)<=1e-8;
const extentRatio=(a,b)=>({height:height(a)/height(b),radius:a.radius/b.radius});
const fit=q=>Object.values(q).every(v=>F(v)&&Math.abs(v-1)<=.05+1e-10);
function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
function hull(points){
 const a=[...new Map(points.map(p=>[p.join(','),p])).values()].sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
 const chain=p=>{const s=[];for(const x of p){while(s.length>1&&cross(s.at(-2),s.at(-1),x)<=0)s.pop();s.push(x);}return s.slice(0,-1);};
 return [...chain(a),...chain(a.slice().reverse())];
}
function centerClearance(poly){
 return Math.min(...poly.map((p,i)=>{const q=poly[(i+1)%poly.length];return cross(p,q,[0,0])/Math.hypot(q[0]-p[0],q[1]-p[1]);}));
}
function xInterval(poly){return [Math.min(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[0]))];}
function overlap(a,b){const A=xInterval(a),B=xInterval(b);return Math.max(0,Math.min(A[1],B[1])-Math.max(A[0],B[0]))/Math.min(A[1]-A[0],B[1]-B[0]);}
// The longitudinal interval is exact. Convex bevels taper to the two radial
// tips. X2 yaw changes the signed cross-sectional skew, not the width writer.
// Side vertices lie within the original radial circle by construction.
function shelfProfile(rho,c,j,activation,part){
 const alt=(1-c)/2,f=1-.85*alt,b=rho/(2-f),u=Math.sqrt(activation);
 const x=(j%2?1:-1)*(rho-b)*u,half=b*u,L=x-half,R=x+half;
 const depth=Math.min(part.sz,.48*rho)*u,twist=Math.sin(part.ry??0);
 const vertices=[[L,0],[R,0]];
 for(const t of [.25,.75]){
  const vx=L+(R-L)*t,cap=Math.sqrt(Math.max(0,rho*rho-vx*vx))*.88;
  const z=Math.min(depth*.65,cap*.64),shift=twist*(t-.5)*Math.min(depth,cap*.5);
  vertices.push([vx,shift-z],[vx,shift+z]);
 }
 return {poly:hull(vertices),halfWidth:half,centerX:x,expectedOverlap:f,twist:part.ry??0};
}
function solid(poly,bottom,top,id,owner,color,ordinal){
 const n=poly.length,vertices=[],colors=[],indices=[];
 for(const y of [bottom,top])for(const [x,z] of poly){vertices.push(x,y,z);colors.push(color.r,color.g,color.b);}
 // CCW x/z polygon: normal of its ordered face points down.
 for(let i=1;i<n-1;i++){indices.push(0,i,i+1,n,n+i+1,n+i);}
 for(let i=0;i<n;i++){const k=(i+1)%n;indices.push(i,n+i,n+k,i,n+k,k);}
 return {version:M7_X5_INDEXED_VERSION,key:id,ownerId:owner,vertices,colors,indices,solidEnds:[indices.length],slotOrdinal:ordinal,selectable:false,walkable:false};
}
function geometryWitness(root,meshes,rows,c,pose,s,h,previous,pending=[]){
 const rb=actualBounds([root],[],identity),base=actualBounds(previous,[],identity),finalBase=actualBounds(previous,[],pose);
 if(!rb||!base||!finalBase)return {valid:false,reason:'missing-x2-extent'};
 const b=actualBounds([root],meshes,identity),final=actualBounds([root],meshes,pose);
 if(!localBudget(b,s,h)||!localBudget(final,s,h))return {valid:false,reason:'shelf-owner-budget'};
 const local=extentRatio(b,base),finalFit=extentRatio(final,finalBase);
 if(!fit(local)||!fit(finalFit)||!close(b.minY,base.minY)||(!pending.length?!close(b.maxY,base.maxY):Math.abs(b.maxY-base.maxY)>Math.max(1e-4*h,4e-5)))return {valid:false,reason:'shelf-extent-unproved',local,finalFit};
 // Reconstruct the actual x/z footprints and y intervals from indexed mesh
 // vertices. Disjoint shelf y intervals prohibit hidden slab intersections.
 const read=m=>{const points=[];let lo=Infinity,hi=-Infinity;
  for(let i=0;i<m.vertices.length;i+=3){const [x,y,z]=m.vertices.slice(i,i+3);points.push([x,z]);lo=Math.min(lo,y);hi=Math.max(hi,y);}
  return {points:hull(points),lo,hi};};
 const rootPoly=hull(actualRigidVertices(root).map(v=>[v[0],v[2]]));
 const f=1-.85*(1-c)/2,observed=[],gaps=[],contacts=[];
 let low={points:rootPoly,lo:rb.minY,hi:rb.maxY},lastId=root.partId;
 for(let i=0;i<rows.length;i++){
  const {slabId,supportId,activation}=rows[i],p=read(meshes.find(m=>m.key===slabId)),post=read(meshes.find(m=>m.key===supportId));
  const gap=p.lo-low.hi,rad=Math.max(...post.points.map(v=>Math.hypot(...v)));
  if(!(gap>EPS&&rad>EPS&&close(post.lo,low.hi)&&close(post.hi,p.lo)&&rad<centerClearance(low.points)&&rad<centerClearance(p.points)))return {valid:false,reason:'shelf-gap-or-contact-unproved',index:i};
  // Only consecutive faces meet; the central post is contained strictly in
  // both adjacent footprints. All remaining solids have disjoint interiors.
  gaps.push(gap);contacts.push([lastId,supportId],[supportId,slabId]);
  if(i>0&&activation===1&&rows[i-1].activation===1){const actual=overlap(low.points,p.points);if(!close(actual,f))return {valid:false,reason:'shelf-overlap-unproved',actual,f};observed.push(actual);}
  low=p;lastId=slabId;
 }
 return {valid:true,reason:null,local,finalFit,actualOverlap:observed,expectedOverlap:f,gaps,contacts,triangles:meshes.reduce((a,m)=>a+m.indices.length/3,0),slotCount:rows.length+1,bounds:b,finalBounds:final};
}
export function planM7R2BLocalObject(n,r,abstract=false,previous){
 const prior=planM7R1LocalObject(n,r,abstract,previous),m=r?.m7x5;
 if(!previous||m?.r2LayerVersion!==M7_R2B_LAYER_VERSION||!m.valid||m.kind!=='layer')return prior;
 const fallback=(status,reason)=>({...prior,r2LayerTransition:ledger(status,reason)});
 const c=m.writers?.correlation,slots=m.slots?.slots??[];
 if(c===null||!F(c))return fallback('none','relative-correlation-unavailable');
 if(c < -1||c>1||!r.m7?.valid||r.m7.kind!=='layer')return fallback('unsupported','invalid-x2-layer');
 const old=previous.parts.filter(p=>!p.mark),slabs=old.filter(p=>p.role==='layer-slab');
 if(slabs.length!==old.length||slabs.length!==slots.length||slots.length<2||slots[0].activation!==1)return fallback('unsupported','prior-layer-skeleton-unavailable');
 const root={...slabs[0],x5Structural:true,ownerId:n.id},rb=actualBounds([root],[],identity),base=actualBounds(old,[],identity);
 if(!base||!rb)return fallback('unsupported','prior-layer-extent-unavailable');
 const remaining=base.maxY-rb.maxY,total=slots.slice(1).reduce((a,s)=>a+s.activation,0),rho=base.radius;
 if(!(remaining>EPS&&total>0&&rho>0))return fallback('pending','no-supported-gap-yet');
 let low=rb.maxY,poly=hull(actualRigidVertices(root).map(v=>[v[0],v[2]]));
 const meshes=[],rows=[],pending=[];
 for(let i=1;i<slots.length;i++){
  const slot=slots[i],a=slot.activation,p=slabs[i],length=remaining*a/total,gap=length*(.054/.13),top=low+length,bottom=low+gap;
  const g=shelfProfile(rho,c,slot.ordinal,a,p),rad=Math.min(centerClearance(poly),centerClearance(g.poly),rho*.055)*.65;
  // Float32 world/sphere transforms cannot represent subpixel solids
  // arbitrarily close to rank birth. Keep the established shelves and report
  // the last partial slot pending instead of emitting degenerate triangles.
  const minDimension=Math.min(rad,gap,top-bottom);
  if(minDimension<2e-5&&a<1&&i===slots.length-1&&length<=Math.max(1e-4*r.height,4e-5)){pending.push({ordinal:slot.ordinal,activation:a,reason:'below-representable-solid'});break;}
  if(!(rad>EPS&&gap>EPS&&top>bottom))return fallback('pending','slot-support-not-established');
  const slabId='r2b-shelf-'+slot.ordinal,supportId='r2b-post-'+slot.ordinal;
  const postPoly=Array.from({length:8},(_,k)=>[rad*Math.cos(k*Math.PI/4),rad*Math.sin(k*Math.PI/4)]);
  meshes.push(solid(postPoly,low,bottom,supportId,n.id,p.c,slot.ordinal),solid(g.poly,bottom,top,slabId,n.id,p.c,slot.ordinal));
  rows.push({ordinal:slot.ordinal,activation:a,center:[g.centerX,(bottom+top)/2,0],halfWidth:g.halfWidth,halfHeight:(top-bottom)/2,twist:g.twist,slabId,supportId});
  low=top;poly=g.poly;
 }
 const witness=geometryWitness(root,meshes,rows,c,completeLocalPose(n,r),r.scale,r.height,old,pending);
 if(!witness.valid)return fallback('unsupported',witness.reason);
 const ids=[root.partId,...meshes.map(m=>m.key)];
 const {bounds,finalBounds}=witness;
 return {...previous,parts:[root],indexedMeshes:meshes,primaryPartIds:ids,topology:{...previous.topology,slotsGeometry:[previous.topology.slotsGeometry[0],...rows],connections:witness.contacts,newConnections:witness.contacts,localStructureVersion:M7_R2B_LAYER_VERSION},structureWitnesses:[{kind:'alternating-layer-shelf',valid:true,reason:null,partIds:ids,metrics:witness}],r1LocalTransition:prior.r1LocalTransition,r2LayerTransition:ledger(pending.length?'complete-with-pending':'complete',null,{slots:rows.length+1,scheduledSlots:slots.length,pendingSlots:pending}),localX5:{version:m.version,ruleVersion:m.ruleVersion,mode:'alternating-layer-shelf',transition:false,bounds,finalBounds,markLedger:{requested:previous.parts.length-old.length,drawn:0,unsupported:previous.parts.length-old.length},missingNewKind:false}};
}
