// Optional dedicated worker protocol. Receives only user-authorized original
// file bytes from the local app. No network, playback, PCM output or persistence.
import {analyzeMultiscale,analyzeMultiscaleBlob} from "./multiscale-analysis.mjs";
export function createMultiscaleWorkerHandler({send,run=analyzeMultiscale,runBlob=analyzeMultiscaleBlob}={}){
 if(typeof send!=="function"||typeof run!=="function")throw TypeError("worker send/run required");
 let current=null;
 function cancel(reason="cancelled"){
  if(!current)return;
  const job=current;current=null;job.controller.abort();
  send({type:"cancelled",jobId:job.id,reason});
 }
 async function handle(message){
  if(!message||typeof message.jobId!=="string"||!message.jobId)return;
  if(message.type==="cancel"){
   if(current?.id===message.jobId)cancel();
   return;
  }
  if(message.type!=="start")return;
  if(current)cancel("superseded");
  const {jobId,bytes,source,analysis,scales,range}=message;
  const isBlob=source instanceof Blob;
  if(!isBlob&&!(bytes instanceof ArrayBuffer)){
   send({type:"error",jobId,error:"元WAVのバイトがありません。"});return;
  }
  const job={id:jobId,controller:new AbortController()};current=job;
  try{
   const result=await (isBlob?runBlob:run)(isBlob?source:bytes,{analysis,scales,range,signal:job.controller.signal,onProgress:(progress,detail)=>{
    if(current===job&&!job.controller.signal.aborted)send({type:"progress",jobId,progress,detail});
   }});
   if(current!==job||job.controller.signal.aborted)return;
   if(result?.manifest?.complete!==true||!result.hash||(analysis?.hash&&result.hash!==analysis.hash))
    throw Error("元録音または観測の確定状態が一致しません。");
   // Only completed numeric results leave the worker; no source bytes.
   send({type:"result",jobId,result});
   if(current===job)current=null;
  }catch(e){
   if(current!==job)return;
   current=null;
   send({type:e?.name==="AbortError"?"cancelled":"error",jobId,error:e?.message||"多尺度観測に失敗しました。"});
  }
 }
 return {handle,cancel,getCurrentId:()=>current?.id??null};
}
// Module can also be imported by Node for protocol-only tests.
if(typeof WorkerGlobalScope!=="undefined"&&globalThis instanceof WorkerGlobalScope){
 const h=createMultiscaleWorkerHandler({send:m=>globalThis.postMessage(m)});
 globalThis.addEventListener("message",e=>{void h.handle(e.data);});
}
