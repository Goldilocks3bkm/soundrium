// Numeric one-second measurement only. No journal, capture, world or asset
// mutation. The owner may terminate this worker without losing durable PCM.
import {analyzeLiveWindow} from './m10-live-analysis-reader.mjs';
export const LIVE_OBSERVATION_WORKER_PROTOCOL='soundrium.live-observation-worker.v1';
const inWorker=typeof DedicatedWorkerGlobalScope!=='undefined'&&globalThis instanceof DedicatedWorkerGlobalScope;
if(!inWorker)throw Error('Observation worker entry requires DedicatedWorkerGlobalScope');
let busy=false,lastId=0;
self.onmessage=async({data:m})=>{
 const requestId=m?.requestId,reply=(ok,value)=>self.postMessage({protocol:LIVE_OBSERVATION_WORKER_PROTOCOL,requestId,ok,workerScope:'DedicatedWorkerGlobalScope',...(ok?{result:value}:{error:value})});
 if(m?.protocol!==LIVE_OBSERVATION_WORKER_PROTOCOL||!Number.isSafeInteger(requestId)||requestId<=lastId||m?.kind!=='analyze'||busy){
  reply(false,{name:'ProtocolError',message:'Malformed, stale or concurrent observation request'});return;
 }
 busy=true;lastId=requestId;
 try{reply(true,await analyzeLiveWindow(m.window));}
 catch(e){reply(false,{name:e?.name??'Error',message:e?.message??String(e)});}
 finally{busy=false;}
};
