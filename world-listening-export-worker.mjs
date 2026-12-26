import {exportWorldListeningWav} from './world-listening-export.mjs';
let active=null;
self.onmessage=async({data:m})=>{
 if(m?.type==='cancel'){if(active?.token===m.token)active.controller.abort();return;}
 if(m?.type!=='export'||typeof m.token!=='string'||active)return;
 const job={token:m.token,controller:new AbortController()};active=job;
 try{
  const result=await exportWorldListeningWav(m.input,{signal:job.controller.signal,onProgress:p=>{if(active===job&&!job.controller.signal.aborted)self.postMessage({type:'progress',token:job.token,progress:p});}});
  if(active===job&&!job.controller.signal.aborted)self.postMessage({type:'done',token:job.token,result});
 }catch(e){if(active===job&&!job.controller.signal.aborted)self.postMessage({type:'error',token:job.token,error:e?.message||'WAVを書き出せませんでした。',code:e?.code??null});}
 finally{if(active===job)active=null;}
};
