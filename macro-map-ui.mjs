import {renderObservationGarden} from './observation-garden-ui.mjs';
const gardens=new WeakMap();
import {compileMacroWorld, resolveMacroSource,macroStateAt} from './macro-world.mjs';
import {compileLayeredWorld} from './layered-world.mjs';
import {macroDistance} from './macro-observer.mjs';
import {appendMacroToScore} from './macro-score.mjs';
const el=(tag,label,cls)=>{const e=document.createElement(tag);if(label!==undefined)e.textContent=label;if(cls)e.className=cls;return e};
const svg=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e};
const button=(name,onClick,disabled=false)=>{const b=el('button',name);b.type='button';b.disabled=disabled;b.onclick=onClick;return b};
const time=n=>Number.isFinite(n)&&n>=0?(Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')):'—';
const statusText={located:'位置あり','observed-silence':'観測された無音・位置なし','profile-unavailable':'この定規の観測不足・位置なし','unsupported-source':'完全な原音支持を確認できない・位置なし','unobserved-window':'未観測の時間窓・位置なし'};
export function createMacroMapSession(){
 let cals={},lastHashes=new Set(),result=null,settings={scaleSeconds:5,profile:'conditional',lens:'detail'},selection=null,page=0,t=0;
 return {
  settings,
  get selection(){return selection},get page(){return page},get elapsed(){return t},
  choose(id){selection=id;t=0},setPage(p){page=p},setTime(x){t=x},clear(){cals={};lastHashes=new Set();result=null;selection=null;page=0;t=0},
  update(ledger,hashes,hidden){
   const next=new Set(hashes);
   if(!next.size||(lastHashes.size&&![...lastHashes].some(h=>next.has(h)))){cals={};selection=null}
   lastHashes=next;
   result=compileMacroWorld(ledger,{...settings,calibrationByView:cals,hiddenSourceHashes:hidden,compileLayeredWorld,macroDistance});
   cals=result.calibrationByView;
   if(!result.ledger.some(r=>r.selected&&r.id===selection))selection=null;
   return result;
  },
 };
}
export function renderMacroMap(body,{session,ledger,assets,hidden,locked,score,editScore,back,close,refresh,notify,returnParent}){
 const out=session.update(ledger,[...assets.keys()],hidden),S=session.settings;
 const settings=el('div',undefined,'score-controls');
 const selector=(label,choices,key)=>{const box=el('label',label+' '),select=el('select');select.setAttribute('aria-label',label);for(const [value,name] of choices){const o=el('option',name);o.value=value;o.selected=String(S[key])===String(value);select.append(o)}select.onchange=()=>{S[key]=key==='scaleSeconds'?Number(select.value):select.value;session.choose(null);session.setPage(0);refresh()};box.append(select);return box};
 settings.append(selector('尺度',[[5,'5秒'],[30,'30秒']],'scaleSeconds'),selector('分布',[['conditional','等時間条件付き'],['energy','スペクトル質量重み付き']],'profile'),selector('帯域',[['detail','細かい32帯域'],['coarse','粗い8帯域']],'lens'));
 body.append(el('p','長い音の世界をのぞく、一時的な独立地図。元の1秒・短尺度の世界や観測記録は変更しません。'),settings);
 const stat=out.world.stats,active=out.ledger.filter(r=>r.selected),located=out.world.nodes.filter(r=>!r.notComparable);
 body.append(el('p','全記録 '+active.length+'窓 ／ 表示中の配置 '+located.length+'点 ／ 非表示 '+active.filter(r=>!r.visible).length+'窓。別尺度・分布ごとの固定定規。領域ごとに独立した投影であり、座標上の近さは領域をまたぐ距離ではありません。','note'));
 if(S.profile==='energy')body.append(el('p','質量重み付き分布には各秒のスペクトル電力質量が必要です。未供給・未検証なら座標も距離も定義しません。','note'));
 const byId=new Map(located.map(n=>[n.id,n]));
 const k=JSON.stringify([S.scaleSeconds,S.profile,S.lens,[...assets.keys()],hidden]);let garden=gardens.get(session);if(!garden||garden.key!==k){garden={key:k,enabled:garden?.enabled??false,viewState:{}};gardens.set(session,garden)}
 body.append(button(garden.enabled?'座標図に戻る':'立体観測庭を開く',()=>{garden.enabled=!garden.enabled;refresh()},!located.length));
 if(garden.enabled&&located.length){renderObservationGarden(body,{world:out.world,mode:'long',viewState:garden.viewState,selected:session.selection,onSelect:id=>{session.choose(id);refresh()},labelFor:id=>{const n=byId.get(id);return (assets.get(n?.sourceHash)?.name||'録音')+' '+time(n?.start)+'–'+time(n?.end)}})}else{
 const wrap=el('div',undefined,'macro-map-figure'),map=svg('svg',{viewBox:'0 0 600 300',role:'img','aria-label':'長尺度の独立した座標図'});
 map.append(svg('rect',{x:1,y:1,width:598,height:298,rx:18,fill:'#eaf1e9'}),svg('path',{d:'M25 190 L300 265 L575 190 L300 115 Z',fill:'#ccd9c4',stroke:'#8fa99b'}),svg('path',{d:'M25 190 L575 190 M300 45 L300 265',stroke:'#91a8a0','stroke-dasharray':'4 6',fill:'none'}));
 function label(x,y,name){const node=svg('text',{x,y,'font-size':12,fill:'#476b61'});node.textContent=name;map.append(node)}
 label(12,24,'独立投影 · 斜めから');label(308,43,'Y（空）');label(15,183,'X');label(570,183,'Z');label(308,281,'Y（大地）');
 const xy=n=>[300+(n.x-n.z)*3.8,190+(n.x+n.z)*.9-n.y*6.5];
 for(const e of out.world.edges){const a=byId.get(e.a),b=byId.get(e.b);if(a&&b){const [x1,y1]=xy(a),[x2,y2]=xy(b);map.append(svg('line',{x1,y1,x2,y2,stroke:'#8da7a1','stroke-opacity':.55}))}}
 for(const n of located.slice().sort((a,b)=>a.x+a.z-b.x-b.z)){const [cx,cy]=xy(n),g=svg('g',{role:'button',tabindex:0,'aria-label':(assets.get(n.sourceHash)?.name||'録音')+' '+time(n.start)+'–'+time(n.end),'data-observation':n.id});const color=n.zone==='sky'?'#8daec7':n.zone==='ground'?'#81a18c':'#dfb889';g.append(svg('circle',{cx,cy,r:session.selection===n.id?9:5,fill:color,stroke:session.selection===n.id?'#384e5f':'#fff','stroke-width':2}));const select=()=>{session.choose(n.id);refresh()};g.addEventListener('click',select);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}});map.append(g)}
 wrap.append(map);body.append(wrap);}
 if(!located.length)body.append(el('p','配置できる観測がありません。未計測を遠い点に置かず、台帳に保持します。','note'));
 const entry=active.find(r=>r.id===session.selection);
 if(entry){const n=byId.get(entry.id),card=el('div',undefined,'info-card');card.append(el('b',(assets.get(entry.sourceHash)?.name||'録音')+' · '+time(entry.startFrame/entry.sourceRate)+'–'+time(entry.endFrame/entry.sourceRate)),el('div',(statusText[entry.status]||entry.status)+(entry.visible?'':' · 非表示')),el('div','元フレーム '+entry.startFrame+'–'+entry.endFrame+' ／ '+entry.memberIds.length+'個の1秒ID'),el('code',entry.id));
 const visual=n?.macroVisual;
 if(visual){const slider=el('input');slider.type='range';slider.min=0;slider.max=S.scaleSeconds;slider.step=.05;slider.value=session.elapsed;slider.setAttribute('aria-label','区間内の時間（無音）');const readout=el('p'),update=()=>{const a=macroStateAt(visual,Number(slider.value));session.setTime(Number(slider.value));readout.textContent='区間内 '+a.elapsedSeconds.toFixed(2)+'秒 ／ 完了した50ms窓 '+a.completedBins+' ／ 観測済みエネルギー比 '+(a.completedEnergyFraction===null?'未定義':(100*a.completedEnergyFraction).toFixed(1)+'%')};slider.oninput=update;update();card.append(slider,readout)}
 let exact=null;try{exact=resolveMacroSource(ledger,entry.id,assets.get(entry.sourceHash),{appendMacroToScore})}catch{}
 if(exact){const ids=el('details');ids.append(el('summary','原音へ戻るための'+exact.memberIds.length+'個の既存ID'));for(const id of exact.memberIds){ids.append(el('div',id,'macro-id'));if(returnParent)ids.append(button('この1秒の元世界へ',()=>returnParent(id),locked()));}card.append(ids,button('この区間の既存1秒IDを譜面に追加',async()=>{try{const next=appendMacroToScore(score(),ledger.windows.find(r=>r.id===entry.id),assets.get(entry.sourceHash));const saved=await editScore(next);if(saved===true&&score().length===next.length&&score().every((id,i)=>id===next[i]))notify('元の1秒IDを'+exact.memberIds.length+'個追加しました。');refresh()}catch(e){notify(e.message)}},locked()||score().length+exact.memberIds.length>720))}
 else card.append(el('p','完全な元録音区間が検証できないため、譜面への追加はできません。','note'));
 body.append(card)}
 const list=el('div',undefined,'info-card');list.append(el('b','全記録の台帳（非表示を含む）'));
 const size=20,pages=Math.max(1,Math.ceil(active.length/size)),page=Math.min(session.page,pages-1);
 list.append(button('前頁',()=>{session.setPage(page-1);refresh()},page===0),el('span',' '+(page+1)+' / '+pages+' '),button('次頁',()=>{session.setPage(page+1);refresh()},page>=pages-1));
 for(const row of active.slice(page*size,(page+1)*size)){const b=button((assets.get(row.sourceHash)?.name||'録音')+' '+time(row.startFrame/row.sourceRate)+'–'+time(row.endFrame/row.sourceRate)+' · '+(statusText[row.status]||row.status)+(row.visible?'':' · 非表示'),()=>{session.choose(row.id);refresh()});b.className='growth-item';b.setAttribute('aria-pressed',String(row.id===session.selection));list.append(b)}
 body.append(list,button('地層・樹冠の観測室へ戻る',back),button('元の世界へ戻る',close));
}
