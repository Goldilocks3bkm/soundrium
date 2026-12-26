// Explicit edit of the user's existing source PCM only. No synthesis,
// missing-span reconstruction, mixing, crossfades, or playback.
import {readSourceHeader,hashSourceBlob,checkAbort} from './long-source-io.mjs';
export const VERSION='soundrium.world-listening-wav.v1';
export const LIMITS=Object.freeze({entries:360,bytes:64*1024*1024,seconds:520});
const H=/^[0-9a-f]{64}$/,hash=x=>typeof x==='string'&&H.test(x),int=x=>Number.isSafeInteger(x)&&x>=0;
const fail=(code,message)=>Object.assign(new Error(message),{code});
const need=(ok,code,message)=>{if(!ok)throw fail(code,message);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function tag(v,o,s){for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));}
const pause=()=>new Promise(r=>setTimeout(r,0));
function exactBytes(a,b){return a.byteLength===b.byteLength&&a.every((x,i)=>x===b[i]);}
function canonicalEntry(e,asset,prev){
 const a=asset.analysis,w=a?.manifest;
 need(e&&e.sourceHash===asset.hash&&int(e.startFrame)&&int(e.endFrame)&&e.startFrame<a.frameCount&&e.endFrame<=a.frameCount&&e.endFrame-e.startFrame===a.sampleRate&&e.startFrame%a.sampleRate===0&&e.id===e.sourceHash+':'+e.startFrame+':'+e.endFrame,'range','1秒の元観測区間と一致しません。');
 need(e.duration===1&&Number.isFinite(e.rate)&&e.rate>=.70&&e.rate<=1.32&&Number.isFinite(e.volume)&&e.volume>=.55&&e.volume<=1,'edit','変換値を照合できません。');
 const n=a.fragments?.find(n=>n.id===e.id);
 need(n&&n.startFrame===e.startFrame&&n.endFrame===e.endFrame&&n.valid===true&&!n.numericOnly&&!n.gapWithin&&!n.partial&&!n.missing&&!n.deviceMuted,'range','保存済みの実測支持と一致しません。');
 need(prev===null||e.startFrame>=prev,'order','録音内の元の順序ではありません。');
 need(w&&typeof w.comparisonDomain==='string','metadata','元録音の観測版を照合できません。');
 return n;
}
function inspectPlan(plan,assets,assetOrder,mode){
 need(['original','world'].includes(mode)&&plan?.version==='world-listening-edit/1'&&Array.isArray(plan.entries)&&plan.entries.length>0&&plan.entries.length<=LIMITS.entries,'plan','書き出す区間がありません、または上限を超えています。');
 need(plan.unavailable===0,'missing','元音照合不可の区間があるため書き出しません。');
 need(Array.isArray(assets)&&assets.length<=360&&Array.isArray(assetOrder)&&assetOrder.length<=360&&new Set(assetOrder).size===assetOrder.length&&assetOrder.every(hash),'order','元の録音順を確認できません。');
 const map=new Map(assets.map(a=>[a.hash,a]));
 need(map.size===assets.length&&assets.every(a=>a&&hash(a.hash)&&assetOrder.includes(a.hash)&&a.file instanceof Blob&&a.analysis?.hash===a.hash&&Array.isArray(a.analysis.fragments)&&a.analysis.fragments.length<=360&&int(a.analysis.frameCount)&&Number.isInteger(a.analysis.sampleRate)&&a.analysis.sampleRate>0),'source','元録音台帳と一致しません。');
 const ids=new Set(),used=new Map(),ranges=new Map();let lastIndex=-1;
 for(const e of plan.entries){
  const a=map.get(e?.sourceHash),ix=assetOrder.indexOf(e?.sourceHash);need(a&&ix>=lastIndex&&ix>=0&&!ids.has(e.id),'order','元の録音順や区間が一致しません。');
  canonicalEntry(e,a,ranges.get(a.hash)??null);ranges.set(a.hash,e.endFrame);ids.add(e.id);used.set(a.hash,a);lastIndex=ix;
 }
 return used;
}
async function verifySource(asset,{signal,onProgress}){
 const a=asset.analysis,w=await readSourceHeader(asset.file,{signal});
 const l=a.layout,m=a.manifest;
 need(w.frameCount===a.frameCount&&w.sampleRate===a.sampleRate&&w.channels===a.channels&&l?.dataOffset===w.dataOffset&&l?.blockAlign===w.blockAlign&&l?.fmtOffset===w.fmtOffset&&l?.fmtLength===w.fmtLength&&m?.sourceRate===w.sampleRate&&m?.sourceBits===w.bits&&m?.sourceFormat===(w.format===1?'PCM':'IEEE_FLOAT'),'metadata','元WAVのヘッダと保存済み支持が一致しません。');
 need((w.format===1&&[16,24,32].includes(w.bits)||w.format===3&&w.bits===32)&&w.blockAlign===w.channels*w.bits/8,'format','対応形式はPCM16/24/32またはfloat32です。');
 const sha=await hashSourceBlob(asset.file,{signal,onProgress});need(sha===asset.hash,'sha','元WAVのSHAが一致しません。');
 const fmt=new Uint8Array(await asset.file.slice(w.fmtOffset,w.fmtOffset+w.fmtLength).arrayBuffer());checkAbort(signal);
 need(fmt.length===w.fmtLength&&fmt.length>=16,'format','元WAVのfmtが欠損しています。');return {asset,w,fmt};
}
function header(fmt,format,frames,dataBytes){
 const fp=fmt.length&1,dp=dataBytes&1,fact=format===3?12:0;
 const total=12+8+fmt.length+fp+fact+8+dataBytes+dp;
 need(total<=LIMITS.bytes&&total-8<=0xffffffff&&frames<=0xffffffff,'limit','書き出しサイズ上限を超えます（64MiB）。');
 const head=new Uint8Array(total-dataBytes-dp),v=new DataView(head.buffer);
 tag(v,0,'RIFF');v.setUint32(4,total-8,true);tag(v,8,'WAVE');tag(v,12,'fmt ');v.setUint32(16,fmt.length,true);head.set(fmt,20);
 let at=20+fmt.length+fp;
 if(fact){tag(v,at,'fact');v.setUint32(at+4,4,true);v.setUint32(at+8,frames,true);at+=12;}
 tag(v,at,'data');v.setUint32(at+4,dataBytes,true);return {head,pad:new Uint8Array(dp),total};
}
function readValue(v,at,w){
 if(w.format===3){const x=v.getFloat32(at,true);need(Number.isFinite(x),'pcm','元WAVに非有限値があります。');return x;}
 if(w.bits===16)return v.getInt16(at,true);
 if(w.bits===32)return v.getInt32(at,true);
 let n=v.getUint8(at)|(v.getUint8(at+1)<<8)|(v.getUint8(at+2)<<16);return n&0x800000?n-0x1000000:n;
}
function writeValue(v,at,w,x){
 if(w.format===3){v.setFloat32(at,x,true);need(Number.isFinite(v.getFloat32(at,true)),'pcm','変換値が不正です。');return;}
 const lo=-(2**(w.bits-1)),hi=2**(w.bits-1)-1,n=Math.max(lo,Math.min(hi,Math.round(x)));
 if(w.bits===16)v.setInt16(at,n,true);else if(w.bits===32)v.setInt32(at,n,true);else{v.setUint8(at,n&255);v.setUint8(at+1,(n>>8)&255);v.setUint8(at+2,(n>>16)&255);}
}
export const outputFrames=(sourceFrames,rate)=>Math.max(1,Math.round(sourceFrames/rate));
async function transformSpan(blob,w,e,n,{signal}){
 const srcFrames=e.endFrame-e.startFrame,first=w.dataOffset+e.startFrame*w.blockAlign,last=w.dataOffset+e.endFrame*w.blockAlign,part=blob.slice(first,last);
 need(part.size===srcFrames*w.blockAlign,'range','元音バイトが欠損しています。');
 const bytes=await part.arrayBuffer();checkAbort(signal);
 need(bytes.byteLength===srcFrames*w.blockAlign,'range','元音バイトが欠損しています。');
 const iv=new DataView(bytes),step=w.bits/8;
 // Verify every float sample, even those omitted by a faster speed.
 if(w.format===3)for(let p=0;p<bytes.byteLength;p+=4)readValue(iv,p,w);
 if(e.rate===1&&e.volume===1)return part; // exact PCM byte preservation
 const out=new ArrayBuffer(n*w.blockAlign),ov=new DataView(out);
 for(let i=0;i<n;i++){
  // Pitch follows speed. Linear interpolation uses only the present interval;
  // no neighboring intervals, no missing material. Final position is bounded
  // to the last existing sample (at most one frame of rounding difference).
  const pos=Math.min(srcFrames-1,i*e.rate),a=Math.floor(pos),b=Math.min(srcFrames-1,a+1),f=pos-a;
  for(let c=0;c<w.channels;c++){const x=readValue(iv,a*w.blockAlign+c*step,w),y=readValue(iv,b*w.blockAlign+c*step,w);writeValue(ov,i*w.blockAlign+c*step,w,(x+(y-x)*f)*e.volume);}
 }
 checkAbort(signal);return out;
}
export async function exportWorldListeningWav({plan,assets,assetOrder,mode},{signal,onProgress=()=>{}}={}){
 checkAbort(signal);const used=inspectPlan(plan,assets,assetOrder,mode),verified=new Map();let k=0,format=null;
 for(const [h,a] of used){const s=await verifySource(a,{signal,onProgress:(n,total)=>onProgress({phase:'verify',done:k,total:used.size,bytes:n,sourceBytes:total})});verified.set(h,s);k++;
  if(!format)format=s;else need(s.w.sampleRate===format.w.sampleRate&&s.w.channels===format.w.channels&&s.w.format===format.w.format&&s.w.bits===format.w.bits&&exactBytes(s.fmt,format.fmt),'mixed-format','異なるサンプルレート、チャンネル、ビット深度、またはfmtの録音が混在しています。録音の層で揃えてから書き出してください。');
  onProgress({phase:'verify',done:k,total:used.size});await pause();checkAbort(signal);
 }
 const w=format.w;let frames=0;
 const segments=plan.entries.map(e=>{const rate=mode==='original'?1:e.rate,volume=mode==='original'?1:e.volume,n=outputFrames(e.endFrame-e.startFrame,rate);frames+=n;return {...e,rate,volume,n};});
 need(frames<=w.sampleRate*LIMITS.seconds&&frames*w.blockAlign<=LIMITS.bytes,'limit','書き出しサイズ/時間上限（64MiB・520秒）を超えます。');
 const hdr=header(format.fmt,w.format,frames,frames*w.blockAlign),parts=[hdr.head];k=0;
 for(const e of segments){
  checkAbort(signal);const s=verified.get(e.sourceHash),a=s.w.dataOffset+e.startFrame*s.w.blockAlign,b=s.w.dataOffset+e.endFrame*s.w.blockAlign;
  need(int(a)&&int(b)&&b<=s.asset.file.size&&b-a===(e.endFrame-e.startFrame)*s.w.blockAlign,'range','元音バイト範囲を確認できません。');
  if(mode==='original'&&w.format===1)parts.push(s.asset.file.slice(a,b));
  else parts.push(await transformSpan(s.asset.file,s.w,e,e.n,{signal}));
  onProgress({phase:'write',done:++k,total:segments.length});await pause();
 }
 checkAbort(signal);parts.push(hdr.pad);const blob=new Blob(parts,{type:'audio/wav'});
 need(blob.size===hdr.total,'size','書き出しサイズが一致しません。');
 return {blob,version:VERSION,mode,entries:segments.length,sourceCount:used.size,sampleRate:w.sampleRate,channels:w.channels,bits:w.bits,format:w.format,frames,seconds:frames/w.sampleRate,bytes:blob.size};
}
