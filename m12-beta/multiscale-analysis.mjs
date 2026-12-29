import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES} from "./source-limits.mjs";
import {readSourceHeader,hashSourceBlob,readPcmSpan,validateFloatSpan,createSpanReader} from "./long-source-io.mjs";
// Soundrium research: real source WAV multi-scale measurements, no audio
// synthesis, playback, source edit, or conversion. No cross-rate comparison.
export const MULTISCALE_VERSION="soundrium.multiscale.source.v1";
export const SOURCE_LAYOUT_VERSION="soundrium.wav-source-layout.v1";
export const LEVEL_SPAN_VERSION="soundrium.level-span.source.v1";
export const SUPPORTED_SCALES=Object.freeze([50,250,1000,5000,30000]);
const MAX_SECONDS=MAX_SOURCE_SECONDS,MAX_BYTES=MAX_SOURCE_BYTES;
const finite=Number.isFinite,sum=a=>a.reduce((s,x)=>s+x,0);
const ascii=(v,o,n)=>Array.from({length:n},(_,i)=>String.fromCharCode(v.getUint8(o+i))).join("");
const erb=f=>21.4*Math.log10(1+.00437*f);
const SCALE_CONFIG=Object.freeze({
 50:Object.freeze({frameMs:25,hopMs:10,shapeBinMs:5}),
 250:Object.freeze({frameMs:25,hopMs:10,shapeBinMs:5}),
 1000:Object.freeze({frameMs:64,hopMs:16,shapeBinMs:50}),
 5000:Object.freeze({frameMs:64,hopMs:16,shapeBinMs:50}),
 30000:Object.freeze({frameMs:64,hopMs:16,shapeBinMs:50})
});
export {SCALE_CONFIG};
function fail(msg){throw Error(msg);}
function readWav(buffer){
 if(!(buffer instanceof ArrayBuffer))throw TypeError("WAV ArrayBuffer required");
 const v=new DataView(buffer);
 if(v.byteLength>MAX_BYTES)fail("多尺度研究版では100MiB以下の元WAVが必要です。");
 if(v.byteLength<12||ascii(v,0,4)!=="RIFF"||ascii(v,8,4)!=="WAVE")fail("RIFF/WAVE形式が必要です。");
 const limit=v.getUint32(4,true)+8;
 if(limit<12||limit>v.byteLength)fail("WAVのRIFFサイズが不正です。");
 let fmt=null,data=null;
 for(let p=12;p<limit;){
  if(p+8>limit)fail("WAVチャンクヘッダが不正です。");
  const tag=ascii(v,p,4),len=v.getUint32(p+4,true),o=p+8,end=o+len,next=end+(len&1);
  if(next>limit)fail("WAVチャンクサイズが不正です。");
  if(tag==="fmt "){
   if(fmt||len<16)fail("fmtチャンクが不正です。");
   let format=v.getUint16(o,true);
   const channels=v.getUint16(o+2,true),rate=v.getUint32(o+4,true),byteRate=v.getUint32(o+8,true);
   const blockAlign=v.getUint16(o+12,true),bits=v.getUint16(o+14,true),bytes=bits/8;
   let channelMask=null;
   if(format===0xfffe){
    if(len<40||v.getUint16(o+16,true)<22||v.getUint16(o+18,true)!==bits)fail("拡張WAV形式が未対応です。");
    channelMask=v.getUint32(o+20,true);format=v.getUint32(o+24,true);
    if(![0,0,16,0,128,0,0,170,0,56,155,113].every((b,i)=>v.getUint8(o+28+i)===b))fail("WAVサブ形式が未対応です。");
   }
   if(!((format===1&&[16,24,32].includes(bits))||(format===3&&bits===32))||
      channels<1||channels>8||rate<1000||rate>192000||blockAlign!==channels*bytes||byteRate!==rate*blockAlign)
    fail("PCM16/24/32またはfloat32、8ch以下の有効なWAVが必要です。");
   fmt={format,channels,rate,bytes,bits,blockAlign,channelMask,fmtOffset:o,fmtLength:len};
  }else if(tag==="data"){
   if(data)fail("複数dataチャンクは未対応です。");data={offset:o,length:len};
  }
  p=next;
 }
 if(!fmt||!data||data.length%fmt.blockAlign)fail("WAVのdata/fmtが不正です。");
 const frames=data.length/fmt.blockAlign;
 if(frames>MAX_SECONDS*fmt.rate)fail("360秒以下の元WAVを選んでください。");
 function sample(frame,ch){
  const p=data.offset+frame*fmt.blockAlign+ch*fmt.bytes;
  if(fmt.format===3){const x=v.getFloat32(p,true);if(!finite(x))fail("非有限floatの元WAVは解析できません。");return x;}
  if(fmt.bits===16)return v.getInt16(p,true)/32768;
  if(fmt.bits===32)return v.getInt32(p,true)/2147483648;
  let x=v.getUint8(p)|(v.getUint8(p+1)<<8)|(v.getUint8(p+2)<<16);
  if(x&0x800000)x-=0x1000000;return x/8388608;
 }
 return {...fmt,frames,sample,dataOffset:data.offset,dataLength:data.length,riffByteLength:limit,sourceByteLength:v.byteLength};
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
function plan(rate,cfg){
 const win=Math.round(rate*cfg.frameMs/1000),hop=Math.round(rate*cfg.hopMs/1000),n=2**Math.ceil(Math.log2(win));
 const weights=Float64Array.from({length:win},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/win));
 let w2=0;for(const w of weights)w2+=w*w;
 const lo=20,hi=Math.min(7000,rate/2),e0=erb(lo),span=erb(hi)-e0,bins=[];
 for(let k=1;k<n/2;k++){
  const f=k*rate/n;if(f<lo||f>=hi)continue;
  const t=Math.max(0,Math.min(31,32*(erb(f)-e0)/span-.5)),a=Math.floor(t);
  bins.push({k,f,a,b:Math.min(31,a+1),mix:t-a});
 }
 return {win,hop,n,weights,w2,lo,hi,bins,fft:fftPlan(n),
 r:new Float64Array(n),im:new Float64Array(n),x:new Float64Array(win)};
}
async function digest(buffer){
 if(!globalThis.crypto?.subtle)fail("SHA-256にはHTTPS/localhostの安全な実行環境が必要です。");
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)),x=>x.toString(16).padStart(2,"0")).join("");
}
function verifyPrior(prior,wav,hash){
 if(prior===null||prior===undefined)return;
 if(typeof prior!=="object"||prior.hash!==hash||prior.sampleRate!==wav.rate||prior.channels!==wav.channels||prior.frameCount!==wav.frames)
  fail("保存済み録音のSHA-256またはサンプル情報と元WAVが一致しません。");
 const l=prior.layout;
 if(!l||typeof l!=="object"||l.fmtOffset!==wav.fmtOffset||l.fmtLength!==wav.fmtLength||l.dataOffset!==wav.dataOffset||l.blockAlign!==wav.blockAlign||
    (l.dataLength!==undefined&&l.dataLength!==wav.dataLength)||
    (l.riffByteLength!==undefined&&l.riffByteLength!==wav.riffByteLength)||
    (prior.sourceByteLength!==undefined&&prior.sourceByteLength!==wav.sourceByteLength))
  fail("元WAVのチャンク配置が保存済み情報と一致しません。");
}
const validRow=(v,d,s)=>({version:MULTISCALE_VERSION,valid:true,reason:null,domain:d,support:s,...v});
const invalidRow=(reason,d,s,extra={})=>({version:MULTISCALE_VERSION,valid:false,reason,domain:d,support:s,...extra});
function parentsFor(hash,start,end,rate,total){
 const parents=[];
 for(let i=Math.floor(start/rate);i*rate<end;i++){
  const a=i*rate,b=a+rate;
  if(b>total)continue;
  if(end> a&&start<b)parents.push({id:hash+":"+a+":"+b,relation:start>=a&&end<=b?"contained-in-parent":a>=start&&b<=end?"contains-parent":"overlaps-parent"});
 }
 return parents;
}
function abortIf(signal){if(signal?.aborted){const e=Error("多尺度観測を中断しました。");e.name="AbortError";throw e;}}
function yieldCheck(signal){return new Promise((resolve,reject)=>setTimeout(()=>{try{abortIf(signal);resolve();}catch(e){reject(e);}},0));}
const now=()=>globalThis.performance?.now?.()??Date.now();
function budgetYield(ctx){
 abortIf(ctx.signal);
 if(now()-ctx.lastYield<12)return null;
 ctx.lastYield=now();
 return yieldCheck(ctx.signal).then(()=>{ctx.lastYield=now();});
}
function sourceMetadata(wav,hash){
 return {hash,sampleRate:wav.rate,sourceRate:wav.rate,channels:wav.channels,frameCount:wav.frames,
  duration:wav.frames/wav.rate,sourceByteLength:wav.sourceByteLength,fragments:[],
  layout:{fmtOffset:wav.fmtOffset,fmtLength:wav.fmtLength,dataOffset:wav.dataOffset,
   dataLength:wav.dataLength,blockAlign:wav.blockAlign,riffByteLength:wav.riffByteLength},
  manifest:{version:SOURCE_LAYOUT_VERSION,sourceRate:wav.rate,
   sourceFormat:wav.format===3?"IEEE_FLOAT":"PCM",sourceBits:wav.bits,channelMask:wav.channelMask,
   sourceKind:"verified-original-WAV-layout-only",originalSha256:hash,comparisonDomain:null,complete:true,
   metadataOnly:true,hasSampleEvidence:wav.frames>0}};
}
async function validateFloatSource(wav,ctx,start=0,end=wav.frames){
 if(wav.format!==3)return;
 for(let f=start;f<end;f++){
  for(let ch=0;ch<wav.channels;ch++)wav.sample(f,ch);
  if(f%65536===0){const y=budgetYield(ctx);if(y)await y;}
 }
}
/** Public source identity/layout, including recordings shorter than 1s.
 * Does not manufacture a M0 fragment from incomplete source duration. */
