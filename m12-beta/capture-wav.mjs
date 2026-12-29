// Encapsulate only actual captured Float32 PCM byte chunks (little endian).
// No synthesized, interpolated, transformed, resampled or padded samples.
const int=x=>Number.isSafeInteger(x)&&x>=0;
const tag=(d,o,t)=>{for(let i=0;i<t.length;i++)d.setUint8(o+i,t.charCodeAt(i))};
export const CAPTURE_MAX_SECONDS=120; // bounded foreground capture; project budget still applies
export const CAPTURE_MAX_BYTES=64*1024*1024;
export function makeCapturedWav({sampleRate,channels,chunks,frames,maxBytes=CAPTURE_MAX_BYTES}){
 if(!int(sampleRate)||sampleRate<8000||sampleRate>192000||![1,2].includes(channels)||!int(frames)||frames<1||
   !Array.isArray(chunks)||!int(maxBytes)||maxBytes>CAPTURE_MAX_BYTES||frames>CAPTURE_MAX_SECONDS*sampleRate)
   throw Error('録音形式または範囲が不正です。');
 const align=4*channels,n=frames*align;
 if(n>maxBytes-56||n>0xffffffff-48)throw Error('録音容量の上限です。');
 let count=0;const parts=[];
 for(const a of chunks){
  if(!(a instanceof ArrayBuffer)||!a.byteLength||a.byteLength%align)throw Error('録音ブロックが不正です。');
  const dv=new DataView(a);for(let i=0;i<a.byteLength;i+=4)if(!Number.isFinite(dv.getFloat32(i,true)))throw Error('録音データが欠損しています。');
  count+=a.byteLength;if(count>n)throw Error('録音範囲が一致しません。');parts.push(a);
 }
 if(count!==n)throw Error('録音が途中で失われています。');
 const header=new ArrayBuffer(56),d=new DataView(header);
 tag(d,0,'RIFF');d.setUint32(4,48+n,true);tag(d,8,'WAVE');tag(d,12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,3,true);d.setUint16(22,channels,true);d.setUint32(24,sampleRate,true);d.setUint32(28,sampleRate*align,true);d.setUint16(32,align,true);d.setUint16(34,32,true);
 tag(d,36,'fact');d.setUint32(40,4,true);d.setUint32(44,frames,true);tag(d,48,'data');d.setUint32(52,n,true);
 return new Blob([header,...parts],{type:'audio/wav'});
}
