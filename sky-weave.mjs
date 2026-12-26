import {visualRecipe} from './scene-intent.mjs';
import {detailWitness,detailPeaks} from './m6-visual-affinity.mjs';
import {M6_SKY_WEAVE_VERSION,M6_SKY_WEAVE_RULES,m6SkyBandKind} from './m6-sky-weave-rules.mjs';
import * as THREE from './vendor/three.module.min.js';
import {skyMosaicWitness} from './sky-mosaic.mjs';
import {nodeBase,sphereFrame,SPHERE_RADIUS} from './worldrium.mjs';
export const SKY_WEAVE_VERSION='soundrium.sky-weave.v1';
export const SKY_WEAVE_NODE_CAP=72;
const CPU_PART_CAP=420,OBS='soundrium.shape-motion-hpr.local.v1';
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite,V=(x,y,z)=>new THREE.Vector3(x,y,z);
const sum=a=>a.reduce((s,x)=>s+x,0),unit=x=>finite(x)&&x>=0&&x<=1;
const NAMES=['forest','snow','crystal','shore'],KINDS={forest:'wind',snow:'frost',crystal:'light',shore:'cloud'};
const PALETTE={garden:{forest:'#86c5b7',snow:'#c9dded',crystal:'#d8b4e4',shore:'#efd0a0'},abstract:{forest:'#8bc5d2',snow:'#cdd7f8',crystal:'#c6a6ed',shore:'#e6c4ba'}};
const BAND=['#9a9bd2','#7eacdc','#69c1d0','#77c6ba','#b3cca1','#e6d29b','#e6b6a0','#daacd4'];
const hash=(s,k=0)=>{let h=2166136261;for(const c of String(s)+'|'+k){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0)/4294967296;};
function shapeOf(n){
 const q=n.observers?.shape,r=q?.relativeRms;
 if(!Array.isArray(r)||r.length!==20||!r.every(unit)||Math.abs(Math.max(...r)-1)>1e-5||!finite(n.start)||!finite(n.end)||Math.abs(n.end-n.start-1)>1e-7)return null;
 if(!n.numericOnly&&(q.version!==OBS||q.supportSeconds!==1||q.windowCount!==20||q.windowSeconds!==.05||!finite(q.peakRms)||q.peakRms<=0))return null;
 return {relativeRms:[...r],supportSeconds:1};
}
function motionOf(n){
 const m=n.observers?.motion,seq=m?.trajectory;
 if(!Array.isArray(seq)||seq.length<2||seq.length>256)return null;
 let half,step;
 if(n.numericOnly){half=seq[0]?.t;step=seq[1]?.t-half;if(!finite(half)||half<=0||!finite(step)||step<=0)return null;}
 else{
  const rate=n.sourceRate??(n.endFrame-n.startFrame);
  if(m.version!==OBS||m.supportSeconds!==1||!Number.isSafeInteger(rate)||rate<1000||!Number.isSafeInteger(m.windowFrames)||!Number.isSafeInteger(m.hopFrames)||m.windowFrames<=0||m.hopFrames<=0||!Number.isSafeInteger(m.validPairs)||m.validPairs<1||!unit(m.meanTV)||seq.length!==Math.floor((rate-m.windowFrames)/m.hopFrames)+1)return null;
  half=m.windowFrames/(2*rate);step=m.hopFrames/rate;
 }
 const rows=[];let pairs=0;
 for(let i=0;i<seq.length;i++){
  const a=seq[i],end=a?.t+half;if(!finite(a?.t)||Math.abs(a.t-(half+i*step))>1e-7||end>1+1e-7)return null;
  let delta=null;
  if(Array.isArray(a.delta)&&[8,32].includes(a.delta.length)&&a.delta.every(x=>finite(x)&&Math.abs(x)<=1)&&Math.abs(sum(a.delta))<1e-6&&unit(a.tv)&&Math.abs(sum(a.delta.map(Math.abs))*.5-a.tv)<1e-6){
   const stride=a.delta.length/8;delta=Array.from({length:8},(_,j)=>sum(a.delta.slice(j*stride,(j+1)*stride)));
  }
  const centroid=unit(a.centroid)?a.centroid:null,tv=unit(a.tv)?a.tv:null,dir=finite(a.direction)&&Math.abs(a.direction)<=1?a.direction:null;
  if(!n.numericOnly){
   if(i===0&&(tv!==null||dir!==null||a.delta))return null;
   if(tv!==null){if(!delta||!Array.isArray(a.delta)||a.delta.length!==32||centroid===null||dir===null||Math.abs(sum(a.delta.map((x,k)=>x*k/31))-dir)>1e-6)return null;pairs++;}
   else if(dir!==null||a.delta)return null;
  }
  // Both actual adjacent frames must support a change. Numeric preview is
  // explicitly hypothetical, not a new recorded measurement.
  rows.push({supportEnd:end,centroid,tv,dir,delta});
 }
 if(!n.numericOnly&&pairs!==m.validPairs)return null;
 return {rows,kind:n.numericOnly?'hypothetical-window':'complete-stft-window'};
}
function hprOf(n){
 const m=n.observers?.morphology;
 if(!m||!['H','P','R'].every(k=>unit(m[k]))||Math.abs(m.H+m.P+m.R-1)>1e-5)return null;
 if(!n.numericOnly&&(m.version!==OBS||m.scope!=='complete centered supports only'||m.maskWeight!=='linear power'||!Number.isSafeInteger(m.cells)||m.cells<=0||m.medianTimeFrames!==9||m.medianFrequencyBins!==9))return null;
 return {H:m.H,P:m.P,R:m.R};
}
function levelOf(n){
 if(!finite(n.rmsDb))return null;
 if(!n.numericOnly&&(!finite(n.rms)||n.rms<=0||Math.abs(n.rmsDb-20*Math.log10(n.rms))>1e-5))return null;
 return C((n.rmsDb+65)/60);
}
function skyRecipe(n){
 const witness=skyMosaicWitness(n);if(!witness)return null;
 const recipe=visualRecipe(n),bs=recipe?.bands;
 if(!Array.isArray(bs)||bs.length!==8||!bs.every((b,i)=>b.band===i&&unit(b.mass))||Math.abs(sum(bs.map(b=>b.mass))-1)>1e-6)return null;
 const shape=shapeOf(n);if(!shape)return null;
 const mass=bs.map(b=>b.mass),stored=Array.isArray(n.coarse)&&n.coarse.length===8?n.coarse:Array.isArray(n.detail)&&n.detail.length===32?Array.from({length:8},(_,i)=>sum(n.detail.slice(i*4,i*4+4))):null;
 if(!stored||!stored.every((v,i)=>unit(v)&&Math.abs(v-mass[i])<1e-6))return null;
 const entropy=-sum(mass.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(8),centroid=sum(mass.map((x,i)=>x*i/7));
 const p=recipe.mosaic.evidence;
 if(recipe.m6){
  // Keep the complete old shape/Texture/support validation above. This is a
  // new presentation of the same comparable upper node, not another metric.
  const d=detailWitness(n),color=witness.pigment??recipe.m6.color,peaks=d.detail?detailPeaks(d.detail):[];
  const valid=!!d.detail&&[color?.h,color?.s,color?.l].every(unit);
  // The already measured local peaks are checked against the detail32 witness;
  // fabricated/invalid peak values cannot enter the new sky palette.
  const accepted=valid&&Array.isArray(color.peaks)?peaks.filter(q=>color.peaks.some(v=>[v?.band,v?.height,v?.prominence,v?.h].every(finite)&&Math.abs(v.band-q.band)<1e-8&&Math.abs(v.height-q.height)<1e-8&&Math.abs(v.prominence-q.prominence)<1e-8&&Math.abs(v.h-q.h)<1e-8)):[];
  const pigment=valid?{h:color.h,s:color.s,l:color.l,peaks:accepted,reason:color.reason??null}:{h:0,s:0,l:.70,peaks:[],reason:d.reason??'detail32-pigment-invalid'};
  return {id:n.id,m6:true,sourceKind:n.numericOnly?'hypothetical-numeric':'recorded-observation',mass,detail32:d.detail,pigment,shape,motion:motionOf(n),hpr:hprOf(n),level:levelOf(n),entropy,centroid,
   spread:finite(p?.temporalSpread)?C(p.temporalSpread/.29):null,contrast:unit(p?.contrast)?p.contrast:null,
   position:[n.x,n.y,n.z],supportSeconds:1,dir:witness.dir,angularRadius:.15+.28*entropy,
   interpretation:'detail32-supported illustrative sky weave; not physical weather, source direction or distance'};
 }
 return {id:n.id,sourceKind:n.numericOnly?'hypothetical-numeric':'recorded-observation',weights:{...witness.weights},mass,shape,motion:motionOf(n),hpr:hprOf(n),level:levelOf(n),entropy,centroid,
  spread:finite(p?.temporalSpread)?C(p.temporalSpread/.29):null,contrast:unit(p?.contrast)?p.contrast:null,
  position:[n.x,n.y,n.z],supportSeconds:1,dir:witness.dir,angularRadius:.15+.28*entropy,
  interpretation:'visual sky subdivisions around comparable upper observation, not physical weather, source direction or distance'};
}
// Completed local support only. Static time-aggregate pigments/HPR are
// retrospective, not a claim that these formed instantaneously in real time.
export function skyWeaveState(recipe,phase){
 const u=C(finite(phase)?phase:0),bins=recipe.shape.relativeRms,power=bins.map(x=>x*x),count=Math.min(20,Math.floor(u*20+1e-9)),total=sum(power);
 const env=count?bins[count-1]:null,growth=sum(power.slice(0,count))/total;
 let motion=null;for(const row of recipe.motion?.rows??[]){if(row.supportEnd>u+1e-9)break;motion=row;}
 return {phase:u,completedBins:count,env,growth,open:env===null?.44:.44+.56*env,
  levelGlow:recipe.level===null?null:env===null?0:recipe.level*(.2+.8*env),
  motionSupportEnd:motion?.supportEnd??null,bend:motion?.centroid===null||motion?.centroid===undefined?0:C((motion.centroid-recipe.centroid)*2,-.65,.65),
  tv:motion?.tv??null,dir:motion?.dir??null,bandDelta:motion?.delta??null,staticMorphology:recipe.hpr};
}
function choose(weights,u){let v=0;for(const k of NAMES){v+=weights[k];if(u<v+1e-12)return k;}return NAMES.at(-1);}
function planPart(r,k){
 const t=k/8,kind=choose(r.weights,(t+.5/8+hash(r.id,12)*.17)%1),m=r.mass[k],root=2.25+1.25*r.entropy;
 const x=(k-3.5)*root*.53,y=Math.sin(t*2*Math.PI)*root*.20,z=Math.cos(t*2*Math.PI)*root*.18;
 const size=.38+1.08*Math.sqrt(m),sx=root*(.34+.46*size),sy=root*(.16+.34*size),sz=root*(.16+.24*size);
 if(kind==='forest')return {kind:KINDS[kind],band:k,material:kind,x,y,z,sx:sx*1.2,sy:sy*.8,sz:sz*.63,rotation:.3*Math.sin(t*6.28),role:'band'};
 if(kind==='snow')return {kind:KINDS[kind],band:k,material:kind,x,y,z,sx:sx*.83,sy:sy*1.12,sz:sz*.74,rotation:hash(r.id,k)*2*Math.PI,role:'band'};
 if(kind==='crystal')return {kind:KINDS[kind],band:k,material:kind,x,y,z,sx:sx*.68,sy:sy*1.7,sz:sz*.55,rotation:.5*Math.sin(t*6.28),role:'band'};
 return {kind:KINDS[kind],band:k,material:kind,x,y,z,sx:sx*1.13,sy:sy*.76,sz:sz*.72,rotation:.12*Math.sin(t*6.28),role:'band'};
}
function hprParts(r){
 const h=r.hpr;if(!h)return [];
 const out=[],root=2.25+1.25*r.entropy;
 if(h.H>0)out.push({kind:'wind',band:null,material:'forest',role:'H',x:0,y:-.22,z:-.10,sx:root*(.4+.9*h.H),sy:.15+.52*h.H,sz:.18,rotation:0});
 if(h.P>0)out.push({kind:'light',band:null,material:'crystal',role:'P',x:root*.17,y:.65,z:.05,sx:.16+.48*h.P,sy:.22+.9*h.P,sz:.2,rotation:.2});
 if(h.R>0)out.push({kind:'mist',band:null,material:'snow',role:'R',x:-root*.16,y:-.48,z:-.22,sx:root*(.50+.56*h.R),sy:.12+.48*h.R,sz:.40+.6*h.R,rotation:-.1});
 return out;
}
function m6Parts(r){
 const out=[],root=2.25+1.25*r.entropy;
 if(r.detail32)for(let k=0;k<8;k++){
  const group=r.detail32.slice(k*4,k*4+4),mass=sum(group),peak=r.pigment.peaks.find(q=>Math.floor(q.band/4)===k)??null,kind=m6SkyBandKind(group,peak);
  if(!kind)continue;
  const t=k/8,x=(k-3.5)*root*.53,y=Math.sin(t*2*Math.PI)*root*.20,z=Math.cos(t*2*Math.PI)*root*.18;
  const size=.38+1.08*Math.sqrt(mass),sx=root*(.34+.46*size),sy=root*(.16+.34*size),sz=root*(.16+.24*size);
  const shape=kind==='light'?[sx*.65,sy*1.75,sz*.52,.52*Math.sin(t*TAU)]:
   kind==='frost'?[sx*.95,sy*1.38,sz*.78,t*TAU]:
   kind==='cloud'?[sx*1.26,sy*.85,sz*.82,.14*Math.sin(t*TAU)]:
   [sx*1.34,sy*.68,sz*.62,.36*Math.sin(t*TAU)];
  out.push({kind,band:k,role:'band',slot:'band-'+k,x,y,z,sx:shape[0],sy:shape[1],sz:shape[2],rotation:shape[3],hue:peak?.h??r.pigment.h});
 }
 // Independent observed morphology: continuous curved film, short bright
 // faceted part, residual veil. Color remains the individual pigment even
 // for these roles. Zero shares and missing morphology add nothing.
 const h=r.hpr;if(h){
  if(h.H>0)out.push({kind:'wind',band:null,role:'H',slot:'H',x:0,y:-.30,z:-.16,sx:root*(.65+1.28*h.H),sy:.22+.68*h.H,sz:.26,rotation:0,hue:r.pigment.h});
  if(h.P>0)out.push({kind:'light',band:null,role:'P',slot:'P',x:root*.21,y:.78,z:.05,sx:.25+.65*h.P,sy:.34+1.24*h.P,sz:.27,rotation:.21,hue:r.pigment.h});
  if(h.R>0)out.push({kind:'mist',band:null,role:'R',slot:'R',x:-root*.18,y:-.62,z:-.28,sx:root*(.68+.83*h.R),sy:.24+.73*h.R,sz:.48+.75*h.R,rotation:-.12,hue:r.pigment.h});
 }
 return out;
}
const TAU=2*Math.PI;
const codeCmp=(a,b)=>String(a)<String(b)?-1:String(a)>String(b)?1:0;
const partOrder=(a,b)=>codeCmp(a.id,b.id)||codeCmp(a.role,b.role)||(a.band??-1)-(b.band??-1)||codeCmp(a.slot,b.slot)||codeCmp(a.kind,b.kind);
function buildM6SkyWeavePlan(world,terrain,style,sphereMode){
 const nodes=(world?.nodes??[]).slice().sort((a,b)=>codeCmp(a.id,b.id));
 const entries=[],seen=new Set();
 for(const n of nodes){
  if(seen.has(String(n.id)))throw new TypeError('Duplicate M6 sky observation ID');seen.add(String(n.id));
  if(!visualRecipe(n)?.m6)continue;
  const r=skyRecipe(n);if(!r)continue;
  const sphere=sphereMode!=='off',origin=sphere?nodeBase(n,terrain).point:V(n.x,n.y,n.z),basis=sphere?new THREE.Quaternion().setFromRotationMatrix(sphereFrame(n.x,n.z).basis):new THREE.Quaternion();
  // Purely artistic phase from the measured band centroid. Identity is
  // never a source of type/number/geometry or orientation.
  basis.multiply(new THREE.Quaternion().setFromAxisAngle(V(0,1,0),(r.centroid-.5)*1.25));
  entries.push({recipe:r,origin,basis,parts:m6Parts(r)});
 }
 const subdivisions=Array.from({length:24},(_,i)=>({index:i,ids:[],weights:null,rgb:null}));
 for(const e of entries){const d=e.recipe.dir,az=((Math.atan2(d[2],d[0])/(TAU)%1)+1)%1,idx=Math.min(11,Math.floor(az*12))+(d[1]>.65?12:0);subdivisions[idx].ids.push(e.recipe.id);}
 const lookup=new Map(entries.map(e=>[e.recipe.id,e.recipe]));
 for(const cell of subdivisions)if(cell.ids.length){
  const colors=cell.ids.map(id=>{const p=lookup.get(id).pigment;return new THREE.Color().setHSL(p.h,p.s,p.l,THREE.SRGBColorSpace)});
  const c=colors.reduce((a,x)=>a.add(x),new THREE.Color(0,0,0)).multiplyScalar(1/colors.length).getRGB({},THREE.SRGBColorSpace);cell.rgb=[c.r,c.g,c.b];
 }
 // Canonical entries are never truncated. The sole selection applies to
 // display only. Stable ID order is a presentation budget, not a metric.
 const displayEntries=entries.filter(e=>e.parts.length>0).slice(0,SKY_WEAVE_NODE_CAP);
 return {version:M6_SKY_WEAVE_VERSION,m6:true,style,sphereMode,entries,displayEntries,subdivisions,
  stats:{supported:entries.length,displayed:displayEntries.length,parts:displayEntries.reduce((s,e)=>s+e.parts.length,0),canonicalParts:entries.reduce((s,e)=>s+e.parts.length,0)},meaning:'detail32 illustrative sky weave, stable presentation budget; no physical sky/weather'};
}
export function buildSkyWeavePlan(world,terrain,style='garden',sphereMode='off'){
 if((world?.nodes??[]).some(n=>!!visualRecipe(n)?.m6))return buildM6SkyWeavePlan(world,terrain,style,sphereMode);
 const selected=[],seen=new Set();
 for(const n of world?.nodes??[]){if(seen.has(n.id))continue;seen.add(n.id);const r=skyRecipe(n);if(r)selected.push({n,r});}
 const allCount=selected.length,entries=[];
 for(const {n,r} of selected.slice(0,SKY_WEAVE_NODE_CAP)){
  const sphere=sphereMode!=='off',origin=sphere?nodeBase(n,terrain).point:V(n.x,n.y,n.z),basis=sphere?new THREE.Quaternion().setFromRotationMatrix(sphereFrame(n.x,n.z).basis):new THREE.Quaternion(),angle=(hash(n.id,88)-.5)*1.25;
  basis.multiply(new THREE.Quaternion().setFromAxisAngle(V(0,1,0),angle));
  const parts=r.mass.map((m,i)=>m>0?planPart(r,i):null).filter(Boolean).concat(hprParts(r));
  entries.push({recipe:r,origin,basis,parts});
 }
 const subdivisions=Array.from({length:24},(_,i)=>({index:i,ids:[],weights:null}));
 for(const e of entries){const d=e.recipe.dir,az=((Math.atan2(d[2],d[0])/(Math.PI*2)%1)+1)%1,idx=Math.min(11,Math.floor(az*12))+(d[1]>.65?12:0);subdivisions[idx].ids.push(e.recipe.id);}
 const lookup=new Map(entries.map(e=>[e.recipe.id,e.recipe]));
 for(const cell of subdivisions)if(cell.ids.length)cell.weights=Object.fromEntries(NAMES.map(k=>[k,sum(cell.ids.map(id=>lookup.get(id).weights[k]))/cell.ids.length]));
 return {version:SKY_WEAVE_VERSION,style,sphereMode,entries,subdivisions,stats:{supported:allCount,displayed:entries.length,parts:entries.reduce((s,e)=>s+e.parts.length,0)},meaning:'bounded local sky weave from recorded comparable upper observations only; no physical sky/weather'};
}
function pigment(entry,part,st,style){
 const r=entry.recipe;
 if(r.m6){const p=r.pigment;return new THREE.Color().setHSL(part.hue,p.s,C(p.l+(st.levelGlow??0)*M6_SKY_WEAVE_RULES.brightnessDelta),THREE.SRGBColorSpace);}
 const pal=PALETTE[style]??PALETTE.garden,c=new THREE.Color(0,0,0);
 for(const k of NAMES)c.add(new THREE.Color(pal[k]).multiplyScalar(r.weights[k]));
 c.lerp(new THREE.Color(pal[part.material]),.54);
 if(part.band!==null)c.lerp(new THREE.Color(BAND[part.band]),.26);
 if(st.bandDelta&&part.band!==null){const d=st.bandDelta[part.band];c.lerp(new THREE.Color(d>0?'#fff3c3':'#abc9df'),Math.min(.22,Math.abs(d)*.60));}
 if(st.levelGlow!==null)c.lerp(new THREE.Color('#fff7cf'),st.levelGlow*(part.role==='P'?.46:.18));
 return c;
}
export function skyWeavePhaseKey(plan,phase){
 const u=C(finite(phase)?phase:0),count=Math.min(20,Math.floor(u*20+1e-9));
 return plan.entries.map(e=>{let end=null;for(const row of e.recipe.motion?.rows??[]){if(row.supportEnd>u+1e-9)break;end=row.supportEnd;}return count+':'+(end??'-')}).join('|');
}
export function evaluateSkyWeave(plan,phase,{display=false}={}){
 const out=[],local=new THREE.Quaternion(),axis=V(0,0,1),temp=new THREE.Matrix4(),sphere=plan.sphereMode!=='off',qScale=sphere?.82:1;
 for(const e of (display&&plan.m6?plan.displayEntries:plan.entries)){const r=e.recipe,st=skyWeaveState(r,phase);
  for(const p of e.parts){
   const delta=p.band!==null&&st.bandDelta?st.bandDelta[p.band]:0,localScale=1+.38*C(delta,-.7,.7),growth=.58+.42*Math.sqrt(st.growth),bend=st.tv===null?0:st.bend*(.2+.8*st.tv);
   const x=p.x+ (st.motionSupportEnd===null?0:bend*.75),y=p.y+(p.band===null?0:delta*.50),z=p.z+(st.dir??0)*.35;
   const pos=V(x,y,z).multiplyScalar(qScale).applyQuaternion(e.basis).add(e.origin),q=e.basis.clone().multiply(local.setFromAxisAngle(axis,p.rotation+(p.kind==='wind'?bend*.72:bend*.20))),scale=V(p.sx*growth*localScale,p.sy*growth*(p.role==='band'?st.open:1),p.sz*growth).multiplyScalar(qScale);
   temp.compose(pos,q,scale);out.push({id:r.id,kind:p.kind,role:p.role,band:p.band,matrix:temp.clone(),color:pigment(e,p,st,plan.style),center:pos,...(plan.m6?{slot:p.slot}:{})});
  }
 }
 return out;
}
/** Independent compact angular field for a later sky wash, not source
 * direction. Only nodes whose local artistic footprint actually covers the
 * queried projected direction contribute; unsupported directions null. */
export function sampleSkyWeaveField(plan,direction,phase=1){
 const d=direction?.isVector3?direction.clone():Array.isArray(direction)&&direction.length===3?V(...direction):null;if(!d||!finite(d.length())||d.lengthSq()<1e-12)return null;d.normalize();if(d.y<=.04)return null;
 const total={forest:0,snow:0,crystal:0,shore:0},support=[],c=new THREE.Color(0,0,0);let weight=0,glow=0,gWeight=0;
 for(const e of plan.entries){const r=e.recipe,v=V(...r.dir),angle=Math.acos(C(v.dot(d),-1,1));if(angle>=r.angularRadius)continue;
  const w=(1-(angle/r.angularRadius)**2)**2;weight+=w;support.push(r.id);
  if(plan.m6){const p=r.pigment;c.add(new THREE.Color().setHSL(p.h,p.s,p.l,THREE.SRGBColorSpace).multiplyScalar(w));}
  else for(const k of NAMES)total[k]+=w*r.weights[k];
  const s=skyWeaveState(r,phase);if(s.levelGlow!==null){glow+=w*s.levelGlow;gWeight+=w;}
 }
 if(!(weight>0))return null;
 if(plan.m6){const p=c.multiplyScalar(1/weight).getRGB({},THREE.SRGBColorSpace);return {sourceIds:support,mask:C(weight),weights:null,rgb:[p.r,p.g,p.b],levelGlow:gWeight?glow/gWeight:null,meaning:'compact visual upper support, not physical direction'};}
 return {sourceIds:support,mask:C(weight),weights:Object.fromEntries(NAMES.map(k=>[k,total[k]/weight])),levelGlow:gWeight?glow/gWeight:null,meaning:'compact visual upper support, not physical direction'};
}
const tri=(t,p,q,r,s=1)=>t.push({p:[p,q,r],shade:s});
function quad(t,p,q,r,s,shade){tri(t,p,q,r,shade);tri(t,p,r,s,shade);}
function wind(){const o=[];for(let j=0;j<8;j++){const a=j/8,b=(j+1)/8,P=(t,s)=>V(-1+2*t,Math.sin(t*5.5)*.19+s*(.10+.16*Math.sin(Math.PI*t)),s*.10+Math.cos(t*4)*.07);quad(o,P(a,-1),P(b,-1),P(b,1),P(a,1),j%2?.78:1);}return o;}
function frost(){const o=[];for(let j=0;j<6;j++){const a=j*Math.PI/3,d=V(Math.cos(a),Math.sin(a),0),s=V(-Math.sin(a),Math.cos(a),0),root=V(0,0,0),end=d.clone(),l=d.clone().multiplyScalar(.43).addScaledVector(s,.16).add(V(0,0,.10)),r=d.clone().multiplyScalar(.43).addScaledVector(s,-.16).add(V(0,0,.10));tri(o,root,l,end,1);tri(o,root,end,r,.84);}return o;}
function light(){const o=[],a=V(0,1,0),b=V(0,-1,0),r=[V(.46,0,0),V(0,0,.32),V(-.46,0,0),V(0,0,-.32)];for(let i=0;i<4;i++){tri(o,a,r[i],r[(i+1)%4],i%2?.82:1);tri(o,b,r[(i+1)%4],r[i],i%2?.74:.93);}return o;}
function cloud(){const o=[];for(let j=0;j<3;j++){const center=V((j-1)*.42,.06*Math.sin(j),0),r=.50+(j===1?.15:0),front=center.clone().add(V(0,0,.34));for(let i=0;i<8;i++){const a=i*Math.PI/4,b=(i+1)*Math.PI/4;tri(o,front,center.clone().add(V(Math.cos(a)*r,Math.sin(a)*r*.46,-.05)),center.clone().add(V(Math.cos(b)*r,Math.sin(b)*r*.46,-.05)),.84+.14*Math.sin(a)**2);}}return o;}
function mist(){const o=[];for(let i=0;i<8;i++){const x=-1+i*.25;quad(o,V(x,-.14,0),V(x+.25,-.14,0),V(x+.25,.28*Math.sin((i+1)/8*Math.PI),.24),V(x,.28*Math.sin(i/8*Math.PI),.24),.75+.23*Math.sin(i/8*Math.PI));}return o;}
export const SKY_TEMPLATES=Object.freeze({wind:wind(),frost:frost(),light:light(),cloud:cloud(),mist:mist()});
const OPACITY={wind:.75,frost:.87,light:.94,cloud:.70,mist:.40};
function geometryOf(template){const p=[],color=[];for(const f of template)for(const v of f.p){p.push(...v.toArray());color.push(f.shade,f.shade,f.shade)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.computeVertexNormals();return g;}
export function buildSkyWeaveLayer(plan){
 const group=new THREE.Group();group.name='Sky weave · local completed observations';const owned=[],counts=new Map();
 for(const e of (plan.m6?plan.displayEntries:plan.entries))for(const p of e.parts)counts.set(p.kind,(counts.get(p.kind)??0)+1);
 for(const [kind,count] of counts){const geo=geometryOf(SKY_TEMPLATES[kind]),mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:OPACITY[kind],depthTest:true,depthWrite:false,toneMapped:false});
  const mesh=new THREE.InstancedMesh(geo,mat,count);mesh.name='sky-weave-'+kind;mesh.frustumCulled=false;mesh.raycast=()=>{};mesh.renderOrder=4;mesh.userData={role:'local-atmosphere-decoration',selectable:false,evidence:false,nodeIds:[]};group.add(mesh);owned.push({kind,mesh,geo,mat});}
 let lastKey=null;function update(phase){const key=skyWeavePhaseKey(plan,phase);if(key===lastKey)return false;lastKey=key;const rows=evaluateSkyWeave(plan,phase,{display:true}),by=new Map();for(const o of rows){const a=by.get(o.kind)??[];a.push(o);by.set(o.kind,a);}
  for(const {kind,mesh} of owned){const list=by.get(kind)??[];mesh.count=list.length;for(let i=0;i<list.length;i++){mesh.setMatrixAt(i,list[i].matrix);mesh.setColorAt(i,list[i].color);}mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}return true;
 }
 update(0);group.visible=owned.length>0;group.userData={role:'local-atmosphere-decoration',selectable:false,evidence:false,skyNodeIds:(plan.m6?plan.displayEntries:plan.entries).map(e=>e.recipe.id),stats:plan.stats,update,dispose(){group.visible=false;for(const {mesh,geo,mat} of owned.splice(0)){group.remove(mesh);mesh.dispose();geo.dispose();mat.dispose();}}};return group;
}
function project(v,c,w,h){const d=-v.clone().applyMatrix4(c.matrixWorldInverse).z,q=v.clone().project(c);if(d<=Math.max(.08,c.near)||d>=c.far||![q.x,q.y,q.z].every(finite)||q.z< -1||q.z>1)return null;return {x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h,d};}
function drawSkyWithRows(ctx,plan,camera,phase,opts={},evaluated=null){
 const w=opts.width,h=opts.height;if(!plan||!camera||!(w>0&&h>0)||opts.view==='map')return {parts:0,faces:0};
 camera.updateMatrixWorld(true);const rows=evaluated??evaluateSkyWeave(plan,phase,{display:true}),projected=[],patches=[];
 for(const r of rows){const p=project(r.center,camera,w,h);if(!p||p.x< -100||p.x>w+100||p.y< -100||p.y>h+100)continue;projected.push({r,p});}
 // Back-to-front face ordering. Bound CPU projection on mobile. Omissions are
 // view-only and never erase observations, select or create new links.
 projected.sort((a,b)=>a.p.d-b.p.d||(plan.m6?partOrder(a.r,b.r):String(a.r.id).localeCompare(String(b.r.id))));
 let n=0;
 for(const {r} of projected.slice(0,Math.max(0,Math.min(CPU_PART_CAP,Number.isInteger(opts.maxParts)?opts.maxParts:CPU_PART_CAP)))){let fCount=0;const vertices=new Map(),colors=new Map();
  const at=v=>{if(!vertices.has(v))vertices.set(v,project(v.clone().applyMatrix4(r.matrix),camera,w,h));return vertices.get(v);};
  const tint=shade=>{if(!colors.has(shade))colors.set(shade,'#'+r.color.clone().multiplyScalar(shade).getHexString());return colors.get(shade);};
  for(const f of SKY_TEMPLATES[r.kind]){const pp=f.p.map(at);if(!pp.every(Boolean)||pp.every(q=>q.x<0)||pp.every(q=>q.x>w)||pp.every(q=>q.y<0)||pp.every(q=>q.y>h))continue;
   patches.push({p:pp,c:tint(f.shade),d:pp.reduce((s,p)=>s+p.d,0)/3,a:OPACITY[r.kind]});fCount++;
  }if(fCount)n++;
 }
 patches.sort((a,b)=>b.d-a.d);ctx.save();for(const f of patches){ctx.globalAlpha=f.a;ctx.beginPath();ctx.moveTo(f.p[0].x,f.p[0].y);ctx.lineTo(f.p[1].x,f.p[1].y);ctx.lineTo(f.p[2].x,f.p[2].y);ctx.closePath();ctx.fillStyle=f.c;ctx.fill();}ctx.restore();return {parts:n,faces:patches.length};
}
export function drawSkyWeave2D(ctx,plan,camera,phase,opts={}){return drawSkyWithRows(ctx,plan,camera,phase,opts);}
// Static camera and same completed support: projection need not repaint until
// new observed envelope/STFT support becomes available. No interpolation or
// arbitrary time-driven motion occurs between such completed states.
export function createSkyWeaveCpuLayer(makeCanvas=null){
 const factory=makeCanvas??(()=>typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):globalThis.document?.createElement?.('canvas')??null);
 let canvas=null,lastKey=null,lastPlan=null,lastStats=null;
 let evaluatedPlan=null,evaluatedKey=null,evaluatedRows=null;
 function rowsAt(plan,phase,key=skyWeavePhaseKey(plan,phase)){
  if(plan!==evaluatedPlan||key!==evaluatedKey){evaluatedRows=evaluateSkyWeave(plan,phase,{display:true});evaluatedPlan=plan;evaluatedKey=key;}
  return evaluatedRows;
 }
 return {draw(ctx,plan,camera,phase,opts={}){
  if(!plan||!camera||opts.view==='map')return {parts:0,faces:0,cacheHit:false};
  camera.updateMatrixWorld(true);const {width:w,height:h}=opts,dpr=opts.dpr??1;if(!(w>0&&h>0&&dpr>0))return {parts:0,faces:0,cacheHit:false};
  const phaseKey=skyWeavePhaseKey(plan,phase),key=[w,h,dpr,opts.view,opts.maxParts,phaseKey,...camera.matrixWorld.elements,...camera.projectionMatrix.elements].join('|');
  if(canvas&&lastKey===key&&lastPlan===plan){ctx.drawImage(canvas,0,0,w,h);return {...lastStats,cacheHit:true};}
  if(!canvas)try{canvas=factory()}catch{canvas=null;}
  if(!canvas)return {...drawSkyWithRows(ctx,plan,camera,phase,opts,rowsAt(plan,phase,phaseKey)),cacheHit:false};
  const sub=canvas.getContext('2d',{alpha:true});if(!sub){canvas=null;return {...drawSkyWithRows(ctx,plan,camera,phase,opts,rowsAt(plan,phase,phaseKey)),cacheHit:false};}
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);sub.setTransform(dpr,0,0,dpr,0,0);lastStats=drawSkyWithRows(sub,plan,camera,phase,opts,rowsAt(plan,phase,phaseKey));lastKey=key;lastPlan=plan;ctx.drawImage(canvas,0,0,w,h);return {...lastStats,cacheHit:false};
 },clear(){canvas=null;lastKey=null;lastPlan=null;lastStats=null;evaluatedPlan=null;evaluatedKey=null;evaluatedRows=null;}};
}
