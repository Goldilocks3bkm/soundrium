import {reobserveAsset} from './reobserve.mjs';
let job=null;
self.onmessage=async ({data})=>{
 const id=data?.id;
 if(data?.cancel){if(job?.id===id)job.abort.abort();return;}
 if(job){self.postMessage({id,error:'別の照合が実行中です。',code:'busy'});return;}
 const abort=new AbortController();job={id,abort};
 try{
  const result=await reobserveAsset(data.asset,{signal:abort.signal,onProgress:(progress,detail)=>self.postMessage({id,progress,detail})});
  if(!abort.signal.aborted)self.postMessage({id,result});else self.postMessage({id,cancelled:true});
 }catch(e){if(e.name==='AbortError'||abort.signal.aborted)self.postMessage({id,cancelled:true});else self.postMessage({id,error:e.message,code:e.code??'failed'});}
 finally{job=null;}
};
