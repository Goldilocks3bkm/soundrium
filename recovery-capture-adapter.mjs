import {createRecoveryCaptureInput} from './recovery-capture-input.mjs';
import {createJournalStore} from './journal-idb.mjs';
import {expected,prepareExplicitRecovery} from './capture-journal.mjs';
import {makeCapturedWav} from './capture-wav.mjs';
export const MAX_PENDING_BYTES=1024*1024;
const reasonCode=text=>text?.includes('画面')?'hidden':text?.includes('ページ')?'pagehide':text?.includes('マイクが切断')?'track-ended':text?.includes('マイクが中断')?'track-muted':text?.includes('容量')?'quota':text?.includes('終了')?'user-stop-unconfirmed':text?.includes('順序')||text?.includes('支持')?'order-error':text?.includes('停止しました')||text?.includes('届きません')?'timeout':'processor-error';
// Explicit opt-in controller, never starts by itself. Independent from old capture.
export function createRecoveryAdapter({store=createJournalStore(),inputFactory=createRecoveryCaptureInput,onState=()=>{},clock=()=>Date.now(),uuid=()=>crypto.randomUUID(),pendingLimit=MAX_PENDING_BYTES}={}){
 let ready=false,saved=null,active=null,busy=false,disposed=false,issue='',phase='checking';
 const tell=()=>onState({phase,ready,busy,issue,active:!!active,committedFrames:active?.meta?.committedFrames??saved?.verified?.committedFrames??0,pendingBytes:active?.pendingBytes??0,snapshot:saved});
 async function refresh(){
  if(active||busy)return;
  busy=true;phase='checking';tell();
  try{saved=await store.load();ready=true;phase=saved?'preserved':'idle';issue=''}
  catch(e){ready=false;phase='blocked';issue=e.message}
  finally{busy=false;tell()}
 }
 function closeInput(s){
  if(active!==s)return;
  input.cancel();
 }
 function abandon(s,reason,error){
  if(active!==s)return;
  s.interrupted=true;s.end={kind:'interrupted',reason,at:clock()};issue=error??'';
  // Drop only unstarted jobs; in-flight transaction is awaited before seal.
  for(const q of s.queue)s.pendingBytes-=q.bytes.byteLength;s.queue=[];
  if(!s.closingInput){s.closingInput=true;closeInput(s);s.closingInput=false}
  void pump(s);
 }
 async function pump(s){
  if(active!==s||s.running)return;s.running=true;
  try{
   while(s.queue.length&&!s.interrupted){
    const leaf=s.queue.shift();
    try{
     if(!s.meta)s.meta=await store.start({epoch:s.epoch,sampleRate:leaf.sampleRate,channels:leaf.channels,firstContextFrame:leaf.contextStart,maxSeconds:leaf.maxSeconds,maxBytes:leaf.maxBytes,settings:leaf.settings,startedAt:s.startedAt});
     // Do not begin a leaf when interruption occurred while creating epoch.
     if(!s.interrupted)s.meta=await store.append(expected(s.meta),leaf);
    }catch(e){abandon(s,e?.name==='QuotaExceededError'?'quota':'order-error',e.message)}
    finally{s.pendingBytes-=leaf.bytes.byteLength;tell()}
   }
   if(s.end){
    if(s.meta){
     // CAS may fail if another tab explicitly fenced this writer; never override.
     let end=s.end;
     if(end.kind==='complete'&&end.finalFrameCount!==s.meta.committedFrames)end={kind:'interrupted',reason:'user-stop-unconfirmed',at:clock()};
     try{s.meta=await store.seal(expected(s.meta),end)}catch(e){issue=e.message}
    }
    if(active===s){const priorIssue=issue;active=null;phase='checking';tell();await refresh();if(priorIssue&&ready){issue=priorIssue;tell()}}
   }
  }finally{s.running=false;if(active===s&&(s.queue.length||s.end))void pump(s)}
 }
 const input=inputFactory({
  onState(st){if(active){phase=st.status;tell()}},
  onLeaf(leaf){
   const s=active;if(!s||s.interrupted)return;
   if(!(leaf.bytes instanceof ArrayBuffer)||s.pendingBytes+leaf.bytes.byteLength>pendingLimit){abandon(s,'quota','保存待ち容量の上限で録音を停止しました。確定済み区間のみ残します。');return}
   s.pendingBytes+=leaf.bytes.byteLength;s.queue.push(leaf);tell();void pump(s)
  },
  onDone(meta){
   const s=active;if(!s||s.interrupted)return;
   s.end={kind:'complete',reason:meta.reason,at:meta.doneReceivedAt,finalFrameCount:meta.frames,doneFirstContextFrame:meta.firstContextFrame,doneEndContextFrame:meta.endContextFrame,doneChannels:meta.channels,doneSampleRate:meta.sampleRate};phase='finishing';tell();void pump(s)
  },
  onAbort(st){const s=active;if(!s||s.interrupted)return;abandon(s,reasonCode(st.reason),st.reason)}
 });
 function start({confirmed=false,maxSeconds=30,maxBytes=24*1024*1024}={}){
  if(!confirmed||disposed||!ready||saved||busy||active)return false;
  const s={epoch:uuid(),startedAt:clock(),queue:[],pendingBytes:0,meta:null,end:null,interrupted:false,running:false,closingInput:false};
  active=s;issue='';phase='requesting';tell();
  // No await before user-gesture-dependent start.
  Promise.resolve(input.start({maxSeconds,maxBytes})).then(ok=>{if(!ok&&active===s&&!s.end)abandon(s,'processor-error','録音を開始できませんでした。')},e=>{if(active===s)abandon(s,'processor-error',e.message)});
  return true
 }
 async function protectOpen({confirmed=false}={}){
  if(!confirmed||active||busy||!saved||saved.m.state!=='open')return false;
  busy=true;tell();
  try{await store.seal(expected(saved.m),{kind:'interrupted',reason:'recovered-after-crash',at:clock()});return true}
  catch(e){issue=e.message;return false}
  finally{busy=false;await refresh()}
 }
 async function exportSaved({confirmed=false}={}){
  if(!confirmed||active||busy||!saved)return null;
  busy=true;tell();
  try{const before=expected(saved.m),snap=await store.load();if(!snap||JSON.stringify(expected(snap.m))!==JSON.stringify(before))throw Error('別の画面で保全記録が変わりました。記録を再確認してください。');return await prepareExplicitRecovery(snap.m,snap.records,{makeCapturedWav,confirmed:true})}
  catch(e){issue=e.message;return null}
  finally{busy=false;tell()}
 }
 async function discard({confirmed=false}={}){
  if(!confirmed||active||busy||!saved||saved.m.state==='open')return false;
  busy=true;tell();
  try{return await store.clear(expected(saved.m),{confirmed:true})}
  catch(e){issue=e.message;return false}
  finally{busy=false;await refresh()}
 }
 return {refresh,start,stop:()=>active?input.stop():false,interrupt:()=>{if(active)abandon(active,'user-stop-unconfirmed','中断しました。確定済み区間のみ残します。')},protectOpen,exportSaved,discard,dispose(){disposed=true;if(active)abandon(active,'pagehide');input.dispose()},get state(){return {ready,busy,phase,issue,snapshot:saved,active:!!active,committedFrames:active?.meta?.committedFrames??saved?.verified?.committedFrames??0,pendingBytes:active?.pendingBytes??0}}}
}
