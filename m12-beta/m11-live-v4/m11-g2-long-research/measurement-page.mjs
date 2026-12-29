// Additional M0 saved numeric measurement contract. Pure; no media access.
// It validates definition and internal consistency, not fidelity to source PCM.
const VERSION='m0.source-rate.erb32-nested8.v1',OBSERVER='soundrium.shape-motion-hpr.local.v1';
const F=Number.isFinite,I=Number.isSafeInteger,unit=x=>F(x)&&x>=-1e-9&&x<=1+1e-9,vec=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(F);
const sum=a=>a.reduce((s,x)=>s+x,0),close=(a,b,t=1e-8)=>F(a)&&F(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b));
const assert=(ok,msg)=>{if(!ok)throw new TypeError('M0 measurement: '+msg);};
export function measurementDefinition(sampleRate){
 assert(I(sampleRate)&&sampleRate>=1000&&sampleRate<=192000,'invalid actual sample rate');
 const windowFrames=Math.round(sampleRate*.064),hopFrames=Math.round(sampleRate*.016),fftSize=2**Math.ceil(Math.log2(windowFrames)),hi=Math.min(7000,sampleRate/2),lo=20;
 let binCount=0;for(let k=1;k<fftSize/2;k++){const f=k*sampleRate/fftSize;if(f>=lo&&f<hi)binCount++;}
 return {version:VERSION,observerVersion:OBSERVER,comparisonDomain:VERSION+'|fs='+sampleRate+'|band='+lo+':'+hi+'|w='+windowFrames+'|hop='+hopFrames+'|fft='+fftSize,
  sourceRate:sampleRate,windowFrames,hopFrames,fftSize,bandHz:[lo,hi],bandUpperExclusive:true,commonBandCrossRate:false,
  channelPooling:'mean channel power, frame-local DC',normalization:'unit in-band spectral power',window:'periodic Hann',
  detail:'ERB-rate 32 center-interpolated soft bins',coarse:'adjacent groups of four detail bins',distance:'Hellinger; same comparisonDomain, valid distributions only',
  scaleSeconds:1,hopSeconds:1,frameCount:Math.floor((sampleRate-windowFrames)/hopFrames)+1,binCount};
}
function shape(f,s,rate){
 if(s===null)return;
 assert(s&&s.version===OBSERVER&&s.supportSeconds===1&&s.windowCount===20&&s.windowSeconds===.05&&vec(s.relativeRms,20)&&s.relativeRms.every(unit)&&close(Math.max(...s.relativeRms),1,1e-9)&&F(s.peakRms)&&s.peakRms>0,'shape definition/support');
 const a=s.relativeRms,p=a.map(x=>x*x),total=sum(p),c=sum(p.map((x,i)=>x*(i+.5)/20))/total,spread=Math.sqrt(sum(p.map((x,i)=>x*((i+.5)/20-c)**2))/total);
 assert(close(s.temporalCentroid,c)&&close(s.temporalSpread,spread)&&close(s.contrast,Math.max(0,Math.min(1,1-sum(a)/20)))&&close(s.earlyLate,sum(a.slice(10))/10-sum(a.slice(0,10))/10)&&s.peakIndex===a.indexOf(1),'shape summary inconsistent with envelope');
 const energy=sum(p.map((x,i)=>x*(Math.floor((i+1)*rate/20)-Math.floor(i*rate/20))))/rate;
 const rms=s.peakRms*Math.sqrt(energy);
 // Scale-relative tolerance preserves tiny finite but nonzero levels.
 assert(F(f.rms)&&f.rms>0&&Math.abs(f.rms-rms)<=1e-8*Math.max(f.rms,rms,Number.MIN_VALUE)&&s.peakRms<=f.peak*(1+1e-9),'shape/level energy inconsistent');
}
function motion(f,o,d){
 if(o===null)return;
 assert(o&&o.version===OBSERVER&&o.supportSeconds===1&&o.windowFrames===d.windowFrames&&o.hopFrames===d.hopFrames&&Array.isArray(o.trajectory)&&o.trajectory.length===d.frameCount,'motion definition/support');
 let valid=0,mean=0,net=0,prev=null,cumulative=Array(32).fill(0),min=Array(32).fill(0);
 function finishChain(){assert(sum(min.map(x=>-x))<=1+1e-7,'motion increments not realizable as probability chain');cumulative=Array(32).fill(0);min=Array(32).fill(0);}
 for(let i=0;i<o.trajectory.length;i++){
  const r=o.trajectory[i];assert(r&&close(r.t,(i*d.hopFrames+d.windowFrames/2)/d.sourceRate,1e-9)&&(r.centroid===null||unit(r.centroid)),'motion timestamp/centroid');
  if(r.centroid===null||prev===null){
   assert(r.tv===null&&r.direction===null&&r.delta==null,'motion gap/first frame has fabricated transition');finishChain();
  }else{
   assert(vec(r.delta,32)&&r.delta.every(v=>Math.abs(v)<=1+1e-9)&&Math.abs(sum(r.delta))<=1e-7&&unit(r.tv),'motion probability increment');
   const tv=sum(r.delta.map(Math.abs))/2,dir=sum(r.delta.map((x,k)=>x*k/31));
   assert(close(tv,r.tv)&&close(dir,r.direction)&&close(dir,r.centroid-prev),'motion TV/centroid/direction mismatch');
   for(let k=0;k<32;k++){cumulative[k]+=r.delta[k];min[k]=Math.min(min[k],cumulative[k]);}
   mean+=tv;net+=dir;valid++;
  }
  prev=r.centroid;
 }
 finishChain();
 assert(valid>0&&o.validPairs===valid&&close(o.meanTV,mean/valid)&&close(o.netCentroidChange,net),'motion summary inconsistent with valid trajectory');
}
function morphology(o,d){if(o===null)return;
 assert(o&&o.version===OBSERVER&&o.windowFrames===d.windowFrames&&o.hopFrames===d.hopFrames&&o.fftSize===d.fftSize&&close(o.binSpacingHz,d.sourceRate/d.fftSize)&&o.medianTimeFrames===9&&o.medianFrequencyBins===9&&o.margin===2&&o.centerCropFrames===4&&o.centerCropBins===4&&o.maskWeight==='linear power'&&o.scope==='complete centered supports only','HPR definition/support');
 assert(d.frameCount>=9&&d.binCount>=9&&I(o.cells)&&o.cells>0&&o.cells<=(d.frameCount-8)*(d.binCount-8),'HPR cell support count');
 assert([o.H,o.P,o.R].every(unit)&&Math.abs(o.H+o.P+o.R-1)<=1e-6,'HPR composition');
}
/** Call in addition to the existing source hash/layout/snapshot validator.
 * header is the trusted WAV header from the existing parser, not the saved
 * analysis manifest. Old version null observers remain null, not invented.
 */
