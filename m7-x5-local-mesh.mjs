// X5 local indexed solids and independent geometric witnesses. Numerical
// presentation only: no new acoustic records, source classification or audio.
import * as T from './vendor/three.module.min.js';
import {stateAt} from './scene-recipe-mosaic.mjs';
import {m6SkyState} from './m6-sky-objects.mjs';
import {M7_SHAPE_RULES as BASE} from './m7-silhouette.mjs';
export const M7_X5_INDEXED_VERSION='soundrium.x5-local-indexed.v0a';
const V=x=>new T.Vector3(...x),F=Number.isFinite,C=(x,a,b)=>Math.max(a,Math.min(b,x));
const deg=x=>x*180/Math.PI,Y=V([0,1,0]),Z=V([0,0,1]),TAU=2*Math.PI;
const min=(a,b)=>a<b?a:b;
const area=(a,b,c)=>V(b).sub(V(a)).cross(V(c).sub(V(a))).length()/2;
const pos=p=>V([p.x,p.y,p.z]);
const quat=p=>p.q??new T.Quaternion().setFromEuler(new T.Euler(p.rx??0,p.ry??0,p.rz??0));
const transform=(p,v)=>V(v).multiply(V([p.sx,p.sy,p.sz])).applyQuaternion(quat(p)).add(pos(p));
export function completeLocalPose(n,r){
 const st=m6SkyState(n,r,stateAt(r,1)),angle=(F(r?.m6?.lean)?C(r.m6.lean,-1,1)*.22:0)+st.bend*(n?.zone==='sky'?.26:.18);
 return {angle,growthScale:st.growthScale,shiftX:n?.zone==='sky'?st.bend*.7:0};
}
export function posePoint(v,pose){return V(v).multiplyScalar(pose.growthScale).applyAxisAngle(Z,pose.angle).add(V([pose.shiftX,0,0])).toArray();}
export function poseRigidPart(p,pose){
 const [x,y,z]=posePoint([p.x,p.y,p.z],pose),q=new T.Quaternion().setFromAxisAngle(Z,pose.angle).multiply(quat(p));
 return {...p,x,y,z,q,sx:p.sx*pose.growthScale,sy:p.sy*pose.growthScale,sz:p.sz*pose.growthScale,rx:undefined,ry:undefined,rz:undefined};
}
const factories={prism:()=>new T.CylinderGeometry(1,1,1,6),stem:low=>new T.CylinderGeometry(.68,1,1,low?5:7),gem:()=>new T.OctahedronGeometry(1,0),cap:low=>new T.SphereGeometry(1,low?12:16,low?6:8,0,TAU,0,Math.PI/2),sphere:low=>new T.SphereGeometry(1,low?8:11,low?6:8),rayglass:()=>new T.OctahedronGeometry(1,0),mistglass:low=>new T.SphereGeometry(1,low?8:12,6)};
function foldGeometry(){const vertices=[],index=[],cols=9,rows=5;for(let j=0;j<rows;j++){const t=j/(rows-1),w=.12+.88*Math.sin(Math.PI*t);for(let i=0;i<cols;i++){const u=i/(cols-1)*2-1;vertices.push(u*w,2*t-1,.12*(i%2===0?1:-1)*Math.sin(Math.PI*t)+.20*Math.sin(Math.PI*t));}}for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){const a=j*cols+i,b=a+cols;index.push(a,a+1,b,b,a+1,b+1);}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(index);return g}
factories.fold=foldGeometry;
const cache=new Map();
function primitive(type,low=false){const key=type+'|'+low;if(!factories[type])return null;if(!cache.has(key))cache.set(key,factories[type](low));return cache.get(key)}
export function actualRigidVertices(part){
 if(![part.x,part.y,part.z,part.sx,part.sy,part.sz].every(F)||min(part.sx,min(part.sy,part.sz))<=0)return null;
 const out=[];for(const low of [false,true]){const g=primitive(part.type,low);if(!g)return null;const a=g.attributes.position;
 for(let i=0;i<a.count;i++)out.push(transform(part,[a.getX(i),a.getY(i),a.getZ(i)]).toArray());}return out;
}
export function actualBounds(parts,indexed=[],pose={angle:0,growthScale:1,shiftX:0}){
 let radius=0,minY=Infinity,maxY=-Infinity,count=0;
 const see=v=>{if(!v.every(F))return false;count++;radius=Math.max(radius,Math.hypot(v[0],v[2]));minY=Math.min(minY,v[1]);maxY=Math.max(maxY,v[1]);return true;};
 for(const p of parts){const vs=actualRigidVertices(poseRigidPart(p,pose));if(!vs||!vs.every(see))return null;}
 for(const m of indexed){if(m.vertices.length%3)return null;for(let i=0;i<m.vertices.length;i+=3)if(!see(posePoint(m.vertices.slice(i,i+3),pose)))return null;}
 return count?{radius,minY,maxY,vertices:count}:null;
}
export function localBudget(bounds,s,h,{sky=false}={}){
 return !!bounds&&bounds.radius<=BASE.budgetRadius*s+1e-8&&bounds.maxY<=(sky?1.35*s:BASE.budgetHeight*h)+1e-8&&bounds.minY>=(sky?-1.35*s:-.16*s)-1e-8;
}
/** Indexed closed thin strip: stations [left bottom,right bottom,right top,left top].
 * Shared rails and endcaps; no glyph or convex-hull substitute. */
