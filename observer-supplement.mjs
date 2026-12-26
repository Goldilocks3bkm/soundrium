// M3.8 proposal: independent numeric observer versions. No audio generation/playback.
// Calls only acquire existing source sample values within the declared interval.
export const LEVEL_SHAPE_VERSION="soundrium.level-shape.hann25-hop10.v1";
export const PREDICTION_VERSION="soundrium.prediction.causal-mean-prev-med.v1";
export const RHYTHM_VERSION="soundrium.rhythm.energy-hann2-aa100.v1";
const finite=Number.isFinite, int=Number.isSafeInteger;
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
const invalid=(version,observer,reason,support)=>({version,observer,valid:false,reason,support});
const scales=[50,250,1000,5000,30000];
function exactSupport(s) {
 return s && typeof s.sourceHash==="string" && /^[a-f0-9]{64}$/.test(s.sourceHash)
 && int(s.sourceRate)&&s.sourceRate>=1000&&s.sourceRate<=384000
 && int(s.startFrame)&&s.startFrame>=0&&int(s.endFrame)&&s.endFrame>s.startFrame
 && int(s.sourceFrameCount)&&s.sourceFrameCount>=s.endFrame
 && !s.gapWithin&&!s.partial&&!s.missing&&!s.deviceMuted
 && scales.includes(s.scaleMs)&&s.startFrame===Math.floor(Math.round(s.startFrame*1000/s.sourceRate/s.scaleMs)*s.scaleMs*s.sourceRate/1000)
 && s.endFrame===Math.floor((Math.round(s.startFrame*1000/s.sourceRate/s.scaleMs)+1)*s.scaleMs*s.sourceRate/1000)
 && (Math.round(s.startFrame*1000/s.sourceRate/s.scaleMs)+1)*s.scaleMs*s.sourceRate<=s.sourceFrameCount*1000;
}
function validate(s,sample){return exactSupport(s)&&int(s.channels)&&s.channels>0&&s.channels<=32&&typeof sample==="function"}
function observePower(s,sample) {
 const n=s.endFrame-s.startFrame, p=new Float64Array(n);let peak=0,over=0;
 for(let i=0;i<n;i++)for(let c=0;c<s.channels;c++){
  const x=sample(s.startFrame+i,c);if(!finite(x)||Math.abs(x)>3.403e38)throw Error("invalid PCM sample");
  const a=Math.abs(x);p[i]+=x*x/s.channels;peak=Math.max(peak,a);if(a>=1)over++;
 }
 return {p,peak,over};
}
function weightedKernel(n) {
 const k=Float64Array.from({length:n},(_,j)=>Math.pow(.5-.5*Math.cos(2*Math.PI*(j+.5)/n),2));
 const total=k.reduce((a,b)=>a+b,0);return k.map(x=>x/total);
}
function dot(p,k,a){let e=0;for(let j=0;j<k.length;j++)e+=p[a+j]*k[j];return e}
function summarizeShape(bins, peakRms, s) {
 if(!(peakRms>0))return invalid(LEVEL_SHAPE_VERSION,"shape","zero observed envelope support",s);
 const r=bins.map(b=>b.rms/peakRms),m=mean(r);
 const cv=Math.sqrt(mean(r.map(x=>(x-m)**2)))/m;
 // Quiet denotes a *relative envelope sample* ≤10% of the within-window max.
 // It is not duration of acoustic silence, SPL, or unobserved time.
 const quietFraction=r.filter(x=>x<=.1).length/r.length;
 const peakIndex=r.indexOf(1),peakGroups=[];
 for(let i=0;i<r.length;){if(r[i]<.5){i++;continue}let j=i;while(j+1<r.length&&r[j+1]>=.5)j++;
  const max=Math.max(...r.slice(i,j+1));peakGroups.push({first:i,last:j,peak:i+r.slice(i,j+1).indexOf(max),max,
   leftCensored:i===0,rightCensored:j===r.length-1});i=j+1;}
 // Sample-centre crossing witness; no interpolation. Time resolution limited
 // by overlapping 25ms kernel. Distinct crossings can bracket a duration.
 function left(th,i){for(let j=i-1;j>=0;j--)if(r[j]<th&&r[j+1]>=th)return [j,j+1];return null}
 function right(th,i){for(let j=i;j+1<r.length;j++)if(r[j]>=th&&r[j+1]<th)return [j,j+1];return null}
 const hiL=left(.9,peakIndex),loL=hiL&&left(.1,hiL[0]+1);
 const hiR=right(.9,peakIndex),loR=hiR&&right(.1,hiR[0]);
 const duration=(a,b,side)=>a&&b?{status:"bracketed",from:a,to:b,
  lowerSeconds:Math.max(0,(bins[b[0]].centerFrame-bins[a[1]].centerFrame)/s.sourceRate),
  upperSeconds:(bins[b[1]].centerFrame-bins[a[0]].centerFrame)/s.sourceRate}:
  {status:side+"-censored-or-unresolved",from:a||null,to:b||null,durationSeconds:null};
 return {version:LEVEL_SHAPE_VERSION,observer:"shape",valid:true,support:s,bins,peakRms,
  relativeRms:r,cv,quietFraction,quietRelativeThreshold:.1,peakIndex,peakGroups,
  attack:duration(loL,hiL,"left"),decay:duration(hiR,loR,"right"),
  interpretation:"sampled envelope shape; not a physical onset/offset or source identity"};
}
export function observeLevelShape(s,sample) {
 if(!validate(s,sample))return invalid(LEVEL_SHAPE_VERSION,"level-shape","unsupported exact interval",s);
 const {p,peak,over}=observePower(s,sample),rms=Math.sqrt(mean(p));
 const level={version:LEVEL_SHAPE_VERSION,observer:"level",valid:true,support:s,
  rms,rmsDb:rms>0?20*Math.log10(rms):null,peak,crest:rms>0?peak/rms:null,
  referenceOverCount:over,referenceOverFraction:over/(p.length*s.channels),sampleCount:p.length*s.channels,observedZero:rms===0,
  interpretation:"raw digital full-scale reference occupancy, not confirmed analog clipping"};
 const win=Math.round(s.sourceRate*.025),bins=[],k=weightedKernel(win);
 for(let j=0;;j++){const a=Math.round(j*s.sourceRate*.01);if(a+win>p.length)break;
  bins.push({startFrame:s.startFrame+a,endFrame:s.startFrame+a+win,centerFrame:s.startFrame+a+win/2,rms:Math.sqrt(dot(p,k,a))});}
 const shapeSupport={...s,windowFrames:win,nominalHopMs:10,kernel:"positive normalized Hann-squared; full support only",
  analysisStartFrame:bins[0]?.startFrame??null,analysisEndFrame:bins.at(-1)?.endFrame??null};
 const shape=bins.length>=2?summarizeShape(bins,Math.max(...bins.map(b=>b.rms)),shapeSupport):
  invalid(LEVEL_SHAPE_VERSION,"shape","insufficient envelope supports",shapeSupport);
 return {version:LEVEL_SHAPE_VERSION,valid:true,level,shape};
}
function pdf(x){return Array.isArray(x)&&x.length>=2&&x.every(v=>finite(v)&&v>=0)&&Math.abs(x.reduce((a,b)=>a+b,0)-1)<1e-8}
function h(a,b){return Math.sqrt(a.reduce((s,x,i)=>s+(Math.sqrt(x)-Math.sqrt(b[i]))**2,0)/2)}
function compatible(a,b){return exactSupport(a)&&exactSupport(b)&&a.sourceHash===b.sourceHash&&a.sourceRate===b.sourceRate&&a.scaleMs===b.scaleMs
 &&typeof a.domain==="string"&&a.domain.length>0&&a.domain===b.domain&&!!a.numericOnly===!!b.numericOnly}
