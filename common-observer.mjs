import {makeTextureMoments} from './common-texture-moments.mjs';
// Candidate only: original WAV observation, no PCM output or audio generation.
import {MAX_BLOB_SPAN_BYTES} from './source-limits.mjs';
import {readSourceHeader,readPcmSpan,hashSourceBlob,checkAbort} from './long-source-io.mjs';
export const VERSION='soundrium.common16.erb64-direct-hpr.v0.1-research';
const T=16000,CUTOFF=7500,HALF=.012,G=193,LO=20,HI=7000,EPS=1e-8;
const sum=a=>a.reduce((s,x)=>s+x,0),gcd=(a,b)=>b?gcd(b,a%b):a;
const erb=f=>21.4*Math.log10(1+.00437*f),scales=[50,250,1000,5000,30000];
export function filterKernel(rate,phase){
 const r=Math.ceil(HALF*rate),q=phase/T,w=new Float64Array(2*r+1);
 for(let j=-r;j<=r;j++){const dt=(j-q)/rate,ratio=dt/HALF;
  if(Math.abs(ratio)>1)continue;
  const arg=2*CUTOFF*dt,window=.42+.5*Math.cos(Math.PI*ratio)+.08*Math.cos(2*Math.PI*ratio);
  w[j+r]=(2*CUTOFF/rate)*(arg===0?1:Math.sin(Math.PI*arg)/(Math.PI*arg))*window;
 }
 const z=sum(w); for(let j=0;j<w.length;j++)w[j]/=z;
 return {r,w};
}
function plan(rate){
 const phaseCount=T/gcd(rate,T);
 if(rate<T||rate>96000||phaseCount>320)return null;
 const filters=new Map();
 for(let phase=0;phase<T;phase+=gcd(rate,T))filters.set(phase,filterKernel(rate,phase));
 return {filters,phaseCount,r:Math.ceil(HALF*rate)};
}
function fft(r,im){
 let n=r.length;
 for(let i=1,j=0;i<n;i++){let bit=n>>1;while(j&bit){j^=bit;bit>>=1;}j^=bit;
 if(i<j){[r[i],r[j]]=[r[j],r[i]];[im[i],im[j]]=[im[j],im[i]];}}
 for(let m=2;m<=n;m*=2){const angle=-2*Math.PI/m,wr=Math.cos(angle),wi=Math.sin(angle);
  for(let p=0;p<n;p+=m){let a=1,b=0;for(let j=0;j<m/2;j++){
   const x=p+j,y=x+m/2,tr=a*r[y]-b*im[y],ti=b*r[y]+a*im[y];
   r[y]=r[x]-tr;im[y]=im[x]-ti;r[x]+=tr;im[x]+=ti;
   const t=a*wr-b*wi;b=a*wi+b*wr;a=t;
  }}
 }
}
const normalize=a=>{let s=sum(a);return s>0&&Number.isFinite(s)?Array.from(a,x=>x/s):null};
export function nest(power64){
 if(!Array.isArray(power64)&&!ArrayBuffer.isView(power64))throw TypeError('64 bins');
 if(power64.length!==64||!Array.from(power64).every(x=>Number.isFinite(x)&&x>=0))throw TypeError('nonnegative 64 power');
 const p64=normalize(power64);if(!p64)return null;
 const p32=Array.from({length:32},(_,i)=>p64[2*i]+p64[2*i+1]),p8=Array.from({length:8},(_,i)=>sum(p32.slice(i*4,i*4+4)));
 return {p64,p32,p8};
}
const hellinger=(p,q)=>Math.sqrt(sum(p.map((x,i)=>(Math.sqrt(x)-Math.sqrt(q[i]))**2))/2);
export function commonDistance(a,b){
 if(!a?.texture?.valid||!b?.texture?.valid||a.domain!==b.domain)return null;
 const A=a.texture,B=b.texture;
 const h64=hellinger(A.p64,B.p64),h32=hellinger(A.p32,B.p32),h8=hellinger(A.p8,B.p8);
 if(h8>h32+EPS||h32>h64+EPS)throw Error('nested bound');
 return {h64,h32,h8};
}
function median(a){a.sort();return a[a.length>>1];}
export function directHpr(rows,dt,df){
 const k=4,Tn=rows.length,F=rows[0]?.length||0;
 if(Tn<9||F<9)return {valid:false,reason:'median_support_unavailable'};
 const a=new Float64Array(9),b=new Float64Array(9);let h=0,p=0,res=0,mass=0,cells=0;
 for(let i=k;i<Tn-k;i++)for(let j=k;j<F-k;j++){
  const x=rows[i][j]; if(!(x>0))continue;
  for(let u=-k;u<=k;u++){a[u+k]=rows[i+u][j];b[u+k]=rows[i][j+u];}
  const H=median(a),P=median(b),scale=Math.max(H,P);let mh=0,mp=0;
  if(scale>0){let hh=(H/scale)**2,pp=(P/scale)**2;mh=hh/(hh+4*pp);mp=pp/(pp+4*hh);}
  h+=x*mh;p+=x*mp;res+=x*Math.max(0,1-mh-mp);mass+=x;cells++;
 }
 return mass>0&&Number.isFinite(mass)?{valid:true,H:h/mass,P:p/mass,R:res/mass,cells,mass,scope:'direct linear-power STFT, full 9x9 centered support; across child boundaries',centerCropFrames:4,centerCropBins:4,medianTimeSeconds:9*dt,medianFrequencyHz:9*df,margin:2}:{valid:false,reason:'no_positive_mass'};
}
function yieldNow(){return new Promise(resolve=>setTimeout(resolve,0));}
export async function observeCommon(blob,{sourceHash,startTargetFrame=0,scaleMs,conditionId,expectedMetadata=null,signal,onSupplement}={}){
 const abort=()=>checkAbort(signal);abort();
 if(!/^[0-9a-f]{64}$/.test(sourceHash||'')||typeof conditionId!=='string'||!conditionId.trim()||!scales.includes(scaleMs)||!Number.isSafeInteger(startTargetFrame)||startTargetFrame<0)
 throw TypeError('original hash, declared condition, scale and target frame required');
 const w=await readSourceHeader(blob,{signal}),rate=w.sampleRate,hash=await hashSourceBlob(blob,{signal});
 if(hash!==sourceHash)throw Error('original WAV hash mismatch');
 if(expectedMetadata){
  const e=expectedMetadata,l=e.layout;
  if(e.sampleRate!==rate||e.frameCount!==w.frameCount||e.channels!==w.channels||
   (e.sourceByteLength!=null&&e.sourceByteLength!==w.sourceByteLength)||
   (l&&(l.dataOffset!==w.dataOffset||l.blockAlign!==w.blockAlign||l.fmtOffset!==w.fmtOffset||l.fmtLength!==w.fmtLength)))
    throw Error('保存済み元WAVのヘッダ情報と一致しません。');
 }
 const len=T*scaleMs/1000,end=startTargetFrame+len;
 if(!Number.isSafeInteger(end)||end>Math.floor(w.frameCount*T/rate))return {version:VERSION,valid:false,reason:'incomplete_nominal_source_support'};
 // Deliberately distinguish source rates until actual multi-rate validation exists.
 const commonDomainCandidate=JSON.stringify([VERSION,scaleMs,conditionId,w.channels,w.channelMask??null]);
 const domain=JSON.stringify([commonDomainCandidate,'same-source-rate-only-until-validated',rate]);
 const unsupported=reason=>({version:VERSION,valid:false,reason,domain,sourceHash,startTargetFrame,endTargetFrame:end});
 const fp=plan(rate);if(!fp)return unsupported('common_band_resampling_unsupported');
 const win=scaleMs<1000?400:1024,hop=scaleMs<1000?160:256,n=win===400?512:1024;
 const count=Math.floor((len-2*G-win)/hop)+1;if(count<1)return unsupported('insufficient_complete_filtered_stft_support');
 const first=startTargetFrame+G,last=first+(count-1)*hop+win-1,r=fp.r;
 const sa=Math.floor(first*rate/T)-r,sb=Math.floor(last*rate/T)+r+1;
 // conservative integer FIR bounds: inclusive taps must remain inside exact half-open target observation.
 if(sa<Math.ceil(startTargetFrame*rate/T)||sb>Math.ceil(end*rate/T)||sa<0||sb>w.frameCount)return unsupported('filter_support_outside_nominal_window');
 // Deliberately cap expensive experiment; never partial-result.
 const operations=(last-first+1)*(r*2+1)*w.channels;
 if(operations>5e8)return unsupported('research_compute_budget');
 if((sb-sa)*w.blockAlign>MAX_BLOB_SPAN_BYTES)return unsupported('research_source_span_budget');
 const sample=await readPcmSpan(blob,w,sa,sb,{signal});
 const output=Array.from({length:w.channels},()=>new Float64Array(last-first+1)),native=Array.from({length:w.channels},()=>new Float64Array(sb-sa));
 for(let ch=0;ch<w.channels;ch++)for(let j=sa;j<sb;j++)native[ch][j-sa]=sample(j,ch);
 let lastYield=performance.now();
 for(let j=first;j<=last;j++){
  const numerator=j*rate,center=Math.floor(numerator/T),phase=numerator%T,weights=fp.filters.get(phase).w;
  for(let ch=0;ch<w.channels;ch++){let x=0;const raw=native[ch],off=center-r-sa;
   for(let i=0;i<weights.length;i++)x+=raw[off+i]*weights[i];
   output[ch][j-first]=x;
  }
  if((j-first)%256===0){abort();if(performance.now()-lastYield>20){await yieldNow();lastYield=performance.now();}}
 }
 const hann=Float64Array.from({length:win},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/win)),w2=sum(hann.map(x=>x*x));
 const bins=[];for(let k=1;k<n/2;k++){const hz=k*T/n;if(hz>=LO&&hz<HI){let t=Math.max(0,Math.min(63,64*(erb(hz)-erb(LO))/(erb(HI)-erb(LO))-.5));bins.push({k,a:Math.floor(t),b:Math.min(63,Math.floor(t)+1),mix:t-Math.floor(t)});}}
 const rows=[],power64=new Float64Array(64);let total=0,full=0,parseval=0;
 for(let j=0;j<count;j++){
  const row=new Float64Array(bins.length),off=j*hop;
  for(let ch=0;ch<w.channels;ch++){
   const re=new Float64Array(n),im=new Float64Array(n),v=output[ch];
   let mean=0;for(let i=0;i<win;i++)mean+=v[off+i];mean/=win;
   let timeEnergy=0;for(let i=0;i<win;i++){re[i]=(v[off+i]-mean)*hann[i];timeEnergy+=re[i]*re[i];}
   fft(re,im);let spectralEnergy=0;
   for(let k=0;k<=n/2;k++)spectralEnergy+=(k===0||k===n/2?1:2)*(re[k]**2+im[k]**2);
   parseval=Math.max(parseval,Math.abs(spectralEnergy/n-timeEnergy)/Math.max(1e-30,timeEnergy));
   full+=spectralEnergy/n/w2/w.channels;
   for(let i=0;i<bins.length;i++){let k=bins[i].k;row[i]+=2*(re[k]**2+im[k]**2)/(n*w2*w.channels);}
  }
  for(let i=0;i<bins.length;i++){let x=row[i],{a,b,mix}=bins[i];power64[a]+=x*(1-mix);power64[b]+=x*mix;total+=x;}
  rows.push(row);
  if(j%16===0){abort();if(performance.now()-lastYield>20){await yieldNow();lastYield=performance.now();}}
 }
 const nested=nest(power64),texture=nested?{valid:true,...nested,power64:Array.from(power64),meanInBandPower:total/count,meanAllPower:full/count,frameMassSum:total,assignmentRelativeError:Math.abs(sum(power64)-total)/total,fftParsevalMaxRelativeError:parseval}:{valid:false,reason:'no_positive_mass'};
 const hpr=directHpr(rows,hop/T,T/n);
 const result={version:VERSION,valid:true,sourceHash,domain,commonDomainCandidate,conditionId,texture,hpr,support:{rate,sourceFrameCount:w.frameCount,sourceChannels:w.channels,sourceStartFrame:sa,sourceEndFrame:sb,nominalStartTargetFrame:startTargetFrame,nominalEndTargetFrame:end,startTargetFrame:first,endTargetFrame:last+1,guardTargetFrames:G,phaseCount:fp.phaseCount,firHalfSeconds:HALF,firRadiusNativeFrames:r,firCutoffHz:CUTOFF,groupDelay:'centered zero nominal delay; no exterior or missing samples',windowTargetFrames:win,hopTargetFrames:hop,fftSize:n,stftCount:count,medianFullTimeSupportTargetFrames:win+8*hop,medianFullTimeSupportUpperSeconds:(win+8*hop)/T+2*HALF+2/rate,firstBandBin:bins[0].k,lastBandBin:bins.at(-1).k,channelPowerMean:true,dcRemoval:'frame-local arithmetic mean before Hann',bandHz:[LO,HI],operations}};
 if(typeof onSupplement==='function'){let supplement=null;try{supplement=makeTextureMoments(result,rows);}catch{}onSupplement(supplement);}
 return result;
}
