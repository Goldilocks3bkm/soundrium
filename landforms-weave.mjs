import {visualRecipe} from './scene-intent.mjs';
import * as THREE from './vendor/three.module.min.js';
import {surfacePoint,SPHERE_RADIUS} from './worldrium.mjs';
import {growthTerrainVisible} from './growth-markers.mjs';
import {exhaustPreparation} from './m10-staged-preparation.mjs';
export const LANDFORMS_WEAVE_VERSION='soundrium.landforms-weave.v1';
export const LAND_CONTOUR_CAP=1800,LAND_OBSERVATION_CAP=72,LAND_CPU_FACE_CAP=4500;
const OBS='soundrium.shape-motion-hpr.local.v1',KEYS=['forest','snow','crystal','shore'];
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite,unit=x=>finite(x)&&x>=0&&x<=1,sum=a=>a.reduce((s,x)=>s+x,0),V=(x,y,z)=>new THREE.Vector3(x,y,z);
const COLORS={garden:{forest:'#94ba75',snow:'#edf3f3',crystal:'#c9aae0',shore:'#e8d5a7',water:'#91c8ce'},abstract:{forest:'#9cc5af',snow:'#f4edf8',crystal:'#cbb6f1',shore:'#e5cebf',water:'#9fcbe4'}};
const BAND=['#9ba3d2','#7db6d7','#6fc6d0','#8ac7aa','#becd92','#e7ca90','#e7ae9c','#dbacd4'];
function hash(s,k=0){let h=2166136261;for(const c of String(s)+'|'+k){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0)/4294967296;}
const pick=(w,u)=>{let v=0;for(const k of KEYS){v+=w[k];if(u<v+1e-12)return k;}return KEYS.at(-1);};
function localMix(t,x,z){const m=t?.userData?.materialAt?.(x,z);if(!m||!KEYS.every(k=>unit(m[k]))||!unit(m.neutral)||m.neutral>.96)return null;const s=sum(KEYS.map(k=>m[k]));return s>.04?Object.fromEntries(KEYS.map(k=>[k,m[k]/s])):null;}
function colFor(m,kind,style,accent=null){const pal=COLORS[style]??COLORS.garden,c=new THREE.Color(0,0,0);for(const k of KEYS)c.add(new THREE.Color(pal[k]).multiplyScalar(m[k]));c.lerp(new THREE.Color(pal[kind]??pal.shore),.64);if(accent)c.lerp(new THREE.Color(accent),.30);return '#'+c.getHexString();}
function support(t,x,z){const td=t?.userData;return !!td?.heightAt&&!!td?.supportAt&&td.supportAt(x,z)>.009&&td.heightAt(x,z)>(td.waterLevel??-.08)+.018;}
function point(t,x,z,mode,offset){const h=t.userData.heightAt(x,z)+offset;return mode==='off'?V(x,h,z):surfacePoint(x,z,h);}
function ribbon(t,a,b,width,color,mode,offset,tag){
 const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);if(!(L>.035))return [];
 const nx=-dz/L,nz=dx/L;
 for(let attempt=0;attempt<3;attempt++){
  const w=width/2**attempt,ps=[{x:a.x+nx*w,z:a.z+nz*w},{x:b.x+nx*w,z:b.z+nz*w},{x:b.x-nx*w,z:b.z-nz*w},{x:a.x-nx*w,z:a.z-nz*w}];
  const tests=[...ps,{x:(a.x+b.x)/2,z:(a.z+b.z)/2},{x:a.x,z:a.z},{x:b.x,z:b.z}];
  for(let i=0;i<4;i++){const q=ps[i],r=ps[(i+1)%4];tests.push({x:(q.x+r.x)/2,z:(q.z+r.z)/2});}
  if(tests.some(p=>!support(t,p.x,p.z)))continue;
  const pts=ps.map(p=>point(t,p.x,p.z,mode,offset)),center=point(t,(a.x+b.x)/2,(a.z+b.z)/2,mode,offset);
  return [{p:[pts[0],pts[1],pts[2]],c:color,tag,center},{p:[pts[0],pts[2],pts[3]],c:color,tag,center}];
 }return [];
}
function edgeCut(a,b,h){if((a.y>=h)===(b.y>=h))return null;const q=C((h-a.y)/(b.y-a.y));return {x:a.x+(b.x-a.x)*q,z:a.z+(b.z-a.z)*q};}
function* terrainContoursSteps(terrain,style,mode,{cooperative=false,budgetMs=4,now=()=>performance.now()}={}){
 let slice=cooperative?now():0;
 const g=terrain?.userData?.supportedGroundMesh?.geometry,p=g?.attributes?.position,idx=g?.index?.array;
 if(!p||!idx)return {faces:[],segments:0,available:0};
 const vertices=Array.from({length:p.count},(_,i)=>({x:p.getX(i),y:p.getY(i),z:p.getZ(i)})),water=terrain.userData.waterLevel??-.08,candidates=[],seen=new Set();
 // Illustrative existing mesh heights only. Narrow coast intervals followed
 // by wider upper layers. No new elevation/geographic inference.
 const levels=[.14,.32,.55,.85,1.20,1.65,2.20,2.90,3.75,4.65,5.65,6.85,8.2,9.7].map(x=>x+water);
 for(let j=0;j<idx.length;j+=3){
  if(cooperative&&now()-slice>=budgetMs){yield {stage:'landforms-contours',label:'地面の等高線を準備しています '+j/3+' / '+idx.length/3,done:j/3,total:idx.length/3,cooperative:true};slice=now();}
  const v=[vertices[idx[j]],vertices[idx[j+1]],vertices[idx[j+2]]],min=Math.min(...v.map(a=>a.y)),max=Math.max(...v.map(a=>a.y));
  if(max<=water+.035)continue;
  for(let l=0;l<levels.length;l++){
   const h=levels[l];if(h<=min||h>max)continue;const q=[];
   for(let k=0;k<3;k++){const a=edgeCut(v[k],v[(k+1)%3],h);if(a)q.push(a);}if(q.length!==2||Math.hypot(q[0].x-q[1].x,q[0].z-q[1].z)<.05)continue;
   const x=(q[0].x+q[1].x)/2,z=(q[0].z+q[1].z)/2,m=localMix(terrain,x,z);if(!m)continue;
   // Separate style applicability. Coastal motifs are strictly water-near.
   const weights={forest:m.forest,snow:h-water>1.2?m.snow:0,crystal:m.crystal,shore:h-water<1.25?m.shore:0},total=sum(KEYS.map(k=>weights[k]));if(total<.15)continue;
   const norm=Object.fromEntries(KEYS.map(k=>[k,weights[k]/total])),kind=pick(norm,hash(j,l+9)),rank=hash(j,l+37);
   if(hash(j,l+78)>(.48+.47*m[kind]))continue;
   const width=kind==='snow'?.052+.09*m.snow:kind==='crystal'?.046+.075*m.crystal:kind==='forest'?.043+.08*m.forest:.056+.11*m.shore;
   const accent=kind==='shore'&&l%2===0?(COLORS[style]??COLORS.garden).water:null;
   candidates.push({a:q[0],b:q[1],kind,rank,width,color:colFor(m,kind,style,accent),type:'contour'});
  }
  // Existing steep mesh edges carry a few diagonal mineral seams. They
  // are a local display of the terrain relief, never observation links.
  for(let k=0;k<3;k++){const ai=idx[j+k],bi=idx[j+(k+1)%3],key=Math.min(ai,bi)+':'+Math.max(ai,bi);if(seen.has(key))continue;seen.add(key);const a=vertices[ai],b=vertices[bi];
   if(Math.min(a.y,b.y)<water+.12||Math.abs(a.y-b.y)<.25||hash(key,7)>.6)continue;
   const m=localMix(terrain,(a.x+b.x)/2,(a.z+b.z)/2);if(!m||m.crystal<.35)continue;
   candidates.push({a,b,kind:'crystal',rank:hash(key,19),width:.048+.08*m.crystal,color:colFor(m,'crystal',style,'#ffedb5'),type:'vein'});
  }
 }
 if(cooperative){yield {stage:'landforms-contours',label:'地面の等高線の抽出が完了しました',done:idx.length/3,total:idx.length/3,cooperative:true};slice=now();}
 // Same native stable sort, same comparator, ties preserve original scan order.
 // Sorting itself is an indivisible boundary, not guaranteed below 4ms.
 candidates.sort((a,b)=>a.rank-b.rank);
 if(cooperative){yield {stage:'landforms-sort',label:'等高線の順序を準備しています',done:candidates.length,total:candidates.length,cooperative:true};slice=now();}
 const faces=[];let segments=0,scanned=0;
 for(const q of candidates){if(segments>=LAND_CONTOUR_CAP)break;
  if(cooperative&&now()-slice>=budgetMs){yield {stage:'landforms-ribbons',label:'地面の織り目を準備しています '+scanned+' / '+candidates.length,done:scanned,total:candidates.length,cooperative:true};slice=now();}
  scanned++;const f=ribbon(terrain,q.a,q.b,q.width,q.color,mode,.035,{kind:q.kind,type:q.type,sourceId:null});if(f.length){faces.push(...f);segments++;}}
 if(cooperative)yield {stage:'landforms-ribbons',label:'地面の織り目の準備が完了しました',done:scanned,total:candidates.length,cooperative:true};
 return {faces,segments,available:candidates.length};
}
function shapeOf(n){
 const q=n.observers?.shape,r=q?.relativeRms;if(!Array.isArray(r)||r.length!==20||!r.every(unit)||Math.abs(Math.max(...r)-1)>1e-5||!finite(n.start)||!finite(n.end)||Math.abs(n.end-n.start-1)>1e-7)return null;
 if(!n.numericOnly&&(q.version!==OBS||q.supportSeconds!==1||q.windowCount!==20||q.windowSeconds!==.05||!finite(q.peakRms)||q.peakRms<=0))return null;return {relativeRms:[...r]};
}
function motionOf(n){
 const m=n.observers?.motion,seq=m?.trajectory;if(!Array.isArray(seq)||seq.length<2||seq.length>256)return null;
 let half,step;if(n.numericOnly){half=seq[0]?.t;step=seq[1]?.t-half;if(!finite(half)||half<=0||!finite(step)||step<=0)return null;}
 else{const rate=n.sourceRate??(n.endFrame-n.startFrame);if(m.version!==OBS||m.supportSeconds!==1||!Number.isSafeInteger(rate)||rate<1000||!Number.isSafeInteger(m.windowFrames)||!Number.isSafeInteger(m.hopFrames)||m.windowFrames<=0||m.hopFrames<=0||!Number.isSafeInteger(m.validPairs)||m.validPairs<1||!unit(m.meanTV)||seq.length!==Math.floor((rate-m.windowFrames)/m.hopFrames)+1)return null;half=m.windowFrames/(2*rate);step=m.hopFrames/rate;}
 const rows=[];let pairs=0;
 for(let i=0;i<seq.length;i++){const a=seq[i],end=a?.t+half;if(!finite(a?.t)||Math.abs(a.t-(half+i*step))>1e-7||end>1+1e-7)return null;
  const centroid=unit(a.centroid)?a.centroid:null,tv=unit(a.tv)?a.tv:null,dir=finite(a.direction)&&Math.abs(a.direction)<=1?a.direction:null;let delta=null;
  if(Array.isArray(a.delta)&&[8,32].includes(a.delta.length)&&a.delta.every(x=>finite(x)&&Math.abs(x)<=1)&&Math.abs(sum(a.delta))<1e-6&&tv!==null&&Math.abs(sum(a.delta.map(Math.abs))*.5-tv)<1e-6){
   const stride=a.delta.length/8;delta=Array.from({length:8},(_,j)=>sum(a.delta.slice(j*stride,(j+1)*stride)));
  }
  if(!n.numericOnly){if(i===0&&(tv!==null||dir!==null||a.delta))return null;if(tv!==null){if(!delta||a.delta.length!==32||centroid===null||dir===null||Math.abs(sum(a.delta.map((v,k)=>v*k/31))-dir)>1e-6)return null;pairs++;}else if(dir!==null||a.delta)return null;}
  rows.push({supportEnd:end,centroid,tv,dir,delta});
 }
 if(!n.numericOnly&&pairs!==m.validPairs)return null;return {rows};
}
function hprOf(n){const m=n.observers?.morphology;if(!m||!['H','P','R'].every(k=>unit(m[k]))||Math.abs(m.H+m.P+m.R-1)>1e-5)return null;
 if(!n.numericOnly&&(m.version!==OBS||m.scope!=='complete centered supports only'||m.maskWeight!=='linear power'||!Number.isSafeInteger(m.cells)||m.cells<=0||m.medianTimeFrames!==9||m.medianFrequencyBins!==9))return null;return {H:m.H,P:m.P,R:m.R};}
