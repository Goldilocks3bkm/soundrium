// Compact recording controls for the real root app. Reuses the original
// duration and capture controls; there is still exactly one capture gateway.
export function mountRootRecordingStrip(main,root,doc,onBegin=()=>{}){
 const el=id=>root.getElementById(id);
 const strip=doc.createElement('section');strip.id='rootRecordingStrip';
 const time=doc.createElement('div');time.className='strip-time';
 const label=doc.createElement('label');label.htmlFor='duration';label.textContent='録音時間';
 const count=doc.createElement('span');count.className='strip-count';
 const timeValue=doc.createElement('strong');timeValue.id='stripDuration';count.append(timeValue,el('captureCount'));
 time.append(label,el('duration'),count);
 const primary=doc.createElement('button');primary.type='button';primary.id='primaryRecord';primary.textContent='● 録音開始';primary.disabled=true;
 const details=doc.createElement('button');details.type='button';details.id='recordDetails';details.textContent='詳細';details.setAttribute('aria-expanded','false');
 const actions=doc.createElement('div');actions.className='strip-actions';actions.append(primary,details);
 const status=doc.createElement('div');status.id='stripStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 strip.append(time,actions,status,el('basicPlanWarning'),el('basicCaptureWarning'));
 main.prepend(strip);
 // The original labels/fields remain for detailed manual entry and the
 // original handlers are untouched. Only the primary dispatch is projected.
 primary.onclick=()=>{
  const target=['prepare','start','stop'].map(el).find(b=>!b.hidden&&!b.disabled);
  if(!target)return;
  if(target.id==='prepare'||target.id==='start')onBegin();
  target.click();
 };
 return {primary,details,strip};
}
export function syncRootRecordingStrip(root,{phase,locked,active,received,seconds,visibleSeconds,pressure,previewDisabled,worldJob,finalizing,issue}){
 const el=id=>root.getElementById(id),primary=el('primaryRecord');
 if(!primary)return;
 const duration=Number(el('duration').value),m=Math.floor(duration/60),s=duration%60;
 el('stripDuration').textContent=(m?m+'分':'')+(s||!m?s+'秒':'');
 let target, label;
 if(phase==='starting'||phase==='recording'){target=el('stop');label='■ 停止';}
 else if(phase==='prepared'){target=el('start');label='● 録音開始';}
 else if(active){label=phase==='recovery-needed'?'要照合':phase==='preparing'?'準備中…':'保存中…';}
 else if(finalizing||worldJob&&worldJob!=='load'){label='世界を育成中…';}
 else {target=el('prepare');label='● 録音開始';}
 primary.textContent=label;primary.disabled=!target||target.disabled||target.hidden;
 primary.dataset.recording=String(phase==='recording'||phase==='starting');
 el('rootRecordingStrip').dataset.needsAttention=String(['recovery-needed','held','interrupted'].includes(phase)||!!issue);
 // Compact, truthful display of distinct record/visible frontiers.
 const elapsed=Number.isFinite(received)?Math.floor(received):0;
 const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
 const shown=Number.isFinite(visibleSeconds)?' ｜ 景色 '+clock(Math.floor(visibleSeconds)):'';
 let state=phase==='recording'?clock(elapsed)+' / '+clock(seconds||duration)+shown+(pressure?' ｜ 録音優先':previewDisabled?' ｜ 景色更新保留':!shown?' ｜ 景色準備中':''):
  phase==='starting'?'マイクの許可を確認中':
  phase==='prepared'?'準備完了。録音開始を押してね。':
  phase==='preparing'?'録音の保全先を準備中':
  phase==='stopping'||phase==='draining'?'原音を保全中。景色はそのまま。':
  phase==='recovery-needed'?'録音履歴から照合してください':
  (finalizing||worldJob&&worldJob!=='load')?'保存済みの音から世界を育成中':
  phase==='interrupted'?'録音は中断。原音の確認は詳細へ':
  phase==='complete'?'録音を保全しました'+shown:
  locked?'準備中…':'音を録ると、世界が育ちます';
 if(phase==='held')state=el('message').textContent||'録音準備を確認してください';
 if(issue&&!active&&!finalizing&&!worldJob)state=issue;
 if(el('stripStatus').textContent!==state)el('stripStatus').textContent=state;
}
