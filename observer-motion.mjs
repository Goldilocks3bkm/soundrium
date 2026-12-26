// Numeric observations only. No audio synthesis. Preserve independently versioned support.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const sum=a=>a.reduce((s,v)=>s+v,0);
const median=a=>{a.sort((x,y)=>x-y);return a[a.length>>1]};
export const OBSERVER_VERSION='soundrium.shape-motion-hpr.local.v1';
export function observeShape(pcm,rate){ // nonoverlap 50ms envelope; no padding.
 const count=20, rms=[];
 for(let j=0;j<count;j++){const a=Math.floor(j*rate/count),b=Math.floor((j+1)*rate/count);if(b<=a)return null;let e=0;
  for(const ch of pcm)for(let i=a;i<b;i++)e+=ch[i]*ch[i];
  rms.push(Math.sqrt(e/((b-a)*pcm.length)));
 }
 const peak=Math.max(...rms);if(!(peak>0))return null;
 const rel=rms.map(v=>v/peak),power=rel.map(v=>v*v),total=sum(power);
 const centroid=sum(power.map((v,i)=>v*(i+.5)/count))/total;
 const spread=Math.sqrt(sum(power.map((v,i)=>v*((i+.5)/count-centroid)**2))/total);
 return {version:OBSERVER_VERSION,supportSeconds:1,windowCount:20,windowSeconds:.05,relativeRms:rel,peakRms:peak,
  temporalCentroid:centroid,temporalSpread:spread,contrast:clamp(1-sum(rel)/count),peakIndex:rel.indexOf(1),earlyLate:sum(rel.slice(10))/10-sum(rel.slice(0,10))/10};
}
export function observeMotion(frames,windowFrames,hopFrames,rate){
 if(frames.length<2)return null;
 const timbre=frames.map(f=>{const total=sum(f);return total>0?f.map(x=>x/total):null});
 let count=0,tv=0,lowHigh=0;const trajectory=[];
 for(let i=0;i<timbre.length;i++){
  const p=timbre[i],prev=i?timbre[i-1]:null,t=(i*hopFrames+windowFrames/2)/rate;
  if(!p){trajectory.push({t,centroid:null,tv:null,direction:null});continue}
  const cen=sum(p.map((v,k)=>v*k/(p.length-1)));
  if(!prev){trajectory.push({t,centroid:cen,tv:null,direction:null});continue}
  const delta=p.map((v,k)=>v-prev[k]),d=sum(delta.map(Math.abs))/2, direction=sum(delta.map((v,k)=>v*k/(delta.length-1)));
  trajectory.push({t,centroid:cen,tv:d,direction,delta});tv+=d;lowHigh+=direction;count++;
 }
 return count?{version:OBSERVER_VERSION,validPairs:count,meanTV:tv/count,netCentroidChange:lowHigh,trajectory,windowFrames,hopFrames,supportSeconds:1}:null;
}
// Actual linear-frequency power STFT morphology; only complete centered median supports.
// Diagnostic mask composition (not stem separation or source classes).
export function observeMorphology(rows,windowFrames,hopFrames,fftSize,rate){
 const kt=4,kf=4,T=rows.length,F=rows[0]?.length??0;
 if(T<2*kt+1||F<2*kf+1)return null;
 let H=0,P=0,R=0,total=0,cells=0;
 const a=new Float64Array(2*kt+1),b=new Float64Array(2*kf+1);
 for(let t=kt;t<T-kt;t++)for(let f=kf;f<F-kf;f++){
  const x=rows[t][f];if(!(x>0))continue;
  for(let j=-kt;j<=kt;j++)a[j+kt]=rows[t+j][f];
  for(let j=-kf;j<=kf;j++)b[j+kf]=rows[t][f+j];
  const h=median(a),p=median(b),hh=h*h,pp=p*p,denH=hh+4*pp,denP=pp+4*hh;
  const mh=denH>0?hh/denH:0,mp=denP>0?pp/denP:0,mr=Math.max(0,1-mh-mp);
  H+=x*mh;P+=x*mp;R+=x*mr;total+=x;cells++;
 }
 if(!(total>0)||!Number.isFinite(total))return null;
 return {version:OBSERVER_VERSION,H:H/total,P:P/total,R:R/total,cells,medianTimeFrames:9,medianFrequencyBins:9,margin:2,
  windowFrames,hopFrames,fftSize,binSpacingHz:rate/fftSize,centerCropFrames:kt,centerCropBins:kf,maskWeight:'linear power',scope:'complete centered supports only'};
}
