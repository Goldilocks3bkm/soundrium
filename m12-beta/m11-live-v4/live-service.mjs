// Separate M11 v4 capture page. Existing R10/v2/v3 code remains untouched.
// Browser access happens only through explicit callers; no auto permission.
import {createLiveCapture} from './capture-controller.mjs';
import {createLiveCompactCaptureSession} from '../m10-live-compact-session-research.mjs';
import {admissiblePacket} from './compact-preview.mjs';
import {createLiveJournalClient} from '../m10-live-journal-client.mjs';
import {expectedToken} from '../m10-live-journal.mjs';
import {admitLongDuration} from './admission.mjs';
import {openExistingJournalResolver} from './existing-journal.mjs';
import {createSealedReference} from './sealed-reference.mjs';
import {equal} from './m11-g1-storage-bridge-research/manifest.mjs';
export const RAW_JOURNAL_DB='soundrium-m11-live-raw-v5';
export const C_JOURNAL_DB='soundrium-m11-live-compact-c-v5',TL_JOURNAL_DB='soundrium-m11-live-compact-tl-v5';
export const CAPTURE_LOCK='soundrium-m10-live-capture-v1'; // shares R10 capture exclusion
const need=(c,m)=>{if(!c)throw Error(m)},safe=(f,...a)=>{try{f(...a)}catch{}};
export async function acquireLiveLease(locks){
 need(locks?.request,'別タブの録音排他を確認できません。');
 let unlock,resolveGrant,rejectGrant,released=false;const held=new Promise(r=>unlock=r),grant=new Promise((a,b)=>{resolveGrant=a;rejectGrant=b});
 let task;try{task=locks.request(CAPTURE_LOCK,{mode:'exclusive',ifAvailable:true},lock=>{
  if(!lock){resolveGrant(null);return;}
  resolveGrant({get held(){return !released},release(){if(!released){released=true;unlock();}},done:()=>Promise.resolve(task)});
  return held;
 });Promise.resolve(task).catch(rejectGrant);}catch(e){rejectGrant(e);}
 const lease=await grant;need(lease,'別の録音・長時間保存処理が使用中です。');return lease;
}
export async function withLiveLease(locks,fn){const lease=await acquireLiveLease(locks);try{return await fn(lease)}finally{lease.release();await lease.done();}}
export async function existingResolver(factory,keyRange){
 need(factory&&typeof factory.databases==='function','録音台帳の有無を安全に確認できません。');
 const list=await factory.databases();if(!list.some(x=>x.name===RAW_JOURNAL_DB))return null;
 return openExistingJournalResolver({indexedDB:factory,keyRange,name:RAW_JOURNAL_DB});
}
export async function scanEpochs(resolver,{maxSessions=4096,maxEpochs=8192}={}){
 if(!resolver)return {sessions:[],epochs:[],open:[]};
 let after=null,sessions=[],epochs=[],open=[];
 do{const p=await resolver.listSessions({after,limit:32});need(Array.isArray(p.sessions)&&sessions.length+p.sessions.length<=maxSessions,'録音台帳が大きすぎます。照合保留。');
  for(const s of p.sessions){sessions.push(s);let eafter=null,active=[];
   do{const ep=await resolver.listEpochs(s.sessionId,{after:eafter,limit:32});need(Array.isArray(ep.epochs)&&epochs.length+ep.epochs.length<=maxEpochs,'録音台帳が大きすぎます。照合保留。');
    for(const e of ep.epochs){epochs.push(e);if(e.state==='open'){active.push(e);open.push(e);}}if(ep.nextCursor!==null)need(ep.nextCursor!==eafter,'録音台帳カーソルが変わりました。');eafter=ep.nextCursor;
   }while(eafter!==null);
   need(active.length===(s.activeEpoch?1:0)&&(!s.activeEpoch||active[0].epoch===s.activeEpoch),'未確定録音の台帳が一致しません。');
  }if(p.nextCursor!==null)need(p.nextCursor!==after,'録音台帳カーソルが変わりました。');after=p.nextCursor;
 }while(after!==null);
 return {sessions,epochs,open};
}
export const displayEpoch=m=>({sessionId:m.sessionId,epoch:m.epoch,state:m.state,root:m.root,revision:m.revision,frames:m.committedFrames,seconds:m.committedFrames/m.sampleRate,sampleRate:m.sampleRate,channels:m.channels,unknownTail:m.state!=='complete',reason:m.seal?.reason??null,firstContextFrame:m.firstContextFrame,endContextFrame:m.contextWatermark});
export function planLongCapture(selection,{estimate=null,worldCount=0,displayLimit=7200}={}){
 const available=estimate&&Number.isFinite(estimate.quota)&&Number.isFinite(estimate.usage)?Math.max(0,estimate.quota-estimate.usage):null;
 const reserve=Math.ceil(selection.seconds*51_000)+4*1024*1024;
 const plan=admitLongDuration({...selection,availableBytes:null,analysisReserveBytes:reserve});
 return {...plan,availableBytes:available,estimateState:available===null?'unknown':available>=plan.rawBytes+reserve?'advisory-fit':'advisory-low',analysisReserveBytes:reserve,worldCount,worldRemaining:Math.max(0,displayLimit-worldCount),fullDurationFitsWorld:worldCount+selection.seconds<=displayLimit,displayLimit};
}
/** Explicit closure of a recovered open prefix, under the same capture lock.
 * Never invents a completion or D reference. Lost receipt remains held. */