export async function inspectSourceWav(arrayBuffer,{analysis=null,signal}={}){
 abortIf(signal);
 const wav=readWav(arrayBuffer),hash=await digest(arrayBuffer);
 abortIf(signal);verifyPrior(analysis,wav,hash);
 await validateFloatSource(wav,{signal,lastYield:now()});
 abortIf(signal);
 return sourceMetadata(wav,hash);
}
function blobWav(w){
 return {...w,rate:w.sampleRate,frames:w.frameCount,bytes:w.bits/8,dataLength:w.length,sourceByteLength:w.sourceByteLength,riffByteLength:w.riffByteLength};
}
export async function inspectSourceWavBlob(blob,{analysis=null,signal}={}){
 abortIf(signal);const header=await readSourceHeader(blob,{signal}),wav=blobWav(header);
 const hash=await hashSourceBlob(blob,{signal});verifyPrior(analysis,wav,hash);
 await validateFloatSpan(blob,header,0,header.frameCount,{signal});abortIf(signal);
 return sourceMetadata(wav,hash);
}
async function levelSpan(wav,hash,start,end,ctx){
 if(!integer(start)||!integer(end)||start<0||end<=start||end>wav.frames)throw RangeError("Level支持は元WAV内の非空sample区間が必要です。");
 let energy=0,peak=0,referenceOverCount=0;
 for(let f=start;f<end;f++){
  for(let ch=0;ch<wav.channels;ch++){
   const x=wav.sample(f,ch),ax=Math.abs(x);energy+=x*x;peak=Math.max(peak,ax);if(ax>=1)referenceOverCount++;
  }
  if(f%65536===0){const y=budgetYield(ctx);if(y)await y;}
 }
 abortIf(ctx.signal);
 const sampleCount=(end-start)*wav.channels,rms=Math.sqrt(energy/sampleCount);
 const support={sourceHash:hash,sourceRate:wav.rate,sourceFrameCount:wav.frames,startFrame:start,endFrame:end,
  durationSeconds:(end-start)/wav.rate,nominalScaleMs:null,coverage:"exact observed source sample span; no padding/resampling"};
 const level={version:LEVEL_SPAN_VERSION,valid:true,reason:null,domain:null,support,
  sampleCount,rms,rmsDb:rms>0?20*Math.log10(rms):null,peak,crest:rms>0?peak/rms:null,
  referenceOverCount,referenceOverFraction:referenceOverCount/sampleCount,silence:rms===0};
 return {id:hash+":level-span:"+start+":"+end,sourceHash:hash,sourceRate:wav.rate,scaleMs:null,
  startFrame:start,endFrame:end,start:start/wav.rate,end:end/wav.rate,
  comparisonDomain:null,support,parents:parentsFor(hash,start,end,wav.rate,wav.frames),
  level,shape:null,texture:null,motion:null,valid:false,observed:true,levelOnly:true,numericOnly:false,
  reason:"level-only exact source span; no fixed comparison domain"};
}
/** Exact acquired PCM Level, even a single sample or <50ms remainder.
 * No other observer or similarity can be defined by rewrapping this span. */
