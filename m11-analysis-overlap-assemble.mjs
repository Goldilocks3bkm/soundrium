// Detached exact pipeline with at most one unbound block per lane waiting on
// the whole-source original SHA. All IDs assigned after hash verification.
// No mutation, audio output, partial publication, or blind retry.
import {readSourceHeader,validateFloatSpan,checkAbort} from './long-source-io.mjs';
const assert=(x,m)=>{if(!x)throw Error(m)},enc=new TextEncoder(),sha=/^[a-f0-9]{64}$/;
export async function assembleOverlap(blob,{runHash,runRange,workers=4,chunkSeconds=5,signal,onProgress,knownHashes=[],metadataBudgetBytes=20*1024*1024,previewProgress=false,onFailure=()=>{}}={}){
 assert(typeof runHash==='function'&&typeof runRange==='function'&&Number.isSafeInteger(workers)&&workers>=1&&workers<=4&&Number.isSafeInteger(chunkSeconds)&&chunkSeconds>=1&&chunkSeconds<=30,'invalid detached plan');
 assert(Number.isSafeInteger(metadataBudgetBytes)&&metadataBudgetBytes>0,'invalid metadata budget');
 const w=await readSourceHeader(blob,{signal}),count=Math.floor(w.frameCount/w.sampleRate);
 assert(count>=1,'complete D second unavailable');const cap=Math.min(metadataBudgetBytes,20*1024*1024);
 let firstError=null,hash=null,desc=null,descText=null,bytes=0,next=0,reported=0,started=false;
 const groups=new Map();
 const fail=e=>{if(!firstError){firstError=e;onFailure(e)}return e;};
 // Attach rejection handlers immediately; first range can start in parallel.
 const hashReady=Promise.resolve().then(()=>runHash(blob,{signal,onProgress:(hashedBytes,totalBytes)=>onProgress?.(0,{done:0,total:count,phase:'hash',hashedBytes,totalBytes})})).then(h=>{
  checkAbort(signal);assert(sha.test(h),'元録音のSHAを照合できません。');if(Array.isArray(knownHashes)&&knownHashes.includes(h))throw Error('この録音は、すでにこの世界にあります。');hash=h;return h;
 }).catch(e=>{fail(e);throw e;});
 const lane=async()=>{
  try{while(!firstError){
   checkAbort(signal);const start=next;if(start>=count)return;
   const end=Math.min(count,start+chunkSeconds);next=end;
   const unbound=await runRange(blob,{startSecond:start,endSecond:end,signal,metadataBudgetBytes:cap});checkAbort(signal);
   // Until the complete original SHA arrives this one range is local-only
   // and the lane does not start a second provisional block.
   const h=await hashReady;checkAbort(signal);if(firstError)return;
   assert(unbound?.hash===null&&Array.isArray(unbound.fragments)&&unbound.fragments.length===end-start&&unbound.sampleRate===w.sampleRate&&unbound.channels===w.channels&&unbound.duration===w.frameCount/w.sampleRate&&unbound.layout?.fmtOffset===w.fmtOffset&&unbound.layout?.fmtLength===w.fmtLength&&unbound.layout?.dataOffset===w.dataOffset&&unbound.layout?.blockAlign===w.blockAlign&&unbound.frameCount===w.frameCount&&unbound.unobservedTailFrames===w.frameCount-count*w.sampleRate,'unbound source envelope mismatch');
   const fragments=unbound.fragments.map((f,i)=>{
    const a=(start+i)*w.sampleRate,b=a+w.sampleRate;
    assert(!Object.hasOwn(f,'id')&&f.startFrame===a&&f.endFrame===b&&f.start===a/w.sampleRate&&f.end===b/w.sampleRate&&Array.isArray(f.coarse)&&f.coarse.length===8,'unbound support mismatch');
    return {id:h+':'+a+':'+b,...f};
   });
   const meta={...unbound,hash:h,fragments:[]},mt=JSON.stringify(meta);
   if(descText===null){descText=mt;desc=meta;bytes=enc.encode(mt).byteLength;}assert(mt===descText,'descriptor mismatch');
   for(const f of fragments)bytes+=enc.encode(JSON.stringify(f)).byteLength+(f.startFrame===0?0:1);
   assert(bytes<=cap,'aggregate metadata cap');
   assert(!groups.has(start),'duplicate range result');groups.set(start,fragments);
   if(!started){started=true;onProgress?.(0,{done:0,total:count});}
   while(groups.has(reported)){for(const f of groups.get(reported)){checkAbort(signal);reported++;const d={done:reported,total:count};if(previewProgress===true)d.preview={second:reported,startFrame:f.startFrame,endFrame:f.endFrame,sampleRate:w.sampleRate,rms:f.rms,rmsDb:f.rmsDb,peak:f.peak,valid:f.valid,centroid:f.centroid,coarse:f.coarse.slice()};onProgress?.(reported/count,d);}}
  }}catch(e){throw fail(e);}
 };
 const results=await Promise.allSettled([hashReady,...Array.from({length:Math.min(workers,Math.ceil(count/chunkSeconds))},lane)]);
 if(firstError)throw firstError;
 assert(hash&&results.every(r=>r.status==='fulfilled'),'incomplete job');
 await validateFloatSpan(blob,w,count*w.sampleRate,w.frameCount,{signal});checkAbort(signal);
 const fragments=[...groups.entries()].sort((a,b)=>a[0]-b[0]).flatMap(([,v])=>v),result={...desc,fragments};
 assert(fragments.length===count&&reported===count&&enc.encode(JSON.stringify(result)).byteLength===bytes,'aggregate coverage or budget mismatch');
 return result;
}
