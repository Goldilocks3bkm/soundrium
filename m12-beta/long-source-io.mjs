// Bounded original Blob access. No audio output/decoding to an audio player.
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_BLOB_SPAN_BYTES} from './source-limits.mjs';
export function checkAbort(signal){if(signal?.aborted){const e=Error('観測を中断しました。');e.name='AbortError';throw e;}}
export async function readSourceHeader(blob,{signal}={}){
 checkAbort(signal);
 if(!(blob instanceof Blob)||blob.size<12||blob.size>MAX_SOURCE_BYTES)throw Error('元WAVは100MiB以下である必要があります。');
 // Reuse existing bounded RIFF header parser, not an entire-file buffer.
 const {wavInfo}=await import('./world-backup.mjs');const w=await wavInfo(blob,{signal});checkAbort(signal);
 if(w.frameCount<1||w.frameCount>MAX_SOURCE_SECONDS*w.sampleRate)throw Error('元WAVは360秒以下の非空録音に対応します。');
 return w;
}
export async function hashSourceBlob(blob,{signal,onProgress}={}){
 checkAbort(signal);const {sha256Blob}=await import('./world-backup.mjs');
 const hash=await sha256Blob(blob,{onProgress:(n,total)=>{checkAbort(signal);onProgress?.(n,total);}});
 checkAbort(signal);return hash;
}
export async function readPcmSpan(blob,w,start,end,{signal}={}){
 checkAbort(signal);
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>w.frameCount)throw RangeError('元WAVの範囲外です。');
 const a=w.dataOffset+start*w.blockAlign,b=w.dataOffset+end*w.blockAlign,size=b-a;
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||b>blob.size||size>MAX_BLOB_SPAN_BYTES)throw Error('選んだ観測範囲が端末研究版の作業メモリ上限を超えています。短い尺度を選んでください。');
 const bytes=await blob.slice(a,b).arrayBuffer();checkAbort(signal);
 if(bytes.byteLength!==size)throw Error('元WAVの読み取りが中断されました。');
 const v=new DataView(bytes),step=w.bits/8;
 return (frame,ch)=>{
  if(!Number.isInteger(frame)||frame<start||frame>=end||!Number.isInteger(ch)||ch<0||ch>=w.channels)throw RangeError('PCM支持範囲外');
  const p=(frame-start)*w.blockAlign+ch*step;
  if(w.format===3){const x=v.getFloat32(p,true);if(!Number.isFinite(x))throw Error('非有限floatの元WAVは解析できません。');return x;}
  if(w.bits===16)return v.getInt16(p,true)/32768;
  if(w.bits===32)return v.getInt32(p,true)/2147483648;
  let x=v.getUint8(p)|(v.getUint8(p+1)<<8)|(v.getUint8(p+2)<<16);if(x&0x800000)x-=0x1000000;return x/8388608;
 };
}
export async function validateFloatSpan(blob,w,start=0,end=w.frameCount,{signal}={}){
 if(w.format!==3)return;
 const step=Math.max(1,Math.floor(2*1024*1024/w.blockAlign));
 for(let a=start;a<end;a+=step){const b=Math.min(end,a+step),sample=await readPcmSpan(blob,w,a,b,{signal});
  for(let f=a;f<b;f++)for(let ch=0;ch<w.channels;ch++)sample(f,ch);checkAbort(signal);}
}
/** Read/cache at most one parent second for sub-second observations, but
 * restrict the returned sample accessor to the actual requested support. */
export function createSpanReader(blob,w,{signal}={}){
 let cached=null;
 return async(start,end)=>{
  const a=Math.floor(start/w.sampleRate)*w.sampleRate,b=Math.min(a+w.sampleRate,w.frameCount);
  if(end<=b){
   if(!cached||cached.a!==a||cached.b!==b)cached={a,b,sample:await readPcmSpan(blob,w,a,b,{signal})};
   const f=cached.sample;
   return (i,ch)=>{if(i<start||i>=end)throw RangeError('観測支持の外です。');return f(i,ch);};
  }
  cached=null;return readPcmSpan(blob,w,start,end,{signal});
 };
}