export async function analyzeLevelSpan(arrayBuffer,{startFrame,endFrame,source=null,analysis=null,signal}={}){
 abortIf(signal);
 const wav=readWav(arrayBuffer),hash=await digest(arrayBuffer);
 abortIf(signal);verifyPrior(source,wav,hash);verifyPrior(analysis,wav,hash);
 const ctx={signal,lastYield:now()},obs=await levelSpan(wav,hash,startFrame,endFrame,ctx);
 await validateFloatSource(wav,ctx,0,startFrame);await validateFloatSource(wav,ctx,endFrame,wav.frames);
 abortIf(signal);
 return {...obs,source:sourceMetadata(wav,hash)};
}
export async function analyzeLevelSpanBlob(blob,{startFrame,endFrame,source=null,analysis=null,signal}={}){
 abortIf(signal);const header=await readSourceHeader(blob,{signal}),wav=blobWav(header);
 const hash=await hashSourceBlob(blob,{signal});verifyPrior(source,wav,hash);verifyPrior(analysis,wav,hash);
 const sample=await readPcmSpan(blob,header,startFrame,endFrame,{signal});
 const obs=await levelSpan({...wav,sample},hash,startFrame,endFrame,{signal,lastYield:now()});
 await validateFloatSpan(blob,header,0,startFrame,{signal});await validateFloatSpan(blob,header,endFrame,header.frameCount,{signal});
 abortIf(signal);return {...obs,source:sourceMetadata(wav,hash)};
}
function domain(scale,count,wav,p,cfg){
 return MULTISCALE_VERSION+"|fs="+wav.rate+"|scaleMs="+scale+"|supportFrames="+count+
 "|band="+p.lo+":"+p.hi+"|w="+p.win+"|hop="+p.hop+"|fft="+p.n+"|shapeBinMs="+cfg.shapeBinMs;
}
/** Level and shape use exact nonoverlap sample partitions, no padding. */
async function levelShape(wav,start,end,scale,cfg,d,support,ctx){
 const length=end-start,count=scale/cfg.shapeBinMs;
 if(!Number.isSafeInteger(count)||count<1||count>length)fail("包絡支持不足");
 let power=0,peak=0,clips=0;const rmsBins=[],bins=[];
 for(let k=0;k<count;k++){
  const a=start+Math.floor(k*length/count),b=start+Math.floor((k+1)*length/count);
  let e=0;
  for(let f=a;f<b;f++)for(let ch=0;ch<wav.channels;ch++){
   const x=wav.sample(f,ch);e+=x*x;const ax=Math.abs(x);peak=Math.max(peak,ax);if(ax>=1)clips++;
  }
  rmsBins.push(Math.sqrt(e/((b-a)*wav.channels)));power+=e;
  bins.push({startFrame:a,endFrame:b,rms:rmsBins.at(-1)});
  {const y=budgetYield(ctx);if(y)await y;}
 }
 const rms=Math.sqrt(power/(length*wav.channels)),peakRms=Math.max(...rmsBins);
 const level=validRow({rms,rmsDb:rms>0?20*Math.log10(rms):null,peak,crest:rms>0?peak/rms:null,
  referenceOverFraction:clips/(length*wav.channels),silence:rms===0},"level|"+d,support);
 if(!(peakRms>0))return {level,shape:invalidRow("observed silence","shape|"+d,support,{bins,relativeRms:null,peakRms:0})};
 const relativeRms=rmsBins.map(x=>x/peakRms);
 // Weight duration exactly at source-sample level, not equal rounded bin sizes.
 const weights=bins.map((b,i)=>relativeRms[i]**2*(b.endFrame-b.startFrame));
 const total=sum(weights),center=bins.map(b=>(b.startFrame+b.endFrame-2*start)/(2*length));
 const temporalCentroid=sum(weights.map((e,i)=>e*center[i]))/total;
 const temporalSpread=Math.sqrt(sum(weights.map((e,i)=>e*(center[i]-temporalCentroid)**2))/total);
 const meanRel=sum(bins.map((b,i)=>(b.endFrame-b.startFrame)*relativeRms[i]))/length;
 return {level,shape:validRow({bins,relativeRms,peakRms,contrast:Math.max(0,Math.min(1,1-meanRel)),
  temporalCentroid,temporalSpread,peakIndex:relativeRms.indexOf(1),binCount:count,
  nominalBinMs:cfg.shapeBinMs},"shape|"+d,support)};
}
async function textureMotion(wav,start,end,p,d,support,ctx){
 const len=end-start,expected=Math.floor((len-p.win)/p.hop)+1;
 const base={...support,windowFrames:p.win,hopFrames:p.hop,fftSize:p.n,expectedFrames:Math.max(0,expected),
  analysisStartFrame:start,analysisEndFrame:expected>0?start+(expected-1)*p.hop+p.win:null,
  bandHz:[p.lo,p.hi],bandUpperExclusive:true,frequencyResolutionHz:wav.rate/p.win,
  fftBinSpacingHz:wav.rate/p.n};
 if(expected<1||!p.bins.length)return {
  texture:invalidRow("insufficient spectral support","texture|"+d,base),
  motion:invalidRow("insufficient spectral support","motion|"+d,base)};
 const detail=new Float64Array(32),linear=new Float64Array(p.bins.length);
 let eTotal=0,hzTotal=0,hz2Total=0,prev=null,count=0,validFrames=0,segments=0,totalTV=0,maxTV=0,netCentroidHz=0;
 const netSignedDelta=new Float64Array(32);
 const trajectory=expected<=250?[]:null;
 for(let i=0;i<expected;i++){
  const a=start+i*p.hop,b=a+p.win,frame=new Float64Array(32);
  let energy=0,hz=0,hz2=0;
  for(let ch=0;ch<wav.channels;ch++){
   let dc=0;for(let j=0;j<p.win;j++){const x=wav.sample(a+j,ch);p.x[j]=x;dc+=x;}
   dc/=p.win;p.r.fill(0);p.im.fill(0);
   for(let j=0;j<p.win;j++)p.r[j]=(p.x[j]-dc)*p.weights[j];
   p.fft(p.r,p.im);
   for(let k=0;k<p.bins.length;k++){
    const q=p.bins[k],power=2*(p.r[q.k]**2+p.im[q.k]**2)/(p.n*p.w2);
    frame[q.a]+=power*(1-q.mix);frame[q.b]+=power*q.mix;linear[k]+=power;
    energy+=power;hz+=power*q.f;hz2+=power*q.f*q.f;
   }
  }
  for(let j=0;j<32;j++)detail[j]+=frame[j];
  eTotal+=energy;hzTotal+=hz;hz2Total+=hz2;
  if(energy>0&&finite(energy)){
   validFrames++;for(let j=0;j<32;j++)frame[j]/=energy;
   const centroid=hz/energy;
   let tv=null,centroidChange=null;
   if(prev){
    tv=0;for(let j=0;j<32;j++){const delta=frame[j]-prev.frame[j];tv+=Math.abs(delta);netSignedDelta[j]+=delta;}
    tv/=2;centroidChange=centroid-prev.centroid;totalTV+=tv;maxTV=Math.max(maxTV,tv);netCentroidHz+=centroidChange;count++;
   }else segments++;
   if(trajectory)trajectory.push({startFrame:a,endFrame:b,t:(a+b-2*start)/(2*wav.rate),centroidHz:centroid,tv,centroidChangeHz:centroidChange});
   prev={frame,centroid};
  }else{
   if(trajectory)trajectory.push({startFrame:a,endFrame:b,t:(a+b-2*start)/(2*wav.rate),centroidHz:null,tv:null,centroidChangeHz:null});
   prev=null;
  }
  {const y=budgetYield(ctx);if(y)await y;}
 }
 const frameSupport={...base,validFrames,invalidFrames:expected-validFrames,frameCount:expected};
 if(!(eTotal>0&&finite(eTotal)))return{
  texture:invalidRow("zero in-band spectral energy","texture|"+d,frameSupport),
  motion:invalidRow("no valid spectral frame pairs","motion|"+d,frameSupport,{validPairs:0,trajectory})};
 const detail32=Array.from(detail,x=>x/eTotal),coarse8=new Array(8).fill(0);
 for(let j=0;j<32;j++)coarse8[j>>2]+=detail32[j];
 const centroidHz=hzTotal/eTotal;
 const spectralSpreadHz=Math.sqrt(Math.max(0,hz2Total/eTotal-centroidHz**2));
 const floor=1e-15/p.bins.length;let log=0;
 for(const mass of linear)log+=Math.log(Math.max(floor,mass/eTotal));
 const flatness=Math.min(1,Math.exp(log/linear.length)*linear.length);
 const texture=validRow({detail:detail32,coarse:coarse8,centroidHz,spectralSpreadHz,
  spectralFlatness:flatness,flatnessDefinition:"power probability, floor=1e-15/binCount",
  meanInBandPower:eTotal/(expected*wav.channels),channelPooling:"channel power mean, no waveform mix"},
  "texture|"+d,frameSupport);
 const motion=count?validRow({meanTV:totalTV/count,maxTV,netCentroidChangeHz:netCentroidHz,
  netSignedDelta:Array.from(netSignedDelta),validPairs:count,expectedPairs:expected-1,segments,
  trajectory,trajectoryStored:trajectory!==null,trajectoryLimit:250,distance:"TV of normalized ERB32 mass"},
  "motion|"+d,frameSupport):invalidRow("no adjacent valid frame pairs","motion|"+d,frameSupport,{validPairs:0,expectedPairs:expected-1,trajectory});
 return {texture,motion};
}
/**
 * Recompute real complete 50/250ms (default) and optionally 1/5/30s observations
 * directly from a source WAV. The returned measurements never imply a new
 * audio stream. Input is not written; result is published only on completion.
 */
