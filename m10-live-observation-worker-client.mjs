// Inject client.analyze into createLiveObservationRunner. Dedicated worker is
// mandatory, no inline fallback. Copy/transfer only one complete window; retain
// original exact buffer until durable observation commit or replay.
import {LIVE_WINDOW_VERSION,LIVE_OBSERVATION_VERSION,liveOccurrenceId} from './m10-live-analysis-reader.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_OBSERVATION_WORKER_PROTOCOL='soundrium.live-observation-worker.v1';
const fields=['sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','occurrenceId','pcmSha256'];
const maxBytes=192000*2*4;
const int=Number.isSafeInteger;
const abortError=()=>Object.assign(Error('観測を中断しました。'),{name:'AbortError'});
export function createLiveObservationWorkerClient({WorkerClass=globalThis.Worker,workerURL=new URL('./m10-live-observation-worker.mjs',import.meta.url),timeoutMs=30000,isCurrent=()=>true}={}){
 if(typeof WorkerClass!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0||typeof isCurrent!=='function')throw Error('Observation Worker unavailable or options invalid');
 const worker=new WorkerClass(workerURL,{type:'module'});let inFlight=null,closed=false,seq=0,completed=0,scope=null;
 function cleanup(p){clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.onAbort)}
 function terminate(error=abortError()){
  if(closed)return;closed=true;
  const p=inFlight;inFlight=null;
  if(p){cleanup(p);p.reject(error);}
  worker.terminate();
 }
 worker.onmessage=({data:m})=>{
  if(closed)return;
  const p=inFlight;
  if(!p||m?.protocol!==LIVE_OBSERVATION_WORKER_PROTOCOL||m?.requestId!==p.id||typeof m.ok!=='boolean'||m.workerScope!=='DedicatedWorkerGlobalScope'){
   terminate(Error('Unexpected observation worker response'));return;
  }
  if(p.signal?.aborted||!isCurrent()){terminate(abortError());return;}
  if(m.ok){
   const r=m.result;
   if(!r||r.version!==LIVE_OBSERVATION_VERSION||!r.observation||!fields.every(k=>r[k]===p.expected[k])){
    terminate(Error('Observation worker returned another occurrence'));return;
   }
   cleanup(p);inFlight=null;completed++;scope=m.workerScope;p.resolve(r);
  }else{
   // Any worker-side analysis failure ends this worker generation. A future
   // runner can open a new worker and recover from stored journal/observation.
   terminate(Object.assign(Error(m.error?.message??'Observation worker failed'),{name:m.error?.name??'Error'}));
  }
 };
 worker.onerror=()=>terminate(Error('Observation worker failed'));
 worker.onmessageerror=()=>terminate(Error('Observation worker message unreadable'));
 async function analyze(w,{signal}={}){
  checkAbort(signal);
  if(!isCurrent()){terminate(abortError());throw abortError();}
  if(closed)throw Error('Observation worker closed; create a new generation');
  if(inFlight)throw Error('Observation worker backpressure: one request at a time');
  if(w?.version!==LIVE_WINDOW_VERSION||!int(w.sampleRate)||w.sampleRate<8000||w.sampleRate>192000||![1,2].includes(w.channels)||!int(w.startFrame)||w.startFrame<0||w.startFrame%w.sampleRate!==0||w.endFrame!==w.startFrame+w.sampleRate||!(w.bytes instanceof ArrayBuffer)||w.bytes.byteLength!==w.sampleRate*w.channels*4||w.bytes.byteLength>maxBytes||w.occurrenceId!==liveOccurrenceId(w)||! /^[0-9a-f]{64}$/.test(w.pcmSha256))throw Error('Invalid complete native window');
  const expected=Object.fromEntries(fields.map(k=>[k,w[k]])),bytes=w.bytes.slice(0),request={version:w.version,...expected,bytes};
  return new Promise((resolve,reject)=>{
   const id=++seq,onAbort=()=>terminate(abortError()),timer=setTimeout(()=>terminate(Error('Observation worker timeout')),timeoutMs);
   inFlight={id,resolve,reject,timer,signal,onAbort,expected};
   signal?.addEventListener('abort',onAbort,{once:true});
   if(signal?.aborted){onAbort();return;}
   try{worker.postMessage({protocol:LIVE_OBSERVATION_WORKER_PROTOCOL,kind:'analyze',requestId:id,window:request},[bytes]);}
   catch(e){terminate(e);}
  });
 }
 return Object.freeze({analyze,abort:()=>terminate(),close:()=>terminate(),get busy(){return !!inFlight},get closed(){return closed},get completedRequests(){return completed},get workerScope(){return scope}});
}
