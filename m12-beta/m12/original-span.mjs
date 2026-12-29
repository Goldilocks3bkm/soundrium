// Exact selected recorded PCM bytes, not synthesis or regenerated audio.
// Bounded 4MiB reads support journal byte-reader; a selected 30s observation
// can be represented as several Blob parts without loading a whole recording.
import {isRawInput,isRefReader} from '../m11-live-v4/raw-reader.mjs';
import {wavInfoLong} from '../m11-live-v4/m11-g2-long-research/header.mjs';
import {checkAbort} from '../long-source-io.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},I=Number.isSafeInteger,CHUNK=4*1024*1024;
export async function exactObservedSpanWav(raw,w,{startFrame:start,endFrame:end,scaleSeconds,rate},{signal}={}){
 check([1,5,30].includes(scaleSeconds)&&rate===w.sampleRate&&I(start)&&start>=0&&I(end)&&end===start+scaleSeconds*w.sampleRate&&end<=w.frameCount&&start%(scaleSeconds*rate)===0,'unsupported original interval');
 return exactKnownSpanWav(raw,w,{startFrame:start,endFrame:end,rate},{signal});
}
// Short known raw tail: no D observation implied. Caller must prove the
// support from the pinned source and world coverage, never expose unknown tail.
export async function exactKnownSpanWav(raw,w,{startFrame:start,endFrame:end,rate},{signal}={}){
 check(isRawInput(raw)&&rate===w.sampleRate&&I(start)&&start>=0&&I(end)&&end>start&&end<=w.frameCount&&w.fmtLength<=4096,'unsupported known original interval');checkAbort(signal);
 const fmt=await raw.slice(w.fmtOffset,w.fmtOffset+w.fmtLength).arrayBuffer();check(fmt.byteLength===w.fmtLength,'original fmt missing');
 const size=(end-start)*w.blockAlign,a=w.dataOffset+start*w.blockAlign,b=a+size;check(b<=raw.size&&size<=0xffffffff-64-w.fmtLength,'original PCM range outside supported RIFF');
 const fmtPad=w.fmtLength&1,dataPad=size&1,fact=w.format===3?12:0,head=new Uint8Array(12+8+w.fmtLength+fmtPad+fact+8),v=new DataView(head.buffer);
 const tag=(p,s)=>[...s].forEach((c,i)=>head[p+i]=c.charCodeAt(0));
 tag(0,'RIFF');v.setUint32(4,head.length+size+dataPad-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,w.fmtLength,true);head.set(new Uint8Array(fmt),20);
 let p=20+w.fmtLength+fmtPad;if(fact){tag(p,'fact');v.setUint32(p+4,4,true);v.setUint32(p+8,end-start,true);p+=12;}tag(p,'data');v.setUint32(p+4,size,true);
 const chunks=[head];for(let i=a;i<b;i+=CHUNK){checkAbort(signal);const last=Math.min(i+CHUNK,b),piece=raw.slice(i,last),value=isRefReader(raw)?await piece.arrayBuffer():piece;check((value.byteLength??value.size)===last-i,'source chunk length mismatch');chunks.push(value);}
 if(dataPad)chunks.push(new Uint8Array(1));const out=new Blob(chunks,{type:'audio/wav'}),verified=await wavInfoLong(out,{signal});check(verified.frameCount===end-start&&verified.sampleRate===rate&&verified.channels===w.channels&&verified.bits===w.bits&&verified.format===w.format,'selected WAV support mismatch');return out;
}