export async function analyzeMultiscale(arrayBuffer,options={}){
 const {analysis=null,signal}=options;abortIf(signal);
 options={...options,scales:options.scales===undefined?[50,250]:Array.isArray(options.scales)?options.scales.slice():options.scales,range:options.range===undefined||options.range===null?null:{startFrame:options.range?.startFrame,endFrame:options.range?.endFrame}};
 const wav=readWav(arrayBuffer),hash=await digest(arrayBuffer);abortIf(signal);verifyPrior(analysis,wav,hash);
 return analyzeMultiscaleCore(wav,hash,options);
}
/** Bounded Blob path for long source microscope/short-tail and whole-recording
 * analysis. All numeric support, IDs and observer versions remain unchanged. */
export async function analyzeMultiscaleBlob(blob,options={}){
 const {analysis=null,signal,onProgress}=options;abortIf(signal);
 options={...options,scales:options.scales===undefined?[50,250]:Array.isArray(options.scales)?options.scales.slice():options.scales,range:options.range===undefined||options.range===null?null:{startFrame:options.range?.startFrame,endFrame:options.range?.endFrame}};
 const header=await readSourceHeader(blob,{signal}),wav=blobWav(header);
 const hash=await hashSourceBlob(blob,{signal,onProgress:(n,total)=>onProgress?.(0,{done:0,total:0,phase:"hash",hashedBytes:n,totalBytes:total})});
 verifyPrior(analysis,wav,hash);abortIf(signal);
 return analyzeMultiscaleCore(wav,hash,{...options,
  sampleFor:createSpanReader(blob,header,{signal}),
  validateFloats:(start,end)=>validateFloatSpan(blob,header,start,end,{signal})});
}
/** M12 range microscope for a verified long original or sealed journal reader.
 * Identical physical 50/250ms observers and IDs; the 30s viewport bounds
 * result size only. Never rewrap/resample the selected audio or reset origin.
 * The original hash and malformed-float validation still cover the whole source.
 */
