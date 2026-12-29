import {expectedToken,sameToken,MAX_PAGE_RECORDS} from '../m10-live-journal.mjs';
import {makeCanonicalHeader,HEADER_BYTES,HEADER_VERSION,READ_LIMIT} from './admission.mjs';
import {PART_BYTES,streamRawReceipt} from './raw-stream.mjs';
const check=(c,m)=>{if(!c)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const abort=s=>{if(s?.aborted)throw Object.assign(Error('aborted'),{name:'AbortError'})};
function complete(m){
 expectedToken(m);check(m.state==='complete'&&m.seal?.kind==='complete'&&m.seal.unknownTail===false&&m.seal.finalFrameCount===m.committedFrames&&m.seal.doneFirstContextFrame===m.firstContextFrame&&m.seal.doneEndContextFrame===m.contextWatermark&&m.seal.doneChannels===m.channels&&m.seal.doneSampleRate===m.sampleRate&&m.seal.root===m.root&&m.committedFrames>0,'only exact complete sealed epoch permits a source reference');
}
function range(a,b,n){check(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>=0&&b>a&&b<=n&&b-a<=READ_LIMIT,'bounded raw range');}
async function sourceReader(journal,sessionId,epoch,{signal,onVerifyProgress,mode='complete'}={}){
 abort(signal);
 const snapshot=await journal.metadata(sessionId,epoch);expectedToken(snapshot);
 if(mode==='complete')complete(snapshot);
 else check(['prefix','preserved'].includes(mode)&&snapshot.state==='interrupted'&&snapshot.seal?.unknownTail===true&&snapshot.seal.root===snapshot.root,'only sealed interrupted epoch permits confirmed prefix');
 const frames=mode==='prefix'?Math.floor(snapshot.committedFrames/snapshot.sampleRate)*snapshot.sampleRate:snapshot.committedFrames;
 check(frames>0,'no complete confirmed second');
 const recheck=async()=>{abort(signal);const now=await journal.metadata(sessionId,epoch);check(now&&sameToken(expectedToken(now),expectedToken(snapshot))&&same(now,snapshot),'sealed epoch missing or changed');abort(signal);};
 const verified=await journal.verify(sessionId,epoch,{snapshot,onProgress:async p=>{abort(signal);await onVerifyProgress?.(p);abort(signal);}});check(verified.state===snapshot.state&&verified.unknownTail===(snapshot.state!=='complete')&&verified.root===snapshot.root&&verified.verifiedFrames===snapshot.committedFrames,'full verified chain required');await recheck();
 const header=makeCanonicalHeader({sampleRate:snapshot.sampleRate,channels:snapshot.channels,frames}),align=snapshot.channels*4,length=HEADER_BYTES+frames*align,leafBytes=snapshot.blockFrames*align;
 const read=async(start,end)=>{
  range(start,end,length);await recheck();const out=new Uint8Array(end-start);
  if(start<HEADER_BYTES)out.set(header.subarray(start,Math.min(end,HEADER_BYTES)),0);
  let a=Math.max(start,HEADER_BYTES)-HEADER_BYTES,b=Math.max(end,HEADER_BYTES)-HEADER_BYTES,seq=Math.floor(a/leafBytes);
  while(a<b){
   const result=await journal.readPage(sessionId,epoch,{cursorSeq:seq,limit:MAX_PAGE_RECORDS,snapshot});abort(signal);
   check(result.prefixRoot===snapshot.root&&result.cursorSeq===seq&&result.records.length>0,'missing verified page');
   for(const leaf of result.records){
    if(a>=b)break;
    check(leaf.seq===seq&&leaf.startFrame*align<=a&&leaf.endFrame*align>a&&leaf.sessionId===sessionId&&leaf.epoch===epoch,'wrong raw leaf support');
    const lo=a-leaf.startFrame*align,hi=Math.min(leaf.payload.size,b-leaf.startFrame*align);
    const bytes=new Uint8Array(await leaf.payload.slice(lo,hi).arrayBuffer());check(bytes.length===hi-lo,'missing raw bytes');out.set(bytes,HEADER_BYTES+a-start);a+=bytes.length;seq++;
   }
  }
  await recheck();return out;
 };
 return {snapshot,verified,read,length,recheck,frames,mode};
}
function metadataReference(s,r,mode='complete',frames=s.committedFrames){
 return {version:mode==='complete'?'soundrium.g4.epoch-raw-reference.v1':'soundrium.g4.interrupted-'+mode+'-reference.v1',...(mode==='complete'?{}:{unknownTail:true,confirmedFrames:s.committedFrames,excludedConfirmedFrames:s.committedFrames-frames,interruption:s.seal.reason}),headerVersion:HEADER_VERSION,sessionId:s.sessionId,epoch:s.epoch,originRoot:s.originRoot,sealRoot:s.root,revision:s.revision,firstContextFrame:s.firstContextFrame,endContextFrame:s.firstContextFrame+frames,sampleRate:s.sampleRate,channels:s.channels,nativeFrames:frames,sourceHash:r.hash,sourceBytes:r.length,receipt:r};
}
/** Called only after a durable, full, exact completion. Returns metadata only. */
export async function createSealedReference(journal,sessionId,epoch,opts={}){
 const rd=await sourceReader(journal,sessionId,epoch,opts),receipt=await streamRawReceipt(rd,{signal:opts.signal,onPart:opts.onPart});await rd.recheck();return metadataReference(rd.snapshot,receipt,rd.mode,rd.frames);
}
/** Revalidate full epoch chain; range access independently authenticates whole
 * 4MiB receipt parts, including across boundaries. One part and one bounded
 * output are retained. Never materializes entire WAV. Not yet a Blob API. */
export async function openSealedReference(journal,ref,opts={}){
 ref=structuredClone(ref);
 const mode=ref.version==='soundrium.g4.interrupted-prefix-reference.v1'?'prefix':ref.version==='soundrium.g4.interrupted-preserved-reference.v1'?'preserved':'complete';
 const rd=await sourceReader(journal,ref.sessionId,ref.epoch,{...opts,mode}),receipt=ref.receipt;
 check(receipt?.algorithm==='sha256-parts-v1'&&receipt.chunkBytes===PART_BYTES&&receipt.length===rd.length&&receipt.hashes?.length===Math.ceil(rd.length/PART_BYTES)&&receipt.hashes.every(x=>/^[a-f0-9]{64}$/.test(x))&&/^[a-f0-9]{64}$/.test(receipt.hash)&&same(ref,metadataReference(rd.snapshot,receipt,rd.mode,rd.frames)),'reference binding mismatch');
 await streamRawReceipt(rd,{expected:receipt,signal:opts.signal,onPart:opts.onPart});await rd.recheck();
 const read=async(a,b)=>{let cache=null;
  range(a,b,rd.length);await rd.recheck();const out=new Uint8Array(b-a);
  for(let p=a;p<b;){
   const ix=Math.floor(p/PART_BYTES),start=ix*PART_BYTES,end=Math.min(start+PART_BYTES,rd.length);
   // No persistent cache across read() calls, so underlying state is checked again.
   if(cache?.ix!==ix){const bytes=await rd.read(start,end);check(hex(await crypto.subtle.digest('SHA-256',bytes))===receipt.hashes[ix],'raw-reference part changed');cache={ix,bytes};}
   const last=Math.min(b,end);out.set(cache.bytes.subarray(p-start,last-start),p-a);p=last;
  }
  cache=null;await rd.recheck();return out;
 };
 return {length:rd.length,read,assertUnchanged:rd.recheck,reference:structuredClone(ref)};
}
