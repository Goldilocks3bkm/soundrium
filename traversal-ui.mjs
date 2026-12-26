import {buildTraversalPlan,extendTraversal,appendTraversalPath,traversalScoreAppend} from './traversal.mjs';
// One selection at a time. No automatic jump/append/playback, no graph mutation.
const fmt=x=>Number.isFinite(x)?x.toFixed(4):'—';
export function mountTraversalPanel(container,world,options={}){
 const root=document.createElement('section');root.className='traversal-panel';root.setAttribute('aria-label','音のつながりを辿る');
 const e=(tag,t,attrs={})=>{const n=document.createElement(tag);if(t!==null)n.textContent=t;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const style=e('style',`.traversal-panel{padding:12px;border:1px solid #c7d8d3;border-radius:15px;background:#f7f7e9;color:#385950;box-sizing:border-box;font:14px/1.5 system-ui,sans-serif}.traversal-panel h3{margin:0;font-size:17px}.traversal-panel p{margin:5px 0}.traversal-panel .tr-note{color:#627d70;font-size:12px}.traversal-panel .tr-path{display:flex;align-items:center;gap:5px;overflow-x:auto;padding:7px 1px}.traversal-panel .tr-step{flex:0 0 auto;padding:5px 9px;border-radius:20px;background:#d4ebe4;border:1px solid #83b5aa;font-size:12px;min-height:34px;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.traversal-panel .tr-step:last-child{background:#287b80;color:#fffbe6}.traversal-panel .tr-legend{height:2px;background:#087e86;display:inline-block;width:22px;vertical-align:middle;margin-right:5px}.traversal-panel button{min-height:44px;margin:3px 0;padding:7px;width:100%;border-radius:10px}.traversal-panel .tr-actions{display:grid;grid-template-columns:1fr 1fr;gap:5px}.traversal-panel details{margin:8px 0}.traversal-panel summary{min-height:44px;display:flex;align-items:center;font-weight:650;cursor:pointer}.traversal-panel .tr-candidate{background:#e3eee3;color:#365e53;text-align:left;border:1px solid #c3d6c7}.traversal-panel .tr-candidate small{display:block;font-size:11px;overflow-wrap:anywhere;color:#55786c}.traversal-panel .tr-page{display:flex;gap:5px;align-items:center}.traversal-panel .tr-page button{flex:0 0 68px}.traversal-panel .tr-page span{flex:1;text-align:center;font-size:12px}.traversal-panel input{font:inherit;min-height:44px;width:100%;padding:7px;border-radius:8px;border:1px solid #c2d3c5;background:#fffdf5;box-sizing:border-box}`);
 const area=e('div',null),status=e('p','',{role:'status','aria-live':'polite',class:'tr-note'});root.append(style,area,status);container.append(root);
 let destroyed=false,pending=false,scoreAdded=false;
 function render(w,o=options){
  world=w;options=o;scoreAdded=!!o.scoreSaved;area.replaceChildren();status.textContent='';
  const {path,activeScaleMs,hiddenSourceHashes,maxHops,onPathChange,onSelect,onAppendScore,resolve,score=[],maxScore=720}=o;
  const p=buildTraversalPlan(w,{path,activeScaleMs,hiddenSourceHashes,maxHops});
  const byId=new Map(w.nodes.map(n=>[n.id,n]));
  const label=id=>{const n=byId.get(id),named=o.describe?.(id,n),source=typeof named?.name==='string'?named.name:n?.numericOnly?'数値例':n?.sourceName??'元録音';const time=Number.isFinite(n?.start)&&Number.isFinite(n?.end)?n.start.toFixed(3)+'–'+n.end.toFixed(3)+'秒':'';return {name:source,time};};
  const btn=(t,fn,disabled=false)=>{const b=e('button',t,{type:'button'});b.disabled=disabled;b.onclick=fn;return b};
  area.append(e('h3','音のつながりを辿る'),e('p','青緑の線は確認済みの音色の関係。紫の譜面の道・地表の根や節とは別です。番号と矢印で順番を示します。',{class:'tr-note'}));
  if(p.status!=='ok'){area.append(e('p',({ 'not-original-texture-map':'一時の別配置では使えません。元の音色地図へ戻ってね。','path-anchor-unavailable':'選んだ音がこの地図にありません。選び直してください。','threshold-unavailable':'この定規は閾値がまだ未定義です。','mixed-domain-path':'異なる定規を混ぜた道は作りません。','path-edge-unavailable':'表示層や定規が変わり、以前の道を確認できません。'}[p.reason]??'確認済み関係の道がありません。')));
   if(o.onReset)area.append(btn('道を選び直す',()=>o.onReset()));return p;}
  const trail=e('div',null,{class:'tr-path','aria-label':'辿った順番'});
  path.forEach((id,i)=>{const q=label(id);if(i)trail.append(e('span','→'));trail.append(e('span',(i+1)+' '+q.name,{class:'tr-step',title:id+' '+q.time}));});
  area.append(trail,e('p',path.length+'音 / '+p.segments.length+'本の確認済み辺 · '+(p.lens==='coarse'?'粗い8帯域':'細かな32帯域')+' · 閾値 '+fmt(p.threshold),{class:'tr-note'}));
  const actions=e('div',null,{class:'tr-actions'});
  function choose(next,select=true){if(pending||destroyed)return;try{if(onPathChange?.(next)!==true)throw Error('道を確認できませんでした。');if(select)onSelect?.(next.at(-1));render(world,{...options,path:next,scoreSaved:false});}catch(err){status.textContent=err.message;}}
  actions.append(btn('一つ戻る',()=>choose(path.slice(0,-1)),path.length<=1),btn('ここから辿り直す',()=>choose([p.currentId],false),path.length===1));area.append(actions);
  function shelf(rows,title,descriptor,make){
    const panel=e('details',null);panel.open=title.startsWith('直接');panel.append(e('summary',title+'（'+rows.length+'）'));
    if(!rows.length){panel.append(e('p','この条件で確認できる候補はありません。未評価や異なる定規は「遠い」と決めません。',{class:'tr-note'}));area.append(panel);return;}
    const search=e('input',null,{type:'search',placeholder:'録音名・時刻で絞る','aria-label':title+'を絞る'}),list=e('div',null),nav=e('div',null,{class:'tr-page'}),count=e('span','',{role:'status'});
    let page=0;const prev=btn('前へ',()=>{page--;draw()}),next=btn('次へ',()=>{page++;draw()});nav.append(prev,count,next);panel.append(search,list,nav);
    function draw(){const term=search.value.trim().toLowerCase(),filtered=rows.filter(r=>descriptor(r).toLowerCase().includes(term));page=Math.max(0,Math.min(page,Math.ceil(filtered.length/20)-1));list.replaceChildren(...filtered.slice(page*20,page*20+20).map(make));prev.disabled=page===0;next.disabled=(page+1)*20>=filtered.length;count.textContent=(filtered.length?page*20+1:0)+'–'+Math.min((page+1)*20,filtered.length)+' / '+filtered.length;}
    search.oninput=()=>{page=0;draw()};draw();area.append(panel);
  }
  const desc=r=>{const q=label(r.id);return q.name+' · '+q.time;};
  shelf(p.direct,'直接つながる音',desc,r=>{const b=btn(desc(r),()=>{try{choose(extendTraversal(world,path,r.id,{activeScaleMs,hiddenSourceHashes,maxHops}))}catch(err){status.textContent=err.message}});b.className='tr-candidate';b.append(e('small','確認距離 '+fmt(r.d)+(r.visited?' · すでに辿った音':'')));return b;});
  shelf(p.routes,'2〜'+(maxHops??3)+'辺で辿れる音',desc,r=>{const b=btn(desc(r),()=>{try{choose(appendTraversalPath(world,path,r.id,{activeScaleMs,hiddenSourceHashes,maxHops}))}catch(err){status.textContent=err.message}});b.className='tr-candidate';b.append(e('small',r.hops+'辺：'+r.path.map(id=>label(id).name).join(' → ')));b.append(e('small','経路の費用 '+fmt(r.cost)+'（終点との直接距離ではありません）'));return b;});
  area.append(e('p','確認された辺だけを一つずつ辿ります。途中の点を省略して隣接とみなしません。候補は最少の辺数、同数なら辺距離の和で並べます。画面の近さ・地理の道・音の同一性ではありません。',{class:'tr-note'}));
  const show=btn(o.routeShown?'関係の道を閉じる':'庭にこの関係の道を映す',()=>o.onShowRoute?.(!o.routeShown),typeof o.onShowRoute!=='function');area.append(show);
  let validScore=false;try{traversalScoreAppend(score,world,path,{resolve,maxScore,activeScaleMs,hiddenSourceHashes});validScore=true;}catch{}
  const add=btn('この順を譜面末尾へ追加（再生しない）',async()=>{if(pending||scoreAdded)return;pending=true;add.disabled=true;try{const result=traversalScoreAppend(score,world,path,{resolve,maxScore,activeScaleMs,hiddenSourceHashes});const saved=await onAppendScore?.(result);if(saved!==true)throw Error('譜面への追加を確認できませんでした。');scoreAdded=true;status.textContent='譜面に追加しました。';}catch(err){status.textContent=err.message;}finally{pending=false;add.disabled=scoreAdded;}},!validScore||!o.scoreWritable||scoreAdded||typeof onAppendScore!=='function');area.append(add);
  if(scoreAdded)area.append(e('p','この順は追加済みです。',{class:'tr-note'}));if(!validScore)area.append(e('p','数値例・元録音未確認の道は譜面に追加できません。',{class:'tr-note'}));return p;
 }
 render(world,options);return {update(w,o=options){return render(w,o)},destroy(){destroyed=true;root.remove()}};
}
