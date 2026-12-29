// Dedicated persistence worker entry. No AudioContext or mic access.
// The client must serialize requests (one outstanding RPC), retain original PCM
// until an append receipt arrives, and reconcile if the worker becomes unavailable.
import {createLiveJournal} from './m10-live-journal.mjs';
const ALLOWED=new Set(['startEpoch','metadata','sessionMetadata','listSessions','listEpochs','append','seal','readPage','verify','close']);
let journal=null,busy=false;
self.onmessage=async ({data:m})=>{
  const id=m?.requestId;
  const respond=(result,error=null)=>self.postMessage(error?{requestId:id,ok:false,error}:{requestId:id,ok:true,result});
  if(!Number.isSafeInteger(id)||id<1||!Array.isArray(m?.args)){respond(null,{name:'ProtocolError',message:'Malformed RPC'});return;}
  if(busy){respond(null,{name:'BackpressureError',message:'Await prior RPC before further journal operations'});return;}
  busy=true;
  try{
    if(m.method==='open'){
      if(journal)throw Error('Worker already initialized');
      const options=m.args[0]??{};
      // Never permit overriding IDB / keyRange via worker messages.
      journal=createLiveJournal({name:options.name});
      respond(true);
    }else{
      if(!journal||!ALLOWED.has(m.method))throw Error('Journal worker not initialized or unknown method');
      respond(await journal[m.method](...m.args));
      if(m.method==='close')journal=null;
    }
  }catch(e){respond(null,{name:e?.name??'Error',message:e?.message??String(e)});}
  finally{busy=false;}
};
