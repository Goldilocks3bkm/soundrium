// Detached M11 long-source research. No real database, no playback.
// Exact R10 bounded RIFF parser, only resource admission differs.
import {isRawInput} from '../raw-reader.mjs';
export const MAX_LONG_SECONDS=7200,MAX_LONG_SOURCE_BYTES=3*1024*1024*1024;
const assert=(test,message)=>{if(!test)throw Error(message)},limit=()=>Error('M11 long source resource budget exceeded');
const tag=(v,i,n=4)=>String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset+i,n));
function abortHeader(signal){if(signal?.aborted){const e=Error('WAVヘッダの確認を中断しました。');e.name='AbortError';throw e;}}
async function headerAt(blob,offset,len,signal){abortHeader(signal);const b=await blob.slice(offset,offset+len).arrayBuffer();abortHeader(signal);assert(b.byteLength===len,'WAVヘッダが途中で切れています。');return new DataView(b);}
/** Verify actual RIFF chunk boundaries/layout without decoding audio. */
export async function wavInfoLong(blob,{signal}={}){
 abortHeader(signal);
 if(!isRawInput(blob)||blob.size>MAX_LONG_SOURCE_BYTES)throw limit();
 const v=await headerAt(blob,0,12,signal),end=v.getUint32(4,true)+8;assert(tag(v,0)==='RIFF'&&tag(v,8)==='WAVE'&&end>=12&&end<=blob.size,'元録音が有効なRIFF/WAVEではありません。');
 let fmt=null,data=null,num=0;for(let i=12;i<end;){abortHeader(signal);if(++num>100000)throw limit();assert(i+8<=end,'WAVチャンクが不正です。');const h=await headerAt(blob,i,8,signal),t=tag(h,0),n=h.getUint32(4,true),o=i+8,next=o+n+(n&1);assert(next<=end,'WAVチャンクサイズが不正です。');
  if(t==='fmt '){assert(!fmt&&n>=16,'WAVのfmtが不正です。');const f=await headerAt(blob,o,Math.min(n,40),signal);let format=f.getUint16(0,true);const channels=f.getUint16(2,true),sampleRate=f.getUint32(4,true),byteRate=f.getUint32(8,true),blockAlign=f.getUint16(12,true),bits=f.getUint16(14,true);let channelMask=null;
   if(format===0xfffe){assert(n>=40&&f.getUint16(16,true)>=22&&f.getUint16(18,true)===bits,'WAVの拡張fmtが不正です。');const tail=[0,0,16,0,128,0,0,170,0,56,155,113];assert(tail.every((x,j)=>f.getUint8(28+j)===x),'WAVのサブ形式が不正です。');format=f.getUint32(24,true);channelMask=f.getUint32(20,true);}
   assert(((format===1&&[16,24,32].includes(bits))||(format===3&&bits===32))&&channels>=1&&channels<=8&&sampleRate>=1000&&sampleRate<=192000&&blockAlign===channels*bits/8&&byteRate===sampleRate*blockAlign,'対応していないWAV形式です。');fmt={format,channels,sampleRate,bits,blockAlign,channelMask,fmtOffset:o,fmtLength:n};
  }else if(t==='data'){assert(!data,'複数のdataチャンクは未対応です。');data={dataOffset:o,length:n};}
  i=next;
 }
 assert(fmt&&data&&data.length%fmt.blockAlign===0,'WAVのフレームが不正です。');return {...fmt,...data,frameCount:data.length/fmt.blockAlign,sourceByteLength:blob.size,riffByteLength:end};
}

export async function readLongHeader(blob,{signal}={}){
 const w=await wavInfoLong(blob,{signal});
 if(w.frameCount<w.sampleRate||w.frameCount>MAX_LONG_SECONDS*w.sampleRate)throw limit();
 return w;
}
