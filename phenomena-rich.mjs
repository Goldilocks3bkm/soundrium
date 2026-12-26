import * as THREE from './vendor/three.module.min.js';
import {structureAt} from './structure-scene.mjs';

// Local motion illustrations, not paths between observations nor a physical wind simulation.
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const finite=Number.isFinite;
const mix=(a,b,t)=>a+(b-a)*t;
const frac=x=>x-Math.floor(x);
const hash=(v,k)=>frac(Math.sin(v*127.1+k*311.7)*43758.5453123);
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
   const h=sky?0.25:(n.recipe?.height??1.75)*.56;
   const base=V(n.x,y+h,n.z), key=n.x*1.831+n.y*3.73+n.z*5.19;
   const angle=hash(key,1)*Math.PI*2;
   return {n,sky,base,key,angle,normal:V(Math.cos(angle),0,Math.sin(angle)),side:V(-Math.sin(angle),0,Math.cos(angle))};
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
function samples(plans,style,phase){
 const u=ph(phase),abstract=style==='abstract', glows=[], particles=[],ribbons=[],rings=[];
 for(const p of plans){
   const n=p.n, obs=n.observers??{}, e=envelope(obs.shape,u), col=color(n,abstract);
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
   const seq=obs.motion?.trajectory;
   // Display causal tail of the recorded local feature trajectory only.
   if(Array.isArray(seq)&&seq.length>=2&&finite(obs.motion.meanTV)&&obs.motion.meanTV>.012&&finite(seq[0]?.t)&&finite(seq.at(-1)?.t)){
     const firstEnd=2*seq[0].t,end=Math.min(u,seq.at(-1).t+seq[0].t);
     const start=Math.max(firstEnd,end-.38);
     if(end>start){
       const points=[];
       for(let k=0;k<9;k++){const t=mix(start,end,k/8),v=pathPoint(p,seq,t);if(v)points.push(v);}
       if(points.length===9){
         ribbons.push({points,alpha:C(obs.motion.meanTV*3.4,.05,.68),c:col.clone().lerp(new THREE.Color('#eff8e4'),.26),id:n.id,side:p.side,sky:p.sky});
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
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,
  uniforms:{uGlow:{value:glow?1:0}},
  vertexShader:`attribute vec3 aColor; attribute float aSize,aAlpha; varying vec3 vColor; varying float vAlpha;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.0);vColor=aColor;vAlpha=aAlpha;gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(aSize*380.0/max(1.0,-p.z),1.0,90.0);}`,
  fragmentShader:`uniform float uGlow; varying vec3 vColor; varying float vAlpha;
    void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;if(d>1.)discard;
    float a=mix(1.-smoothstep(.12,1.,d),exp(-7.*d*d)*(1.-smoothstep(.72,1.,d)),uGlow);
    gl_FragColor=vec4(vColor,vAlpha*a);
    #include <colorspace_fragment>
    }`});
 const mesh=new THREE.Points(geometry,material);mesh.name=name;mesh.frustumCulled=false;mesh.userData={role:'local-observation-effect',relationEdges:0};return mesh;
}
function updatePoints(mesh,list,mapPoint){
 const g=mesh.geometry,attrs=g.attributes,n=Math.min(list.length,attrs.aSize.count);
 for(let i=0;i<n;i++){const s=list[i],p=mapPoint?mapPoint(s.id,s.pos):s.pos;attrs.position.setXYZ(i,p.x,p.y,p.z);attrs.aColor.setXYZ(i,s.c.r,s.c.g,s.c.b);attrs.aSize.setX(i,s.size);attrs.aAlpha.setX(i,s.alpha);}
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
 const glows=makePoints('Level and structure / glimmers',48*3,true),particles=makePoints('HPR / local particles',48*12,false);
 const ribbons=linear('Motion / local feature trails',48*3*8*2),rings=linear('Shape and HPR / local contours',48*5*24*2);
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
