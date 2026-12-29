// Soundrium stereo digital channel relation P0. Observations only, no audio output.
import {inspectSourceWav,inspectSourceWavBlob,SOURCE_LAYOUT_VERSION} from './multiscale-analysis.mjs';
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_BLOB_SPAN_BYTES} from './source-limits.mjs';
import {readSourceHeader,createSpanReader} from './long-source-io.mjs';
export const MAX_STEREO_ROWS=10_000;
const MOMENT_SPAN_BYTES=2*1024*1024;
export const STEREO_VERSION='soundrium.stereo.channel-moments.v1';
export const STEREO_SCALES=Object.freeze([50,250,1000,5000,30000]);
const HASH=/^[0-9a-f]{64}$/,int=Number.isSafeInteger,finite=Number.isFinite,near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(b));
const assert=(ok,message)=>{if(!ok)throw Error(message||'Stereo観測の元情報が不正です。');};
const nullable=(a,b)=>a===null?b===null:near(a,b);
function abortIf(signal){if(signal?.aborted){const e=Error('Stereo観測を中断しました。');e.name='AbortError';throw e;}}
const yieldTask=()=>new Promise(r=>setTimeout(r,0));
// WAVE channel mask describes speaker assignment, not microphone geometry.
function pairKind(source){if(source.channels===1)return 'mono';if(source.channels!==2)return 'unsupported-channel-count';const mask=source.manifest.channelMask;if(mask===null||mask===0)return 'file-channel-order-unspecified';if(mask===3)return 'speaker-mask-FL-FR';return 'unsupported-channel-mask';}
const canPair=k=>k==='file-channel-order-unspecified'||k==='speaker-mask-FL-FR';
function domainFor(s){return `${STEREO_VERSION}|fs=${s.sourceRate}|scaleMs=${s.scaleMs}|supportFrames=${s.endFrame-s.startFrame}|pair=0:1|layout=${s.pairKind}|format=${s.sourceFormat}|bits=${s.sourceBits}`;}
/** E0/E1 and C are raw (uncentred) per-frame channel moments. No physical localization. */
export function stereoFromMoments(E0,E1,C){
 assert(finite(E0)&&finite(E1)&&finite(C)&&E0>=0&&E1>=0,'非有限または負のチャネルエネルギーです。');const T=E0+E1;assert(finite(T),'エネルギー範囲が不正です。');
 if(T===0){assert(C===0,'無音の相互積が不正です。');return {valid:false,reason:'observed silence',rms0:0,rms1:0,balance:null,crossShare:null,correlation:null,midShare:null,sideShare:null};}
 const b=(E1-E0)/T,q=2*C/T;assert(finite(b)&&finite(q)&&b*b+q*q<=1+1e-10,'チャネルモーメントの整合性が不正です。');
 if(E0===0||E1===0)assert(C===0,'無エネルギーチャネルの相互積が不正です。');const r=E0>0&&E1>0?C/(Math.sqrt(E0)*Math.sqrt(E1)):null;assert(r===null||finite(r)&&Math.abs(r)<=1+1e-10,'チャネル相関が不正です。');
 return {valid:true,reason:null,rms0:Math.sqrt(E0),rms1:Math.sqrt(E1),balance:Math.max(-1,Math.min(1,b)),crossShare:Math.max(-1,Math.min(1,q)),correlation:r===null?null:Math.max(-1,Math.min(1,r)),midShare:Math.max(0,Math.min(1,(1+q)/2)),sideShare:Math.max(0,Math.min(1,(1-q)/2))};
}
function makeReader(buffer,source){const v=new DataView(buffer),l=source.layout,bits=source.manifest.sourceBits,format=source.manifest.sourceFormat,bytes=bits/8;
 assert(source.manifest.version===SOURCE_LAYOUT_VERSION&&l.dataOffset>=0&&l.dataLength===source.frameCount*l.blockAlign&&l.dataOffset+l.dataLength<=buffer.byteLength);
 return (i,ch)=>{const p=l.dataOffset+i*l.blockAlign+ch*bytes;let x;if(format==='IEEE_FLOAT')x=v.getFloat32(p,true);else if(bits===16)x=v.getInt16(p,true)/32768;else if(bits===32)x=v.getInt32(p,true)/2147483648;else {let y=v.getUint8(p)|(v.getUint8(p+1)<<8)|(v.getUint8(p+2)<<16);if(y&0x800000)y-=0x1000000;x=y/8388608;}assert(finite(x),'元チャネルに非有限値があります。');return x;};
}
function intervalIdentity(row,source){
 assert(row&&typeof row.id==='string'&&int(row.startFrame)&&int(row.endFrame)&&row.startFrame>=0&&row.endFrame>row.startFrame&&row.endFrame<=source.frameCount,'元録音内の非空intervalが必要です。');
 const {startFrame:a,endFrame:b}=row,h=source.hash,r=source.sampleRate;
 if(row.sourceHash!==undefined)assert(row.sourceHash===h,'元録音hashが一致しません。');
 let ms=row.scaleMs;if(ms===undefined&&row.id===`${h}:${a}:${b}`)ms=1000;
 if(ms===null){assert(row.id===`${h}:level-span:${a}:${b}`,'Level-only元区間IDが不正です。');return {scaleMs:null,kind:'level-span'};}
 assert(STEREO_SCALES.includes(ms),'Stereoの支持尺度が未対応です。');
 const id1000=`${h}:${a}:${b}`,idScaled=`${h}:${ms}ms:${a}:${b}`;assert(row.id===idScaled||(ms===1000&&row.id===id1000),'元区間IDが一致しません。');const i=Math.round(a*1000/(r*ms));assert(i>=0&&a===Math.floor(i*r*ms/1000)&&b===Math.floor((i+1)*r*ms/1000)&&i<Math.floor(source.frameCount*1000/(r*ms)),'完全な名目支持区間ではありません。');
 return {scaleMs:ms,kind:'complete-nominal-window'};
}
function supportFor(row,source,interval){return {sourceHash:source.hash,sourceRate:source.sampleRate,sourceFrameCount:source.frameCount,startFrame:row.startFrame,endFrame:row.endFrame,durationSeconds:(row.endFrame-row.startFrame)/source.sampleRate,scaleMs:interval.scaleMs,supportKind:interval.kind,channels:source.channels,sourceFormat:source.manifest.sourceFormat,sourceBits:source.manifest.sourceBits,channelMask:source.manifest.channelMask,pairKind:pairKind(source),pair:canPair(pairKind(source))?[0,1]:null,physicalLocalization:false};}
function unavailable(row,s,reason){return {version:STEREO_VERSION,id:row.id,sourceHash:s.sourceHash,scaleMs:s.scaleMs,support:s,domain:null,valid:false,reason,moments:null,rms0:null,rms1:null,balance:null,crossShare:null,correlation:null,midShare:null,sideShare:null};}
function canonicalRows(analysis){const x=analysis?.shortLedger;return [...(analysis?.fragments||[]),...(x?Object.values(x.scales).flatMap(s=>s.observations):[]),...(x?.residual?[x.residual]:[])];}
/** Verified original RIFF/WAVE buffer. No decoded/resampled or channel-mixed source. 
 * Optional explicit intervals may select existing measured rows or complete sample-grid intervals.
 * When analysis provided, explicit intervals must be canonical members of its stored ledger.
 */
