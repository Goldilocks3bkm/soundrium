// F8 detached experiment, NOT an appearance or renderer path.
// A slot-by-slot replacement grows a real new column while retiring only
// that slot's old branch. All candidates remain explicitly unestablished.
import * as T from './vendor/three.module.min.js';
import {planM7R1LocalObject} from './m7r1-local-plan.mjs';
import {actualBounds,actualRigidVertices,completeLocalPose,localBudget} from './m7-x5-local-mesh.mjs';
export const M7_R2_COLUMN_STUDY_VERSION='soundrium.m7-r2.f8-column-study.v1';
const C=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=C(x);return x*x*(3-2*x)},F=Number.isFinite;
const I={angle:0,growthScale:1,shiftX:0};
const v=x=>new T.Vector3(...x),pos=p=>[p.x,p.y,p.z],dims=p=>[p.sx,p.sy,p.sz],size=b=>({height:b.maxY-b.minY,radius:b.radius});
function scaled(p,l,anchor=[0,0,0],outer=1){
 const [x,y,z]=pos(p).map((x,i)=>(anchor[i]+(x-anchor[i])*l)*outer);
 return {...p,x,y,z,sx:p.sx*l*outer,sy:p.sy*l*outer,sz:p.sz*l*outer};
}
const slotId=p=>Number(String(p.partId).match(/(?:branch-|branch-joint-|crown-|crown-tip-)(\d+)/)?.[1]??NaN);
const oldRootIds=new Set(['root','trunk','junction']);
function connected(parts,edges){
 const ids=new Set(parts.map(p=>p.partId)),links=new Map([...ids].map(id=>[id,[]]));
 for(const [a,b] of edges){if(!ids.has(a)||!ids.has(b))return false;links.get(a).push(b);links.get(b).push(a);}
 if(!ids.size)return false;const seen=new Set(),q=[ids.values().next().value];
 while(q.length){const x=q.pop();if(seen.has(x))continue;seen.add(x);q.push(...links.get(x));}
 return seen.size===ids.size;
}
const factories={prism:()=>new T.CylinderGeometry(1,1,1,6),stem:()=>new T.CylinderGeometry(.68,1,1,7),gem:()=>new T.OctahedronGeometry(1),cap:()=>new T.SphereGeometry(1,16,8,0,Math.PI*2,0,Math.PI/2)};
const geometry=new Map();
function shape(p){
 if(!factories[p.type])return null;
 if(!geometry.has(p.type))geometry.set(p.type,factories[p.type]());
 const g=geometry.get(p.type),a=g.attributes.position,q=p.q??new T.Quaternion().setFromEuler(new T.Euler(p.rx??0,p.ry??0,p.rz??0)),m=new T.Matrix4().compose(v(pos(p)),q,v(dims(p))),vertices=Array.from({length:a.count},(_,i)=>v([a.getX(i),a.getY(i),a.getZ(i)]).applyMatrix4(m)),indices=g.index?Array.from(g.index.array):Array.from({length:a.count},(_,i)=>i);
 const normals=[],edges=[];
 for(let i=0;i<indices.length;i+=3){
  const [a,b,c]=indices.slice(i,i+3).map(k=>vertices[k]),x=b.clone().sub(a),y=c.clone().sub(b),z=a.clone().sub(c);
  normals.push(x.clone().cross(y));edges.push(x,y,z);
 }
 if(p.type==='cap')normals.push(v([0,1,0]).applyQuaternion(q)); // convex hemisphere's flat support face
 const unique=rows=>{const out=new Map();for(const x of rows){if(x.lengthSq()<1e-22)continue;x.normalize();if((Math.abs(x.x)>1e-9?x.x:Math.abs(x.y)>1e-9?x.y:x.z)<0)x.negate();const k=x.toArray().map(t=>Math.round(t*1e7)).join(',');if(!out.has(k))out.set(k,x);}return [...out.values()];};
 const box=new T.Box3().setFromPoints(vertices);
 return {vertices,normals:unique(normals),edges:unique(edges),box};
}
// Separating axes of actual convex native primitive hulls. A broad box
// rejection is only a negative result; positive contact needs full SAT.
function contact(a,b){
 if(!a||!b)return null;
 const overlap=a.box.clone().expandByScalar(1e-8).intersectsBox(b.box);
 if(!overlap)return false;
 const separate=axis=>{
  if(axis.lengthSq()<1e-20)return false;axis.normalize();
  const proj=s=>{let lo=Infinity,hi=-Infinity;for(const p of s.vertices){const f=p.dot(axis);lo=Math.min(lo,f);hi=Math.max(hi,f);}return [lo,hi];};
  const [l,h]=proj(a),[ll,hh]=proj(b);return h<ll-1e-8||hh<l-1e-8;
 };
 for(const x of [...a.normals,...b.normals])if(separate(x.clone()))return false;
 for(const x of a.edges)for(const y of b.edges)if(separate(x.clone().cross(y)))return false;
 return true;
}
export function inspectM7R2ColumnStudy(plan,n,r,reference){
 const parts=plan.parts.filter(p=>!p.mark),edges=plan.topology.connections??[],old=reference.parts.filter(p=>!p.mark),pose=completeLocalPose(n,r),bounds=actualBounds(parts,[],I),final=actualBounds(parts,[],pose),ref=actualBounds(old,[],I),refFinal=actualBounds(old,[],pose);
 if(!bounds||!final||!ref||!refFinal)return {valid:false,reason:'missing-bounds'};
 const ratio=(a,b)=>({height:size(a).height/size(b).height,radius:size(a).radius/size(b).radius}),local=ratio(bounds,ref),ownerPose=ratio(final,refFinal);
 const extentOK=[...Object.values(local),...Object.values(ownerPose)].every(x=>F(x)&&Math.abs(x-1)<=.05+1e-10);
 const shapes=new Map(parts.map(p=>[p.partId,shape(p)])),keys=new Set(edges.map(e=>e.slice().sort().join('|')));
 const disconnected=[],unregistered=[];
 for(const [a,b] of edges)if(contact(shapes.get(a),shapes.get(b))!==true)disconnected.push([a,b]);
 // Cross-family overlap is particularly significant: legacy branch and
 // new column solids meet without a registered support contract.
 for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
  const a=parts[i],b=parts[j],x=a.partId,y=b.partId;
  if(x.startsWith('x5-')===y.startsWith('x5-')||keys.has([x,y].sort().join('|')))continue;
  if(contact(shapes.get(x),shapes.get(y)))unregistered.push([x,y]);
 }
 const grounded=parts.filter(p=>actualRigidVertices(p)?.some(v=>Math.abs(v[1])<=1e-7)).map(p=>p.partId);
 const graph=connected(parts,edges),budget=localBudget(bounds,r.scale,r.height)&&localBudget(final,r.scale,r.height);
 const supported=graph&&!disconnected.length&&!unregistered.length&&grounded.length>0;
 return {valid:extentOK&&supported&&budget,local,ownerPose,extentOK,budget,graph,grounded,disconnected,unregistered,supported};
}
/** Candidate only: no registered witnesses and no localX5 marker. Retain
 * the live R1 path until the entire range passes its independent gates. */
