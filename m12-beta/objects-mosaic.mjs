import {intentOf,visualRecipe} from './scene-intent.mjs';
import {exhaustPreparation} from './m10-staged-preparation.mjs';
import {createSceneDisposer} from './render-stability.mjs';
import * as THREE from './vendor/three.module.min.js';
import { sceneRecipe,stateAt,paintAt,MARK_COLORS,RECIPE_VERSION } from './scene-recipe-mosaic.mjs';
import {mosaicParts} from './mosaic-parts.mjs';
import {paintM6Plan,m6ColorLightness} from './swirl-parts.mjs';
import {m6TopologyParts} from './m6-topology-parts.mjs';
import {m7TopologyParts,m7PrefixPlan} from './m7-topology-parts.mjs';
import {usesM7LocalReveal,m7RevealPhase} from './m7-silhouette.mjs';
import {planM7X5LocalObject,usesM7X5LocalReveal} from './m7-x5-local-plan.mjs';
import {M7_R1_LOCAL_REPAIR_VERSION,planM7R1LocalObject} from './m7r1-local-plan.mjs';
import {M7_R2B_LAYER_VERSION,planM7R2BLocalObject} from './m7-r2b-local-layer.mjs';
import {M7_R3_WALL_VERSION,planM7R3LocalObject} from './m7-r3-local-wall.mjs';
import {finalizeM7R3Wall} from './m7-r3-wall-final-proof.mjs';
import {buildM7R2BTransport} from './m7-x5-render-plan.mjs';
import {worldriumLayout} from './worldrium-mosaic.mjs';
import {verifyM7X5OwnerPose} from './m7-x5-local-mesh.mjs';
import {m6SkyObjectParts,m6SkyState} from './m6-sky-objects.mjs';
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const asColor=(hsl)=>new THREE.Color().setHSL(hsl.h,hsl.s,hsl.l,THREE.SRGBColorSpace);
function pigment(recipe,abstract){return asColor(paintAt(recipe,null,abstract).base)}
function random(seed,i){let z=Math.imul((seed??177)+1234,1597334677)+Math.imul(i+123,3812015801)|0;z=Math.imul(z^(z>>>16),0x45d9f3b);return((z^(z>>>16))>>>0)/4294967296}
function swirlGeo(low=false){const p=[],n=low?24:36;for(let i=0;i<=n;i++){const t=i/n;p.push(new THREE.Vector2(i===n?0:(.58*Math.pow(1-t,.7)+.04)*(.87+.13*Math.cos(t*Math.PI*8)),t*1.03))}return new THREE.LatheGeometry(p,low?16:24)}
function spiralGeo(low=false){class Spiral extends THREE.Curve{getPoint(t,o=new THREE.Vector3()){const r=.58*Math.pow(1-t,.7)+.04,a=t*8*Math.PI;return o.set(r*Math.cos(a),t*1.03,r*Math.sin(a));}}return new THREE.TubeGeometry(new Spiral(),low?40:68,.025,low?4:5,false)}
function bellGeo(low=false){const p=[new THREE.Vector2(0,.68),new THREE.Vector2(.18,.62),new THREE.Vector2(.32,.3),new THREE.Vector2(.56,.04),new THREE.Vector2(.58,-.05),new THREE.Vector2(.49,-.1),new THREE.Vector2(.35,.14),new THREE.Vector2(.12,.52),new THREE.Vector2(0,.60)];return new THREE.LatheGeometry(p,low?12:20)}
function petalGeo(low=false){const g=new THREE.SphereGeometry(1,low?8:10,low?6:8),a=g.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i);a.setXYZ(i,x*(.80-.16*y),y,z*.34+.19*(1-y*y));}a.needsUpdate=true;g.computeVertexNormals();return g}
// Thin folds have deliberately simple silhouettes: no texture image or source classifier.
function foldedGeo(){const vertices=[],index=[],cols=9,rows=5;for(let j=0;j<rows;j++){const t=j/(rows-1),w=.12+.88*Math.sin(Math.PI*t);for(let i=0;i<cols;i++){const u=i/(cols-1)*2-1;vertices.push(u*w,2*t-1,.12*(i%2===0?1:-1)*Math.sin(Math.PI*t)+.20*Math.sin(Math.PI*t));}}for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){const a=j*cols+i,b=a+cols;index.push(a,a+1,b,b,a+1,b+1);}let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(index);g.computeVertexNormals();return g}
function crescentGeo(low=false){const n=low?18:30,v=[],ix=[];for(let j=0;j<=n;j++){const t=j/n,a=-1.1+t*4.9,r=1,w=.035+.34*Math.sin(Math.PI*t);for(const q of [r-w,r])v.push(Math.cos(a)*q,Math.sin(a)*q,0)}for(let j=0;j<n;j++){let i=2*j;ix.push(i,i+1,i+2,i+2,i+1,i+3)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return g}
function part(type,x,y,z,sx,sy,sz,c,opts={}){return {type,x,y,z,sx,sy,sz,c:new THREE.Color(c),...opts}}
const Y=new THREE.Vector3(0,1,0);
function branch(parts,a,b,width,color,opt={}){const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),m=new THREE.Vector3(...a).addScaledVector(v,.5);const q=new THREE.Quaternion().setFromUnitVectors(Y,v.clone().normalize());parts.push(part('stem',m.x,m.y,m.z,width,v.length(),width,color,{q,...opt}));}
const petal=(parts,x,y,z,sx,sy,sz,c,rz=0,ry=0)=>parts.push(part('sphere',x,y,z,sx,sy,sz,c,{rz,ry,bloom:true}));
function makeParts(n,recipe,abstract){
 const p=[],f=recipe.family, s=recipe.scale,h=recipe.height,c=pigment(recipe,abstract),cream=c.clone().lerp(new THREE.Color('#fff8dc'),.25),leaf=new THREE.Color(abstract?'#78a8bb':'#749f7f').lerp(c,.25),wood=new THREE.Color(abstract?'#9292b2':'#9e9470');
 const b=(...a)=>branch(p,...a),a=(...args)=>p.push(part(...args));
 const bands=recipe.bands,center=recipe.shapeFields?.crownCenter,bal=recipe.shapeFields?.temporalBalance;
 const pair=j=>bands?(bands[2*j].mass+bands[2*j+1].mass):null;
 const morphMarks=(cap,rw,ox=0,oz=0,detailScale=1)=>{
  if(!recipe.micro||!recipe.microCounts)return;
  const [nh,np,nr]=recipe.microCounts,m=recipe.micro,y=cap;
  // Same bounded 12 decorative marks, now a continuous relief width/depth within each role.
  for(let i=0;i<nh;i++){const t=(i+.5)/Math.max(1,nh),r=rw*(.70+.20*Math.sin(t*Math.PI))*(.9+.2*m.H);a('ring',ox,y+(t-.5)*s*.39*detailScale,oz,r,r,1,MARK_COLORS.H,{rx:Math.PI/2,bloom:true,mark:true});}
  for(let i=0;i<np;i++){const t=i*2*Math.PI/Math.max(1,np);a('line',ox+rw*Math.cos(t),y,oz+rw*Math.sin(t),s*(.012+.035*m.P)*detailScale,s*(.10+.30*m.P)*detailScale,s*(.012+.035*m.P)*detailScale,MARK_COLORS.P,{bloom:true,mark:true});}
  for(let i=0;i<nr;i++){const t=2*Math.PI*random(n.geometry?.seed,i+31),rr=s*(.035+.075*m.R)*detailScale;a('sphere',ox+rw*.84*Math.cos(t),y+s*(random(n.geometry?.seed,i+60)-.45)*.5*detailScale,oz+rw*.84*Math.sin(t),rr,rr,rr,MARK_COLORS.R,{bloom:true,mark:true});}
 };
 // Eight fixed local features; widths/lengths are bounded transforms of stored band mass.
 // Decorative orientation is fixed, never an estimated direction; only one selectable source ID.
 const petalCrown=(y,r)=>{if(!bands)return;for(const q of bands){const t=q.band*Math.PI/4,rr=r*(.82+.22*q.length),dy=(center===null||center===undefined?0:(center-.96)*s*.25)+(bal===null||bal===undefined?0:bal*Math.cos(t)*s*.14);a('petal',rr*Math.cos(t),y+dy,rr*Math.sin(t),s*q.width*.40,s*q.length*.52,s*.19,c.clone().lerp(cream,.22+.28*q.mass),{ry:-t+Math.PI/2,rz:.64*Math.cos(t),rx:.50*Math.sin(t),bloom:true,band:q.band});}};
 if(n.zone==='sky'){
  // Each sky object is a single observation, including its decorative pieces.
  const sy=s*.55;
  if(f==='kite'){
   const skew=recipe.formWitness?.netCentroidChange??0;
   a('fold',0,0,0,sy*.95,sy*1.10,sy*.85,cream,{rz:skew*.5,bloom:true,light:true});
   for(let j=0;j<8;j++){const q=bands?.[j],t=(j-3.5)/3.5;a('petal',t*sy*.58,-sy*(.75+.12*Math.abs(t)),Math.sin(j)*sy*.16,sy*(.08+.18*(q?.width??.5)),sy*(.24+.42*(q?.length??.5)),sy*.14,c.clone().lerp(cream,j/9),{rz:t*.38,bloom:true,light:true,band:q?.band});}
  }else if(f==='lantern'){
   a('ring',0,sy*.7,0,sy*.70,sy*.70,1,c,{rx:Math.PI/2,light:true});a('ring',0,-sy*.65,0,sy*.54,sy*.54,1,c,{rx:Math.PI/2,light:true});
   for(let j=0;j<8;j++){const t=j*Math.PI/4,q=bands?.[j],x=Math.cos(t)*sy*.59,z=Math.sin(t)*sy*.59;a('fold',x,0,z,sy*(.14+.16*(q?.width??.5)),sy*.75,sy*.32,cream.clone().lerp(c,j%2*.22),{ry:-t+Math.PI/2,bloom:true,band:q?.band});}
   a('gem',0,0,0,sy*.25,sy*.41,sy*.25,'#fff8c5',{light:true});
  }else if(f==='crescent'){
   a('crescent',0,0,0,sy*1.18,sy*1.18,sy,cream,{rz:-.32,bloom:true,light:true});
   for(let j=0;j<8;j++){const q=bands?.[j],t=-1.1+j/7*4.9;a('gem',Math.cos(t)*sy*1.22,Math.sin(t)*sy*1.22,0,sy*(.035+.10*(q?.width??.5)),sy*(.06+.12*(q?.length??.5)),sy*.08,c,{light:true,band:q?.band});}
  }else if(f==='lattice'){
   a('ring',0,0,0,sy*.87,sy*.87,1,c,{light:true});a('ring',0,0,0,sy*.87,sy*.87,1,cream,{ry:Math.PI/2,light:true});
   for(let j=0;j<8;j++){const t=j*Math.PI/4,q=bands?.[j],x=Math.cos(t)*sy*.87,y=Math.sin(t)*sy*.87;b([x,y,-sy*.26],[x*.76,y*.76,sy*.26],sy*.025,c);a('gem',x,y,0,sy*(.07+.13*(q?.width??.5)),sy*(.12+.19*(q?.length??.5)),sy*.12,cream,{ry:t,bloom:true,light:true,band:q?.band});}
  }else if(f==='cloud'||f==='veil'){
   for(let j=0;j<4;j++){const t=(j-1.5);a('cloud',t*sy*.8,Math.sin(j*1.3)*sy*.17,0,sy*(.72+(pair(j)??.25)*1.15),sy*(f==='veil'?.19:.41)*(.85+(pair(j)??.25)*.6),sy*.65,cream,{bloom:true,light:true});}
   if(f==='veil')for(let j=0;j<4;j++)a('line',(-1.2+.8*j)*sy,-sy*.4,0,.028,sy*.8,.028,c,{bloom:true,light:true});
  }else if(f==='ribbon'){
   for(let j=0;j<8;j++){const q=bands?.[j],x=(j-3.5)*sy*.47,y=Math.sin(j*.72)*sy*(.24+.34*(q?.length??.5));a('cloud',x,y,0,sy*(.50+.50*(q?.width??.5)),sy*(.09+.20*(q?.length??.5)),sy*.4,c.clone().lerp(cream,j/9),{rz:.21*Math.cos(j*.72),bloom:true,light:true,band:q?.band});}
  }else if(f==='rain'){
   for(let j=0;j<8;j++){const q=bands?.[j],x=(j-3.5)*sy*.37,y=(random(n.geometry?.seed,j+11)-.5)*sy*1.7;a('drop',x,y,0,sy*(.08+.12*(q?.width??.5)),sy*(.19+.27*(q?.length??.5)),sy*.12,cream,{rain:true,light:true,band:q?.band});}
   a('ring',0,sy*.55,0,sy*.98,sy*.98,1,c,{rx:Math.PI/2,light:true});
  }else{a('gem',0,0,0,sy*.44,sy*.78,sy*.44,cream,{bloom:true,light:true});for(let j=0;j<8;j++){const q=bands?.[j],t=j*Math.PI/4,r=sy*(.64+.38*(q?.length??.5));a('gem',Math.cos(t)*r,Math.sin(t)*r,0,sy*(.08+.10*(q?.width??.5)),sy*(.12+.24*(q?.length??.5)),sy*.12,c,{bloom:true,light:true,band:q?.band});}}
  if(f==='crescent'){morphMarks(sy*.45,sy*.22,sy*.66,0,.48)}else if(f==='kite'){morphMarks(-sy*.38,sy*.34,0,0,.55)}else if(f==='lantern'||f==='lattice'){morphMarks(0,sy*.39,0,0,.55)}else morphMarks(0,sy*.7);a('gem',0,0,0,.12,.18,.12,'#fff4c8',{light:true});return {parts:p,anchorY:0};
 }
 // Ground: flora silhouettes have local measured rules, not semantic classifications.
 const stm=(x,y,z,u,v,wth=.075)=>b([0,0,0],[x,y,z],wth*s,u||leaf);
 const leaves=(y,sz=.45)=>{for(let j=0;j<2;j++){const q=(j?1:-1),x=q*sz*s*.6;petal(p,x,y+(.13*j)*s,0,sz*s,.075*s,.21*s,leaf,q*.46,.14*j)}};
 let cap=h;
 switch(f){
  case 'foldleaf':{
    cap=h*.90;stm(0,cap*.61,0,leaf);for(let j=0;j<8;j++){const q=bands?.[j],t=j*Math.PI/4,rad=s*(.20+.30*(q?.length??.5));a('fold',rad*Math.cos(t),cap*(.60+.20*(q?.length??.5)),rad*Math.sin(t),s*(.22+.33*(q?.width??.5)),cap*(.32+.33*(q?.length??.5)),s*.7,leaf.clone().lerp(cream,.22+.35*j/8),{ry:-t,rz:.42*Math.cos(t),rx:.46*Math.sin(t),bloom:true,band:q?.band});}a('gem',0,cap*.5,0,s*.14,s*.24,s*.14,wood);break;}
  case 'shell':{
    cap=h*.50;for(let j=0;j<8;j++){const q=bands?.[j],t=j*Math.PI/4,r=s*(.28+.25*(q?.length??.5));a('crescent',Math.cos(t)*r,cap*(.24+.30*(q?.length??.5)),Math.sin(t)*r,s*(.34+.50*(q?.width??.5)),s*(.45+.42*(q?.length??.5)),s*.8,c.clone().lerp(cream,.25+.06*j),{ry:-t+Math.PI/2,rx:-.54,bloom:true,band:q?.band});}a('sphere',0,cap*.33,0,s*.41,cap*.25,s*.41,cream);break;}
  case 'spire':{
    cap=h*1.08;const strongest=bands?.reduce((a,b)=>b.mass>a.mass?b:a);a('prism',0,cap*.47,0,s*.29,cap*.94,s*.29,c,{bloom:true});a('cone',0,cap,0,s*.29,s*.57,s*.29,cream,{bloom:true});
    for(let j=0;j<8;j++){const t=j*Math.PI/4,q=bands?.[j],r=s*.48,yy=cap*(.12+.67*(q?.length??.5));a('prism',r*Math.cos(t),yy*.5,r*Math.sin(t),s*(.08+.11*(q?.width??.5)),yy,s*.12,c.clone().lerp(cream,j===strongest?.band? .70:.26),{ry:t,bloom:true,band:q?.band});}break;}
  case 'geode':{
    cap=h*.58;const y=cap*.43;a('ring',0,y,0,s*.69,s*.69,1,c,{rx:Math.PI/2});
    for(let j=0;j<8;j++){const q=bands?.[j],t=j*Math.PI/4,r=s*.65,hh=cap*(.24+.72*(q?.length??.5));a('gem',r*Math.cos(t),hh*.55,r*Math.sin(t),s*(.14+.28*(q?.width??.5)),hh*.62,s*.24,c.clone().lerp(cream,.27+.16*(j%2)),{rz:.25*Math.cos(t),rx:.25*Math.sin(t),bloom:true,band:q?.band});}break;}
  case 'rosette':{
    cap=h*.48;for(let j=0;j<8;j++){const q=bands?.[j],t=j*Math.PI/4,r=s*.68;a('fold',r*Math.cos(t),cap*.45,r*Math.sin(t),s*(.32+.38*(q?.width??.5)),s*(.47+.44*(q?.length??.5)),s*.6,cream.clone().lerp(c,.32+j%2*.18),{ry:-t,rx:Math.PI/2.65,rz:.12*Math.cos(t),bloom:true,band:q?.band});}a('sphere',0,cap*.45,0,s*.30,s*.20,s*.30,'#f4d7a2',{light:true});break;}
  case 'fern':{
    cap=h*1.05;stm(0,cap,0,wood,null,.065);for(let j=0;j<8;j++){const q=bands?.[j],sign=j%2?1:-1,y=cap*(.17+.10*j),r=s*(.18+.70*(q?.length??.5));b([0,y,0],[sign*r,y+s*.16,0],.027*s,leaf);a('petal',sign*r*.83,y+s*.18,0,s*(.12+.30*(q?.width??.5)),s*(.22+.46*(q?.length??.5)),s*.16,leaf.clone().lerp(cream,.16+j/24),{rz:-sign*.90,bloom:true,band:q?.band});}break;}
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
 if(f==='spire')morphMarks(cap*.55,s*.34,0,0,.55);else if(f==='geode')morphMarks(cap*.27,s*.50,0,0,.58);else if(f==='rosette')morphMarks(cap*.44,s*.24,0,0,.48);else if(f==='foldleaf')morphMarks(cap*.62,s*.28,0,0,.50);else if(f==='fern')morphMarks(cap*.57,s*.18,0,0,.52);else if(f==='shell')morphMarks(cap*.38,s*.36,0,0,.55);else morphMarks(cap*.85,s*.7);
 a('ring',0,.035,0,s*.75,s*.75,1,c,{rx:-Math.PI/2,light:true,groundRing:true,selectable:false});
 return {parts:p,anchorY:cap};
}

// Shared local geometry with explicit source zone and stable seed. W2 CPU
// and WebGL use the same parts and anchor; older CPU glyphs are left alone.
const m7PlanCache=new WeakMap(),m7X5PlanCache=new WeakMap();
function baseMosaicPlan(n,recipe,abstract=false){
 if(recipe?.m7&&['ground','horizon'].includes(n?.zone)){
  // Repeated CPU frames reuse only detached immutable presentation inputs.
  // Macro attachment happens before the first renderer call; a changed
  // arrangement reference invalidates the cache without keying by node ID.
  const old=m7PlanCache.get(recipe),macro=recipe.m6?.macro,slot=abstract?'abstract':'garden';
  if(old?.macro===macro&&old?.[slot])return old[slot];
  const plan=m7TopologyParts(n,recipe,abstract);if(plan){const entry=old&&old.macro===macro?old:{macro};entry[slot]=plan;m7PlanCache.set(recipe,entry);return plan;}
 }
 return m6SkyObjectParts(n,recipe)??m6TopologyParts(n,recipe,abstract)??mosaicParts(n,recipe,abstract)??paintM6Plan(recipe,makeParts(n,recipe,abstract));
}
// X5 remains detached. Cache by original owner and terrain identity because
// the final sphere budget is derived from that owner's actual terrain base.
export function planMosaicObject(n,recipe,abstract=false,terrain=null){
 const previous=baseMosaicPlan(n,recipe,abstract);
 if(!recipe?.m7x5?.valid)return previous;
 const old=m7X5PlanCache.get(recipe),macro=recipe.m6?.macro,style=abstract?'abstract':'garden';
 if(old?.macro===macro&&old?.owner===n.id&&old?.[style]?.terrain===terrain)return old[style].plan;
 const r1=recipe.m7x5.repairVersion===M7_R1_LOCAL_REPAIR_VERSION;
 const r2b=recipe.m7x5.r2LayerVersion===M7_R2B_LAYER_VERSION;
 let candidate=r2b?planM7R2BLocalObject(n,recipe,abstract,previous):r1?planM7R1LocalObject(n,recipe,abstract,previous):planM7X5LocalObject(n,recipe,abstract,previous);
 // Reject the whole shelf replacement before the GPU native plan or CPU
 // primitive filter can see it. R1 remains the exact fallback geometry.
 if(r2b&&['complete','complete-with-pending'].includes(candidate?.r2LayerTransition?.status)){
  const base=n.zone==='sky'?n.y:terrain?.userData?.heightAt?.(n.x,n.z),gate=verifyM7X5OwnerPose(n,recipe,base,candidate);
  const matrix=gate.valid&&terrain?worldriumLayout({nodes:[n]},terrain,null).transforms.get(n.id):null;
  const transport=matrix?buildM7R2BTransport(n,recipe,base,candidate,matrix):null;
  if(transport)candidate={...candidate,r2Transport:transport,r2LayerTransition:{...candidate.r2LayerTransition,transportProof:transport.postAudit,indexedMeshes:transport.meshCount}};
  else candidate={...planM7R1LocalObject(n,recipe,abstract,previous),r2LayerTransition:{version:M7_R2B_LAYER_VERSION,status:'unsupported',reason:gate.reason??'r2b-final-transport-rejected'}};
 }
 if(recipe.m7x5.r3WallVersion===M7_R3_WALL_VERSION){
  const prior=candidate,wall=planM7R3LocalObject(n,recipe,abstract,previous,prior);
  if(wall?.r3WallTransition?.status==='candidate'){
   const base=n.zone==='sky'?n.y:terrain?.userData?.heightAt?.(n.x,n.z);
   const matrix=terrain?worldriumLayout({nodes:[n]},terrain,null).transforms.get(n.id):null;
   const checked=finalizeM7R3Wall(n,recipe,base,wall,matrix,prior);
   if(checked.r3WallTransition?.status==='complete'){
    const transport=buildM7R2BTransport(n,recipe,base,checked,matrix);
    candidate=transport?{...checked,r2Transport:transport}:{...prior,r3WallTransition:{version:M7_R3_WALL_VERSION,status:'unsupported',reason:'r3-atomic-final-transport-rejected'}};
   }else candidate=checked;
  }else candidate=wall;
 }
 let plan=candidate??{...previous,m7x5Fallback:'no-supported-new-structure'};
 if(candidate?.localX5Fallback)plan={...candidate,m7x5Fallback:candidate.localX5Fallback.reason??'local-structure-unproved'};
 if(r1&&candidate?.r1LocalTransition?.status==='unsupported')plan={...candidate,m7x5Fallback:candidate.r1LocalTransition.reason??'local-structure-unproved'};
 if(r1&&!candidate?.r2Transport&&candidate?.r1LocalTransition?.status==='none')plan={...candidate,m7x5Fallback:'no-supported-new-structure'};
 if(candidate?.localX5&&terrain){
  const base=n.zone==='sky'?n.y:terrain.userData.heightAt(n.x,n.z);
  const gate=verifyM7X5OwnerPose(n,recipe,base,candidate);
  if(!gate.valid)plan={...previous,m7x5Fallback:gate.reason??'owner-pose-unproved',...(r1?{r1LocalTransition:{...candidate.r1LocalTransition,status:'unsupported',reason:gate.reason??'owner-pose-unproved',provedKinds:[]}}:{})};
 }
 const entry=old?.macro===macro&&old?.owner===n.id?old:{macro,owner:n.id};
 entry[style]={terrain,plan};m7X5PlanCache.set(recipe,entry);return plan;
}
export const M6_LEAN_RADIANS=.22;
export function mosaicLeanAngle(recipe,st,zone){
 const own=Number.isFinite(recipe?.m6?.lean)?C(recipe.m6.lean,-1,1)*M6_LEAN_RADIANS:0;
 return own+st.bend*(zone==='sky'?.26:.18);
}
export function mosaicAnchorPose(n,recipe,st,base,anchorY){
 st=m6SkyState(n,recipe,st);
 const angle=mosaicLeanAngle(recipe,st,n.zone),isSky=n.zone==='sky';
 return new THREE.Vector3(n.x-anchorY*st.growthScale*Math.sin(angle)+(isSky?st.bend*.7:0),base+anchorY*st.growthScale*Math.cos(angle),n.z);
}
// The detached builder keeps exactly the old planner and batch order. The
// caller owns the complete Group only after the generator returns; cancellation
// of a partially built Group never touches the committed scene.
export function buildObjects(world,terrain,style='garden'){
 return exhaustPreparation(buildObjectsSteps(world,terrain,style));
}
export function* buildObjectsSteps(world,terrain,style='garden'){
 const g=new THREE.Group();g.name='Soundrium scene recipes · flora and sky';
 const abstract=style==='abstract', batches=new Map(),loc=new Map(),recipes=new Map(),anchorInfo=new Map(), valid=world.nodes.filter(n=>n.valid===true&&!n.notComparable&&n.zone);
 const progress=(stage,label,done,total)=>({stage,label:label+' '+done+' / '+total,done,total,cooperative:true});
 const disposePartial=createSceneDisposer(null);
 let complete=false,pendingMaterial=null,pendingGeometry=null,pendingMesh=null;
 try{
 function planOne(n){
  const projected=visualRecipe(n),recipe=intentOf(n)?projected:projected?.version===RECIPE_VERSION?projected:sceneRecipe(n);if(!recipe)return;const base=n.zone==='sky'?n.y:terrain.userData.heightAt(n.x,n.z);
  const {parts,anchorY}=planMosaicObject(n,recipe,abstract,terrain);if(recipe.m6&&n.zone==='sky'&&!parts.length)return;const m7Reveal=usesM7X5LocalReveal(n,recipe);recipes.set(n.id,recipe);loc.set(n.id,new THREE.Vector3(n.x,base+anchorY,n.z));anchorInfo.set(n.id,{n,base,anchorY,m7Reveal});
  function addPart(p,role='legacy'){const key=p.type+'|'+(p.selectable===false?'no':'yes')+(role==='legacy'?'':'|'+role);if(!batches.has(key))batches.set(key,[]);batches.get(key).push({...p,n,recipe,base});}
  for(const p of parts)addPart(p,m7Reveal?'complete':'legacy');
  if(m7Reveal)addPart(m7PrefixPlan(.95).parts[0],'prefix');
 }
 for(let i=0;i<valid.length;i++){
  planOne(valid[i]);
  // One exact plan may itself be expensive (especially R3 wall validation).
  // The yield is a safe boundary, NOT a claimed per-node time bound.
  yield progress('objects-plan','花や木の形を準備しています',i+1,valid.length);
 }
 // With large gardens, reduce only surface tessellation: no observation or mark is removed.
 const low=valid.length>64;
 const shapes={stem:()=>new THREE.CylinderGeometry(.68,1,1,low?5:7),line:()=>new THREE.CylinderGeometry(1,1,1,low?4:5),cone:()=>new THREE.ConeGeometry(1,1,low?9:12),sphere:()=>new THREE.SphereGeometry(1,low?8:11,low?6:8),cap:()=>new THREE.SphereGeometry(1,low?12:16,low?6:8,0,Math.PI*2,0,Math.PI/2),cloud:()=>new THREE.SphereGeometry(1,low?8:11,low?5:7),leafglass:()=>petalGeo(low),iceShard:()=>new THREE.OctahedronGeometry(1,0),seedglass:()=>petalGeo(low),rayglass:()=>new THREE.OctahedronGeometry(1,0),mistglass:()=>new THREE.SphereGeometry(1,low?8:12,6),petal:()=>petalGeo(low),fold:foldedGeo,crescent:()=>crescentGeo(low),prism:()=>new THREE.CylinderGeometry(1,1,1,6),gem:()=>new THREE.OctahedronGeometry(1,0),drop:()=>new THREE.OctahedronGeometry(1,0),ring:()=>new THREE.TorusGeometry(1,.026,low?3:4,low?18:26),bell:()=>bellGeo(low),swirl:()=>swirlGeo(low),spiral:()=>spiralGeo(low)};
 const active=[],temp=new THREE.Object3D(),v=new THREE.Vector3(),q=new THREE.Quaternion(),sway=new THREE.Quaternion(),zaxis=new THREE.Vector3(0,0,1),color=new THREE.Color();
 let batchDone=0;
 for(const [key,entries] of batches){
  const [type,pick,role='legacy']=key.split('|');const glass=['leafglass','iceShard','seedglass','rayglass','mistglass'].includes(type);const light=['cloud','drop','ring'].includes(type);const paper=type==='fold'||type==='crescent';const mat=glass?new THREE.MeshStandardMaterial({color:0xffffff,roughness:.48,metalness:.03,transparent:type!=='leafglass',opacity:type==='mistglass'?.26:type==='rayglass'?.56:type==='leafglass'?1:.79,depthWrite:type==='leafglass',side:THREE.DoubleSide}):light?new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false,transparent:type==='cloud'||type==='ring',opacity:type==='cloud'?.79:type==='ring'?.68:1,depthWrite:type!=='cloud'&&type!=='ring'}):new THREE.MeshStandardMaterial({color:0xffffff,roughness:.78,metalness:abstract?.13:0,side:paper?THREE.DoubleSide:THREE.FrontSide});
  pendingMaterial=mat;pendingGeometry=shapes[type]();
  const mesh=new THREE.InstancedMesh(pendingGeometry,pendingMaterial,entries.length);pendingMesh=mesh;
  mesh.name=type;mesh.userData={nodeIds:entries.map(e=>e.n.id),selectable:pick==='yes'};
  if(entries.some(e=>e.x5Structural))mesh.userData.x5PartIds=entries.map(e=>e.x5Structural?e.partId:null);
  if(role!=='legacy'){mesh.userData.m7RevealRole=role;const cast=mesh.raycast.bind(mesh);mesh.raycast=(ray,hits)=>{if(mesh.visible&&mesh.userData.selectable)cast(ray,hits);};}
  mesh.frustumCulled=false;g.add(mesh);
  pendingMesh=pendingGeometry=pendingMaterial=null;
  active.push({mesh,entries,role});
  yield progress('objects-batch','造形の組を準備しています',++batchDone,batches.size);
 }
 const stateChunk=32,instanceChunk=128;
 // The visible animation still runs synchronously; only the initial
 // transformation/colour initialization of this DETACHED group can yield.
 function* updateSteps(phase,reduce=false,staged=false){
  const reveal=m7RevealPhase(phase,{completeMode:reduce}),states=new Map(),paints=new Map();let stateDone=0;
  for(const [id,r] of recipes){const info=anchorInfo.get(id);
   if(info.m7Reveal&&!reveal.revealComplete){loc.delete(id);}
   else{
    const st=m6SkyState(info.n,r,stateAt(r,info.m7Reveal?1:reduce?.5:phase));states.set(id,st);const paint=paintAt(r,st,abstract);paints.set(id,{accent:paint.accent?asColor(paint.accent):null,mix:paint.mix});
    const {n,base,anchorY}=anchorInfo.get(id);
    // Same anchor Map instance; update its contents to the observed-local pose.
    const p=mosaicAnchorPose(n,r,st,base,anchorY);if(loc.has(id))loc.get(id).copy(p);else loc.set(id,p);
   }
   if(staged&&(++stateDone%stateChunk===0||stateDone===recipes.size))yield progress('objects-anchors','花や木の位置を準備しています',stateDone,recipes.size);
  }
  const instanceTotal=staged?active.reduce((sum,b)=>sum+b.entries.length,0):0;
  let instanceDone=0;
  for(const {mesh,entries,role} of active){
   if(role==='complete'){mesh.visible=reveal.revealComplete;if(!mesh.visible){if(staged)instanceDone+=entries.length;continue;}}
   if(role==='prefix'){
    mesh.visible=!reveal.revealComplete&&reveal.completedBins>0;
    if(mesh.visible)for(let i=0;i<entries.length;i++){
     const e=entries[i];temp.position.set(e.n.x,e.base+reveal.neutralHeight*.5,e.n.z);temp.scale.set(reveal.neutralRadius,reveal.neutralHeight,reveal.neutralRadius);temp.quaternion.identity();temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);mesh.setColorAt(i,e.c);
     if(staged&&(++instanceDone%instanceChunk===0))yield progress('objects-instances','造形の姿と色を準備しています',instanceDone,instanceTotal);
    }if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
    else if(staged)instanceDone+=entries.length;
    continue;
   }
   for(let i=0;i<entries.length;i++){
    const e=entries[i],st=states.get(e.n.id),isSky=e.n.zone==='sky',bend=e.groundRing?0:mosaicLeanAngle(e.recipe,st,e.n.zone);
    sway.setFromAxisAngle(zaxis,bend);
    const localDelta=Number.isInteger(e.band)&&st.bandDelta?st.bandDelta[e.band]:0,localScale=1+.40*C(localDelta,-.7,.7);const bloom=e.bloom?st.open:1,extra=e.rain?st.spread*.7:0, grow=e.groundRing?1:st.growthScale;
    // Whole local plant first extends around its rooted base, preserving joins.
    // Opening expands its flower parts only, and Motion adds signed sway.
    v.set(e.x,e.y-extra,e.z).multiplyScalar(grow).applyQuaternion(sway);if(isSky)v.x+=st.bend*.7;if(e.groundRing)v.set(0,e.y,0);
    temp.position.set(e.n.x+v.x,e.base+v.y,e.n.z+v.z);temp.scale.set(e.sx*grow*bloom*localScale*(e.groundRing?1+st.glow*.3:1),e.sy*grow*(e.bloom?.7+.3*bloom:1)*(e.groundRing?1+st.glow*.3:1),e.sz*grow*bloom*localScale);
    if(e.q)q.copy(e.q);else q.setFromEuler(new THREE.Euler(e.rx||0,e.ry||0,e.rz||0));temp.quaternion.copy(sway).multiply(q);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);
    color.copy(e.c);const paint=paints.get(e.n.id);if(e.recipe.m6){if(e.light&&!e.mark)m6ColorLightness(color,st.glow*.16,color);}else{if(e.bloom&&!e.mark&&paint.accent)color.lerp(paint.accent,paint.mix);if(e.light)color.lerp(new THREE.Color('#fff5c9'),st.glow*.45);}mesh.setColorAt(i,color);
    if(staged&&(++instanceDone%instanceChunk===0))yield progress('objects-instances','造形の姿と色を準備しています',instanceDone,instanceTotal);
   }mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  if(staged&&instanceDone%instanceChunk!==0)yield progress('objects-instances','造形の姿と色を準備しています',instanceDone,instanceTotal);
 }
 function update(phase,reduce=false){exhaustPreparation(updateSteps(phase,reduce));}
 yield* updateSteps([...anchorInfo.values()].some(x=>x.m7Reveal)?1:0,false,true);
 // Bounding data includes dynamic maximum motion; picking relies on these instance matrices.
 let boundsDone=0;
 for(const {mesh} of active){
  mesh.computeBoundingSphere();if(mesh.boundingSphere)mesh.boundingSphere.radius+=5;
  yield progress('objects-bounds','選べる造形の範囲を準備しています',++boundsDone,active.length);
 }
 g.userData={recipeVersion:RECIPE_VERSION,tessellation:low?'bounded-large-garden':'standard',positions:loc,recipes,groundDisplayed:valid.filter(n=>n.zone!=='sky').length,skyDisplayed:valid.filter(n=>n.zone==='sky'&&recipes.has(n.id)).length,update};
 complete=true;return g;
 }finally{
  if(!complete){
   // Only resources owned by this detached builder; the terrain and the old
   // world belong to their callers and are never traversed here.
   if(pendingMesh?.parent===g)pendingMesh=pendingGeometry=pendingMaterial=null;
   try{if(pendingMesh)pendingMesh.dispose();}finally{
    try{pendingGeometry?.dispose();}finally{
     try{pendingMaterial?.dispose();}finally{disposePartial(g);}
    }
   }
  }
 }
}
