import * as THREE from './vendor/three.module.min.js';
import {stereoDistance,STEREO_VERSION} from './stereo-observer.mjs';
import {nodeBase,sphereFrame,surfacePoint,SPHERE_RADIUS} from './worldrium.mjs';
import {growthTerrainVisible} from './growth-markers.mjs';
export const STEREO_WORLD_VERSION='soundrium.stereo-world.v1';
export const STEREO_WORLD_CAP=360;
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),finite=Number.isFinite,V=(x,y,z)=>new THREE.Vector3(x,y,z);
const PAL={garden:['#73aab3','#d3ae81'],abstract:['#8bb9e4','#d7a0cb']};
const get=(m,k)=>m instanceof Map?m.get(k):m&&Object.prototype.hasOwnProperty.call(m,k)?m[k]:undefined;
function sourceOf(n){return n?.sourceHash??(typeof n?.id==='string'&&/^[a-f0-9]{64}:\d+:\d+$/.test(n.id)?n.id.split(':')[0]:null);}
function activeScale(world){const s=world?.stats?.shortWorldVersion?world.stats.physicalScaleMs:1000;return [50,250,1000].includes(s)?s:null;}
// The self-distance is a strict measurement/support proof, not a similarity
// link. Channel order is file order; visual x orientation is an art choice.
export function stereoWorldRecipe(node,observation,scale){
 if(!node||node.valid!==true||node.notComparable||![50,250,1000].includes(scale)||![node.x,node.y,node.z].every(finite)||!['ground','sky','horizon'].includes(node.zone))return null;
 if((scale===1000&&node.shortOnly)||(scale!==1000&&(node.shortOnly!==true||node.shortState!=='located'||node.scaleMs!==scale)))return null;
 const o=observation,s=o?.support;
 if(!o||o.version!==STEREO_VERSION||o.id!==node.id||o.sourceHash!==sourceOf(node)||o.scaleMs!==scale||s?.startFrame!==node.startFrame||s?.endFrame!==node.endFrame||stereoDistance(o,o)!==0)return null;
 if(Number.isSafeInteger(node.sourceRate)&&node.sourceRate!==s.sourceRate)return null;
 if(finite(node.start)&&Math.abs(node.start-s.startFrame/s.sourceRate)>1e-8||finite(node.end)&&Math.abs(node.end-s.endFrame/s.sourceRate)>1e-8)return null;
 const {E0,E1}=o.moments,total=E0+E1;
 if(!(total>0&&finite(total)))return null;
 const shares=[E0/total,E1/total],q=C(o.crossShare,-1,1);
 return {version:STEREO_WORLD_VERSION,id:node.id,sourceHash:o.sourceHash,scaleMs:scale,family:node.zone==='sky'?'twin-ribbon':'paired-leaf',sourceKind:node.numericOnly?'hypothetical-numeric':'recorded-observation',
  pairKind:s.pairKind,shares,crossShare:q,balance:o.balance,gap:.055+.24*(1-q)*.5,curve:q*.22,
  lobes:shares.map((share,channel)=>({channel,share,present:share>0,linearScale:Math.sqrt(share)})),physicalLocalization:false,
  interpretation:'raw uncentred file-channel energy shares; x handedness, gap and curve are decorative grammar, not physical location/direction'};
}
function tri(out,a,b,c,col,channel,role='lobe'){if(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq()>1e-24)out.push({p:[a,b,c],c:col,channel,role})}
function quad(out,a,b,c,d,col,channel,role='lobe'){tri(out,a,b,c,col,channel,role);tri(out,a,c,d,col,channel,role)}
function mix(col,other,t){return '#'+new THREE.Color(col).lerp(new THREE.Color(other),t).getHexString();}
// Energy shares scale both leaf/ribbon in-plane dimensions by sqrt(Eshare).
// Actual model surface areas (excluding tiny stalk) are consequently linear
// in share; no minimum width fabricates a zero-energy channel.
export function stereoWorldGeometry(recipe,style='garden'){
 if(recipe?.version!==STEREO_WORLD_VERSION)return null;
 const out=[],palette=PAL[style]??PAL.garden,sky=recipe.family==='twin-ribbon';
 for(const l of recipe.lobes){if(!l.present||!(l.linearScale>0))continue;
  const sign=l.channel===0?-1:1,a=l.linearScale,c=palette[l.channel],ridgeColor=mix(c,'#fff7d6',.34),root=V(sign*recipe.gap,sky?.03:.13,0);
  // Centerline is symmetric by channel, so relative area scaling independent
  // of the crossShare curvature parameter. Fixed file-channel orientation.
  const point=(t,k)=>{
    const width=(sky?.15:.22)*Math.sin(Math.PI*t),x=sign*(sky?1.40:1.05)*t,y=sky?.20*Math.sin(2*Math.PI*t+recipe.curve*t):.25*t+.32*Math.sin(Math.PI*t),z=recipe.curve*Math.sin(Math.PI*t)*sign;
    const ridge=.08*Math.sin(Math.PI*t)*(1-Math.abs(k));
    return root.clone().add(V(x,y+ridge+(sky?k*width*.55:0),z+sign*k*width).multiplyScalar(a));
  };
  const N=sky?5:4;
  for(let j=0;j<N;j++){const t0=j/N,t1=(j+1)/N;
   const L0=point(t0,-1),R0=point(t0,1),M0=point(t0,0),L1=point(t1,-1),R1=point(t1,1),M1=point(t1,0);
   quad(out,L0,M0,M1,L1,c,l.channel);quad(out,M0,R0,R1,M1,ridgeColor,l.channel);
  }
  if(!sky){const r=root,base=V(sign*recipe.gap*.38,.025,0),w=.021*a;quad(out,base.clone().add(V(-w,0,0)),r.clone().add(V(-w,0,0)),r.clone().add(V(w,0,0)),base.clone().add(V(w,0,0)),mix(c,'#567e69',.48),l.channel,'stem');}
 }
 const area=[0,0];
 for(const f of out)if(f.role==='lobe')area[f.channel]+=f.p[1].clone().sub(f.p[0]).cross(f.p[2].clone().sub(f.p[0])).length()*.5;
 return {faces:out,area,lobeCount:recipe.lobes.filter(l=>l.present).length};
}
function place(node,recipe,terrain,style,sphereMode){
 const sky=node.zone==='sky',sphere=sphereMode!=='off',H=terrain?.userData?.heightAt,S=terrain?.userData?.supportAt,water=terrain?.userData?.waterLevel??-.08;
 if(!sky&&(!H||!S||S(node.x,node.z)<=.008||H(node.x,node.z)<=water+.015))return null;
 const origin=sphere?nodeBase(node,terrain).point:V(node.x,sky?node.y:H(node.x,node.z),node.z),frame=sphere?sphereFrame(node.x,node.z):null;
 const a=recipe.scaleMs===50?.55:recipe.scaleMs===250?.72:1.06;
 const map=v=>{
  const dx=v.x*a,dy=(v.y+.035)*a,dz=v.z*a;
  if(sky)return sphere?origin.clone().addScaledVector(frame.east,dx).addScaledVector(frame.inward,dy).addScaledVector(frame.north,dz):origin.clone().add(V(dx,dy,dz));
  const x=node.x+dx,z=node.z+dz;if(S(x,z)<=.008||H(x,z)<=water+.015)return null;
  const y=H(x,z)+dy;return sphere?surfacePoint(x,z,y):V(x,y,z);
 };
 const local=stereoWorldGeometry(recipe,style),faces=[];
 for(const f of local.faces){const p=f.p.map(map);if(p.every(Boolean)&&p.every(v=>v.toArray().every(finite)))faces.push({...f,p});}
 if(!faces.length)return null;
 return {id:node.id,scaleMs:recipe.scaleMs,origin,recipe,faces,localArea:local.area,lobeCount:local.lobeCount,zone:node.zone};
}
// Optional caller-supplied ID map; no analysis, source fetching or derived
// stereo from mono feature vectors. Only current independent scale.
export function buildStereoWorldPlan(world,terrain,stereoById,style='garden',sphereMode='off'){
 const scale=activeScale(world),accents=[],seen=new Set();let valid=0;
 if(scale!==null)for(const n of world.nodes??[]){
  if(seen.has(n.id))continue;seen.add(n.id);
  // Explicit ID map is authoritative; don't fall back if an entry is missing.
  const observed=stereoById===null||stereoById===undefined?n.stereo??null:get(stereoById,n.id),recipe=stereoWorldRecipe(n,observed,scale);
  if(!recipe)continue;valid++;
  if(accents.length>=STEREO_WORLD_CAP)continue;
  const p=place(n,recipe,terrain,style,sphereMode);if(p)accents.push(p);
 }
 return {version:STEREO_WORLD_VERSION,scaleMs:scale,style,sphereMode,accents,stats:{supported:valid,rendered:accents.length,omitted:valid-accents.length,faces:accents.reduce((s,a)=>s+a.faces.length,0)},meaning:'decorative file-channel pair relation, existing observation IDs only, no physical stereo bearing'};
}
export function buildStereoWorldLayer(plan){
 const group=new THREE.Group();group.name='Stereo file-channel relation | decorative wings';const positions=[],colors=[];
 for(const a of plan?.accents??[])for(const f of a.faces){const color=new THREE.Color(f.c);for(const v of f.p){positions.push(v.x,v.y,v.z);colors.push(color.r,color.g,color.b);}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82,metalness:0,depthWrite:true,depthTest:true});
 const mesh=new THREE.Mesh(geo,mat);mesh.raycast=()=>{};mesh.userData={role:'stereo-observation-ornament',selectable:false,evidence:false,nodeIds:[]};group.add(mesh);group.visible=positions.length>0;
 group.userData={role:'stereo-observation-ornament',selectable:false,evidence:false,scaleMs:plan?.scaleMs,stats:plan?.stats,dispose(){group.visible=false;group.remove(mesh);geo.dispose();mat.dispose();}};return group;
}
function projection(v,c,w,h){const z=-v.clone().applyMatrix4(c.matrixWorldInverse).z,q=v.clone().project(c);if(z<=Math.max(.08,c.near)||z>=c.far||![q.x,q.y,q.z].every(finite)||q.z< -1||q.z>1)return null;return {x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h,d:z};}
function insideVisible(v,c,t){const H=t?.userData?.heightAt,S=t?.userData?.supportAt;if(!H||!S)return true;
 for(let i=1;i<=12;i++){const q=c.position.clone().lerp(v,i/13),r=q.length();if(r<1e-5)continue;const x=Math.atan2(q.x,q.z)/Math.PI*43,z=Math.asin(C(q.y/r,-1,1))/(Math.PI/2)*43;if(S(x,z)>.008&&r>SPHERE_RADIUS-H(x,z)*.80+.24)return false;}return true;}
