// M7 R1 F1 corrective presentation path. The historical X5 planner stays
// byte-identical. No new observation reads, thresholds, owner positions or
// rules are introduced; only the handling of unproved transitions differs.
import {compileM7X5LocalProjection,planM7X5LocalObject} from './m7-x5-local-plan.mjs';
import * as T from './vendor/three.module.min.js';
import {actualBounds,completeLocalPose,localBudget,columnGeometryWitness,archGeometryWitness} from './m7-x5-local-mesh.mjs';
export const M7_R1_LOCAL_REPAIR_VERSION='soundrium.structure-grammar.r1-f1.v1';
export function compileM7R1LocalProjection(n,r){
 return {...compileM7X5LocalProjection(n,r),repairVersion:M7_R1_LOCAL_REPAIR_VERSION};
}
const partial=x=>Number.isFinite(x)&&x>0&&x<1;
const complete=x=>x===1;
const makeLedger=(status,mode,reason,partialSlots=[],extra={})=>({version:M7_R1_LOCAL_REPAIR_VERSION,status,mode,reason,partialSlots,...extra});
function oldShape(previous,ledger){
 // Never clone/scale/repaint/re-anchor the main geometry just because an
 // additional structure has not yet been proved. Exact old part identity is
 // intentional: the renderer's caches regard detached plans as immutable.
 return {...previous,r1LocalTransition:ledger,structureWitnesses:[],indexedMeshes:[],primaryPartIds:[]};
}
const IDENTITY={angle:0,growthScale:1,shiftX:0};
const V=(x,y,z)=>new T.Vector3(x,y,z);
const sizeOf=b=>b?{height:b.maxY-b.minY,radius:b.radius}:null;
const ratios=(a,b)=>a&&b&&b.height>0&&b.radius>0?{height:a.height/b.height,radius:a.radius/b.radius}:null;
const fitOK=q=>q&&Object.values(q).every(x=>Number.isFinite(x)&&Math.abs(x-1)<=.05+1e-10);
function fitPart(p,xz,y){
 // A diagonal owner-local fit maps each primitive's center and oriented
 // longitudinal axis. Re-orthogonalize the section axes; the actual witness
 // tests below validate the resulting solid, not an analytical shear.
 const q=p.q?.clone()??new T.Quaternion().setFromEuler(new T.Euler(p.rx??0,p.ry??0,p.rz??0));
 const d=V(xz,y,xz),xa=V(1,0,0).applyQuaternion(q).multiply(d),ya=V(0,1,0).applyQuaternion(q).multiply(d),za=V(0,0,1).applyQuaternion(q).multiply(d);
 const sx=p.sx*xa.length(),sy=p.sy*ya.length(),sz=p.sz*za.length();
 ya.normalize();xa.addScaledVector(ya,-xa.dot(ya)).normalize();
 const zz=xa.clone().cross(ya).normalize();
 const nq=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xa,ya,zz));
 return {...p,x:p.x*xz,y:p.y*y,z:p.z*xz,sx,sy,sz,q:nq,rx:undefined,ry:undefined,rz:undefined};
}
/** A fully established column/arch is a new topology, but its independent
 * height/radius writers must still agree with the existing owner's extent.
 * Fit geometry to that extent and re-prove actual solid support; no witness
 * survives a failed fit. The fit is never based on a particular recording. */
function fitCompleteReplacement(n,r,previous,candidate,mode){
 const pose=completeLocalPose(n,r),base=previous.parts.filter(p=>!p.mark);
 const desiredLocal=sizeOf(actualBounds(base,[],IDENTITY)),desiredFinal=sizeOf(actualBounds(base,[],pose));
 if(!desiredLocal||!desiredFinal)return {reason:'x2-reference-extent-unavailable'};
 const oldParts=candidate.parts,oldPrimary=oldParts.filter(p=>!p.mark);
 const oldLocal=ratios(sizeOf(actualBounds(oldPrimary,[],IDENTITY)),desiredLocal),oldFinal=ratios(sizeOf(actualBounds(oldPrimary,[],pose)),desiredFinal);
 if(fitOK(oldLocal)&&fitOK(oldFinal))return {candidate,fit:{xz:1,y:1,local:oldLocal,final:oldFinal}};
 let xz=1,y=1,parts,local,final,matched=false;
 for(let i=0;i<12;i++){
  parts=oldParts.map(p=>fitPart(p,xz,y));const primary=parts.filter(p=>!p.mark);
  local=ratios(sizeOf(actualBounds(primary,[],IDENTITY)),desiredLocal);final=ratios(sizeOf(actualBounds(primary,[],pose)),desiredFinal);
  if(fitOK(local)&&fitOK(final)){matched=true;break;}
  if(!local||!final)return {reason:'completion-extent-fit-unavailable'};
  // Geometric mean balances requested local extent and completed visible
  // extent. A bounded fit is a candidate, not permission to ignore support.
  xz/=Math.sqrt(local.radius*final.radius);y/=Math.sqrt(local.height*final.height);
  if(!(xz>=.5&&xz<=2&&y>=.5&&y<=2))return {reason:'completion-extent-fit-outside-bound'};
 }
 if(!matched)return {reason:'completion-extent-fit-unproved'};
 const lb=actualBounds(parts,[],IDENTITY),fb=actualBounds(parts,[],pose);
 if(!localBudget(lb,r.scale,r.height)||!localBudget(fb,r.scale,r.height))return {reason:'completion-extent-fit-budget'};
 const q=mode==='column'?columnGeometryWitness(parts,r.scale,r.height,pose):archGeometryWitness(parts,r.scale,r.height,pose);
 if(!q.valid)return {reason:'completion-extent-fit-'+q.reason};
 const witnesses=candidate.structureWitnesses.map(w=>({...w,valid:true,reason:null,metrics:q}));
 const topology={...candidate.topology,...(mode==='arch'?{aperture:{...candidate.topology.aperture,center:candidate.topology.aperture.center.map((v,i)=>v*(i===1?y:xz)),openingWidth:q.openingWidth,openingHeight:q.openingHeight}}:{})};
 return {candidate:{...candidate,parts,anchorY:candidate.anchorY*y,topology,structureWitnesses:witnesses,localX5:{...candidate.localX5,bounds:lb,finalBounds:fb}},fit:{xz,y,local,final}};
}
/** A partial coefficient is an observation-driven margin, not permission
 * to erase a complete parent. For replacements, wait for both the coefficient
 * and the original geometric witness. For radial slots, hold each incomplete
 * crystal's previous panel by removing only that unproved request in the
 * detached candidate. Partial membranes are deferred, not faked. A supported
 * complete construction may coexist with pending sibling requests. */