const adjacent=(a,b)=>compatible(a,b)&&a.endFrame===b.startFrame&&!a.gapAfter&&!b.gapBefore;
const validPDF=r=>r?.valid===true&&pdf(r.distribution)&&typeof r.id==="string"&&r.id.length>0;
function interval(r){const {id,sourceHash,sourceRate,sourceFrameCount,scaleMs,startFrame,endFrame,domain,numericOnly=false}=r;
 return {id,sourceHash,sourceRate,sourceFrameCount,scaleMs,startFrame,endFrame,domain,numericOnly}}
// Issue before reading target distribution. Input rows in committed chronology;
// invalid/missing rows are explicit. A missing suffix is not scanned through.
export function issuePrediction(target,past,{issuedAtPrefix=null}={}) {
 const support={target:target?interval(target):null,cutoffFrame:target?.startFrame??null,issuedAtPrefix,
  historyCount:0,historyIntervals:[]};
 if(!exactSupport(target)||!target.id||!target.domain||!Array.isArray(past))return invalid(PREDICTION_VERSION,"prediction","target support unavailable",support);
 let next=target, histories=[];
 for(let i=past.length-1;i>=0&&histories.length<20;i--){const r=past[i];
  if(!r||!adjacent(r,next)||!validPDF(r)||histories.some(q=>q.id===r.id)||r.id===target.id||
  (histories.length&&r.distribution.length!==histories[0].distribution.length))break;
  histories.unshift(r);next=r;}
 support.historyCount=histories.length;support.historyIntervals=histories.map(interval);
 if(histories.length<5)return invalid(PREDICTION_VERSION,"prediction","insufficient contiguous complete prior windows",support);
 const prior=histories.at(-1).distribution.slice(),avg=prior.map((_,i)=>mean(histories.map(r=>r.distribution[i])));
 const med=prior.map((_,i)=>{let v=histories.map(r=>r.distribution[i]).sort((a,b)=>a-b),j=v.length>>1;return v.length%2?v[j]:(v[j-1]+v[j])/2;});
 const total=med.reduce((a,b)=>a+b,0);
 return {version:PREDICTION_VERSION,observer:"prediction",valid:true,support,
  baselines:{previous:prior,mean:avg,median:total>0?med.map(x=>x/total):null},
  metric:"Hellinger; separate baseline IDs; no target distribution used"};
}
export function scorePrediction(issue,target,{scoredAtPrefix=null}={}) {
 if(!issue?.valid||issue.version!==PREDICTION_VERSION||!validPDF(target)||!exactSupport(target)||
 JSON.stringify(issue.support.target)!==JSON.stringify(interval(target))||
 target.distribution.length!==issue.baselines.previous.length)return invalid(PREDICTION_VERSION,"prediction-score","incompatible target or unsupported issuance",issue?.support);
 return {version:PREDICTION_VERSION,observer:"prediction-score",valid:true,support:{...issue.support,scoredAtPrefix},
  errors:Object.fromEntries(Object.entries(issue.baselines).map(([id,b])=>[id,b?h(target.distribution,b):null]))};
}
const RK_MS=80, ENVELOPE_HZ=100;
// Positive finite 80ms Hann² FIR on squared PCM, native-rate coefficients.
// This low-pass follows squaring, never uses the original 20Hz envelopes.
// Analyse energy (not RMS sqrt which is nonlinear after decimation).
export function rhythmKernel(rate){const n=Math.round(rate*RK_MS/1000)|1;return weightedKernel(n)}
export function rhythmResponse(rate,hz){const k=rhythmKernel(rate),m=(k.length-1)/2;let a=0,b=0;for(let j=0;j<k.length;j++){const q=2*Math.PI*hz*(j-m)/rate;a+=k[j]*Math.cos(q);b+=k[j]*Math.sin(q)}return Math.hypot(a,b)}
function acfAt(x,l){
 let n=x.length-l;if(n<Math.max(20,Math.ceil(.8*(x.length-l))))return null;let a=0,b=0;
 for(let j=0;j<n;j++){a+=x[j]/n;b+=x[j+l]/n;}let aa=0,bb=0,ab=0;
 for(let j=0;j<n;j++){const d=x[j]-a,e=x[j+l]-b;aa+=d*d;bb+=e*e;ab+=d*e;}
 return aa/n>1e-12&&bb/n>1e-12?Math.max(-1,Math.min(1,ab/Math.sqrt(aa*bb))):null;
}
export function observeRhythmAA(s,sample) {
 if(!validate(s,sample))return invalid(RHYTHM_VERSION,"rhythm","unsupported exact interval",s);
 if(s.sourceRate%ENVELOPE_HZ!==0)return invalid(RHYTHM_VERSION,"rhythm","100Hz exact native lattice unavailable; no approximate grid",s);
 const {p}=observePower(s,sample),k=rhythmKernel(s.sourceRate),hop=s.sourceRate/ENVELOPE_HZ,x=[],m=(k.length-1)/2;
 // Grid anchored to global PCM origin; discard incomplete FIR supports.
 const first=Math.ceil((s.startFrame+m)/hop)*hop;
 let last=null;
 for(let c=first;c+m<s.endFrame;c+=hop){x.push(dot(p,k,c-m-s.startFrame));last=c;}
 const support={...s,nominalEnvelopeHz:100,filterFrames:k.length,kernel:"normalized positive Hann² 80ms odd-length FIR",
  analysisStartFrame:x.length?first-m:null,analysisEndFrame:x.length?last+m+1:null,
  firstCenterFrame:x.length?first:null,lastCenterFrame:last,hopFrames:hop,observedSamples:x.length,
  supportedModulationHz:"engineering candidate 0–10Hz; filter rolloff; not full-band tempo"};
 if(x.length<23)return invalid(RHYTHM_VERSION,"rhythm","insufficient complete filtered samples",support);
 const mx=Math.max(...x);if(mx===0)return invalid(RHYTHM_VERSION,"rhythm","observedZero",support);
 const norm=x.map(e=>e/mx),avg=mean(norm),v=mean(norm.map(e=>(e-avg)**2));
 if(v<=1e-12)return invalid(RHYTHM_VERSION,"rhythm","constant filtered envelope",support);
 // At least 3 candidate periods in the supported center-to-center span.
 // Min lag 10 = max candidate frequency 10Hz.
 const lo=10,hi=Math.floor((x.length-1)/3);
 if(hi<lo)return invalid(RHYTHM_VERSION,"rhythm","fewer than three supported candidate periods",support);
 const curve=[];
 for(let l=lo-1;l<=hi+1;l++)curve.push({lag:l,validPairs:x.length-l,correlation:acfAt(norm,l)});
 const periods=[];
 for(let i=1;i+1<curve.length;i++){const a=curve[i],p=curve[i-1],n=curve[i+1];
  if(a.correlation!==null&&p.correlation!==null&&n.correlation!==null&&a.correlation>=.55&&a.correlation>p.correlation&&a.correlation>=n.correlation)
  periods.push({lag:a.lag,periodSeconds:a.lag/100,rateHz:100/a.lag,acf:a.correlation,validPairs:a.validPairs,cycles:(x.length-1)/a.lag});}
 const inside=curve.slice(1,-1);
 if(!inside.some(a=>a.correlation!==null))return invalid(RHYTHM_VERSION,"rhythm","insufficient valid lag pairs or paired variance",support);
 return {version:RHYTHM_VERSION,observer:"rhythm",valid:true,support,curve:inside,periods:periods.sort((a,b)=>b.acf-a.acf||a.lag-b.lag),
  energyEnvelope:x,threshold:.55,interpretation:"candidate integer-lag periodicity of filtered energy only; no BPM claim"};
}