function sourceRecipe(n,terrain){
 if(!n||n.valid!==true||n.notComparable||!['ground','horizon'].includes(n.zone)||![n.x,n.z].every(finite)||!support(terrain,n.x,n.z))return null;
 const recipe=visualRecipe(n),w=recipe?.mosaic?.weights,b=recipe?.bands;
 if(!w||!KEYS.every(k=>unit(w[k]))||Math.abs(sum(KEYS.map(k=>w[k]))-1)>1e-6||!Array.isArray(b)||b.length!==8||!b.every((v,i)=>v.band===i&&unit(v.mass))||Math.abs(sum(b.map(v=>v.mass))-1)>1e-6)return null;
 const mass=b.map(v=>v.mass),stored=Array.isArray(n.coarse)&&n.coarse.length===8?n.coarse:Array.isArray(n.detail)&&n.detail.length===32?Array.from({length:8},(_,i)=>sum(n.detail.slice(i*4,i*4+4))):null;if(!stored||!stored.every((v,i)=>unit(v)&&Math.abs(v-mass[i])<1e-6))return null;
 const shape=shapeOf(n);if(!shape)return null;const e=recipe.mosaic.evidence,level=finite(n.rmsDb)&&(n.numericOnly||finite(n.rms)&&n.rms>0&&Math.abs(n.rmsDb-20*Math.log10(n.rms))<1e-5)?C((n.rmsDb+65)/60):null;
 return {id:n.id,sourceKind:n.numericOnly?'hypothetical-numeric':'recorded-observation',x:n.x,z:n.z,weights:{...w},mass,shape,motion:motionOf(n),hpr:hprOf(n),level,centroid:sum(mass.map((v,i)=>v*i/7)),
  spread:finite(e?.temporalSpread)?C(e.temporalSpread/.29):null,contrast:unit(e?.contrast)?e.contrast:null,angle:hash(n.id,3)*Math.PI*2,supportSeconds:1};
}
export function landformState(recipe,phase){
 const u=C(finite(phase)?phase:0),vals=recipe.shape.relativeRms,power=vals.map(x=>x*x),count=Math.min(20,Math.floor(u*20+1e-9)),env=count?vals[count-1]:null;
 let m=null;for(const row of recipe.motion?.rows??[]){if(row.supportEnd>u+1e-9)break;m=row;}
 return {completedBins:count,env,growth:sum(power.slice(0,count))/sum(power),motionSupportEnd:m?.supportEnd??null,bandDelta:m?.delta??null,bend:m?.tv===null||m?.tv===undefined||m?.centroid===null||m?.centroid===undefined?0:C((m.centroid-recipe.centroid)*2,-.6,.6),tv:m?.tv??null,
  glow:recipe.level===null?null:env===null?0:recipe.level*(.2+.8*env),staticHPR:recipe.hpr};
}
function fanBand(r,band,st,terrain,style,mode){
 if(r.mass[band]<=0)return [];
 const mass=r.mass[band],kind=pick(r.weights,(band/8+.0625+hash(r.id,15)*.19)%1),delta=st.bandDelta?.[band]??0,a=r.angle+band*Math.PI/4,rad=.54+.56*Math.sqrt(mass)*(1+.25*(r.spread??.5)),len=(.78+.22*Math.sqrt(st.growth))*(.65+.35*Math.sqrt(mass)),bend=st.motionSupportEnd===null?0:st.bend*.24+delta*.45;
 // Conservative 1.6-unit local source footprint: still verify each actual
 // support/height sample. Band order and curvature are art, not direction.
 const path=[];
 for(let j=0;j<4;j++){const u=j/3;let t=a,rr=rad;
  if(kind==='snow'){t+=(-.26+.52*u)+bend*u;rr*=len;}
  else if(kind==='shore'){t+=(-.34+.68*u)+bend*u;rr*=.9*len; }
  else if(kind==='crystal'){t+=(j%2?.12:-.12)+bend*u;rr=(.20+u*(rad+.38))*len;}
  else{t+=Math.sin(u*Math.PI)*.24+bend*u;rr=(.22+u*(rad+.30))*len;}
  rr=Math.min(1.57,rr);path.push({x:r.x+Math.cos(t)*rr,z:r.z+Math.sin(t)*rr});
 }
 let w=(.035+.095*Math.sqrt(mass))*(st.env===null?.66:.66+.34*st.env)*(1+.35*C(delta,-.7,.7));const m={...r.weights},pal=COLORS[style]??COLORS.garden;
 let col=new THREE.Color(colFor(m,kind,style,BAND[band]));
 if(r.hpr){col.lerp(new THREE.Color('#f5e9ba'),.13*r.hpr.H+.18*r.hpr.P*mass);col.lerp(new THREE.Color('#7796a5'),.075*r.hpr.R);}
 if(st.glow!==null)col.lerp(new THREE.Color('#fff4d2'),st.glow*.16*(kind==='crystal'?1:.5));
 const color='#'+col.getHexString(),faces=[];
 for(let j=0;j<path.length-1;j++){
  // Shore-colored art can occur inland, but only actual near-water support
  // gets a blue ripple marker; higher shore affinity is a sand/ochre strip.
  const mid=terrain.userData.heightAt((path[j].x+path[j+1].x)/2,(path[j].z+path[j+1].z)/2),water=terrain.userData.waterLevel??-.08;
  const ripple=kind==='shore'&&mid-water<.9&&band%2===0,c=ripple?colFor(m,'shore',style,pal.water):color;
  faces.push(...ribbon(terrain,path[j],path[j+1],w*(j===1?1.15:.85),c,mode,.066,{kind,type:'local-band',sourceId:r.id,band,motif:kind==='shore'?(ripple?'shallow-ripple':'sand-ribbon'):kind}));
 }
 return faces;
}
export function buildLandformsPlan(world,terrain,style='garden',sphereMode='off'){
 return exhaustPreparation(buildLandformsPlanSteps(world,terrain,style,sphereMode,{cooperative:false}));
}
// Both paths share all arithmetic and ordering. Only a cooperative caller
// requests observable safe boundaries; old synchronous callers exhaust it.
export function* buildLandformsPlanSteps(world,terrain,style='garden',sphereMode='off',{cooperative=true,budgetMs=4,now=()=>performance.now()}={}){
 if(cooperative&&(!Number.isFinite(budgetMs)||budgetMs<=0||budgetMs>4))throw RangeError('invalid landforms preparation budget');
 const contours=typeof terrain?.userData?.materialAt==='function'?(yield* terrainContoursSteps(terrain,style,sphereMode,{cooperative,budgetMs,now})):{faces:[],segments:0,available:0},recipes=[],seen=new Set();let eligible=0,scanned=0,slice=cooperative?now():0;
 const nodes=world?.nodes??[];
 for(const n of nodes){
  if(cooperative&&now()-slice>=budgetMs){yield {stage:'landforms-sources',label:'音の帯域の地表模様を準備しています '+scanned+' / '+nodes.length,done:scanned,total:nodes.length,cooperative:true};slice=now();}
  scanned++;if(seen.has(n.id))continue;seen.add(n.id);const r=sourceRecipe(n,terrain);if(!r)continue;eligible++;if(recipes.length<LAND_OBSERVATION_CAP)recipes.push(r);}
 if(cooperative)yield {stage:'landforms-sources',label:'音の帯域の地表模様の準備が完了しました',done:scanned,total:nodes.length,cooperative:true};
 return {version:LANDFORMS_WEAVE_VERSION,style,sphereMode,terrain,contourFaces:contours.faces,recipes,stats:{contourSegments:contours.segments,availableContours:contours.available,contourFaces:contours.faces.length,eligibleNodes:eligible,displayedNodes:recipes.length},meaning:'thin supported decorative surface weave; terrain vertices, observation coordinates, source audio and graph unchanged'};
}
export function landformsPhaseKey(plan,phase){
 const u=C(finite(phase)?phase:0),count=Math.min(20,Math.floor(u*20+1e-9));
 return plan.recipes.map(r=>{let end=null;for(const row of r.motion?.rows??[]){if(row.supportEnd>u+1e-9)break;end=row.supportEnd;}return count+':'+(end??'-')}).join('|');
}
export function evaluateLandforms(plan,phase){
 const faces=[];for(const r of plan.recipes){const st=landformState(r,phase);for(let k=0;k<8;k++)faces.push(...fanBand(r,k,st,plan.terrain,plan.style,plan.sphereMode));}return faces;
}
function geometry(faces){const p=[],cols=[];for(const f of faces){const c=new THREE.Color(f.c);for(const v of f.p){p.push(...v.toArray());cols.push(c.r,c.g,c.b);}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));return g;}
function meshFor(faces,name){const geo=geometry(faces),mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,depthTest:true,depthWrite:false,transparent:true,opacity:name==='local-band-weave'?.94:.82,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});const mesh=new THREE.Mesh(geo,mat);mesh.name=name;mesh.frustumCulled=false;mesh.raycast=()=>{};mesh.userData={role:'decorative-supported-landform',selectable:false,evidence:false,nodeIds:[]};mesh.renderOrder=name==='local-band-weave'?4:3;return mesh;}
export function buildLandformsLayer(plan){
 const group=new THREE.Group(),base=meshFor(plan.contourFaces,'surface-contour-weave'),dynamic=meshFor([],'local-band-weave');group.name='Supported landform ribbons and local observed bands';group.add(base,dynamic);let last=null;
 const capacity=LAND_OBSERVATION_CAP*8*3*2*3;
 dynamic.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
 dynamic.geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
 function update(phase){const key=landformsPhaseKey(plan,phase);if(key===last)return false;last=key;const faces=evaluateLandforms(plan,phase),p=dynamic.geometry.attributes.position,c=dynamic.geometry.attributes.color;let i=0;
  for(const f of faces){const col=new THREE.Color(f.c);for(const v of f.p){if(i>=capacity)break;p.setXYZ(i,v.x,v.y,v.z);c.setXYZ(i,col.r,col.g,col.b);i++;}}
  p.needsUpdate=true;c.needsUpdate=true;dynamic.geometry.setDrawRange(0,i);return true;}
 update(0);group.userData={role:'decorative-supported-landform',selectable:false,evidence:false,stats:plan.stats,update,dispose(){group.visible=false;for(const m of [base,dynamic]){group.remove(m);m.geometry.dispose();m.material.dispose();}}};return group;
}
function project(v,c,w,h){const d=-v.clone().applyMatrix4(c.matrixWorldInverse).z,q=v.clone().project(c);if(d<=Math.max(.08,c.near)||d>=c.far||![q.x,q.y,q.z].every(finite)||q.z< -1||q.z>1)return null;return {x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h,d};}
function insideVisible(v,c,t){const H=t?.userData?.heightAt,S=t?.userData?.supportAt;if(!H||!S)return true;for(let i=1;i<=10;i++){const q=c.position.clone().lerp(v,i/11),r=q.length();if(r<1e-5)continue;const x=Math.atan2(q.x,q.z)/Math.PI*43,z=Math.asin(C(q.y/r,-1,1))/(Math.PI/2)*43;if(S(x,z)>.008&&r>SPHERE_RADIUS-H(x,z)*.80+.22)return false;}return true;}
function drawFaces(ctx,faces,plan,camera,opts,alpha){
 const w=opts.width,h=opts.height,mode=plan.sphereMode,t=plan.terrain,visible=[],checks=new Map(),projected=new Map();
 const at=v=>{if(!projected.has(v))projected.set(v,project(v,camera,w,h));return projected.get(v);};
 for(const f of faces){const center=at(f.center);if(!center||center.x<-15||center.x>w+15||center.y<-15||center.y>h+15)continue;
  // One conservative terrain visibility test for both faces of each ribbon.
  let ok=checks.get(f.center);if(ok===undefined){ok=mode==='off'?growthTerrainVisible(f.center.clone().add(V(0,.06,0)),camera,t):mode==='inside'?insideVisible(f.center,camera,t):true;if(ok&&typeof opts.isOccluded==='function')ok=opts.isOccluded(f.center)===false;checks.set(f.center,ok);}if(!ok)continue;
  const pp=f.p.map(at);if(!pp.every(Boolean))continue;
  if(pp.every(q=>q.x<0)||pp.every(q=>q.x>w)||pp.every(q=>q.y<0)||pp.every(q=>q.y>h))continue;
  visible.push({p:pp,c:f.c,d:center.d});
 }
 visible.sort((a,b)=>a.d-b.d);const max=Math.min(LAND_CPU_FACE_CAP,Math.max(0,Number.isInteger(opts.maxFaces)?opts.maxFaces:LAND_CPU_FACE_CAP));const patches=visible.slice(0,max).reverse();ctx.save();ctx.globalAlpha=alpha;
 for(const f of patches){ctx.beginPath();ctx.moveTo(f.p[0].x,f.p[0].y);ctx.lineTo(f.p[1].x,f.p[1].y);ctx.lineTo(f.p[2].x,f.p[2].y);ctx.closePath();ctx.fillStyle=f.c;ctx.fill();}ctx.restore();return patches.length;
}
function drawLandformsWithFaces(ctx,plan,camera,phase,opts={},faces=null){
 if(!plan||!camera||!(opts.width>0&&opts.height>0)||opts.view==='map')return {contourFaces:0,localFaces:0};
 camera.updateMatrixWorld(true);const cap=Math.max(0,Math.min(LAND_CPU_FACE_CAP,Number.isInteger(opts.maxFaces)?opts.maxFaces:LAND_CPU_FACE_CAP)),a=Math.floor(cap*.60);
 return {contourFaces:drawFaces(ctx,plan.contourFaces,plan,camera,{...opts,maxFaces:a},.82),localFaces:drawFaces(ctx,faces??evaluateLandforms(plan,phase),plan,camera,{...opts,maxFaces:cap-a},.94)};
}
export function drawLandforms2D(ctx,plan,camera,phase,opts={}){return drawLandformsWithFaces(ctx,plan,camera,phase,opts);}
// Separate static terrain contour cache and completed-support dynamic cache.
// A camera/viewport/terrain-plan change invalidates both; no stale projection.
export function createLandformsCpuLayer(makeCanvas=null){
 const factory=makeCanvas??(()=>typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):globalThis.document?.createElement?.('canvas')??null);
 let staticLayer=null,dynamicLayer=null,staticKey=null,dynamicKey=null,lastPlan=null,staticCount=0,dynamicCount=0;
 // Last support-state in world space, independent of camera. No multi-phase
 // cache accumulation. Plan replacement invalidates the only retained list.
 let evaluatedPlan=null,evaluatedKey=null,evaluatedFaces=null;
 function facesAt(plan,phase,key=landformsPhaseKey(plan,phase)){
  if(plan!==evaluatedPlan||key!==evaluatedKey){evaluatedFaces=evaluateLandforms(plan,phase);evaluatedPlan=plan;evaluatedKey=key;}
  return evaluatedFaces;
 }
 return {draw(ctx,plan,camera,phase,opts={}){
  if(!plan||!camera||opts.view==='map')return {contourFaces:0,localFaces:0,staticHit:false,dynamicHit:false};
  if(typeof opts.isOccluded==='function')return {...drawLandformsWithFaces(ctx,plan,camera,phase,opts,facesAt(plan,phase)),staticHit:false,dynamicHit:false};
  const {width:w,height:h}=opts,dpr=opts.dpr??1;if(!(w>0&&h>0&&dpr>0))return {contourFaces:0,localFaces:0,staticHit:false,dynamicHit:false};
  camera.updateMatrixWorld(true);const cap=Math.max(0,Math.min(LAND_CPU_FACE_CAP,Number.isInteger(opts.maxFaces)?opts.maxFaces:LAND_CPU_FACE_CAP)),a=Math.floor(cap*.60),key=[w,h,dpr,opts.view,cap,...camera.matrixWorld.elements,...camera.projectionMatrix.elements].join('|'),phaseKey=landformsPhaseKey(plan,phase),dKey=key+'|'+phaseKey;
  if(!staticLayer||!dynamicLayer)try{staticLayer=factory();dynamicLayer=factory();}catch{staticLayer=null;dynamicLayer=null;}
  if(!staticLayer||!dynamicLayer)return {...drawLandformsWithFaces(ctx,plan,camera,phase,opts,facesAt(plan,phase)),staticHit:false,dynamicHit:false};
  const sc=staticLayer.getContext('2d',{alpha:true}),dc=dynamicLayer.getContext('2d',{alpha:true});if(!sc||!dc)return {...drawLandformsWithFaces(ctx,plan,camera,phase,opts,facesAt(plan,phase)),staticHit:false,dynamicHit:false};
  const staticHit=plan===lastPlan&&key===staticKey,dynamicHit=plan===lastPlan&&dKey===dynamicKey;
  function reset(c,sub){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);sub.setTransform(dpr,0,0,dpr,0,0);}
  if(!staticHit){reset(staticLayer,sc);staticCount=drawFaces(sc,plan.contourFaces,plan,camera,{...opts,maxFaces:a},.82);staticKey=key;}
  if(!dynamicHit){reset(dynamicLayer,dc);dynamicCount=drawFaces(dc,facesAt(plan,phase,phaseKey),plan,camera,{...opts,maxFaces:cap-a},.94);dynamicKey=dKey;}
  ctx.drawImage(staticLayer,0,0,w,h);ctx.drawImage(dynamicLayer,0,0,w,h);lastPlan=plan;return {contourFaces:staticCount,localFaces:dynamicCount,staticHit,dynamicHit};
 },clear(){staticLayer=null;dynamicLayer=null;lastPlan=null;staticKey=null;dynamicKey=null;evaluatedPlan=null;evaluatedKey=null;evaluatedFaces=null;}};
}
