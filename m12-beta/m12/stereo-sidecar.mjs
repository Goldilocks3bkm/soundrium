// Independent Stereo supplement. Existing D pages/roots stay unchanged.
// Long-source reader and exact source binding; no inferred physical bearing.
// Existing Stereo kernel is used for raw moments; macro support explicitly
// aggregates sample-count-weighted complete native seconds.
import {STEREO_VERSION,stereoFromMoments} from '../stereo-observer.mjs';
import {readLongHeader} from '../m11-live-v4/m11-g2-long-research/header.mjs';
import {hashRawSource,assertSourceCurrent} from '../m11-live-v4/raw-reader.mjs';
import {readPcmSpan,validateFloatSpan,checkAbort} from '../long-source-io.mjs';
import {pageDigest} from '../m11-live-v4/m11-g2-long-research/paged-source.mjs';
export const VERSION='soundrium.m12.stereo-sidecar.v1';
const need=(v,m)=>{if(!v)throw Error(m)},hex=/^[0-9a-f]{64}$/,I=Number.isSafeInteger,F=Number.isFinite;
const pairKind=w=>w.channels===1?'mono':w.channels!==2?'unsupported-channel-count':w.channelMask===null||w.channelMask===0?'file-channel-order-unspecified':w.channelMask===3?'speaker-mask-FL-FR':'unsupported-channel-mask';
const paired=k=>['file-channel-order-unspecified','speaker-mask-FL-FR'].includes(k);
function add(a,x){const d=x-a.c,t=a.s+d;a.c=(t-a.s)-d;a.s=t;}
const acc=()=>({s:0,c:0});
function makeRow(sourceHash,w,a,b,scale,moments){
 const s={sourceHash,rate:w.sampleRate,startFrame:a,endFrame:b,scaleSeconds:scale,channels:w.channels,format:w.format===1?'PCM':'IEEE_FLOAT',bits:w.bits,channelMask:w.channelMask??null,pairKind:pairKind(w),physicalLocalization:false,definition:scale===1?'raw-complete-second':'sample-count weighted complete-second raw moments'};
 const value=moments?stereoFromMoments(moments.E0,moments.E1,moments.C):{valid:false,reason:s.pairKind,rms0:null,rms1:null,balance:null,crossShare:null,correlation:null,midShare:null,sideShare:null};
 const domain=value.valid?JSON.stringify([VERSION,STEREO_VERSION,s.rate,s.scaleSeconds,s.pairKind,s.format,s.bits,s.definition]):null;
 return {version:VERSION,kernelVersion:STEREO_VERSION,id:sourceHash+':stereo:'+scale+':'+a+':'+b,support:s,domain,moments,...value};
}
async function second(raw,w,hash,a,{signal}){
 const b=a+w.sampleRate,k=pairKind(w);if(!paired(k))return makeRow(hash,w,a,b,1,null);
 const sample=await readPcmSpan(raw,w,a,b,{signal}),e0=acc(),e1=acc(),c=acc();for(let i=a;i<b;i++){const x=sample(i,0),y=sample(i,1);add(e0,x*x);add(e1,y*y);add(c,x*y);}
 checkAbort(signal);return makeRow(hash,w,a,b,1,{sampleCount:b-a,E0:e0.s/(b-a),E1:e1.s/(b-a),C:c.s/(b-a)});
}
function aggregate(rows,w,hash,scale){
 need(rows.length===scale&&rows.every((r,i)=>r.support.sourceHash===hash&&r.support.scaleSeconds===1&&r.support.endFrame-r.support.startFrame===w.sampleRate&&(i===0||r.support.startFrame===rows[i-1].support.endFrame)),'noncontiguous stereo support');
 const a=rows[0].support.startFrame,b=rows.at(-1).support.endFrame;need(a%(w.sampleRate*scale)===0,'misaligned stereo support');
 if(!paired(pairKind(w)))return makeRow(hash,w,a,b,scale,null);need(rows.every(r=>r.moments),'missing stereo support');
 const e0=acc(),e1=acc(),c=acc();let n=0;
 for(const r of rows){const m=r.moments;need(m.sampleCount===w.sampleRate,'missing raw moment support');n+=m.sampleCount;add(e0,m.E0*m.sampleCount);add(e1,m.E1*m.sampleCount);add(c,m.C*m.sampleCount);}
 return makeRow(hash,w,a,b,scale,{sampleCount:n,E0:e0.s/n,E1:e1.s/n,C:c.s/n});
}
export async function* observeStereoSidecar(raw,{expectedHash,signal,onProgress}={}){
 const header=await readLongHeader(raw,{signal}),hash=await hashRawSource(raw,{signal});need(hex.test(hash)&&(!expectedHash||expectedHash===hash),'stereo original hash mismatch');
 const count=Math.floor(header.frameCount/header.sampleRate),receipts=[];
 for(let start=0;start<count;start+=30){
  const end=Math.min(count,start+30),rows=[],macro=[];
  for(let i=start;i<end;i++){rows.push(await second(raw,header,hash,i*header.sampleRate,{signal}));checkAbort(signal);}
  for(const scale of [5,30])for(let j=0;j+scale<=rows.length;j+=scale)macro.push(aggregate(rows.slice(j,j+scale),header,hash,scale));
  const page={startSecond:start,endSecond:end,rows,macro},digest=await pageDigest(page);receipts.push({startSecond:start,endSecond:end,...digest});
  yield {kind:'stereo-page',version:VERSION,sourceHash:hash,...page,digest};onProgress?.({done:end,total:count});checkAbort(signal);
 }
 await validateFloatSpan(raw,header,paired(pairKind(header))?count*header.sampleRate:0,header.frameCount,{signal});await assertSourceCurrent(raw);const manifest={version:VERSION,kernelVersion:STEREO_VERSION,sourceHash:hash,header,completeSeconds:count,unobservedTailFrames:header.frameCount%header.sampleRate,receipts,doesNotChangeD:true,physicalLocalization:false};
 yield {kind:'stereo-complete',manifest,digest:await pageDigest(manifest)};
}
function validate(o){
 if(o?.version!==VERSION||o.kernelVersion!==STEREO_VERSION||!o.valid||!o.moments)return null;const s=o.support,m=o.moments;
 if(!s||!hex.test(s.sourceHash)||!I(s.rate)||s.rate<=0||![1,5,30].includes(s.scaleSeconds)||!I(s.startFrame)||s.startFrame<0||s.startFrame%(s.rate*s.scaleSeconds)!==0||s.endFrame-s.startFrame!==s.rate*s.scaleSeconds||m.sampleCount!==s.endFrame-s.startFrame||s.channels!==2||!paired(s.pairKind)||pairKind({channels:s.channels,channelMask:s.channelMask})!==s.pairKind||!((s.format==='PCM'&&[16,24,32].includes(s.bits))||(s.format==='IEEE_FLOAT'&&s.bits===32))||s.definition!==(s.scaleSeconds===1?'raw-complete-second':'sample-count weighted complete-second raw moments')||s.physicalLocalization!==false)return null;
 try{const v=stereoFromMoments(m.E0,m.E1,m.C);if(!v.valid||['balance','crossShare','correlation','midShare','sideShare','rms0','rms1'].some(k=>v[k]!==o[k]))return null;const domain=JSON.stringify([VERSION,STEREO_VERSION,s.rate,s.scaleSeconds,s.pairKind,s.format,s.bits,s.definition]);if(o.domain!==domain||o.id!==s.sourceHash+':stereo:'+s.scaleSeconds+':'+s.startFrame+':'+s.endFrame)return null;return [v.balance,v.crossShare];}catch{return null;}
}
export function stereoSidecarDistance(a,b){const x=validate(a),y=validate(b);return x&&y&&a.domain===b.domain?Math.min(1,Math.hypot(x[0]-y[0],x[1]-y[1])/2):null;}
