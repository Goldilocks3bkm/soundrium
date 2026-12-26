import {visualRecipe} from './scene-intent.mjs';
import * as THREE from './vendor/three.module.min.js';
import {structureAt} from './structure-scene.mjs';
import {skyMosaicWitness} from './sky-mosaic.mjs';
import {localMorphology,localShape,localMotion,localPigment,localSkyPlaced} from './m6-sky-objects.mjs';

// Local motion illustrations, not paths between observations nor a physical wind simulation.
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const finite=Number.isFinite;
const mix=(a,b,t)=>a+(b-a)*t;
const frac=x=>x-Math.floor(x);
const hash=(v,k)=>frac(Math.sin(v*127.1+k*311.7)*43758.5453123);
export const MOSAIC_EFFECT_VERSION='soundrium.world-recipe.m2.2-mosaic-v1';
const eligible=n=>n?.valid===true&&!n.notComparable&&[n.x,n.y,n.z].every(finite);
const ph=(v)=>finite(v)?C(v):0;
const color=(n,abstract)=>new THREE.Color().setHSL(
  ((abstract?.51:.10)+C(finite(n.palette)?n.palette:.5)*.72)%1,
  abstract?.61:.43,abstract?.70:.78);
function envelope(shape,u){
 const e=shape?.relativeRms;if(!Array.isArray(e)||!e.length)return null;
 const n=Math.min(e.length,Math.floor(C(u)*e.length+1e-9));return n>0&&finite(e[n-1])?C(e[n-1]):null;
}
function motionAt(seq,u){
 if(!Array.isArray(seq)||!seq.length||!finite(seq[0]?.t))return null;
 const half=Math.max(0,seq[0].t);let p=null;
 for(const row of seq){if(!finite(row.t)||row.t+half>u+1e-8)break;p=row}
 if(!p)return null;
 const get=k=>finite(p[k])?p[k]:null;
 return {centroid:get('centroid'),tv:get('tv'),direction:get('direction'),supportEnd:p.t+half};
}
function plan(world,terrain){
 const all=(world?.nodes??[]).filter(eligible), limit=48;
 const selected=all.length<=limit?all:Array.from({length:limit},(_,i)=>all[Math.floor(i*all.length/limit)]);
 const height=terrain?.userData?.heightAt??(()=>0);
 return selected.map(n=>{
   const sky=n.zone==='sky', y=sky?n.y:height(n.x,n.z);
   if(!finite(y))return null;
   const h=sky?0.25:(visualRecipe(n)?.height??1.75)*.56;
   const base=V(n.x,y+h,n.z), key=n.x*1.831+n.y*3.73+n.z*5.19;
   const angle=hash(key,1)*Math.PI*2;
   return {n,sky,base,key,angle,height,support:terrain?.userData?.supportAt,normal:V(Math.cos(angle),0,Math.sin(angle)),side:V(-Math.sin(angle),0,Math.cos(angle))};
 }).filter(Boolean);
}
function pathPoint(p,seq,u){
 const m=motionAt(seq,u);if(!m||m.centroid===null||m.tv===null)return null;
 const initial=seq[0].centroid;if(!finite(initial))return null;
 // Local temporal plot with ornamental orientation. Signed deviations are
 // spectrotemporal features, not an inferred physical direction or wind vector.
 const d=C(m.centroid-initial,-.65,.65), trend=m.direction===null?0:C(m.direction,-1,1);
 const along=(m.supportEnd-2*seq[0].t)*2.5;
 const pos=p.base.clone().addScaledVector(p.normal,along)
  .addScaledVector(p.side,(d*2.3+trend*.40));
 pos.y+=(p.sky?.4:.3)+C(m.tv*2.4)*.77;
 return {pos,tv:C(m.tv)};
}
// Independent presentation effects. Only the M2.2 full-support recipe can
// supply the weights. The motifs are visual grammar, not weather/source events.
const ORNAMENT_COLORS={forest:'#b5d5a2',snow:'#f1faff',crystal:'#d6c8ff',shore:'#bedfe1'};
function mosaicWitness(p,u){
 const n=p.n,r=visualRecipe(n),m=r?.mosaic,w=m?.weights;
 if(r?.version!==MOSAIC_EFFECT_VERSION||m?.version!=='soundrium.mosaic-affinity.v1'||m.evidence?.supportSeconds!==1||!w)return null;
 const ks=Object.keys(ORNAMENT_COLORS);
 if(ks.some(k=>!finite(w[k])||w[k]<0||w[k]>1)||Math.abs(ks.reduce((a,k)=>a+w[k],0)-1)>1e-5)return null;
 const shape=n.observers?.shape,rel=shape?.relativeRms;
 if(!Array.isArray(rel)||rel.length!==20||!rel.every(x=>finite(x)&&x>=0&&x<=1)||Math.abs(Math.max(...rel)-1)>1e-5)return null;
 if(!n.numericOnly&&(shape.supportSeconds!==1||shape.windowCount!==20||shape.windowSeconds!==.05))return null;
 if(!(finite(n.start)&&finite(n.end)&&Math.abs(n.end-n.start-1)<1e-6))return null;
 const e=envelope(shape,u);if(e===null)return null;
 const morph=n.observers?.morphology;
 const hpr=morph&&[morph.H,morph.P,morph.R].every(v=>finite(v)&&v>=0&&v<=1)&&Math.abs(morph.H+morph.P+morph.R-1)<1e-5&&(n.numericOnly||(morph.version==='soundrium.shape-motion-hpr.local.v1'&&Number.isInteger(morph.cells)&&morph.cells>0&&morph.scope==='complete centered supports only'&&morph.centerCropFrames===4&&morph.centerCropBins===4))?morph:null;
 const motion=n.observers?.motion;
 const seq=motion?.trajectory;
 const mok=m.evidence.meanTV!==null&&finite(m.evidence.meanTV)&&Array.isArray(seq)&&seq.length>=2&&
  (n.numericOnly||(motion.supportSeconds===1&&Number.isInteger(motion.validPairs)&&motion.validPairs>=2&&finite(motion.windowFrames)&&motion.windowFrames>0&&finite(motion.hopFrames)&&motion.hopFrames>0));
 const sample=mok?motionAt(seq,u):null, mot=sample&&finite(sample.tv)&&sample.tv>=0&&sample.tv<=1&&finite(sample.supportEnd)&&sample.supportEnd<=u+1e-8?sample:null;
 const level=finite(n.rmsDb)?C((n.rmsDb+65)/60):null;
 const palate=new THREE.Color(0,0,0);
 for(const k of ks)palate.add(new THREE.Color(ORNAMENT_COLORS[k]).multiplyScalar(w[k]));
 return {w,e,hpr,mot,level,palate,contrast:m.evidence.contrast};
}
function mosaicSamples(p,u,abstract,particles,rings){
 const z=mosaicWitness(p,u);if(!z)return;
 const {w,e,hpr,mot,level,palate,contrast}=z,n=p.n;
 const tone=(key)=>new THREE.Color(ORNAMENT_COLORS[key]).lerp(palate,.32);
 const spread=mot?C(mot.tv*2.2):0,dir=mot&&finite(mot.direction)?C(mot.direction,-1,1):0;
 // Four marks per affinity, allocated by independent diagnostic proportions.
 // Motion only changes fixed local positions from completed trajectory samples.
 const ornaments=hpr?[
  {k:'snow',q:hpr.R,kind:1,size:.17+.12*e,alpha:.25+.55*e,role:'mosaic-snow-R'},
  {k:'forest',q:hpr.H,kind:2,size:.20+.15*e,alpha:.25+.46*e,role:'mosaic-leaf-H'},
  {k:'crystal',q:hpr.P,kind:3,size:.14+.19*(level??0)*e,alpha:(level??0)*(.32+.58*e),role:'mosaic-glint-P'}
 ]:[];
 for(const a of ornaments){
  if(w[a.k]<.12||a.q<.035||a.alpha<=.025)continue;
  const count=Math.min(4,Math.ceil(4*w[a.k]*(.20+.80*a.q)));
  for(let i=0;i<count;i++){
   const key=i+73*a.kind,angle=p.angle+hash(p.key,key)*Math.PI*2,radius=.32+hash(p.key,key+17)*.64;
   const pos=p.base.clone().add(V(Math.cos(angle)*radius, .20+.85*hash(p.key,key+26),Math.sin(angle)*radius));
   if(mot){pos.addScaledVector(p.side,dir*(.20+.45*spread));pos.addScaledVector(p.normal,spread*(hash(p.key,key+36)-.5)*.68);pos.y+=(a.kind===1?-.28:.29)*spread;}
   particles.push({pos,size:a.size*(.80+.33*hash(p.key,key+47)),alpha:C(a.alpha*(.30+.70*w[a.k])),c:tone(a.k),id:n.id,role:a.role,kind:a.kind});
  }
 }
 // Shore is a local supported-surface illustration. Do not extend a colored
 // water ring into the unknown: all probe points must be supported terrain.
 if(!p.sky&&w.shore>.16&&finite(contrast)&&contrast>.04&&typeof p.support==='function'){
  for(let i=0;i<2;i++){
   const rad=(.38+.66*e)*(1+.34*i),cx=n.x,cz=n.z;
   let inside=finite(p.support(cx,cz))&&p.support(cx,cz)>.008;
   for(let j=0;j<16&&inside;j++){const a=j*Math.PI/8,v=p.support(cx+Math.cos(a)*rad,cz+Math.sin(a)*rad);inside=finite(v)&&v>.008;}
   const y=p.height(cx,cz);if(!inside||!finite(y))continue;
   rings.push({pos:V(cx,y+.09+.06*i,cz),rad,alpha:C(w.shore*contrast*(.36+.64*e)*1.4),c:tone('shore'),id:n.id,role:'mosaic-shore-shape'});
  }
 }
}

