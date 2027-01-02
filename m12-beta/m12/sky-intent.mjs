// M15: independent presentation recipe. Never changes numeric packet, source,
// coordinates, scale, graph or terrain. All six candidates retain exact owner.
import {OBSERVER_VERSION} from '../observer-motion.mjs';
import {detailPeaks} from '../m6-visual-affinity.mjs';
import {MACRO_VERSION} from '../m11-live-v4/m11-g1-structure-research/macro-observer-bounded.mjs';
export const SKY_VERSION='soundrium.m15.sky-habitats.v1';
export const SKY_KINDS=Object.freeze(['window-tree','time-ring-tower','glass-organ','migrant-seed','inverse-rain','sky-specimen']);
export const SKY_NAMES=Object.freeze({'window-tree':'窓の樹','time-ring-tower':'時輪の塔','glass-organ':'玻璃のオルガン','migrant-seed':'渡り種','inverse-rain':'逆雨の泉','sky-specimen':'空の標本箱'});
export const SKY_PRIORITY=['sky-specimen','migrant-seed','time-ring-tower','inverse-rain','glass-organ','window-tree'];
const F=Number.isFinite,U=v=>F(v)&&v>=0&&v<=1,near=(a,b,t=1e-6)=>F(a)&&F(b)&&Math.abs(a-b)<=t,C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),sum=a=>a.reduce((x,y)=>x+y,0);
const pdf=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(U)&&near(sum(p),1);
const realChild=(q,sourceHash,domain,rate,start)=>q?.valid===true&&!q.previewCompact&&!q.numericOnly&&!q.partial&&!q.missing&&!q.gapWithin&&!q.deviceMuted&&q.sourceHash===sourceHash&&q.comparisonDomain===domain&&q.startFrame===start&&q.endFrame===start+rate&&q.id===sourceHash+':'+start+':'+(start+rate);
function localMotion(q,rate){
 const m=q.observers?.motion,win=Math.round(.064*rate),hop=Math.round(.016*rate),count=Math.floor((rate-win)/hop)+1;
 if(m?.version!==OBSERVER_VERSION||m.supportSeconds!==1||m.windowFrames!==win||m.hopFrames!==hop||count<3||count>250||m.validPairs!==count-1||m.trajectory?.length!==count)return null;
 let total=0,max=0,abrupt=0,direction=0,prior=null;
 for(let i=0;i<count;i++){
  const p=m.trajectory[i];if(!near(p?.t,(i*hop+win/2)/rate,1e-8)||!U(p.centroid))return null;
  if(i===0){if(p.tv!==null||p.direction!==null||p.delta!=null)return null;}
  else{
   const d=p.delta;if(!Array.isArray(d)||d.length!==32||!d.every(F)||!near(sum(d),0)||!U(p.tv)||!near(sum(d.map(Math.abs))/2,p.tv)||!near(p.direction,sum(d.map((x,k)=>x*k/31)))||!near(p.direction,p.centroid-prior))return null;
   total+=p.tv;max=Math.max(max,p.tv);abrupt+=Number(p.tv>=.45);direction+=p.direction;
  }prior=p.centroid;
 }
 return near(m.meanTV,total/(count-1))&&near(m.netCentroidChange,direction)?{total,max,abrupt,pairs:count-1}:null;
}
function validLocalShape(q){
 const o=q.observers?.shape,b=o?.relativeRms;
 if(o?.version!==OBSERVER_VERSION||o.supportSeconds!==1||o.windowCount!==20||o.windowSeconds!==.05||!F(o.peakRms)||o.peakRms<=0||b?.length!==20||!b.every(U)||!near(Math.max(...b),1))return false;
 const pw=b.map(x=>x*x),t=sum(pw),cen=sum(pw.map((x,i)=>x*(i+.5)/20))/t,spread=Math.sqrt(sum(pw.map((x,i)=>x*((i+.5)/20-cen)**2))/t);
 return near(o.contrast,1-sum(b)/20)&&near(o.temporalCentroid,cen)&&near(o.temporalSpread,spread);
}
function validLocalMorph(q,rate){
 const m=q.observers?.morphology,win=Math.round(.064*rate),hop=Math.round(.016*rate);
 return m?.version===OBSERVER_VERSION&&[m.H,m.P,m.R].every(U)&&near(m.H+m.P+m.R,1)&&Number.isSafeInteger(m.cells)&&m.cells>0&&m.medianTimeFrames===9&&m.medianFrequencyBins===9&&m.centerCropFrames===4&&m.centerCropBins===4&&m.windowFrames===win&&m.hopFrames===hop&&Number.isSafeInteger(m.fftSize)&&m.fftSize>=win&&near(m.binSpacingHz,rate/m.fftSize);
}
// Called once per exact selected span, while verified D rows are available.
// Compact summary only; no transfer of per-frame spectral trajectory.
export function skySpanWitness(rows,{sourceHash,domain,rate,startFrame,endFrame,scaleSeconds:s}){
 if(![1,5,30].includes(s)||!Number.isSafeInteger(rate)||rate<=0||endFrame-startFrame!==s*rate||startFrame%(s*rate)!==0||typeof sourceHash!=='string'||!/^[0-9a-f]{64}$/.test(sourceHash)||typeof domain!=='string'||!domain||rows.length!==s)return null;
 const r=[...rows].sort((a,b)=>a.startFrame-b.startFrame);if(!r.every((q,i)=>realChild(q,sourceHash,domain,rate,startFrame+i*rate)&&!(i>0&&(r[i-1].gapAfter||q.gapBefore))))return null;
 const ms=r.map(q=>localMotion(q,rate)),complete=ms.every(Boolean),pairs=complete?sum(ms.map(m=>m.pairs)):0;
 return {sourceHash,domain,startFrame,endFrame,scaleSeconds:s,rate,shape:r.every(validLocalShape),morphology:r.every(q=>validLocalMorph(q,rate)),
  motion:complete?{meanTV:sum(ms.map(m=>m.total))/pairs,maxTV:Math.max(...ms.map(m=>m.max)),abruptFraction:sum(ms.map(m=>m.abrupt))/pairs,pairs}:null};
}
const bmatch=(w,o,s,n)=>w&&w.sourceHash===o.sourceHash&&w.domain===(s===1?o.comparisonDomain:n.sourceDomain??n.macroMotion?.support?.domain??n.macroMorphology?.support?.domain)&&w.startFrame===o.startFrame&&w.endFrame===o.endFrame&&w.scaleSeconds===s;
const shapeMetrics=(sh,s)=>{
 const b=sh?.bins;if(!Array.isArray(b)||b.length!==s*20||sh.binSeconds!==.05||!b.every(U)||!near(Math.max(...b),1)||![sh.centroid,sh.spread,sh.contrast].every(U))return null;
 const d=b.slice(1).map((v,i)=>Math.max(0,v-b[i])),small=d.filter(x=>x>=.025&&x<=.35);
 return {contrast:sh.contrast,spread:sh.spread,continuity:b.filter(x=>x>=.5).length/b.length,maxRise:Math.max(...d),gentleFrac:small.length/d.length,gentleMean:small.length?sum(small)/small.length:null,gentleCount:small.length,gentleSteps:small.sort((a,b)=>b-a).slice(0,12)};
};
const unitOrNull=x=>U(x)?x:null;
function mkMetrics(n,scene,o,s,w){
 const e=scene?.evidence;if(!e||!scene.form||!bmatch(w,o,s,n)||!pdf(n?.detail,32)||!pdf(n?.coarse,8)||!n.coarse.every((m,i)=>near(m,sum(n.detail.slice(i*4,i*4+4)))))return null;
 const entropy=C(-sum(n.detail.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(32)),peaks=detailPeaks(n.detail).map(p=>({band:p.band,height:p.height,prominence:p.prominence,h:p.h}));
 const sh=w.shape?shapeMetrics(e.shape,s):null,mo=w.motion&&near(w.motion.meanTV,e.motion?.withinTV)?w.motion:null;
 let B=null;
 if(s!==1){const mw=n.macroMotion,b=mw?.between,sp=mw?.support;
  if(mw?.version===MACRO_VERSION&&sp?.scaleSeconds===s&&sp.sourceHash===o.sourceHash&&sp.startFrame===o.startFrame&&sp.endFrame===o.endFrame&&sp.sourceRate===w.rate&&b?.complete===true&&b.valid===true&&b.validPairs===s-1&&b.expectedPairs===s-1&&U(b.meanHellinger)&&near(b.meanHellinger,e.motion?.betweenH))B=b.meanHellinger;}
 const m=e.morphology, H=w.morphology&&m?.complete===true&&[m.H,m.P,m.R].every(U)&&near(m.H+m.P+m.R,1)?m.H:null;
 const st=e.structure,ry=st?.rhythm,rr=st?.recurrence,p=st?.prediction;
 return {entropy,coarse:[...n.coarse],peaks,peakMass:sum(peaks.map(q=>q.height)),H,TV:mo?.meanTV??null,maxTV:mo?.maxTV??null,abruptFraction:mo?.abruptFraction??null,B,shape:sh,
 rhythm:ry&&U(ry.acf)&&F(ry.periodSeconds)&&ry.periodSeconds>=.15-1e-9&&near(ry.periodSeconds*20,Math.round(ry.periodSeconds*20))&&ry.periodSeconds*3<=s+1e-8?ry:null,
 RR:unitOrNull(rr?.RR),DET:unitOrNull(rr?.DET),LAM:unitOrNull(rr?.LAM),
 prediction:p&&U(p.previousError)&&U(p.medianError)&&Number.isSafeInteger(p.supportCount)&&p.supportCount>=1&&p.supportCount<=s?{previous:p.previousError,median:p.medianError,supportCount:p.supportCount}:null};
}
const all=(v,...keys)=>keys.every(k=>F(v?.[k]));
function candidateParameters(kind,m,s){
 const sh=m.shape,cap=s===1?4:s===5?5:6,min=s===1?2.5:s===5?3:3.5, h=x=>min+(cap-min)*C(x);
 if(kind==='window-tree')return {height:h(sh.continuity*.6+(1-m.TV)*.4),width:2.4+Math.min(.6,m.entropy),bands:m.coarse};
 if(kind==='time-ring-tower')return {height:h(.5*m.rhythm.acf+.5*m.RR),width:2.2,count:3+Math.round(5*m.RR),spacing:.52+.44*C(Math.log1p(m.rhythm.periodSeconds/.15)/Math.log1p(10/.15)),DET:m.DET,LAM:m.LAM};
 if(kind==='glass-organ')return {height:h(m.H),width:2.8,peaks:m.peaks.slice(0,4).sort((a,b)=>a.band-b.band)};
 if(kind==='migrant-seed')return {height:h(C(Math.max(m.TV*3,m.maxTV))),width:2.4,opening:C(Math.max(m.TV*3,m.maxTV)),rise:sh.maxRise};
 if(kind==='inverse-rain')return {height:h(C(sh.gentleMean*4+sh.gentleFrac)),width:2.3,steps:sh.gentleSteps.slice(0,12)};
 return {height:h(Math.max(Math.abs(m.prediction.previous-m.prediction.median),m.B??0)),width:2.5,previous:m.prediction.previous,median:m.prediction.median,B:m.B};
}
export function skyCandidates(m,s){
 if(!m)return SKY_KINDS.map(kind=>({kind,status:'unavailable',parameters:null}));
 const a=m.shape,local=s===1,b=local||F(m.B),v=[];
 const test=(kind,supported,ok)=>v.push({kind,status:!supported?'unavailable':ok?'eligible':'below-threshold',parameters:supported&&ok?candidateParameters(kind,m,s):null});
 test(SKY_KINDS[0],!!a&&all(m,'TV','maxTV','entropy')&&b,!!a&&m.TV<=.08&&m.maxTV<=.30&&a.contrast<=.25&&m.entropy>=.28&&m.entropy<=.75&&a.spread>=.22&&a.continuity>=.8&&(local||m.B<=.12));
 test(SKY_KINDS[1],!!a&&!!m.rhythm&&all(m,'RR','TV'),!!a&&!!m.rhythm&&m.rhythm.acf>=.65&&a.contrast>=.15&&m.RR>=.2&&m.TV<=.08);
 test(SKY_KINDS[2],!!a&&all(m,'H','TV','maxTV','peakMass')&&b,!!a&&m.H>=.70&&m.TV<=.09&&m.maxTV<=.35&&a.continuity>=.55&&m.peaks.length>=2&&m.peakMass>=.30&&(local||m.B<=.12));
 test(SKY_KINDS[3],!!a&&all(m,'TV','maxTV','abruptFraction'),!!a&&a.spread>=.12&&((m.TV>=.10&&a.maxRise>=.05)||(m.maxTV>=.45&&m.abruptFraction>=.025)));
 test(SKY_KINDS[4],!!a&&all(m,'TV'),!!a&&m.TV<=.07&&a.gentleFrac>=.18&&F(a.gentleMean)&&a.gentleMean>=.035&&a.maxRise<=.35);
 test(SKY_KINDS[5],!!m.prediction&&all(m,'TV')&&b,!!m.prediction&&m.TV<=.08&&m.prediction.supportCount>=(local?1:s*.6)&&(Math.abs(m.prediction.previous-m.prediction.median)>=.15||!local&&m.B>=.18));
 return v;
}
export function compileSkyIntent(n,scene,o,s,w){
 if(o?.zone!=='sky'||o.comparable!==true||!o.position?.every(F))return null;
 const m=mkMetrics(n,scene,o,s,w),candidates=skyCandidates(m,s);
 const primary=SKY_PRIORITY.find(k=>candidates.some(c=>c.kind===k&&c.status==='eligible'))??null;
 return {version:SKY_VERSION,ownerId:o.id,sourceHash:o.sourceHash,startFrame:o.startFrame,endFrame:o.endFrame,comparisonDomain:o.comparisonDomain,scaleSeconds:s,metrics:m,candidates,primary};
}
// Bound persisted receipt/worker data. Recompute eligibility and all parameters.
export function validSkyIntent(r,o,s){
 if(o?.zone!=='sky'||o.comparable!==true||!o.position?.every(F))return r==null;
 if(r?.version!==SKY_VERSION||r.ownerId!==o.id||r.sourceHash!==o.sourceHash||r.startFrame!==o.startFrame||r.endFrame!==o.endFrame||r.comparisonDomain!==o.comparisonDomain||r.scaleSeconds!==s||!Array.isArray(r.candidates)||r.candidates.length!==6)return false;
 const m=r.metrics;
 if(m!==null){
  if(!U(m?.entropy)||!pdf(m.coarse,8)||!Array.isArray(m.peaks)||m.peaks.length>8||!m.peaks.every(p=>F(p.band)&&p.band>=0&&p.band<=31&&U(p.height)&&U(p.prominence)&&U(p.h))||!U(m.peakMass)||!near(m.peakMass,sum(m.peaks.map(p=>p.height)))||!['H','TV','maxTV','abruptFraction','B','RR','DET','LAM'].every(k=>m[k]===null||U(m[k])))return false;
  if(m.shape!==null&&(!['contrast','spread','continuity','maxRise','gentleFrac'].every(k=>U(m.shape?.[k]))||!(m.shape.gentleMean===null||U(m.shape.gentleMean))||!Number.isSafeInteger(m.shape.gentleCount)||m.shape.gentleCount<0||m.shape.gentleCount>s*20-1||!Array.isArray(m.shape.gentleSteps)||m.shape.gentleSteps.length>12||!m.shape.gentleSteps.every(v=>U(v)&&v>=.025&&v<=.35)))return false;
  if(m.rhythm!==null&&(!U(m.rhythm?.acf)||!F(m.rhythm.periodSeconds)||m.rhythm.periodSeconds<.15-1e-9||m.rhythm.periodSeconds*3>s+1e-8))return false;
  if(m.prediction!==null&&(!U(m.prediction?.previous)||!U(m.prediction?.median)||!Number.isSafeInteger(m.prediction.supportCount)||m.prediction.supportCount<1||m.prediction.supportCount>s))return false;
 }
 const expect=skyCandidates(m,s),primary=SKY_PRIORITY.find(k=>expect.some(c=>c.kind===k&&c.status==='eligible'))??null;
 const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
 return r.primary===primary&&JSON.stringify(stable(r.candidates))===JSON.stringify(stable(expect));
}
export function describeSky(r){
 if(!r)return '';
 return r.candidates.map(x=>SKY_NAMES[x.kind]+'：'+({eligible:'造形候補',unavailable:'支持なし／未対応','below-threshold':'条件外'}[x.status]??'不明')).join(' ／ ');
}
