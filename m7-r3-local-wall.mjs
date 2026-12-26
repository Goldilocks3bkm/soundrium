// R3 detached display adapter. R2b support and slots remain authoritative.
import {compileM7R2BLocalProjection,planM7R2BLocalObject,M7_R2B_LAYER_VERSION} from './m7-r2b-local-layer.mjs';
import {deriveDirectionSequence,DIRECTION_SEQUENCE_VERSION} from './m7-direction-sequence-v1.mjs';
import {actualBounds,completeLocalPose,localBudget,actualRigidVertices} from './m7-x5-local-mesh.mjs';
export const M7_R3_WALL_VERSION='soundrium.m7-r3.vertical-weave.v1';
const MAX_TRIANGLES_PER_WEB=224; // bounded by 28 stations (6-point fold + two input polygons), not recording-dependent
const EPS=1e-9,F=Number.isFinite,unit=x=>F(x)&&x>=0&&x<=1;
const near=(a,b,t=1e-8)=>Math.abs(a-b)<=t;
export function compileM7R3LocalProjection(n,r){
 const base=r?.m7x5?.r2LayerVersion===M7_R2B_LAYER_VERSION?r.m7x5:compileM7R2BLocalProjection(n,r);
 return {...base,r3WallVersion:M7_R3_WALL_VERSION,directionSequence:r?.m7?.valid&&r.m7.kind==='layer'?deriveDirectionSequence(n):null};
}
const ledger=(status,reason,extra={})=>({version:M7_R3_WALL_VERSION,status,reason,...extra});
const xyz=m=>Array.from({length:m.vertices.length/3},(_,i)=>m.vertices.slice(i*3,i*3+3));
const bounds2=m=>{const a=xyz(m);return {minY:Math.min(...a.map(p=>p[1])),maxY:Math.max(...a.map(p=>p[1])),minX:Math.min(...a.map(p=>p[0])),maxX:Math.max(...a.map(p=>p[0]))};};
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const hull=points=>{
 const a=[...new Map(points.map(p=>[p.join(','),p])).values()].sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
 const chain=p=>{const s=[];for(const x of p){while(s.length&&s.length>=2&&cross(s.at(-2),s.at(-1),x)<=0)s.pop();s.push(x);}return s.slice(0,-1);};
 return [...chain(a),...chain(a.slice().reverse())];
};
function section(p,x){
 const z=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if(x<Math.min(a[0],b[0])-EPS||x>Math.max(a[0],b[0])+EPS)continue;
  if(near(a[0],b[0],EPS)){z.push(a[1],b[1]);continue;}
  z.push(a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0]))));
 }
 return [Math.min(...z),Math.max(...z)];
}
const sub=(a,b)=>a.map((x,i)=>x-b[i]),cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export function r3SolidWitness(mesh,vertices=xyz(mesh)){
 const edges=new Map();let volume=0,minArea=Infinity;
 const origin=vertices[0];for(let i=0;i<mesh.indices.length;i+=3){
  const tri=mesh.indices.slice(i,i+3);if(new Set(tri).size!==3||tri.some(k=>!Number.isInteger(k)||k<0||k>=vertices.length))return null;
  const [a,b,c]=tri.map(j=>vertices[j]),area=Math.hypot(...cross3(sub(b,a),sub(c,a)))/2;
  if(!(area>1e-12))return null;minArea=Math.min(minArea,area);volume+=dot(sub(a,origin),cross3(sub(b,origin),sub(c,origin)))/6;
  for(let k=0;k<3;k++){const x=tri[k],y=tri[(k+1)%3],key=x<y?x+':'+y:y+':'+x,w=edges.get(key)??[0,0];w[0]++;w[1]+=x<y?1:-1;edges.set(key,w);}
 }
 return [...edges.values()].every(([n,s])=>n===2&&s===0)&&Math.abs(volume)>1e-12?{volume,triangles:mesh.indices.length/3,minArea}:null;
}
const lerp=(a,b,u)=>a+(b-a)*u;
// Intersect exact convex footprints. A new web lives only where its old
// supporting shelf and supported shelf both have actual material.
function intersection(a,b){
 let out=a;
 for(let i=0;i<b.length;i++){
  const p=b[i],q=b[(i+1)%b.length],input=out;out=[];
  if(!input.length)break;
  for(let j=0;j<input.length;j++){
   const x=input[j],y=input[(j+1)%input.length],dx=cross(p,q,x),dy=cross(p,q,y),ix=dx>=-EPS,iy=dy>=-EPS;
   if(ix)out.push(x);if(ix!==iy){const t=dx/(dx-dy);out.push([lerp(x[0],y[0],t),lerp(x[1],y[1],t)]);}
  }
 }
 return hull(out);
}
const footprint=m=>hull(xyz(m).map(([x,y,z])=>[x,z]));
function weave(mesh,common,obs){
 const b=bounds2(mesh),oldPoly=footprint(mesh);
 if(common.length<3||!(b.maxY>b.minY))return null;
 const ratio=obs.sameDirectionRatio,L=obs.longestRun/obs.activeSteps,cov=obs.activeAdjacencies/(obs.support.expectedPairs-1);
 if(!unit(L)||!unit(cov)||!unit(ratio))return null;
 const fold=1-(ratio+L)/2,zig=[-1,.8,-.8,.8,-.8,1];
 // Expand within the common convex footprint as actual adjacent coverage
 // increases. Retain old post's central support region without changing its
 // y interval. No vertical object is added, and no slot count changes.
 const minX=lerp(b.minX,Math.min(...common.map(p=>p[0])),cov),maxX=lerp(b.maxX,Math.max(...common.map(p=>p[0])),cov),span=maxX-minX;
 const xs=[minX,maxX,...common.map(p=>p[0]),...oldPoly.map(p=>p[0]),...Array.from({length:6},(_,i)=>minX+span*i/5)]
 .filter(x=>x>=minX-EPS&&x<=maxX+EPS).map(x=>Math.max(minX,Math.min(maxX,x))).sort((a,b)=>a-b).filter((x,i,a)=>i===0||x-a[i-1]>EPS);
 const rows=[],vertices=[],indices=[],colors=[],col=mesh.colors.slice(0,3);
 const vertex=(x,y,z)=>{const id=vertices.length/3;vertices.push(x,y,z);colors.push(...col);return id;};
 for(const x of xs){
  const [lo,hi]=section(common,x),u=(x-minX)/span,w=Math.max(0,hi-lo);
  if(![lo,hi].every(F))return null;
  const k=Math.min(4,Math.floor(u*5)),v=lerp(zig[k],zig[k+1],u*5-k);
  const thick=.08*w*cov,center=(lo+hi)/2+(w-thick)/2*lerp(2*u-1,v,fold);
  let zmin=center-thick/2,zmax=center+thick/2;
  if(x>=b.minX-EPS&&x<=b.maxX+EPS){const [a,z]=section(oldPoly,x);if(F(a)&&F(z)){
   zmin=Math.min(lerp(a,zmin,cov),a);zmax=Math.max(lerp(z,zmax,cov),z);
  }}
  // At a partially expanded endpoint the thickness grows continuously from
  // zero at the old post tip; at a full common-footprint tip it is zero.
  const width=Math.max(0,zmax-zmin),a=vertex(x,b.minY,zmin),d=vertex(x,b.maxY,zmin);
  rows.push(width<=EPS?{a,b:a,c:d,d}:{a,b:vertex(x,b.minY,zmax),c:vertex(x,b.maxY,zmax),d});
 }
 const tri=(a,b,c)=>{if(new Set([a,b,c]).size===3)indices.push(a,b,c);};
 const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d);};
 for(let i=0;i<rows.length-1;i++){const a=rows[i],b=rows[i+1];quad(a.a,a.b,b.b,b.a);quad(a.d,b.d,b.c,a.c);quad(a.a,b.a,b.d,a.d);quad(a.b,a.c,b.c,b.b);}
 const a=rows[0],z=rows.at(-1);quad(a.a,a.d,a.c,a.b);quad(z.a,z.b,z.c,z.d);
 const candidate={...mesh,vertices,colors,indices,solidEnds:[indices.length],r3Fold:fold,r3Coverage:cov};
 if(indices.length/3>MAX_TRIANGLES_PER_WEB)return null;
 let witness=r3SolidWitness(candidate);if(!witness)return null;
 if(witness.volume<0){for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];witness=r3SolidWitness(candidate);}
 if(!witness||witness.volume<=0)return null;
 const oldWitness=r3SolidWitness(mesh);if(!oldWitness)return null;
 // Every vertex stays inside the common footprint. Its convexity then
 // proves every actual triangle also stays inside both supporting faces.
 if(xyz(candidate).some(([x,y,z])=>common.some((p,i)=>cross(p,common[(i+1)%common.length],[x,z])< -1e-8)))return null;
 return {candidate,witness:{...witness,oldVolume:oldWitness.volume,volumeRatio:witness.volume/oldWitness.volume,oldSpan:b.maxX-b.minX,span,fold,coverage:cov}};
}
const size=b=>[b.radius,b.maxY-b.minY];
const closeBounds=(a,b)=>a&&b&&size(a).every((v,i)=>near(v,size(b)[i],1e-7))&&near(a.minY,b.minY,1e-7);
export function planM7R3LocalObject(n,r,abstract=false,previous,providedPrior=null){
 const prior=providedPrior??planM7R2BLocalObject(n,r,abstract,previous),m=r?.m7x5,obs=m?.directionSequence;
 if(m?.r3WallVersion!==M7_R3_WALL_VERSION)return prior;
 const fail=(status,reason)=>({...prior,r3WallTransition:ledger(status,reason)});
 if(!obs||obs.version!==DIRECTION_SEQUENCE_VERSION||!obs.valid||!obs.supportComplete||obs.support?.sourceId!==n.id)return fail('none',obs?.reason??'direction-unsupported');
 if(prior.r2LayerTransition?.version!==M7_R2B_LAYER_VERSION||!['complete','complete-with-pending'].includes(prior.r2LayerTransition.status))return fail('none','no-complete-r2b-support');
 const meshes=prior.indexedMeshes,rows=prior.topology.slotsGeometry.slice(1),result=[],walls=[];
 let lower=hull(actualRigidVertices(prior.parts[0]).map(([x,y,z])=>[x,z]));
 for(let i=0;i<rows.length;i++){
  const row=rows[i],slab=meshes.find(q=>q.key===row.slabId),post=meshes.find(q=>q.key===row.supportId);
  if(!slab||!post||[slab,post].some(q=>q.ownerId!==n.id))return fail('unsupported','r2b-owner-or-post-unavailable');
  const upper=footprint(slab),common=intersection(lower,upper);
  const woven=weave(post,common,obs);if(!woven)return fail('unsupported','wall-cross-section-unproved');
  result.push(woven.candidate,slab);walls.push({key:post.key,...woven.witness});
  lower=upper;
 }
 if(!walls.length)return fail('pending','no-supported-wall');
 const local=actualBounds(prior.parts,result),old=actualBounds(prior.parts,meshes),pose=completeLocalPose(n,r),final=actualBounds(prior.parts,result,pose),oldFinal=actualBounds(prior.parts,meshes,pose);
 if(!closeBounds(local,old)||!closeBounds(final,oldFinal)||!localBudget(local,r.scale,r.height)||!localBudget(final,r.scale,r.height))return fail('unsupported','r2b-extent-mismatch');
 const contact=prior.structureWitnesses?.find(w=>w.kind==='alternating-layer-shelf')?.metrics?.contacts;
 if(!Array.isArray(contact)||contact.length!==rows.length*2)return fail('unsupported','missing-r2b-support-witness');
 return {...prior,indexedMeshes:result,structureWitnesses:[...prior.structureWitnesses.map(w=>w.kind==='alternating-layer-shelf'?{...w,metrics:{...w.metrics,triangles:result.reduce((s,m)=>s+m.indices.length/3,0),bounds:local,finalBounds:final,supportShape:'r3-vertical-web'}}:w),{kind:'vertical-woven-wall',valid:true,reason:null,partIds:prior.primaryPartIds,metrics:{walls,contactPairs:contact,oldBounds:old,bounds:local,finalBounds:final}}],
  r3WallTransition:ledger('candidate',null,{walls:rows.length}),topology:{...prior.topology,r3WallVersion:M7_R3_WALL_VERSION},localX5:{...prior.localX5,bounds:local,finalBounds:final}};
}