export function membraneMesh({points,activation,width,thickness,ownerId,key,color,slotOrdinal}){
 if(!(Array.isArray(points)&&points.length===3&&points.every(p=>p.length===3&&p.every(F))&&activation>0&&width>0&&thickness>0))return null;
 const vertices=[],indices=[],faceKinds=[],colors=[],factors=[.45,1,.85];
 for(let j=0;j<3;j++){
  const p=V(points[j]),a=V(points[Math.max(0,j-1)]),b=V(points[Math.min(2,j+1)]),d=b.sub(a),l=Math.hypot(d.x,d.z);
  if(l<1e-12)return null;
  const side=V([-d.z/l,0,d.x/l]).multiplyScalar(width*.5*factors[j]),up=V([0,thickness*.5,0]);
  for(const [ss,yy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){vertices.push(...p.clone().addScaledVector(side,ss).addScaledVector(up,yy).toArray());colors.push(color.r,color.g,color.b);}
 }
 function quad(a,b,c,d,role){indices.push(a,b,c,a,c,d);faceKinds.push(role,role);}
 for(let j=0;j<2;j++)for(let i=0;i<4;i++){const k=(i+1)%4;quad(j*4+i,j*4+k,(j+1)*4+k,(j+1)*4+i,i===2?'membrane-top':i===0?'membrane-bottom':'membrane-side');}
 quad(3,2,1,0,'membrane-cap');quad(8,9,10,11,'membrane-cap');
 // Correct global face orientation by signed volume without changing geometry.
 const D=vertices.reduce((a,v,i)=>{if(i%3===0)a.push(vertices.slice(i,i+3));return a;},[]);
 let vol=0;for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3).map(k=>V(D[k]));vol+=a.dot(b.cross(c))/6;}
 if(vol<0)for(let i=0;i<indices.length;i+=3){const a=indices[i+1];indices[i+1]=indices[i+2];indices[i+2]=a;}
 return {version:M7_X5_INDEXED_VERSION,key,ownerId,vertices,indices,faceKinds,solidEnds:[indices.length],colors,slotOrdinal,selectable:false,walkable:false};
}
export function membraneGeometryWitness(m,s){
 const bad=reason=>({valid:false,reason});
 if(m?.version!==M7_X5_INDEXED_VERSION||m.vertices?.length!==36||m.indices?.length!==60||m.faceKinds?.length!==20||m.vertices.some(v=>!F(v)))return bad('invalid-indexed-strip');
 const vv=Array.from({length:12},(_,i)=>m.vertices.slice(i*3,i*3+3)),edges=new Map();let mainArea=0,volume=0;
 for(let i=0;i<m.indices.length;i+=3){
  const ids=m.indices.slice(i,i+3);if(new Set(ids).size!==3||ids.some(id=>!Number.isInteger(id)||id<0||id>=12))return bad('invalid-indices');const [a,b,c]=ids.map(id=>vv[id]);
  const A=area(a,b,c);if(!(A>0))return bad('degenerate-face');if(m.faceKinds[i/3]==='membrane-top')mainArea+=A;
  volume+=V(a).dot(V(b).cross(V(c)))/6;
  for(let j=0;j<3;j++){const x=ids[j],y=ids[(j+1)%3],key=x<y?x+':'+y:y+':'+x,z=edges.get(key)??[0,0];z[0]++;z[1]+=x<y?1:-1;edges.set(key,z);}
 }
 if([...edges.values()].some(([count,dir])=>count!==2||dir!==0)||!(volume>0))return bad('open-or-inconsistent-solid');
 const widths=[],thicks=[],centers=[];
 for(let j=0;j<3;j++){const p=vv.slice(j*4,j*4+4).map(V);widths.push(p[0].distanceTo(p[1]));thicks.push(p[0].distanceTo(p[3]));centers.push(p.reduce((a,b)=>a.add(b),V([0,0,0])).multiplyScalar(.25));}
 const length=centers[0].distanceTo(centers[1])+centers[1].distanceTo(centers[2]),width=Math.max(...widths),thickness=Math.max(...thicks),fraction=mainArea/(length*width),ratio=thickness/width;
 if(!(length>0&&width>0&&fraction>=.20&&ratio<=.15))return bad('insufficient-thin-surface');
 return {valid:true,reason:null,mainArea,volume,width,length,thickness,fraction,ratio,ribbon:length/width>=4,faces:20,closed:true};
}
function transformed(p,pose){return pose?poseRigidPart(p,pose):p;}
function insideHex(p,v){const q=V(v).sub(pos(p)).applyQuaternion(quat(p).clone().invert()).divide(V([p.sx,p.sy,p.sz]));return Math.abs(q.y)<=.5+1e-7&&Array.from({length:6},(_,j)=>Math.sin((j+.5)*TAU/6)*q.x+Math.cos((j+.5)*TAU/6)*q.z).every(x=>x<=Math.cos(TAU/12)+1e-7);}
function endpoints(p){const q=quat(p),d=Y.clone().multiplyScalar(p.sy*.5).applyQuaternion(q),c=pos(p);return [c.clone().sub(d),c.clone().add(d)];}
function bbox(p){const vs=actualRigidVertices(p);if(!vs)return null;return {lo:[0,1,2].map(k=>Math.min(...vs.map(v=>v[k]))),hi:[0,1,2].map(k=>Math.max(...vs.map(v=>v[k])))}}
const overlap=(a,b)=>a&&b&&a.lo.every((x,k)=>x<=b.hi[k]+1e-7&&b.lo[k]<=a.hi[k]+1e-7);
export function columnGeometryWitness(parts,s,h,pose=null){
 const pp=parts.map(p=>transformed(p,pose));const plinth=pp.find(p=>p.role==='m7x5-column-plinth'),columns=pp.filter(p=>p.role==='m7x5-column'&&p.slotComplete===true),feet=pp.filter(p=>p.role==='m7x5-column-foot');
 const bad=reason=>({valid:false,reason,count:0});
 if(!plinth||columns.length<3)return bad('too-few-rooted-columns');
 const pl=bbox(plinth);if(!pl||pl.lo[1]>1e-7||pl.hi[1]<-1e-7)return bad('plinth-no-ground-contact');
 const roots=[],centers=[],radii=[];
 for(const p of columns){
  if(p.type!=='stem'&&p.type!=='prism')return bad('not-column-solid');
  const [a,b]=endpoints(p),axis=b.clone().sub(a).normalize(),radius=Math.max(p.sx,p.sz);
  const foot=feet.find(f=>f.slotOrdinal===p.slotOrdinal);if(!foot||deg(Math.acos(C(axis.y,-1,1)))>20+1e-6||p.sy/(2*radius)<2.5||!insideHex(foot,a.toArray())||!insideHex(plinth,pos(foot).toArray()))return bad('column-axis-or-root-contact');
  roots.push(a.toArray());centers.push(pos(p).toArray());radii.push(radius);
 }
 let gap=Infinity;for(let i=0;i<centers.length;i++)for(let j=i+1;j<centers.length;j++)gap=Math.min(gap,Math.hypot(centers[i][0]-centers[j][0],centers[i][2]-centers[j][2])-radii[i]-radii[j]);
 const mean=[0,2].map(k=>roots.reduce((a,v)=>a+v[k],0)/roots.length),xx=roots.reduce((a,v)=>a+(v[0]-mean[0])**2,0),zz=roots.reduce((a,v)=>a+(v[2]-mean[1])**2,0),xz=roots.reduce((a,v)=>a+(v[0]-mean[0])*(v[2]-mean[1]),0),disc=Math.hypot(xx-zz,2*xz),ratio=(xx+zz-disc)/(xx+zz+disc||1);
 if(gap<.04*s||ratio>.15)return bad('column-separation-or-linearity');
 return {valid:true,reason:null,count:columns.length,gap,linearityRatio:ratio,roots};
}
function rayMesh(parts){
 const g=new T.Group(),mat=new T.MeshBasicMaterial({side:T.DoubleSide});
 for(const p of parts){const geom=primitive(p.type);if(!geom)continue;const m=new T.Mesh(geom,mat);m.position.copy(pos(p));m.scale.set(p.sx,p.sy,p.sz);m.quaternion.copy(quat(p));g.add(m);}
 g.updateMatrixWorld(true);return {g,mat};
}
export function archGeometryWitness(parts,s,h,pose=null){
 const pp=parts.map(p=>transformed(p,pose)),feet=pp.filter(p=>p.role==='m7x5-arch-foot'),legs=pp.filter(p=>p.role==='m7x5-arch-leg'),roof=pp.filter(p=>p.role==='m7x5-arch-roof');
 const bad=reason=>({valid:false,reason,count:0});
 if(feet.length!==2||legs.length!==2||roof.length!==8)return bad('incomplete-arch-support');
 if(feet.some(p=>bbox(p).lo[1]>1e-7||bbox(p).hi[1]<-1e-7))return bad('arch-foot-not-rooted');
 if(feet[0].x===feet[1].x||legs.some((p,i)=>!insideHex(feet[i],endpoints(p)[0].toArray())))return bad('arch-leg-not-connected');
 const joints=pp.filter(p=>p.role==='m7x5-arch-joint');
 // Actual connector ends must meet joint solid centers, not metadata edges.
 for(const p of roof)if(endpoints(p).some(a=>!joints.some(j=>pos(j).distanceTo(a)<1e-6)))return bad('roof-joint-disconnected');
 if(legs.some(p=>!endpoints(p).some(a=>joints.some(j=>pos(j).distanceTo(a)<1e-6))))return bad('leg-roof-disconnected');
 const {g,mat}=rayMesh(pp);let holes=0;
 try{
  // The complete opening rectangle, not just one center ray.
  for(const y of [.12*h,.25*h,.4*h])for(const x of [-.075*s,0,.075*s])for(const yaw of [-Math.PI/4,0,Math.PI/4])for(const sign of [-1,1]){
   const pt=V(pose?posePoint([x,y,0],pose):[x,y,0]),dir=V([Math.sin(yaw),0,Math.cos(yaw)]).multiplyScalar(sign);
   if(pose)dir.applyAxisAngle(Z,pose.angle);
   if(new T.Raycaster(pt.clone().addScaledVector(dir,10*s),dir.clone().negate()).intersectObject(g,true).length)return bad('arch-opening-occluded');holes++;
  }
 }finally{mat.dispose();}
 return {valid:true,reason:null,count:1,openingWidth:.15*s,openingHeight:.28*h,holeRays:holes};
}
export function crystalGeometryWitness(parts,s,h,pose=null){
 const pp=parts.map(p=>transformed(p,pose)),gems=pp.filter(p=>p.role==='m7x5-crystal-solid'&&p.slotComplete===true&&p.type==='gem'),hub=pp.find(p=>p.role==='radial-hub');
 const bad=reason=>({valid:false,reason,count:0});
 if(gems.length<2||!hub)return bad('insufficient-real-crystals');
 let gap=Infinity;
 const insideGem=(p,v)=>{const q=V(v).sub(pos(p)).applyQuaternion(quat(p).clone().invert()).divide(V([p.sx,p.sy,p.sz]));return Math.abs(q.x)+Math.abs(q.y)+Math.abs(q.z)<=1+1e-7;};
 for(let i=0;i<gems.length;i++){
  const p=gems[i],stem=pp.find(q=>q.role==='m7x5-crystal-stem'&&q.slotOrdinal===p.slotOrdinal),gb=bbox(p);
  if(!stem||!insideHex(hub,endpoints(stem)[0].toArray())||!insideGem(p,endpoints(stem)[1].toArray())||p.sy<.12*h||Math.min(p.sx,p.sz)<.02*s)return bad('crystal-not-supported-or-visible');
  // Octahedron adjacent face angle using actual transformed face vertices.
  const geom=primitive('gem'),a=geom.attributes.position,faces=[];
  for(let j=0;j<a.count;j+=3){const q=[0,1,2].map(k=>transform(p,[a.getX(j+k),a.getY(j+k),a.getZ(j+k)]));
   const keys=q.map(v=>v.toArray().map(x=>Math.round(x*1e7)).join(':')),normal=q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize();faces.push({keys,normal});}
  const angles=faces.flatMap((f,j)=>faces.slice(j+1).filter(g=>f.keys.filter(k=>g.keys.includes(k)).length===2).map(g=>deg(Math.acos(C(f.normal.dot(g.normal),-1,1)))));
  if(!angles.some(x=>x>=20&&x<179.9))return bad('crystal-no-facet-angle');
  for(let j=i+1;j<gems.length;j++){const other=gems[j];gap=Math.min(gap,Math.hypot(p.x-other.x,p.z-other.z)-Math.max(p.sx,p.sz)-Math.max(other.sx,other.sz));}
 }
 if(gap<.02*s)return bad('crystal-solids-merged');
 return {valid:true,reason:null,count:gems.length,gap};
}
// Symmetric 3×3 smallest covariance eigenvalue, independent of role labels.
function minEigen3(m){
 const A=m.map(x=>x.slice());
 for(let sweep=0;sweep<20;sweep++)for(const [p,q] of [[0,1],[0,2],[1,2]]){
  const c=A[p][q];if(Math.abs(c)<1e-15)continue;const t0=(A[q][q]-A[p][p])/(2*c),t=(t0>=0?1:-1)/(Math.abs(t0)+Math.hypot(1,t0)),co=1/Math.hypot(1,t),sn=t*co;
  const pp=A[p][p],qq=A[q][q];for(let k=0;k<3;k++)if(k!==p&&k!==q){const x=A[k][p],y=A[k][q];A[k][p]=A[p][k]=co*x-sn*y;A[k][q]=A[q][k]=sn*x+co*y;}A[p][p]=pp-t*c;A[q][q]=qq+t*c;A[p][q]=A[q][p]=0;
 }
 return Math.min(A[0][0],A[1][1],A[2][2]);
}
export function skyParticleGeometryWitness(parts,s,pose=null){
 const pp=parts.map(p=>transformed(p,pose)),a=pp.filter(p=>p.role==='m7x5-sky-particle'&&p.slotComplete===true),bad=reason=>({valid:false,reason,count:0});
 if(a.length<4||a.some(p=>p.type!=='sphere'||p.selectable!==false||p.bloom||p.light||!(p.sx>0)||Math.max(Math.abs(p.sx-p.sy),Math.abs(p.sx-p.sz))>1e-7))return bad('insufficient-distinct-opaque-particles');
 if(pp.filter(p=>p.role==='local-sky-anchor'&&p.selectable!==false).length!==1)return bad('lost-single-sky-anchor');
 let gap=Infinity;for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)gap=Math.min(gap,pos(a[i]).distanceTo(pos(a[j]))-a[i].sx-a[j].sx);
 const data=a.map(p=>[p.x,p.y,p.z]),mean=[0,1,2].map(k=>data.reduce((a,v)=>a+v[k],0)/data.length),m=mean.map((_,i)=>mean.map((_,j)=>data.reduce((a,v)=>a+(v[i]-mean[i])*(v[j]-mean[j]),0)/data.length));
 const spread=Math.max(...data.map(v=>v[2]))-Math.min(...data.map(v=>v[2])),lambda=minEigen3(m);
 if(!(gap>=.03*s&&spread>=.5*s&&lambda>=.02*s*s))return bad('particle-overlap-or-flat-cloud');
 return {valid:true,reason:null,count:a.length,gap,depthSpan:spread,lambdaMin:lambda};
}

