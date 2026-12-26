// M9 UI projection only. No world, audio, storage, or navigation changes.
// Existing action handlers remain the sole side-effect authorities.
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const nonemptyId=x=>typeof x==='string'&&x.length>0;
const make=(doc,tag,text,cls)=>{const el=doc.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
let reasonSerial=0;
const reasons=new WeakMap();
function bindReason(button,reason,visible) {
 const doc=button.ownerDocument;
 let note=reasons.get(button);
 if(!note){note=make(doc,'small',null,'m9-control-reason');note.id='m9-control-reason-'+(++reasonSerial);reasons.set(button,note);}
 const oldTitle=note.textContent;
 note.textContent=visible?reason||'この状態では操作できません。':'';
 note.hidden=!visible;
 const ids=(button.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==note.id);
 if(visible)ids.push(note.id);
 if(ids.length)button.setAttribute('aria-describedby',ids.join(' '));else button.removeAttribute('aria-describedby');
 if(visible)button.title=note.textContent;else if(button.title===oldTitle)button.removeAttribute('title');
 return note;
}
/** A reason is visible below an inactive command, not only on mouse hover. */
export function setReason(button,reason){
 if(!button)return null;
 const disabled=button.disabled===true,note=bindReason(button,nonempty(reason)?reason:'この状態では操作できません。',disabled);
 if(button.parentNode&&note.parentNode!==button.parentNode)button.after(note);
 return note;
}

export function flowerActionModel(model={}){
 const selected=nonemptyId(model.selectedId)?model.selectedId:null,actual=nonemptyId(model.playingId)?model.playingId:null;
 const active=!!actual, pending=active&&model.playingPending===true, same=active&&actual===selected;
 const canListen=!!selected&&model.canListen===true&&!same;
 const canCompare=!!selected&&model.canCompare===true;
 const canScore=!!selected&&model.canScore===true;
 return {
  selectedId:selected,playingId:actual,isActive:active,isSame:same,pending,
  listen:{enabled:canListen,label:same?(pending?'再生準備中':'この音を再生中'):'聴く',reason:same?'選んだ音を'+(pending?'準備しています。':'聴いています。止めるには「停止」を押してね。'):model.listenReason||(!selected?'音のかけらを選んでね。':'元の録音を試聴できません。')},
  compare:{enabled:canCompare,label:'似た音',reason:model.compareReason||(!selected?'音のかけらを選んでね。':'この音の比較は現在利用できません。')},
  score:{enabled:canScore,label:'譜面に追加',reason:model.scoreReason||(!selected?'音のかけらを選んでね。':'現在は譜面に加えられません。')},
  playback:active?(pending?'再生準備中：':'再生中：')+(nonempty(model.playingLabel)?model.playingLabel:'選択とは別の音'):null
 };
}
function initActionButton(button,cls){
 button.classList.add(cls);button.type='button';
}
function newButton(doc,id,label,cb){
 const b=make(doc,'button',label,'m9-action');b.id=id;b.type='button';b.addEventListener('click',e=>{if(!b.disabled&&!b.hidden)cb?.(e);});return b;
}
/** Decorate existing selection, leaving the original micro/details, play and add-score events intact. */
export function mountFlowerActions(selection,{onSimilar,onStop}={}){
 const doc=selection.ownerDocument;
 if(selection.dataset.m9Actions==='true')throw new Error('selection actions already mounted');
 const play=selection.querySelector('#playBtn'),score=selection.querySelector('#addScoreBtn');
 if(!play||!score)throw new Error('selection action controls missing');
 selection.dataset.m9Actions='true';
 const row=make(doc,'div',null,'m9-flower-action-row');row.setAttribute('aria-label','選んだ音の操作');
 const similar=newButton(doc,'similarBtn','似た音',onSimilar),stop=newButton(doc,'selectionStopBtn','停止',onStop);
 initActionButton(play,'m9-action');initActionButton(score,'m9-action');
 const status=make(doc,'div',null,'m9-flower-play-status');status.id='selectionPlayingStatus';status.hidden=true;
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const actionNote=make(doc,'p',null,'m9-flower-action-note');actionNote.id='selectionActionReason';actionNote.hidden=true;
 row.append(play,similar,score,stop);selection.append(row,status,actionNote);
 const handle={selection,row,play,similar,score,stop,status,actionNote};return handle;
}
export function updateFlowerActions(h,model){
 if(!h)return;
 const m=flowerActionModel(model);
 const update=(b,s,label)=>{b.disabled=!s.enabled;b.textContent=s.label;b.setAttribute('aria-label',label);b.title=s.enabled?label:s.reason;};
 update(h.play,m.listen,'選んだ元録音を聴く');update(h.similar,m.compare,'選んだ音の近い音を比較');update(h.score,m.score,'選んだ音を譜面の末尾へ追加');
 h.stop.hidden=!m.isActive;h.stop.disabled=!m.isActive;h.stop.setAttribute('aria-label','現在の再生を停止');
 h.status.hidden=!m.playback;
 if(h.status.textContent!==(m.playback||''))h.status.textContent=m.playback||'';
 const reasonList=m.selectedId?[...(!m.isSame?[m.listen]:[]),m.compare,m.score].filter(x=>!x.enabled).map(x=>x.reason).filter(Boolean):[];
 const reason=[...new Set(reasonList)].join(' ');
 h.actionNote.hidden=!reason;h.actionNote.textContent=reason;
 for(const b of [h.play,h.similar,h.score]){if(reason&&b.disabled)b.setAttribute('aria-describedby',h.actionNote.id);else b.removeAttribute('aria-describedby');}
 h.selection.classList.toggle('m9-has-selected',!!m.selectedId);
 h.selection.classList.toggle('m9-has-playing',m.isActive);
 return m;
}

const phaseNames=new Set(['start','stop','add','wait','reconcile','world']);
const acceptedOutcomes=new Set(['not-added','unknown','durable-success','durable-view-failure','ephemeral-success','ephemeral-view-failure']);
/** Explicit resulting state, never infer persistence solely from a file. */
export function captureActionModel(model={}){
 const status=model.status||'idle',outcome=acceptedOutcomes.has(model.outcome)?model.outcome:null;
 const live=['requesting','recording','stopping'].includes(status),interrupted=['ready','error'].includes(status);
 const afterSuccess=outcome==='durable-success'||outcome==='durable-view-failure'||outcome==='ephemeral-success'||outcome==='ephemeral-view-failure';
 let phase=phaseNames.has(model.phase)?model.phase:null;
 if(!phase){
  if(model.adding)phase='wait';
  else if(outcome==='unknown')phase='reconcile';
  else if(outcome==='durable-view-failure'&&model.canReconcile)phase='reconcile';
  else if(afterSuccess)phase='world';
  else if(status==='recording')phase='stop';
  else if(live)phase='wait';
  else if(model.hasResult)phase='add';
  else if(interrupted&&status==='ready')phase='wait';
  else phase='start';
 }
 // Fail shut in transient or uncertain states. Explicit override may not make an unsafe action active.
 if(model.adding||status==='requesting'||status==='stopping')phase='wait';
 else if(outcome==='unknown'&&phase!=='reconcile')phase='reconcile';
 else if(afterSuccess&&phase!=='world'&&!(outcome==='durable-view-failure'&&model.canReconcile&&phase==='reconcile'))phase='world';
 // A result just arrived in the previous primary-button slot: don't expose
 // Add until the short intentional-gesture guard has elapsed.
 else if(model.reviewingResult===true&&model.hasResult===true&&!live&&!afterSuccess&&outcome!=='unknown'&&(outcome===null||outcome==='not-added'))phase='wait';
 const state={
  phase,
  live,
  primary:{
   start:{label:'録音を始める',enabled:model.canStart===true&&!live&&!model.hasResult&&!outcome,description:'押すとマイクの許可を確認し、音を録り始めます。'},
   stop:{label:'録音を止める',enabled:status==='recording',description:'録音を止めます。世界へ追加するかは、そのあと選べます。'},
   add:{label:'世界へ音を加える',enabled:model.hasResult===true&&model.reviewingResult!==true&&!live&&!model.adding&&model.canAdd===true&&(outcome===null||outcome==='not-added'),description:'この録音が世界の一部になります。一件だけを後から消すことはできません。'},
   wait:{label:model.adding?'世界に音を加えています…':status==='requesting'?'マイクの許可を待っています…':status==='stopping'||model.reviewingResult?'録音した音を確認しています…':'確認中',enabled:false,description:model.reviewingResult?'録れた音はこの画面にあります。少し待つと追加するか選べます。':'この状態が変わるまで少し待ってね。'},
   reconcile:{label:'保存を確認する',enabled:model.canReconcile===true&&!live&&!model.adding,description:'この画面の元WAVを残したまま、保存台帳を読み直します。'},
   world:{label:'世界へ戻る',enabled:model.canWorld!==false&&!live&&!model.adding&&afterSuccess,description:outcome?.includes('view-failure')?'表示更新は失敗しました。再読み込みする前に元WAVを手元へ保存できます。':'追加した音の結果を確認できます。'}
  }
 };
 const p=state.primary[phase],override=nonempty(model.blockedReason)?model.blockedReason:null;
 if(!p.enabled&&override)p.description=override;
 const pendingWav=model.hasResult===true;
 const ephemeral=outcome?.startsWith('ephemeral')||model.storageMode==='ephemeral';
 state.pendingNote=model.adding?'追加の結果が分かるまで、元WAVはこの画面に残します。':outcome==='unknown'?'成否は確認中です。再読み込み・再追加・破棄はまだ行わないでね。元WAVはこの画面で保存できます。':afterSuccess?(ephemeral?(outcome==='ephemeral-view-failure'?'一時表示に失敗しました。追加の表示状態は未確認です。元WAVは手元へ保存してね。':'一時モードに追加しました。元WAVは端末保存されていません。先に手元へ保存してね。'):outcome==='durable-view-failure'?'端末への追加は完了しています。画面の表示だけを更新できませんでした。':'端末に保存済みです。'):'「世界へ音を加える」までは観測台帳に保存しません。ページを閉じたり再読込すると未追加の録音は失われます。先に元WAVを手元へ保存できます。';
 state.hasResult=pendingWav;
 return state;
}
/** Relocates the original buttons, allowing existing tests and handlers to keep their IDs. */
export function mountCapturePrimary(card,{onReconcile,onWorld}={}){
 const doc=card.ownerDocument,start=card.querySelector('#captureStart'),stop=card.querySelector('#captureStop'),add=card.querySelector('#captureAdd'),cancel=card.querySelector('#captureCancel'),ready=card.querySelector('#captureReady');
 if(!start||!stop||!add||!cancel||!ready)throw new Error('capture action controls missing');
 const oldButtons=start.parentNode;
 const shell=make(doc,'div',null,'m9-capture-primary');
 const note=make(doc,'p',null,'m9-capture-primary-note');note.id='m9CaptureActionReason';
 const wait=newButton(doc,'captureWaitPrimary','確認中',null);wait.disabled=true;
 const reconcile=newButton(doc,'captureReconcile','保存を確認する',onReconcile);
 const world=newButton(doc,'captureReturnWorld','世界へ戻る',onWorld);
 const buttons={start,stop,add,wait,reconcile,world};
 for(const b of Object.values(buttons)){b.classList.add('m9-primary-action');b.setAttribute('aria-describedby',note.id);b.hidden=true;shell.append(b);}
 shell.append(note);oldButtons.before(shell);oldButtons.classList.add('m9-capture-secondary');ready.classList.add('m9-capture-secondary');
 const advice=ready.querySelector('p');if(advice)advice.id='m9CapturePendingNote';
 const h={buttons,cancel,ready,note,advice,shell,callbacks:{reconcile:typeof onReconcile==='function',world:typeof onWorld==='function'}};
 return h;
}
export function updateCapturePrimary(h,model){
 if(!h)return;
 const state=captureActionModel(model);
 const p=state.primary[state.phase];
 for(const [k,b] of Object.entries(h.buttons)){
  const chosen=k===state.phase;
  b.hidden=!chosen;
  b.disabled=!chosen||!state.primary[k].enabled||(k==='world'||k==='reconcile')&&!h.callbacks[k];
  if(b.textContent!==state.primary[k].label)b.textContent=state.primary[k].label;
  b.dataset.m9Phase=k;
 }
 h.shell.dataset.phase=state.phase;
 h.note.textContent=p.description;
 h.cancel.hidden=!state.live;
 if(h.advice)h.advice.textContent=state.pendingNote;
 return state;
}

/** The "observe" and "record" areas are distinct; commands preserve old callbacks and identity. */
export function mountObservatoryShelf(parent,sections){
 const doc=parent.ownerDocument,shelf=make(doc,'div',null,'observatory-shelf m9-observatory-shelf');
 for(const section of sections??[]){
  const area=make(doc,'section',null,'m9-observatory-area');area.dataset.kind=section.kind||'observe';
  area.append(make(doc,'h3',section.label));if(nonempty(section.description))area.append(make(doc,'p',section.description,'m9-observatory-desc'));
  for(const group of section.groups??[]){
   const d=make(doc,'details',null,'observatory-group'),title=make(doc,'summary',group.label);
   title.dataset.dockIcon=group.icon||'observe';d.append(title);if(group.open)d.open=true;
   const commands=make(doc,'div',null,'observatory-commands');if(nonempty(group.description))commands.append(make(doc,'p',group.description,'m9-observatory-desc'));
   for(const c of group.commands??[]){
    const b=c?.button??c;if(!b)continue;
    const wrapper=make(doc,'div',null,'m9-observatory-command');wrapper.append(b);commands.append(wrapper);
    setReason(b,c?.reason);
   }
   d.append(commands);area.append(d);
  }
  shelf.append(area);
 }
 parent.prepend(shelf);return shelf;
}
