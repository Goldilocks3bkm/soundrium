// Verify the actual shared renderer transport after owner pose. The
// dispatcher can return the untouched R2b plan on a failed proof.
import * as T from './vendor/three.module.min.js';
import {buildM7X5IndexedComponent,buildM7X5CpuRigidComponent} from './m7-x5-render-plan.mjs';
import {verifyM7X5OwnerPose} from './m7-x5-local-mesh.mjs';
import {M7_R3_WALL_VERSION,r3SolidWitness} from './m7-r3-local-wall.mjs';
const V=p=>new T.Vector3(...p);
function pointOnSurface(point,component,field,tol){
 const p=V(point),v=component[field];for(let i=0;i<component.indices.length;i+=3){
  const [a,b,c]=component.indices.slice(i,i+3).map(k=>V(v[k])),ab=b.clone().sub(a),ac=c.clone().sub(a),n=ab.clone().cross(ac),den=n.length();
  if(den<=1e-12||Math.abs(p.clone().sub(a).dot(n))/den>tol)continue;
  const projection=p.clone().addScaledVector(n,-p.clone().sub(a).dot(n)/(den*den)),q=new T.Triangle(a,b,c).closestPointToPoint(projection,new T.Vector3());
  if(q.distanceTo(projection)<=tol)return true;
 }return false;
}
export function verifyM7R3FinalTriangles(n,r,base,plan,matrix){
 const no=reason=>({valid:false,reason});
 if(plan?.r3WallTransition?.version!==M7_R3_WALL_VERSION||plan.r3WallTransition.status!=='candidate'||!matrix)return no('missing-r3-candidate-or-pose');
 const pose=verifyM7X5OwnerPose(n,r,base,plan);if(!pose.valid)return no(pose.reason);
 const root=buildM7X5CpuRigidComponent(n,r,base,plan.parts,matrix);
 if(!root)return no('root-final-triangles-unavailable');
 const actual=new Map();
 for(const mesh of plan.indexedMeshes){const product=buildM7X5IndexedComponent(n,r,base,mesh,matrix);if(!product||product.ownerId!==n.id||product.selectable||product.walkable)return no('invalid-final-owner-triangles');actual.set(mesh.key,product);}
 const rows=plan.topology.slotsGeometry.slice(1),tol=1e-5,contacts=[];let lower=root;
 for(const row of rows){
  const mesh=plan.indexedMeshes.find(m=>m.key===row.supportId),web=actual.get(row.supportId),upper=actual.get(row.slabId);
  if(!mesh||!web||!upper)return no('missing-final-contact-part');
  const rawY=Array.from({length:mesh.vertices.length/3},(_,i)=>mesh.vertices[i*3+1]),lo=Math.min(...rawY),hi=Math.max(...rawY);
  const capFaces=mesh.indices.reduce((counts,k,i)=>{if(i%3===0){const ids=mesh.indices.slice(i,i+3);if(ids.every(j=>rawY[j]===lo))counts[0].push(ids);if(ids.every(j=>rawY[j]===hi))counts[1].push(ids);}return counts;},[[],[]]);
  if(capFaces.some(v=>!v.length))return no('missing-flat-cap');
  const proof={key:row.supportId};
  for(const field of ['vertices','sphereVertices']){
   const solid=r3SolidWitness(mesh,web[field]);if(!solid)return no('degenerate-or-open-final-web');
   for(let k=0;k<2;k++)for(const tri of capFaces[k]){
    const v=tri.map(j=>web[field][j]),center=v[0].map((x,i)=>(x+v[1][i]+v[2][i])/3);
    if(![...v,center].every(p=>pointOnSurface(p,k?upper:lower,field,tol)))return no('actual-final-cap-contact-missing');
   }
   proof[field]={volume:solid.volume,triangles:solid.triangles,minArea:solid.minArea,capTriangles:capFaces.map(v=>v.length)};
  }
  contacts.push(proof);lower=upper;
 }
 return {valid:true,reason:null,contacts,ownerId:n.id,pose};
}
/** Use at the presentation boundary with the same actual terrain base and
 * owner transform as the renderer. Retain old geometry on every failed gate.
 */
export function finalizeM7R3Wall(n,r,base,plan,matrix,prior){
 if(plan?.r3WallTransition?.status!=='candidate')return plan;
 const proof=verifyM7R3FinalTriangles(n,r,base,plan,matrix);
 if(!proof.valid)return {...prior,r3WallTransition:{version:M7_R3_WALL_VERSION,status:'unsupported',reason:proof.reason}};
 return {...plan,r3WallTransition:{...plan.r3WallTransition,status:'complete',actualProof:proof}};
}