export async function analyzeLongMultiscaleRange(raw,{range,expectedHash,scales=[50,250],signal,onProgress}={}){
 abortIf(signal);
 const {wavInfoLong,MAX_LONG_SECONDS}=await import('./m11-live-v4/m11-g2-long-research/header.mjs');
 const {hashRawSource,assertSourceCurrent}=await import('./m11-live-v4/raw-reader.mjs');
 const h=await wavInfoLong(raw,{signal}),wav=blobWav(h);
 if(h.frameCount<=0||h.frameCount>MAX_LONG_SECONDS*h.sampleRate)throw RangeError('顕微観測の原音範囲外です。');
 if(!range||!Number.isSafeInteger(range.startFrame)||!Number.isSafeInteger(range.endFrame)||range.startFrame<0||range.endFrame<=range.startFrame||range.endFrame>h.frameCount||range.endFrame-range.startFrame>30*h.sampleRate)throw RangeError('顕微観測は保全済み原音の30秒以下の区間を選択してください。');
 if(!Array.isArray(scales)||!scales.length||scales.some(x=>x!==50&&x!==250))throw RangeError('顕微観測は物理50/250msのみ。');
 const hash=await hashRawSource(raw,{signal,onProgress:(n,total)=>onProgress?.(0,{phase:'hash',hashedBytes:n,totalBytes:total})});
 if(typeof expectedHash!=='string'||hash!==expectedHash)throw Error('顕微観測の元原音SHA不一致');
 const result=await analyzeMultiscaleCore(wav,hash,{range,scales,signal,onProgress,sampleFor:createSpanReader(raw,h,{signal}),validateFloats:(a,b)=>validateFloatSpan(raw,h,a,b,{signal})});
 await assertSourceCurrent(raw);abortIf(signal);
 return {...result,manifest:{...result.manifest,maxSeconds:MAX_LONG_SECONDS,transport:'soundrium.m12.long-range-microscope.v1',maxRangeSeconds:30,wholeSource:false}};
}
async function analyzeMultiscaleCore(wav,hash,{scales=[50,250],range=null,onProgress,signal,sampleFor=null,validateFloats=null}={}){
 abortIf(signal);
 if(!Array.isArray(scales)||!scales.length||scales.some(s=>!SUPPORTED_SCALES.includes(s)))throw RangeError("尺度は50/250/1000/5000/30000msのみ");
 const chosen=[...new Set(scales)].sort((a,b)=>a-b);
 range=range===null?null:{startFrame:range?.startFrame,endFrame:range?.endFrame};
 if(range!==null&&(!Number.isSafeInteger(range.startFrame)||!Number.isSafeInteger(range.endFrame)||range.startFrame<0||
   range.endFrame<=range.startFrame||range.endFrame>wav.frames))throw RangeError("再計算範囲が元WAVのsample範囲外です。");
 const select=ms=>{
  const n=Math.floor(wav.frames*1000/(wav.rate*ms)),endOf=i=>Math.floor(i*wav.rate*ms/1000);
  const ids=[];
  for(let i=0;i<n;i++)if(range===null||(endOf(i)>=range.startFrame&&endOf(i+1)<=range.endFrame))ids.push(i);
  return {n,endOf,ids};
 };
 const jobs=new Map(chosen.map(ms=>[ms,select(ms)]));
 const total=chosen.reduce((s,ms)=>s+jobs.get(ms).ids.length,0);
 const out=Object.create(null),byParentId=Object.create(null),ctx={signal,lastYield:now()};
 let done=0,coveredEnd=0;onProgress?.(0,{done,total});
 for(const scaleMs of chosen){
  const cfg=SCALE_CONFIG[scaleMs],p=plan(wav.rate,cfg);
  const {n:fullCount,endOf,ids}=jobs.get(scaleMs),count=ids.length,observations=[];
  for(const i of ids){
   abortIf(signal);
   const start=endOf(i),end=endOf(i+1),d=domain(scaleMs,end-start,wav,p,cfg);
   const support={sourceHash:hash,sourceRate:wav.rate,startFrame:start,endFrame:end,
    durationSeconds:(end-start)/wav.rate,nominalScaleMs:scaleMs,coverage:"complete nominal nonoverlapping window, no padding/resampling",rateDomain:wav.rate};
   const local=sampleFor?{...wav,sample:await sampleFor(start,end)}:wav;
   const {level,shape}=await levelShape(local,start,end,scaleMs,cfg,d,support,ctx);
   const {texture,motion}=await textureMotion(local,start,end,p,d,support,ctx);
   const id=hash+":"+scaleMs+"ms:"+start+":"+end,parents=parentsFor(hash,start,end,wav.rate,wav.frames);
   const row={id,sourceHash:hash,scaleMs,startFrame:start,endFrame:end,start:start/wav.rate,end:end/wav.rate,
    comparisonDomain:d,support,parents,level,shape,texture,motion,valid:texture.valid===true,numericOnly:false};
   observations.push(row);
   for(const {id:pid,relation} of parents){
    const link=byParentId[pid]??(byParentId[pid]=Object.create(null));
    (link[scaleMs]??(link[scaleMs]=[])).push({id,relation});
   }
   done++;coveredEnd=Math.max(coveredEnd,end);
   if(done%8===0||done===total){onProgress?.(total?done/total:1,{done,total,scaleMs});const y=budgetYield(ctx);if(y)await y;}
  }
  const capturedComplete=endOf(fullCount);
  out[scaleMs]={scaleMs,count,completeWindowCountInSource:fullCount,notComputedCompleteWindows:fullCount-count,observations,unobservedTailFrames:wav.frames-capturedComplete,
   frameMs:cfg.frameMs,hopMs:cfg.hopMs,shapeBinMs:cfg.shapeBinMs,
   analysisSupport:"only windows wholly within each observation; no external context"};
 }
 // A non-finite float anywhere is malformed, including the uncaptured tail.
 if(wav.format===3){
  const a=range===null?coveredEnd:0;
  if(validateFloats)await validateFloats(a,wav.frames);
  else for(let f=a;f<wav.frames;f++){
   for(let ch=0;ch<wav.channels;ch++)wav.sample(f,ch);
   if(f%65536===0){const y=budgetYield(ctx);if(y)await y;}
  }
 }
 let residual50=null,residual50Status="not-requested";
 if(chosen.includes(50)){
  const count50=Math.floor(wav.frames*1000/(wav.rate*50)),startTail=Math.floor(count50*wav.rate*50/1000);
  if(startTail===wav.frames)residual50Status="none";
  else if(range!==null&&(range.startFrame>startTail||range.endFrame<wav.frames))residual50Status="outside-range";
  else{
   const local=sampleFor?{...wav,sample:await sampleFor(startTail,wav.frames)}:wav;
   residual50=await levelSpan(local,hash,startTail,wav.frames,ctx);
   residual50Status="measured";
  }
 }
 abortIf(signal);if(total===0){onProgress?.(1,{done,total});abortIf(signal);}
 return {version:MULTISCALE_VERSION,hash,sourceRate:wav.rate,channels:wav.channels,frameCount:wav.frames,
  duration:wav.frames/wav.rate,scales:out,byParentId,source:sourceMetadata(wav,hash),residual50,residual50Status,manifest:{
   originalFormat:wav.format===3?"IEEE_FLOAT":"PCM",originalBits:wav.bits,channelMask:wav.channelMask,
   maxSeconds:MAX_SECONDS,scales:chosen,scaleConfig:SCALE_CONFIG,sourceRate:wav.rate,
   comparison:"same observer, physical scale, defined supportFrames, source rate/domain only",
   supportRule:"floor(i*sourceRate*scaleMs/1000); sample intervals [start,end); complete nominal time required, not floor-boundary alone",
   noResampling:true,fftWindow:"periodic Hann, frame-local DC, one-sided power",channelPooling:"mean channel power",
   bandHz:[20,Math.min(7000,wav.rate/2)],bandUpperExclusive:true,thresholdsCalibrated:false,sourceLayoutVersion:SOURCE_LAYOUT_VERSION,levelSpanVersion:LEVEL_SPAN_VERSION,
   originalSha256:hash,requestedRangeFrames:range===null?null:[range.startFrame,range.endFrame],
   complete:true,wholeSource:range===null}};
}
function distribution(v,n){return Array.isArray(v)&&v.length===n&&v.every(x=>finite(x)&&x>=0)&&Math.abs(sum(v)-1)<=1e-6;}
const integer=x=>Number.isSafeInteger(x);
const almost=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(b));
const inUnit=x=>finite(x)&&x>=0&&x<=1+1e-10;
/** Validate the public/restored observation metadata against the actual
 * definition before trusting the domain label. This verifies internal
 * consistency, not the authenticity of numerical features without PCM. */
