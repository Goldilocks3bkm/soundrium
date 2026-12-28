import {analyzeWav} from './m10-audio-analysis.mjs';
import {analyzeParallelBlob} from './m11-analysis-parallel.mjs';
import {analyzeOverlapBlob,shouldOverlap} from './m11-analysis-overlap.mjs';
let job=null;
self.onmessage=async e=>{
 const input=e.data;
 if(input?.cancel===true){job?.abort();return;}
 if(job){job.abort();return;}
 const own=new AbortController();job=own;
 try{
  const opts={signal:own.signal,onProgress:(progress,detail)=>self.postMessage({progress,detail})};
  let result;
  if(input instanceof ArrayBuffer)result=await analyzeWav(input,opts); // legacy caller
  else if(input?.source instanceof Blob){const analyze=shouldOverlap(input.source,globalThis.navigator?.hardwareConcurrency)?analyzeOverlapBlob:analyzeParallelBlob;result=await analyze(input.source,{...opts,metadataBudgetBytes:input.metadataBudgetBytes,knownHashes:input.knownHashes,previewProgress:input.previewProgress===true});}
  else throw Error('元録音がありません。');
  if(!own.signal.aborted)self.postMessage({result});
 }catch(err){self.postMessage({error:err.message});}
 finally{if(job===own)job=null;}
};
