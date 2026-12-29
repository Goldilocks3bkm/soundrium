// Main-thread bridge: one current epoch/nonce, one control batch + dirty latest
// hint, at most two ordered publicState samples. No raw writes, device access,
// authority or PCM transport. Worker owns C/TL and pressure scheduler.
import {expectedToken} from './m10-live-journal.mjs';
export const COMPACT_SESSION_PROTOCOL='soundrium.compact-session-research.v1';
const I=Number.isSafeInteger,id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),clone=structuredClone;
const allowed=['requesting','recording','stopping','draining','complete','interrupted','recovery-needed','storage-unavailable','error'];
const pulseFields=['sessionId','epoch','status','sampleRate','channels','receivedFrames','durableFrames','storagePendingBlocks','journalState','receiptUncertain'];
const terminal=s=>['complete','failed','cancelled','recovery-needed','no-epoch'].includes(s?.phase);
const safe=(f,...a)=>{try{f(...a)}catch{}};
function actualDurable(e,s,ep){try{const m=e?.meta,r=e?.receipt;expectedToken(m);return m.sessionId===s&&m.epoch===ep&&m.state==='open'&&m.committedFrames>0&&r?.sessionId===s&&r.epoch===ep&&r.seq===m.nextSeq-1&&r.root===m.root&&r.startFrame===r.seq*m.blockFrames&&r.endFrame===m.committedFrames&&r.contextStart===m.firstContextFrame+r.startFrame&&r.contextEnd===m.contextWatermark&&hash(r.pcmSha256)&&e.durableFrames===m.committedFrames}catch{return false}}
function confirmedResult(r,s,ep){try{const m=r.meta;expectedToken(m);return r.sessionId===s&&r.epoch===ep&&['complete','interrupted'].includes(r.status)&&r.journalState===r.status&&r.receiptUncertain===false&&m.sessionId===s&&m.epoch===ep&&m.state===r.status&&m.committedFrames===r.durableFrames}catch{return false}}
function carryState(s){return Object.fromEntries(pulseFields.filter(k=>s[k]!==undefined).map(k=>[k,s[k]]))}
// Keep any high/stop/unknown sample even if a later low ACK coalesces before
// the worker control channel drains. No earlier low sample can clear a high.
function urgent(s){return s.status!=='recording'||!I(s.sampleRate)||s.sampleRate<=0||!I(s.receivedFrames)||!I(s.durableFrames)||!I(s.storagePendingBlocks)||s.storagePendingBlocks>=2||(s.receivedFrames-s.durableFrames)/s.sampleRate>=.40}
export function createLiveCompactCaptureSession({sessionId,epoch,env=globalThis,WorkerClass=env.Worker,workerURL=new URL('./m10-live-compact-session-worker-research.mjs',import.meta.url),names,onStatus=()=>{},timeoutMs=30000}={}){
 if(!id(sessionId)||!id(epoch)||typeof onStatus!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw Error('Invalid compact session identity');
 const owner='compact-'+env.crypto.randomUUID().replace(/-/g,''),postTimer=env.setTimeout?.bind(env)??setTimeout,clearTimer=env.clearTimeout?.bind(env)??clearTimeout;
 let worker=null,starting=false,ready=false,disposed=false,failed=false,startedByAck=false,generation=0,controlSeq=0,inFlight=null,statusSeq=0,timer=null,flushTimer=null,displayTimer=null,displayBusy=false,displayDirty=false,dirtyHint=false,latest=null,worst=null,finishRequested=false,cancelRequested=false,settleWaiters=[],lastHintRev=-1,receivedTerminal=false;
 let state={version:COMPACT_SESSION_PROTOCOL,sessionId,epoch,generation:0,phase:'waiting-ack',operation:null,raw:null,C:null,T:null,L:null,geometryAdmitted:false,officialWorldAdmitted:false,error:null};
 const copy=()=>clone(state);
 function publish(){displayDirty=true;if(disposed||displayTimer!==null||displayBusy)return;displayTimer=postTimer(()=>{displayTimer=null;if(disposed||!displayDirty)return;displayDirty=false;displayBusy=true;const g=generation,done=()=>{displayBusy=false;if(displayDirty&&!disposed)publish()};try{const r=onStatus(copy(),{isCurrent:()=>!disposed&&generation===g});if(r&&typeof r.then==='function')Promise.resolve(r).then(done,done);else done()}catch{done()}},0)}
 function set(x){state={...state,...x};publish();if(terminal(state)){for(const r of settleWaiters.splice(0))r(copy())}}
 function clearDeadline(){if(timer!==null){clearTimer(timer);timer=null}}
 function deadline(label){clearDeadline();timer=postTimer(()=>fail('解析側応答なし: '+label),timeoutMs)}
 function stopWorker(){clearDeadline();if(flushTimer!==null){clearTimer(flushTimer);flushTimer=null}if(worker){try{worker.terminate()}catch{}worker=null}ready=false;starting=false;inFlight=null}
 function fail(error,phase='failed'){if(disposed||failed)return;if(terminal(state)){stopWorker();return}failed=true;stopWorker();set({phase,operation:null,error:String(error??'解析側の異常')});}
 function send(m){if(!worker)throw Error('No compact consumer');worker.postMessage({protocol:COMPACT_SESSION_PROTOCOL,owner,...m})}
 function validStatus(s){if(!s||s.sessionId!==sessionId||s.epoch!==epoch||s.generation!==generation||s.geometryAdmitted!==false||s.officialWorldAdmitted!==false||!['running','pressure-held','awaiting-seal','draining','complete','cancelled','failed'].includes(s.phase))return false;
  for(const [k,v] of [['raw','verifiedFrames'],['C','throughFrame'],['T','throughFrame'],['L','throughFrame']]){if(!I(s[k]?.[v])||s[k][v]<0||(I(state[k]?.[v])&&s[k][v]<state[k][v]))return false}return true}
 function onMessage({data:m}){if(disposed||failed||!worker)return;try{
  if(m?.protocol!==COMPACT_SESSION_PROTOCOL||m.owner!==owner)throw Error('解析世代が不一致');
  if(m.kind==='failed'){fail(m.error);return}
  if(m.kind==='ready'){if(!starting||ready||!I(m.generation)||m.generation<1||m.workerScope!=='DedicatedWorkerGlobalScope')throw Error('解析Worker初期化応答が不正');clearDeadline();starting=false;ready=true;generation=m.generation;set({generation,phase:'running',workerScope:m.workerScope});schedule();return}
  if(m.kind==='control-ack'){if(!inFlight||m.seq!==inFlight)throw Error('解析通知応答が不正');if(!terminal(state))clearDeadline();inFlight=null;schedule();return}
  if(m.kind==='status'){if(!ready||m.seq!==statusSeq+1||!validStatus(m.state))throw Error('解析時計が不正');statusSeq=m.seq;send({kind:'status-ack',seq:m.seq});set(clone(m.state));if(terminal(m.state)){// No more control pulses after terminal consumer state.
    dirtyHint=false;latest=worst=null;finishRequested=cancelRequested=false;send({kind:'dispose'});deadline('close');}return}
  if(m.kind==='disposed'){stopWorker();return}throw Error('未知の解析応答');
 }catch(e){fail(e.message)}}
 function bootstrap(){if(worker||starting||disposed||failed||!startedByAck)return;try{if(typeof WorkerClass!=='function')throw Error('独立解析Workerを利用できません');worker=new WorkerClass(workerURL,{type:'module'});worker.onmessage=onMessage;worker.onerror=()=>fail('独立解析Workerが停止しました');worker.onmessageerror=()=>fail('解析応答を読み取れません');starting=true;set({phase:'initializing'});send({kind:'init',sessionId,epoch,...(names?{names:clone(names)}:{})});deadline('init')}catch(e){fail(e.message)}}
 function schedule(){if(disposed||failed||flushTimer!==null||terminal(state))return;flushTimer=postTimer(()=>{flushTimer=null;if(disposed||failed||terminal(state))return;if(!worker){bootstrap();return}if(!ready||inFlight!==null)return;if(!dirtyHint&&!latest&&!finishRequested&&!cancelRequested)return;
  const pressure=worst&&worst!==latest?[worst,latest].filter(Boolean):latest?[latest]:[];latest=worst=null;const hint=dirtyHint,finish=finishRequested,cancel=cancelRequested;dirtyHint=finishRequested=cancelRequested=false;
  try{inFlight=++controlSeq;send({kind:'pulse',seq:inFlight,generation,hint,finish,cancel,pressure});deadline('control')}catch(e){fail(e.message)}
 },0)}
 function stageCaptureState(s,terminalSample=false){if(disposed||failed||terminal(state)||receivedTerminal&&!terminalSample||s?.sessionId!==sessionId||s?.epoch!==epoch||!allowed.includes(s.status))return false;const v=carryState(s);latest=v;if(urgent(v))worst=v;if(startedByAck)schedule();return true}
 function notifyCaptureState(s){return stageCaptureState(s)}
 function notifyDurable(e){if(disposed||failed||terminal(state)||receivedTerminal||!actualDurable(e,sessionId,epoch)||e.meta.revision<lastHintRev)return false;lastHintRev=e.meta.revision;startedByAck=true;dirtyHint=true;schedule();return true}
 function settle(result){if(disposed||terminal(state))return Promise.resolve(copy());if(result?.sessionId!==sessionId||result?.epoch!==epoch)return Promise.resolve(copy());receivedTerminal=true;
  if(result.journalState==='no-epoch'&&!result.receiptUncertain){stopWorker();set({phase:'no-epoch',error:'録音の確定区間はありません。'});return Promise.resolve(copy())}
  if(!confirmedResult(result,sessionId,epoch)){fail('原音の保存境界を先に照合してください','recovery-needed');return Promise.resolve(copy())}
  if(!startedByAck){set({phase:'no-epoch',error:'確定録音のACKなし。保存確認から照合してください。'});return Promise.resolve(copy())}
  // Capture conclude clears its queue immediately after making result. The
  // result may describe unconfirmed discarded pending blocks; for scheduling
  // only, terminal post-conclude backlog is zero, preserving received/durable.
  stageCaptureState({...result,storagePendingBlocks:0},true);dirtyHint=true;finishRequested=true;schedule();return new Promise(resolve=>settleWaiters.push(resolve))}
 function cancel(){if(disposed||terminal(state))return false;receivedTerminal=true;stopWorker();set({phase:'cancelled',operation:null,error:'解析のみ保留。保全済み区間は保持し、再開前に照合します。'});return true}
 async function dispose(){if(disposed)return;cancel();disposed=true;stopWorker();if(displayTimer!==null){clearTimer(displayTimer);displayTimer=null}for(const r of settleWaiters.splice(0))r(copy())}
 return Object.freeze({notifyCaptureState,notifyDurable,settle,cancel,dispose,state:copy});
}
