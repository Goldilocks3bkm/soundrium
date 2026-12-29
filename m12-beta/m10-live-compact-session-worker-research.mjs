// Separate consumer realm: actual raw read handle, C/TL storage, scheduler,
// nested analyzer Worker. No capture/write to raw, no PCM or authority to UI.
import {createLiveJournal} from './m10-live-journal.mjs';
import {createLiveCompactObservationStore} from './m10-live-compact-observation-concurrent-research.mjs';
import {LIVE_COMPACT_STORE_DB as SHARED_C_DB} from './m10-live-compact-observation-store.mjs';
import {createLiveCompactBlockStore} from './m10-live-compact-block-concurrent-research.mjs';
import {LIVE_COMPACT_BLOCK_STORE_DB as SHARED_TL_DB} from './m10-live-compact-block-store.mjs';
import {createLiveCompactWorkerClient} from './m10-live-compact-worker-client.mjs';
import {createLiveCompactScheduler} from './m10-live-compact-scheduler-pressure-research.mjs';
const P='soundrium.compact-session-research.v1',id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x),assert=(x,m)=>{if(!x)throw Error(m)};
let owner=null,sessionId=null,epoch=null,journal=null,c=null,b=null,scheduler=null,analyzer=null,generation=0,controlSeq=0,statusSeq=0,statusPending=null,statusLatest=null,closed=false,initializing=false;
const send=x=>self.postMessage({protocol:P,owner,...x});
function offerStatus(s){if(closed)return;statusLatest={...s,analyzerWorkerScope:analyzer?.workerScope??null};if(statusPending!==null)return;statusPending=++statusSeq;const state=statusLatest;statusLatest=null;send({kind:'status',seq:statusPending,state})}
async function closeAll(){if(closed)return;closed=true;await scheduler?.close();await b?.close();await c?.close();await journal?.close()}
async function fatal(e){if(closed)return;send({kind:'failed',error:String(e?.message??e)});try{await closeAll()}finally{self.close()}}
self.onmessage=({data:m})=>{void (async()=>{try{
 assert(m?.protocol===P&&id(m.owner),'Invalid compact session protocol');
 if(m.kind==='init'){
  assert(owner===null&&!initializing&&id(m.sessionId)&&id(m.epoch),'Duplicate/invalid compact session init');owner=m.owner;sessionId=m.sessionId;epoch=m.epoch;initializing=true;
  // Names are only supplied by isolated QA harness. Normal candidate uses
  // existing G2 default and R9 C/TL same-version DB names. Native compatibility
  // verified; same recorder WebLock is retained through consumer settlement.
  // Concurrent research factory defaults remain separate for independent QA.
  journal=createLiveJournal(m.names?.raw?{name:m.names.raw}:{});const raw=await journal.metadata(sessionId,epoch);assert(raw,'Raw epoch does not exist');
  c=createLiveCompactObservationStore({journal,name:m.names?.C??SHARED_C_DB});await c.startEpoch(sessionId,epoch);
  b=createLiveCompactBlockStore({compactStore:c,name:m.names?.TL??SHARED_TL_DB});
  scheduler=createLiveCompactScheduler({sessionId,epoch,journal,compactStore:c,blockStore:b,createAnalyzer:({isCurrent})=>analyzer=createLiveCompactWorkerClient({isCurrent}),onStatus:offerStatus});
  generation=scheduler.start();initializing=false;send({kind:'ready',generation,workerScope:self.constructor.name});return
 }
 assert(owner===m.owner&&!closed&&scheduler&&!initializing,'Foreign/closed compact session');
 if(m.kind==='status-ack'){assert(m.seq===statusPending,'Unexpected status ACK');statusPending=null;if(statusLatest)offerStatus(statusLatest);return}
 if(m.kind==='dispose'){await closeAll();send({kind:'disposed'});self.close();return}
 assert(m.kind==='pulse'&&m.seq===controlSeq+1&&m.generation===generation&&Array.isArray(m.pressure)&&m.pressure.length<=2,'Invalid compact control sequence');controlSeq=m.seq;
 // Synchronous hints, never wait for scheduler/IDB/analysis in control ACK.
 for(const s of m.pressure)scheduler.observeCapture(s,generation);
 if(m.hint)scheduler.hintDurable({sessionId,epoch,generation});
 if(m.cancel)scheduler.cancel(generation);else if(m.finish)scheduler.finish(generation);
 send({kind:'control-ack',seq:controlSeq});
}catch(e){await fatal(e)}})()};
self.onmessageerror=()=>void fatal(Error('Unreadable compact control message'));