// M6 independent temporary effects. Same support as local object/sky weave,
// different display role: not another measurement or terrain/relation mass.
// H/P/R use one ratio each, no material-family gate. All ordinary local
// effects retain direct detail hue. Prediction has a separate error legend.
function m6LocalEffects(p,u,glows,particles,rings){
 const n=p.n,r=visualRecipe(n),pig=localPigment(r),shape=localShape(n),e=envelope(shape,u),
  morph=localMorphology(n),motion=localMotion(n),sample=motion?motionAt(motion.trajectory,u):null;
 const shade=(dl=0)=>new THREE.Color().setHSL(pig.h,pig.s,C(pig.l+dl),THREE.SRGBColorSpace);
 const level=finite(n.rmsDb)?C((n.rmsDb+65)/60):null;
 if(level!==null&&level>.015){
  const luminance=level*(shape?(e===null?0:.13+.87*e):1);
  if(luminance>0)glows.push({pos:p.base.clone(),size:p.sky?1.25:1.05,alpha:.48*luminance,c:shade(.16*luminance),id:n.id,role:'m6-level-luminosity'});
 }
 if(e!==null&&shape.contrast>.03){
  rings.push({pos:p.base.clone().add(V(0,p.sky?.10:.05,0)),rad:.28+e*.92,alpha:C(shape.contrast*(.35+.65*e)*.72),c:shade(.06),id:n.id,role:'m6-shape-envelope-ring'});
 }
 if(morph){
  const visibility=shape?(e===null?0:.22+.78*e):1;
  if(visibility>0&&morph.H>0)rings.push({pos:p.base.clone().add(V(0,.31,0)),rad:.32+.75*morph.H,alpha:.28*morph.H*visibility,c:shade(.02),id:n.id,role:'m6-H-continuity-trace'});
  for(const [key,k] of [['P',3],['R',0]])if(morph[key]>0&&visibility>0){
   const count=Math.ceil(4*morph[key]);
   for(let j=0;j<count;j++){
    const a=p.angle+j*2*Math.PI/count+(key==='P'?0:Math.PI*.27),rr=.48+j*.13;
    const pos=p.base.clone().add(V(Math.cos(a)*rr,.28+.14*j,Math.sin(a)*rr));
    if(sample&&unitMotion(sample)){pos.addScaledVector(p.side,C(sample.tv*2)*C(Math.abs(sample.direction??0))*(sample.direction<0?-1:1)*.42);}
    particles.push({pos,size:key==='P'?.12+.17*morph.P:.15+.24*morph.R,alpha:(key==='P'?.62:.38)*visibility*morph[key],c:shade(key==='P'?.08:0),id:n.id,role:key==='P'?'m6-P-brief-flare':'m6-R-diffuse-mote',kind:k});
   }
  }
 }
 return {col:shade(),motion};
}
const unitMotion=s=>finite(s?.tv)&&s.tv>=0&&s.tv<=1;
function samples(plans,style,phase){
 const u=ph(phase),abstract=style==='abstract', glows=[], particles=[],ribbons=[],rings=[];
 for(const p of plans){
   const n=p.n, obs=n.observers??{}, r=visualRecipe(n),m6=!!r?.m6;
   // No effects when upper projection or its complete witness is unavailable.
   if(m6&&p.sky&&(!localSkyPlaced(n)||!skyMosaicWitness(n)))continue;
   const e=envelope(obs.shape,u);let col=color(n,abstract),m6Motion=null;
   if(m6){const local=m6LocalEffects(p,u,glows,particles,rings);col=local.col;m6Motion=local.motion;}else{
   const level=finite(n.rmsDb)?C((n.rmsDb+65)/60):null;
   // No Level value => no Level halo; undefined Shape means steady Level only.
   if(level!==null&&level>.015){
     const a=level*(e===null?(obs.shape?.relativeRms?.length?0:1):.13+.87*e);
     glows.push({pos:p.base.clone(),size:(p.sky?1.25:1.05)+a*2.0,alpha:C(a*.48),c:col,id:n.id,role:'level'});
   }
   // Shape ring only for observed nontrivial envelope contrast, no invented pulse.
   const contrast=obs.shape?.contrast;
   if(e!==null&&finite(contrast)&&contrast>.03){
     const rad=.28+e*.92;
     rings.push({pos:p.base.clone().add(V(0,p.sky?.10:.05,0)),rad,alpha:C(contrast*(.35+.65*e)*.72),c:col.clone().lerp(new THREE.Color('#fff7df'),.42),id:n.id});
   }
   const morph=obs.morphology;
   if(morph&&[morph.H,morph.P,morph.R].every(finite)&&[morph.H,morph.P,morph.R].every(v=>v>=0)&&Math.abs(morph.H+morph.P+morph.R-1)<.025){
      // Ratios govern ornament allocation; seed only arranges the marks locally.
      // Count is not measured event count. R stands for residual, not error/noise.
      const countP=Math.round(C(morph.P)*6), countR=Math.round(C(morph.R)*6);
      const lum=e===null?(obs.shape?.relativeRms?.length ? .22 : 1):.22+.78*e;
      for(let j=0;j<countP+countR;j++){
         const transient=j<countP,k=transient?j:j-countP;
         const a=p.angle+hash(p.key,k+21+(transient?0:10))*Math.PI*2;
         const radius=(transient?.48:.67)+hash(p.key,k+51)*.52;
         const pos=p.base.clone().add(V(Math.cos(a)*radius,(transient?.28:.48)+hash(p.key,k+81)*.82,Math.sin(a)*radius));
         particles.push({pos,size:transient?.18+.18*lum:.10+.11*lum,
          alpha:transient?.64*lum:.40*lum,c:col.clone().lerp(new THREE.Color(transient?'#fff4bf':'#dceceb'),.44),
          id:n.id,role:transient?'P-ornament':'R-ornament'});
      }
      if(morph.H>.065){
         // Continuity shown by an unbroken ring; its width is a visual grammar.
         rings.push({pos:p.base.clone().add(V(0,.31,0)),rad:.32+.75*C(morph.H),alpha:.28*C(morph.H)*(e===null?1:.4+.6*e),c:col,id:n.id});
      }
   }
   mosaicSamples(p,u,abstract,particles,rings);
   }
   // Independent supported observations in the new appearance only. These
   // motifs illustrate recurrence, period candidates and retrospective error;
   // they never create a measured distance, sound, source or physical position.
   const structural=structureAt(n.structureVisual,u,{active:true}),rec=structural.recurrence,pred=structural.prediction;
   if(rec&&rec.RR>0){
      const count=1+Math.min(2,Math.floor(rec.RR*3));
      for(let r=0;r<count;r++)rings.push({pos:p.base.clone().add(V(0,.09+.13*r,0)),rad:.43+r*.19+rec.RR*.36,alpha:.16+.24*rec.RR,c:new THREE.Color(abstract?'#8adbd9':'#b1ca79'),id:n.id,role:'recurrence-ornament'});
   }
   if(structural.rhythmPulse!==null){
      const pulse=structural.rhythmPulse;
      glows.push({pos:p.base.clone().add(V(0,.19,0)),size:.62+pulse*.64,alpha:.10+.28*pulse,c:new THREE.Color('#ccebd7'),id:n.id,role:'rhythm-candidate'});
   }
   if(pred&&pred.strength>0){
      const c=new THREE.Color().setHSL(pred.accentHue,.63,.72,THREE.SRGBColorSpace);
      glows.push({pos:p.base.clone().add(V(0,.32,0)),size:.68+pred.strength*2.5,alpha:.12+pred.strength*.38,c,id:n.id,role:'retrospective-prediction-error'});
   }
   const motion=m6?m6Motion:obs.motion,seq=motion?.trajectory;
   // Display causal tail of the recorded local feature trajectory only.
   if(Array.isArray(seq)&&seq.length>=2&&finite(motion.meanTV)&&motion.meanTV>.012&&finite(seq[0]?.t)&&finite(seq.at(-1)?.t)){
     const firstEnd=2*seq[0].t,end=Math.min(u,seq.at(-1).t+seq[0].t);
     const start=Math.max(firstEnd,end-.38);
     if(end>start){
       const points=[];
       for(let k=0;k<9;k++){const t=mix(start,end,k/8),v=pathPoint(p,seq,t);if(v)points.push(v);}
       if(points.length===9){
         ribbons.push({points,alpha:C(motion.meanTV*3.4,.05,.68),c:m6?col:col.clone().lerp(new THREE.Color('#eff8e4'),.26),id:n.id,side:p.side,sky:p.sky,...(m6?{role:'m6-motion-tail'}:{})});
       }
     }
   }
 }
 return {glows,particles,ribbons,rings};
}
export function inspectPhenomena(world,terrain,style='garden',phase=0){
 return samples(plan(world,terrain),style,phase);
}