export function drawStereoWorld2D(ctx,plan,camera,opts={}){
 const w=opts.width,h=opts.height,t=opts.terrain,mode=plan?.sphereMode??'off';if(!plan||!camera||!(w>0&&h>0)||opts.view==='map')return {windows:0,faces:0};
 camera.updateMatrixWorld(true);const patches=[];let windows=0;
 for(const a of plan.accents){const p=projection(a.origin,camera,w,h);if(!p||p.x< -50||p.x>w+50||p.y< -50||p.y>h+50)continue;
  const size=h*(a.scaleMs===50?.55:a.scaleMs===250?.72:1.06)/(Math.max(1,p.d)*2*Math.tan(THREE.MathUtils.degToRad(camera.fov??60)/2));if(size<1.5)continue;
  if(mode==='off'&&!growthTerrainVisible(a.origin.clone().add(V(0,.1,0)),camera,t))continue;
  if(mode==='inside'&&!insideVisible(a.origin,camera,t))continue;
  if(typeof opts.isOccluded==='function'&&opts.isOccluded(a.origin)!==false)continue;
  let drawn=0;for(const f of a.faces){const pp=f.p.map(v=>projection(v,camera,w,h));if(!pp.every(Boolean))continue;if(pp.every(q=>q.x<0)||pp.every(q=>q.x>w)||pp.every(q=>q.y<0)||pp.every(q=>q.y>h))continue;
   const n=f.p[1].clone().sub(f.p[0]).cross(f.p[2].clone().sub(f.p[0])).normalize(),c=new THREE.Color(f.c).multiplyScalar(.82+.18*Math.abs(n.dot(V(-.4,.8,.32).normalize())));
   patches.push({p:pp,c:'#'+c.getHexString(),d:pp.reduce((s,v)=>s+v.d,0)/3});drawn++;
  }if(drawn)windows++;
 }
 patches.sort((a,b)=>b.d-a.d);ctx.save();for(const f of patches){ctx.beginPath();ctx.moveTo(f.p[0].x,f.p[0].y);ctx.lineTo(f.p[1].x,f.p[1].y);ctx.lineTo(f.p[2].x,f.p[2].y);ctx.closePath();ctx.fillStyle=f.c;ctx.fill();}ctx.restore();
 return {windows,faces:patches.length};
}
// Optional transparent static overlay cache for CPU phase animation. A camera
// change never reuses old projection. Caller may simply use drawStereoWorld2D.
export function createStereoWorldCpuLayer(makeCanvas=null){
 const factory=makeCanvas??(()=>typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):globalThis.document?.createElement?.('canvas')??null);
 let canvas=null,lastKey=null,lastPlan=null,lastStats=null;
 return {draw(ctx,plan,camera,opts={}){
  if(!plan||!camera||opts.view==='map')return {windows:0,faces:0,cacheHit:false};
  if(typeof opts.isOccluded==='function')return {...drawStereoWorld2D(ctx,plan,camera,opts),cacheHit:false};
  camera.updateMatrixWorld(true);
  const {width:w,height:h}=opts,dpr=opts.dpr??1;if(!(w>0&&h>0&&dpr>0))return {windows:0,faces:0,cacheHit:false};
  const key=[w,h,dpr,opts.view,...camera.matrixWorld.elements,...camera.projectionMatrix.elements].join('|');
  if(canvas&&lastKey===key&&lastPlan===plan){ctx.drawImage(canvas,0,0,w,h);return {...lastStats,cacheHit:true};}
  if(!canvas)try{canvas=factory()}catch{canvas=null;}
  if(!canvas)return {...drawStereoWorld2D(ctx,plan,camera,opts),cacheHit:false};
  const sub=canvas.getContext('2d',{alpha:true});if(!sub){canvas=null;return {...drawStereoWorld2D(ctx,plan,camera,opts),cacheHit:false};}
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);sub.setTransform(dpr,0,0,dpr,0,0);lastStats=drawStereoWorld2D(sub,plan,camera,opts);lastKey=key;lastPlan=plan;ctx.drawImage(canvas,0,0,w,h);return {...lastStats,cacheHit:false};
 },clear(){canvas=null;lastKey=null;lastPlan=null;lastStats=null;}};
}