function comparisonContext(row){
 if(!row||typeof row!=="object"||!SUPPORTED_SCALES.includes(row.scaleMs))return null;
 const cfg=SCALE_CONFIG[row.scaleMs],s=row.support,rate=s?.sourceRate;
 const a=row.startFrame,b=row.endFrame,n=b-a;
 if(!integer(rate)||rate<1000||rate>192000||!integer(a)||a<0||!integer(b)||b<=a||
    b>MAX_SECONDS*rate||typeof row.sourceHash!=="string"||!/^[0-9a-f]{64}$/.test(row.sourceHash)||
    row.id!==row.sourceHash+":"+row.scaleMs+"ms:"+a+":"+b||
    !almost(row.start,a/rate)||!almost(row.end,b/rate))return null;
 const grid=Math.round(a*1000/(rate*row.scaleMs));
 if(!integer(grid)||grid<0||a!==Math.floor(grid*rate*row.scaleMs/1000)||b!==Math.floor((grid+1)*rate*row.scaleMs/1000))return null;
 const win=Math.round(rate*cfg.frameMs/1000),hop=Math.round(rate*cfg.hopMs/1000),fft=2**Math.ceil(Math.log2(win));
 const lo=20,hi=Math.min(7000,rate/2),frames=Math.floor((n-win)/hop)+1,binCount=row.scaleMs/cfg.shapeBinMs;
 const expectedDomain=domain(row.scaleMs,n,{rate},{lo,hi,win,hop,n:fft},cfg);
 function sameCore(q){
  return q&&typeof q==="object"&&q.sourceHash===row.sourceHash&&q.sourceRate===rate&&q.rateDomain===rate&&
    q.startFrame===a&&q.endFrame===b&&q.nominalScaleMs===row.scaleMs&&almost(q.durationSeconds,n/rate)&&
    q.coverage==="complete nominal nonoverlapping window, no padding/resampling";
 }
 if(!sameCore(s)||row.comparisonDomain!==expectedDomain||row.numericOnly!==false)return null;
 return {cfg,rate,a,b,n,win,hop,fft,lo,hi,frames,binCount,expectedDomain,sameCore};
}
function observerContext(row,name){
 const c=comparisonContext(row),o=row?.[name],s=o?.support;
 if(!c||o?.valid!==true||o.version!==MULTISCALE_VERSION||o.reason!==null||
    o.domain!==name+"|"+c.expectedDomain||!c.sameCore(s))return null;
 const {cfg,rate,a,b,n,win,hop,fft,lo,hi,frames,binCount}=c;
 if(name==="texture"||name==="motion"){
  if(frames<1||s.windowFrames!==win||s.hopFrames!==hop||s.fftSize!==fft||
     s.expectedFrames!==frames||s.frameCount!==frames||s.validFrames!==frames||s.invalidFrames!==0||
     s.analysisStartFrame!==a||s.analysisEndFrame!==a+(frames-1)*hop+win||s.analysisEndFrame>b||
     !Array.isArray(s.bandHz)||s.bandHz.length!==2||s.bandHz[0]!==lo||s.bandHz[1]!==hi||
     s.bandUpperExclusive!==true||!almost(s.frequencyResolutionHz,rate/win)||!almost(s.fftBinSpacingHz,rate/fft))return null;
 }
 if(name==="shape"){
  const u=o.relativeRms,bs=o.bins;
  if(o.binCount!==binCount||o.nominalBinMs!==cfg.shapeBinMs||!Array.isArray(u)||u.length!==binCount||
     !u.every(inUnit)||!Array.isArray(bs)||bs.length!==binCount||!finite(o.peakRms)||o.peakRms<=0)return null;
  let peakRms=0;
  for(let i=0;i<binCount;i++){
   const j=bs[i],from=a+Math.floor(i*n/binCount),to=a+Math.floor((i+1)*n/binCount);
   if(!j||j.startFrame!==from||j.endFrame!==to||!finite(j.rms)||j.rms<0||!almost(u[i],j.rms/o.peakRms))return null;
   peakRms=Math.max(peakRms,j.rms);
  }
  if(!almost(peakRms,o.peakRms))return null;
 }
 if(name==="motion"){
  const pairCount=frames-1;
  if(pairCount<1||o.validPairs!==pairCount||o.expectedPairs!==pairCount||o.segments!==1||
     !inUnit(o.meanTV)||!inUnit(o.maxTV)||o.meanTV>o.maxTV+1e-10||
     o.trajectoryLimit!==250||o.trajectoryStored!==(frames<=250)||!Array.isArray(o.netSignedDelta)||
     o.netSignedDelta.length!==32||!o.netSignedDelta.every(finite)||Math.abs(sum(o.netSignedDelta))>1e-7||
     !finite(o.netCentroidChangeHz))return null;
  if(frames<=250){
   if(!Array.isArray(o.trajectory)||o.trajectory.length!==frames)return null;
   let tv=0,max=0,net=0,prev=null;
   for(let i=0;i<frames;i++){
    const q=o.trajectory[i],from=a+i*hop,to=from+win;
    if(!q||q.startFrame!==from||q.endFrame!==to||!almost(q.t,(from+to-2*a)/(2*rate))||
       !finite(q.centroidHz)||q.centroidHz<lo||q.centroidHz>=hi||
       (i===0?(q.tv!==null||q.centroidChangeHz!==null):!inUnit(q.tv)))return null;
    if(i>0){
     if(!almost(q.centroidChangeHz,q.centroidHz-prev))return null;
     tv+=q.tv;max=Math.max(max,q.tv);net+=q.centroidChangeHz;
    }
    prev=q.centroidHz;
   }
   if(!almost(tv/pairCount,o.meanTV)||!almost(max,o.maxTV)||!almost(net,o.netCentroidChangeHz))return null;
  }else if(o.trajectory!==null)return null;
 }
 return o;
}
/** Independent distance lenses. Different support, source rate, or scale
 * returns null. No pair-dependent imputation or fused observer distance. */