function makePoints(name,capacity,glow){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('aColor',new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('aSize',new THREE.BufferAttribute(new Float32Array(capacity),1).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('aAlpha',new THREE.BufferAttribute(new Float32Array(capacity),1).setUsage(THREE.DynamicDrawUsage));
 geometry.setAttribute('aKind',new THREE.BufferAttribute(new Float32Array(capacity),1).setUsage(THREE.DynamicDrawUsage));
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,
  uniforms:{uGlow:{value:glow?1:0}},
  vertexShader:`attribute vec3 aColor; attribute float aSize,aAlpha,aKind; varying vec3 vColor; varying float vAlpha,vKind;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.0);vColor=aColor;vAlpha=aAlpha;vKind=aKind;gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(aSize*380.0/max(1.0,-p.z),1.0,90.0);}`,
  fragmentShader:`uniform float uGlow; varying vec3 vColor; varying float vAlpha,vKind;
    void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;if(d>1.)discard;
    float a=mix(1.-smoothstep(.12,1.,d),exp(-7.*d*d)*(1.-smoothstep(.72,1.,d)),uGlow);
    // Point-sprite motifs share kind with Canvas fallback. No particle position
    // encodes real world direction, event count or weather.
    vec2 q=p*2.;
    if(vKind>.5&&vKind<1.5){float arms=min(abs(q.x),min(abs(.5*q.x+.866*q.y),abs(.5*q.x-.866*q.y)));a=max((1.-smoothstep(.045,.105,arms))*(1.-smoothstep(.68,1.,d)),.36*(1.-smoothstep(.03,.20,d)));}
    else if(vKind>1.5&&vKind<2.5){vec2 k=vec2(.8*q.x+.6*q.y,-.6*q.x+.8*q.y);float leaf=abs(k.x)*1.55+abs(k.y)*.66;float body=1.-smoothstep(.65,.93,leaf);float vein=(1.-smoothstep(.025,.065,abs(k.x)))*(1.-smoothstep(.55,.92,abs(k.y)));a=body*.85+vein*.15;}
    else if(vKind>2.5){float diamond=abs(q.x)+abs(q.y);float cross=min(abs(q.x)*1.6+abs(q.y)*.42,abs(q.y)*1.6+abs(q.x)*.42);a=max((1.-smoothstep(.34,.68,diamond)),(1.-smoothstep(.20,.42,cross))*.8);}
    gl_FragColor=vec4(vColor,vAlpha*a);
    #include <colorspace_fragment>
    }`});
 const mesh=new THREE.Points(geometry,material);mesh.name=name;mesh.frustumCulled=false;mesh.userData={role:'local-observation-effect',relationEdges:0};return mesh;
}
function updatePoints(mesh,list,mapPoint){
 const g=mesh.geometry,attrs=g.attributes,n=Math.min(list.length,attrs.aSize.count);
 for(let i=0;i<n;i++){const s=list[i],p=mapPoint?mapPoint(s.id,s.pos):s.pos;attrs.position.setXYZ(i,p.x,p.y,p.z);attrs.aColor.setXYZ(i,s.c.r,s.c.g,s.c.b);attrs.aSize.setX(i,s.size);attrs.aAlpha.setX(i,s.alpha);attrs.aKind.setX(i,s.kind??0);}
 for(const a of Object.values(attrs))a.needsUpdate=true;g.setDrawRange(0,n);
 mesh.userData.nodeIds=list.slice(0,n).map(s=>s.id);
}
function linear(name,capacity){
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('aColor',new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('aAlpha',new THREE.BufferAttribute(new Float32Array(capacity),1).setUsage(THREE.DynamicDrawUsage));
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
  vertexShader:`attribute vec3 aColor;attribute float aAlpha;varying vec3 vColor;varying float vAlpha;void main(){vColor=aColor;vAlpha=aAlpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec3 vColor;varying float vAlpha;void main(){gl_FragColor=vec4(vColor,vAlpha);
  #include <colorspace_fragment>
  }`});
 const obj=new THREE.LineSegments(g,mat);obj.name=name;obj.frustumCulled=false;obj.userData={role:'local-observation-effect',relationEdges:0};return obj;
}
function updateLines(mesh,data,kind,mapPoint){
 const g=mesh.geometry,a=g.attributes;let i=0;
 const add=(pos,c,alpha,id)=>{if(i>=a.aAlpha.count)return;const p=mapPoint?mapPoint(id,pos):pos;a.position.setXYZ(i,p.x,p.y,p.z);a.aColor.setXYZ(i,c.r,c.g,c.b);a.aAlpha.setX(i++,alpha);};
 for(const s of data){
  if(kind==='ring'){
   for(let k=0;k<24;k++){for(const j of [k,k+1]){const t=j*Math.PI/12;add(s.pos.clone().add(V(Math.cos(t)*s.rad,0,Math.sin(t)*s.rad)),s.c,s.alpha,s.id);}}
  }else{
   // 3 parallel, short wisps derived from the same trajectory (not three events).
   for(let strand=-1;strand<=1;strand++)for(let k=0;k<s.points.length-1;k++){
      for(const j of [k,k+1]){const p=s.points[j],t=j/(s.points.length-1),width=.06+.20*p.tv;
       add(p.pos.clone().addScaledVector(s.side,strand*width),s.c,s.alpha*(.12+.88*t)*(strand===0?1:.43),s.id);}
   }
  }
 }
 for(const v of Object.values(a))v.needsUpdate=true;g.setDrawRange(0,i);
 mesh.userData.nodeIds=data.map(s=>s.id);
}
export function buildPhenomena(world,terrain,style='garden',mapPoint=null){
 const g=new THREE.Group();g.name='Phenomena / measured local illustrations';
 const plans=plan(world,terrain);
 const glows=makePoints('Level and structure / glimmers',48*3,true),particles=makePoints('HPR / mixed local particles',48*24,false);
 const ribbons=linear('Motion / local feature trails',48*3*8*2),rings=linear('Shape and HPR / local contours',48*7*24*2);
 g.add(glows,particles,ribbons,rings);
 g.userData={role:'local-observation-effects',relationEdges:0,displayedNodeCount:plans.length,update(phase){
   const f=samples(plans,style,phase);updatePoints(glows,f.glows,mapPoint);updatePoints(particles,f.particles,mapPoint);updateLines(ribbons,f.ribbons,'ribbon',mapPoint);updateLines(rings,f.rings,'ring',mapPoint);
 }};
 g.userData.update(0);return g;
}