/** Verify the same final rigid/indexed local transform on both render paths
 * before any new shape is emitted. Ground support uses existing heightAt
 * root; sky uses existing upper placement. Sphere tangent transform scales
 * by .82 once, radial component is negative local y. */
export function verifyM7X5OwnerPose(n,r,base,plan){
 if(!plan?.localX5||!F(base)||!['ground','horizon','sky'].includes(n?.zone))return {valid:false,reason:'unsupported-x5-owner-base'};
 const sky=n.zone==='sky',pose=completeLocalPose(n,r),parts=sky?plan.parts.filter(p=>p.x5Structural):plan.parts.filter(p=>!p.mark),meshes=plan.indexedMeshes??[];
 const bounds=actualBounds(parts,meshes,pose);
 if(!localBudget(bounds,r.scale,r.height,{sky}))return {valid:false,reason:'x5-owner-pose-budget',bounds};
 const rad=sky?27-(n.y-3)*1.24:34-.8*base;
 let minR=Infinity,maxR=-Infinity,vertices=0;
 const check=v=>{const p=posePoint(v,pose),rr=Math.hypot(.82*p[0],rad-.82*p[1],.82*p[2]);vertices++;minR=Math.min(minR,rr);maxR=Math.max(maxR,rr);};
 for(const p of parts){const pts=actualRigidVertices(p);if(!pts)return {valid:false,reason:'x5-owner-unsupported-primitive'};pts.forEach(check);}
 for(const m of meshes)for(let i=0;i<m.vertices.length;i+=3)check(m.vertices.slice(i,i+3));
 if(!(vertices>0&&minR>=12-1e-8&&maxR<=34.1+1e-8))return {valid:false,reason:'x5-sphere-owner-radius-budget',minR,maxR,vertices};
 return {valid:true,reason:null,bounds,minR,maxR,vertices};
}

