// Detached research renderer. One model authority from the actual verified
// research acquisition module; no store, audio, mic or official world imports.
import {BOUNDS,isVerifiedResearchView,lookupTimeToL} from './m10-l30-t5-view-model-research.mjs';
import {canonicalObservationData as canonical} from './m10-live-observation-store.mjs';
const assert=(ok,msg)=>{if(!ok)throw Error(msg)},same=(a,b)=>canonical(a)===canonical(b);
const fmt=(seconds,decimal=false)=>{const n=Math.floor(seconds),mm=Math.floor(n/60),ss=n%60;return String(mm).padStart(2,'0')+':'+String(ss).padStart(2,'0')+(decimal?(seconds%1).toFixed(1).slice(1):'')};
const time=(frame,rate,decimal=false)=>fmt(frame/rate,decimal);
const statusLabel=s=>({'waiting-first-10':'定規待ち','held-rank':'ランク不足','held-zero-in-band-mass':'帯域質量ゼロ','held-domain-not-in-first-10':'異なる観測支持','rank-supported-research-coordinate':'比較可能','observed-silence':'実測無音','measured-zero-band':'帯域ゼロ','measured':'測定済み'}[s]??s);
const svgNS='http://www.w3.org/2000/svg',el=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;};
const svg=(tag,attrs={},txt)=>{const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(txt!==undefined)n.textContent=txt;return n};
export function createL30T5Companion(host){
 assert(host instanceof HTMLElement,'Research host required');
 host.innerHTML='<section class="visual-shell" aria-label="長時間音響観測研究"><div class="toolbar"><label>観測方式 <select id="profile"><option value="conditional">条件付き平均</option><option value="energyWeighted">実測エネルギー加重</option></select></label><label>スペクトル定規 <select id="lens"><option value="coarse">8帯域・粗い定規</option><option value="detail">32帯域・詳細定規</option></select></label><label>比較支持グループ <select id="group"></select></label><span class="badge" id="phaseBadge">未観測</span></div><section class="clockbar" aria-label="独立観測時計" id="clockbar"></section><div class="panels"><section class="panel"><div class="panel-head"><h2>30秒の音響座標</h2><span class="badge">L30 / 固定PCA</span></div><p class="muted">横・縦は音響プロファイルの主成分。画面距離は音響距離そのものではありません。</p><svg id="plot" viewBox="0 0 330 275" preserveAspectRatio="xMidYMid meet" role="img" aria-label="固定主成分座標 PC1 横軸、PC2 縦軸"></svg><p id="plotMessage" aria-live="polite"></p><h3>30秒区間の選択</h3><div class="intervals" id="intervals" aria-label="30秒区間"></div></section><section class="panel"><div class="panel-head"><h2>5秒の時間帯</h2><span class="badge">T5 / 時間順</span></div><p class="muted">ここは音響座標ではなく時間軸。左から右、上から下に進みます。30秒区間を選ぶと対応する6セルが光ります。</p><div class="legend"><span><i style="background:#c7dfd0"></i>測定済み（音量）</span><span><i style="background:#f8f8f3;border-style:dashed"></i>実測無音</span><span><i style="background:#efe6d1"></i>帯域ゼロ</span></div><div class="timeline-nav"><button id="prevPage">前の時間帯</button><span id="pageLabel" aria-live="polite">未観測</span><button id="nextPage">次の時間帯</button></div><div class="timeline" id="timeline" aria-label="5秒ごとの時系列"></div><div id="residual"></div></section></div><section class="selection" aria-live="polite" id="selection"><div><h3>観測範囲</h3><p class="muted">区間を選択すると対応する実測範囲が表示されます。</p></div></section></section>';
 const q=id=>host.querySelector('#'+id),profile=q('profile'),lens=q('lens'),group=q('group'),plot=q('plot'),intervals=q('intervals'),timeline=q('timeline'),selection=q('selection');
 let model=null,groupDomain=null,selectedL=null,selectedT=null,page=0,viewKey='conditional/coarse',generation=0;
 function view(){return model?.views[viewKey]}
 function selectedPoint(){return view()?.points.find(x=>x.id===selectedL)??null}
 function selectedTime(){return model?.cells.find(x=>x.id===selectedT)??null}
 function chooseGroup(p){if(p?.domain&&p.status==='rank-supported-research-coordinate')groupDomain=p.domain}
 function setProfile(){viewKey=profile.value+'/'+lens.value;groupDomain=null;chooseGroup(selectedPoint());render();}
 profile.onchange=lens.onchange=setProfile;
 group.onchange=()=>{groupDomain=group.value||null;render();}
 function selectL(id){const p=view().points.find(x=>x.id===id);assert(p,'Unknown L selection');selectedL=id;selectedT=null;chooseGroup(p);page=Math.floor(model.cells.findIndex(t=>t.id===p.TIds[0])/360);render();}
 function selectT(id){const link=lookupTimeToL(model,viewKey,id);selectedT=id;selectedL=link.point?.id??null;chooseGroup(link.point);render();}
 q('prevPage').onclick=()=>{page=Math.max(0,page-1);render()};q('nextPage').onclick=()=>{page=Math.min(Math.max(0,Math.ceil(model.cells.length/360)-1),page+1);render()};
 function render(){
  const v=view(),rate=model?.identity.sampleRate??1;
  const groups=(v?.rulers??[]).filter(r=>r.status==='frozen');
  if(!groups.some(r=>r.domain===groupDomain))groupDomain=groups[0]?.domain??null;
  group.replaceChildren();if(!groups.length){group.append(new Option('比較可能な支持なし',''));group.disabled=true}else{groups.forEach((r,i)=>group.append(new Option('支持 '+(i+1)+' ・ rank '+r.rank+' ・ '+r.profileMask.replaceAll('1','●').replaceAll('0','○'),r.domain)));group.disabled=false;group.value=groupDomain;}
  q('phaseBadge').textContent=v?.electionStatus==='fixed-first-10'?'最初10区間で定規固定':'完全30秒×10待ち';
  const clocks=q('clockbar');clocks.replaceChildren();
  for(const [label,n,decimal] of [['原音照合',model?.clocks.rawVerifiedFrames,true],['全体C観測',model?.clocks.compactThroughFrame,false],['T5時間帯',model?.clocks.TThroughFrame,false],['L30区間',model?.clocks.LThroughFrame,false]]){const div=el('div');div.className='clock';div.append(el('span',label),el('strong',n===undefined?'—':time(n,rate,decimal)));clocks.append(div)}
  plot.replaceChildren();
  const x0=40,y0=15,w=278,h=230;plot.append(svg('rect',{x:x0,y:y0,width:w,height:h,fill:'#f0f6ef',stroke:'#c0d2c7'}));
  for(const f of [0,.5,1]){const x=x0+f*w,y=y0+f*h;plot.append(svg('line',{x1:x,x2:x,y1:y0,y2:y0+h,class:'axis'}),svg('line',{x1:x0,x2:x0+w,y1:y,y2:y,class:'axis'}),svg('text',{x:x,y:y0+h+15,'text-anchor':'middle',class:'plot-label'},String(BOUNDS[0]+3*f)),svg('text',{x:x0-4,y:y+3,'text-anchor':'end',class:'plot-label','data-axis-tick':'pc2'},String(BOUNDS[1]-3*f)));}
  plot.append(svg('text',{x:x0+w/2,y:272,'text-anchor':'middle',class:'plot-label'},'PC1（固定）'),svg('text',{x:0,y:0,transform:'translate(8 130) rotate(-90)','text-anchor':'middle',class:'plot-label','data-axis-label':'pc2'},'PC2（固定）'));
  const points=(v?.points??[]).filter(p=>p.screen&&p.domain===groupDomain);
  for(const p of points){const cx=x0+w*p.screen[0],cy=y0+h*p.screen[1],g=svg('g',{'data-point-id':p.id,tabindex:0,role:'button','aria-label':time(p.evidence.startFrame,rate)+' から '+time(p.evidence.endFrame,rate)});g.append(svg('circle',{cx,cy,r:10,class:'plot-hit'}),svg('circle',{cx,cy,r:p.id===selectedL?6:4,class:'plot-dot'+(p.id===selectedL?' selected':''),'data-pc1':p.coordinates[0],'data-pc2':p.coordinates[1]}),svg('title',{},time(p.evidence.startFrame,rate)+'〜'+time(p.evidence.endFrame,rate)+' PC3 '+p.coordinates[2].toFixed(6)));g.onclick=()=>selectL(p.id);g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();selectL(p.id)}};plot.append(g);}
  q('plotMessage').textContent=!v?'観測を待っています。':v.electionStatus!=='fixed-first-10'?'最初の完全30秒区間10件が揃うまで座標は表示しません。':!points.length?'同じ観測支持でランク3以上の定規が成立していません。':points.length+' 点を固定定規の独立グループに表示しています。重なる点も区間一覧から選べます。';
  intervals.replaceChildren();
  for(const p of v?.points??[]){const b=el('button');b.className='interval';b.type='button';b.dataset.lId=p.id;b.dataset.held=String(!p.screen);b.setAttribute('aria-pressed',String(p.id===selectedL));b.append(el('span',time(p.evidence.startFrame,rate)+'–'+time(p.evidence.endFrame,rate)),el('small',statusLabel(p.status)));b.onclick=()=>selectL(p.id);intervals.append(b);}
  if(model)page=Math.min(page,Math.max(0,Math.ceil(model.cells.length/360)-1));
  const p=selectedPoint(),t=selectedTime(),linked=new Set(p?.TIds??[]);
  const pageCells=(model?.cells??[]).slice(page*360,page*360+360);timeline.replaceChildren();
  for(const cell of pageCells){const b=el('button');b.type='button';b.className='time-cell';b.dataset.tId=cell.id;b.dataset.linked=String(linked.has(cell.id));b.dataset.status=cell.status;b.setAttribute('aria-pressed',String(cell.id===selectedT));b.setAttribute('aria-label',time(cell.startFrame,rate)+'から'+time(cell.endFrame,rate)+' '+statusLabel(cell.status));const d=cell.rmsDb===null?0:Math.max(0,Math.min(1,(cell.rmsDb+70)/70));b.style.setProperty('--cell-color','hsl(157 30% '+(96-28*d)+'%)');b.append(el('span',time(cell.startFrame,rate)),el('small',cell.status==='observed-silence'?'無音':cell.rmsDb===null?'—':cell.rmsDb.toFixed(1)+' dB'));b.onclick=()=>selectT(cell.id);timeline.append(b)}
  q('pageLabel').textContent=pageCells.length?time(pageCells[0].startFrame,rate)+'〜'+time(pageCells.at(-1).endFrame,rate)+' / '+(page+1)+'ページ':'未観測';
  q('prevPage').disabled=page===0;q('nextPage').disabled=!model||page*360+360>=model.cells.length;
  const cl=model?.clocks;
  q('residual').textContent=cl?'原音の端数：'+(cl.rawResidualFrames/rate).toFixed(3)+'秒。C未解析：'+((cl.rawVerifiedFrames-cl.compactThroughFrame)/rate).toFixed(3)+'秒（原音端数含む）。L30未成立：'+((cl.compactThroughFrame-cl.LThroughFrame)/rate).toFixed(3)+'秒（完全Cのみ）。'+(cl.unknownTail?' この先は未確定。':' 録音区間は終了。'):'原音未取得';
  selection.replaceChildren();
  const a=el('div'),b=el('div');a.append(el('h3','選択した観測範囲'));
  if(p){a.append(el('p','L30 '+time(p.evidence.startFrame,rate)+'〜'+time(p.evidence.endFrame,rate)+' ・ '+statusLabel(p.status)));if(p.screen)a.append(el('p','PC1 '+p.coordinates[0].toFixed(5)+' / PC2 '+p.coordinates[1].toFixed(5)+' / PC3 '+p.coordinates[2].toFixed(5)));else a.append(el('p','音響座標は保留。未知・不足をゼロや遠距離として置きません。'));a.append(el('p','対応するT5：6区間（同じ原音の時間範囲のみ）'))}
  else a.append(el('p',t?'このT5には完全なL30区間がまだありません。':'30秒または5秒の区間を選んでください。'));
  if(t)a.append(el('p','T5 '+time(t.startFrame,rate)+'〜'+time(t.endFrame,rate)+' ・ '+statusLabel(t.status)));
  b.append(el('h3','原音の時間参照'));
  if(p||t){const e=t??p.evidence;b.append(el('p','frame '+e.startFrame+'–'+e.endFrame+' / '+rate+' Hz'),el('code',e.rawOriginRoot));if(p?.rulerDigest)b.append(el('p','定規 '+p.rulerDigest.slice(0,12)+'…'));}
  else b.append(el('p','座標変換・音響距離の混合なし。'));
  selection.append(a,b);
 }
 function adopt(candidate,{requestGeneration=++generation}={}){
  if(requestGeneration<generation)return false;
  assert(isVerifiedResearchView(candidate),'Unverified detached visual candidate');
  if(model){
   const a=model.identity,b=candidate.identity;
   assert(a.rawOriginRoot===b.rawOriginRoot&&a.ledgerOriginRoot===b.ledgerOriginRoot&&a.sessionId===b.sessionId&&a.epoch===b.epoch,'Foreign epoch requires a new detached renderer');
   if(b.revision<a.revision||b.rawVerifiedFrames<a.rawVerifiedFrames)return false;
   assert(b.revision!==a.revision||b.metadataDigest===a.metadataDigest,'Same-revision fork');
   assert(same(candidate.cells.slice(0,model.cells.length),model.cells),'Old T5 moved or changed');
   for(const [key,v] of Object.entries(model.views))if(v.electionStatus==='fixed-first-10'){
    const n=candidate.views[key];assert(same(v.rulers,n.rulers)&&same(v.points,n.points.slice(0,v.points.length)),'Old L30 ruler/point changed');
   }
  }
  generation=Math.max(generation,requestGeneration);model=candidate;render();return true;
 }
 render();
 return Object.freeze({adopt,reserveGeneration:()=>++generation,get model(){return model},get selected(){return {L:selectedL,T:selectedT,key:viewKey,groupDomain}},get generation(){return generation},selectL,selectT});
}