export function multiscaleDistance(a,b,lens="texture-detail"){
 let name,mode;
 if(lens==="texture-detail"||lens==="texture-coarse"){name="texture";mode="H";}
 else if(lens==="shape-envelope"){name="shape";mode="L2";}
 else if(lens==="motion-tv"){name="motion";mode="TV";}
 else return null;
 const x=observerContext(a,name),y=observerContext(b,name);
 if(!x||!y||x.domain!==y.domain)return null;
 if(mode==="H"){
  const n=lens==="texture-detail"?32:8,key=n===32?"detail":"coarse";
  if(!distribution(x[key],n)||!distribution(y[key],n))return null;
  // A coarse distance is a lower bound on its matching detail distance only
  // when the stored mass is actually nested, not merely labeled as such.
  if(n===8)for(const row of [x,y]){
   if(!distribution(row.detail,32))return null;
   for(let i=0;i<8;i++)if(Math.abs(row.coarse[i]-sum(row.detail.slice(4*i,4*i+4)))>1e-6)return null;
  }
  let s=0;for(let i=0;i<n;i++)s+=(Math.sqrt(x[key][i])-Math.sqrt(y[key][i]))**2;return Math.sqrt(s/2);
 }
 if(mode==="TV")return Math.abs(x.meanTV-y.meanTV);
 const u=x.relativeRms,v=y.relativeRms;
 if(u.length!==v.length)return null;
 let s=0;for(let i=0;i<u.length;i++)s+=(u[i]-v[i])**2;return Math.sqrt(s/u.length);
}