export function planM7R2ContinuousColumnCandidate(n,r,previous){
 const c=r?.m7x5?.writers?.correlation,slots=r?.m7x5?.slots?.slots;
 if(!F(c)||r.m7x5.kind!=='branch'||!slots?.length)return null;
 const rr={...r,m7x5:{...r.m7x5,candidates:{...r.m7x5.candidates,column:1}}};
 const full=planM7R1LocalObject(n,rr,false,previous);
 if(full?.r1LocalTransition?.status!=='complete')return null;
 const t=C((c-.15)/.65),weights=slots.map((_,j)=>smooth(t*slots.length-j)),oldScale=1-Math.min(...weights),newScale=Math.max(...weights),parts=[];
 const old=previous.parts.filter(p=>!p.mark),fresh=full.parts.filter(p=>!p.mark),junction=old.find(p=>p.partId==='junction');
 if(!junction)return null;
 if(oldScale>0)for(const p of old){
  if(oldRootIds.has(p.partId)){parts.push(scaled(p,oldScale));continue;}
  const j=slotId(p),a=1-(weights[j]??1);if(a>0)parts.push(scaled(p,a/oldScale,pos(junction),oldScale));
 }
 if(newScale>0)for(const p of fresh){
  const a=p.partId==='x5-column-plinth'?newScale:weights[p.slotOrdinal]??0;
  if(a>0)parts.push(scaled(p,a));
 }
 const ids=new Set(parts.map(p=>p.partId)),connections=[...(previous.topology.connections??[]),...(full.topology.connections??[])].filter(([a,b])=>ids.has(a)&&ids.has(b));
 // No invented bridge: actual coexistence will report a disconnected
 // support graph/cross-family intersections and fail.
 return {...previous,parts,topology:{...previous.topology,connections},indexedMeshes:[],structureWitnesses:[],primaryPartIds:[],
  columnStudy:{version:M7_R2_COLUMN_STUDY_VERSION,weights,c,established:false}};
}
