// Experimental G2 live mic adapter. Not connected to existing project or UI.
// Worker/IDB initialization is separate from explicit, user-gesture start.
// Captures native AudioContext PCM, not an unprocessed hardware clock or SPL.
import {CAPTURE_CONSTRAINTS,captureTrackSettings} from '../source-provenance.mjs';
import {MAX_EPOCH_SECONDS,MAX_EPOCH_BYTES,expectedToken} from '../m10-live-journal.mjs';
import {createLiveJournalClient} from '../m10-live-journal-client.mjs';
import {CAPTURE_CREDITS,G4_RAW_LIMIT,HEADER_BYTES,admitLongDuration,verifyLongBegin,canRequestLong,expectedLongLeaf,verifyLongLeaf} from './admission.mjs';
const validID=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const natural=n=>Number.isSafeInteger(n)&&n>0;
const nonneg=n=>Number.isSafeInteger(n)&&n>=0;
const WORKLET_INTERRUPTS=new Set(['known-gap','order-error','channel-change','input-lost','invalid-sample','backpressure']);
const mappedReason=r=>r==='input-lost'?'timeout':r==='invalid-sample'?'processor-error':r;
const assert=(x,m)=>{if(!x)throw Error(m);};
const publicState=s=>({
 sessionId:s.sessionId,epoch:s.epoch,sampleRate:s.rate??null,channels:s.channels??null,firstContextFrame:s.firstFrame??null,
 receivedFrames:s.received,durableFrames:s.durable,workletFrozenFrames:s.halt?.frames??null,
 receivedSeconds:s.rate?s.received/s.rate:0,durableSeconds:s.rate?s.durable/s.rate:0,
 storagePendingBlocks:s.queue.length+(s.active?1:0),creditLimit:s.credits,
 pendingSeconds:s.rate?Math.max(0,s.received-s.durable)/s.rate:0,
 wakeLock:s.wakeState,
 knownGapSeconds:s.rate&&s.halt?.gapStart!=null&&s.halt?.gapEnd!=null?(s.halt.gapEnd-s.halt.gapStart)/s.rate:null,
 receivedContextEnd:s.firstFrame==null?null:s.firstFrame+s.received,durableContextEnd:s.firstFrame==null?null:s.firstFrame+s.durable,
 meta:s.meta?structuredClone(s.meta):null,actualTrackSettings:{...s.settings},
 actualPlan:s.actualPlan?{...s.actualPlan}:null,
 basis:'Web Audio context PCM; received != transaction-confirmed; no physical storage guarantee'
});
export function createLiveCapture({env=globalThis,journalFactory=()=>createLiveJournalClient({name:'soundrium-m11-live-raw-v5'}),onState=()=>{},onDurable=()=>{},onResult=()=>{},onAvailability=()=>{},
 workletURL=new URL('./capture-worklet.mjs',import.meta.url),inputTimeoutMs=3500,stopTimeoutMs=12000,closeTimeoutMs=8000}={}){
 const doc=env.document,nav=env.navigator;
 let session=null,journal=null,initializing=null,disposed=false,phase='idle',closing=null,closeIssue=null,last=null,capacity=null,estimating=null;
 const safe=(f,v)=>{try{f(v)}catch{}};
 const notify=(status,s=session,extra={})=>{phase=status;safe(onState,{status,...(s?publicState(s):{}),capacityEstimate:capacity?{...capacity}:null,...extra});};
 const canStart=()=>!disposed&&!session&&!closing&&!!journal&&!journal.closed&&last?.status!=='recovery-needed';
 const available=()=>safe(onAvailability,{canStart:canStart(),closeIssue,capacityEstimate:capacity?{...capacity}:null});
 const now=()=>env.Date?.now?.()??Date.now();
 const current=s=>session===s&&!s.finished;
 const stopTracks=stream=>{for(const t of stream?.getTracks?.()??[])try{t.stop()}catch{}};
 const listen=(s,t,name,f)=>{if(!t?.addEventListener)return;t.addEventListener(name,f);s.off.push(()=>t.removeEventListener(name,f));};
 function timer(s,ms,reason,message){clearTimeout(s.timer);s.timer=setTimeout(()=>interrupt(s,reason,message),ms);}
 function freezeInput(s){
  if(s.inputFrozen)return;
  s.inputFrozen=true;releaseWake(s);stopTracks(s.stream);
  try{s.source?.disconnect()}catch{}
 }
 function releaseWake(s){
  if(s.wakeState==='released')return;
  if(s.wakeState==='held'||s.wakeState==='requesting')s.wakeState='released';
  const lock=s.wakeLock;s.wakeLock=null;
  if(lock)try{Promise.resolve(lock.release()).catch(()=>{});}catch{}
 }
 async function requestWake(s){
  if(!nav?.wakeLock?.request){s.wakeState='unsupported';return;}
  s.wakeState='requesting';
  try{
   const lock=await nav.wakeLock.request('screen');
   if(!current(s)||s.inputFrozen){await lock.release();return;}
   s.wakeLock=lock;s.wakeState=lock.released?'lost':'held';
   listen(s,lock,'release',()=>{if(current(s)&&!s.inputFrozen){s.wakeState='lost';notify(phase,s);}});
  }catch{if(current(s)&&!s.inputFrozen)s.wakeState='refused';}
  if(current(s)&&!s.inputFrozen)notify(phase,s);
 }
 function closeDevice(s){
  freezeInput(s);clearTimeout(s.timer);
  for(const f of s.off.splice(0))try{f()}catch{}
  try{s.node?.port.close()}catch{}try{s.node?.disconnect()}catch{}try{s.gain?.disconnect()}catch{}
  if(s.ctx&&s.ctx.state!=='closed'&&!s.closeStarted){
   s.closeStarted=true;const token={};closing=token;closeIssue=null;available();
   const settled=()=>{if(closing!==token||s.ctx.state!=='closed')return false;clearTimeout(token.timer);s.ctx.removeEventListener?.('statechange',settled);closing=null;closeIssue=null;available();return true;};
   const stalled=()=>{if(!settled()&&closing===token){closeIssue='前のAudioContextの終了が未確認。ページ再読み込みまで録音を再開しないでください。';available();}};
   s.ctx.addEventListener?.('statechange',settled);token.timer=setTimeout(stalled,closeTimeoutMs);
   let p;try{p=Promise.resolve(s.ctx.close());}catch(e){p=Promise.reject(e);}
   p.then(()=>{if(!settled())stalled();},stalled);
  }
 }
 function conclude(s,status,extra={}){
  if(!current(s))return;
  closeDevice(s);s.finished=true;session=null;
  // Never discard a committed journal here. Unconfirmed buffers can be
  // released only once the result explicitly reports their unconfirmed range.
  const result={status,...publicState(s),...extra,unconfirmedReceivedFrames:Math.max(0,s.received-s.durable)};
  last=result;s.queue.length=0;s.active=null;notify(status,null,result);safe(onResult,result);available();
  if(disposed&&journal){const old=journal;journal=null;Promise.resolve(old.close?.()).catch(()=>{});}
 }
 // Advisory StorageManager estimate; actual transaction ACKs are authoritative.
 async function estimateCapacity({sampleRate=48000,channels=2,maxSeconds=600,maxBytes=512*1024**2}={}){
  const rawBytes=Math.min(Math.floor(sampleRate*maxSeconds)*channels*4,maxBytes);
  assert(natural(sampleRate)&&sampleRate>=8000&&sampleRate<=192000&&[1,2].includes(channels)&&Number.isFinite(maxSeconds)&&maxSeconds>0&&maxSeconds<=MAX_EPOCH_SECONDS&&natural(maxBytes)&&maxBytes<=MAX_EPOCH_BYTES,'Invalid storage estimate inputs');
  if(!estimating)estimating=(async()=>{try{
    const q=await nav?.storage?.estimate?.();
    capacity=q&&Number.isFinite(q.quota)&&Number.isFinite(q.usage)?{quotaBytes:q.quota,usageBytes:q.usage,availableBytes:Math.max(0,q.quota-q.usage),at:now()}:null;
   }catch{capacity=null;}finally{estimating=null;}})();
  await estimating;
  return {rawBytes,availableBytes:capacity?.availableBytes??null,fitsEstimate:capacity?capacity.availableBytes>=rawBytes:null,at:capacity?.at??null,basis:'advisory browser estimate; excludes overhead and is not a persistence guarantee'};
 }
 async function prepare(){
  if(disposed)return false;if(journal&&!journal.closed)return true;if(initializing)return initializing;
  initializing=(async()=>{try{
    journal=await journalFactory();if(disposed){await journal.close?.();journal=null;return false;}
    await estimateCapacity();if(disposed)return false;available();return true;
   }catch(e){journal=null;notify('storage-unavailable',null,{error:e?.message??String(e)});available();return false;}
   finally{initializing=null;}})();
  return initializing;
 }
 // External interruption is never fabricated into a worklet terminal message.
 // Already received complete blocks may drain, partial block is admitted only
 // after its matching terminal receipt. Mic/device is halted before draining.
 function interrupt(s,reason,message){
  if(!current(s)||s.finalizing||s.interrupt)return;
  s.interrupt={reason,message};s.accepting=false;closeDevice(s);
  if(!s.begin){conclude(s,'interrupted',{reason,error:message,unknownTail:true,journalState:'no-epoch'});return;}
  notify('draining',s,{reason,error:message});
  pump(s);
 }
 function failStorage(s,e,stage){
  if(!current(s))return;
  const uncertain=e?.name==='UncertainJournalReceiptError';
  s.storageFailure={stage,reason:e?.name==='QuotaExceededError'?'quota':'storage-error',message:e?.message??String(e),uncertain};
  s.accepting=false;closeDevice(s);
  // If RPC outcome is unknown, never reissue from stale metadata. Preserve
  // the journal for explicit recovery/verification on another handle.
  if(uncertain||journal?.closed){try{if(!journal?.closed)journal?.abort?.();}catch{}journal=null;conclude(s,'recovery-needed',{reason:s.storageFailure.reason,error:s.storageFailure.message,unknownTail:true,journalState:'unknown',receiptUncertain:true});return;}
  // A rejected append with a confirmed abort can seal the last ACKed prefix.
  // No attempt is made to write later queued data after the failed occurrence.
  if(!s.meta){conclude(s,'recovery-needed',{reason:s.storageFailure.reason,error:s.storageFailure.message,unknownTail:true,journalState:'unverified',receiptUncertain:false});return;}
  void finalize(s);
 }
 function validateMeta(s,m,first=false){
  const token=expectedToken(m);
  assert(m.sessionId===s.sessionId&&m.epoch===s.epoch&&m.sampleRate===s.rate&&m.channels===s.channels&&m.firstContextFrame===s.firstFrame&&
    m.blockFrames===s.blockFrames&&m.maxFrames===s.cap&&m.maxBytes===s.maxBytes&&m.state==='open','Journal metadata mismatch');
  if(first)assert(m.committedFrames===0&&m.nextSeq===0,'Epoch does not start empty');
  return token;
 }
 async function pump(s){
  if(!current(s)||s.pumping||s.finalizing)return;
  s.pumping=true;
  try{
   if(!s.meta){
    try{
     s.meta=await journal.startEpoch({sessionId:s.sessionId,epoch:s.epoch,sampleRate:s.rate,channels:s.channels,firstContextFrame:s.firstFrame,
       blockFrames:s.blockFrames,maxFrames:s.cap,maxBytes:s.maxBytes,startedAt:s.startedAt});
     if(!current(s))return;
     validateMeta(s,s.meta,true);
    }catch(e){s.meta=null;failStorage(s,e,'start');return;}
   }
   while(current(s)&&!s.storageFailure&&s.queue.length){
    const c=s.queue[0];
    if(c.terminal&&!s.done){
      // The exact partial is held apart until verified done; on unexpected
      // interruption it remains an explicit unconfirmed received tail.
      if(s.interrupt)s.queue.shift();
      break;
    }
    s.queue.shift();s.active=c;let receiptReturned=false;
    try{
     const tok=expectedToken(s.meta);
     const exactLong=await expectedLongLeaf(s.meta,c);
     const r=await journal.append(tok,{...c,terminalEvidence:c.terminal?'explicit-worklet-finish':null});receiptReturned=true;
     if(!current(s))return;
     const k=r?.receipt,m=r?.meta;
     assert(k&&m&&k.sessionId===s.sessionId&&k.epoch===s.epoch&&k.seq===c.seq&&k.startFrame===c.startFrame&&k.endFrame===c.startFrame+c.frames&&
       k.contextStart===c.contextStart&&k.contextEnd===c.contextEnd&&typeof k.pcmSha256==='string'&&/^[0-9a-f]{64}$/.test(k.pcmSha256)&&k.root===m.root&&m.nextSeq===c.seq+1&&m.committedFrames===k.endFrame,'Invalid journal append receipt');
     verifyLongLeaf(exactLong,k);
     validateMeta(s,m);s.meta=m;s.durable=m.committedFrames;s.active=null;
     safe(onDurable,{receipt:{...k},meta:structuredClone(m),receivedFrames:s.received,durableFrames:s.durable});
     if(!s.lastEstimateAt||now()-s.lastEstimateAt>=15000){s.lastEstimateAt=now();void estimateCapacity({sampleRate:s.rate,channels:s.channels,maxSeconds:s.maxSeconds,maxBytes:s.maxBytes}).catch(()=>{});}
     if(s.accepting)try{s.node.port.postMessage({type:'ack',seq:c.seq});}catch(e){interrupt(s,'order-error','保存確認を録音側に返せません。');}
     notify(s.interrupt||s.done||s.halt?'draining':s.stopping?'stopping':'recording',s);
    }catch(e){s.active=null;if(receiptReturned){const invalid=new Error(e.message??'Invalid receipt');invalid.name='UncertainJournalReceiptError';failStorage(s,invalid,'append-receipt');}else failStorage(s,e,'append');return;}
   }
   if(current(s)&&(s.done||s.interrupt)&&!s.storageFailure)void finalize(s);
  }finally{s.pumping=false;}
 }
 async function finalize(s){
  if(!current(s)||s.finalizing)return;
  s.finalizing=true;s.accepting=false;closeDevice(s);
  const complete=!s.interrupt&&!s.storageFailure&&s.done&&['stopped','limit'].includes(s.done.reason)&&s.durable===s.received&&s.received===s.done.frames;
  const reason=complete?s.done.reason:s.storageFailure?.reason??s.interrupt?.reason??mappedReason(s.done?.interruption??'user-stop-unconfirmed');
  const e={kind:complete?'complete':'interrupted',reason,at:now()};
  if(complete)Object.assign(e,{finalFrameCount:s.durable,doneFirstContextFrame:s.firstFrame,doneEndContextFrame:s.firstFrame+s.durable,doneChannels:s.channels,doneSampleRate:s.rate});
  else if(reason==='known-gap'){
   // Gap coordinates may only refer to the exact committed prefix.
   if(s.done?.gapStart===s.firstFrame+s.durable&&nonneg(s.done?.gapEnd)&&s.done.gapEnd>s.done.gapStart)Object.assign(e,{gapStart:s.done.gapStart,gapEnd:s.done.gapEnd});
   else e.reason='order-error';
  }
  try{
   const r=await journal.seal(expectedToken(s.meta),e);
   if(!current(s))return;
   const m=r?.meta;expectedToken(m);
   assert(m.sessionId===s.sessionId&&m.epoch===s.epoch&&m.committedFrames===s.durable&&m.state===e.kind&&m.seal?.reason===e.reason&&m.seal?.previousRoot===s.meta.root,'Invalid seal receipt');
   s.meta=m;conclude(s,complete?'complete':'interrupted',{reason:e.reason,unknownTail:!complete,journalState:m.state,receiptUncertain:false,error:s.interrupt?.message??s.storageFailure?.message??null});
  }catch(err){
   if(journal?.closed)journal=null;
   conclude(s,'recovery-needed',{reason:e.reason,error:err?.message??String(err),unknownTail:true,journalState:'unverified',receiptUncertain:err?.name==='UncertainJournalReceiptError'});
  }
 }
 function lifecycleCheck(s){
  if(doc?.hidden){interrupt(s,'hidden','画面を離れたため録音を停止しました。');return false;}
  // Intentional freeze (worklet halt) has already stopped tracks; ignore their
  // ensuing events while exact pending terminal data drains.
  if(!s.inputFrozen){
   if(s.track?.muted===true){interrupt(s,'track-muted','マイクが中断されました。');return false;}
   if(s.track?.readyState==='ended'){interrupt(s,'track-ended','マイクが切断されました。');return false;}
  }
  return current(s)&&s.accepting;
 }
 function validEnd(s,m){
  assert(s.begin&&m.firstContextFrame===s.firstFrame&&nonneg(m.frames)&&m.frames>0&&m.frames<=s.cap&&m.endContextFrame===s.firstFrame+m.frames&&
    ['stopped','limit','interrupted'].includes(m.reason)&&
    (m.reason==='stopped'?s.stopping&&m.interruption==null:m.reason==='limit'?m.frames===s.cap&&m.interruption==null:WORKLET_INTERRUPTS.has(m.interruption)),'Invalid terminal evidence');
  if(m.reason==='interrupted'&&m.interruption==='known-gap')assert(m.gapStart===m.endContextFrame&&nonneg(m.gapEnd)&&m.gapEnd>m.gapStart,'Invalid known gap');
  else assert(m.gapStart==null&&m.gapEnd==null,'Unexpected gap');
 }
 function receive(s,m){
  if(!current(s)||!s.accepting||!lifecycleCheck(s))return;
  if(m?.type==='error'){interrupt(s,'processor-error',m.reason??'録音入力未確定');return;}
  if(m?.type==='begin'){
   assert(!s.begin&&!s.halt&&m.sampleRate===s.ctx.sampleRate&&[1,2].includes(m.channels)&&nonneg(m.firstContextFrame)&&
     m.blockFrames===(s.requestBlockFrames??Math.floor(m.sampleRate/4))&&natural(m.blockFrames)&&m.blockFrames<=m.sampleRate&&m.credits===s.credits&&
     m.maxFrames===Math.min(Math.floor(s.maxSeconds*m.sampleRate),Math.floor(s.maxBytes/(4*m.channels)))&&natural(m.maxFrames)&&nonneg(m.firstContextFrame+m.maxFrames),'Invalid worklet begin');
   if(s.longPlan){
    // Actual Worklet channels and AudioContext rate are authoritative; the UI choice is planning only.
    const actual=admitLongDuration({seconds:s.maxSeconds,sampleRate:m.sampleRate,channels:m.channels});
    verifyLongBegin(actual,m);s.actualPlan=actual;s.maxBytes=actual.rawBytes;
   }
   s.begin=true;s.rate=m.sampleRate;s.channels=m.channels;s.firstFrame=m.firstContextFrame;s.blockFrames=m.blockFrames;s.cap=m.maxFrames;s.startedAt=now();void requestWake(s);
   timer(s,inputTimeoutMs,'timeout','録音データの受信が止まりました。');notify('recording',s);void pump(s);return;
  }
  if(m?.type==='halt'){
   assert(!s.halt&&!s.done,'Duplicate halt');validEnd(s,m);assert(m.frames>=s.received,'Halt before received prefix');
   s.halt={reason:m.reason,interruption:m.interruption??null,gapStart:m.gapStart??null,gapEnd:m.gapEnd??null,frames:m.frames,firstContextFrame:m.firstContextFrame,endContextFrame:m.endContextFrame};
   freezeInput(s);timer(s,stopTimeoutMs,'user-stop-unconfirmed','録音終了の確認・保存が間に合いません。');notify('draining',s);return;
  }
  if(m?.type==='done'){
   assert(s.halt&&!s.done,'Missing halt fence');validEnd(s,m);
   for(const k of Object.keys(s.halt))assert((m[k]??null)===(s.halt[k]??null),'Done differs from halt');
   assert(m.sampleRate===s.rate&&m.channels===s.channels&&m.frames===s.received&&m.nextSeq===s.nextSeq,'Done differs from received PCM');
   s.done={...m};s.accepting=false;closeDevice(s);notify('draining',s);void pump(s);return;
  }
  assert(m?.type==='chunk'&&s.begin&&!s.done&&!s.terminalSeen&&m.seq===s.nextSeq&&m.startFrame===s.received&&
   m.startFrame===m.seq*s.blockFrames&&natural(m.frames)&&m.frames<=s.blockFrames&&m.startFrame+m.frames<=s.cap&&
   m.contextStart===s.firstFrame+m.startFrame&&m.contextEnd===m.contextStart+m.frames&&m.channels===s.channels&&m.sampleRate===s.rate&&
   typeof m.terminal==='boolean'&&(m.terminal?s.halt&&m.frames<s.blockFrames:m.frames===s.blockFrames)&&
   (!s.halt||m.startFrame+m.frames<=s.halt.frames)&&m.bytes instanceof ArrayBuffer&&m.bytes.byteLength===m.frames*s.channels*4&&
   s.queue.length+(s.active?1:0)<s.credits,'Invalid PCM transport');
  // Worklet validates each quantum, journal independently validates the exact
  // bytes before commit. Main validates support/size here, avoiding FFT or SHA.
  s.received+=m.frames;s.nextSeq++;s.terminalSeen=m.terminal;
  s.queue.push({seq:m.seq,startFrame:m.startFrame,frames:m.frames,contextStart:m.contextStart,contextEnd:m.contextEnd,channels:m.channels,sampleRate:m.sampleRate,terminal:m.terminal,bytes:m.bytes});
  if(!s.stopping&&!s.halt)timer(s,inputTimeoutMs,'timeout','録音データの受信が止まりました。');
  notify(s.halt?'draining':s.stopping?'stopping':'recording',s);void pump(s);
 }
 async function start({sessionId,epoch,maxSeconds=600,maxBytes=512*1024**2,blockFrames=null,credits=CAPTURE_CREDITS,longSelection=null,longFence=null}={}){
  let longPlan=null;
  if(longSelection!==null){
   try{assert(canRequestLong(longFence??{}),'Long capture requires explicit exclusive foreground admission');longPlan=admitLongDuration({...longSelection,availableBytes:null});maxSeconds=longPlan.seconds;maxBytes=longPlan.rawBytes;blockFrames=longPlan.blockFrames;credits=longPlan.credits;}catch(e){notify('error',null,{error:e.message});return false;}
  }
  if(!canStart())return false;
  if(!env.isSecureContext||doc?.hidden||nav?.userActivation?.isActive===false||!nav?.mediaDevices?.getUserMedia||!(env.AudioContext||env.webkitAudioContext)||!env.AudioWorkletNode){
   notify('error',null,{error:'安全な前景ページで明示的な録音ボタン操作が必要です。'});return false;
  }
  if(!validID(sessionId)||!validID(epoch)||!Number.isFinite(maxSeconds)||maxSeconds<=0||maxSeconds>MAX_EPOCH_SECONDS||
   !natural(maxBytes)||maxBytes>MAX_EPOCH_BYTES||maxBytes<8||!(blockFrames===null||natural(blockFrames)&&blockFrames<=192000)||!natural(credits)||credits>CAPTURE_CREDITS){
   notify('error',null,{error:'録音時間・容量・IDを確認してください。'});return false;
  }
  const s={sessionId,epoch,maxSeconds,maxBytes,longPlan,requestBlockFrames:blockFrames,credits,ctx:null,stream:null,track:null,node:null,source:null,gain:null,off:[],settings:{},queue:[],active:null,
   rate:null,channels:null,firstFrame:null,received:0,durable:0,nextSeq:0,meta:null,begin:false,accepting:true,finished:false,inputFrozen:false,stopping:false,pumping:false,finalizing:false,terminalSeen:false,wakeState:"not-requested",wakeLock:null};
  session=s;notify('requesting',s);available();
  try{
   listen(s,doc,'visibilitychange',()=>{if(doc.hidden)interrupt(s,'hidden','画面が隠れました。');});
   listen(s,env,'pagehide',()=>interrupt(s,'pagehide','ページを離れました。'));
   // A permission dialog or focus switch can blur a visible page. Visibility/pagehide and context/track state remain the safety gates.
   s.ctx=new (env.AudioContext||env.webkitAudioContext)();
   assert(Number.isSafeInteger(s.ctx.sampleRate)&&s.ctx.sampleRate>=8000&&s.ctx.sampleRate<=192000&&
    (longPlan||blockFrames===null||blockFrames<=s.ctx.sampleRate),'未対応のサンプルレートまたはブロックサイズ');
   // Build only a bounded two-channel transport envelope at the exact context rate.
   // The actual begin packet determines the final whole-duration cap before journal creation.
   if(longPlan){
    const rate=s.ctx.sampleRate;blockFrames=Math.floor(rate/4);maxBytes=Math.min(MAX_EPOCH_BYTES,G4_RAW_LIMIT-HEADER_BYTES,0xffffffff-48,maxSeconds*rate*8);
    s.requestBlockFrames=blockFrames;s.maxBytes=maxBytes;
    // If even mono cannot fit, refuse before requesting the device.
    admitLongDuration({seconds:maxSeconds,sampleRate:rate,channels:1});
   }
   // Both calls are still on the start() user-activation stack, before await.
   const resume=Promise.resolve(s.ctx.resume());resume.catch(()=>{});
   const capture=nav.mediaDevices.getUserMedia({video:false,audio:structuredClone(CAPTURE_CONSTRAINTS)});
   timer(s,30000,'timeout','マイクの許可を確認できませんでした。');
   const stream=await capture;
   if(!current(s)||!s.accepting){stopTracks(stream);return false;}
   s.stream=stream;
   if(doc?.hidden){interrupt(s,'hidden','画面を離れました。');return false;}
   const tracks=stream.getAudioTracks();assert(tracks.length===1&&tracks[0].readyState==='live'&&!tracks[0].muted,'マイク入力を確認できません。');
   s.track=tracks[0];s.settings=captureTrackSettings(s.track.getSettings?.()??{});
   listen(s,s.track,'ended',()=>{if(!s.inputFrozen)interrupt(s,'track-ended','マイクが切断されました。');});
   listen(s,s.track,'mute',()=>{if(!s.inputFrozen)interrupt(s,'track-muted','マイクが中断されました。');});
   await resume;if(!current(s)||!lifecycleCheck(s))return false;
   assert(s.ctx.audioWorklet&&s.ctx.state==='running','録音処理を開始できません。');
   await s.ctx.audioWorklet.addModule(workletURL);if(!current(s)||!lifecycleCheck(s))return false;
   assert(s.ctx.state==='running','録音処理が停止しました。');
   s.node=new env.AudioWorkletNode(s.ctx,'soundrium-m11-live-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCountMode:'max',channelInterpretation:'discrete',
     processorOptions:{maxSeconds,maxBytes,blockFrames,credits}});
   s.node.port.onmessage=e=>{try{receive(s,e.data)}catch(err){interrupt(s,'order-error',err.message??'録音データの確認に失敗しました。')}};
   listen(s,s.node,'processorerror',()=>interrupt(s,'processor-error','録音処理が停止しました。'));
   listen(s,s.ctx,'statechange',()=>{if(s.ctx.state!=='running'&&!s.done&&s.accepting)interrupt(s,'context-state','録音処理が中断しました。');});
   s.source=s.ctx.createMediaStreamSource(stream);s.gain=s.ctx.createGain();s.gain.gain.value=0;
   s.source.connect(s.node);s.node.connect(s.gain);s.gain.connect(s.ctx.destination);
   timer(s,inputTimeoutMs,'timeout','安定した録音データがまだ届きません。');notify('recording',s);return true;
  }catch(e){if(current(s))interrupt(s,'user-stop-unconfirmed',e?.name==='NotAllowedError'?'マイク許可がありません。':e?.message??'録音開始失敗');return false;}
 }
 function stop(){
  const s=session;
  if(!s||!current(s)||s.stopping||s.halt||!s.accepting)return false;
  if(!s.node){interrupt(s,'user-stop-unconfirmed','録音を開始する前に停止しました。');return true;}
  if(!lifecycleCheck(s))return false;
  s.stopping=true;notify('stopping',s);timer(s,stopTimeoutMs,'user-stop-unconfirmed','録音の終了確認が間に合いません。');
  try{s.node.port.postMessage({type:'stop'});return true;}catch{interrupt(s,'user-stop-unconfirmed','録音停止を確認できません。');return false;}
 }
 function cancel(){if(session)interrupt(session,'user-stop-unconfirmed','録音を中断しました。');}
 async function dispose(){
  disposed=true;cancel();
  // Active drain owns the journal; do not terminate a pending write from dispose.
  if(!session&&journal){try{await journal.close?.();}catch{}journal=null;}
  available();
 }
 return {prepare,estimateCapacity,start,stop,cancel,dispose,get status(){return phase;},get needsRecovery(){return last?.status==='recovery-needed';},get snapshot(){return session?publicState(session):last?structuredClone(last):null;},
  get canStart(){return canStart();},get closeIssue(){return closeIssue;}};
}