/** Fan is a finite angular arrangement of actual supported membrane solids.
 * A complete radial crown is expressly not a fan. Aperture/open sector is
 * measured from all completed panel tips in final horizontal pose. */
export function fanGeometryWitness(parts,meshes,s,pose=null,{allowCrown=false}={}){
 const bad=reason=>({valid:false,reason,count:0}),hub=parts.find(p=>p.role==='radial-hub');
 if(!hub||meshes.length<3)return bad('insufficient-connected-fan-panels');
 const p=transformed(hub,pose),center=pos(p),angles=[],widths=[],localRadii=[];
 for(const m of meshes){
  const w=membraneGeometryWitness(m,s);if(!w.valid)return bad(w.reason);
  const v=Array.from({length:12},(_,j)=>V(pose?posePoint(m.vertices.slice(j*3,j*3+3),pose):m.vertices.slice(j*3,j*3+3)));
  const a=v.slice(0,4).reduce((a,b)=>a.add(b),V([0,0,0])).multiplyScalar(.25),b=v.slice(8).reduce((a,b)=>a.add(b),V([0,0,0])).multiplyScalar(.25);
  if(!insideHex(p,a.toArray()))return bad('fan-panel-not-rooted-in-hub');
  const dx=b.x-center.x,dz=b.z-center.z,rr=Math.hypot(dx,dz);
  if(rr<.20*s)return bad('fan-panel-no-outward-extension');angles.push((Math.atan2(dz,dx)+TAU)%TAU);localRadii.push(rr);
  // Endpoint width matters: verify the endpoints' actual sector, not only
  // centerlines. Opening outside fan is measured using all outer vertices.
  for(const q of v.slice(8))widths.push((Math.atan2(q.z-center.z,q.x-center.x)+TAU)%TAU);
 }
 const opening=arr=>{const a=arr.slice().sort((x,y)=>x-y),gaps=a.map((x,i)=>i<a.length-1?a[i+1]-x:a[0]+TAU-x);return TAU-Math.max(...gaps);};
 const sector=deg(opening(angles)),outerSector=deg(opening(widths));
 if(!(sector>=50&&sector<=150&&outerSector<=175)&&!allowCrown)return bad('not-a-finite-open-fan-sector');
 return {valid:true,reason:null,count:meshes.length,sectorDegrees:sector,outerSectorDegrees:outerSector,emptyOutsideDegrees:360-outerSector,tipRadii:localRadii};
}
