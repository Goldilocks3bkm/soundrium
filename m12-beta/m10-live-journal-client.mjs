// Single-credit main/analysis-thread client for the dedicated journal worker.
// Does not create an input stream. Original transport PCM remains with caller.
import {MAX_BLOCK_BYTES} from './m10-live-journal.mjs';
export async function createLiveJournalClient({
  WorkerClass=globalThis.Worker, workerURL=new URL('./m10-live-journal-worker.mjs',import.meta.url),
  name, timeoutMs=30_000
}={}){
  if(!WorkerClass||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw Error('Journal worker is unavailable or timeout invalid');
  const worker=new WorkerClass(workerURL,{type:'module'});
  let seq=0,inFlight=null,closed=false;
  function failUncertain(message){
    closed=true;
    if(inFlight){clearTimeout(inFlight.timer);const reject=inFlight.reject;inFlight=null;const e=new Error(message);e.name='UncertainJournalReceiptError';reject(e);}
    worker.terminate();
  }
  worker.onmessage=({data:m})=>{
    if(!inFlight||m?.requestId!==inFlight.id||typeof m.ok!=='boolean'){failUncertain('Unexpected journal receipt; reconcile persisted prefix');return;}
    const p=inFlight;inFlight=null;clearTimeout(p.timer);
    if(m.ok)p.resolve(m.result);else{const e=new Error(m.error?.message??'Journal RPC failed');e.name=m.error?.name??'Error';p.reject(e);}
  };
  worker.onerror=()=>failUncertain('Journal worker stopped; reconcile persisted prefix');
  worker.onmessageerror=()=>failUncertain('Journal worker message unreadable; reconcile persisted prefix');
  function rpc(method,args=[],transfer=[]){
    if(closed)return Promise.reject(Error('Journal worker client closed; reconnect and reconcile first'));
    if(inFlight)return Promise.reject(Error('Backpressure: await prior journal receipt'));
    return new Promise((resolve,reject)=>{
      const id=++seq;
      const timer=setTimeout(()=>failUncertain('Journal receipt timeout; do not resend blindly'),timeoutMs);
      inFlight={id,timer,resolve,reject};
      try{worker.postMessage({requestId:id,method,args},transfer);}
      catch(e){clearTimeout(timer);inFlight=null;reject(e);}
    });
  }
  try{await rpc('open',[{name}]);}
  catch(e){failUncertain('Journal worker initialization failed');throw e;}
  const method=name=>(...args)=>rpc(name,args);
  function append(expect,chunk){
    if(closed||inFlight)return Promise.reject(Error('Journal client closed or busy; await or reconcile'));
    if(!(chunk?.bytes instanceof ArrayBuffer)||chunk.bytes.byteLength<1||chunk.bytes.byteLength>MAX_BLOCK_BYTES)return Promise.reject(Error('Invalid block buffer'));
    // Copy at most 2MiB; transfer only the copy to preserve retry evidence.
    const copy=chunk.bytes.slice(0);
    return rpc('append',[expect,{...chunk,bytes:copy}],[copy]);
  }
  async function close(){
    if(closed)return;
    if(inFlight)throw Error('Await journal receipt before closing');
    try{await rpc('close');}
    finally{closed=true;worker.terminate();}
  }
  function abort(){failUncertain('Journal worker explicitly terminated; reconcile persisted prefix');}
  // verify() is a full, bounded chain scan and occupies the write credit;
  // call on a stopped epoch or a separate read/verify handle, not during capture.
  // RPC verify options may contain a snapshot, but no function callbacks.
  return {startEpoch:method('startEpoch'),metadata:method('metadata'),sessionMetadata:method('sessionMetadata'),
    listSessions:method('listSessions'),listEpochs:method('listEpochs'),
    append,seal:method('seal'),readPage:method('readPage'),verify:method('verify'),close,abort,
    get busy(){return !!inFlight;},get closed(){return closed;}};
}
