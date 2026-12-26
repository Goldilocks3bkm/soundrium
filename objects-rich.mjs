import * as THREE from './vendor/three.module.min.js';
import { sceneRecipe,stateAt,paintAt,MARK_COLORS,RECIPE_VERSION } from './scene-recipe-rich.mjs';
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const asColor=(hsl)=>new THREE.Color().setHSL(hsl.h,hsl.s,hsl.l,THREE.SRGBColorSpace);
function pigment(recipe,abstract){return asColor(paintAt(recipe,null,abstract).base)}
function random(seed,i){let z=Math.imul((seed??177)+1234,1597334677)+Math.imul(i+123,3812015801)|0;z=Math.imul(z^(z>>>16),0x45d9f3b);return((z^(z>>>16))>>>0)/4294967296}
function swirlGeo(low=false){const p=[],n=low?24:36;for(let i=0;i<=n;i++){const t=i/n;p.push(new THREE.Vector2(i===n?0:(.58*Math.pow(1-t,.7)+.04)*(.87+.13*Math.cos(t*Math.PI*8)),t*1.03))}return new THREE.LatheGeometry(p,low?16:24)}
function spiralGeo(low=false){class Spiral extends THREE.Curve{getPoint(t,o=new THREE.Vector3()){const r=.58*Math.pow(1-t,.7)+.04,a=t*8*Math.PI;return o.set(r*Math.cos(a),t*1.03,r*Math.sin(a));}}return new THREE.TubeGeometry(new Spiral(),low?40:68,.025,low?4:5,false)}
function bellGeo(low=false){const p=[new THREE.Vector2(0,.68),new THREE.Vector2(.18,.62),new THREE.Vector2(.32,.3),new THREE.Vector2(.56,.04),new THREE.Vector2(.58,-.05),new THREE.Vector2(.49,-.1),new THREE.Vector2(.35,.14),new THREE.Vector2(.12,.52),new THREE.Vector2(0,.60)];return new THREE.LatheGeometry(p,low?12:20)}
function petalGeo(low=false){const g=new THREE.SphereGeometry(1,low?8:10,low?6:8),a=g.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i);a.setXYZ(i,x*(.80-.16*y),y,z*.34+.19*(1-y*y));}a.needsUpdate=true;g.computeVertexNormals();return g}
function part(type,x,y,z,sx,sy,sz,c,opts={}){return {type,x,y,z,sx,sy,sz,c:new THREE.Color(c),...opts}}
const Y=new THREE.Vector3(0,1,0);
function branch(parts,a,b,width,color,opt={}){const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),m=new THREE.Vector3(...a).addScaledVector(v,.5);const q=new THREE.Quaternion().setFromUnitVectors(Y,v.clone().normalize());parts.push(part('stem',m.x,m.y,m.z,width,v.length(),width,color,{q,...opt}));}
const petal=(parts,x,y,z,sx,sy,sz,c,rz=0,ry=0)=>parts.push(part('sphere',x,y,z,sx,sy,sz,c,{rz,ry,bloom:true}));
function makeParts(n,recipe,abstract){
 const p=[],f=recipe.family, s=recipe.scale,h=recipe.height,c=pigment(recipe,abstract),cream=c.clone().lerp(new THREE.Color('#fff8dc'),.25),leaf=new THREE.Color(abstract?'#78a8bb':'#749f7f').lerp(c,.25),wood=new THREE.Color(abstract?'#9292b2':'#9e9470');
 const b=(...a)=>branch(p,...a),a=(...args)=>p.push(part(...args));
 const bands=recipe.bands,center=recipe.shapeFields?.crownCenter,bal=recipe.shapeFields?.temporalBalance;
 const pair=j=>bands?(bands[2*j].mass+bands[2*j+1].mass):null;
 const morphMarks=(cap,rw)=>{
  if(!recipe.micro||!recipe.microCounts)return;
  const [nh,np,nr]=recipe.microCounts,m=recipe.micro,y=cap;
  // Same bounded 12 decorative marks, now a continuous relief width/depth within each role.
  for(let i=0;i<nh;i++){const t=(i+.5)/Math.max(1,nh),r=rw*(.70+.20*Math.sin(t*Math.PI))*(.9+.2*m.H);a('ring',0,y+(t-.5)*s*.39,0,r,r,1,MARK_COLORS.H,{rx:Math.PI/2,bloom:true,mark:true});}
  for(let i=0;i<np;i++){const t=i*2*Math.PI/Math.max(1,np);a('line',rw*Math.cos(t),y,rw*Math.sin(t),s*(.012+.035*m.P),s*(.10+.30*m.P),s*(.012+.035*m.P),MARK_COLORS.P,{bloom:true,mark:true});}
  for(let i=0;i<nr;i++){const t=2*Math.PI*random(n.geometry?.seed,i+31),rr=s*(.035+.075*m.R);a('sphere',rw*.84*Math.cos(t),y+s*(random(n.geometry?.seed,i+60)-.45)*.5,rw*.84*Math.sin(t),rr,rr,rr,MARK_COLORS.R,{bloom:true,mark:true});}
 };
 // Eight fixed local features; widths/lengths are bounded transforms of stored band mass.
 // Decorative orientation is fixed, never an estimated direction; only one selectable source ID.
 const petalCrown=(y,r)=>{if(!bands)return;for(const q of bands){const t=q.band*Math.PI/4,rr=r*(.82+.22*q.length),dy=(center===null||center===undefined?0:(center-.96)*s*.25)+(bal===null||bal===undefined?0:bal*Math.cos(t)*s*.14);a('petal',rr*Math.cos(t),y+dy,rr*Math.sin(t),s*q.width*.40,s*q.length*.52,s*.19,c.clone().lerp(cream,.22+.28*q.mass),{ry:-t+Math.PI/2,rz:.64*Math.cos(t),rx:.50*Math.sin(t),bloom:true,band:q.band});}};
 if(n.zone==='sky'){
  // Each sky object is a single observation, including its decorative pieces.
  const sy=s*.55;
  if(f==='cloud'||f==='veil'){
   for(let j=0;j<4;j++){const t=(j-1.5);a('cloud',t*sy*.8,Math.sin(j*1.3)*sy*.17,0,sy*(.72+(pair(j)??.25)*1.15),sy*(f==='veil'?.19:.41)*(.85+(pair(j)??.25)*.6),sy*.65,cream,{bloom:true,light:true});}
   if(f==='veil')for(let j=0;j<4;j++)a('line',(-1.2+.8*j)*sy,-sy*.4,0,.028,sy*.8,.028,c,{bloom:true,light:true});
  }else if(f==='ribbon'){
   for(let j=0;j<8;j++){const q=bands?.[j],x=(j-3.5)*sy*.47,y=Math.sin(j*.72)*sy*(.24+.34*(q?.length??.5));a('cloud',x,y,0,sy*(.50+.50*(q?.width??.5)),sy*(.09+.20*(q?.length??.5)),sy*.4,c.clone().lerp(cream,j/9),{rz:.21*Math.cos(j*.72),bloom:true,light:true,band:q?.band});}
  }else if(f==='rain'){
   for(let j=0;j<8;j++){const q=bands?.[j],x=(j-3.5)*sy*.37,y=(random(n.geometry?.seed,j+11)-.5)*sy*1.7;a('drop',x,y,0,sy*(.08+.12*(q?.width??.5)),sy*(.19+.27*(q?.length??.5)),sy*.12,cream,{rain:true,light:true,band:q?.band});}
   a('ring',0,sy*.55,0,sy*.98,sy*.98,1,c,{rx:Math.PI/2,light:true});
  }else{a('gem',0,0,0,sy*.44,sy*.78,sy*.44,cream,{bloom:true,light:true});for(let j=0;j<8;j++){const q=bands?.[j],t=j*Math.PI/4,r=sy*(.64+.38*(q?.length??.5));a('gem',Math.cos(t)*r,Math.sin(t)*r,0,sy*(.08+.10*(q?.width??.5)),sy*(.12+.24*(q?.length??.5)),sy*.12,c,{bloom:true,light:true,band:q?.band});}}
  morphMarks(0,sy*.7);a('gem',0,0,0,.12,.18,.12,'#fff4c8',{light:true});return {parts:p,anchorY:0};
 }
 // Ground: flora silhouettes have local measured rules, not semantic classifications.
 const stm=(x,y,z,u,v,wth=.075)=>b([0,0,0],[x,y,z],wth*s,u||leaf);
 const leaves=(y,sz=.45)=>{for(let j=0;j<2;j++){const q=(j?1:-1),x=q*sz*s*.6;petal(p,x,y+(.13*j)*s,0,sz*s,.075*s,.21*s,leaf,q*.46,.14*j)}};
 let cap=h;
 switch(f){
  case 'swirl':
   cap=h*.82;stm(0,cap,0,leaf);leaves(cap*.45);a('cone',0,cap+.22*s,0,.43*s,.57*s,.43*s,'#c5a47b',{rz:Math.PI,bloom:true});
   a('swirl',0,cap+.5*s,0,s*.86,s*.91,s*.86,cream,{bloom:true});a('spiral',0,cap+.5*s,0,s*.88,s*.92,s*.88,'#fff3d0',{bloom:true});petalCrown(cap+.5*s,s*.48);cap+=s*.94;break;
  case 'bell':
   cap=h*.98;stm(0,cap,0,leaf);leaves(cap*.5);a('bell',0,cap,0,s*.94,s*.92,s*.94,cream,{rz:Math.PI,bloom:true});a('sphere',0,cap-.48*s,0,.10*s,.17*s,.1*s,'#ebc88d',{bloom:true,light:true});
   petalCrown(cap-s*.08,s*.48);cap-=s*.2;break;
  case 'reed':
   for(let j=0;j<4;j++){let x=(j-1.5)*s*.33,y=h*(.58+.11*j+.4*(pair(j)??.25)),z=(j%2-.5)*s*.3;b([0,0,0],[x,y,z],.041*s,leaf);
    for(let k=0;k<2;k++){const q=bands?.[2*j+k];a('petal',x+(k?-.13:.14)*s,y+k*.20*s,z,s*(.10+.18*(q?.width??.5)),s*(.19+.36*(q?.length??.5)),.13*s,cream,{rz:k?.42:-.38,bloom:true,band:q?.band});}
   }cap=h*1.2;break;
  case 'tree':
   cap=h*1.32;stm(0,cap*.88,0,wood,null,.12);for(let j=0;j<4;j++){const t=j*Math.PI/2+.4,r=s*(.44+.80*(pair(j)??.25)),xx=Math.cos(t)*r,zz=Math.sin(t)*r,yy=cap*(.59+.27*(pair(j)??.25));b([0,cap*.45,0],[xx,yy,zz],.062*s,wood);for(let k=0;k<2;k++){const q=bands?.[2*j+k],a0=t+(k-.5)*.5;a('petal',xx+Math.cos(a0)*s*.17,yy,zz+Math.sin(a0)*s*.17,s*(.26+.35*(q?.width??.5)),s*(.26+.50*(q?.length??.5)),s*.30,leaf.clone().lerp(cream,.33+k*.2),{bloom:true,ry:-a0,rz:(k-.5)*.45,band:q?.band});}}
   petal(p,0,cap,0,s*.72,s*.62,s*.67,leaf.clone().lerp(cream,.31));break;
  case 'shelf':
   for(let j=0;j<3;j++){const x=(j-1)*s*.62,y=h*(.37+.19*j),z=(j%2-.5)*s*.7;b([x,0,z],[x,y,z],.13*s,wood);
    a('cap',x,y,z,s*.61,s*.35,s*.61,c.clone().lerp(cream,.2*j),{bloom:true});a('sphere',x,y-.1*s,z,s*.58,s*.075,s*.58,'#efe3bd',{bloom:true});
   }petalCrown(h*.77,s*.57);cap=h*.82;break;
  case 'crystal':
   cap=h*.93;for(let j=0;j<8;j++){const q=bands?.[j],theta=j*Math.PI/4,rr=s*(.35+.26*(q?.length??.5)),xx=Math.cos(theta)*rr,zz=Math.sin(theta)*rr,yy=cap*(.39+.65*(q?.length??.5));const width=s*(.12+.27*(q?.width??.5));a('gem',xx,yy*.63,zz,width,yy*.72,width,c.clone().lerp(cream,.22+(j%2)*.3),{rx:.15*Math.sin(theta),rz:.23*Math.cos(theta),bloom:true,band:q?.band});}a('gem',0,cap*.60,0,s*.24,cap*.60,s*.24,cream,{bloom:true});break;
 }
 morphMarks(cap*.85,s*.7);
 a('ring',0,.035,0,s*.75,s*.75,1,c,{rx:-Math.PI/2,light:true,groundRing:true,selectable:false});
 return {parts:p,anchorY:cap};
}
export function buildObjects(world,terrain,style='garden'){
 const g=new THREE.Group();g.name='Soundrium scene recipes · flora and sky';
 const abstract=style==='abstract', batches=new Map(),loc=new Map(),recipes=new Map(),anchorInfo=new Map(), valid=world.nodes.filter(n=>n.valid===true&&!n.notComparable&&n.zone);
 for(const n of valid){
  const recipe=n.recipe?.version===RECIPE_VERSION?n.recipe:sceneRecipe(n),base=n.zone==='sky'?n.y:terrain.userData.heightAt(n.x,n.z);
  recipes.set(n.id,recipe);const {parts,anchorY}=makeParts(n,recipe,abstract);loc.set(n.id,new THREE.Vector3(n.x,base+anchorY,n.z));anchorInfo.set(n.id,{n,base,anchorY});
  for(const p of parts){const key=p.type+'|'+(p.selectable===false?'no':'yes');if(!batches.has(key))batches.set(key,[]);batches.get(key).push({...p,n,recipe,base})}
 }
 // With large gardens, reduce only surface tessellation: no observation or mark is removed.
 const low=valid.length>64;
 const shapes={stem:()=>new THREE.CylinderGeometry(.68,1,1,low?5:7),line:()=>new THREE.CylinderGeometry(1,1,1,low?4:5),cone:()=>new THREE.ConeGeometry(1,1,low?9:12),sphere:()=>new THREE.SphereGeometry(1,low?8:11,low?6:8),cap:()=>new THREE.SphereGeometry(1,low?12:16,low?6:8,0,Math.PI*2,0,Math.PI/2),cloud:()=>new THREE.SphereGeometry(1,low?8:11,low?5:7),petal:()=>petalGeo(low),gem:()=>new THREE.OctahedronGeometry(1,0),drop:()=>new THREE.OctahedronGeometry(1,0),ring:()=>new THREE.TorusGeometry(1,.026,low?3:4,low?18:26),bell:()=>bellGeo(low),swirl:()=>swirlGeo(low),spiral:()=>spiralGeo(low)};
 const active=[],temp=new THREE.Object3D(),v=new THREE.Vector3(),q=new THREE.Quaternion(),sway=new THREE.Quaternion(),zaxis=new THREE.Vector3(0,0,1),color=new THREE.Color();
 for(const [key,entries] of batches){
  const [type,pick]=key.split('|');const light=['cloud','drop','ring'].includes(type);const mat=light?new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false,transparent:type==='cloud'||type==='ring',opacity:type==='cloud'?.79:type==='ring'?.68:1,depthWrite:type!=='cloud'&&type!=='ring'}):new THREE.MeshStandardMaterial({color:0xffffff,roughness:.78,metalness:abstract?.13:0});
  const mesh=new THREE.InstancedMesh(shapes[type](),mat,entries.length);mesh.name=type;mesh.userData={nodeIds:entries.map(e=>e.n.id),selectable:pick==='yes'};mesh.frustumCulled=false;g.add(mesh);active.push({mesh,entries});
 }
 function update(phase,reduce=false){
  const states=new Map(),paints=new Map();for(const [id,r] of recipes){const st=stateAt(r,reduce?.5:phase);states.set(id,st);const paint=paintAt(r,st,abstract);paints.set(id,{accent:paint.accent?asColor(paint.accent):null,mix:paint.mix});
   const {n,base,anchorY}=anchorInfo.get(id),isSky=n.zone==='sky';const angle=st.bend*(isSky?.26:.18);
   // Same anchor Map instance; update its contents to the observed-local pose.
   loc.get(id).set(n.x-anchorY*st.growthScale*Math.sin(angle)+(isSky?st.bend*.7:0),base+anchorY*st.growthScale*Math.cos(angle),n.z);}
  for(const {mesh,entries} of active){
   for(let i=0;i<entries.length;i++){
    const e=entries[i],st=states.get(e.n.id),isSky=e.n.zone==='sky',bend=e.groundRing?0:st.bend*(isSky?.26:.18);
    sway.setFromAxisAngle(zaxis,bend);
    const localDelta=Number.isInteger(e.band)&&st.bandDelta?st.bandDelta[e.band]:0,localScale=1+.40*C(localDelta,-.7,.7);const bloom=e.bloom?st.open:1,extra=e.rain?st.spread*.7:0, grow=e.groundRing?1:st.growthScale;
    // Whole local plant first extends around its rooted base, preserving joins.
    // Opening expands its flower parts only, and Motion adds signed sway.
    v.set(e.x,e.y-extra,e.z).multiplyScalar(grow).applyQuaternion(sway);if(isSky)v.x+=st.bend*.7;if(e.groundRing)v.set(0,e.y,0);
    temp.position.set(e.n.x+v.x,e.base+v.y,e.n.z+v.z);temp.scale.set(e.sx*grow*bloom*localScale*(e.groundRing?1+st.glow*.3:1),e.sy*grow*(e.bloom?.7+.3*bloom:1)*(e.groundRing?1+st.glow*.3:1),e.sz*grow*bloom*localScale);
    if(e.q)q.copy(e.q);else q.setFromEuler(new THREE.Euler(e.rx||0,e.ry||0,e.rz||0));temp.quaternion.copy(sway).multiply(q);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);
    color.copy(e.c);const paint=paints.get(e.n.id);if(e.bloom&&!e.mark&&paint.accent)color.lerp(paint.accent,paint.mix);if(e.light)color.lerp(new THREE.Color('#fff5c9'),st.glow*.45);mesh.setColorAt(i,color);
   }mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
 }
 update(0);
 // Bounding data includes dynamic maximum motion; picking relies on these instance matrices.
 for(const {mesh} of active){mesh.computeBoundingSphere();if(mesh.boundingSphere)mesh.boundingSphere.radius+=5}
 g.userData={recipeVersion:RECIPE_VERSION,tessellation:low?'bounded-large-garden':'standard',positions:loc,recipes,groundDisplayed:valid.filter(n=>n.zone!=='sky').length,skyDisplayed:valid.filter(n=>n.zone==='sky').length,update};return g;
}
