import {analyzeWav,analyzeWavBlob} from './m10-audio-analysis.mjs';
self.onmessage=async e=>{
 try{
  const input=e.data,opts={onProgress:(progress,detail)=>self.postMessage({progress,detail})};
  let result;
  if(input instanceof ArrayBuffer)result=await analyzeWav(input,opts); // legacy caller
  else if(input?.source instanceof Blob)result=await analyzeWavBlob(input.source,{...opts,metadataBudgetBytes:input.metadataBudgetBytes,knownHashes:input.knownHashes,previewProgress:input.previewProgress===true});
  else throw Error('元録音がありません。');
  self.postMessage({result});
 }catch(err){self.postMessage({error:err.message});}
};
