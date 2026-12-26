import * as T from './vendor/three.module.min.js';
import {surfacePoint,nodeBase,sphereAnchor,SPHERE_RADIUS} from './worldrium.mjs';
import {growthTerrainVisible} from './growth-markers.mjs';
export const ROOTS_VERSION='soundrium.roots-and-knots.v1';
export const ROOT_EDGE_CAP=64,ROOT_NODE_CAP=72,ROOT_FACE_CAP=4608,ROOT_CPU_CAP=2400;
const V=(x,y,z)=>new T.Vector3(x,y,z),C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),F=Number.isFinite;
const key=id=>JSON.stringify([typeof id,id]),cmp=(a,b)=>a<b?-1:a>b?1:0;
const COLORS={garden:{root:'#4e8171',under:'#92b49a',sky:'#75a6aa',rhythm:'#d2a45e'},abstract:{root:'#739eab',under:'#abc3bc',sky:'#91c9cc',rhythm:'#f1c688'}};
const face=(p,c,kind,witness)=>({p,c,kind,witness,center:p[0].clone().add(p[1]).add(p[2]).multiplyScalar(1/3)});
const supported=(terrain,x,z)=>{const u=terrain?.userData;return !!u?.heightAt&&!!u?.supportAt&&u.supportAt(x,z)>.009&&u.heightAt(x,z)>(u.waterLevel??-.08)+.018};
const landPoint=(terrain,x,z,mode,lift=.10)=>{const y=terrain.userData.heightAt(x,z)+lift;return mode==='off'?V(x,y,z):surfacePoint(x,z,y)};
function localGroundRibbon(t,a,b,width,mode,color,witness){
 const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.02)return [];
 for(let i=0;i<3;i++){
  const q=width/2**i,nx=-dz/len*q,nz=dx/len*q,ps=[{x:a.x+nx,z:a.z+nz},{x:b.x+nx,z:b.z+nz},{x:b.x-nx,z:b.z-nz},{x:a.x-nx,z:a.z-nz}];
  const tests=[a,b,{x:(a.x+b.x)/2,z:(a.z+b.z)/2},...ps];
  for(let j=0;j<4;j++){const v=ps[j],u=ps[(j+1)%4];tests.push({x:(v.x+u.x)/2,z:(v.z+u.z)/2});}
  if(!tests.every(v=>supported(t,v.x,v.z)))continue;
  const vs=ps.map(p=>landPoint(t,p.x,p.z,mode));
  return [face([vs[0],vs[1],vs[2]],color,'root-ground',witness),face([vs[0],vs[2],vs[3]],color,'root-ground',witness)];
 }
 return [];
}
function threadRibbon(a,b,width,color,kind,witness){
 const d=b.clone().sub(a);if(d.lengthSq()<1e-8)return [];
 const mid=a.clone().lerp(b,.5), axis=Math.abs(d.clone().normalize().dot(V(0,1,0)))<.9?V(0,1,0):V(1,0,0);
 const n=d.clone().cross(axis).normalize().multiplyScalar(width);
 return [face([a.clone().add(n),b.clone().add(n),b.clone().sub(n)],color,kind,witness),face([a.clone().add(n),b.clone().sub(n),a.clone().sub(n)],color,kind,witness)];
}
function sourceWitness(n){return {id:n.id,sourceHash:n.sourceHash??null,start:n.start??null,end:n.end??null,startFrame:n.startFrame??null,endFrame:n.endFrame??null,numericOnly:n.numericOnly===true};}
const validNode=n=>n?.valid===true&&!n.notComparable&&!n.visualUnsupported&&typeof n.comparisonDomain==='string'&&n.comparisonDomain.length>0&&[n.x,n.y,n.z].every(F)&&['sky','ground','horizon'].includes(n.zone)&&!n.shortOnly&&(n.scaleMs===undefined||n.scaleMs===1000);
function getCal(world,d){return world.stats?.domains?.find(x=>x.domain===d)?.calibration??(world.calibration?.comparisonDomain===d?world.calibration:null);}
function eligibleEdges(world,lookup){
 if(!['coarse','detail'].includes(world.stats?.lens)||world.stats?.projection?.includes('independent placement')||(!Array.isArray(world.stats?.domains)&&world.stats?.graphCompleteForComparablePairs!==true))return [];
 const neighbors=new Map([...lookup].map(([id,n])=>[id,new Map((n.neighborDistances??[]).filter(e=>F(e.d)&&e.d>=0).map(e=>[e.id,e.d]))]));
 const out=[],seen=new Set();
 for(const e of world.edges??[]){
  const a=lookup.get(e.a),b=lookup.get(e.b);if(!a||!b||a.id===b.id||a.comparisonDomain!==b.comparisonDomain||a.numericOnly!==b.numericOnly||!F(e.d)||e.d<0||e.d>1)continue;
  const domainRow=world.stats?.domains?.find(x=>x.domain===a.comparisonDomain);
  if(Array.isArray(world.stats?.domains)&&domainRow?.all?.graphCompleteForComparablePairs!==true)continue;
  const cal=getCal(world,a.comparisonDomain);
  if(!cal||cal.lens!==world.stats.lens||!F(cal.threshold)||e.d>cal.threshold+1e-12)continue;
  const d1=neighbors.get(a.id).get(b.id),d2=neighbors.get(b.id).get(a.id);
  if(!F(d1)||!F(d2)||Math.abs(d1-e.d)>1e-12||Math.abs(d2-e.d)>1e-12)continue;
  const [u,v]=cmp(key(a.id),key(b.id))<=0?[a,b]:[b,a],id=JSON.stringify([key(u.id),key(v.id)]);
  if(seen.has(id))continue;seen.add(id);
  out.push({id,a:u,b:v,d:e.d,threshold:cal.threshold,lens:cal.lens});
 }
 return out;
}
function groundRoot(e,t,mode,col,witness){
 const a=e.a,b=e.b,dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d<.08)return {faces:[],segments:0,gaps:0};
 const n=Math.min(40,Math.max(3,Math.ceil(d/.42))),bend=Math.min(.65,d*.12);
 const points=Array.from({length:n+1},(_,i)=>{const u=i/n,w=Math.sin(Math.PI*u)*Math.sin(2*Math.PI*u);return {x:a.x+dx*u-dz/d*bend*w,z:a.z+dz*u+dx/d*bend*w};});
 let segments=0,gaps=0;const faces=[];
 for(let i=0;i<n;i++){const vs=localGroundRibbon(t,points[i],points[i+1],.066,mode,col.root,witness);if(vs.length){faces.push(...vs);segments++;}else gaps++;}
 // This remains a relation with a display gap, never a traversable bridge.
 return {faces,segments,gaps};
}
function skyRoot(e,t,mode,col,witness){
 const a=mode==='off'?V(e.a.x,e.a.y,e.a.z):nodeBase(e.a,t).point,b=mode==='off'?V(e.b.x,e.b.y,e.b.z):nodeBase(e.b,t).point;
 if(a.distanceTo(b)<.08)return {faces:[],segments:0,gaps:0};
 // An explicitly airy, segmented thread drawn at existing anchors. No inferred
 // wind/source direction and no use of the geometric length as distance.
 const n=Math.min(24,Math.max(4,Math.ceil(Math.hypot(e.a.x-e.b.x,e.a.y-e.b.y,e.a.z-e.b.z)/1.2))),p=Array.from({length:n+1},(_,i)=>a.clone().lerp(b,i/n));
 const fs=[];let segments=0;
 for(let i=0;i<n;i++)if(i%3!==2||i===n-1){fs.push(...threadRibbon(p[i],p[i+1],.045,col.sky,'root-sky',witness));segments++;}
 return {faces:fs,segments,gaps:n-segments};
}
function rhythmWitness(n){
 const r=n.structureVisual?.rhythm;
 if(n.structureVisual?.version!=='soundrium.structure-visual.v1'||!r||r.supportSeconds!==1||r.phaseKnown!==false||!F(r.periodSeconds)||r.periodSeconds<.15-1e-9||r.periodSeconds>1/3+1e-9||!F(r.acf)||r.acf<.55||r.acf>1||!F(r.cyclesInOneSecond)||Math.abs(r.cyclesInOneSecond-1/r.periodSeconds)>1e-7||!F(n.start)||!F(n.end)||Math.abs(n.end-n.start-1)>1e-6)return null;
 return {observer:'rhythm-period-candidate',source:sourceWitness(n),periodSeconds:r.periodSeconds,acf:r.acf,cyclesInSupport:r.cyclesInOneSecond,phaseKnown:false,supportSeconds:1,meaning:'ACF candidate; visual spacing, not measured onset, musical tempo or physical length'};
}
function knots(n,t,mode,col,witness){
 // The one-second illustrated twig never becomes a new sound node. Time origin
 // is arbitrary for phase-less period candidates; only spacing is represented.
 const base=n.zone==='sky'?n.y:t.userData.heightAt(n.x,n.z);
 if(n.zone!=='sky'&&!supported(t,n.x+.45,n.z+.18))return [];
 const extent=1.35,local=u=>V(n.x+.45,base+.18+u*extent,n.z+.18);
 const map=v=>mode==='off'?v:sphereAnchor(n,t,v);
 const faces=[],axis=map(local(1)).sub(map(local(0))).normalize(),side=mode==='off'?V(1,0,0):nodeBase(n,t).frame.east.clone();
 const side2=side.clone();if(Math.abs(side2.dot(axis))>.9)side2.set(0,0,1);side2.addScaledVector(axis,-side2.dot(axis)).normalize();
 // Amber stem distinct from teal acoustic roots, and from purple score paths.
 const start=map(local(0)),end=map(local(1));
 faces.push(...threadRibbon(start,end,.024,col.rhythm,'rhythm-stem',witness));
 const count=Math.floor(1/witness.periodSeconds+1e-8);
 for(let i=1;i<=count;i++){
  const p=map(local(i*witness.periodSeconds)),r=.085,dy=axis.clone().multiplyScalar(r*.55),dx=side2.clone().multiplyScalar(r);
  faces.push(face([p.clone().sub(dx),p.clone().add(dy),p.clone().add(dx)],col.rhythm,'rhythm-knot',witness),face([p.clone().sub(dx),p.clone().add(dx),p.clone().sub(dy)],col.rhythm,'rhythm-knot',witness));
 }
 return faces;
}
/**
 * Only canonical threshold edges and validated period candidates. No new graph,
 * no place inference, no audio. recurrences are deliberately empty pending exact
 * pair-witness contract (RR/DET/LAM aggregates cannot recover endpoints).
 */
