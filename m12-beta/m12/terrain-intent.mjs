// M13 renderer-neutral material candidates. Independent acoustic-to-art
// transfer functions, not environmental or source classification. No RNG,
// corpus percentile, ID/time seed, coordinate/height mutation or new observer.
import {MACRO_WORLD_VERSION} from '../macro-world.mjs';
import {MACRO_VERSION} from '../m11-live-v4/m11-g1-structure-research/macro-observer-bounded.mjs';
import {OBSERVER_VERSION} from '../observer-motion.mjs';
export const TERRAIN_INTENT_VERSION='soundrium.m13.terrain-intent.v1';
export const TERRAIN_MATERIALS=Object.freeze(['grass','rock','sand','snow','ice','spring']);
const F=Number.isFinite, I=Number.isSafeInteger, unit=x=>F(x)&&x>=0&&x<=1;
const C=x=>Math.max(0,Math.min(1,x)), sum=a=>a.reduce((s,v)=>s+v,0);
const ss=(x,a,b)=>{const t=C((x-a)/(b-a));return t*t*(3-2*t);};
const inv=(x,a,b)=>1-ss(x,a,b),window=(x,a,b,d,e)=>ss(x,a,b)*inv(x,d,e),g=(...x)=>x.reduce((a,b)=>a*b,1);
const arr=x=>Array.isArray(x)||ArrayBuffer.isView(x)?Array.from(x):null;
const pdf=(p,k)=>p?.length===k&&p.every(unit)&&Math.abs(sum(p)-1)<=1e-5;
const scoresNull=()=>Object.fromEntries(TERRAIN_MATERIALS.map(k=>[k,null]));
const supported=(value,reason='missing or invalid support')=>value===null?{status:'unavailable',value:null,reason}:{status:'observed',value,reason:null};
function spectral(n){
 const p=arr(n?.coarse),d=arr(n?.detail);
 if(!pdf(p,8)||!pdf(d,32)||p.some((x,i)=>Math.abs(x-sum(d.slice(4*i,4*i+4)))>1e-5))return null;
 return {low:sum(p.slice(0,3)),mid:p[3]+p[4],high:sum(p.slice(5)),
  centroid:sum(d.map((x,i)=>x*i/31)),entropy:C(-sum(p.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(8)),focus:C((Math.max(...p)-.125)/.875)};
}
function sourceRate(n,s){
 const rate=(n?.endFrame-n?.startFrame)/s;
 return I(rate)&&rate>0&&I(n.startFrame)&&I(n.endFrame)&&n.startFrame>=0&&
   n.startFrame%(s*rate)===0&&F(n.start)&&F(n.end)&&Math.abs(n.start*rate-n.startFrame)<1e-6&&Math.abs(n.end*rate-n.endFrame)<1e-6?rate:null;
}
function macroVisual(n,s,rate){
 const v=n?.macroVisual,r=v?.sourceRange;
 return v?.version===MACRO_WORLD_VERSION&&v.durationSeconds===s&&v.sourceRate===rate&&
   r?.[0]===n.startFrame&&r?.[1]===n.endFrame?v:null;
}
function envelope(n,s,v){
 const q=s===1?n.observers?.shape:v?.shape;
 if(s===1&&(q?.version!==OBSERVER_VERSION||q?.supportSeconds!==1||q?.windowCount!==20||q?.windowSeconds!==.05||!F(q.peakRms)||q.peakRms<=0))return null;
 const r=s===1?arr(q?.relativeRms):q?.bins?.map(b=>b.relativeRms);
 if(r?.length!==20*s||!r.every(unit)||Math.abs(Math.max(...r)-1)>1e-5||
 ![q.contrast,q.temporalSpread,q.temporalCentroid].every(unit))return null;
 // Macro arithmetic is already verified by macroDistance('shape-envelope')
 // at presentation; don't recompute its sample-duration-weighted envelope on a
 // nominal 50ms grid. Local observer uses the nominal 20 centers.
 if(s===1){const w=r.map(x=>x*x),total=sum(w),tc=sum(w.map((x,i)=>x*(i+.5)/20))/total,sp=Math.sqrt(sum(w.map((x,i)=>x*((i+.5)/20-tc)**2))/total);
  if(Math.abs(q.contrast-(1-sum(r)/20))>1e-5||Math.abs(q.temporalCentroid-tc)>1e-5||Math.abs(q.temporalSpread-sp)>1e-5)return null;
 }
 return {contrast:q.contrast,spread:q.temporalSpread,centroid:q.temporalCentroid,continuity:r.filter(x=>x>=.5).length/r.length};
}
function matchesMacroSupport(q,n,s,rate){
 const k=q?.support;
 return k?.scaleSeconds===s&&k.sourceHash===n.sourceHash&&k.startFrame===n.startFrame&&k.endFrame===n.endFrame&&k.sourceRate===rate;
}
function motions(n,s,v,rate){
 // macro-world.presentation exposes a nonnull field only if the associated
 // macroDistance(self,self,lens) proves full, versioned support. Two
 // independent measures, not interchangeable units.
 if(s!==1){
  const raw=n.macroMotion,win=Math.round(.064*rate),hop=Math.round(.016*rate),expected=hop>0?Math.floor((rate-win)/hop)*s:0;
  const ok=raw?.version===MACRO_VERSION&&matchesMacroSupport(raw,n,s,rate);
  const w=raw?.within,b=raw?.between;
  const within=ok&&expected>=2&&w?.valid===true&&w.complete===true&&w.expectedPairs===expected&&
    w.validPairs===expected&&typeof w.motionVersion==='string'&&w.motionVersion&&unit(w.meanTV)&&w.meanTV===v?.motion?.withinTV?w.meanTV:null;
  const between=ok&&b?.valid===true&&b.complete===true&&b.expectedPairs===s-1&&b.validPairs===s-1&&
    unit(b.meanHellinger)&&b.meanHellinger===v?.motion?.betweenH?b.meanHellinger:null;
  return {withinTV:within,betweenH:between};
 }
 const q=n.observers?.motion,win=Math.round(.064*rate),hop=Math.round(.016*rate),expected=hop>0?Math.floor((rate-win)/hop):0;
 const valid=q?.version===OBSERVER_VERSION&&q?.supportSeconds===1&&q?.windowFrames===win&&q?.hopFrames===hop&&
  expected>=2&&q.validPairs===expected&&unit(q.meanTV);
 return {withinTV:valid?q.meanTV:null,betweenH:null};
}
function morphology(n,s,rate){
 const q=s===1?n.observers?.morphology:n.macroMorphology;
 if(!q||![q.H,q.P,q.R].every(unit)||Math.abs(q.H+q.P+q.R-1)>1e-5)return null;
 if(s===1){if(q.version!==OBSERVER_VERSION||!I(q.cells)||q.cells<=0||q.medianTimeFrames!==9||q.medianFrequencyBins!==9)return null;}
 else if(q.version!==MACRO_VERSION||q.valid!==true||q.complete!==true||!I(q.validSeconds)||q.validSeconds<=0||q.validSeconds>s||q.unknownSeconds!==0||
   !I(q.zeroBandSeconds)||q.zeroBandSeconds<0||q.validSeconds+q.zeroBandSeconds!==s||
   !matchesMacroSupport(q,n,s,rate))return null;
 return {H:q.H,P:q.P,R:q.R,validSeconds:s===1?1:q.validSeconds};
}
function hsl(h,s,l){
 const a=s*Math.min(l,1-l),k=x=>((x+h*12)%12+12)%12,f=x=>l-a*Math.max(-1,Math.min(k(x)-3,9-k(x),1));
 return [C(f(0)),C(f(8)),C(f(4))];
}
function leafPigment(form){
 const p=form?.color;if(!p||![p.h,p.s,p.l].every(unit))return null;
 // Existing measured centroid hue retained. A bounded secondary peak tint,
 // with no forced green and no random clamping to a palette family.
 const base=hsl(p.h,p.s,p.l),peaks=(form.peaks??[]).filter(x=>unit(x?.h)&&unit(x?.height)&&unit(x?.prominence));
 const peak=peaks.slice().sort((a,b)=>b.height-a.height||b.prominence-a.prominence||a.h-b.h)[0];
 if(!peak)return base;
 const a=hsl(peak.h,p.s,p.l),mix=C(.18*peak.height);
 return base.map((x,i)=>C(x*(1-mix)+a[i]*mix));
}
export function compileTerrainIntent(n,sceneNode,scale){
 if(![1,5,30].includes(scale))throw new RangeError('independent terrain scale required');
 const result={id:n?.id??null,scaleSeconds:scale,version:TERRAIN_INTENT_VERSION,scores:scoresNull(),leafColor:null,roughness:null,evidence:{},reason:null};
 if(!n||sceneNode?.id!==n.id||n.notComparable!==false||!sceneNode.form||n.zone==='sky'||n.gapWithin||n.partial||n.missing||n.deviceMuted){
  result.reason='not a supported ground scene owner';return result;
 }
 const rate=sourceRate(n,scale),v=scale===1?null:macroVisual(n,scale,rate);
 if(rate===null||(scale!==1&&!v)){result.reason='missing or mismatched source support';return result;}
 const sp=spectral(n),sh=envelope(n,scale,v),mo=motions(n,scale,v,rate),m=morphology(n,scale,rate);
 result.evidence={spectral:supported(sp),envelope:supported(sh),withinTV:supported(mo.withinTV),
  betweenH:scale===1?{status:'not-applicable',value:null,reason:'no cross-second measure at 1s'}:supported(mo.betweenH),
  morphology:supported(m),scoreMeaning:'independent artistic contribution; not probabilities, not normalized',numericOnly:n.numericOnly===true};
 if(!sp||!sh){result.reason='texture and envelope required';return result;}
 const {low,mid,high,entropy:D,focus,centroid}=sp,{contrast:A,spread,continuity}=sh,{withinTV:T,betweenH:B}=mo;
 const betweenStable=scale===1?1:B===null?null:inv(B,.08,.30);
 const stable=T===null||betweenStable===null?null:inv(T,.035,.19)*betweenStable;
 const calm=inv(A,.12,.65),spreadF=ss(spread,.13,.27);
 const rough=m&&T!==null?C(.40*ss(m.P,.18,.62)+.26*ss(T,.05,.30)+.19*ss(A,.15,.65)+.15*ss(m.R,.30,.76)):null;
 result.roughness=rough;result.leafColor=leafPigment(sceneNode.form);
 // Approved V0 transfer functions are retained exactly on complete 1s
 // observations. Macro calm evidence multiplies independently complete
 // between-H stability, never an absent measurement masquerading as zero.
 // Roughness is a new display-only axis, not an acoustic observer.
 const q=result.scores;
 if(stable!==null){
  q.grass=g(ss(low+.7*mid,.25,.8),.22+.78*calm,.35+.65*stable,.4+.6*ss(continuity,.2,.8));
  q.snow=g(ss(high,.28,.85),ss(D,.18,.75),calm,.4+.6*stable);
  if(m){
   q.ice=g(ss(high,.48,.90),ss(m.H,.55,.88),calm,stable,.25+.75*ss(D,.10,.50));
   // V0 requires a small but nonzero measured within-TV. Perfectly
   // stationary blends/tones are not automatically pools.
   q.spring=g(window(centroid,.23,.34,.52,.68),window(D,.23,.38,.73,.90),ss(m.H,.52,.84),inv(m.P,.07,.30),calm,
    spreadF,ss(continuity,.72,.95),window(T,.006,.026,.065,.12),betweenStable);
  }
 }
 if(m){
  const impact=ss(A,.18,.70),motion=T===null?null:ss(T,.07,.20);
  // With absent motion, max(impact,motion) is bounded below by impact.
  // This is explicitly a supported lower bound, not a measured zero TV.
  // Complete observations use the exact V0 maximum.
  q.rock=Math.max(g(ss(m.P,.22,.75),.20+.80*(motion===null?impact:Math.max(impact,motion))),
   g(ss(focus,.55,.95),impact));
  if(T===null)result.evidence.rockSupport='supported-lower-bound-without-within-TV';
  q.sand=g(ss(D,.43,.80),ss(m.R,.16,.50),inv(high,.62,.98),.35+.65*inv(A,.30,.80));
 }
 result.reason=TERRAIN_MATERIALS.some(k=>q[k]===null)?'partial observer support':null;
 return result;
}