export function validateM0Page(a,header,{startSecond,endSecond}){
 const rate=header?.sampleRate,d=measurementDefinition(rate),m=a?.manifest;
 assert(m&&a.sampleRate===rate,'sample rate disagrees with source header');
 for(const [k,value] of Object.entries(d)){if(k==='frameCount'||k==='binCount')continue;assert(Array.isArray(value)?Array.isArray(m[k])&&m[k].length===value.length&&value.every((x,i)=>x===m[k][i]):m[k]===value,'manifest '+k+' disagrees with canonical version');}
 const frameCount=header.frameCount;assert(m.maximumSeconds===7200&&frameCount<=m.maximumSeconds*rate,'M11 long source admission budget');assert(I(frameCount)&&frameCount===a.frameCount&&I(startSecond)&&I(endSecond)&&startSecond>=0&&endSecond>startSecond&&endSecond<=Math.floor(frameCount/rate)&&Array.isArray(a.fragments)&&a.fragments.length===endSecond-startSecond,'exact complete-second page count');
 assert(a.unobservedTailFrames===frameCount%rate,'tail frame count');
 for(let i=0;i<a.fragments.length;i++){
  const f=a.fragments[i],s=(startSecond+i)*rate,e=s+rate;
  assert(f&&f.numericOnly!==true&&f.comparisonDomain===d.comparisonDomain&&f.startFrame===s&&f.endFrame===e&&f.start===s/rate&&f.end===e/rate&&f.id===a.hash+':'+s+':'+e,'observation identity/support/domain');
  assert(f.support?.frameCount===d.frameCount&&f.support.windowFrames===d.windowFrames&&f.support.hopFrames===d.hopFrames,'spectral frame support');
  assert(typeof f.valid==='boolean'&&vec(f.detail,32)&&vec(f.coarse,8)&&f.detail.every(v=>v>=0)&&f.coarse.every(v=>v>=0),'Texture distribution');
  assert(f.valid?Math.abs(sum(f.detail)-1)<=1e-6&&Math.abs(sum(f.coarse)-1)<=1e-6:sum(f.detail)===0&&sum(f.coarse)===0,'Texture normalization');
  for(let k=0;k<8;k++)assert(Math.abs(f.coarse[k]-sum(f.detail.slice(k*4,k*4+4)))<=1e-6,'Texture nesting');
  assert(F(f.rms)&&f.rms>=0&&F(f.peak)&&f.peak>=f.rms*(1-1e-9)&&unit(f.referenceOverFraction),'Level consistency');
  const actualChannels=header.channels??a.channels;assert(I(actualChannels)&&actualChannels>0&&Math.abs(f.referenceOverFraction*rate*actualChannels-Math.round(f.referenceOverFraction*rate*actualChannels))<=1e-6,'Level referenceOver sample count');
  assert(f.rms===0?f.rmsDb===null&&f.peak===0:close(f.rmsDb,20*Math.log10(f.rms),1e-9),'Level dBFS/silence');
  assert(f.valid?F(f.centroid)&&f.centroid>=d.bandHz[0]&&f.centroid<d.bandHz[1]:f.centroid===null,'Texture centroid domain');
  assert(f.observers&&['shape','motion','morphology'].every(k=>Object.hasOwn(f.observers,k)),'observer record unavailable');
  if(f.rms===0)assert(!f.valid&&f.observers.shape===null&&f.observers.motion===null&&f.observers.morphology===null,'silence contradicts measured spectral or shape values');
  shape(f,f.observers.shape,rate);motion(f,f.observers.motion,d);morphology(f.observers.morphology,d);
 }
 return true;
}
