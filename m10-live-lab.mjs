// Standalone G2 capture and read-only recovery lab. Never imports into M9/M10 world.
// Dependency injection is limited to UI tests; normal mount has no mic action
// until explicit "録音を始める" click, after storage and lock preparation.
import {createLiveCapture} from './m10-live-capture.mjs';
import {createLiveJournal} from './m10-live-journal.mjs';
const PAGE=12;
const fmtInt=n=>Number.isFinite(n)?Math.round(n).toLocaleString('ja-JP'):'未確認';
const fmtBytes=n=>Number.isFinite(n)?(n>=1e9?(n/1e9).toFixed(2)+' GB':(n/1e6).toFixed(1)+' MB'):'未確認';
const fmtDuration=(frames,rate)=>{
 const sec=rate&&Number.isFinite(frames)?Math.max(0,Math.floor(frames/rate)):0;
 return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
};
const reasonLabels={'stopped':'停止を確認','limit':'上限に到達','known-gap':'欠測区間あり','backpressure':'保全待ちの滞留','hidden':'画面を離れた','pagehide':'ページを離れた','track-ended':'マイク切断','track-muted':'マイク中断','context-state':'音声処理中断','order-error':'受信順序の不一致','quota':'保存容量不足','storage-error':'保存処理エラー','timeout':'入力の確認が中断','processor-error':'録音処理停止','user-stop-unconfirmed':'停止境界が未確認'};
const phaseLabels={'idle':'未開始','requesting':'マイク許可を待っています','recording':'録音中','stopping':'停止を確認しています','draining':'受領済みの音を保全中','complete':'録音・保全完了','interrupted':'停止・未確認末尾あり','recovery-needed':'保存の照合が必要','storage-unavailable':'保存先を準備できません','error':'開始できません'};
const epochLabel=s=>s==='complete'?'終了確認済み':s==='interrupted'?'中断／未知末尾':'未終了／未知末尾（自動再開なし）';
function durationChoice(doc){return Number(doc.querySelector('input[name="capture-duration"]:checked')?.value||120);}
function identity(env){
 const u=()=>env.crypto.randomUUID().replace(/-/g,'');
 return {sessionId:'live-'+Date.now()+'-'+u(),epoch:'epoch-'+u()};
}
export function mountLiveLab({doc=globalThis.document,env=globalThis,createCapture=createLiveCapture,createReader=()=>createLiveJournal(),loadExport=()=>import('./m10-live-export.mjs')}={}){
 const $=id=>doc.getElementById(id);
 const el=Object.fromEntries(['return-world','mode-group','long-options','long-consent','capacity-readout','prepare-capture','release-preparation','prepare-state','capture-light','capture-state','capture-format','clock-received','clock-durable','frames-received','frames-durable','capture-detail','start-recording','stop-recording','refresh-sessions','sessions-first','sessions-next','session-list','epoch-panel','epoch-heading','epochs-first','epochs-next','epoch-list','selected-panel','selected-summary','verify-recording','verify-state','new-after-recovery','open-time-specimen','close-time-specimen','analyze-time-specimen','time-specimen-panel','time-specimen-status','time-specimen-visual','export-panel','export-consent','prepare-export','cancel-export','export-state','next-part','download-part','download-manifest','download-note'].map(k=>[k,$(k)]));
 const text=(id,value)=>{el[id].textContent=String(value??'');};
 const disabled=(id,value)=>{el[id].disabled=!!value;};
 const hidden=(id,value)=>{el[id].hidden=!!value;};
 let capture=null,reader=null,prepared=false,releaseLock=null,active=false,busy=null,destroyed=false,lastCapture=null,lastEstimate=null,capacitySerial=0,estimatePending=true;
 let sessionPageAfter=null,sessionNext=null,epochPageAfter=null,epochNext=null,selectedSession=null,selected=null,verified=null,recoveryChecked=false,recoveryTarget=null;
 let specimenAbort=null,specimenOperation=null,specimenGeneration=0,specimenCanAnalyze=false,specimenRenderer=null;
 let exporter=null,exportAbort=null,partURL=null,manifestURL=null,partRequested=true,exportDone=false;
 const listeners=[];
 const listen=(target,name,fn)=>{target.addEventListener(name,fn);listeners.push(()=>target.removeEventListener(name,fn));};
 const canRead=()=>!active&&!busy&&!exporter&&!exportAbort;
 const longAllowed=()=>durationChoice(doc)!==600||el['long-consent'].checked;
 const captureBlocked=()=>active||busy||exporter||exportAbort||!prepared||!capture?.canStart||!longAllowed()||estimatePending||lastEstimate?.fitsEstimate===false;
 function sync(){
  const recording=active;
  disabled('start-recording',captureBlocked());
  disabled('stop-recording',!recording||['stopping','draining'].includes(lastCapture?.status));
  disabled('prepare-capture',recording||!!busy||!!exporter||!!exportAbort||prepared||capture?.needsRecovery||!longAllowed()||estimatePending||lastEstimate?.fitsEstimate===false||!!capture?.closeIssue);
  disabled('release-preparation',recording||!prepared||!!busy);
  el['mode-group'].disabled=recording||!!busy||!!exporter||!!exportAbort;
  disabled('long-consent',recording||!!busy||!!exporter||!!exportAbort);
  el['return-world'].setAttribute('aria-disabled',recording?'true':'false');
  const reading=canRead();
  disabled('refresh-sessions',!reading);disabled('sessions-first',!reading||sessionPageAfter===null);disabled('sessions-next',!reading||!sessionNext);
  disabled('epochs-first',!reading||!selectedSession||epochPageAfter===null);disabled('epochs-next',!reading||!epochNext);
  for(const b of [...el['session-list'].querySelectorAll('button'),...el['epoch-list'].querySelectorAll('button')])b.disabled=!reading;
  disabled('verify-recording',!reading||!selected);
  disabled('open-time-specimen',!reading||prepared||!verified||!['complete','interrupted'].includes(verified?.report?.state));
  disabled('analyze-time-specimen',!reading||prepared||!specimenCanAnalyze||el['time-specimen-panel'].hidden);
  hidden('new-after-recovery',!capture?.needsRecovery);
  disabled('new-after-recovery',!reading||!recoveryChecked||!capture?.needsRecovery);
  disabled('prepare-export',!reading||!verified||!el['export-consent'].checked);
  disabled('export-consent',!!busy||!!exporter||!!exportAbort);
  disabled('cancel-export',!exporter&&!exportAbort);
  disabled('next-part',!!busy||!exporter||!partRequested||exportDone);
  if(!el['download-part'].hidden)el['download-part'].setAttribute('aria-disabled',busy?'true':'false');
  if(!el['download-manifest'].hidden)el['download-manifest'].setAttribute('aria-disabled',busy?'true':'false');
 }
 const setBusy=x=>{busy=x;sync();};
 function release(){
  const wasPrepared=prepared;prepared=false;
  if(wasPrepared&&!active)text('prepare-state','録音準備を解除しました。');
  if(releaseLock){const r=releaseLock;releaseLock=null;r();}
 }
 async function acquire(){
  if(releaseLock)return true;
  if(!env.navigator?.locks?.request)throw Error('このブラウザでは別タブとの録音排他を確認できません。録音は開始せず、保存済み区間の確認だけ利用できます。');
  let releaseHold;
  const hold=new Promise(r=>{releaseHold=r;});
  return new Promise((resolve,reject)=>{
   env.navigator.locks.request('soundrium-m10-live-capture-v1',{mode:'exclusive',ifAvailable:true},lock=>{
    if(!lock){resolve(false);return;}
    if(destroyed){releaseHold();resolve(false);return hold;}
    releaseLock=releaseHold;resolve(true);return hold;
   }).catch(reject);
  });
 }
 async function acquireRead(){
  // A full hash scan/export competes with capture I/O. Where recording can
  // run, take the same origin lock during these longer recovery operations.
  // Browsers lacking Web Locks can only read (this lab cannot capture there).
  if(env.navigator?.locks?.request&&!await acquire())throw Error('他のタブで録音準備中または録音中です。停止・準備解除後に確認してください。');
 }
 function formatEstimate(available,seconds){
  const raw=48000*2*4*seconds,worst=192000*2*4*seconds;
  const fits=available==null?null:available>=raw;
  lastEstimate={fitsEstimate:fits,availableBytes:available};
  text('capacity-readout','予定原音：約 '+fmtBytes(raw)+'（48kHz stereo）\n高サンプルレート時の最大原音目安：'+fmtBytes(worst)+'\nブラウザ空き容量の推定：'+fmtBytes(available)+(fits===false?'\n予定容量に足りません。録音時間を短くするか、端末の空き容量を確認してください。':fits===null?'\n容量を推定できません。書き込み失敗時は安全停止します。':'\n空き容量は参考値です。'));
 }
 async function refreshEstimate(){
  const serial=++capacitySerial,seconds=durationChoice(doc);estimatePending=true;sync();
  try{
   let a;
   if(capture?.estimateCapacity){const estimate=await capture.estimateCapacity({maxSeconds:seconds,maxBytes:192000*2*4*seconds});a=estimate.availableBytes;}
   else {const v=await env.navigator?.storage?.estimate?.();a=v&&Number.isFinite(v.quota)&&Number.isFinite(v.usage)?Math.max(0,v.quota-v.usage):null;}
   if(serial===capacitySerial&&!destroyed)formatEstimate(a,seconds);
  }catch{if(serial===capacitySerial&&!destroyed)formatEstimate(null,seconds);}
  if(serial===capacitySerial)estimatePending=false;sync();
 }
 function showCapture(s){
  lastCapture=s;
  text('capture-state',phaseLabels[s.status]??s.status);
  el['capture-light'].dataset.state=s.status;
  text('clock-received',fmtDuration(s.receivedFrames,s.sampleRate));
  text('clock-durable',fmtDuration(s.durableFrames,s.sampleRate));
  text('frames-received',fmtInt(s.receivedFrames??0)+' frames');
  text('frames-durable',fmtInt(s.durableFrames??0)+' frames');
  text('capture-format',s.sampleRate&&s.channels?fmtInt(s.sampleRate)+' Hz / '+s.channels+' ch':'入力未確認');
  const pending=Math.max(0,(s.receivedFrames??0)-(s.durableFrames??0));
  let msg='受領と保全の差：'+fmtInt(pending)+' frames'+(s.storagePendingBlocks!=null?' ／ 保存待ち '+fmtInt(s.storagePendingBlocks)+' block':'');
  if(s.firstContextFrame!=null)msg+='\n元PCMの確定範囲：['+fmtInt(s.firstContextFrame)+', '+fmtInt(s.durableContextEnd)+')';
  if(s.workletFrozenFrames!=null)msg+='\n録音側の停止位置（保存確定とは別）：'+fmtInt(s.workletFrozenFrames)+' frames';
  if(s.reason)msg+='\n'+(reasonLabels[s.reason]??s.reason);
  if(s.unknownTail)msg+='\n未知・未確認の末尾があります。完了録音とはみなしません。';
  if(s.receiptUncertain)msg+='\n保存応答が確定していません。再送や新規録音をせず、保存区間を照合してください。';
  if(s.error)msg+='\n'+s.error;
  text('capture-detail',msg);
  if(s.capacityEstimate)formatEstimate(s.capacityEstimate.availableBytes,durationChoice(doc));
  sync();
 }
 function makeCapture(){
  return createCapture({env,onState:showCapture,onAvailability:s=>{
   if(s.closeIssue)text('prepare-state',s.closeIssue);
   sync();
  },onResult:s=>{
   active=false;release();showCapture(s);
   if(s.status==='recovery-needed'){recoveryChecked=false;recoveryTarget={sessionId:s.sessionId,epoch:s.epoch};}
   text('prepare-state',s.status==='recovery-needed'?'保存区間の照合が必要です。既存録音を再開しません。':'録音は終了しました。次の録音は別のセッションとして準備します。');
   sync();
   if(s.meta||s.status==='recovery-needed')void refreshAndSelect(s.sessionId,s.epoch);
  }});
 }
 async function prepare(){
  if(active||busy||prepared||estimatePending||!longAllowed()||lastEstimate?.fitsEstimate===false)return;
  closeSpecimen();setBusy('prepare');text('prepare-state','保存先と録音の排他を準備しています…');
  try{
   if(!await acquire()){text('prepare-state','別のタブで録音準備中または録音中です。そのタブで停止・準備解除してから試してください。');return;}
   capture??=makeCapture();
   if(capture.needsRecovery)throw Error('未確認の保全済み区間を先に照合してください。');
   if(!await capture.prepare())throw Error('保存先を確保できません。');
   if(destroyed){release();return;}
   prepared=true;text('prepare-state','準備完了。録音ボタンを押すまでマイクは起動しません。');
   await refreshEstimate();
   if(lastEstimate?.fitsEstimate===false){release();text('prepare-state','予定容量不足のため録音準備を解除しました。');}
  }catch(e){release();text('prepare-state',e?.message??String(e));}
  finally{setBusy(null);}
 }
 async function start(){
  if(captureBlocked())return;
  const seconds=durationChoice(doc),ids=identity(env);
  active=true;lastCapture=null;sync();
  // This is called synchronously in the explicit click stack. No await,
  // storage fetch, or lock acquisition can precede the media start call.
  let started=false;
  try{started=await capture.start({...ids,maxSeconds:seconds,maxBytes:192000*2*4*seconds,credits:2});}
  catch(e){text('capture-detail','録音開始処理が失敗しました：'+e.message);}
  if(!started&&active){
   active=false;release();text('prepare-state','録音を開始できませんでした。画面・許可・保存先を確認してください。');sync();
  }
 }
 function stop(){if(active)capture?.stop();}
 function clearPart(){
  if(partURL){env.URL.revokeObjectURL(partURL);partURL=null;}
  el['download-part'].removeAttribute('href');hidden('download-part',true);
 }
 function clearManifest(){
  if(manifestURL){env.URL.revokeObjectURL(manifestURL);manifestURL=null;}
  el['download-manifest'].removeAttribute('href');hidden('download-manifest',true);
 }
 function resetExport(){
  exportAbort?.abort();exportAbort=null;exporter=null;partRequested=true;exportDone=false;clearPart();clearManifest();
  el['export-consent'].checked=false;text('export-state','未準備');text('next-part','次のWAVを作る');text('cancel-export','書き出しを中止');
 }
 function clearSelection(){
  closeSpecimen();verified=null;selected=null;hidden('selected-panel',true);hidden('export-panel',true);resetExport();
 }
 function getReader(){return reader??=createReader();}
 function itemButton(parent,title,subtitle,selectedFlag,fn){
  const b=doc.createElement('button');b.type='button';b.className=parent===el['session-list']?'session-entry':'epoch-entry';b.setAttribute('aria-pressed',selectedFlag?'true':'false');
  const name=doc.createElement('strong'),sub=doc.createElement('small');name.textContent=title;sub.textContent=subtitle;b.append(name,sub);b.addEventListener('click',fn);parent.append(b);
 }
 function timeText(at){try{return new Date(at).toLocaleString('ja-JP');}catch{return '時刻未確認';}}
 async function loadSessions(after=null,{preserveSelection=false}={}){
  sessionPageAfter=after;const page=await getReader().listSessions({after,limit:PAGE});sessionNext=page.nextCursor;
  el['session-list'].replaceChildren();
  if(!page.sessions.length){text('session-list','このページに録音はありません。');}
  for(const s of page.sessions)itemButton(el['session-list'],s.sessionId,s.activeEpoch?'未終了の区間あり（別タブの録音も含む可能性）':'記録あり',s.sessionId===selectedSession,()=>void chooseSession(s.sessionId));
  if(!preserveSelection){selectedSession=null;hidden('epoch-panel',true);clearSelection();}
 }
 async function pageSessions(after=null){
  if(!canRead())return;release();setBusy('list');
  try{await loadSessions(after);}
  catch(e){text('session-list','一覧を取得できません：'+e.message);}
  finally{setBusy(null);}
 }
 async function loadEpochs(sessionId,after=null){
  selectedSession=sessionId;epochPageAfter=after;const page=await getReader().listEpochs(sessionId,{after,limit:PAGE});epochNext=page.nextCursor;
  hidden('epoch-panel',false);text('epoch-heading','録音区間：'+sessionId);
  el['epoch-list'].replaceChildren();
  if(!page.epochs.length)text('epoch-list','このページに録音区間はありません。');
  for(const m of page.epochs)itemButton(el['epoch-list'],timeText(m.startedAt)+' / '+m.epoch,epochLabel(m.state)+' • '+fmtDuration(m.committedFrames,m.sampleRate),selected?.epoch===m.epoch,()=>void chooseEpoch(m.sessionId,m.epoch));
 }
 async function chooseSession(sessionId,after=null){
  if(!canRead())return;release();setBusy('list');clearSelection();
  try{await loadEpochs(sessionId,after);for(const b of el['session-list'].querySelectorAll('button'))b.setAttribute('aria-pressed',b.querySelector('strong')?.textContent===sessionId?'true':'false');}
  catch(e){hidden('epoch-panel',false);text('epoch-list','区間一覧を取得できません：'+e.message);}
  finally{setBusy(null);}
 }
 function displayEpoch(m){
  assertEpoch(m);closeSpecimen();resetExport();verified=null;selected={sessionId:m.sessionId,epoch:m.epoch};hidden('selected-panel',false);hidden('export-panel',true);
  const b=m.seal;
  let summary=m.sessionId+' / '+m.epoch+'\n'+epochLabel(m.state)+' / revision '+fmtInt(m.revision)+'\n'+fmtInt(m.sampleRate)+' Hz / '+m.channels+' ch / '+fmtDuration(m.committedFrames,m.sampleRate)+'\n台帳記載の確定範囲 ['+fmtInt(m.firstContextFrame)+', '+fmtInt(m.contextWatermark)+')';
  if(b?.gapStart!=null)summary+='\n記録された欠測 ['+fmtInt(b.gapStart)+', '+fmtInt(b.gapEnd)+')';
  text('selected-summary',summary);text('verify-state','照合はまだ行っていません。');el['verify-state'].dataset.kind='';
  for(const b2 of el['epoch-list'].querySelectorAll('button'))b2.setAttribute('aria-pressed',b2.querySelector('strong')?.textContent?.endsWith(m.epoch)?'true':'false');
 }
 function assertEpoch(m){if(!m)throw Error('該当の録音区間が見つかりません。');}
 async function chooseEpoch(sessionId,epoch){
  if(!canRead())return;release();setBusy('list');
  try{displayEpoch(await getReader().metadata(sessionId,epoch));}
  catch(e){clearSelection();hidden('selected-panel',false);text('selected-summary',e.message);}
  finally{setBusy(null);}
 }
 async function refreshAndSelect(sessionId,epoch){
  if(destroyed||active||busy)return;
  setBusy('list');try{await loadSessions(null);await loadEpochs(sessionId);displayEpoch(await getReader().metadata(sessionId,epoch));}
  catch(e){selected={sessionId,epoch};hidden('selected-panel',false);text('selected-summary','区間を開けません：'+e.message);text('verify-state','保存した録音を確認して、区間の有無を再照合してください。');}
  finally{setBusy(null);}
 }
 async function verify(){
  if(!canRead()||!selected)return;closeSpecimen();release();const key={...selected};setBusy('verify');verified=null;resetExport();
  text('verify-state','台帳の確定範囲を照合しています…');el['verify-state'].dataset.kind='';hidden('export-panel',true);
  try{
   await acquireRead();
   const r=getReader(),snapshot=await r.metadata(key.sessionId,key.epoch);
   if(!snapshot&&recoveryTarget?.sessionId===key.sessionId&&recoveryTarget?.epoch===key.epoch){
    text('verify-state','この確認時点では指定の録音区間が見つかりません。録音を再開せず、別の新しいセッションとして準備できます。');el['verify-state'].dataset.kind='success';recoveryChecked=true;return;
   }
   assertEpoch(snapshot);
   const report=await r.verify(key.sessionId,key.epoch,{snapshot,onProgress:p=>text('verify-state','元PCM・ハッシュを照合中 '+fmtInt(p.verifiedRecords)+' / '+fmtInt(p.totalRecords)+' block')});
   verified={snapshot,report};
   text('verify-state','照合済み：revision '+fmtInt(report.revision)+'\n'+fmtInt(report.verifiedFrames)+' frames / '+fmtDuration(report.verifiedFrames,report.sampleRate)+'\n元PCM確認範囲 ['+fmtInt(report.firstContextFrame)+', '+fmtInt(report.endContextFrame)+')\n'+epochLabel(report.state)+(report.knownGap?'\n欠測は ['+fmtInt(report.knownGap.contextStart)+', '+fmtInt(report.knownGap.contextEnd)+')：音はありません。':'')+(report.unknownTail?'\n未知末尾を含む完了録音とはみなしません。':'')+'\n端末内の台帳照合です。外部バックアップではありません。');
   el['verify-state'].dataset.kind='success';hidden('export-panel',false);
   if(recoveryTarget?.sessionId===key.sessionId&&recoveryTarget?.epoch===key.epoch)recoveryChecked=true;
  }catch(e){text('verify-state','照合できません：'+e.message+'\n不一致の区間をつないだり、元録音を上書きしたりしません。');el['verify-state'].dataset.kind='error';}
  finally{release();setBusy(null);}
 }
 function closeSpecimen(){
  specimenGeneration++;specimenAbort?.abort();specimenCanAnalyze=false;specimenRenderer=null;
  hidden('time-specimen-panel',true);hidden('analyze-time-specimen',true);
  el['time-specimen-visual'].shadowRoot?.replaceChildren();
 }
 async function openSpecimen(analyze=false){
  if(!canRead()||prepared||!verified||!selected||!['complete','interrupted'].includes(verified.report?.state)||selected.sessionId!==verified.report.sessionId||selected.epoch!==verified.report.epoch||analyze&&!specimenCanAnalyze)return;
  const generation=++specimenGeneration,pin=structuredClone(verified),ac=new AbortController();specimenAbort=ac;
  hidden('time-specimen-panel',false);hidden('analyze-time-specimen',true);setBusy('time-specimen');
  text('time-specimen-status',analyze?'選択した区間だけ独立観測しています…':'保存済み時間標本を読取専用で照合しています…');
  const current=()=>!destroyed&&!ac.signal.aborted&&generation===specimenGeneration&&selected?.sessionId===pin.report.sessionId&&selected?.epoch===pin.report.epoch;
  try{
   await acquireRead();if(!current())return;
   const adapter=await import('./m10-time-specimen-readonly.mjs');if(!current())return;
   const onProgress=p=>{if(current())text('time-specimen-status','独立観測の照合・処理：'+p.phase+' '+p.completed+(p.total==null?'':' / '+p.total));};
   const options={journal:getReader(),verified:pin,indexedDB:env.indexedDB,signal:ac.signal,onProgress};
   const result=await (analyze?adapter.analyzeSpecimenExplicit(options):adapter.inspectStoredSpecimen(options));
   if(!current())return;
   if(result.status==='missing'){
    specimenCanAnalyze=true;hidden('analyze-time-specimen',false);
    text('time-specimen-status',result.reason+' 元PCM・既存世界は変更しません。');return;
   }
   const {createL30T5Companion}=await import('./m10-l30-t5-companion-research.mjs');if(!current())return;
   if(!specimenRenderer){
    const mount=el['time-specimen-visual'],shadow=mount.shadowRoot??mount.attachShadow({mode:'open'}),style=doc.createElement('link'),view=doc.createElement('div');
    style.rel='stylesheet';style.href=new URL('./m10-l30-t5-companion-research.css',import.meta.url).href;view.className='visual-frame';shadow.replaceChildren(style,view);
    specimenRenderer=createL30T5Companion(view);
   }
   if(!specimenRenderer.adopt(result.view))throw Error('古い時間標本の表示を拒否しました。');
   specimenCanAnalyze=!!result.partial;hidden('analyze-time-specimen',!specimenCanAnalyze);
   text('time-specimen-status','読取専用の照合が完了しました。'+(result.partial?' 保存済みの観測範囲のみ表示中です。必要なら残りを明示的に観測できます。':' 完全な観測区間を表示しています。')+' 元録音・既存世界には反映していません。');
  }catch(e){if(current())text('time-specimen-status','時間標本を開けません：'+e.message+' 原音は変更しません。');}
  finally{if(specimenAbort===ac)specimenAbort=null;release();setBusy(null);}
 }
 function requestSpecimen(analyze=false){
  if(specimenOperation||destroyed)return;
  const operation=openSpecimen(analyze);specimenOperation=operation;
  void operation.finally(()=>{if(specimenOperation===operation)specimenOperation=null;});
 }
 async function newAfterRecovery(){
  if(!capture?.needsRecovery||!recoveryChecked||!canRead())return;
  // Only after explicit review, never resume the prior epoch. A fresh
  // capture controller uses a new random session/epoch when Start is clicked.
  setBusy('reset');
  try{await capture.dispose();capture=null;recoveryChecked=false;recoveryTarget=null;release();text('prepare-state','旧区間を保持しました。新しいセッションの準備を選べます。');}
  finally{setBusy(null);}
 }
 async function prepareExport(){
  if(!canRead()||!verified||!el['export-consent'].checked)return;
  release();setBusy('export-prepare');exportAbort=new AbortController();const signal=exportAbort.signal;exportDone=false;partRequested=true;sync();
  text('export-state','固定した範囲を再照合しています…');el['export-state'].dataset.kind='';
  try{
   await acquireRead();if(signal.aborted){release();return;}
   const mod=await loadExport();
   exporter=await mod.prepareLiveExport(getReader(),{snapshot:verified.snapshot,confirmed:true,openRecoveredPrefix:verified.snapshot.state==='open',signal,partSeconds:30,maxPartBytes:8*1024**2,
    onVerifyProgress:p=>text('export-state','書き出し前の照合 '+fmtInt(p.verifiedRecords)+' / '+fmtInt(p.totalRecords)+' block')});
   if(signal.aborted){resetExport();return;}
   const st=exporter.status();text('export-state','準備完了。'+fmtInt(st.totalParts)+'部分。1つずつ作成し、ダウンロードしてください。');
  }catch(e){resetExport();text('export-state',signal.aborted?'書き出しを中止しました。':'書き出しを準備できません：'+e.message);el['export-state'].dataset.kind=signal.aborted?'':'error';}
  finally{if(!exporter||signal.aborted)release();setBusy(null);}
 }
 async function nextPart(){
  if(busy||!exporter||!partRequested||exportDone)return;
  clearPart();partRequested=false;setBusy('export-part');text('export-state','次の部分の元PCMを確認しています…');
  const currentExport=exporter,signal=exportAbort?.signal;
  try{
   const p=await currentExport.nextPart();
   if(signal?.aborted||exporter!==currentExport)return;
   if(!p){
    const m=currentExport.manifest();manifestURL=env.URL.createObjectURL(m.blob);el['download-manifest'].href=manifestURL;el['download-manifest'].download=m.fileName;hidden('download-manifest',false);exportDone=true;
    text('export-state','分割WAVと目録を作成しました。目録をダウンロードしてください。保存済み台帳は変更していません。');text('cancel-export','書き出しを閉じる');
   }else{
    partURL=env.URL.createObjectURL(p.wav);el['download-part'].href=partURL;el['download-part'].download=p.fileName;hidden('download-part',false);
    const st=currentExport.status();text('export-state',p.fileName+'\n部分 '+fmtInt(st.partsEmitted)+' / '+fmtInt(st.totalParts)+' ／ ['+fmtInt(p.part.startFrame)+', '+fmtInt(p.part.endFrame)+') frames\n'+fmtBytes(p.wav.size)+'。ダウンロード操作の後、次へ進めます。');
    text('next-part',st.partsEmitted===st.totalParts?'目録を作る':'次のWAVを作る');
   }
  }catch(e){if(!signal?.aborted){text('export-state','書き出しを継続できません：'+e.message);el['export-state'].dataset.kind='error';exportDone=true;}}
  finally{if(exportDone||signal?.aborted||!exporter)release();setBusy(null);}
 }
 function cancelExport(){resetExport();if(!busy)release();text('export-state','書き出しを中止しました。録音台帳はそのままです。');sync();}
 for(const radio of doc.querySelectorAll('input[name="capture-duration"]'))listen(radio,'change',()=>{
  hidden('long-options',durationChoice(doc)!==600);if(durationChoice(doc)!==600)el['long-consent'].checked=false;
  void refreshEstimate();sync();
 });
 listen(el['long-consent'],'change',sync);listen(el['prepare-capture'],'click',()=>void prepare());
 listen(el['release-preparation'],'click',()=>{release();text('prepare-state','録音準備を解除しました。');sync();});
 listen(el['start-recording'],'click',()=>void start());listen(el['stop-recording'],'click',stop);
 listen(el['return-world'],'click',e=>{if(active){e.preventDefault();text('capture-detail','世界へ戻る前に録音を止め、保全の完了を確認してください。');}});
 listen(el['refresh-sessions'],'click',()=>void pageSessions(null));listen(el['sessions-first'],'click',()=>void pageSessions(null));listen(el['sessions-next'],'click',()=>{if(sessionNext)void pageSessions(sessionNext);});
 listen(el['epochs-first'],'click',()=>{if(selectedSession)void chooseSession(selectedSession,null);});listen(el['epochs-next'],'click',()=>{if(selectedSession&&epochNext)void chooseSession(selectedSession,epochNext);});
 listen(el['verify-recording'],'click',()=>void verify());listen(el['new-after-recovery'],'click',()=>void newAfterRecovery());
 listen(el['open-time-specimen'],'click',()=>requestSpecimen(false));listen(el['analyze-time-specimen'],'click',()=>requestSpecimen(true));listen(el['close-time-specimen'],'click',()=>{closeSpecimen();sync();});
 listen(el['export-consent'],'change',sync);listen(el['prepare-export'],'click',()=>void prepareExport());listen(el['cancel-export'],'click',cancelExport);listen(el['next-part'],'click',()=>void nextPart());
 listen(el['download-part'],'click',()=>{if(partURL){partRequested=true;text('download-note','ダウンロード操作を受け付けました。保存結果は端末で確認してください。次へ進むと現在の一時URLは解放します。');sync();}});
 listen(el['download-manifest'],'click',()=>text('download-note','目録のダウンロード操作を受け付けました。WAV部分と合わせて保存してください。'));
 listen(doc,'visibilitychange',()=>{if(doc.hidden&&prepared&&!active){release();sync();}});
 listen(env,'beforeunload',e=>{if(active){e.preventDefault();e.returnValue='';}});
 listen(env,'pagehide',()=>{const specimenDraining=!!specimenOperation;closeSpecimen();capture?.cancel();if(!specimenDraining)release();exportAbort?.abort();clearPart();clearManifest();});
 async function dispose(){
  destroyed=true;closeSpecimen();capture?.cancel();resetExport();for(const f of listeners.splice(0))f();const pending=specimenOperation;if(pending)await pending.catch(()=>{});release();await capture?.dispose?.();await reader?.close?.();
 }
 void refreshEstimate();
 // Inline result links may identify one exact saved epoch. Only select
 // metadata; no verification, recovery seal, export, or capture is implied.
 const params=new URLSearchParams(env.location?.search??''),linkedSession=params.get('session'),linkedEpoch=params.get('epoch'),validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
 if(validId(linkedSession)&&validId(linkedEpoch))void refreshAndSelect(linkedSession,linkedEpoch);else void pageSessions(null);
 sync();
 return {dispose,refresh:()=>pageSessions(null)};
}
if(typeof document!=='undefined'&&document.getElementById('live-lab')?.dataset.noAutoMount!=='true'&&document.getElementById('live-lab'))mountLiveLab();
