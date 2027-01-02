import {SKY_NAMES} from './sky-intent.mjs';
import {syncRootRecordingStrip} from './root-recording-strip.mjs';
import {recordingLabel} from './recording-history.mjs';
import {createMonitorPublisher} from './monitor-protocol.mjs';
import {createPresentationController} from './presentation-policy.mjs';
import {registerTerrainForView,terrainViewKey} from './terrain-sidecar.mjs';
import {verifyWorldRevisionPacket} from './world-revision-contract.mjs';
import {createWorldView} from './world-view.mjs';
import {livePreviewDecision,mayDisplayPreview,shouldHoldPreview,isConfirmedWorldOutcome} from './live-preview-policy.mjs';
import {describeLiveProgress} from '../m11-live-v4/adoption-progress.mjs';
import {createNursery,drawNursery,nurseryLabel} from '../m11-live-v4/nursery.mjs';
import {parseCaptureDuration,durationFields} from '../m11-live-v4/duration-control.mjs';
import {trialCapacity} from '../m11-live-v4/committed-delta.mjs';
import {createCaptureGateway,planLongCapture} from '../m11-live-v4/live-service.mjs';
// Same recorder can now mount inside the original application without
// a navigation or iframe. Standalone page remains the isolated QA entry.
export function mountRecorderUI({root=document,viewCanvas=null,captureFence=null,initialViewMode='scene',onPresentation=()=>{},onCaptureState=()=>{},onCommitted=()=>{}}={}){
 const $=id=>id==='liveWorldCanvas'&&viewCanvas?viewCanvas:root.getElementById(id),simple=!!root.getElementById('simpleRecorder'),worker=new Worker(new URL('./recorder-worker.mjs',import.meta.url),{type:'module'});
 let externalFenceHeld=false,fenceTimer=null,lastPresentedKey=null,primaryIssue='',worldIssue='';
 const fenceReady=()=>!captureFence||externalFenceHeld&&captureFence.ready();
 const safeCallback=(fn,arg)=>{try{fn(arg)}catch{}};
 function releaseFence(){if(!externalFenceHeld)return;externalFenceHeld=false;clearTimeout(fenceTimer);fenceTimer=null;try{captureFence.release();}catch{}}

const nursery=createNursery(),deviceMobile=window.matchMedia?.('(pointer: coarse)').matches===true,displayLimit=trialCapacity(deviceMobile);
const corpusWorker=new Worker(new URL('./corpus-worker.mjs',import.meta.url),{type:'module'});
let worldSeq=0,worldJob=null,livePacket=null,autoCandidate=null,autoForCapture=false;
let externalGeneration=0;
let monitorEpoch=0,monitorCaptureKey=null,monitorObservation=null,confirmedThrough=null;
const previewWorker=new Worker(new URL('./provisional-worker.mjs',import.meta.url),{type:'module'});
let previewSeq=0,previewJob=null,previewPacket=null,previewScope=null,previewAttempt=0,previewDisabled=false,previewHeld=null;
for(const [id,name] of Object.entries(SKY_NAMES)){const option=document.createElement('option');option.value=id;option.textContent=name;$('liveDecorationFilter')?.append(option);}
const globe=createWorldView($('liveWorldCanvas'),{onSelect:n=>{$('worldPoint').textContent=(n.provisional?'録音中の暫定地点：':'選択した地点：')+n.scaleSeconds+'秒の観測区間（停止後に観測世界から原音を開くことができます）'+(globe.decorationDescription()?' ｜ '+globe.decorationDescription():'');worldInfo();},onChange:()=>worldInfo()});
const presentation=createPresentationController({stage:(p,cb)=>globe.stagePacket(p,cb),cancelStage:()=>globe.cancelStage(),onChange:()=>worldInfo()});
function presentWorld(){const p=previewPacket??livePacket,scope=previewPacket?JSON.stringify([previewPacket.prefix.sessionId,previewPacket.prefix.epoch]):confirmedThrough!==null?monitorCaptureKey:null,seconds=previewPacket?previewPacket.prefix.analyzedFrames/previewPacket.prefix.rate:confirmedThrough;presentation.offer({packet:p,scope,seconds});}
let requestId=0,pending=null,uiBusy=false,snapshot=null,worldReady=false,epochs=[],selectedSource=null,exportStatus=null,lastCapture=null,compactStatus=null,lastPacketRoot=null,downloadURL=null,refreshEpoch=null,refreshTimer=null;
const val=()=>({seconds:parseCaptureDuration($('minutes').value,$('seconds').value),sampleRate:Number($('rate').value),channels:Number($('channels').value),displayLimit,compactObservation:$('compactObservation').checked,previewPacket:$('previewPacket').checked});
const msg=s=>{$('message').textContent=s;syncStrip();};
const fmt=n=>Number.isFinite(n)?(n>=1e9?(n/1e9).toFixed(2)+' GB':(n/1e6).toFixed(1)+' MB'):'未確認';
const sec=n=>Number.isFinite(n)?n.toFixed(1)+'秒':'未確認';
function syncStrip(){if(!simple||!$('primaryRecord'))return;const v=presentation.snapshot(),cap=lastCapture?.capture;syncRootRecordingStrip(root,{phase:gateway.phase,locked:uiBusy||!!pending||!!worldJob||!!autoCandidate||!!refreshEpoch,active:captureActive(),received:cap?.receivedSeconds,seconds:gateway.plan?.seconds,visibleSeconds:v.visible?.scope===monitorCaptureKey?v.visible.seconds:null,pressure:v.pressure,previewDisabled:previewDisabled||!$('liveGrowth').checked,worldJob:worldJob?.kind,finalizing:!!autoCandidate||!!refreshEpoch,issue:primaryIssue||worldIssue});}
function worldInfo(){const q=globe.stats(),v=presentation.snapshot(),p=v.visible?.packet,preview=p?.provisional===true,currentScope=v.visible?.scope===monitorCaptureKey;
 $('liveAuto').textContent=q.auto?'自動巡回を停止':['inside','garden-walk'].includes(q.mode)?'お散歩（自動）':q.mode==='garden'?'庭では手動で見渡す':'自動で巡る';$('liveAuto').disabled=!q.auto&&(q.meshState!=='ready'||q.mode==='garden');$('liveViewMode').value=q.mode;$('liveRenderer').value=q.rendererChoice;$('liveDecorationFilter').value=q.decorationFilter;
 $('liveWorldInfo').textContent=preview?`暫定世界（表示中）：録音の照合済み ${(p.prefix.analyzedFrames/p.prefix.rate).toFixed(0)}秒＋以前の全観測。 ${q.scale}秒尺度・${q.owners}地点。 ${!currentScope?'以前の録音の景色。':p===previewPacket&&previewHeld==='pending'?'最終確定は保留中。':p===previewPacket&&previewHeld==='finalizing'?'停止後の最終照合中。最後の暫定景色を表示しています。':'原音確定前の再構築です。'}`:p?`確定世界：${q.scale}秒尺度、${q.owners}地点・関係 ${q.nearEdges}。 ${q.meshState==='ready'?'3D造形試作（'+(q.renderer==='webgl2'?'GPU':'CPU')+'）':q.meshState==='building'?'造形準備中':'観測地図'}。`:'まだ表示済みの世界はありません。';
 if(q.decorations&&q.decorationSummary)$('liveWorldInfo').textContent+=' 音響造形 '+q.decorationSummary.shown+'/'+q.decorationSummary.eligible+'個（簡易標識 '+(q.decorationSummary.markers??0)+'）';
 if(q.skySummary&&q.decorations)$('liveWorldInfo').textContent+=' 空の標本 '+q.skySummary.shown+'/'+q.skySummary.eligible+'（表示/主候補）';
 if(q.mode!=='map'&&q.threads&&q.threadSummary)$('liveWorldInfo').textContent+=' 音の糸 '+q.threadSummary.shown+'/'+q.threadSummary.eligible+'件。';
 if(!q.selected)$('worldPoint').textContent='';const waiting=v.latest?.key!==v.visible?.key,latest=v.latest?.packet,latestSeconds=v.latest?.scope===monitorCaptureKey?v.latest?.seconds:null;
 $('presentationInfo').textContent=(v.held?'VA表示を保留中。録音・解析・確定は続きます。':v.pressure?'録音優先。景色の切替を保留しています。':v.error?'新しい景色の準備を保留。以前の景色を保持します。':v.pending?'新しい景色を準備中。切替まで直前の景色を保持します。':'景色は自動追随。')+(waiting&&latest?' 最新解析 '+(Number.isFinite(latestSeconds)?latestSeconds.toFixed(1)+'秒':'確定世界')+'／切替待ち。':'')+(v.error?' '+v.error:'');
 $('presentationRetry').disabled=v.held||v.pressure||!v.error;$('liveWorldCanvas').dataset.presentedKey=v.visible?.key??'none';$('liveWorldCanvas').dataset.presentationHeld=String(v.held);
 const nextPresentedKey=v.visible?JSON.stringify([v.visible.key,q.scale,q.mode,q.owners,q.meshState,q.selected,q.style,q.auto]):null;if(lastPresentedKey!==nextPresentedKey){lastPresentedKey=nextPresentedKey;safeCallback(onPresentation,{visible:v.visible,latest:v.latest,stats:q});}syncStrip();
}
function clearPreview({keep=false}={}){
 if(previewJob&&!previewJob.cancelling){previewJob.cancelling=true;previewWorker.postMessage({kind:'cancel',id:previewJob.id});}
 if(!keep&&previewPacket){previewPacket=null;previewHeld=null;presentWorld();worldInfo();}
}
function schedulePreview(s){
 const c=s?.capture,pressure=gateway.phase==='recording'&&!!c&&((c.storagePendingBlocks??0)>4||(c.pendingSeconds??0)>1||c.receiptUncertain===true);presentation.pauseForPressure(pressure);if(gateway.phase!=='recording'||!$('liveGrowth').checked||previewDisabled){if(gateway.phase!=='recording'){const retain=shouldHoldPreview({phase:gateway.phase,autoGrow:autoForCapture,hasPreview:!!previewPacket,enabled:$('liveGrowth').checked});clearPreview({keep:retain});if(retain){previewHeld=previewHeld??'finalizing';worldInfo();}if(previewScope){previewWorker.postMessage({kind:'clear'});previewScope=null;}}return;}
 if(!c||typeof c.sessionId!=='string'||typeof c.epoch!=='string'||!Number.isFinite(c.sampleRate)||c.sampleRate<=0)return;
 const scope=JSON.stringify([c.sessionId,c.epoch]);if(scope!==previewScope){clearPreview();previewScope=scope;previewAttempt=0;}
 const decision=livePreviewDecision({phase:gateway.phase,enabled:$('liveGrowth').checked,disabled:previewDisabled,job:previewJob,worldJob,capture:c,lastAttempt:previewAttempt});
 if(decision.action==='pressure'){clearPreview({keep:true});$('liveWorldStatus').textContent='録音優先。保存待ちが落ち着くまで世界の解析を保留します。';return;}
 if(decision.action!=='preview')return;
 const id=++previewSeq;previewAttempt=decision.seconds;previewJob={id,scope,cancelling:false};
 const device=Number(navigator.deviceMemory)||4,cacheBudget=Math.round(Math.max(16,Math.min(64,device*8))*1024*1024);
 $('liveWorldStatus').textContent='保存済みの音と以前の全録音から暫定世界を解析中…';
 previewWorker.postMessage({kind:'preview',id,sessionId:c.sessionId,epoch:c.epoch,budgets:worldBudget(),cacheBudget});
}
previewWorker.onmessage=async({data:m})=>{
 if(m.id!==previewJob?.id)return;
 if(m.kind==='progress')return;
 const job=previewJob;previewJob=null;
 if(!mayDisplayPreview({job,scope:previewScope,phase:gateway.phase,enabled:$('liveGrowth').checked}))return;
 if(m.kind==='result'&&m.result.state==='preview'){
  const candidate=m.result.packet;await registerTerrainForView(candidate,m.result.terrain);if(!mayDisplayPreview({job,scope:previewScope,phase:gateway.phase,enabled:$('liveGrowth').checked})||previewSeq!==job.id)return;previewPacket=candidate;monitorObservation=previewPacket.telemetry??null;previewHeld=null;presentWorld();worldInfo();$('liveWorldStatus').textContent='暫定観測ができました（保存済みの音のみ）。景色の切替は表示状態に従います。';
 }else {if(m.result?.state==='queued'||m.result?.state==='waiting-prior-observations'||m.message?.includes('preview compact memory budget'))previewDisabled=true;$('liveWorldStatus').textContent=m.kind==='error'?m.message:'暫定世界は処理予算または観測待ちのため保留。録音は継続します。';syncStrip();}
};
previewWorker.onerror=()=>{previewJob=null;previewDisabled=true;clearPreview({keep:true});if(previewPacket){previewHeld='pending';worldInfo();}$('liveWorldStatus').textContent='暫定世界の解析を保留しました。録音原音の保全は続きます。';syncStrip();};
function worldBudget(){const device=Number(navigator.deviceMemory)||4,rows=Math.round(Math.max(250,Math.min(1800,device*180))*.4);return {rows,pairs:Math.floor(rows*(rows-1)/2),bytes:Math.round(Math.min(32,Math.max(4,device*2))*1024*1024*.4)};}
function worldRequest(kind,recording=null){
 if(worldJob||kind!=='load'&&captureActive())return false;
 worldIssue='';worldJob={id:++worldSeq,kind,recording,externalGeneration};$('liveWorldStatus').textContent=kind==='load'?'確定世界を読み込み中…':'保存済みの音から世界を育てています…';corpusWorker.postMessage({id:worldJob.id,kind,recording,budgets:worldBudget()});render();return true;
}
function maybeAutoGrow(){
 if(!autoCandidate||refreshEpoch||worldJob||captureActive()||pending||uiBusy)return;
 const e=epochs.find(e=>e.sessionId===autoCandidate.sessionId&&e.epoch===autoCandidate.epoch&&e.state==='complete');
 if(e&&worldRequest('recording',e))autoCandidate=null;
 else if(!e){autoCandidate=null;worldIssue='原音は保全済み。録音履歴から照合してください。';render();}
}
corpusWorker.onmessage=async({data:m})=>{if(m.id!==worldJob?.id)return;
 if(m.kind==='progress'){$('liveWorldStatus').textContent=({archive:'原音保全中','archive-recording':'保存済みの録音を照合中','observe-source':'音響観測を準備中',observation:'音を解析中','world-reconstruction':'全録音の関係から世界を再構築中'})[m.stage]??'世界の準備中…';return;}
 if(worldJob.kind==='load'&&worldJob.externalGeneration!==externalGeneration){worldJob=null;render();maybeAutoGrow();return;}
 const result=m.snapshot??m,confirmed=isConfirmedWorldOutcome(m.kind,m.outcome);
 if(confirmed&&m.adopted&&worldJob.recording&&monitorCaptureKey===JSON.stringify([worldJob.recording.sessionId,worldJob.recording.epoch])){
  confirmedThrough=(result.packet?.support??[]).filter(s=>s.sourceHash===m.adopted.sourceHash&&s.state==='observed').reduce((n,s)=>n+(s.endFrame-s.startFrame)/s.rate,0);
 }
 if(result.packet)await registerTerrainForView(result.packet,result.terrain);if(m.id!==worldJob?.id||worldJob.kind==='load'&&worldJob.externalGeneration!==externalGeneration){if(m.id===worldJob?.id){worldJob=null;render();maybeAutoGrow();}return;}const changed=Object.hasOwn(result,'packet')&&((result.packet?.revisionHash??null)!==(livePacket?.revisionHash??null)||(terrainViewKey(result.packet)!==null&&terrainViewKey(result.packet)!==terrainViewKey(livePacket)));if(changed)livePacket=result.packet;
 if(confirmed||changed&&!previewPacket){previewPacket=null;previewHeld=null;presentWorld();worldInfo();}else if(worldJob.kind==='load'&&!previewPacket){presentWorld();}
 else if(previewPacket){previewHeld='pending';worldInfo();}
 if(m.kind==='result'&&m.packet)safeCallback(onCommitted,{packet:m.packet,catalog:m.catalog,outcome:m.outcome});
 $('liveWorldStatus').textContent=m.kind==='error'?m.message:({queued:'原音は保全済み。全体の解析は処理予算のため保留しています。','numeric-reconstructed':'全録音から新しい世界ができました。','numeric-partial':'確認された音から世界ができました。未観測部分は保持します。',unchanged:'世界は最新です。'})[m.outcome]??'確定世界を読み込みました。';
 worldIssue=m.kind==='error'||m.outcome==='queued'?'世界の更新を保留しました。詳細から確認できます。':'';worldJob=null;render();maybeAutoGrow();};
corpusWorker.onerror=()=>{worldIssue='世界の更新を保留しました。原音は録音履歴に残ります。';worldJob=null;if(previewPacket){previewHeld='pending';worldInfo();}$('liveWorldStatus').textContent='世界の処理が止まりました。原音は録音履歴に保持されています。';render();};

function rpc(cmd,args={}){
 if(pending)return Promise.reject(Error('処理中です。'));return new Promise((resolve,reject)=>{const id=++requestId;pending={id,resolve,reject};worker.postMessage({id,cmd,args,trialMobile:deviceMobile});});
}
worker.onmessage=({data:m})=>{if(!pending||m?.id!==pending.id)return;if(m.progress){const p=m.progress;$('progress').hidden=false;const view=describeLiveProgress(p);if(view.fraction===null)$('progress').removeAttribute('value');else $('progress').value=view.fraction;msg(view.label);return;}const r=pending;pending=null;$('progress').hidden=true;m.ok?r.resolve(m.result):r.reject(Error(m.error??'照合できません。'));render();};
worker.onerror=()=>{if(pending){pending.reject(Error('処理ワーカーが停止しました。保存状態を再照合してください。'));pending=null;}render();};
const gateway=createCaptureGateway({readWorldSnapshot:()=>Promise.resolve({count:livePacket?.support?.length??0,pending:false}),scanExisting:()=>rpc('scan'),onState:s=>{if(s.capture){lastCapture=s;const c=s.capture;if(typeof c.sessionId==='string'&&typeof c.epoch==='string'){const key=JSON.stringify([c.sessionId,c.epoch]);if(key!==monitorCaptureKey){monitorCaptureKey=key;monitorEpoch++;monitorObservation=null;confirmedThrough=null;}}}else if(s.phase==='preparing')lastCapture=null;render();if(s.error)msg(s.error);scheduleHistoryRefresh();schedulePreview(s);if(externalFenceHeld&&!s.leaseHeld&&!['preparing','prepared','starting','recording','stopping','draining','recovery-needed'].includes(s.phase))releaseFence();safeCallback(onCaptureState,s);},onCompact:s=>{compactStatus=s;renderCompact();render();},onResult:r=>{const retain=shouldHoldPreview({phase:r.status,autoGrow:autoForCapture,hasPreview:!!previewPacket,enabled:$('liveGrowth').checked});clearPreview({keep:retain});if(retain){previewHeld='finalizing';worldInfo();}if(r.status!=='recovery-needed'){refreshEpoch={sessionId:r.sessionId,epoch:r.epoch};if(r.status==='complete'&&autoForCapture)autoCandidate={...refreshEpoch};scheduleHistoryRefresh();}msg(r.status==='complete'?(autoForCapture?'原音保全完了。確定・照合が終わると世界を自動で育てます。':'原音保全完了。履歴から世界に追加できます。'):r.status==='recovery-needed'?'保存結果が未確定です。ページを再読み込みしてから録音台帳を照合してください。': '録音は中断として保全されました。完全なDとして扱いません。');render();}});
const monitor=createMonitorPublisher(()=>{
 const c=lastCapture?.capture,q=globe.stats(),phase=gateway.phase;
 const p=presentation.snapshot(),shown=p.visible,shownPacket=shown?.packet,current=shown?.scope===monitorCaptureKey;
 const worldSeconds=current?shown?.seconds??null:null,analysisSeconds=previewPacket?previewPacket.prefix.analyzedFrames/previewPacket.prefix.rate:confirmedThrough;
 return {phase,epoch:monitorEpoch,receivedSeconds:c?.receivedSeconds??null,durableSeconds:c?.durableSeconds??null,pendingSeconds:c?.pendingSeconds??null,plannedSeconds:gateway.plan?.seconds??Number($('duration').value),rate:c?.sampleRate??null,channels:c?.channels??null,worldSeconds,analysisSeconds,
   sceneState:shownPacket?current?(shownPacket.provisional?(shownPacket===previewPacket?(previewHeld??'preview'):'preview'):'confirmed'):'previous':'none',presentationState:p.held?'held':p.pressure?'pressure':p.error?'failed':p.pending?'preparing':'following',
   worldScale:q.scale,worldOwners:q.owners,nearEdges:q.nearEdges,renderer:q.renderer,progress:$('liveWorldStatus').textContent,revision:shownPacket?.revisionHash??null,committedRevision:livePacket?.revisionHash??null,observation:monitorObservation};
},{instrumentURL:new URL('../m12-instrument.html',import.meta.url)});
$('instrument').onclick=()=>{const r=monitor.open();$('instrumentInfo').textContent=r.ok?'計器ウィンドウを開きました。録音画面は表示したまま、並べてご覧ください。':r.reason;};
const phaseLabels={idle:'未開始',preparing:'準備中',prepared:'準備完了',starting:'許可確認中',recording:'録音中',stopping:'停止確認中',draining:'保全中',complete:'原音保全完了',interrupted:'中断・末尾未確認','recovery-needed':'照合が必要',held:'保留'};
function epochChoice(){return $('epoch').value===''?null:epochs[Number($('epoch').value)]??null}
function captureActive(){return ['preparing','prepared','starting','recording','stopping','draining','recovery-needed'].includes(gateway.phase)||gateway.leaseHeld}
function render(){
 const phase=gateway.phase,cap=lastCapture?.capture,e=epochChoice(),locked=uiBusy||!!pending||!!worldJob,active=captureActive(),canOps=!locked&&!active&&!exportStatus;
 $('phase').textContent=phaseLabels[phase]??phase;
 $('prepare').hidden=phase==='prepared'||simple&&active;$('prepare').disabled=locked||active||!!exportStatus;$('start').hidden=phase!=='prepared';$('unprepare').hidden=phase!=='prepared';$('start').disabled=locked||phase!=='prepared'||!fenceReady();$('unprepare').disabled=locked||!['prepared','held'].includes(phase);$('stop').disabled=!['starting','recording'].includes(phase);if(simple){$('stop').hidden=!active||phase==='prepared'||phase==='preparing';$('basicCaptureWarning').textContent=cap?[cap.error??(!['limit','stopped'].includes(cap.reason)&&cap.reason?'録音は中断しました。詳しい理由は詳細観測で確認できます。':''),cap.knownGapSeconds!=null?'欠測があります。補完しません。':'',cap.unknownTail?'末尾が未確認です。保存済みの音は残っています。':'',cap.wakeLock==='refused'||cap.wakeLock==='lost'?'画面消灯を防げません。録音画面を開いておいてね。':''].filter(Boolean).join(' ／ '):'';}
 for(const id of ['duration','minutes','seconds','preset30','preset60','preset120','rate','channels','compactObservation','autoGrow'])$(id).disabled=active||locked;$('previewPacket').disabled=active||locked||!$('compactObservation').checked;$('cancelObservation').disabled=!gateway.hasCompact||!compactStatus||['disabled','complete','failed','cancelled','recovery-needed','no-epoch'].includes(compactStatus.phase);
 if(cap){$('received').textContent=sec(cap.receivedSeconds??(cap.receivedFrames??0)/(cap.sampleRate||1));$('durable').textContent=sec(cap.durableSeconds??(cap.durableFrames??0)/(cap.sampleRate||1));$('captureNote').textContent=[cap.error??cap.reason??(phase==='recording'?'保全中の原音はまだ世界に追加していません。':''),'保存確認待ち '+sec(cap.pendingSeconds??0)+'／ '+(cap.storagePendingBlocks??0)+' / '+(cap.creditLimit??0)+'片',cap.wakeLock==='held'?'画面消灯防止中':cap.wakeLock==='unsupported'?'画面消灯防止非対応':cap.wakeLock==='refused'||cap.wakeLock==='lost'?'画面消灯防止未確保（画面を保持してください）':'',cap.knownGapSeconds!=null?'既知の欠測 '+sec(cap.knownGapSeconds)+'、補完なし':'',cap.unknownTail?'末尾未確認、補完なし':''].filter(Boolean).join('／');}
 $('official').textContent=livePacket?String(livePacket.support.length)+'地点（確定済み）':'未反映';
 try{const p=gateway.plan&&active?gateway.plan:planLongCapture(val(),{worldCount:livePacket?.support?.length??0,displayLimit});$('captureCount').textContent=p.seconds.toLocaleString('ja-JP')+(simple?'個（予定）':'秒分の詳細観測（表示・観測尺度は再構築時に調整）');if(simple)$('basicPlanWarning').textContent=p.estimateState==='advisory-low'?'保存容量の見積りが不足しています。録音が途中で止まる可能性があります。':'';$('plan').textContent='原音 '+fmt(p.rawBytes)+'、解析予約 '+fmt(p.analysisReserveBytes)+'、最大 '+p.seconds+'個。 '+(p.actualFormat?'実入力 '+p.sampleRate+'Hz × '+p.channels+'ch。 ':'形式は見積りで、実入力に合わせます。 ')+(p.availableBytes===null?'端末容量は準備時に照合。':'空き見積 '+fmt(p.availableBytes)+'（保証ではありません）。')+(p.estimateState==='advisory-low'?' 保存容量の見積りが不足しています。録音が途中停止する可能性があります。':'')+' 録音と世界再構築は独立しています。';}catch(e){$('plan').textContent=e.message;$('captureCount').textContent='時間・形式を確認';if(simple)$('basicPlanWarning').textContent=e.message;if(!active)$('prepare').disabled=true;}
 $('refresh').disabled=!canOps;$('epoch').disabled=!canOps;$('source').disabled=!canOps;$('second').disabled=!canOps;
 const exceedsTrial=!!e&&(!snapshot||snapshot.count+Math.floor(e.seconds)>displayLimit);
 $('adopt').disabled=exceedsTrial||!canOps||e?.state!=='complete'||!worldReady||!!snapshot?.pending||snapshot?.legacyStatus?.state==='read-only';$('adoptPrefix').disabled=exceedsTrial||!canOps||e?.state!=='interrupted'||Math.floor(e?.seconds??0)<1||!$('confirmAdoptPrefix').checked||!worldReady||!!snapshot?.pending||snapshot?.legacyStatus?.state==='read-only';$('streamWav').disabled=!canOps||!e||!['complete','interrupted'].includes(e.state)||e.state==='interrupted'&&!$('confirmPrefix').checked||typeof window.showDirectoryPicker!=='function';$('resume').disabled=!canOps||!worldReady||!snapshot?.pending;$('recover').disabled=!canOps||e?.state!=='open';$('catchUp').disabled=!canOps||!['complete','interrupted'].includes(e?.state);
 $('portable').disabled=!canOps||e?.state!=='complete'||typeof window.showDirectoryPicker!=='function';$('prepareExport').disabled=!canOps||!e||(e.state!=='complete'&&!$('confirmPrefix').checked);
 $('span').disabled=!canOps||!worldReady||!$('source').value||snapshot?.pending?.phase==='published';
 $('epochInfo').textContent=e?recordingLabel(e)+'（'+sec(e.seconds)+'）':'録音未選択';$('openPrevious').disabled=!canOps||!e;$('reloadHistory').hidden=phase!=='recovery-needed';$('savePrevious').disabled=!canOps||!e||typeof window.showDirectoryPicker!=='function';$('growSelected').disabled=!canOps||!e||!Number.isFinite(e.seconds)||e.seconds<=0;$('cancelWorld').disabled=!worldJob||worldJob.kind==='load';
 $('nextPart').disabled=locked||!exportStatus||exportStatus.state==='complete';$('manifest').disabled=locked||exportStatus?.state!=='complete';$('cancelExport').disabled=locked||!exportStatus;
 $('cancelTask').disabled=!pending||!uiBusy||active||!!exportStatus;syncStrip();
}
function renderCompact(){
 const s=compactStatus;if(!s)return;
 try{const changed=nursery.update(s),n=nursery.summary();if(changed)drawNursery($('nurseryCanvas'),nursery.snapshot());const label=nurseryLabel(n);if($('nurseryStatus').textContent!==label)$('nurseryStatus').textContent=label;$('nurseryPanel').hidden=!n.displayed;}catch{}
 const rate=s.sampleRate??0,d=n=>rate?sec((n??0)/rate):'0秒';
 const backlog=rate?Math.max(0,Math.floor((s.raw?.verifiedFrames??0)/rate)-(s.C?.count??0)):0,gap=s.raw?.knownGap;
 const states={disabled:'未選択','waiting-ack':'保全ACK待ち',initializing:'独立解析準備',running:'解析中','pressure-held':'録音優先・解析保留','awaiting-seal':'録音停止照合待ち',draining:'確定区間の解析中',complete:'確定区間の解析完了',cancelled:'解析のみ保留',failed:'解析停止・要照合','recovery-needed':'原音の照合が必要','no-epoch':'確定区間なし'};
 $('compactState').textContent=(states[s.phase]??s.phase)+' ｜ C '+(s.C?.count??0)+'個 / T '+(s.T?.count??0)+'個 / L '+(s.L?.count??0)+'個';
 $('compactDetail').textContent='照合済み原音 '+d(s.raw?.verifiedFrames)+' / C '+d(s.C?.throughFrame)+' / T '+d(s.T?.throughFrame)+' / L '+d(s.L?.throughFrame)+'。解析待ち '+backlog+'秒'+(gap?'／実際の欠測 '+d(gap.contextEnd-gap.contextStart)+'（補完なし）':'')+(s.raw?.state==='interrupted'?'／末尾未確定':'')+'。一時数値観測であり公式Dには未反映。'+(s.error?' '+s.error:'')+(s.pressure?.reason?' '+s.pressure.reason:'');
 const p=s.previewPacket,canvas=$('compactCanvas');if(!p){if(s.phase!=='running'){$('packetInfo').textContent='数値表示は停止中。以前の絵は現在の観測として扱いません。';canvas.hidden=true;}return;}
 if(p.Croot===lastPacketRoot)return;lastPacketRoot=p.Croot;canvas.hidden=false;const g=canvas.getContext('2d');if(!g)return;
 g.clearRect(0,0,320,90);g.fillStyle='#dfeee5';g.fillRect(0,0,320,90);
 const max=Math.max(1e-20,...p.shapeEnergy);g.fillStyle='#639b82';p.shapeEnergy.forEach((v,i)=>g.fillRect(i*16,41-35*v/max,13,35*v/max));
 g.fillStyle='#47768c';const t=p.texture??[];const top=Math.max(1e-20,...t);t.forEach((v,i)=>g.fillRect(i*10,86-39*v/top,8,39*v/top));
 $('packetInfo').textContent='最後に確認したC '+d(p.startFrame)+'〜'+d(p.endFrame)+' の根 '+p.Croot.slice(0,10)+'…、上：50msエネルギー、下：32帯域分布。音・座標・Dではありません。';
}
async function run(fn){if(uiBusy)return;uiBusy=true;render();try{await fn()}catch(e){msg(String(e.message??e));}finally{uiBusy=false;render();maybeAutoGrow();}}
function showDownload(blob,name){if(downloadURL)URL.revokeObjectURL(downloadURL);downloadURL=URL.createObjectURL(blob);$('download').href=downloadURL;$('download').download=name;$('download').hidden=false;$('download').textContent=name+' を保存';}
function scheduleHistoryRefresh(){if(!refreshEpoch||refreshTimer!==null)return;refreshTimer=setTimeout(()=>{refreshTimer=null;if(captureActive()||uiBusy||pending){scheduleHistoryRefresh();return;}const chosen=refreshEpoch;refreshEpoch=null;void run(()=>refresh({prefer:chosen}));},250);}
async function refresh({world=false,prefer=null}={}){
 const prev=prefer??epochChoice(),scan=await rpc('scan');epochs=scan.epochs;$('epochList').textContent='保存された録音 '+epochs.length+'件';
 $('confirmAdoptPrefix').checked=false;$('confirmPrefix').checked=false;const none=document.createElement('option');none.value='';none.textContent='録音なし';$('epoch').replaceChildren(...(epochs.length?epochs.map((e,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=(e.startedAt?new Date(e.startedAt).toLocaleString('ja-JP')+'　':'')+recordingLabel(e);return o}):[none]));const i=prev?epochs.findIndex(e=>e.sessionId===prev.sessionId&&e.epoch===prev.epoch):-1;if(i>=0)$('epoch').value=String(i);render();if(!world)return;
 try{snapshot=await rpc('snapshot');worldReady=true;$('world').textContent='公式保存済み '+snapshot.count+'個（旧世界 '+snapshot.legacyCount+'個）'+(snapshot.pending?'。保存処理を照合してください。':'')+(snapshot.legacyStatus?.state==='read-only'?' 旧βに不一致があるため既存世界は読取専用。':'');
 $('source').replaceChildren(...snapshot.sources.filter(x=>x.kind!=='legacy').map(e=>{const o=document.createElement('option');o.value=e.hash;o.textContent=e.hash.slice(0,12)+'… '+e.observations+'個'+(e.unknownTail?'（中断・末尾不明）':'');return o}));}
 catch(e){worldReady=false;$('world').textContent='世界の照合は保留: '+e.message+'。録音台帳の確認・原音書出は独立しています。';}
 render();
}
const args=()=>{const e=epochChoice();if(!e)throw Error('録音を選んでください。');return {sessionId:e.sessionId,epoch:e.epoch,root:e.root,expectedRoot:e.root};};
async function prepareCapture(){
 if(captureFence){const a=captureFence.acquire();if(!a)throw Error('以前の世界の再生・処理の停止を確認できません。');externalFenceHeld=true;fenceTimer=setTimeout(()=>{fenceTimer=null;render();},Math.max(0,a.settleMs??0)+10);}
 try{clearPreview();autoForCapture=$('autoGrow').checked;previewDisabled=false;await gateway.prepare(val());
  if(captureFence&&!fenceReady()&&navigator.userActivation?.isActive===true){const until=performance.now()+1200;while(!fenceReady()&&!document.hidden&&navigator.userActivation?.isActive===true&&performance.now()<until)await new Promise(r=>setTimeout(r,30));}
  if(navigator.userActivation?.isActive===true&&fenceReady()){if(captureFence)captureFence.markStarted?.();await gateway.start();}
  else msg('準備できました。「マイクを開始」を押してください。');
 }catch(e){if(!gateway.leaseHeld)releaseFence();throw e;}
}
$('prepare').onclick=()=>{primaryIssue='';worldIssue='';return run(async()=>{try{await prepareCapture();}catch(e){primaryIssue=String(e.message??e);throw e;}});};
$('start').onclick=()=>{try{if(!fenceReady())throw Error('再生出力が停止するまでお待ちください。');if(captureFence)captureFence.markStarted?.();const p=gateway.start();Promise.resolve(p).catch(e=>{primaryIssue=String(e.message??e);msg(primaryIssue);});}catch(e){primaryIssue=String(e.message??e);msg(primaryIssue);}};
$('stop').onclick=()=>{try{gateway.stop();}catch(e){msg(e.message)}};
$('unprepare').onclick=()=>run(async()=>{await gateway.cancelPrepare();msg('録音準備を解除しました。')});
$('refresh').onclick=()=>run(async()=>{await refresh();msg('録音履歴を読み込みました。')});$('reloadHistory').onclick=()=>location.reload();
$('worldAdvanced').addEventListener('toggle',()=>{if($('worldAdvanced').open&&!captureActive()&&!uiBusy)void run(()=>refresh({world:true}));});
$('openPrevious').onclick=()=>run(async()=>{const e=epochChoice();if(e?.state==='open'){msg('前回の保存範囲を照合中です。');await rpc('recoverOpen',args());await refresh();}const now=epochChoice();$('historyMessage').textContent='開きました：'+recordingLabel(now)+'。新しい録音は開始しません。';msg('録音履歴を確認しました。');});
$('savePrevious').onclick=()=>run(async()=>{const e=epochChoice();if(!e)throw Error('録音を選んでください。');const directory=await window.showDirectoryPicker({mode:'readwrite'});if(e.state==='open'){await rpc('recoverOpen',args());await refresh();}const out=await rpc('streamWav',{...args(),directory,confirmed:true,openRecoveredPrefix:true});msg('原音を保存し、内容を照合しました。'+(out.unknownTail?'末尾不明。':'完全な録音。'));});
$('growSelected').onclick=()=>{const e=epochChoice();if(e)worldRequest('recording',e);};$('cancelWorld').onclick=()=>{if(worldJob)corpusWorker.postMessage({id:worldJob.id,kind:'cancel'});};$('liveGrowth').onchange=()=>{if(!$('liveGrowth').checked){clearPreview();$('liveWorldStatus').textContent='暫定世界を停止しました。録音は続きます。';}else if(gateway.phase==='recording'){previewDisabled=false;previewAttempt=0;schedulePreview(lastCapture);}};$('presentationHold').onchange=()=>presentation.hold($('presentationHold').checked);$('presentationRetry').onclick=()=>presentation.retry();$('liveThreads').onchange=()=>globe.setThreads($('liveThreads').checked);$('liveRenderer').onchange=()=>void globe.setRenderer($('liveRenderer').value);$('liveDecorations').onchange=()=>globe.setDecorations($('liveDecorations').checked);$('liveDecorationFilter').onchange=()=>globe.setDecorationFilter($('liveDecorationFilter').value);$('liveViewMode').onchange=()=>void globe.setMode($('liveViewMode').value);$('worldForward').onclick=()=>globe.zoom(1.2);$('worldBack').onclick=()=>globe.zoom(.83);$('liveFocus').onclick=()=>globe.focus();$('liveAuto').onclick=()=>globe.toggleAuto();$('worldLeft').onclick=()=>globe.rotate(-.25);$('worldRight').onclick=()=>globe.rotate(.25);
$('adopt').onclick=()=>run(async()=>{await rpc('adopt',args());await refresh({world:true});msg('完全録音を一つの世界として確定しました。')});
$('adoptPrefix').onclick=()=>run(async()=>{const e=epochChoice();await rpc('adoptPrefix',{...args(),confirmed:$('confirmAdoptPrefix').checked,confirmedSeconds:Math.floor(e.seconds)});$('confirmAdoptPrefix').checked=false;await refresh({world:true});msg('中断録音の完全な秒だけを明示採用しました。末尾は不明、原音は保持しています。')});
$('streamWav').onclick=()=>run(async()=>{const directory=await window.showDirectoryPicker({mode:'readwrite'});const out=await rpc('streamWav',{...args(),directory,confirmed:true,openRecoveredPrefix:$('confirmPrefix').checked});msg('単一WAVと照合マニフェストを '+out.folder+' に保存・再照合しました。'+(out.unknownTail?'末尾不明。':'完全な録音。'))});
$('resume').onclick=()=>run(async()=>{await rpc('resume');await refresh({world:true});msg('保存の照合・再開を完了しました。')});
$('catchUp').onclick=()=>run(async()=>{compactStatus=await rpc('catchUp',args());renderCompact();msg(compactStatus.phase==='complete'?'保全済み範囲のC/T/Lを照合・解析しました。公式Dには追加していません。':'解析は保留されました。原音を保持しています。')});
$('recover').onclick=()=>run(async()=>{await rpc('recoverOpen',args());await refresh();msg('未確定の保全済み範囲を中断として照合しました。世界への追加は行っていません。')});
$('span').onclick=()=>run(async()=>{const hash=$('source').value,second=Number($('second').value),blob=await rpc('span',{sourceHash:hash,startSecond:second});showDownload(blob,hash.slice(0,12)+'-'+second+'.wav');msg('選択した正確な1秒の原音を用意しました。')});
$('portable').onclick=()=>run(async()=>{const directory=await window.showDirectoryPicker({mode:'readwrite'});const out=await rpc('portable',{...args(),directory,confirmed:true});msg('正規原音 '+out.parts+'片と照合マニフェストを '+out.folder+' に保存・再照合しました。')});
$('prepareExport').onclick=()=>run(async()=>{const out=await rpc('startRecoveryExport',{...args(),confirmed:true,openRecoveredPrefix:$('confirmPrefix').checked});exportStatus=out.status;$('exportInfo').textContent='全'+exportStatus.totalParts+'片。1片ずつ確認し保存してください。';msg('分割WAVを準備しました。')});
$('nextPart').onclick=()=>run(async()=>{const out=await rpc('nextRecoveryPart');exportStatus=out.status;if(out.part)showDownload(out.part.wav,out.part.fileName);$('exportInfo').textContent=exportStatus.partsEmitted+'／'+exportStatus.totalParts+'片を生成。保存はリンクを押してください。'});
$('manifest').onclick=()=>run(async()=>{const out=await rpc('finishRecoveryExport');exportStatus=null;showDownload(out.blob,out.fileName);msg('全片生成の照合マニフェストを用意しました。ダウンロードの完了は確認していません。')});
$('cancelExport').onclick=()=>run(async()=>{await rpc('cancelRecoveryExport');exportStatus=null;msg('分割書出を中断しました。録音原音は保持しています。')});
$('cancelObservation').onclick=()=>{if(gateway.cancelObservation())msg('解析のみ保留しました。録音原音の保全は継続します。')};
$('cancelTask').onclick=()=>worker.postMessage({cmd:'cancel'});
function setDuration(total){const f=durationFields(total);$('duration').value=String(f.total);$('minutes').value=f.minutes;$('seconds').value=f.seconds;render();}
$('duration').oninput=e=>setDuration(Number(e.target.value));
for(const id of ['minutes','seconds'])$(id).oninput=()=>{try{$('duration').value=String(parseCaptureDuration($('minutes').value,$('seconds').value));}catch{}render();};
for(const [id,n] of [['preset30',1800],['preset60',3600],['preset120',7200]])$(id).onclick=()=>setDuration(n);
for(const id of ['rate','channels','epoch','source','confirmPrefix','confirmAdoptPrefix','compactObservation','previewPacket'])$(id).onchange=render;
$('epoch').onchange=()=>{$('confirmAdoptPrefix').checked=false;$('confirmPrefix').checked=false;$('historyMessage').textContent='';render()};
function closePresentation(){if(downloadURL)URL.revokeObjectURL(downloadURL);monitor.close();presentation.dispose();globe.dispose();corpusWorker.terminate();previewWorker.terminate();}
window.addEventListener('pagehide',closePresentation,{once:true});if(['garden','garden-walk','inside','map'].includes(initialViewMode))void globe.setMode(initialViewMode);render();worldInfo();worldRequest('load');void run(async()=>{await refresh();msg('録音を開始するか、以前の録音を選べます。');});
async function acceptCommitted(packet,terrain=null){
 if(captureActive()||worldJob&&worldJob.kind!=='load'||!await verifyWorldRevisionPacket(packet)||captureActive()||worldJob&&worldJob.kind!=='load')return false;
 await registerTerrainForView(packet,terrain);if(captureActive()||worldJob&&worldJob.kind!=='load')return false;externalGeneration++;livePacket=packet;previewPacket=null;previewHeld=null;presentWorld();worldInfo();return true;
}
return {globe,presentation,acceptCommitted,active:captureActive,busy:()=>captureActive()||uiBusy||!!worldJob,refreshWorld:()=>worldRequest('load'),stop:()=>gateway.stop(),stats:()=>({phase:gateway.phase,world:livePacket,preview:previewPacket,presentation:presentation.snapshot()})};
}
if(typeof document!=='undefined'&&document.getElementById('duration')&&document.getElementById('liveWorldCanvas'))mountRecorderUI();