export function planM7R1LocalObject(n,r,abstract=false,previous){
 const m=r?.m7x5;
 // Wrong version is not silently interpreted as the correction.
 if(!previous||m?.repairVersion!==M7_R1_LOCAL_REPAIR_VERSION||!m.valid)return null;
 const cs=m.candidates??{},kind=m.kind,slots=m.slots?.slots??[];
 let mode=null,partialSlots=[],next=cs;
 if(kind==='branch'&&cs.column>0){
  mode='column';
  if(partial(cs.column))return oldShape(previous,makeLedger('pending',mode,'incomplete-column-margin'));
 }else if(kind==='shell'&&cs.arch>0){
  mode='arch';
  if(partial(cs.arch))return oldShape(previous,makeLedger('pending',mode,'incomplete-arch-margin'));
 }else if(kind==='radial'&&(cs.membrane>0||cs.crystal?.some(v=>v>0))){
  mode='radial-elaboration';
  // An uncompleted X2 slot may already have a small activation, but a new
  // structural replacement must not take it away before witness completion.
  const active=new Map(slots.map(s=>[s.ordinal,s]));
  const crystal=(cs.crystal??[]).map((v,j)=>{
   if(v>0&&active.has(j)&&(!complete(v)||!active.get(j).complete)){partialSlots.push(j);return 0;}
   return v;
  });
  const deferredMembrane=partial(cs.membrane),completeMembrane=complete(cs.membrane);
  next={...cs,crystal,membrane:completeMembrane?1:0,fanLayout:completeMembrane?cs.fanLayout:0};
  if(!next.membrane&&!next.crystal.some((v,j)=>complete(v)&&active.get(j)?.complete))
   return oldShape(previous,makeLedger('pending',mode,'incomplete-radial-structure',partialSlots,{deferredMembrane}));
 }else if(kind==='sky'&&cs.skyParticles===1)mode='sky-particles';
 else return oldShape(previous,makeLedger('none',kind??null,'no-supported-new-structure'));
 const rr=next===cs?r:{...r,m7x5:{...m,candidates:next}};
 let candidate=planM7X5LocalObject(n,rr,abstract,previous);
 let extentFit=null;
 if((mode==='column'||mode==='arch')&&candidate?.localX5&&candidate.structureWitnesses?.some(w=>w.valid)){
  const fit=fitCompleteReplacement(n,r,previous,candidate,mode);
  if(!fit.candidate)return oldShape(previous,makeLedger('unsupported',mode,fit.reason,partialSlots));
  candidate=fit.candidate;extentFit=fit.fit;
 }
 const proved=candidate?.structureWitnesses?.filter(w=>w.valid&&w.partIds?.length)??[];
 if(!candidate?.localX5||!proved.length)return oldShape(previous,makeLedger('unsupported',mode,candidate?.localX5Fallback?.reason??'new-geometry-witness-not-established',partialSlots));
 // For completed radial candidates, remove no unproved slot: a complete
 // peak must be covered by the original crystal-cluster witness. If it is
 // not, keep the prior individual rather than accepting hidden shrinkage.
 const replaced=kind==='radial'&&(next.crystal??[]).some((v,j)=>complete(v)&&slots.some(s=>s.ordinal===j&&s.complete));
 if(replaced&&!proved.some(w=>w.kind==='crystal-cluster'))return oldShape(previous,makeLedger('unsupported',mode,'crystal-replacement-witness-not-established',partialSlots));
 const pending=partialSlots.length>0||kind==='radial'&&partial(cs.membrane);
 return {...candidate,r1LocalTransition:makeLedger(pending?'complete-with-pending':'complete',mode,null,partialSlots,{deferredMembrane:kind==='radial'&&partial(cs.membrane),provedKinds:proved.map(w=>w.kind),...(extentFit?{extentFit}:{})})};
}