export async function reconcileOpenPrefix({factory,keyRange,locks,sessionId,epoch,expectedRoot,writerFactory=()=>createLiveJournalClient({name:RAW_JOURNAL_DB})}){
 return withLiveLease(locks,async()=>{
  const ro=await existingResolver(factory,keyRange);need(ro,'録音台帳がありません。');let writer;
  try{const snapshot=await ro.metadata(sessionId,epoch);need(snapshot?.state==='open'&&snapshot.root===expectedRoot,'未確定録音の版が変わりました。');
   const proof=await ro.verify(sessionId,epoch,{snapshot});need(proof.state==='open'&&proof.root===snapshot.root&&proof.verifiedFrames===snapshot.committedFrames,'保全範囲を照合できません。');
   need(equal(snapshot,await ro.metadata(sessionId,epoch)),'録音台帳が変わりました。');writer=await writerFactory();
   const r=await writer.seal(expectedToken(snapshot),{kind:'interrupted',reason:'recovered-after-crash',at:Date.now()});
   const current=await ro.metadata(sessionId,epoch);need(current&&equal(current,r.meta)&&current.state==='interrupted'&&current.seal.previousRoot===snapshot.root,'終了照合が未確定です。');
   return displayEpoch(current);
  }finally{await writer?.close?.().catch(()=>{});await ro.close?.();}
 });
}
export async function verifySealedEpoch(resolver,sessionId,epoch,expectedRoot,opts={}){
 const snapshot=await resolver.metadata(sessionId,epoch);need(snapshot?.state==='complete'&&snapshot.root===expectedRoot,'完全な録音の確定を確認できません。');
 const reference=await createSealedReference(resolver,sessionId,epoch,{...opts,onVerifyProgress:p=>opts.onProgress?.({stage:'verify-origin',done:p.verifiedRecords,total:p.totalRecords}),onPart:p=>opts.onProgress?.({stage:'hash-origin',done:p.end,total:56+snapshot.committedFrames*snapshot.channels*4})});need(reference.sealRoot===expectedRoot,'確定録音の版が変わりました。');return reference;
}
/** Capture gateway owns the common foreground lease from Prepare through
 * actual context closure. Unknown receipt/closure keeps the lease until reload.
 * Heavy world/epoch reads are done only before capture; no live D adoption. */