export function buildRootsPlan(world,terrain,style='garden',sphereMode='off',{selectedId=null,edgeLimit=ROOT_EDGE_CAP,nodeLimit=ROOT_NODE_CAP}={}){
 if(!world||!terrain||!['off','inside','outside'].includes(sphereMode)||!terrain.userData?.heightAt)return null;
 const col=COLORS[style]??COLORS.garden,lookup=new Map((world.nodes??[]).filter(validNode).map(n=>[n.id,n]));
 const candidates=eligibleEdges(world,lookup);
 const sameEnvironment=candidates.filter(e=>(e.a.zone==='sky')===(e.b.zone==='sky'));
 const sorted=sameEnvironment.slice().sort((a,b)=>Number(b.a.id===selectedId||b.b.id===selectedId)-Number(a.a.id===selectedId||a.b.id===selectedId)||a.d-b.d||cmp(a.id,b.id));
 const edges=[],faces=[],degree=new Map(),max=Math.max(0,Math.min(ROOT_EDGE_CAP,Number.isInteger(edgeLimit)?edgeLimit:ROOT_EDGE_CAP));
 for(const e of sorted){
  if(edges.length>=max||faces.length>=ROOT_FACE_CAP-80)break;
  if((degree.get(e.a.id)??0)>=3||(degree.get(e.b.id)??0)>=3)continue;
  const witness={kind:'texture-threshold-edge',edgeId:e.id,a:sourceWitness(e.a),b:sourceWitness(e.b),domain:e.a.comparisonDomain,lens:e.lens,distance:e.d,threshold:e.threshold,meaning:'existing threshold relation, not a traversable path, physical distance or recurrence pair'};
  const r=e.a.zone==='sky'?skyRoot(e,terrain,sphereMode,col,witness):groundRoot(e,terrain,sphereMode,col,witness);
  if(!r.faces.length)continue;
  faces.push(...r.faces);edges.push({...witness,displayedSegments:r.segments,displayGaps:r.gaps});for(const id of [e.a.id,e.b.id])degree.set(id,(degree.get(id)??0)+1);
 }
 const rhythms=[],nodes=[...lookup.values()].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId)||cmp(key(a.id),key(b.id)));
 for(const n of nodes){
  if(rhythms.length>=Math.max(0,Math.min(ROOT_NODE_CAP,Number.isInteger(nodeLimit)?nodeLimit:ROOT_NODE_CAP))||faces.length>ROOT_FACE_CAP-20)break;
  const witness=rhythmWitness(n);if(!witness)continue;
  const fs=knots(n,terrain,sphereMode,col,witness);if(!fs.length)continue;faces.push(...fs);rhythms.push({...witness,displayKnots:Math.floor(fs.filter(f=>f.kind==='rhythm-knot').length/2)});
 }
 return {version:ROOTS_VERSION,world,terrain,style,sphereMode,faces,edges,rhythms,recurrencePairs:[],stats:{eligibleEdges:candidates.length,environmentEligibleEdges:sameEnvironment.length,displayedEdges:edges.length,displayedRhythms:rhythms.length,faces:faces.length,recurrencePairs:0,unshownEdges:candidates.length-edges.length},interpretation:'teal roots and amber period-candidate knots are presentation-only; not paths for walking, score order, or new acoustic measurement'};
}
export function buildRootsLayer(plan){
 const g=new T.Group();g.name='Soundrium roots and period candidate knots';
 if(!plan)return g;
 const pos=[],colors=[];
 for(const f of plan.faces){const c=new T.Color(f.c);for(const v of f.p){pos.push(v.x,v.y,v.z);colors.push(c.r,c.g,c.b);}}
 if(pos.length){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeBoundingSphere();
 const m=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.82,depthTest:true,depthWrite:false}));m.userData={selectable:false,role:'existing texture-edge roots and period-candidate knots'};m.raycast=()=>{};g.add(m);}
 g.userData={planVersion:ROOTS_VERSION,dispose(){for(const m of g.children){m.geometry.dispose();m.material.dispose();}g.clear();}};return g;
}
function project(v,c,w,h){const eye=v.clone().applyMatrix4(c.matrixWorldInverse);if(eye.z>=-.04)return null;const p=v.clone().project(c);if(![p.x,p.y,p.z].every(F)||p.z<-1||p.z>1)return null;return {x:(p.x+1)*w/2,y:(1-p.y)*h/2,d:-eye.z};}
function insideVisible(point,camera,t){
 for(let i=1;i<10;i++){const v=camera.position.clone().lerp(point,i/10),r=v.length();if(r<1e-7)continue;const lon=Math.atan2(v.x,v.z)*43/Math.PI,lat=Math.asin(C(v.y/r,-1,1))*86/Math.PI;
 if(r>SPHERE_RADIUS-t.userData.heightAt(lon,lat)*.80+.14&&supported(t,lon,lat))return false;}
 return true;
}
export function drawRoots2D(ctx,plan,camera,{width,height,view='walk',maxFaces=ROOT_CPU_CAP}={}){
 if(!plan||view==='map'||!(width>0&&height>0))return {faces:0,roots:0,knots:0};
 camera.updateMatrixWorld(true);const out=[];
 for(const f of plan.faces){
  const p=project(f.center,camera,width,height);
  if(!p||p.x<-20||p.x>width+20||p.y<-20||p.y>height+20)continue;
  if(plan.sphereMode==='off'&&!growthTerrainVisible(f.center.clone().add(V(0,.08,0)),camera,plan.terrain))continue;
  if(plan.sphereMode==='inside'&&!insideVisible(f.center,camera,plan.terrain))continue;
  const pp=f.p.map(v=>project(v,camera,width,height));if(pp.some(x=>!x))continue;
  out.push({f,pp,d:p.d});
 }
 out.sort((a,b)=>a.d-b.d);const draw=out.slice(0,Math.max(0,Math.min(ROOT_CPU_CAP,Number.isInteger(maxFaces)?maxFaces:ROOT_CPU_CAP))).reverse();ctx.save();ctx.globalAlpha=.82;
 for(const {f,pp} of draw){ctx.beginPath();ctx.moveTo(pp[0].x,pp[0].y);ctx.lineTo(pp[1].x,pp[1].y);ctx.lineTo(pp[2].x,pp[2].y);ctx.closePath();ctx.fillStyle=f.c;ctx.fill();}
 ctx.restore();return {faces:draw.length,roots:draw.filter(x=>x.f.kind.startsWith('root')).length,knots:draw.filter(x=>x.f.kind==='rhythm-knot').length};
}
// Static viewport cache. Camera motion invalidates immediately; phase never
// affects these retrospective roots/candidate spacings. No stale highlighted ID.
export function createRootsCpuLayer(makeCanvas=null){
 const factory=makeCanvas??(()=>typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):globalThis.document?.createElement?.('canvas')??null);
 let layer=null,lastPlan=null,lastKey=null,lastResult=null;
 return {draw(ctx,plan,camera,{width,height,dpr=1,view='walk',maxFaces=ROOT_CPU_CAP}={}){
  if(!plan||view==='map')return {faces:0,roots:0,knots:0,cacheHit:false};
  camera.updateMatrixWorld(true);const k=JSON.stringify([width,height,dpr,view,maxFaces,camera.matrixWorldInverse.elements,camera.projectionMatrix.elements]);
  if(!layer)layer=factory();if(!layer)return {...drawRoots2D(ctx,plan,camera,{width,height,view,maxFaces}),cacheHit:false};
  const hit=lastPlan===plan&&k===lastKey;
  if(!hit){layer.width=Math.ceil(width*dpr);layer.height=Math.ceil(height*dpr);const c=layer.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,width,height);lastResult=drawRoots2D(c,plan,camera,{width,height,view,maxFaces});lastPlan=plan;lastKey=k;}
  ctx.drawImage(layer,0,0,width,height);return {...lastResult,cacheHit:hit};
 },clear(){layer=null;lastPlan=null;lastKey=null;lastResult=null;}};
}
