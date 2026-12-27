// C lane research, independent of detailed D/G3 observation count.
// Native Float32 LE, one exact complete second. No WAV transport, source
// identity fiction, projection, storage, audio output, or device capture.
// Numerical loop follows frozen multiscale-analysis.mjs M1.7 1000ms
// textureMotion order; independent M0 Level order and floor 50ms raw bins.
// Caller must verify G2 journal membership: a matching PCM digest alone
// proves bytes, not durable acquisition or authenticity.
import {LIVE_WINDOW_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {MULTISCALE_VERSION,SCALE_CONFIG} from './multiscale-analysis.mjs';
import {canonicalObservationData} from './m10-live-observation-store.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_COMPACT_VERSION='soundrium.live-compact-second.v1';
export const LIVE_COMPACT_MAX_BYTES=4096;
const finite=Number.isFinite,int=Number.isSafeInteger,ID=/^[A-Za-z0-9_-]{1,100}$/,HASH=/^[0-9a-f]{64}$/;
const nonneg=x=>int(x)&&x>=0,validId=x=>typeof x==='string'&&ID.test(x),validHash=x=>typeof x==='string'&&HASH.test(x);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)},sum=a=>a.reduce((n,x)=>n+x,0),encoder=new TextEncoder();
const canonical=canonicalObservationData,encode=x=>encoder.encode(canonical(x));
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async value=>sha(encode([LIVE_COMPACT_VERSION,'native-compact-second',value]));
const close=(a,b,t=1e-9)=>finite(a)&&finite(b)&&Math.abs(a-b)<=t*Math.max(Math.abs(a),Math.abs(b),Number.MIN_VALUE);
const keys=(v,k)=>!!v&&typeof v==='object'&&Object.keys(v).sort().join('|')===k.slice().sort().join('|');
const fields=['sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','occurrenceId','pcmSha256'];
const rowKeys=['version','kind',...fields,'measurementDomain','level','shape','texture','rowDigest','rowBytes'];
const levelKeys=['sumSquares','sampleCount','rms','rmsDb','peak','referenceOverCount'];
const shapeKeys=['binCount','nominalBinMs','sumSquares'];
const textureKeys=['status','reason','windowFrames','hopFrames','fftSize','expectedFrames','validFrames','invalidFrames','analysisStartFrame','analysisEndFrame','bandHz','meanInBandPower','weight','totalInBandMass','absoluteMass','detail','centroidHz','frequencyMoment','binAssignmentError'];
const erb=f=>21.4*Math.log10(1+.00437*f);
function scope(r){
 assert(validId(r.sessionId)&&validId(r.epoch)&&int(r.sampleRate)&&r.sampleRate>=8000&&r.sampleRate<=192000&&[1,2].includes(r.channels)&&
  nonneg(r.firstContextFrame)&&nonneg(r.startFrame)&&r.startFrame%r.sampleRate===0&&int(r.endFrame)&&r.endFrame===r.startFrame+r.sampleRate&&
  int(r.firstContextFrame+r.endFrame)&&r.contextStart===r.firstContextFrame+r.startFrame&&r.contextEnd===r.firstContextFrame+r.endFrame&&r.occurrenceId===liveOccurrenceId(r)&&validHash(r.pcmSha256),'Invalid native compact occurrence');
 return Object.fromEntries(fields.map(k=>[k,r[k]]));
}
function support(rate,channels){
 const c=SCALE_CONFIG[1000],win=Math.round(rate*c.frameMs/1000),hop=Math.round(rate*c.hopMs/1000),n=2**Math.ceil(Math.log2(win)),lo=20,hi=Math.min(7000,rate/2),expected=Math.floor((rate-win)/hop)+1;
 const direct=MULTISCALE_VERSION+'|fs='+rate+'|scaleMs=1000|supportFrames='+rate+'|band='+lo+':'+hi+'|w='+win+'|hop='+hop+'|fft='+n+'|shapeBinMs='+c.shapeBinMs;
 return {win,hop,n,lo,hi,expected,domain:LIVE_COMPACT_VERSION+'|ch='+channels+'|'+direct};
}
function fftPlan(n){
 const rev=new Uint32Array(n),cos=new Float64Array(n/2),sin=new Float64Array(n/2);
 for(let i=1;i<n;i++)rev[i]=(rev[i>>1]>>1)|((i&1)*(n>>1));
 for(let k=0;k<n/2;k++){const a=-2*Math.PI*k/n;cos[k]=Math.cos(a);sin[k]=Math.sin(a);}
 return(r,im)=>{
  for(let i=0;i<n;i++){const j=rev[i];if(i<j){let t=r[i];r[i]=r[j];r[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
  for(let size=2;size<=n;size*=2){const half=size/2,step=n/size;
   for(let p=0;p<n;p+=size)for(let j=0;j<half;j++){
    const a=p+j,b=a+half,k=j*step,tr=r[b]*cos[k]-im[b]*sin[k],ti=r[b]*sin[k]+im[b]*cos[k];
    r[b]=r[a]-tr;im[b]=im[a]-ti;r[a]+=tr;im[a]+=ti;
   }
  }
 };
}
function fftSupport(rate,s){
 const {win,n,lo,hi}=s,weights=Float64Array.from({length:win},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/win));
 let w2=0;for(const w of weights)w2+=w*w;
 const e0=erb(lo),span=erb(hi)-e0,bins=[];
 for(let k=1;k<n/2;k++){const f=k*rate/n;if(f<lo||f>=hi)continue;
  const t=Math.max(0,Math.min(31,32*(erb(f)-e0)/span-.5)),a=Math.floor(t);
  bins.push({k,f,a,b:Math.min(31,a+1),mix:t-a});
 }
 assert(bins.length>0,'Unknown compact frequency support');
 return {weights,w2,bins,fft:fftPlan(n),r:new Float64Array(n),im:new Float64Array(n)};
}
async function seal(value){
 const result={...value,rowDigest:await digest(value),rowBytes:0};
 for(let i=0;i<5;i++){
  const n=encode(result).byteLength;
  if(n===result.rowBytes){assert(n<=LIVE_COMPACT_MAX_BYTES,'Compact row capacity held: exceeds 4KiB');return result;}
  result.rowBytes=n;
 }
 throw Error('Compact row byte count did not stabilize');
}
function numericArray(a,n){return Array.isArray(a)&&a.length===n&&a.every(x=>finite(x)&&x>=0);}
export async function validateLiveCompactWindow(candidate){
 const row=structuredClone(candidate);
 assert(keys(row,rowKeys)&&row.version===LIVE_COMPACT_VERSION&&row.kind==='native-live-compact-second','Invalid compact row schema');
 const q=scope(row),{sampleRate:rate,channels}=q,s=support(rate,channels),l=row.level,b=row.shape,t=row.texture;
 assert(row.measurementDomain===s.domain&&keys(l,levelKeys)&&keys(b,shapeKeys)&&keys(t,textureKeys),'Invalid compact row numeric domain/schema');
 assert(l.sampleCount===rate*channels&&finite(l.sumSquares)&&l.sumSquares>=0&&finite(l.peak)&&l.peak>=0&&nonneg(l.referenceOverCount)&&l.referenceOverCount<=l.sampleCount&&
  l.rms===Math.sqrt(l.sumSquares/l.sampleCount)&&l.rmsDb===(l.rms>0?20*Math.log10(l.rms):null)&&
  l.peak>=l.rms*(1-1e-9)&&(l.sumSquares===0)===(l.peak===0)&&
  (l.peak<1?l.referenceOverCount===0:l.referenceOverCount>0)&&
  l.sumSquares+Math.abs(l.sumSquares)*1e-9>=l.peak*l.peak,'Invalid compact raw level');
 assert(b.binCount===20&&b.nominalBinMs===50&&numericArray(b.sumSquares,20)&&close(sum(b.sumSquares),l.sumSquares),'Invalid compact raw 50ms energy support');
 assert(t.windowFrames===s.win&&t.hopFrames===s.hop&&t.fftSize===s.n&&t.expectedFrames===s.expected&&nonneg(t.validFrames)&&t.validFrames<=s.expected&&t.invalidFrames===s.expected-t.validFrames&&
  t.analysisStartFrame===row.startFrame&&t.analysisEndFrame===row.startFrame+(s.expected-1)*s.hop+s.win&&Array.isArray(t.bandHz)&&t.bandHz.length===2&&t.bandHz[0]===s.lo&&t.bandHz[1]===s.hi&&
  finite(t.meanInBandPower)&&t.meanInBandPower>=0&&t.weight===t.meanInBandPower*s.expected&&finite(t.totalInBandMass)&&t.totalInBandMass>=0&&close(t.weight,t.totalInBandMass)&&numericArray(t.absoluteMass,32)&&
  finite(t.frequencyMoment)&&t.frequencyMoment>=0&&t.binAssignmentError===sum(t.absoluteMass)-t.totalInBandMass&&close(sum(t.absoluteMass),t.totalInBandMass),'Invalid compact spectral support/mass');
 if(t.status==='zero-band'){
  assert(t.reason==='zero in-band spectral energy'&&t.validFrames===0&&t.meanInBandPower===0&&t.weight===0&&t.totalInBandMass===0&&t.frequencyMoment===0&&t.absoluteMass.every(x=>x===0)&&t.detail===null&&t.centroidHz===null,'Invalid measured zero-band compact row');
 }else{
  assert(t.status==='pdf'&&t.reason===null&&t.validFrames>0&&t.meanInBandPower>0&&t.weight>0&&t.totalInBandMass>0&&l.rms>0&&
   numericArray(t.detail,32)&&close(sum(t.detail),1)&&t.detail.every((x,i)=>close(x,t.absoluteMass[i]/t.totalInBandMass))&&
   finite(t.centroidHz)&&t.centroidHz>=s.lo&&t.centroidHz<s.hi&&close(t.centroidHz,t.frequencyMoment/t.totalInBandMass),'Invalid compact normalized positive spectral support');
 }
 const {rowDigest,rowBytes,...value}=row;
 assert(validHash(rowDigest)&&nonneg(rowBytes)&&rowBytes===encode(row).byteLength&&rowBytes<=LIVE_COMPACT_MAX_BYTES&&await digest(value)===rowDigest,'Compact row hash or byte count mismatch');
 return row;
}
export async function analyzeLiveCompactWindow(window,{signal}={}){
 checkAbort(signal);const w={...window},q=scope(w),{sampleRate:rate,channels}=q,s=support(rate,channels);
 assert(w.version===LIVE_WINDOW_VERSION&&w.bytes instanceof ArrayBuffer&&w.bytes.byteLength===rate*channels*4,'Complete native float32 window required');
 const bytes=w.bytes.slice(0);assert(await sha(bytes)===q.pcmSha256,'Compact PCM hash mismatch');checkAbort(signal);
 const v=new DataView(bytes),pcm=Array.from({length:channels},()=>new Float64Array(rate));
 let energy=0,peak=0,over=0;
 // Exact M0 raw level's channel-major addition order.
 for(let ch=0;ch<channels;ch++)for(let j=0;j<rate;j++){
  const x=v.getFloat32((j*channels+ch)*4,true);assert(finite(x),'Nonfinite compact PCM sample');pcm[ch][j]=x;
  energy+=x*x;const ax=Math.abs(x);peak=Math.max(peak,ax);if(ax>=1)over++;
 }
 const sampleCount=rate*channels,rms=Math.sqrt(energy/sampleCount),level={sumSquares:energy,sampleCount,rms,rmsDb:rms>0?20*Math.log10(rms):null,peak,referenceOverCount:over};
 const binEnergy=[];
 // Exact M1.7 frame-major floor-partition order. Different summation order
 // from raw Level intentionally verified tolerance, not forced equal.
 for(let k=0;k<20;k++){
  const a=Math.floor(k*rate/20),b=Math.floor((k+1)*rate/20);let e=0;
  for(let j=a;j<b;j++)for(let ch=0;ch<channels;ch++){const x=pcm[ch][j];e+=x*x;}
  binEnergy.push(e);
 }
 const shape={binCount:20,nominalBinMs:50,sumSquares:binEnergy};
 const p=fftSupport(rate,s),detail=new Float64Array(32);let eTotal=0,hzTotal=0,validFrames=0;
 let last=performance.now();
 for(let i=0;i<s.expected;i++){
  const a=i*s.hop,frame=new Float64Array(32);let energy=0,hz=0;
  for(let ch=0;ch<channels;ch++){
   const x=pcm[ch];let dc=0;for(let j=0;j<s.win;j++)dc+=x[a+j];dc/=s.win;p.r.fill(0);p.im.fill(0);
   for(let j=0;j<s.win;j++)p.r[j]=(x[a+j]-dc)*p.weights[j];
   p.fft(p.r,p.im);
   for(const k of p.bins){const power=2*(p.r[k.k]**2+p.im[k.k]**2)/(s.n*p.w2);
    frame[k.a]+=power*(1-k.mix);frame[k.b]+=power*k.mix;energy+=power;hz+=power*k.f;
   }
  }
  for(let j=0;j<32;j++)detail[j]+=frame[j];
  eTotal+=energy;hzTotal+=hz;if(energy>0&&finite(energy))validFrames++;
  checkAbort(signal);
  if(performance.now()-last>=12){await new Promise(r=>setTimeout(r,0));checkAbort(signal);last=performance.now();}
 }
 assert(finite(eTotal)&&eTotal>=0&&finite(hzTotal)&&hzTotal>=0,'Unknown compact spectral result; raw retained without C measurement');
 const positive=eTotal>0,meanInBandPower=eTotal/(s.expected*channels),weight=meanInBandPower*s.expected,totalInBandMass=eTotal/channels,absoluteMass=Array.from(detail,x=>x/channels);
 const texture={status:positive?'pdf':'zero-band',reason:positive?null:'zero in-band spectral energy',
  windowFrames:s.win,hopFrames:s.hop,fftSize:s.n,expectedFrames:s.expected,validFrames,invalidFrames:s.expected-validFrames,
  analysisStartFrame:q.startFrame,analysisEndFrame:q.startFrame+(s.expected-1)*s.hop+s.win,bandHz:[s.lo,s.hi],
  meanInBandPower,weight,totalInBandMass,absoluteMass,detail:positive?Array.from(detail,x=>x/eTotal):null,
  centroidHz:positive?hzTotal/eTotal:null,frequencyMoment:hzTotal/channels,binAssignmentError:sum(absoluteMass)-totalInBandMass};
 const value={version:LIVE_COMPACT_VERSION,kind:'native-live-compact-second',...q,measurementDomain:s.domain,level,shape,texture};
 const row=await seal(value);checkAbort(signal);return validateLiveCompactWindow(row);
}