const rgba=(c,a)=>'rgba('+Math.round(C(c.r)*255)+','+Math.round(C(c.g)*255)+','+Math.round(C(c.b)*255)+','+C(a)+')';
function ok2(p){return p&&finite(p.x)&&finite(p.y)&&finite(p.d);}
function occluded(p,camera,terrain){const H=terrain?.userData?.heightAt;if(!H||!camera?.position)return false;
 for(let j=1;j<6;j++){const v=camera.position.clone().lerp(p,j/6);if(H(v.x,v.z)>v.y+.22)return true;}return false;}
export function drawPhenomena2D(ctx,world,terrain,camera,style='garden',phase=0,project,mapPoint=null){
 if(typeof project!=='function')return;
 const f=inspectPhenomena(world,terrain,style,phase),projected=[];const proj=(id,p)=>project(mapPoint?mapPoint(id,p):p);const hidden=p=>mapPoint?false:occluded(p,camera,terrain);
 for(const e of [...f.glows,...f.particles]){
  const p=proj(e.id,e.pos);if(!ok2(p)||hidden(e.pos))continue;
  const q=proj(e.id,e.pos.clone().add(V(0,e.size,0)));
  const r=C(ok2(q)?Math.hypot(q.x-p.x,q.y-p.y):e.size*30/p.d,1.1,48);
  projected.push({...e,p,r});
 }
 projected.sort((a,b)=>b.p.d-a.p.d);
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(const e of projected){
  const {p,r}=e, c=e.c.clone().convertLinearToSRGB();
  if(e.kind){
   ctx.save();ctx.translate(p.x,p.y);ctx.strokeStyle=rgba(c,e.alpha);ctx.fillStyle=rgba(c,e.alpha);ctx.lineWidth=Math.max(.7,r*.12);
   if(e.kind===1){ctx.beginPath();for(let j=0;j<3;j++){const a=j*Math.PI/3;ctx.moveTo(-r*.82*Math.cos(a),-r*.82*Math.sin(a));ctx.lineTo(r*.82*Math.cos(a),r*.82*Math.sin(a));}ctx.stroke();}
   else if(e.kind===2){ctx.rotate(-.60);ctx.beginPath();ctx.moveTo(0,-r);ctx.quadraticCurveTo(-r*.68,0,0,r);ctx.quadraticCurveTo(r*.68,0,0,-r);ctx.closePath();ctx.fill();ctx.strokeStyle=rgba(c.clone().lerp(new THREE.Color('#ffffff'),.54),e.alpha);ctx.beginPath();ctx.moveTo(0,-r*.72);ctx.lineTo(0,r*.72);ctx.stroke();}
   else{ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r*.34,-r*.27);ctx.lineTo(r*.79,0);ctx.lineTo(r*.34,r*.27);ctx.lineTo(0,r);ctx.lineTo(-r*.34,r*.27);ctx.lineTo(-r*.79,0);ctx.lineTo(-r*.34,-r*.27);ctx.closePath();ctx.fill();}
   ctx.restore();continue;
  }
  const grad=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);grad.addColorStop(0,rgba(c,e.alpha));grad.addColorStop(.6,rgba(c,e.alpha*.24));grad.addColorStop(1,rgba(c,0));
  ctx.fillStyle=grad;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();
 }
 for(const s of f.rings){
  if(hidden(s.pos))continue;ctx.beginPath();let prev=null;
  for(let i=0;i<=24;i++){const a=i*Math.PI/12,p=proj(s.id,s.pos.clone().add(V(Math.cos(a)*s.rad,0,Math.sin(a)*s.rad)));
   if(!ok2(p)){prev=null;continue;}if(!prev)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);prev=p;}
  ctx.strokeStyle=rgba(s.c.clone().convertLinearToSRGB(),s.alpha);ctx.lineWidth=1;ctx.stroke();
 }
 for(const s of f.ribbons){
  const col=s.c.clone().convertLinearToSRGB();
  // One stroke per strand (not per segment) for a bounded CPU fallback.
  for(let strand=-1;strand<=1;strand++){
   ctx.beginPath();let connected=false,drawn=false;
   for(let i=1;i<s.points.length;i++){
    const to=s.points[i],from=s.points[i-1];if(hidden(to.pos)){connected=false;continue;}
    const a=proj(s.id,from.pos.clone().addScaledVector(s.side,strand*(.06+.2*from.tv))),b=proj(s.id,to.pos.clone().addScaledVector(s.side,strand*(.06+.2*to.tv)));
    if(!ok2(a)||!ok2(b)){connected=false;continue;}
    if(!connected)ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);connected=true;drawn=true;
   }
   if(drawn){ctx.strokeStyle=rgba(col,s.alpha*.65*(strand===0?1:.43));ctx.lineWidth=strand===0?1.8:.8;ctx.stroke();}
  }
 }
 ctx.restore();
}
