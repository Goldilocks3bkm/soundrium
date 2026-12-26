// Independent 50/250ms garden rendering. No audio generation or output.
// Projection grammar: all positions and relations belong to the input short
// world. Visual forms are not source species, physical volumes or directions.
import {shortStateAt} from './short-world.mjs';
export const GRAIN_VISUAL_VERSION='soundrium.grain-visual.v1';
export const GRAIN_LABELS=Object.freeze({leaf:'小さな折り葉',seed:'縞の種',gem:'薄片鉱石',dew:'露の粒',star:'星の粒'});
export const GRAIN_PALETTE=Object.freeze(['#777bb0','#5b8bc5','#479dba','#45ad96','#94b95a','#d2b44e','#dc9464','#c77497']);
const finite=Number.isFinite,C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),sum=a=>a.reduce((s,x)=>s+x,0);
const validNode=n=>n?.shortOnly===true&&n.shortState==='located'&&n.valid===true&&!n.notComparable&&[50,250].includes(n.scaleMs)&&[n.x,n.y,n.z].every(finite)&&['ground','horizon','sky'].includes(n.zone)&&n.shortVisual?.scaleMs===n.scaleMs&&finite(n.shortVisual.durationSeconds)&&n.shortVisual.durationSeconds>0;
function dist(a){return Array.isArray(a)&&a.length===8&&a.every(x=>finite(x)&&x>=0)&&Math.abs(sum(a)-1)<1e-6?a.slice():null;}
function mixHex(a,b,t){t=C(t);const A=a.slice(1).match(/../g).map(x=>parseInt(x,16)),B=b.slice(1).match(/../g).map(x=>parseInt(x,16));return '#'+A.map((x,i)=>Math.round(x*(1-t)+B[i]*t).toString(16).padStart(2,'0')).join('');}
function pigment(p){const vals=GRAIN_PALETTE.map(c=>c.slice(1).match(/../g).map(x=>parseInt(x,16)));return '#'+[0,1,2].map(k=>Math.round(sum(p.map((m,i)=>m*vals[i][k]))).toString(16).padStart(2,'0')).join('');}
export function grainRecipe(n){
 if(!validNode(n))return null;
 const p=dist(n.coarse);if(!p)return null;
 const v=n.shortVisual,S=v.shape,M=v.motion,L=v.level,T=v.texture;
 const shape=S&&Array.isArray(S.bins)&&S.bins.length===n.scaleMs/5&&[S.temporalCentroid,S.temporalSpread,S.contrast].every(finite)?S:null;
 const motion=M&&finite(M.meanTV)&&finite(M.netCentroidChangeHz)?M:null;
 const db=finite(L?.rmsDb)&&L.rms>0?L.rmsDb:null;
 const entropy=-sum(p.map(x=>x>0?x*Math.log(x):0))/Math.log(8),peak=Math.max(...p),low=sum(p.slice(0,3)),high=sum(p.slice(5));
 const tc=shape?C(shape.temporalCentroid):null,contrast=shape?C(shape.contrast):null,tv=motion?C(motion.meanTV):null;
 let family='seed',rule='基本の帯域種（包絡や変動が未定義でも質感のみで観測）';
 if(n.zone==='sky'){family=peak>.38||high>.58?'star':'dew';rule=family==='star'?'上空・集中帯域または高域比率':'上空・帯域分布の露';}
 else if(peak>.48||low>.27&&high>.27&&p[3]+p[4]<.14){family='gem';rule='帯域集中または低高域の離れた山';}
 else if(shape&&contrast>.40&&tc<.42){family='dew';rule='前寄りの時間中心・高包絡対比';}
 else if(shape&&contrast>.30&&tc>.56||motion&&tv>.13){family='leaf';rule='後寄りの包絡中心または局所帯域変動';}
 else if(entropy>.82){family='seed';rule='分散した帯域・縞の種';}
 const size=.52+.38*entropy; // local display scale, not a measured physical size
 return {version:GRAIN_VISUAL_VERSION,id:n.id,family,rule,scale:size,height:size*.95,
   sourceKind:n.numericOnly?'hypothetical-numeric':'recorded-observation',scaleMs:n.scaleMs,localSupportSeconds:v.durationSeconds,
   visual:v,texture:{mass:p,centroidHz:finite(T?.centroidHz)?T.centroidHz:null,entropy,peak,low,high,pigment:pigment(p)},
   shape:shape?{temporalCentroid:tc,contrast,temporalSpread:C(shape.temporalSpread)}:null,
   motion:motion?{meanTV:tv,netCentroidChangeHz:motion.netCentroidChangeHz}:null,
   level:db,displayClock:'phase 0–1 maps to the complete recorded short window; not real-time unless explicitly timed to original duration',
   bands:p.map((mass,i)=>({band:i,mass,length:.23+.77*Math.sqrt(mass),width:.16+.84*Math.sqrt(mass)}))};
}
export function attachGrainRecipes(world){
 const families={};for(const n of world.nodes??[]){const r=grainRecipe(n);if(!r)continue;n.recipe=r;families[r.family]=(families[r.family]??0)+1;}
 world.sceneStats={...world.sceneStats,recipeVersion:GRAIN_VISUAL_VERSION,families};return world;
}
export function grainStateAt(recipe,phase){
 if(recipe?.version!==GRAIN_VISUAL_VERSION)return null;
 const u=C(finite(phase)?phase:0),v=recipe.visual,s=shortStateAt(v,u*v.durationSeconds);
 const growth=s?.completedEnergyFraction===null||s?.completedEnergyFraction===undefined?null:C(s.completedEnergyFraction);
 const env=s?.relativeRms??null,base=recipe.level===null?null:C((recipe.level+72)/72);
 const centroid=finite(s?.centroidHz)?s.centroidHz:null,delta=centroid!==null&&recipe.texture.centroidHz!==null?centroid-recipe.texture.centroidHz:null;
 // No invented local values: null values get a neutral static visual, not an observation.
 return {...s,phase:u,growth,open:env===null?(recipe.shape?.contrast===null||!recipe.shape?1:.35):.35+.65*C(env),
   growthScale:growth===null?1:.38+.62*Math.sqrt(growth),bend:delta===null?0:C(delta/2500,-.36,.36),
   spread:finite(s?.tv)?C(s.tv):0,glow:base===null?0:base*(recipe.shape?(env===null?0:.15+.85*C(env)):1),
   hasMotion:delta!==null,levelSupported:base!==null,sourceKind:recipe.sourceKind};
}
function parts(r){
 const p=[],c=r.texture.pigment,cream=mixHex(c,'#fff8e5',.50),ink=mixHex(c,'#496663',.4),s=r.scale;
 const add=(kind,x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0,band=null)=>p.push({kind,x,y,z,sx,sy,sz,color,rx,ry,rz,band});
 if(r.family==='leaf'){
  add('stem',0,.27*s,0,.035*s,.52*s,.035*s,ink);
  for(const b of r.bands){const t=b.band*Math.PI/4,rad=s*(.25+.30*b.length);add('petal',Math.cos(t)*rad,.65*s+Math.sin(t)*.10*s,Math.sin(t)*rad,.16*s*b.width,.40*s*b.length,.12*s,GRAIN_PALETTE[b.band],.55*Math.sin(t),t,-.55*Math.cos(t),b.band);}
  add('sphere',0,.66*s,0,.08*s,.10*s,.08*s,cream);
 }else if(r.family==='gem'){
  add('gem',0,.52*s,0,.32*s,.53*s,.32*s,c,0,.42);
  for(const b of r.bands){const t=b.band*Math.PI/4,rad=.39*s;add('gem',rad*Math.cos(t),.20*s+b.length*.15*s,rad*Math.sin(t),.13*s*b.width,.34*s*b.length,.13*s*b.width,GRAIN_PALETTE[b.band],0,t,.12*Math.cos(t),b.band);}
 }else if(r.family==='seed'){
  add('sphere',0,.36*s,0,.35*s,.36*s,.24*s,cream,0,.25,-.30);
  for(const b of r.bands){const y=(.15+b.band*.058)*s;add('ring',0,y,0,.32*s*Math.sqrt(Math.max(.15,1-((b.band-3.5)/4.5)**2)),.24*s,.20*s*b.width,GRAIN_PALETTE[b.band],Math.PI/2,.0,.0,b.band);}
 }else if(r.family==='dew'){
  add('gem',0,.32*s,0,.30*s,.42*s,.30*s,cream);
  for(const b of r.bands){const t=b.band*Math.PI/4,rad=.35*s;add('sphere',Math.cos(t)*rad,.10*s,Math.sin(t)*rad,.11*s*b.width,.16*s*b.length,.10*s*b.width,GRAIN_PALETTE[b.band],0,0,0,b.band);}
 }else{
  add('gem',0,.18*s,0,.22*s,.22*s,.22*s,cream);
  for(const b of r.bands){const t=b.band*Math.PI/4,rad=.39*s*b.length;add('gem',Math.cos(t)*rad,.18*s+Math.sin(t)*rad,0,.12*s*b.width,.30*s*b.length,.10*s,GRAIN_PALETTE[b.band],0,0,t-Math.PI/2,b.band);}
 }
 return p;
}
export function grainAnchor(n,terrain,phase=1,view='walk'){
 const r=n?.recipe?.version===GRAIN_VISUAL_VERSION?n.recipe:grainRecipe(n);if(!r||!validNode(n))return null;
 const sky=n.zone==='sky',base=view==='map'||sky?n.y:terrain?.userData?.heightAt?.(n.x,n.z);
 if(!finite(base))return null;
 const st=grainStateAt(r,phase),h=sky?.18:r.family==='leaf'?.65:r.family==='gem'?.52:r.family==='seed'?.36:.32;
 return {base:[n.x,base,n.z],head:view==='map'?[n.x,n.y,n.z]:[n.x,base+h*r.scale*st.growthScale,n.z],size:r.scale,recipe:r,st};
}
export function buildGrainObjects(world,terrain,style,THREE){
 if(!THREE?.Group)throw new TypeError('Three.js namespace required');
 const group=new THREE.Group();group.name='粒の庭 · independent short observations';
 const batches=new Map(),positions=new Map(),recipes=new Map(),nodes=new Map(),active=[];
 for(const n of world.nodes??[]){
  const anchor=grainAnchor(n,terrain,0);if(!anchor)continue;
  const recipe=anchor.recipe;nodes.set(n.id,n);recipes.set(n.id,recipe);positions.set(n.id,new THREE.Vector3(...anchor.head));
  for(const p of parts(recipe)){const arr=batches.get(p.kind)??[];arr.push({p,n,base:anchor.base[1],recipe});batches.set(p.kind,arr);}
 }
 const geos={sphere:()=>new THREE.SphereGeometry(1,8,6),gem:()=>new THREE.OctahedronGeometry(1,0),stem:()=>new THREE.CylinderGeometry(.7,1,1,5),ring:()=>new THREE.TorusGeometry(1,.07,3,12),petal:()=>{const g=new THREE.SphereGeometry(1,8,6),a=g.attributes.position;for(let i=0;i<a.count;i++){const y=a.getY(i);a.setXYZ(i,a.getX(i)*(.55+.35*(1-y*y)),y,a.getZ(i)*.32+.13*(1-y*y));}g.computeVertexNormals();return g;}};
 for(const [kind,entries] of batches){const mesh=new THREE.InstancedMesh(geos[kind](),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.76,metalness:style==='abstract'?.10:0}),entries.length);mesh.name='grain-'+kind;mesh.userData={nodeIds:entries.map(e=>e.n.id),selectable:true};mesh.frustumCulled=false;group.add(mesh);active.push({mesh,entries});}
 const temp=new THREE.Object3D(),color=new THREE.Color(),states=new Map();
 function update(phase,reduce=false){
  const u=reduce?1:C(finite(phase)?phase:0);
  for(const [id,n] of nodes){const a=grainAnchor(n,terrain,u);states.set(id,a.st);positions.get(id).set(...a.head);}
  for(const {mesh,entries} of active){for(let i=0;i<entries.length;i++){const {p,n,base}=entries[i],st=states.get(n.id),g=st.growthScale,b=p.kind==='petal'?st.open:1;
   temp.position.set(n.x+p.x*g,base+p.y*g,n.z+p.z*g);temp.rotation.set(p.rx,p.ry,p.rz+(p.kind==='petal'?st.bend*.45:0));temp.scale.set(p.sx*g*b,p.sy*g,p.sz*g*b);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);
   color.set(p.color);color.lerp(new THREE.Color('#fff8e5'),st.glow*.18);mesh.setColorAt(i,color);
  }mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 }
 update(0);for(const {mesh} of active){mesh.computeBoundingSphere();if(mesh.boundingSphere)mesh.boundingSphere.radius+=1;}
 group.userData={recipeVersion:GRAIN_VISUAL_VERSION,positions,recipes,update,groundDisplayed:[...nodes.values()].filter(n=>n.zone!=='sky').length,skyDisplayed:[...nodes.values()].filter(n=>n.zone==='sky').length,tessellation:'grain-low-poly'};
 return group;
}
// Shared palette and family, intentionally a 2D pictorial projection rather
// than a second acoustic coordinate. The caller supplies the true projected anchor.
export function drawGrain(ctx,p,r,recipe,phase=1,style='garden'){
 if(!recipe||recipe.version!==GRAIN_VISUAL_VERSION||!p||![p.x,p.y,r].every(finite)||r<=0)return false;
 const st=grainStateAt(recipe,phase),g=Math.max(3,r*st.growthScale),c=mixHex(recipe.texture.pigment,'#fff8e5',st.glow*.22),b=recipe.bands;
 ctx.save();ctx.translate(p.x,p.y);ctx.lineJoin='round';ctx.lineCap='round';
 const ellipse=(x,y,rx,ry,col,angle=0)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();};
 const diamond=(x,y,rx,ry,col,angle=0)=>{ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();ctx.moveTo(0,-ry);ctx.lineTo(rx,0);ctx.lineTo(0,ry);ctx.lineTo(-rx,0);ctx.closePath();ctx.fillStyle=col;ctx.fill();ctx.strokeStyle='#fff5dfb0';ctx.lineWidth=.7;ctx.stroke();ctx.restore();};
 const stroke=(x1,y1,x2,y2,col,w=1)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();};
 if(recipe.family==='leaf'){
  stroke(0,g*.85,0,0,'#628c79',Math.max(1,g*.08));
  for(const q of b){const t=q.band*Math.PI/4+st.bend*.45,rad=g*.52*q.length*st.open;ellipse(Math.cos(t)*rad,Math.sin(t)*rad,g*.39*q.length*st.open,g*.15*q.width,GRAIN_PALETTE[q.band],t);}
  ellipse(0,0,g*.13,g*.13,'#fff3ce');
 }else if(recipe.family==='gem'){
  diamond(0,0,g*.41,g*.82,c,.08);
  for(const q of b){const t=q.band*Math.PI/4,rad=g*.60;diamond(Math.cos(t)*rad,Math.sin(t)*rad*.45+g*.38,g*.14*q.width,g*.40*q.length,GRAIN_PALETTE[q.band],.25*Math.cos(t));}
 }else if(recipe.family==='seed'){
  ellipse(0,0,g*.56,g*.82,c,-.30);
  for(const q of b){const y=(q.band-3.5)*g*.16,w=g*.48*Math.sqrt(Math.max(.15,1-((q.band-3.5)/4.5)**2));ctx.beginPath();ctx.ellipse(y*.27,y,w,g*.06,0,0,Math.PI);ctx.strokeStyle=GRAIN_PALETTE[q.band];ctx.lineWidth=Math.max(.7,g*.08*q.width);ctx.stroke();}
 }else if(recipe.family==='dew'){
  diamond(0,0,g*.48,g*.71,mixHex(c,'#fff9ef',.43));
  ellipse(-g*.12,-g*.18,g*.09,g*.16,'#fffbee');
  for(const q of b){const t=q.band*Math.PI/4;ellipse(Math.cos(t)*g*.60,Math.sin(t)*g*.21+g*.44,g*.12*q.width,g*.18*q.length,GRAIN_PALETTE[q.band],t);}
 }else{
  for(const q of b){const t=q.band*Math.PI/4,rad=g*.59*q.length;diamond(Math.cos(t)*rad,Math.sin(t)*rad,g*.12*q.width,g*.44*q.length,GRAIN_PALETTE[q.band],t+Math.PI/2);}
  diamond(0,0,g*.21,g*.24,'#fff3d6');
 }
 ctx.restore();return true;
}
