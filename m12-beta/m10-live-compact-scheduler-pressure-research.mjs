// Research scheduler for separate G2 writer and C/T/L consumer. No capture,
// audio, official world mutation or app hooks. Caller exclusively owns its C
// and T/L handles for this scheduler; raw writer uses a separate handle.
import {readLiveWindows} from './m10-live-analysis-reader.mjs';
import {expectedCompactToken} from './m10-live-compact-observation-concurrent-research.mjs';
import {checkAbort} from './long-source-io.mjs';
import {createCapturePressureGate} from './m10-live-compact-pressure-research.mjs';
const assert=(x,m)=>{if(!x)throw Error(m)},clone=structuredClone,I=Number.isSafeInteger;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const yieldDefault=()=>new Promise(ok=>setTimeout(ok,0));
export function createLiveCompactScheduler({sessionId,epoch,journal,compactStore,blockStore,createAnalyzer,onStatus=()=>{},yieldTask=yieldDefault,pressureNow,pressureThresholds}={}){
 assert(id(sessionId)&&id(epoch)&&journal?.readPage&&compactStore?.verify&&compactStore?.prepareHot&&compactStore?.appendHot&&compactStore?.invalidateHot&&blockStore?.scan&&typeof createAnalyzer==='function'&&typeof onStatus==='function'&&typeof yieldTask==='function','Invalid C/T/L scheduler ownership');
 const pressure=createCapturePressureGate({sessionId,epoch,...(pressureNow?{now:pressureNow}:{}),...(pressureThresholds?{thresholds:pressureThresholds}:{})}),PAUSED=Symbol('pressure-defer');
 let generation=0,active=null,pending=false,finishRequested=false,scheduled=false,pumping=null,publishTimer=null,publishing=false,publishDirty=false,closed=false;
 let hints=0,coalesced=0,pumps=0,activeCOperations=0,maxCOperations=0,workerRequests=0,scans=0;
 let state={version:'soundrium.live-compact-scheduler-pressure-research.v1',sessionId,epoch,generation:0,phase:'idle',operation:null,error:null,raw:{verifiedFrames:0,root:null,state:'unknown',knownGap:null,unknownTail:true},C:{count:0,throughFrame:0,root:null},T:{count:0,throughFrame:0,root:null},L:{count:0,throughFrame:0,root:null},sampleRate:null,geometryAdmitted:false,officialWorldAdmitted:false};
 const snapshot=()=>clone({...state,metrics:{hints,coalesced,pumps,maxCOperations,workerRequests,scans},pendingHint:pending,finishRequested,pressure:{...pressure.state(),admissionAllowed:pressure.allows(finishRequested)}});
 // Display is bounded to one active callback + one dirty latest-state bit.
 // Never await it from capture or the pump. If async display never settles,
 // it receives no more callbacks; authoritative state remains queryable.
 function publish(){publishDirty=true;if(publishTimer!==null||publishing||closed)return;publishTimer=setTimeout(()=>{publishTimer=null;if(closed||!publishDirty)return;publishDirty=false;publishing=true;const snap=snapshot(),g=snap.generation;const done=()=>{publishing=false;if(publishDirty&&!closed)publish()};try{const r=onStatus(snap,{isCurrent:()=>!closed&&generation===g});if(r&&typeof r.then==='function'){Promise.resolve(r).then(done,done)}else done()}catch{done()}},0)}
 const set=x=>{state={...state,...x};publish()};
 function current(run){checkAbort(run.signal);assert(active===run&&run.generation===generation&&!closed,'Stale C/T/L scheduler generation')}
 function pressureCheck(run){current(run);if(!pressure.allows(finishRequested))throw PAUSED}
 async function op(run,name,fn,{continuation=false}={}){current(run);if(!continuation)pressureCheck(run);assert(activeCOperations===0,'Scheduler C credit violated');activeCOperations++;maxCOperations=Math.max(maxCOperations,activeCOperations);set({operation:name});try{const result=await fn();current(run);return result}finally{activeCOperations--;if(active===run&&run.generation===generation)set({operation:null})}}
 function observeRaw(r){assert(r&&I(r.verifiedFrames)&&r.verifiedFrames>=state.raw.verifiedFrames&&hash(r.root)&&['open','complete','interrupted'].includes(r.state)&&r.unknownTail===(r.state!=='complete'),'Raw verified watermark regression or invalid state');
  if(state.raw.state!=='unknown'&&state.raw.state!=='open')assert(r.state===state.raw.state&&r.root===state.raw.root&&r.verifiedFrames===state.raw.verifiedFrames,'Raw sealed prefix changed');
  if(r.verifiedFrames===state.raw.verifiedFrames&&state.raw.root!==null&&r.state===state.raw.state)assert(r.root===state.raw.root,'Same raw prefix changed root');
  set({raw:{verifiedFrames:r.verifiedFrames,root:r.root,state:r.state,knownGap:clone(r.knownGap??null),unknownTail:r.unknownTail}})}
 function observeC(m){const rate=m?.rawOrigin?.sampleRate;assert(I(rate)&&rate>0&&(state.sampleRate===null||state.sampleRate===rate)&&m.rawOrigin.sessionId===sessionId&&m.rawOrigin.epoch===epoch&&I(m.count)&&m.count>=state.C.count&&m.analyzedThroughFrame===m.count*rate&&m.analyzedThroughFrame<=state.raw.verifiedFrames&&hash(m.root),'C verified watermark regression or scope mismatch');
  if(m.count===state.C.count&&state.C.root!==null)assert(m.root===state.C.root,'Same C prefix changed root');set({sampleRate:rate,C:{count:m.count,throughFrame:m.analyzedThroughFrame,root:m.root}})}
 function observeBlocks(s){assert(s?.compactRows===state.C.count&&s.compactRoot===state.C.root&&s.geometryAdmitted===false,'T/L scan pin differs from C acknowledged head');observeRaw({verifiedFrames:s.verifiedRawFrames,root:s.rawRoot,state:s.rawState,knownGap:s.knownGap,unknownTail:s.unknownTail});
  const next={};for(const [key,scale] of [['T',5],['L',30]]){const v=s[key],old=state[key];assert(v&&I(v.count)&&v.count>=old.count&&v.count===Math.floor(state.C.count/scale)&&v.throughFrame===v.count*scale*state.sampleRate&&hash(v.root),'T/L verified watermark regression or unaligned');if(v.count===old.count&&old.root!==null)assert(v.root===old.root,'Same T/L prefix changed root');next[key]={count:v.count,throughFrame:v.throughFrame,root:v.root}}set(next)}
 async function scan(run){const a=await op(run,'scan-T/L',()=>blockStore.scan(sessionId,epoch,{signal:run.signal,onProgress:()=>{pressureCheck(run)}}));scans++;observeBlocks(a.state);return a}
 function needsBlocks(){return state.T.count<Math.floor(state.C.count/5)||state.L.count<Math.floor(state.C.count/30)||state.T.root===null||state.L.root===null}
 async function cycle(run){
  pressureCheck(run);if(!run.seeded){const cold=await op(run,'cold-seed',()=>compactStore.verify(sessionId,epoch,{signal:run.signal}));observeRaw(cold.verifiedRawReceipt);observeC(cold.meta);run.head=cold.meta;run.seeded=true;await scan(run)}
  const pin=await op(run,'pin-raw',()=>compactStore.prepareHot(sessionId,epoch,{signal:run.signal}));observeRaw(pin.report);pressureCheck(run);const fixed=pin.snapshot,rate=fixed.sampleRate;
  if(run.head.analyzedThroughFrame<Math.floor(fixed.committedFrames/rate)*rate){
   await readLiveWindows(journal,{snapshot:fixed,fromFrame:run.head.analyzedThroughFrame,signal:run.signal,onWindow:async window=>{
    pressureCheck(run);assert(window.startFrame===run.head.analyzedThroughFrame&&window.endFrame<=pin.report.verifiedFrames,'C window outside fixed admitted prefix');
    set({operation:'worker-C'});workerRequests++;const row=await run.worker.analyze(window,{signal:run.signal});current(run);set({operation:null});
    const ack=await op(run,'append-C',()=>compactStore.appendHot(expectedCompactToken(run.head),row,{admission:pin.admission,signal:run.signal}),{continuation:true});
    assert(!ack.replayed&&ack.meta.count===run.head.count+1&&ack.record.previousRoot===run.head.root&&ack.record.receipt.root===pin.report.root&&ack.record.receipt.verifiedFrames===pin.report.verifiedFrames,'Unexpected C durable ACK');run.head=ack.meta;observeC(run.head);
    pressureCheck(run);if(needsBlocks())await scan(run);
    // Give capture-related callbacks and input events a scheduling turn;
    // never await a display callback, recording ACK or user action.
    await yieldTask();current(run);
   }})
  }
  if(needsBlocks())await scan(run);
  if(finishRequested&&state.raw.state!=='open'&&state.C.count===Math.floor(state.raw.verifiedFrames/state.sampleRate)){
   // Final exact sealed proof may have been observed by a T/L scan during
   // an older C pin. Explicit terminal scan revalidates final clocks/gap.
   await scan(run);current(run);set({phase:'complete',operation:null});run.worker.close();run.done=true;pending=false;return;
  }
  const behind=state.C.count<Math.floor(state.raw.verifiedFrames/state.sampleRate);if(behind)pending=true;set({phase:finishRequested?(state.raw.state==='open'?'awaiting-seal':'draining'):'running',operation:null});
 }
 function schedule(){if(closed||scheduled||pumping||!active||active.done||active.signal.aborted||!pressure.allows(finishRequested))return;scheduled=true;queueMicrotask(()=>{scheduled=false;if(!active||active.done||active.signal.aborted||closed||!pressure.allows(finishRequested))return;const run=active;pumping=(async()=>{try{while(pending&&!run.done){current(run);pending=false;pumps++;await cycle(run)}}catch(e){if(active===run&&e===PAUSED){pending=true;set({phase:'pressure-held',operation:null})}else if(active===run){compactStore.invalidateHot();run.worker.close();run.done=true;pending=false;if(run.signal.aborted)set({phase:'cancelled',operation:null});else set({phase:'failed',operation:null,error:String(e?.message??e)})}}finally{pumping=null;if(active===run&&pending&&!run.done)schedule()}})()})}
 // Untrusted hints are a pulse, not raw authority. No Promise, PCM, metadata
 // objects or queue retained; a burst coalesces into one next cycle.
 function hintDurable(hint={}){if(closed||!active||active.done||active.signal.aborted||hint.sessionId!==sessionId||hint.epoch!==epoch||hint.generation!==generation)return false;hints++;if(pending)coalesced++;pending=true;schedule();publish();return true}
 function observeCapture(s,expectedGeneration){if(closed||!active||active.done||expectedGeneration!==generation)return false;const accepted=pressure.observe(s);if(!accepted)return false;if(pressure.allows(finishRequested)){pending=true;schedule()}else if(!pumping)set({phase:'pressure-held'});publish();return true}
 function begin(){assert(!closed&&!pumping&&!scheduled&&(!active||active.done),'Prior scheduler generation has not settled');const controller=new AbortController(),run={generation:++generation,controller,signal:controller.signal,seeded:false,done:false,worker:null,head:null};
  active=run;finishRequested=false;pending=true;set({generation,phase:pressure.allows(finishRequested)?'running':'pressure-held',operation:null,error:null});try{run.worker=createAnalyzer({generation:run.generation,isCurrent:()=>active===run&&!run.signal.aborted&&!run.done});assert(run.worker?.analyze&&run.worker?.close,'Analyzer factory invalid')}catch(e){run.done=true;pending=false;compactStore.invalidateHot();set({phase:'failed',error:String(e?.message??e)});return generation}schedule();return generation}
 function start(){assert(!active,'Initial scheduler already started; explicit reseed required');return begin()}
 function reseed(){assert(active?.done&&['failed','cancelled'].includes(state.phase),'Reseed only failed/cancelled settled generation');return begin()}
 function finish(expectedGeneration){if(closed||!active||active.done||expectedGeneration!==generation)return false;finishRequested=true;pending=true;schedule();publish();return true}
 function cancel(expectedGeneration){if(!active||active.done||expectedGeneration!==generation)return false;const run=active;pending=false;run.controller.abort();compactStore.invalidateHot();run.worker.close();if(!pumping){run.done=true;set({phase:'cancelled',operation:null})}return true}
 async function settled(){while(scheduled||pumping){if(pumping)await pumping;else await yieldDefault()}return snapshot()}
 async function close(){if(closed)return;cancel(generation);await settled();closed=true;if(publishTimer!==null){clearTimeout(publishTimer);publishTimer=null}}
 return Object.freeze({start,reseed,hintDurable,observeCapture,finish,cancel,settled,close,state:snapshot});
}
