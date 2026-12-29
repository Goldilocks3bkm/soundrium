// Explicit post-stop recovery only, separate from live ACK gate. Caller
// holds common recording lock. Never converts C/T/L to D or fills a gap.
import {createLiveCompactObservationStore} from '../m10-live-compact-observation-concurrent-research.mjs';
import {createLiveCompactBlockStore} from '../m10-live-compact-block-concurrent-research.mjs';
import {createLiveCompactScheduler} from '../m10-live-compact-scheduler-pressure-research.mjs';
import {createLiveCompactWorkerClient} from '../m10-live-compact-worker-client.mjs';
import {C_JOURNAL_DB,TL_JOURNAL_DB} from './live-service.mjs';
import {equal} from './m11-g1-storage-bridge-research/manifest.mjs';
import {checkAbort} from '../long-source-io.mjs';
const need=(x,m)=>{if(!x)throw Error(m)};
export async function catchUpSealedCompact({resolver,indexedDB,sessionId,epoch,root,signal,onProgress=()=>{},createAnalyzer=({isCurrent})=>createLiveCompactWorkerClient({isCurrent})}){
 checkAbort(signal);const snapshot=await resolver.metadata(sessionId,epoch);
 need(snapshot&&['complete','interrupted'].includes(snapshot.state)&&snapshot.root===root,'先に録音の停止境界を照合してください。');
 const proof=await resolver.verify(sessionId,epoch,{snapshot,onProgress:()=>checkAbort(signal)});checkAbort(signal);
 need(proof.root===root&&proof.verifiedFrames===snapshot.committedFrames&&proof.state===snapshot.state&&proof.unknownTail===(snapshot.state!=='complete')&&equal(snapshot,await resolver.metadata(sessionId,epoch)),'原音の保全範囲が変わりました。');
 const c=createLiveCompactObservationStore({journal:resolver,indexedDB,name:C_JOURNAL_DB}),b=createLiveCompactBlockStore({compactStore:c,indexedDB,name:TL_JOURNAL_DB});
 let sched,gen,callback,last=-Infinity;
 try{
  await c.startEpoch(sessionId,epoch,{signal});checkAbort(signal);
  sched=createLiveCompactScheduler({sessionId,epoch,journal:resolver,compactStore:c,blockStore:b,createAnalyzer,onStatus:s=>{
   const t=performance.now();if(t-last>=500){last=t;onProgress({stage:'compact-catch-up',done:s.C.count,total:Math.floor(snapshot.committedFrames/snapshot.sampleRate),counts:{C:s.C.count,T:s.T.count,L:s.L.count},phase:s.phase});}
  }});
  gen=sched.start();callback=()=>sched.cancel(gen);signal?.addEventListener('abort',callback,{once:true});if(signal?.aborted)callback();
  else {
   // This is a verified stored terminal hint, not a fabricated live ACK.
   sched.observeCapture({sessionId,epoch,status:snapshot.state,sampleRate:snapshot.sampleRate,receivedFrames:snapshot.committedFrames,durableFrames:snapshot.committedFrames,storagePendingBlocks:0,journalState:snapshot.state,receiptUncertain:false},gen);
   sched.hintDurable({sessionId,epoch,generation:gen});sched.finish(gen);
  }
  const state=await sched.settled();
  if(state.phase==='complete')need(state.raw.root===root&&state.raw.verifiedFrames===snapshot.committedFrames&&state.C.count===Math.floor(snapshot.committedFrames/snapshot.sampleRate)&&state.T.count===Math.floor(state.C.count/5)&&state.L.count===Math.floor(state.C.count/30)&&equal(snapshot,await resolver.metadata(sessionId,epoch)),'終端観測が保全範囲と一致しません。');
  need(['complete','cancelled','failed'].includes(state.phase),'C/T/L終端照合が保留です。');return state;
 }finally{if(callback)signal?.removeEventListener('abort',callback);await sched?.close();await b.close();await c.close();}
}
