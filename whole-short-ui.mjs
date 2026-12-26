import {renderObservationGarden} from './observation-garden-ui.mjs';
const gardens=new WeakMap();
import {inventory,planPages,verifyPage,compileSelection,MAX_RESIDENT_PAGES} from './whole-short-world.mjs';
import {MULTISCALE_VERSION,multiscaleDistance,analyzeMultiscaleBlob} from './multiscale-analysis.mjs';
import {compileLayeredWorld} from './layered-world.mjs';
import {makeExcerpt} from './score-player.mjs';
const key=p=>[p.sourceHash,p.scaleMs,p.first,p.last].join(':');
const fmt=n=>Number.isFinite(n)?n.toFixed(3):'未定義';
const status={unknown:'未計測・または一時観測を退避',measured:'実測済み',located:'配置あり','observed-silence':'観測された無音',unavailable:'比較不能・位置なし'};
export async function observeShortPage(asset,page,{signal,onProgress,workerFactory}={}){
 const a=asset.analysis,analysis={hash:a.hash,sampleRate:a.sampleRate,channels:a.channels,frameCount:a.frameCount,layout:a.layout};
 let worker=null;
 try{worker=workerFactory?workerFactory():typeof Worker==='undefined'?null:new Worker('./multiscale-worker.mjs',{type:'module'})}catch{}
 if(!worker)throw Error('この端末では短尺度のバックグラウンド観測を開始できません。元の世界は変更しません。');
 const jobId='whole-short-'+key(page);
 try{return await new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(Error('観測を中断しました。'));return}
  signal?.addEventListener('abort',()=>reject(Error('観測を中断しました。')),{once:true});
  worker.onmessage=e=>{const m=e.data;if(m.jobId!==jobId)return;if(m.type==='progress')onProgress?.(m.progress,m.detail);else if(m.type==='result')resolve(m.result);else if(m.type==='error'||m.type==='cancelled')reject(Error(m.error||'観測を中断しました。'));};
  worker.onerror=()=>reject(Error('短尺度Workerを開始できませんでした。'));
  worker.postMessage({type:'start',jobId,source:asset.file,analysis,scales:[page.scaleMs],range:page.range});
 })}finally{worker.terminate()}
}
export function createWholeShortSession({run=observeShortPage}={}){
 let pages=new Map(), settings={sourceHash:null,scaleMs:50,page:0,span:1,lens:'detail',selected:null},job=null,issue='',progress='',cals={},lastAssets=new Map();
 const stored=assets=>new Map([...assets.values()].flatMap(a=>(a.analysis.shortLedger?.scales?.[settings.scaleMs]?.observations??[]).map(r=>[r.id,r])));
 function rows(assets){return new Map([...pages.values()].flat().map(r=>[r.id,r]).concat([...stored(assets)]))}
 const selectedPages=a=>planPages(a,settings.scaleMs).slice(settings.page,settings.page+settings.span);
 function slots(assets){const a=assets.get(settings.sourceHash);return a?inventory([a],settings.scaleMs,{measurements:rows(assets)}).filter(r=>r.index>=settings.page*120&&r.index<(settings.page+settings.span)*120):[];}
 function resetMap(){cals={};settings.selected=null}
 function cancel(){if(job){job.controller.abort();job=null;issue='観測を中断しました。完了したページのみ保持します。';progress=''}}
 function sync(assets){
  if([...lastAssets].some(([h,a])=>!assets.has(h)||assets.get(h).file!==a.file)){cancel();pages.clear();resetMap()}
  lastAssets=new Map(assets);
  if(!assets.has(settings.sourceHash)){settings.sourceHash=assets.keys().next().value??null;settings.page=0;resetMap()}
 }
 const session={settings,get busy(){return !!job},get issue(){return issue},get progress(){return progress},get residentPages(){return pages.size},
  cancel,resetMap,sync,
  choose(changes){cancel();const before=[settings.sourceHash,settings.scaleMs,settings.page,settings.span];Object.assign(settings,changes);if(before.some((x,i)=>x!==[settings.sourceHash,settings.scaleMs,settings.page,settings.span][i]))resetMap();issue='';progress='';},
  data(assets,hidden){sync(assets);const all=inventory([...assets.values()],settings.scaleMs,{measurements:rows(assets)}),range=slots(assets);
   // Compare a complete selected range only, rather than setting the calibration
   // from a partial page as it arrives.
   const measurements=rows(assets),ready=range.length>0&&range.every(r=>measurements.has(r.id));
   const out=ready?compileSelection(range,measurements,{scaleMs:settings.scaleMs,lens:settings.lens,calibrationByDomain:cals,hiddenSourceHashes:hidden,compileLayeredWorld,multiscaleDistance}):null;
   if(out)cals=out.calibrationByDomain;
   return {all,range,out,ready,measurements,asset:assets.get(settings.sourceHash),pages:assets.get(settings.sourceHash)?planPages(assets.get(settings.sourceHash),settings.scaleMs):[]};
  },
  async measure(assets,{refresh=()=>{},locked=()=>false}={}){
   sync(assets);if(job||locked())return;
   const a=assets.get(settings.sourceHash);if(!a)return;
   const chosen=selectedPages(a);if(!chosen.length)return;
   const task={controller:new AbortController(),lastProgress:0};job=task;issue='';progress='照合・観測を準備しています';refresh();
   try{
    // Preserve selected pages; evict nonselected LRU only.
    const pin=new Set(chosen.map(key));
    for(const p of chosen){
     if(job!==task||locked())throw Error('観測を中断しました。');
     const k=key(p);if(pages.has(k)){const r=pages.get(k);pages.delete(k);pages.set(k,r);continue}
     const existing=rows(assets);const available=inventory([a],p.scaleMs,{measurements:existing}).filter(s=>s.index>=p.first&&s.index<p.last);
     if(available.length===p.count&&available.every(s=>existing.has(s.id)))continue;
     const result=await run(a,p,{signal:task.controller.signal,onProgress:(n,d)=>{if(job===task){progress='原音照合と観測・頁 '+(Math.floor(p.first/120)+1)+' / '+(d?.done??0)+' / '+(d?.total??p.count);const now=Date.now();if(now-task.lastProgress>=250){task.lastProgress=now;refresh()}}}});
     if(job!==task||locked()||assets.get(a.hash)!==a)return;
     const verified=verifyPage(a,p,result,{observerVersion:MULTISCALE_VERSION});
     while(pages.size>=MAX_RESIDENT_PAGES){const evict=[...pages.keys()].find(x=>!pin.has(x));if(!evict)throw Error('一時観測の保持上限です。');pages.delete(evict)}
     pages.set(k,verified);refresh();
    }
   }catch(e){if(job===task)issue=e.message||'観測に失敗しました。'}
   finally{if(job===task){job=null;progress='';refresh()}}
  },
  resolve(assets,id){
   const row=rows(assets).get(id),a=row?assets.get(row.sourceHash):null;
   if(!row||!a)return null;
   // Only verified page or existing validated short-ledger rows are accepted.
   const parent=row.parents?.[0],canonical=parent?a.analysis.fragments.find(r=>r.id===parent.id):null;
   if(parent&&(!canonical||canonical.startFrame>row.startFrame||canonical.endFrame<row.endFrame))return null;
   return {asset:a,row,parent:canonical??null};
  },
  excerpt(assets,id){
   const r=session.resolve(assets,id);if(!r)throw Error('完全な原音支持がありません。');
   return makeExcerpt({...r.asset,analysis:{...r.asset.analysis,fragments:[r.row]}},r.row);
  }
 };return session;
}
const el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e};
const svg=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e};
const btn=(t,fn,disabled=false)=>{const e=el('button',t);e.type='button';e.onclick=fn;e.disabled=disabled;return e};
export function renderWholeShort(body,{session,assets,hidden=[],locked=()=>false,refresh,close,back,listen,returnParent,openShortProbe=null,stop=()=>{}}){
 const S=session.settings,d=session.data(assets,hidden),visibility=new Set(hidden);
 const choose=changes=>{stop();session.choose(changes);refresh()};
 const select=(label,options,value,fn)=>{const box=el('label',label+' '),sel=el('select');sel.setAttribute('aria-label',label);for(const [id,name] of options){const o=el('option',name);o.value=id;o.selected=String(id)===String(value);sel.append(o)}sel.onchange=()=>fn(sel.value);box.append(sel);return box};
 body.append(el('p','録音全体に眠る短い音を、必要な区間だけ観測する庭。1秒の庭・末尾の粒の庭・元録音・保存譜面は変更しません。'));
 if(!d.asset){body.append(el('p','保存された録音がありません。数値見本から短い音を作ることはできません。','note'),btn('戻る',back));return}
 body.append(el('p','全録音の完全公称窓 '+d.all.length+' ／ 現在実測保持 '+d.all.filter(r=>r.status==='measured').length+' ／ 非表示 '+d.all.filter(r=>visibility.has(r.sourceHash)).length+' ／ 一時頁 '+session.residentPages+'/4。録音間・範囲外の組み合わせは未比較。別レートを混合しません。','note'));
 const controls=el('div',undefined,'score-controls');
 controls.append(select('録音',[...assets.values()].map(a=>[a.hash,(a.name??'録音')+(visibility.has(a.hash)?'（非表示）':'')]),S.sourceHash,v=>choose({sourceHash:v,page:0})),select('尺度',[[50,'50ms'],[250,'250ms']],S.scaleMs,v=>choose({scaleMs:Number(v),page:0})),select('範囲',[[1,'1頁'],[2,'2頁'],[3,'3頁（最大360点）']],S.span,v=>choose({span:Number(v)})),select('帯域',[['detail','細かい32帯域'],['coarse','粗い8帯域']],S.lens,v=>choose({lens:v})));
 body.append(controls,btn('前頁',()=>choose({page:S.page-1}),S.page===0),el('span',' '+(d.pages.length?S.page+1:0)+' / '+d.pages.length+' 頁（各120点） '),btn('次頁',()=>choose({page:S.page+1}),S.page+1>=d.pages.length));
 const range=d.range;
 body.append(el('p',range.length?'選択 '+fmt(range[0].startFrame/range[0].sourceRate)+' – '+fmt(range.at(-1).endFrame/range.at(-1).sourceRate)+'秒 / '+range.length+'点':'完全な短尺度窓なし','note'));
 body.append(btn(session.busy?'観測中…':'この範囲を元録音から観測',()=>session.measure(assets,{refresh,locked}),locked()||session.busy||d.ready||!range.length),btn('中断',()=>{session.cancel();refresh()},!session.busy));
 if(session.progress||session.issue){const p=el('p',session.progress||session.issue,'note');p.setAttribute('role','status');body.append(p)}
 if(d.out){
  const graph=d.out.world,located=graph.nodes.filter(n=>!n.notComparable);
  body.append(el('p','比較領域 '+graph.stats.domainCount+' ／ 配置 '+located.length+' ／ 選択範囲内の比較可能ペア '+graph.stats.comparablePairs+' ／ 別レート・支持の比較除外 '+graph.stats.crossDomainPairsExcluded+'。座標の近さは音響距離そのものではありません。','note'));
  const k=JSON.stringify([S.sourceHash,S.scaleMs,S.page,S.span,S.lens,hidden]);let garden=gardens.get(session);if(!garden||garden.key!==k){garden={key:k,enabled:garden?.enabled??false,viewState:{}};gardens.set(session,garden)}
  body.append(btn(garden.enabled?'座標図に戻る':'立体観測庭を開く',()=>{garden.enabled=!garden.enabled;refresh()},!located.length));
  if(garden.enabled&&located.length){const byId=new Map(located.map(n=>[n.id,n]));renderObservationGarden(body,{world:graph,mode:'short',measurementById:d.measurements,viewState:garden.viewState,selected:S.selected,onSelect:id=>choose({selected:id}),labelFor:id=>fmt(byId.get(id)?.start)+'秒'})}else{
  // All measured located nodes; edges omitted explicitly to bound DOM.
  const map=svg('svg',{viewBox:'0 0 600 300',role:'img','aria-label':'短尺度範囲の投影図'});map.append(svg('rect',{x:1,y:1,width:598,height:298,rx:18,fill:'#eaf1e9'}),svg('path',{d:'M25 190 L300 265 L575 190 L300 115 Z',fill:'#ccd9c4',stroke:'#8fa99b'}));
  for(const n of located){const g=svg('circle',{cx:300+(n.x-n.z)*3.8,cy:190+(n.x+n.z)*.9-n.y*6.5,r:n.id===S.selected?8:4,fill:n.zone==='sky'?'#8daec7':n.zone==='ground'?'#81a18c':'#dfb889',stroke:'#fff',role:'button',tabindex:0,'aria-label':fmt(n.start)+'秒','data-id':n.id});const pick=()=>choose({selected:n.id});g.addEventListener('click',pick);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick()}});map.append(g)}
  const fig=el('div',undefined,'macro-map-figure');fig.append(map);body.append(fig,el('p','全配置点を表示。描画負荷を抑えるため辺は描かず、比較済みの数値は保持。選択範囲変更時は別の投影定規を明示的に適用。','note'));}
 }else body.append(el('p','範囲内の全窓を観測し終えるまで地図を作りません。未計測を遠い点として置きません。','note'));
 const entry=range.find(x=>x.id===S.selected);
 if(entry){
  const r=session.resolve(assets,entry.id),card=el('div',undefined,'info-card');card.append(el('b','選択した音 '+fmt(entry.startFrame/entry.sourceRate)+'秒'),el('div','原フレーム '+entry.startFrame+'–'+entry.endFrame+' / '+entry.sourceRate+' Hz'),el('code',entry.id),el('div',visibility.has(entry.sourceHash)?'非表示の録音層':'表示中'));
  if(r){const o=r.row;card.append(el('div','RMS '+fmt(o.level?.rms)+' ／ dBFS '+fmt(o.level?.rmsDb)),el('div','Texture centroid '+fmt(o.texture?.centroidHz)+' Hz ／ Motion TV '+fmt(o.motion?.meanTV)),el('small',r.parent?'親ID '+r.parent.id:'親なしの末尾区間'),btn('この実測区間の原音を聴く',()=>listen(session.excerpt(assets,entry.id)),locked()||visibility.has(entry.sourceHash)),btn('1秒の親へ戻る',()=>returnParent(r.parent.id),!r.parent||locked()||visibility.has(entry.sourceHash)),el('p','この一時観測IDは保存譜面に登録しません。','note'))}else card.append(el('p','未計測。音も数値もありません。','note'));
  if(r&&openShortProbe)card.append(btn('この短窓を元音から追加観測',()=>openShortProbe(r.row,[...d.measurements.values()]),locked()||session.busy||visibility.has(entry.sourceHash)));
  body.append(card);
 }
 const list=el('div',undefined,'info-card');list.append(el('b','先頭頁の台帳（非表示を含む）'));
 for(const slot of range.slice(0,120)){const s=d.out?.coverage.find(v=>v.id===slot.id)?.status??slot.status;const b=btn(fmt(slot.startFrame/slot.sourceRate)+'–'+fmt(slot.endFrame/slot.sourceRate)+'秒 · '+status[s],()=>choose({selected:slot.id}));b.className='growth-item';b.setAttribute('aria-pressed',String(S.selected===slot.id));list.append(b)}
 if(range.length>120)list.append(el('p','この頁の120点を表示。次頁で残りの詳細台帳を確認できます。','note'));
 body.append(list,btn('末尾の粒の庭へ戻る',back),btn('世界へ戻る',close));
}
