import {analyzeLiveCompactWindow} from './m10-live-compact-analysis.mjs';
const protocol='soundrium.live-compact-worker.v1';
if(typeof DedicatedWorkerGlobalScope==='undefined'||!(globalThis instanceof DedicatedWorkerGlobalScope))throw Error('Compact worker entry requires DedicatedWorkerGlobalScope');
let busy=false,lastId=0;
self.onmessage=async({data:m})=>{
 const requestId=m?.requestId,reply=(ok,v)=>self.postMessage({protocol,requestId,ok,workerScope:'DedicatedWorkerGlobalScope',...(ok?{result:v}:{error:v})});
 if(m?.protocol!==protocol||m.kind!=='analyze'||!Number.isSafeInteger(requestId)||requestId<=lastId||busy){
  reply(false,{name:'ProtocolError',message:'Malformed, stale or concurrent C request'});return;
 }
 busy=true;lastId=requestId;
 try{reply(true,await analyzeLiveCompactWindow(m.window));}
 catch(e){reply(false,{name:e?.name??'Error',message:e?.message??String(e)});}
 finally{busy=false;}
};
