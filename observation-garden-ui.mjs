import {prepareObservationGarden,projectObservationGarden,paintObservationGarden,hitObservationGarden,gardenDomains} from './observation-garden.mjs';
import {makeNavigation,setNavigationMode,resetNavigation,moveNavigation,lookNavigation,focusNavigation,projectExplorationGarden,paintExplorationGarden,hitExplorationGarden} from './observation-exploration.mjs';
// Only a temporary panel view. Repaint on an event, or at a bounded rate
// while a movement control is held. No perpetual animation.
export function renderObservationGarden(body,{world,mode,measurementById,viewState={},selected,onSelect,labelFor=id=>id,allowNumeric=false}={}){
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
 const domains=gardenDomains(world);if(!domains.length){body.append(el('p','この定規で配置できる観測がありません。未観測は形にしません。'));return}
 if(!domains.some(d=>d.id===viewState.domain))viewState.domain=domains[0].id;
 viewState.navigation=setNavigationMode(viewState.navigation,viewState.navigation?.mode??'overview');
 const grid=()=>{const e=el('div');e.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:8px 0;';return e};
 const select=el('select');select.setAttribute('aria-label','独立した比較領域');
 for(let i=0;i<domains.length;i++){const d=domains[i],o=el('option','領域 '+(i+1)+' ／ '+d.count+'点');o.value=d.id;o.selected=d.id===viewState.domain;select.append(o)}
 select.style.cssText='width:100%;margin-bottom:6px;';
 const canvas=el('canvas');canvas.width=600;canvas.height=380;canvas.style.cssText='width:100%;max-width:720px;height:auto;touch-action:none;';canvas.tabIndex=0;
 canvas.setAttribute('aria-label','独立した立体観測庭。移動ボタン、ドラッグで見回し、または観測選択欄で操作できます。');
 const list=el('select');list.setAttribute('aria-label','観測を選択');
 const note=el('p'),status=el('p');status.setAttribute('role','status');
 const ctx=canvas.getContext('2d');
 let plan,p,raf=null,hold=null,drag=null,skipClick=false,disposed=false;
 const current=()=>viewState.navigation.mode;
 const live=()=>!disposed&&canvas.isConnected!==false&&!document.hidden;
 function draw(){
  if(!ctx||!plan||!live())return;
  try{
   if(current()==='overview'){
    p=projectObservationGarden(plan,{width:canvas.width,height:canvas.height,...viewState,selected});
    paintObservationGarden(ctx,p);status.textContent='俯瞰：元の独立投影と全配置点。';
   }else{
    p=projectExplorationGarden(plan,{width:canvas.width,height:canvas.height,navigation:viewState.navigation,selected});
    paintExplorationGarden(ctx,p);
    status.textContent=({walk:'歩く目線','sphere-out':'球の外','sphere-in':'球の内'}[current()]??'')+' ／ 視野内 '+p.visibleCount+'/'+p.totalCount+'点 ／ 花の面表示 '+p.detailedCount+'点（遠景は小点、一覧から全点を選べます）';
   }
  }catch{p=null;status.textContent='この視点の描画を表示できません。俯瞰へ戻るか、観測範囲を小さくしてね。';ctx.clearRect(0,0,canvas.width,canvas.height);}
 }
 function schedule(){
  if(raf!==null||!live())return;
  if(typeof globalThis.requestAnimationFrame!=='function'){draw();return;}
  raf=globalThis.requestAnimationFrame(()=>{raf=null;if(live())draw();});
 }
 function gestureStops(onStop){
  const win=globalThis.window??globalThis,hidden=()=>{if(document.hidden)onStop();},blur=()=>onStop();
  document.addEventListener?.('visibilitychange',hidden);win.addEventListener?.('blur',blur);
  return ()=>{document.removeEventListener?.('visibilitychange',hidden);win.removeEventListener?.('blur',blur);};
 }
 function stopHold(){
  if(!hold)return;const h=hold;hold=null;clearTimeout(h.timer);h.cleanup?.();
  try{if(h.button?.hasPointerCapture?.(h.pointerId))h.button.releasePointerCapture(h.pointerId);}catch{}
 }
 function stopDrag(cancelled=false){
  if(!drag)return;const d=drag;drag=null;d.cleanup?.();if(d.moved||cancelled)skipClick=true;
  try{if(cancelled&&canvas.hasPointerCapture?.(d.id))canvas.releasePointerCapture(d.id);}catch{}
 }
 function update(){
  stopHold();stopDrag(true);p=null;
  try{
   plan=prepareObservationGarden(world,{mode,measurementById,allowNumeric,domain:viewState.domain});
   note.textContent=(plan.numericDemo?'数値見本（録音ではない） · ':'')+'独立した立体投影 · '+plan.nodes.length+'点。領域外は重ねません。花びらは支持された帯域・形/強さ、未定義の形状項目は既定意匠（測定値ではない）。座標は固定、床・球の格子は図示用。見た目の近さ・球上の位置は音響距離や地理位置ではありません。選択点の確定済み関係だけを描きます。';
   list.replaceChildren();const blank=el('option','観測を選ぶ');blank.value='';list.append(blank);
   for(const n of plan.nodes){const o=el('option',labelFor(n.id));o.value=n.id;o.selected=n.id===selected;list.append(o);}
   draw();
  }catch{plan=null;p=null;list.replaceChildren();note.textContent='立体観測庭を表示できません。上の座標図へ戻るか、観測範囲を小さくしてね。';if(ctx)ctx.clearRect(0,0,canvas.width,canvas.height);}
 }
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.style.cssText='width:100%;min-width:0;min-height:44px;padding:3px;font-size:.78rem;line-height:1.2;';b.onclick=()=>{stopHold();fn();draw()};return b};
 const modeGrid=grid(),overview=grid(),actions=grid(),motion=grid();
 function move(f,r,dt=.11){viewState.navigation=moveNavigation(viewState.navigation,f,r,dt);schedule();}
 function look(dx,dy){viewState.navigation=lookNavigation(viewState.navigation,dx,dy);schedule();}
 function holdButton(text,f,r){
  const b=button(text,()=>move(f,r));b.style.touchAction='none';b.setAttribute('aria-label',text+'（押し続けると移動）');
  // Real pointer click starts one step and then bounded hold. Keyboard click
  // has detail==0 and does one step; avoids double motion on pointer release.
  b.onclick=e=>{if(!e||e.detail===0)move(f,r);};
  b.onpointerdown=e=>{
   if(current()==='overview'||e.button!==undefined&&e.button!==0)return;
   e.preventDefault?.();stopHold();const task={pointerId:e.pointerId,mode:current(),timer:null,button:b};hold=task;task.cleanup=gestureStops(()=>{if(hold===task)stopHold();});
   try{b.setPointerCapture?.(e.pointerId)}catch{}
   move(f,r);
   function tick(){if(hold!==task||!live()||current()!==task.mode){stopHold();return;}move(f,r,.08);task.timer=setTimeout(tick,80);}
   task.timer=setTimeout(tick,180);
  };
  for(const k of ['onpointerup','onpointercancel','onlostpointercapture','onblur'])b[k]=()=>stopHold();
  return b;
 }
 const modeButtons=[];
 for(const [id,label] of [['overview','俯瞰'],['walk','歩く目線'],['sphere-out','球の外'],['sphere-in','球の内']]){
  const b=button(label,()=>{viewState.navigation=setNavigationMode(viewState.navigation,id);if(id!=='overview'&&!(viewState.visitedNavigationModes??[]).includes(id)){const target=plan?.nodes.find(n=>n.id===selected)??plan?.nodes[0];if(target)viewState.navigation=focusNavigation(viewState.navigation,target);viewState.visitedNavigationModes=[...(viewState.visitedNavigationModes??[]),id];}stopDrag(true);skipClick=false;syncControls();});b.dataset.mode=id;modeButtons.push(b);modeGrid.append(b);
 }
 function syncControls(){
  for(const b of modeButtons){const active=b.dataset.mode===current();b.setAttribute('aria-pressed',String(active));b.style.outline=active?'2px solid #77968b':'';}
  overview.hidden=current()!=='overview';actions.hidden=motion.hidden=current()==='overview';
  overview.style.display=overview.hidden?'none':'grid';actions.style.display=motion.style.display=actions.hidden?'none':'grid';canvas.style.touchAction=current()==='overview'?'pan-y':'none';
  // Explicit display-only mode. Outside directions orbit/zoom, not surface walking.
  forward.textContent=current()==='sphere-out'?'近づく':'前へ';backward.textContent=current()==='sphere-out'?'離れる':'後ろへ';left.textContent=current()==='sphere-out'?'左へ回る':'左へ';right.textContent=current()==='sphere-out'?'右へ回る':'右へ';
  for(const b of [forward,backward,left,right])b.setAttribute('aria-label',b.textContent+'（押し続けると移動）');
 }
 overview.append(button('左へ回る',()=>viewState.yaw=(viewState.yaw??-.785)-.28),button('右へ回る',()=>viewState.yaw=(viewState.yaw??-.785)+.28),button('上から',()=>viewState.pitch=Math.min(1.27,(viewState.pitch??.5)+.2)),button('横から',()=>viewState.pitch=Math.max(.12,(viewState.pitch??.5)-.2)),button('近づく',()=>viewState.zoom=Math.min(20,(viewState.zoom??1)*1.45)),button('離れる',()=>viewState.zoom=Math.max(.4,(viewState.zoom??1)/1.45)),button('選択位置へ',()=>{if(plan?.nodes.some(n=>n.id===selected)){viewState.focus=selected;viewState.zoom=8}}),button('全体を見る',()=>{viewState.focus=null;viewState.zoom=1}));
 const forward=holdButton('前へ',1,0),backward=holdButton('後ろへ',-1,0),left=holdButton('左へ',0,-1),right=holdButton('右へ',0,1);
 motion.append(forward,backward,left,right);
 actions.append(button('左を見る',()=>look(-.24,0)),button('右を見る',()=>look(.24,0)),button('上を見る',()=>look(0,.18)),button('下を見る',()=>look(0,-.18)),
 button('選択位置へ',()=>{viewState.navigation=focusNavigation(viewState.navigation,plan?.nodes.find(n=>n.id===selected));}),
 button('視点を戻す',()=>{viewState.navigation=resetNavigation(viewState.navigation);}));
 select.onchange=()=>{viewState.domain=select.value;viewState.focus=null;viewState.zoom=1;viewState.navigation=makeNavigation(current());viewState.visitedNavigationModes=[];syncControls();update();if(current()!=='overview'&&plan?.nodes.length){viewState.navigation=focusNavigation(viewState.navigation,plan.nodes.find(n=>n.id===selected)??plan.nodes[0]);viewState.visitedNavigationModes=[current()];draw();}};
 list.onchange=()=>{stopHold();stopDrag(true);if(list.value)onSelect?.(list.value);};
 canvas.onpointerdown=e=>{
  if(current()==='overview'||e.button!==undefined&&e.button!==0)return;
  canvas.focus?.({preventScroll:true});stopDrag(true);skipClick=false;const task={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false};drag=task;task.cleanup=gestureStops(()=>{if(drag===task)stopDrag(true);});
  try{canvas.setPointerCapture?.(e.pointerId)}catch{}
 };
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId||current()==='overview')return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  if(!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<5)return;
  drag.moved=true;skipClick=true;look(dx*.007,-dy*.006);
 };
 canvas.onpointerup=()=>stopDrag(false);canvas.onpointercancel=canvas.onlostpointercapture=()=>stopDrag(true);
 canvas.onclick=e=>{
  if(skipClick){skipClick=false;return;}
  if(!p)return;const r=canvas.getBoundingClientRect();if(!(r.width>0&&r.height>0))return;
  const x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;
  const id=current()==='overview'?hitObservationGarden(p,x,y):hitExplorationGarden(p,x,y);
  if(id){stopHold();onSelect?.(id);}
 };
 canvas.onkeydown=e=>{
  if(current()==='overview')return;
  const k=String(e.key).toLowerCase(),m={arrowup:[1,0],w:[1,0],arrowdown:[-1,0],s:[-1,0],arrowleft:[0,-1],a:[0,-1],arrowright:[0,1],d:[0,1]}[k];
  if(!m)return;e.preventDefault?.();stopHold();
  if(e.shiftKey)look(m[1]*.16,m[0]*.13);else move(m[0],m[1],.08);
 };
 const captions=el('p','床と球は独立庭の仮想表示。移動・球内外・ズームは視点のみ。歩行物理や収音地点を再現しません。移動を押し続けるか、庭をドラッグして向きを変えます。球の外では前後が距離、左右が回転になります。俯瞰に戻れば元の投影を保ちます。');
 body.append(select,modeGrid);if(ctx)body.append(canvas);else body.append(el('p','立体表示を利用できません。観測一覧から選択できます。'));
 body.append(overview,motion,actions,list,status,note,captions);syncControls();update();
 return {destroy(){disposed=true;stopHold();stopDrag(true);if(raf!==null&&typeof globalThis.cancelAnimationFrame==='function')cancelAnimationFrame(raf);}};
}
