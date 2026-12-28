import {analyzeWavUnboundRange} from './m10-audio-analysis.mjs';
import {hashSourceBlob} from './long-source-io.mjs';
self.onmessage=async({data:{id,kind,blob,options}})=>{
 try{
  if(kind==='hash'){const result=await hashSourceBlob(blob,{onProgress:(hashed,total)=>self.postMessage({id,kind:'hash-progress',hashed,total})});self.postMessage({id,result});}
  else if(kind==='range')self.postMessage({id,result:await analyzeWavUnboundRange(blob,options)});
  else throw Error('unknown overlap work type');
 }catch(e){self.postMessage({id,error:String(e?.message??e)});}
};
