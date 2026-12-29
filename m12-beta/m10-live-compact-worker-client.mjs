// Independent C lane dedicated Worker research transport. One complete
// native-second at a time. Copy/transfer one buffer; preserve original for
// G2 support proof and eventual durable admission/retry. No inline fallback.
import {LIVE_WINDOW_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {validateLiveCompactWindow} from './m10-live-compact-analysis.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_COMPACT_WORKER_PROTOCOL='soundrium.live-compact-worker.v1';
const fields=['sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','occurrenceId','pcmSha256'];
const int=Number.isSafeInteger,maxBytes=192000*2*4;
const abortError=()=>Object.assign(Error('Native compact measurement aborted'),{name:'AbortError'});
export function createLiveCompactWorkerClient({WorkerClass=globalThis.Worker,workerURL=new URL('./m10-live-compact-worker.mjs',import.meta.url),timeoutMs=30000,isCurrent=()=>true}={}){
 if(typeof WorkerClass!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0||typeof isCurrent!=='function')throw Error('Compact DedicatedWorker unavailable or options invalid');
 const worker=new WorkerClass(workerURL,{type:'module'});
 let inFlight=null,closed=false,seq=0,completed=0,scope=null;
 function cleanup(p){clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.onAbort);}
 function terminate(error=abortError()){
  if(closed)return;closed=true;
  const p=inFlight;inFlight=null;if(p){cleanup(p);p.reject(error);}
  worker.terminate();
 }
 worker.onmessage=async({data:m})=>{
  if(closed)return;
  const p=inFlight;
  if(!p||p.validating||m?.protocol!==LIVE_COMPACT_WORKER_PROTOCOL||m.requestId!==p.id||typeof m.ok!=='boolean'||m.workerScope!=='DedicatedWorkerGlobalScope'){
   terminate(Error('Unexpected compact Worker response'));return;
  }
  if(p.signal?.aborted||!isCurrent()){terminate(abortError());return;}
  if(!m.ok){terminate(Object.assign(Error(m.error?.message??'Compact Worker failed'),{name:m.error?.name??'Error'}));return;}
  p.validating=true;
  try{
   const r=await validateLiveCompactWindow(m.result);
   if(!fields.every(k=>r[k]===p.expected[k]))throw Error('Compact Worker returned another native occurrence');
   if(closed||inFlight!==p)return;
   if(p.signal?.aborted||!isCurrent()){terminate(abortError());return;}
   cleanup(p);inFlight=null;completed++;scope=m.workerScope;p.resolve(r);
  }catch(e){terminate(e);}
 };
 worker.onerror=()=>terminate(Error('Compact Worker failed'));
 worker.onmessageerror=()=>terminate(Error('Compact Worker response unreadable'));
 async function analyze(w,{signal}={}){
  checkAbort(signal);
  if(!isCurrent()){terminate(abortError());throw abortError();}
  if(closed)throw Error('Compact Worker closed; create a new generation');
  if(inFlight)throw Error('Compact Worker backpressure: one request at a time');
  if(w?.version!==LIVE_WINDOW_VERSION||!int(w.sampleRate)||w.sampleRate<8000||w.sampleRate>192000||![1,2].includes(w.channels)||
   !int(w.startFrame)||w.startFrame<0||w.startFrame%w.sampleRate!==0||w.endFrame!==w.startFrame+w.sampleRate||
   !(w.bytes instanceof ArrayBuffer)||w.bytes.byteLength!==w.sampleRate*w.channels*4||w.bytes.byteLength>maxBytes||
   w.occurrenceId!==liveOccurrenceId(w)||! /^[0-9a-f]{64}$/.test(w.pcmSha256))throw Error('Invalid complete native compact window');
  const expected=Object.fromEntries(fields.map(k=>[k,w[k]])),bytes=w.bytes.slice(0),request={version:w.version,...expected,bytes};
  return new Promise((resolve,reject)=>{
   const id=++seq,onAbort=()=>terminate(abortError()),timer=setTimeout(()=>terminate(Error('Compact Worker timeout')),timeoutMs);
   inFlight={id,resolve,reject,signal,onAbort,timer,expected,validating:false};
   signal?.addEventListener('abort',onAbort,{once:true});if(signal?.aborted){onAbort();return;}
   try{worker.postMessage({protocol:LIVE_COMPACT_WORKER_PROTOCOL,kind:'analyze',requestId:id,window:request},[bytes]);}
   catch(e){terminate(e);}
  });
 }
 return Object.freeze({analyze,abort:()=>terminate(),close:()=>terminate(),get busy(){return !!inFlight},get closed(){return closed},get completedRequests(){return completed},get workerScope(){return scope}});
}
