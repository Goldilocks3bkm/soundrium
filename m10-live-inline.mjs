// G2.1 standalone nonmodal recorder view. This module does not own or modify
// world geometry, old observations, playback, menus, or project persistence.
// Host must supply synchronous short-capture gate/audio stop/active callbacks.
import {createLiveCapture} from './m10-live-capture.mjs';
import {createLiveCompactCaptureSession} from './m10-live-compact-session-research.mjs';
import {createLiveObservationSession} from './m10-live-observation-session-head.mjs';
import {mountLiveOffscreenViewport} from './m10-live-offscreen-viewport.mjs';
import {expectedObservationToken} from './m10-live-observation-store.mjs';
import {mountLiveScenePreview} from './m10-live-scene-preview.mjs';
const STYLE=new URL('./m10-live-inline.css',import.meta.url).href;
const labels={requesting:'許可を確認中',recording:'録音中',stopping:'停止確認中',draining:'保全中',complete:'保全完了',interrupted:'中断・末尾未確認','recovery-needed':'保存の照合が必要','storage-unavailable':'保存先を準備できません',error:'開始できません'};
const reasons={'known-gap':'録音の欠測あり','backpressure':'保全待ちが滞留','hidden':'画面を離れた','pagehide':'ページを離れた','track-ended':'マイク切断','track-muted':'マイク中断','context-state':'音声処理中断','order-error':'受信順序の不一致','quota':'保存容量不足','storage-error':'保存エラー','timeout':'入力中断','processor-error':'録音処理停止','user-stop-unconfirmed':'停止境界未確認'};
const duration=(frames,rate)=>{const s=rate&&Number.isFinite(frames)?Math.max(0,Math.floor(frames/rate)):0;return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
const number=v=>Number.isFinite(v)?Math.round(v).toLocaleString('ja-JP'):'未確認';
const bytes=v=>Number.isFinite(v)?(v>=1e9?(v/1e9).toFixed(2)+' GB':(v/1e6).toFixed(1)+' MB'):'未確認';
const safe=(f,...data)=>{try{return f(...data);}catch{return undefined;}};
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const area=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
// Pure layout helper; fixed-size card searches viewport/actual control edges.
// Candidate space bounded (visible obstacle wrappers only). Avoids covering
// movement/back/map/primary controls when a free slot exists.
export function chooseInlinePosition({width,height,hudWidth,hudHeight,obstacles=[],margin=8,preferredX=(width-hudWidth)/2,preferredY=margin}={}){
 const xs=[margin,width-hudWidth-margin,(width-hudWidth)/2,preferredX],ys=[margin,height-hudHeight-margin,preferredY];
 const valid=obstacles.slice(0,24).filter(o=>[o.left,o.right,o.top,o.bottom].every(Number.isFinite)&&o.right>o.left&&o.bottom>o.top);
 for(const o of valid){xs.push(o.left-hudWidth-margin,o.right+margin);ys.push(o.top-hudHeight-margin,o.bottom+margin);}
 const maxX=Math.max(margin,width-hudWidth-margin),maxY=Math.max(margin,height-hudHeight-margin);
 const unique=(values,min,max)=>Array.from(new Set(values.map(x=>Math.round(clamp(x,min,max)))));
 let best=null;
 for(const x of unique(xs,margin,maxX))for(const y of unique(ys,margin,maxY)){
  const rect={left:x,top:y,right:x+hudWidth,bottom:y+hudHeight};
  let overlap=0,weighted=0;
  for(const o of valid){const a=area(rect,o);overlap+=a;weighted+=a*(o.weight??1);}
  const distance=(x-preferredX)**2+(y-preferredY)**2;
  const score=[weighted,distance,y,x];
  if(!best||score.some((v,i)=>v<best.score[i]&&score.slice(0,i).every((w,j)=>w===best.score[j])))best={x,y,overlap,score};
 }
 return {left:best.x,top:best.y,overlap:best.overlap};
}
function create(doc,tag,cls,value){const n=doc.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=value;return n;}
function button(doc,cls,text){const n=create(doc,'button',cls,text);n.type='button';return n;}
function recoveryHref(s){
 const url=new URL('./m10-live-lab.html',import.meta.url);if(s?.sessionId)url.searchParams.set('session',s.sessionId);if(s?.epoch)url.searchParams.set('epoch',s.epoch);return url.href;
}
function identity(env){return {sessionId:'live-'+Date.now()+'-'+env.crypto.randomUUID().replace(/-/g,''),epoch:'epoch-'+env.crypto.randomUUID().replace(/-/g,'')};}
export function mountLiveInline({host,env=host?.ownerDocument?.defaultView??globalThis,document:doc=host?.ownerDocument??globalThis.document,
 createCapture=createLiveCapture,createObservationSession=createLiveObservationSession,createCompactSession=createLiveCompactCaptureSession,mountPreview=mountLiveScenePreview,mountArt=mountLiveOffscreenViewport,canStart=()=>true,onActiveChange=()=>{},onPrepareOutput=()=>({settleMs:500}),onReleaseOutput=()=>{},onBeforeStart=()=>true,onStarted=()=>{},onDurable=()=>{},onResult=()=>{},onAvailability=()=>{}}={}){
 if(!host||!doc)throw new TypeError('Inline capture requires a persistent DOM host');
 if(!doc.querySelector('link[data-m10-inline-style]')){const s=create(doc,'link');s.rel='stylesheet';s.href=STYLE;s.dataset.m10InlineStyle='';doc.head.append(s);}
 const hud=create(doc,'section','m10-inline-hud');hud.hidden=true;hud.setAttribute('aria-label','ライブ録音の保全状況');
 const heading=create(doc,'div','m10-inline-heading'),indicator=create(doc,'span','m10-inline-dot');indicator.setAttribute('aria-hidden','true');
 const phase=create(doc,'strong','m10-inline-phase','未開始');phase.setAttribute('role','status');phase.setAttribute('aria-live','polite');
 const stopButton=button(doc,'m10-inline-stop','■ 停止');stopButton.setAttribute('aria-label','ライブ録音を停止');
 heading.append(indicator,phase,stopButton);
 const counts=create(doc,'div','m10-inline-counts'),received=create(doc,'div','m10-inline-clock'),durable=create(doc,'div','m10-inline-clock m10-inline-durable');
 const receivedTime=create(doc,'b','','00:00'),durableTime=create(doc,'b','','00:00'),receivedLabel=create(doc,'span','','録音受領'),durableLabel=create(doc,'span','','保全済み');
 received.append(receivedLabel,receivedTime);durable.append(durableLabel,durableTime);counts.append(received,durable);
 const unsupported=create(doc,'div','m10-inline-unsupported','解析：確定録音を待機 ｜ 公式世界：未反映');
 const details=create(doc,'details','m10-inline-details');const summary=create(doc,'summary','','範囲・状態');const detail=create(doc,'p','m10-inline-detail');const previewHost=create(doc,'div','m10-inline-preview-host');
 const artToggle=button(doc,'m10-inline-art-toggle','独立造形の庭を表示（試験）'),artNotice=create(doc,'p','m10-inline-art-notice'),artHost=create(doc,'div','m10-inline-art-host');
 artToggle.hidden=true;artToggle.setAttribute('aria-expanded','false');artNotice.hidden=true;
 details.append(summary,detail,previewHost,artToggle,artNotice,artHost);
 const endActions=create(doc,'div','m10-inline-end'),cancelCompact=button(doc,'m10-inline-hide m10-inline-cancel-compact','解析のみ保留'),labLink=create(doc,'a','m10-inline-lab-link','保存した録音を確認'),hideButton=button(doc,'m10-inline-hide','閉じる');
 endActions.hidden=true;cancelCompact.hidden=true;endActions.append(labLink,hideButton,cancelCompact);
 hud.append(heading,counts,unsupported,details,endActions);host.append(hud);
 const safeProbe=create(doc,'div','m10-inline-safe-probe');safeProbe.setAttribute('aria-hidden','true');host.append(safeProbe);
 let controller=null,active=false,closePending=false,releaseLock=null,preparing=false,prepared=false,prep=null,prepEpoch=0,disposed=false,lastState=null,lastResult=null,layoutPending=false,lastPhase='';
 const raf=env.requestAnimationFrame?.bind(env)??(f=>setTimeout(f,16));
 const caf=env.cancelAnimationFrame?.bind(env)??clearTimeout;
 let layoutId=null,observationRun=null,settlingObservation=false,outputHeld=false,outputReadyAt=Infinity;
 const monotonic=()=>env.performance?.now?.()??performance.now();
 const obstacleSelector='.top .brand,.topactions,.statuspane,.rightcontrols,#moveControls,.bottom,#miniMapPanel,#worldviewMenu,#exploreMenu,#landingHint,#quietSceneControls,#worldviewLegend,#projectMore[open],#activeWorldControls[open]';
 function obstacleRects(){
  return Array.from(doc.querySelectorAll(obstacleSelector)).filter(n=>!n.contains(hud)&&n!==hud&&!hud.contains(n)).map(n=>{
   const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,weight:n.matches('.topactions,#moveControls,.bottom,#miniMapPanel,.rightcontrols')?4:1};
  }).filter(r=>r.right>r.left&&r.bottom>r.top);
 }
 function layout(){
  layoutPending=false;layoutId=null;if(hud.hidden||disposed)return;
  const vw=doc.documentElement.clientWidth||env.innerWidth||host.clientWidth,vh=doc.documentElement.clientHeight||env.innerHeight||host.clientHeight;
  let inset={left:0,top:0,right:0,bottom:0};try{const style=env.getComputedStyle?.(safeProbe);if(style)for(const k of Object.keys(inset))inset[k]=parseFloat(style['padding'+k[0].toUpperCase()+k.slice(1)])||0;}catch{}
  const width=vw-inset.left-inset.right,height=vh-inset.top-inset.bottom;
  if(width<=0||height<=0)return;
  const compact=width<720||height<500;hud.dataset.compact=String(compact);hud.dataset.minimal='none';
  const place=()=>{
   const r=hud.getBoundingClientRect(),w=r.width||Math.min(width-16,compact?152:270),h=r.height||108;
   return chooseInlinePosition({width,height,hudWidth:w,hudHeight:h,obstacles:obstacleRects().map(o=>({...o,left:o.left-inset.left,right:o.right-inset.left,top:o.top-inset.top,bottom:o.bottom-inset.top})),preferredX:compact?width-w-8:(width-w)/2,preferredY:compact?62:8});
  };
  let pos=place();
  if(pos.overlap&&!compact){hud.dataset.compact='true';pos=place();}
  if(pos.overlap&&details.open&&(active||compactDrainHeld())){details.open=false;pos=place();}
  // An active mobile viewport may have no 152×160 gap (status and
  // selection fill the top/bottom). Keep Stop and two counters in a single
  // short strip; in an exceptionally tight viewport, reserve a true 44px
  // Stop target rather than laying the whole HUD over movement/back.
  if(pos.overlap&&active){hud.dataset.minimal='strip';pos=place();}
  if(pos.overlap&&active){hud.dataset.minimal='stop';pos=place();}
  if(pos.overlap&&!active&&compactDrainHeld()){hud.dataset.minimal='compact-cancel';pos=place();}
  hud.style.left=(pos.left+inset.left)+'px';hud.style.top=(pos.top+inset.top)+'px';hud.dataset.overlap=String(pos.overlap>0);
 }
 function scheduleLayout(){if(layoutPending||hud.hidden||disposed)return;layoutPending=true;layoutId=raf(layout);}
 const listeners=[];
 const listen=(target,name,fn)=>{if(!target?.addEventListener)return;target.addEventListener(name,fn);listeners.push(()=>target.removeEventListener(name,fn));};
 listen(env,'resize',scheduleLayout);listen(env.visualViewport,'resize',scheduleLayout);listen(details,'toggle',scheduleLayout);
 // Watch only fixed control wrappers/visibility; never observe canvas frames,
 // all world subtree mutations, or styles updated by animation.
 const rObserver=typeof env.ResizeObserver==='function'?new env.ResizeObserver(scheduleLayout):null;
 if(rObserver){rObserver.observe(hud);for(const n of doc.querySelectorAll(obstacleSelector))rObserver.observe(n);}
 const mObserver=typeof env.MutationObserver==='function'?new env.MutationObserver(scheduleLayout):null;
 if(mObserver){for(const n of doc.querySelectorAll(obstacleSelector))mObserver.observe(n,{attributes:true,attributeFilter:['hidden','open','aria-hidden']});mObserver.observe(doc.documentElement,{attributes:true,attributeFilter:['data-quiet-scene','data-open-menu','data-m8-controls','data-sphere']});}
 function releaseOutput(){
  if(!outputHeld)return;outputHeld=false;outputReadyAt=Infinity;safe(onReleaseOutput);
 }
 function releaseRecorderLock(){if(releaseLock){const r=releaseLock;releaseLock=null;r();}}
 function compactDrainHeld(){return !!observationRun?.compact&&settlingObservation;}
 function release({keepOutput=false,keepLock=false}={}){
  prepared=false;
  if(!keepOutput)releaseOutput();
  if(!keepLock)releaseRecorderLock();
 }
 async function acquire(token){
  if(releaseLock)return true;
  if(!env.navigator?.locks?.request)throw Error('別タブとの録音排他を確認できません。この端末では保存済み区間の確認のみ利用してください。');
  let unlock;const hold=new Promise(r=>{unlock=r;});
  return new Promise((resolve,reject)=>{
   env.navigator.locks.request('soundrium-m10-live-capture-v1',{mode:'exclusive',ifAvailable:true},lock=>{
    if(!lock){resolve(false);return;}
    if(disposed||token!==prepEpoch||!prep){unlock();resolve(false);return hold;}
    releaseLock=unlock;resolve(true);return hold;
   }).catch(reject);
  });
 }
 function callerAllows(){try{return canStart()===true;}catch{return false;}}
 function gateStatus(){return {active,closePending:closePending||settlingObservation,closeIssue:controller?.closeIssue??null,needsRecovery:!!controller?.needsRecovery};}
 function gateChanged(){safe(onActiveChange,active,gateStatus());}
 function sameEpoch(r,x){return !!r&&x?.sessionId===r.ids.sessionId&&x?.epoch===r.ids.epoch;}
 function closeArt(r=observationRun){
  if(!r)return;const a=r.art;r.art=null;
  if(a)void Promise.resolve(a.dispose()).catch(()=>{});
  artToggle.textContent='独立造形の庭を表示（試験）';artToggle.setAttribute('aria-expanded','false');scheduleLayout();
 }
 function retireObservation(){
  const r=observationRun;observationRun=null;settlingObservation=false;cancelCompact.hidden=true;hideButton.hidden=false;
  if(r){closeArt(r);r.preview?.dispose();void Promise.resolve(r.session?.dispose()).catch(()=>{});}
  artToggle.hidden=true;artNotice.hidden=true;artNotice.textContent='';
  previewHost.replaceChildren();
 }
 function onArtHead(r,h){
  if(disposed||observationRun!==r||r.artFailed||!h||!sameEpoch(r,h.descriptor)||h.epochToken!==r.session?.state()?.epochToken||h.geometryEligible!==true||h.revision<30)return;
  let token;try{token=expectedObservationToken(h.metadata)}catch{return;}
  if(!sameEpoch(r,h.metadata)||token.observationCount!==h.revision||r.latestHead&&(h.revision<r.latestHead.revision||token.revision<r.latestHead.metadata.revision||token.revision===r.latestHead.metadata.revision&&token.metadataDigest!==r.latestHead.metadata.metadataDigest))return;
  r.latestHead=structuredClone(h);artToggle.hidden=false;artToggle.disabled=false;
  if(r.art)try{r.art.offer(h)}catch(e){artNotice.hidden=false;artNotice.textContent='立体表示を保留しました。点の庭を利用できます。';}
  scheduleLayout();
 }
 function toggleArt(){
  const r=observationRun;if(disposed||!r||!details.open)return;
  if(r.art){closeArt(r);if(r.artFailed)artToggle.hidden=true;return;}
  if(r.artFailed||!r.latestHead)return;
  let a=null;
  try{
   a=mountArt({host:artHost,descriptor:r.latestHead.descriptor,epochToken:r.latestHead.epochToken,lens:r.latestHead.lens??'coarse',maxObservations:r.session.state().maxObservations,
    isCurrent:()=>!disposed&&observationRun===r&&!r.artFailed&&r.art===a,onState:()=>scheduleLayout()});
   r.art=a;artToggle.textContent='独立造形の庭を閉じる';artToggle.setAttribute('aria-expanded','true');artNotice.hidden=true;
   if(!a.offer(r.latestHead))throw Error('Observation head not admitted');
  }catch(e){closeArt(r);artNotice.hidden=false;artNotice.textContent='立体表示を準備できません。点の庭を利用できます。';}
  scheduleLayout();
 }
 listen(artToggle,'click',toggleArt);
 listen(details,'toggle',()=>{if(!details.open){closeArt();if(observationRun?.artFailed)artToggle.hidden=true;}});
 function updateObservation(r,status,offered){
  if(disposed||observationRun!==r||!sameEpoch(r,status?.descriptor))return;
  const runner=status.runner,rate=status.descriptor.sampleRate;
  if(!Number.isSafeInteger(rate)||rate<=0)return;
  const runnerVerified=runner?.verifiedFrames??0,verified=Number.isSafeInteger(status.verifiedDurableFrames)&&status.verifiedDurableFrames>=runnerVerified?status.verifiedDurableFrames:runnerVerified,analyzed=runner?.analyzedFrames??0,count=runner?.observationCount??0;
  const state=status.recoveryNeeded||status.phase==='failed'?'解析：要照合':status.capReached?'詳細観測：上限 '+count+'秒':status.phase==='settled'?'解析：終了':count<30?'解析：基準待ち '+count+'/30':'解析：'+count+'秒';
  unsupported.textContent=state+' ｜ 照合 '+duration(verified,rate)+' ｜ 完全窓 '+duration(analyzed,rate)+' ｜ 公式世界：未反映';
  unsupported.title='独立観測。確定録音からのみ解析。上限到達後も録音の保全・照合を継続します。'+(status.holdReason?' '+status.holdReason:'')+(status.error?' '+status.error:'');
  if(!r.preview){try{r.preview=mountPreview({host:previewHost,descriptor:status.descriptor,epochToken:status.epochToken,env,maxObservations:status.maxObservations});}catch(e){unsupported.title+=' 表示準備失敗：'+e.message;}}
  if(!runner||!r.preview)return;
  const projection=offered??r.session?.lastProjection?.();
  const matching=projection&&projection.epochToken===status.epochToken&&sameEpoch(r,projection.descriptor)&&projection.revision===count&&projection.projection?.domains?.[0]?.canonicalObservations===count;
  const runnerStopped=['failed','aborted'].includes(runner.phase);
  if(runnerStopped){r.artFailed=true;r.art?.cancel();artToggle.hidden=!r.art;artNotice.hidden=false;artNotice.textContent='観測処理が停止しました。立体表示は保留です。';}
  // The session emits projection immediately before status; submit it once,
  // only when its revision corresponds to the independently verified runner.
  if(matching&&!runnerStopped&&projection.sequence!==r.lastProjectionSequence){
   r.lastProjectionSequence=projection.sequence;void Promise.resolve(r.preview.submit(runner,projection.projection)).catch(()=>{});
  }else if(runnerStopped||!matching){
   const signature=JSON.stringify([runner.phase,count,verified,analyzed]);
   if(signature!==r.lastStatusSignature){r.lastStatusSignature=signature;void Promise.resolve(r.preview.submit(runner)).catch(()=>{});}
  }
  scheduleLayout();
 }
 function updateCompact(r,s){
  if(disposed||observationRun!==r||!sameEpoch(r,s))return;
  const rate=s.sampleRate,raw=s.raw?.verifiedFrames??0,C=s.C?.throughFrame??0,T=s.T?.count??0,L=s.L?.count??0;
  const label={ 'waiting-ack':'確定録音を待機',initializing:'独立解析準備',running:'解析中','pressure-held':'録音優先・解析保留','awaiting-seal':'録音停止確認待ち',draining:'確定区間を解析中',complete:'解析完了',failed:'解析停止・要照合',cancelled:'解析保留','recovery-needed':'保存照合が必要','no-epoch':'確定録音なし'}[s.phase]??'解析準備';
  unsupported.textContent='長時間試験：'+label+' ｜ 照合 '+duration(raw,rate)+' ｜ C '+duration(C,rate)+' ｜ T '+T+' / L '+L+' ｜ 公式世界：未反映';
  unsupported.title='独立した数値観測。D小庭・公式世界への反映なし。'+(s.error?' '+s.error:'')+(s.pressure?.reason?' '+s.pressure.reason:'');scheduleLayout();
 }
 function beginObservation(ids,compact=false){
  retireObservation();details.open=false;unsupported.title='';
  unsupported.textContent=createObservationSession?'解析：確定録音を待機 ｜ 公式世界：未反映':'解析：未接続 ｜ 公式世界：未反映';
  if(compact&&createCompactSession){const r={ids,compact:true,session:null,preview:null,art:null};observationRun=r;unsupported.textContent='長時間試験：確定録音を待機 ｜ 公式世界：未反映';try{r.session=createCompactSession({...ids,env,onStatus:s=>updateCompact(r,s)})}catch(e){unsupported.textContent='長時間試験：準備できません ｜ 公式世界：未反映';unsupported.title=e.message;observationRun=null}return}
  if(!createObservationSession)return;
  const r={ids,session:null,preview:null,art:null,artFailed:false,latestHead:null,lastProjectionSequence:null,lastStatusSignature:null};observationRun=r;
  try{
   r.session=createObservationSession({onStatus:s=>updateObservation(r,s),onProjection:p=>{if(r.session)updateObservation(r,r.session.state(),p);},onVerifiedHead:h=>onArtHead(r,h)});
  }catch(e){unsupported.textContent='解析：準備できません ｜ 公式世界：未反映';unsupported.title=e.message;observationRun=null;}
 }
 function observationCaptureState(s){const r=observationRun;if(r?.compact&&sameEpoch(r,s))try{r.session?.notifyCaptureState(s)}catch{}}
 function observationDurable(e){
  const r=observationRun;if(!r||!sameEpoch(r,e?.meta))return;
  // notifyDurable treats this as a wake hint. Its reader verifies IndexedDB.
  try{r.session?.notifyDurable(e);}catch(e){unsupported.title='解析の通知を受け取れません：'+e.message;}
 }
 function settleObservation(result){
  const r=observationRun;if(!r?.session||!sameEpoch(r,result))return;
  settlingObservation=true;if(r.compact){cancelCompact.hidden=false;hideButton.hidden=true;cancelCompact.title="録音は停止済み。解析のみ保留して保存済み区間を維持します。";}
  void (async()=>{
   try{const state=await r.session.settle(result);if(r.compact){updateCompact(r,state);return}updateObservation(r,state);
    if(observationRun===r&&!state?.descriptor)unsupported.textContent=(result.status==='recovery-needed'||result.receiptUncertain?'解析：要照合（確定範囲未確認）':'解析：完全な確定観測なし')+' ｜ 公式世界：未反映';
   }catch(e){if(observationRun===r){unsupported.textContent='解析：要照合 ｜ 公式世界：未反映';unsupported.title=e.message;}}
   finally{if(observationRun===r){settlingObservation=false;cancelCompact.hidden=true;hideButton.hidden=false;if(r.compact&&!active)releaseRecorderLock();if(!disposed){gateChanged();syncPrep();scheduleLayout();}}}
  })();
 }
 function setDetail(s){
  const totalReceived=s.receivedFrames??0,totalDurable=s.durableFrames??0;
  let t=(s.sampleRate?number(s.sampleRate)+' Hz / '+s.channels+' ch\n':'入力未確認\n')+'受領 '+number(totalReceived)+' frames\n保全 '+number(totalDurable)+' frames\n未確認差 '+number(Math.max(0,totalReceived-totalDurable))+' frames';
  if(s.firstContextFrame!=null)t+='\n保全範囲 ['+number(s.firstContextFrame)+', '+number(s.durableContextEnd)+')';
  if(s.reason)t+='\n'+(reasons[s.reason]??s.reason);
  if(s.unknownTail)t+='\n未知末尾を含む完了録音ではありません。';
  if(s.receiptUncertain)t+='\n保存応答未確定。照合してから次へ。';
  if(s.error)t+='\n'+s.error;
  if(s.sessionId)t+='\n'+s.sessionId+' / '+s.epoch;
  detail.textContent=t;
 }
 function show(s){
  lastState=s;hud.hidden=false;
  phase.textContent=labels[s.status]??s.status;hud.dataset.state=s.status;
  receivedTime.textContent=duration(s.receivedFrames,s.sampleRate);durableTime.textContent=duration(s.durableFrames,s.sampleRate);
  receivedTime.title=number(s.receivedFrames??0)+' frames';durableTime.title=number(s.durableFrames??0)+' frames';
  stopButton.title=(labels[s.status]??s.status)+' ｜ 受領 '+receivedTime.textContent+' ｜ 保全 '+durableTime.textContent;
  setDetail(s);
  stopButton.hidden=!active;stopButton.disabled=!active||['stopping','draining'].includes(s.status);
  endActions.hidden=active||(!lastResult&&s.status!=='error');labLink.hidden=!lastResult;
  if(lastPhase!==s.status){lastPhase=s.status;scheduleLayout();}
  syncPrep();
 }
 function makeController(){
  return createCapture({env,onState:s=>{observationCaptureState(s);if(active&&!disposed)show(s);},onDurable:r=>{observationDurable(r);safe(onDurable,r);},
   onAvailability:s=>{
    if(!active&&closePending&&s.canStart){closePending=false;releaseOutput();gateChanged();}
    safe(onAvailability,{...s,...gateStatus()});syncPrep();
   },onResult:r=>{
    settleObservation(r);active=false;closePending=!controller?.canStart;release({keepOutput:closePending,keepLock:compactDrainHeld()});lastResult=structuredClone(r);
    if(!disposed){show(r);labLink.href=recoveryHref(r);labLink.hidden=false;endActions.hidden=false;stopButton.hidden=true;scheduleLayout();}
    gateChanged();safe(onResult,r);
   }});
 }
 function syncPrep(){
  if(!prep)return;
  const p=prep,long=p.long.checked,allowed=callerAllows()&&!active&&!closePending&&!settlingObservation&&!controller?.needsRecovery;
  const consent=!long||p.consent.checked,capacity=!(p.estimate?.fitsEstimate===false);
  p.consentWrap.hidden=!long;
  p.prepare.disabled=!allowed||!consent||!capacity||preparing||prepared||p.estimating;
  p.start.disabled=!allowed||!consent||!capacity||preparing||!prepared||!outputHeld||monotonic()<outputReadyAt||!controller?.canStart||p.estimating;
  p.release.disabled=active||!prepared||preparing;
  p.short.disabled=p.long.disabled=p.consent.disabled=active||preparing;if(p.compact)p.compact.disabled=active||preparing||prepared;
  if(!allowed&&!active&&!preparing&&(!callerAllows()||closePending||settlingObservation||controller?.needsRecovery))p.message.textContent=controller?.needsRecovery?'未確認の録音があります。先に試験室で保存確認を行ってください。':'ほかの録音・処理の終了を待ってください。';
 }
 async function estimate(p){
  const serial=++p.estimateSerial,seconds=p.long.checked?600:120;p.estimating=true;syncPrep();
  const maxBytes=192000*2*4*seconds;
  try{
   let q;if(controller?.estimateCapacity)q=await controller.estimateCapacity({maxSeconds:seconds,maxBytes});
   else{const n=await env.navigator?.storage?.estimate?.();const available=n&&Number.isFinite(n.quota)&&Number.isFinite(n.usage)?Math.max(0,n.quota-n.usage):null;q={availableBytes:available,fitsEstimate:available==null?null:available>=48000*2*4*seconds};}
   if(prep!==p||serial!==p.estimateSerial)return;
   p.estimate=q;p.capacity.textContent='48kHz stereo概算：'+bytes(48000*2*4*seconds)+' / 空き推定：'+bytes(q.availableBytes)+(q.fitsEstimate===false?'（予定容量不足）':'（保証ではありません）');
  }catch{if(prep===p&&serial===p.estimateSerial){p.estimate=null;p.capacity.textContent='容量推定は利用できません。保存失敗時は安全停止します。';}}
  finally{if(prep===p&&serial===p.estimateSerial){p.estimating=false;syncPrep();}}
 }
 async function prepare(p){
  if(prep!==p||preparing||active||closePending||settlingObservation||prepared||!callerAllows()||p.estimating||p.estimate?.fitsEstimate===false||p.long.checked&&!p.consent.checked)return;
  const token=prepEpoch;preparing=true;p.message.textContent='保存先・録音排他を準備中…';syncPrep();
  try{
   if(!await acquire(token)){if(prep===p)p.message.textContent='別のタブが録音準備中です。';return;}
   if(disposed||prep!==p||token!==prepEpoch){release();return;}
   outputHeld=true;const quiet=onPrepareOutput();if(!quiet||quiet.then||!Number.isFinite(quiet.settleMs)||quiet.settleMs<0)throw Error('再生出力の停止を確認できません。');
   if(!outputHeld||disposed||prep!==p||token!==prepEpoch){release();return;}outputReadyAt=monotonic()+Math.max(500,quiet.settleMs);
   controller??=makeController();
   if(!await controller.prepare())throw Error('保存先を準備できません。');
   if(disposed||prep!==p||token!==prepEpoch){release();return;}
   p.message.textContent='再生出力を停止しました。音の残りを待っています…';
   while(monotonic()<outputReadyAt&&outputHeld&&prep===p&&token===prepEpoch&&!disposed)await new Promise(r=>setTimeout(r,Math.min(100,Math.max(1,outputReadyAt-monotonic()))));
   if(disposed||prep!==p||token!==prepEpoch||!outputHeld){release();return;}
   prepared=true;p.message.textContent='準備済み。録音ボタンまでマイクは起動しません。外部の音は録音されます。';
   await estimate(p);
   if(p.estimate?.fitsEstimate===false){release();p.message.textContent='予定容量不足のため準備を解除しました。';}
  }catch(e){release();if(prep===p)p.message.textContent=e?.message??String(e);}
  finally{preparing=false;syncPrep();}
 }
 async function start(p){
  if(prep!==p||!prepared||!outputHeld||monotonic()<outputReadyAt||preparing||active||closePending||settlingObservation||!callerAllows()||!controller?.canStart||p.estimating||p.estimate?.fitsEstimate===false||p.long.checked&&!p.consent.checked)return;
  const seconds=p.long.checked?600:120,ids=identity(env);
  // Recheck the caller's short-capture/processing gate on the same stack.
  active=true;lastResult=null;closePending=false;gateChanged();
  try{
   const stopAudio=onBeforeStart();
   if(stopAudio===false||stopAudio?.then)throw Error('再生停止を同期的に確認できません。');
   beginObservation(ids,p.compact?.checked===true);
   show({status:'requesting',sessionId:ids.sessionId,epoch:ids.epoch,receivedFrames:0,durableFrames:0});
   p.message.textContent='明示操作で録音を開始します。';
   // No await before invoking capture.start; browser user activation survives.
   const started=await controller.start({...ids,maxSeconds:seconds,maxBytes:192000*2*4*seconds,credits:2});
   if(started&&active)safe(onStarted,{...ids,maxSeconds:seconds});
   else if(active){retireObservation();active=false;closePending=!!controller.closeIssue;release({keepOutput:closePending});gateChanged();show({status:'error',...ids,error:'録音を開始できませんでした。'});if(prep===p)p.message.textContent='録音開始に失敗しました。';}
  }catch(e){if(active){retireObservation();active=false;release();gateChanged();}show({status:'error',...ids,error:e.message});if(prep===p)p.message.textContent=e.message;}
  finally{syncPrep();}
 }
 function closePreparation(){
  prepEpoch++;const p=prep;prep=null;p?.section.remove();
  // Closing the user's preparation modal after explicit Start must NOT stop
  // the recorder or release its lock. Before Start it releases unused prep.
  if(!active&&!closePending)release({keepLock:compactDrainHeld()});
 }
 function openPreparation(container){
  if(!container||disposed)throw Error('Inline preparation needs a modal/body container');
  closePreparation();
  const section=create(doc,'section','m10-inline-prep');section.setAttribute('aria-label','ライブ録音の準備');
  const title=create(doc,'h3','','歩きながら音を録る（G3 試験）');
  const note=create(doc,'p','','録音は別の端末内台帳に保全します。確定PCMを検証して独立した観測の小庭に表示します。公式世界を変更せず探索できます。録音中は音を再生せず、マイク音を返しません。');
  const options=create(doc,'fieldset','m10-inline-options'),legend=create(doc,'legend','','録音上限');
  const group='m10-inline-duration-'+(++prepEpoch);
  const choice=(value,label)=>{const wrap=create(doc,'label','m10-inline-choice'),input=create(doc,'input');input.type='radio';input.name=group;input.value=String(value);wrap.append(input,create(doc,'span','',label));return {wrap,input};};
  const one=choice(120,'標準：2分'),two=choice(600,'実験：10分');one.input.checked=true;options.append(legend,one.wrap,two.wrap);
  const consentWrap=create(doc,'label','m10-inline-consent'),consent=create(doc,'input');consent.type='checkbox';consentWrap.append(consent,create(doc,'span','','10分の試験録音に同意する（前景を維持・端末容量を使用）'));consentWrap.hidden=true;
  const compactWrap=create(doc,'label','m10-inline-consent'),compact=create(doc,'input');compact.type='checkbox';compact.checked=false;compactWrap.hidden=!createCompactSession;compactWrap.append(compact,create(doc,'span','','長時間数値観測 C/T/L（実験、D小庭の代わり。録音優先で遅延します）'));
  const capacity=create(doc,'p','m10-inline-capacity','容量を確認中…'),message=create(doc,'p','m10-inline-message','録音の準備で再生出力を止め、少し待ちます。開始を押すまではマイクは起動しません。');message.setAttribute('role','status');
  const buttons=create(doc,'div','m10-inline-prep-actions'),prepareButton=button(doc,'m10-inline-prepare','録音の準備'),releaseButton=button(doc,'m10-inline-release','準備解除'),startButton=button(doc,'m10-inline-start','● 録音を始める');buttons.append(prepareButton,releaseButton,startButton);
  const caution=create(doc,'small','','画面を離れた場合・保存の滞留・マイクの中断時は安全停止します。未確認の末尾を無音として記録しません。端末保存は外部バックアップではありません。');
  section.append(title,note,options,consentWrap,compactWrap,capacity,buttons,message,caution);
  if(lastResult&&!active){const link=create(doc,'a','m10-inline-prep-lab','前回録音の保存確認');link.href=recoveryHref(lastResult);section.append(link);}
  container.append(section);const p={section,short:one.input,long:two.input,consentWrap,consent,compact,capacity,message,prepare:prepareButton,release:releaseButton,start:startButton,estimate:null,estimating:false,estimateSerial:0};
  prep=p;
  for(const x of [p.short,p.long])x.addEventListener('change',()=>{if(!p.long.checked)p.consent.checked=false;void estimate(p);syncPrep();});
  p.consent.addEventListener('change',syncPrep);p.prepare.addEventListener('click',()=>void prepare(p));p.release.addEventListener('click',()=>{release();p.message.textContent='録音準備を解除しました。';syncPrep();});
  p.start.addEventListener('click',()=>void start(p));void estimate(p);syncPrep();return section;
 }
 function stop(){if(active)return controller?.stop()??false;return false;}
 listen(stopButton,'click',stop);listen(cancelCompact,'click',()=>{const r=observationRun;if(!active&&r?.compact&&settlingObservation)r.session?.cancel()});listen(hideButton,'click',()=>{if(!active&&!compactDrainHeld()){closeArt();hud.hidden=true;}});
 listen(doc,'visibilitychange',()=>{if(doc.hidden&&!active){closePreparation();}});
 listen(env,'pagehide',()=>{retireObservation();controller?.cancel();if(!active){release({keepOutput:closePending});gateChanged();}});
 async function dispose(){
  if(disposed)return;disposed=true;retireObservation();closePreparation();controller?.cancel();await controller?.dispose?.();if(!active)release({keepOutput:closePending});
  for(const off of listeners.splice(0))off();rObserver?.disconnect();mObserver?.disconnect();if(layoutId!==null)caf(layoutId);hud.remove();safeProbe.remove();
 }
 return {openPreparation,closePreparation,stop,dispose,refreshGate:syncPrep,layout:scheduleLayout,hud,
  get active(){return active;},get closePending(){return closePending||settlingObservation;},get closeIssue(){return controller?.closeIssue??null;},get lastResult(){return lastResult?structuredClone(lastResult):null;},get state(){return lastState?structuredClone(lastState):null;}};
}