export async function analyzeStereoSource(buffer,options={}){
 const {analysis=null,signal}=options;abortIf(signal);const source=await inspectSourceWav(buffer,{analysis,signal});assert(HASH.test(source.hash));const reader=makeReader(buffer,source);return analyzeVerified(source,async()=>reader,Math.max(1,Math.floor(MOMENT_SPAN_BYTES/source.layout.blockAlign)),options);
}
/** Bounded streaming variant. Every source byte is SHA-verified; Float data finite-checks
 * happen before any completed result. Sample reads never construct a WAV or copy whole input.
 * Moment accumulation order and observation version are identical to the ArrayBuffer path. */
export async function analyzeStereoSourceBlob(blob,options={}){
 const {analysis=null,signal,onProgress}=options;abortIf(signal);assert(blob instanceof Blob&&blob.size>=12&&blob.size<=MAX_SOURCE_BYTES,'元WAVは100MiB以下である必要があります。');
 onProgress?.(0,{done:0,total:options.intervals?.length??canonicalRows(analysis).length,phase:'verifying-source'});
 const source=await inspectSourceWavBlob(blob,{analysis,signal});assert(HASH.test(source.hash));const header=await readSourceHeader(blob,{signal});
 assert(source.frameCount===header.frameCount&&source.sampleRate===header.sampleRate&&source.channels===header.channels&&source.layout.blockAlign===header.blockAlign&&source.layout.dataOffset===header.dataOffset,'元WAVレイアウトが一致しません。');
 const readerForSpan=createSpanReader(blob,header,{signal}),defaultChunkFrames=Math.max(1,Math.floor(Math.min(MOMENT_SPAN_BYTES,MAX_BLOB_SPAN_BYTES)/header.blockAlign));
 // Diagnostic or constrained-device override can only REDUCE the read cap.
 const requested=options.maxChunkFrames;assert(requested===undefined||(int(requested)&&requested>0&&requested<=defaultChunkFrames),"Stereo読取上限が不正です。");
 return analyzeVerified(source,readerForSpan,requested??defaultChunkFrames,options);
}
async function analyzeVerified(source,readerForSpan,chunkFrames,{analysis=null,intervals=null,onProgress,signal}={}){
 const canonical=canonicalRows(analysis),rows=intervals===null?canonical:intervals;
 assert(Array.isArray(rows)&&rows.length<=MAX_STEREO_ROWS,'Stereo観測区間数が上限を超えています。');const seen=new Set(),ids=new Map(canonical.map(r=>[r.id,r]));
 const observations=[];let done=0,last=performance.now();onProgress?.(0,{done,total:rows.length});
 for(const row of rows){abortIf(signal);assert(!seen.has(row.id),'重複Stereo観測IDです。');seen.add(row.id);if(analysis&&intervals!==null){const r=ids.get(row.id);assert(r&&r.startFrame===row.startFrame&&r.endFrame===row.endFrame,'指定範囲は保存済み観測ではありません。');}const interval=intervalIdentity(row,source),s=supportFor(row,source,interval);
  let result;if(interval.scaleMs===null)result=unavailable(row,s,'level-span has no fixed stereo comparison support');else if(!canPair(s.pairKind))result=unavailable(row,s,s.pairKind);else{
   // Kahan summation for each of the three real sample moments, no waveform copies.
   let e0=0,e1=0,c=0,k0=0,k1=0,kc=0;const n=row.endFrame-row.startFrame;
   for(let a=row.startFrame;a<row.endFrame;a+=chunkFrames){const z=Math.min(a+chunkFrames,row.endFrame),reader=await readerForSpan(a,z);abortIf(signal);
    for(let i=a;i<z;i++){const x=reader(i,0),y=reader(i,1);let d=x*x-k0,t=e0+d;k0=(t-e0)-d;e0=t;d=y*y-k1;t=e1+d;k1=(t-e1)-d;e1=t;d=x*y-kc;t=c+d;kc=(t-c)-d;c=t;if((i-row.startFrame)%65536===0&&performance.now()-last>=12){await yieldTask();abortIf(signal);last=performance.now();}}
   }
   const moments={E0:e0/n,E1:e1/n,C:c/n,sampleCount:n},m=stereoFromMoments(moments.E0,moments.E1,moments.C);result={version:STEREO_VERSION,id:row.id,sourceHash:source.hash,scaleMs:s.scaleMs,support:s,domain:m.valid?domainFor(s):null,moments,...m};
  }
  observations.push(result);done++;onProgress?.(done/Math.max(1,rows.length),{done,total:rows.length});if(performance.now()-last>=12){await yieldTask();abortIf(signal);last=performance.now();}
 }
 abortIf(signal);if(!rows.length)onProgress?.(1,{done,total:0});return {version:STEREO_VERSION,source,observations,manifest:{algorithm:STEREO_VERSION,sourceHash:source.hash,sourceLayoutVersion:SOURCE_LAYOUT_VERSION,channelPair:[0,1],centering:'raw, uncentred samples',distance:'0.5 Euclidean of (balance,crossShare); not physical distance',physicalLocalization:false,complete:true}};
}
function validatedVector(o){try{
 if(!o||o.version!==STEREO_VERSION||o.valid!==true||o.reason!==null||!o.support||!o.moments||o.sourceHash!==o.support.sourceHash||!HASH.test(o.sourceHash))return null;const s=o.support,m=o.moments,r=s.sourceRate,a=s.startFrame,b=s.endFrame,ms=s.scaleMs;
 if(!int(r)||r<1000||r>192000||!int(s.sourceFrameCount)||s.sourceFrameCount<=0||s.sourceFrameCount>MAX_SOURCE_SECONDS*r||!int(a)||!int(b)||a<0||b<=a||b>s.sourceFrameCount||!STEREO_SCALES.includes(ms)||o.scaleMs!==ms||s.supportKind!=='complete-nominal-window'||!near(s.durationSeconds,(b-a)/r)||s.channels!==2||s.physicalLocalization!==false||!Array.isArray(s.pair)||s.pair.length!==2||s.pair[0]!==0||s.pair[1]!==1||!canPair(s.pairKind)||pairKind({channels:s.channels,manifest:{channelMask:s.channelMask}})!==s.pairKind||!((s.sourceFormat==='IEEE_FLOAT'&&s.sourceBits===32)||(s.sourceFormat==='PCM'&&[16,24,32].includes(s.sourceBits)))||o.domain!==domainFor(s)||m.sampleCount!==b-a)return null;
 const i=Math.round(a*1000/(r*ms));if(a!==Math.floor(i*r*ms/1000)||b!==Math.floor((i+1)*r*ms/1000)||i>=Math.floor(s.sourceFrameCount*1000/(r*ms))||!(o.id===`${o.sourceHash}:${ms}ms:${a}:${b}`||(ms===1000&&o.id===`${o.sourceHash}:${a}:${b}`)))return null;
 const v=stereoFromMoments(m.E0,m.E1,m.C);if(!v.valid||['rms0','rms1','balance','crossShare','correlation','midShare','sideShare'].some(k=>!nullable(v[k],o[k])))return null;return [v.balance,v.crossShare];
 }catch{return null;}}
/** Bounded feature distance, not a physical position; strictly same comparison domain. */
export function stereoDistance(a,b){const x=validatedVector(a),y=validatedVector(b);if(!x||!y||a.domain!==b.domain)return null;return Math.min(1,Math.hypot(x[0]-y[0],x[1]-y[1])/2);}
