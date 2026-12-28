// G0b.2 candidate: unchanged M0 arithmetic, globally verified original Blob.
// No partial observations enter a world or persistence. Nested workers only
// after a bounded policy decision; no error-triggered restart after analysis.
import {analyzeWavBlob} from './m10-audio-analysis.mjs';
import {readSourceHeader,hashSourceBlob,validateFloatSpan,checkAbort} from './long-source-io.mjs';
import {MAX_PROJECT_METADATA_BYTES} from './source-limits.mjs';
const abortError=()=>Object.assign(Error('観測を中断しました。'),{name:'AbortError'});
const failSize=()=>Error('録音の観測台帳が保存可能な容量を超えています。以前の世界は保持します。');
export function parallelWorkerCount(cores){
 return Number.isSafeInteger(cores)&&cores>=4?(cores>=8?4:2):1;
}
function preview(f,second,sampleRate){
 const {startFrame,endFrame,rms,rmsDb,peak,valid,centroid,coarse}=f;
 return {second,startFrame,endFrame,sampleRate,rms,rmsDb,peak,valid,centroid,coarse:coarse.slice()};
}
// Exposed for deterministic fault injection. Worker messages are detached
// provisional results; the parent rechecks identity, complete coverage,
// descriptor, exact aggregate byte count, and original float tail.
export async function assembleExactRanges(blob,{runRange,workers=2,chunkSeconds=5,signal,onProgress,knownHashes=[],metadataBudgetBytes=MAX_PROJECT_METADATA_BYTES,previewProgress=false,onFailure=()=>{}}={}){
 if(typeof runRange!=='function'||!Number.isSafeInteger(workers)||workers<1||workers>4||!Number.isSafeInteger(chunkSeconds)||chunkSeconds<1||chunkSeconds>30)throw RangeError('invalid worker plan');
 const w=await readSourceHeader(blob,{signal}),count=Math.floor(w.frameCount/w.sampleRate);
 if(count<1)throw Error('M0には1秒以上の完全な録音が必要です。');
 const hash=await hashSourceBlob(blob,{signal,onProgress:(hashedBytes,totalBytes)=>onProgress?.(0,{done:0,total:count,phase:'hash',hashedBytes,totalBytes})});
 checkAbort(signal);if(Array.isArray(knownHashes)&&knownHashes.includes(hash))throw Error('この録音は、すでにこの世界にあります。');
 if(!Number.isSafeInteger(metadataBudgetBytes)||metadataBudgetBytes<=0)throw Error('観測台帳の残容量が不足しています。');
 const cap=Math.min(metadataBudgetBytes,MAX_PROJECT_METADATA_BYTES), groups=new Map(),encoder=new TextEncoder();
 let descriptor,descriptorText,bytes=0,next=0,reported=0,firstFailure=null,began=false;
 const work=async()=>{
  try{
   while(!firstFailure){
    checkAbort(signal);const startSecond=next;if(startSecond>=count)return;
    const endSecond=Math.min(count,startSecond+chunkSeconds);next=endSecond;
    const r=await runRange(blob,{hash,startSecond,endSecond,signal,metadataBudgetBytes:cap});checkAbort(signal);
    if(firstFailure)return;
    if(!r||r.hash!==hash||!Array.isArray(r.fragments)||r.fragments.length!==endSecond-startSecond||r.sampleRate!==w.sampleRate||r.channels!==w.channels||r.duration!==w.frameCount/w.sampleRate||r.layout?.fmtOffset!==w.fmtOffset||r.layout?.fmtLength!==w.fmtLength||r.layout?.dataOffset!==w.dataOffset||r.layout?.blockAlign!==w.blockAlign||r.frameCount!==w.frameCount||r.unobservedTailFrames!==w.frameCount-count*w.sampleRate)throw Error('range observation envelope mismatch');
    const meta={...r,fragments:[]},metaText=JSON.stringify(meta);
    if(descriptorText===undefined){descriptor=meta;descriptorText=metaText;bytes=encoder.encode(metaText).byteLength;if(bytes>cap)throw Error('観測台帳の残容量が不足しています。');}
    if(metaText!==descriptorText)throw Error('range descriptor mismatch');
    // First range result must still fit per-row exact aggregate budget.
    r.fragments.forEach((f,j)=>{const a=(startSecond+j)*w.sampleRate,b=a+w.sampleRate;if(f.startFrame!==a||f.endFrame!==b||f.start!==a/w.sampleRate||f.end!==b/w.sampleRate||f.id!==hash+':'+a+':'+b||!Array.isArray(f.coarse)||f.coarse.length!==8)throw Error('range identity mismatch');bytes+=encoder.encode(JSON.stringify(f)).byteLength+(a===0?0:1);});
    if(bytes>cap)throw failSize();
    if(groups.has(startSecond))throw Error('duplicate range result');
    groups.set(startSecond,r.fragments);
    if(!began){began=true;onProgress?.(0,{done:0,total:count});}
    while(groups.has(reported)){
     const fs=groups.get(reported);
     for(const f of fs){checkAbort(signal);reported++;const d={done:reported,total:count};if(previewProgress===true)d.preview=preview(f,reported,w.sampleRate);onProgress?.(reported/count,d);}
    }
   }
  }catch(e){if(!firstFailure){firstFailure=e;onFailure(e);}throw e;}
 };
 await Promise.allSettled(Array.from({length:Math.min(workers,Math.ceil(count/chunkSeconds))},work));
 if(firstFailure)throw firstFailure;
 await validateFloatSpan(blob,w,count*w.sampleRate,w.frameCount,{signal});checkAbort(signal);
 const fragments=[...groups.entries()].sort((a,b)=>a[0]-b[0]).flatMap(([,f])=>f);
 if(fragments.length!==count||reported!==count)throw Error('range observation coverage incomplete');
 const result={...descriptor,fragments};if(encoder.encode(JSON.stringify(result)).byteLength!==bytes)throw Error('aggregate size mismatch');
 return result;
}
// Real nested dedicated-worker client; no fallback after unknown/error/timeout.
// Production outer workerRequest owns visible-time timeout and terminates the
// owning worker (and its children). Standalone tests can set a wall timeout.
// Only lack of support before dispatch (constructor failure / low CPU) routes
// to known serial implementation. Constructor-ready workers remain idle
// until full source SHA has been verified by assembleExactRanges.
export async function analyzeParallelBlob(blob,{signal,workers=parallelWorkerCount(globalThis.navigator?.hardwareConcurrency),chunkSeconds=5,onProgress,metadataBudgetBytes,knownHashes,previewProgress=false,WorkerClass=globalThis.Worker,timeoutMs=null,onRoute=()=>{}}={}){
 checkAbort(signal);
 const serial=reason=>{onRoute({mode:'serial',reason});return analyzeWavBlob(blob,{signal,onProgress,metadataBudgetBytes,knownHashes,previewProgress});};
 if(!Number.isSafeInteger(workers)||workers<1||workers>4)throw RangeError('invalid worker count');
 if(timeoutMs!==null&&(!Number.isFinite(timeoutMs)||timeoutMs<=0))throw RangeError('invalid worker timeout');
 if(workers===1||typeof WorkerClass!=='function')return serial(workers===1?'low-cpu':'nested-worker-unavailable');
 const states=[];let ended=false,terminal=null,sequence=0;
 function shutdown(error=abortError()){
  if(ended)return;ended=true;terminal=error;
  for(const s of states){if(s.active)s.active.fail(error);s.worker.onmessage=s.worker.onerror=s.worker.onmessageerror=null;try{s.worker.terminate()}catch{}}
 }
 const onAbort=()=>shutdown(abortError());
 signal?.addEventListener('abort',onAbort,{once:true});
 try{
  try{
   for(let i=0;i<workers;i++){
    const s={worker:new WorkerClass(new URL('./m11-analysis-range-worker.mjs',import.meta.url),{type:'module'}),active:null};states.push(s);
    s.worker.onmessage=({data:m})=>{if(!s.active||m?.id!==s.active.id){shutdown(Error('観測応答のIDが一致しません。'));return;}if(m.error||!m.result){shutdown(Error(m.error||'観測応答の形式を確認できません。'));return;}s.active.finish(null,m.result);};
    s.worker.onerror=()=>shutdown(Error('観測処理を続けられませんでした。'));
    s.worker.onmessageerror=()=>shutdown(Error('観測結果を読み取れませんでした。'));
   }
  }catch(e){shutdown(e);checkAbort(signal);return await serial('nested-worker-constructor-failed');}
  onRoute({mode:'parallel',workers,chunkSeconds});
  const runRange=(source,{signal:_,...options})=>new Promise((resolve,reject)=>{
   if(ended)return reject(terminal??abortError());
   const s=states.find(x=>!x.active);if(!s)return reject(Error('worker capacity mismatch'));
   const id=++sequence;let done=false,timer=null;
   function finish(err,value){if(done)return;done=true;if(timer!==null)clearTimeout(timer);s.active=null;err?reject(err):resolve(value);}
   s.active={id,finish,fail:err=>finish(err)};
   if(timeoutMs!==null)timer=setTimeout(()=>shutdown(Error('観測から応答がありません。中断しました。')),timeoutMs);
   try{s.worker.postMessage({id,blob:source,options})}catch(e){shutdown(e);}
  });
  return await assembleExactRanges(blob,{runRange,workers,chunkSeconds,signal,onProgress,metadataBudgetBytes,knownHashes,previewProgress,onFailure:shutdown});
 }finally{signal?.removeEventListener('abort',onAbort);shutdown();}
}