export function createCaptureGateway({env=globalThis,readWorldSnapshot,scanExisting,createCapture=createLiveCapture,createCompactSession=createLiveCompactCaptureSession,onState=()=>{},onResult=()=>{},onAvailability=()=>{},onCompact=()=>{}}={}){
 let lease=null,controller=null,phase='idle',plan=null,result=null,selection=null,preparedWorld=null,busy=false,compact=null,compactState=null,compactSettling=false;
 const send=(extra={})=>safe(onState,{phase,plan,result,leaseHeld:!!lease?.held,...extra});
 function release(){const last=lease;lease=null;last?.release();}
 function maybeRelease(){if(result&&result.status!=='recovery-needed'&&controller?.canStart&&!compactSettling){release();send();}}
 function publishCompact(s){
  if(!s)return;const packet=admissiblePacket(s.previewPacket,s);compactState={...s,previewPacket:packet};safe(onCompact,compactState);
 }
 function settleCompact(r){
  if(!compact)return;compactSettling=true;const run=compact;
  Promise.resolve().then(()=>run.settle(r)).then(s=>{if(compact===run)publishCompact(s)},e=>{if(compact===run)publishCompact({...compactState,phase:'failed',error:String(e.message??e),previewPacket:null})}).finally(()=>{if(compact===run){compactSettling=false;maybeRelease();send();}});
 }
 function cancelObservation(){if(!compact)return false;const ok=compact.cancel();if(ok){publishCompact(compact.state());}return ok;}
 async function prepare(choice){
  need(!busy&&!lease&&!['recording','starting','stopping','draining','recovery-needed'].includes(phase),'前の処理が終了していません。');
  need(env.isSecureContext===true&&env.document?.hidden===false,'安全な前景画面が必要です。');
  busy=true;phase='preparing';result=null;send();
  try{
   lease=await acquireLiveLease(env.navigator?.locks);const old=await scanExisting();need(old.open.length===0,'未確定録音があります。先に照合してください。');
   preparedWorld=await readWorldSnapshot();need(!preparedWorld.pending,'前の世界保存が未確定です。先に復旧してください。');
   let estimate=null;try{estimate=await env.navigator?.storage?.estimate?.()}catch{}
   plan=planLongCapture(choice,{estimate,worldCount:preparedWorld.count,displayLimit:choice.displayLimit??7200});selection={...choice,availableBytes:null,analysisReserveBytes:plan.analysisReserveBytes};
   if(compact){await compact.dispose();compact=null;compactState=null;compactSettling=false;}publishCompact({phase:choice.compactObservation===true?'waiting-ack':'disabled',geometryAdmitted:false,officialWorldAdmitted:false});if(controller)await controller.dispose();controller=createCapture({env,
    onState:s=>{if(s.actualPlan&&plan){const p=s.actualPlan;plan={...plan,...p,estimateState:plan.availableBytes===null?'unknown':plan.availableBytes>=p.rawBytes+plan.analysisReserveBytes?'advisory-fit':'advisory-low',actualFormat:true};}try{compact?.notifyCaptureState(s)}catch{}if(['requesting','recording','stopping','draining'].includes(s.status))phase=s.status==='requesting'?'starting':s.status;send({capture:s});},
    onDurable:e=>{try{compact?.notifyDurable(e)}catch{}},
    onResult:r=>{result=r;phase=r.status;settleCompact(r);send({capture:r});safe(onResult,r);maybeRelease();},
    onAvailability:a=>{safe(onAvailability,a);maybeRelease();},
   });
   need(await controller.prepare(),'録音の保全先を準備できません。');need(controller.canStart,'録音の開始条件を確認できません。');
   phase='prepared';send();return plan;
  }catch(e){release();phase='held';send({error:String(e.message??e)});throw e;}
  finally{busy=false}
 }
 function start(){
  need(phase==='prepared'&&lease?.held&&controller?.canStart&&selection,'先に録音準備をしてください。');
  need(env.isSecureContext===true&&env.document?.hidden===false&&env.navigator?.userActivation?.isActive===true,'開始ボタンを前景で明示操作してください。');
  const ids={sessionId:'m11v4-'+env.crypto.randomUUID().replace(/-/g,''),epoch:'epoch-'+env.crypto.randomUUID().replace(/-/g,'')};
  if(selection.compactObservation===true){
   try{let run;run=createCompactSession({...ids,env,workerURL:new URL('./compact-session-worker.mjs',import.meta.url),names:{raw:RAW_JOURNAL_DB,C:C_JOURNAL_DB,TL:TL_JOURNAL_DB,preview:selection.previewPacket===true},onStatus:s=>{if(compact===run&&s.sessionId===ids.sessionId&&s.epoch===ids.epoch)publishCompact(s)}});compact=run;publishCompact(compact.state());}
   catch(e){publishCompact({phase:'failed',error:String(e.message??e),geometryAdmitted:false,officialWorldAdmitted:false});}
  }
  phase='starting';send();const longFence={secure:true,foreground:true,gesture:true,lockOwned:true,storageReady:true,oldMutationPending:false,closing:false,receiptUnknown:false};
  // No await before the real controller begins its own user-activation stack.
  const p=controller.start({...ids,longSelection:selection,longFence});
  return Promise.resolve(p).then(ok=>{if(!ok&&!result){cancelObservation();phase='held';release();send({error:'録音開始を確認できません。'});}return ok;},e=>{if(!result){cancelObservation();phase='held';release();send({error:String(e.message??e)});}throw e;});
 }
 function stop(){need(controller&&['starting','recording'].includes(phase),'録音中ではありません。');return controller.stop();}
 async function cancelPrepare(){need(phase==='prepared'||phase==='held','録音中は停止操作を使用してください。');if(controller)await controller.dispose();release();phase='idle';send();}
 return {prepare,start,stop,cancelPrepare,cancelObservation,get compactState(){return compactState},get hasCompact(){return !!compact},get compactSettling(){return compactSettling},get phase(){return phase},get leaseHeld(){return !!lease?.held},get result(){return result},get plan(){return plan}};
}
