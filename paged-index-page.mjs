import {MAX_BACKUP_BYTES} from './world-backup.mjs';
const $=id=>document.getElementById(id);
let worker=null,job=null,serial=0,index=null,chosen=null,storedStatus=null;
const setStatus=s=>{$('status').textContent=s};
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const scaleLabel=s=>s===null?'残余（Levelのみ）':s===1000?'1秒':s+'ms';
const mib=n=>(n/1048576).toFixed(3)+' MiB';
function update(){const active=!!job;$('build').disabled=active||!chosen;$('cancel').disabled=!active||job.type==='discard-index'||job.type==='store-status';$('query').disabled=active||!index||!point()?.[$('lens').value]?.comparable;$('scale').disabled=active||!index;$('id').disabled=active||!index;$('lens').disabled=active||!index;$('summary').hidden=!index;
 $('checkStored').disabled=active;$('saveStored').disabled=active||index?.origin!=='memory'||storedStatus?.state!=='empty'||storedStatus?.integrity!=='count-matches'||!$('confirmSave').checked;
 $('openStored').disabled=active||storedStatus?.state!=='committed'||storedStatus?.integrity!=='count-matches';
 $('discardStored').disabled=active||!storedStatus||storedStatus.state==='empty'||!$('confirmDiscard').checked;
}
function clearResults(){ $('results').replaceChildren();$('pointEvidence').replaceChildren();}
function resetStoredStatus(){storedStatus=null;$('confirmSave').checked=false;$('confirmDiscard').checked=false;$('storedInfo').textContent='保存状況を確認してください。'}
function showStoredStatus(s){storedStatus=s;$('confirmSave').checked=false;$('confirmDiscard').checked=false;const state=s.state==='committed'?'確定した端末索引':s.state==='staging'?'途中の索引（再開・閲覧不可）':'空の保存枠';$('storedInfo').textContent=state+' ／ 保存番号 '+s.generation+(s.id?' ／ '+s.written+'/'+s.pageCount+'頁':'')+(s.integrity==='page-count-mismatch'?' ／ ページ数に問題があります。照合・新規保存を停止します。':!s.integrity?' ／ 再保存の前に保存状況を確認してください。':'');update();}
function terminate(message){if(worker)worker.terminate();worker=null;job=null;serial++;index=null;resetStoredStatus();clearResults();$('summary').hidden=true;if(message)setStatus(message);update();}
function ensureWorker(){
 if(worker)return true;
 try{worker=new Worker(new URL('./paged-index-worker.mjs',import.meta.url),{type:'module'})}catch{setStatus('この端末では点検Workerを開始できません。');return false}
 const w=worker;
 w.onerror=()=>{if(w===worker)terminate('点検Workerを終了しました。端末の索引保存状況を読み直してください。元しおり・世界は変更していません。')};
 w.onmessage=({data:m})=>{
  if(w!==worker||!job||m?.jobId!==job.id)return;
  if(m.type==='progress'){setStatus(m.phase==='source'?'元音のSHA照合 '+mib(m.done??0)+' / '+mib(m.total??0):m.phase==='rechecking'?'分割した台帳と元の値・座標を再照合しています…':'台帳ページ '+(m.pages??0)+'件を用意中');return}
  if(m.type==='query-progress'){setStatus('候補 '+m.processed+'/'+m.total+'件を確認 ／ 比較可能 '+m.evaluated+'件');return}
  if(m.type==='save-progress'){setStatus(m.phase==='stage'?'別領域へ確定ページ '+m.written+'/'+m.total+'を保存中…':'全ページを独立再読込中。まだ確定した索引として公開していません。');return}
  if(m.type==='ready'){
   job=null;index={summary:m.summary,points:m.points,origin:m.origin};chosen=null;$('file').value='';renderIndex();
   setStatus(m.origin==='stored'?'端末索引の全ページと保存時観測・固定座標を確認しました。現在の元WAVは再照合していません。':'原録音のSHA・観測台帳・固定座標・ページの再読込を確認しました。現在の世界は変更していません。');update();return;
  }
  if(m.type==='query-result'){job=null;showQuery(m.result);update();return}
  if(m.type==='store-status'||m.type==='saved-index'||m.type==='discarded-index'){
   job=null;if(m.drop){index=null;clearResults()}showStoredStatus(m.status);
   setStatus(m.type==='saved-index'?'端末の別領域に確定索引を保存しました。原音・元しおりは含みません。':m.type==='discarded-index'?'確認した索引だけを破棄しました。元世界・元しおりは変更していません。':'別保存領域の状態を確認しました。');update();return;
  }
  if(m.type==='cancelled'||m.type==='error'||m.error){
   const kind=job.type;job=null;if(m.stale){index=null;clearResults()}
   if(kind==='build'){terminate(m.type==='cancelled'?'点検を中断しました。部分索引は公開されません。':'点検を完了できません。元しおりは変更していません。 '+(m.error??''));return}
   if(kind==='save-index'||kind==='discard-index'||kind==='store-status'||kind==='open-index'){resetStoredStatus();if(kind==='open-index'){index=null;clearResults()}setStatus('操作を完了できません。既存の索引や途中ページは自動削除していません。保存状況を読み直してください。 '+(m.error??''));}
   else{$('results').replaceChildren();setStatus('検索を完了できません。結果を表示しません。 '+(m.error??''));}update();
  }
 };
 return true;
}
function startBuild(){
 if(job||!chosen)return;terminate();if(chosen.size>MAX_BACKUP_BYTES){setStatus('元しおりの容量上限を超えています。');return}
 if(!ensureWorker())return;const id=++serial;job={id,type:'build'};update();setStatus('元しおりと録音SHAを照合しています…');worker.postMessage({type:'build',jobId:id,file:chosen});
}
function storeAction(type,extra={}){
 if(job||!ensureWorker())return;const id=++serial;job={id,type};update();setStatus(type==='save-index'?'点検索引を別領域に保存する準備中…':type==='open-index'?'端末索引のページSHA・保存された観測と座標を照合中…':'端末の別保存領域を確認しています…');worker.postMessage({type,jobId:id,...extra});
}
function renderIndex(){
 const s=index.summary,counts=s.pointCounts;
 $('info').textContent='元世界版 '+s.revision+' ／ '+s.sourceCount+'録音 ／ '+s.scoreCount+'譜面区間 ／ 1秒 '+counts[1000]+' ／ 50ms '+counts[50]+' ／ 250ms '+counts[250]+' ／ 残余 '+counts.residual+'。元音 '+mib(s.rawBytes)+'（索引へ複製しません） ／ '+s.pageCount+'頁・'+mib(s.totalIndexBytes)+'。';
 $('digest').textContent=s.digest;$('scope').textContent=s.version+' · '+(index.origin==='stored'?'保存時の元音照合記録。現在の原音・世界は未照合。':'元しおりを現在照合した一時索引。');
 const scales=[1000,250,50,null];$('scale').replaceChildren(...scales.filter(x=>index.points.some(p=>p.scale===x)).map(x=>{const o=el('option',scaleLabel(x));o.value=String(x);return o}));renderPoints();
}
function point(){return index?.points.find(p=>p.id===$('id').value)??null}
function renderPoints(){
 if(!index)return;const ms=$('scale').value==='null'?null:Number($('scale').value),pts=index.points.filter(p=>p.scale===ms);
 $('id').replaceChildren(...pts.map(p=>{const o=el('option',p.sourceHash.slice(0,10)+'… '+p.startFrame+'–'+p.endFrame+' frames'+(p.detail?.comparable?'':'（比較なし）'));o.value=p.id;return o}));renderPoint();
}
function renderPoint(){
 clearResults();const p=point();if(!p){update();return}const d=p[$('lens').value];
 $('pointEvidence').append(el('p','観測ID：'+p.id),el('p','元SHA '+p.sourceHash+' ／ 原フレーム ['+p.startFrame+', '+p.endFrame+')'));
 $('pointEvidence').append(el('p',p.comparisonDomain??'残余など比較領域なし'),el('p',d?.xyz?'保存された固定校正で再計算した表示位置 '+d.xyz.map(x=>x.toFixed(6)).join(' / '):'保存校正に基づく表示位置なし。未計測を遠い点として置きません。'),
 el('p',d?.threshold===null||!d?'確定近辺を判定する保存閾値がありません。距離が定義できても近／遠は未判定です。':'保存閾値 '+d.threshold+'（知覚的閾値ではありません）'));update();
}
function startQuery(){
 if(job||!worker||!point()?.[$('lens').value]?.comparable)return;
 const id=++serial;job={id,type:'query'};$('results').replaceChildren();setStatus('選択した観測の全候補を、保存された尺度・比較領域の条件でページ走査しています…');update();worker.postMessage({type:'query',jobId:id,id:point().id,lens:$('lens').value});
}
function showQuery(q){
 const partial=!q.complete,root=$('results');root.replaceChildren();
 root.append(el('h2',partial?'中断した検索（未完了）':'完全なページ走査結果'),el('p','比較済み '+q.evaluated+' ／ 確定近 '+(q.knownNear?.length??0)+' ／ 確定遠 '+(q.knownFar?.length??0)+' ／ 閾値なし未判定 '+(q.unresolved?.length??0)+' ／ 比較外 '+(q.notComparable??0)+' ／ 未走査 '+(q.unvisited??0)+'。'));
 if(partial){root.append(el('p','未走査には別尺度・別領域の候補も含まれます。未知の候補を遠い音として扱わず、全体順位や完全な近傍一覧を出しません。確定近／遠は走査済みの範囲だけです。'));setStatus('検索を中断しました。元の世界と索引は変更していません。');return}
 root.append(el('p','定規：既存の音色地図と同じmax正規化→Hellinger。独立Observerの距離とは別。非表示録音も比較に含み、現在の世界の描画範囲とは別です。'));
 const list=el('ol');for(const r of (q.rank??[]).slice(0,8)){list.append(el('li',r.id+' ／ '+r.d.toPrecision(12)))}root.append(el('h3','完全走査後の上位8件（同順位はID順）'),list);
 const allRanks=el('details');allRanks.append(el('summary','比較可能な全距離 '+(q.rank??[]).length+'件'));for(const [i,r] of (q.rank??[]).entries())allRanks.append(el('p',(i+1)+'. '+r.id+' ／ '+r.d.toPrecision(12)));root.append(allRanks);
 const details=el('details');details.append(el('summary','確定近／遠の全走査結果'));for(const [name,rows] of [['確定近',q.knownNear??[]],['確定遠',q.knownFar??[]]]){details.append(el('h4',name));for(const r of rows)details.append(el('p',r.id+' ／ '+r.d.toPrecision(12)))}root.append(details);setStatus('完全なページ走査が終了しました。');
}
$('file').onchange=()=>{terminate();chosen=$('file').files?.[0]??null;setStatus(chosen?'ファイルを選択しました。明示的に点検を開始してください。':'元しおりを選んでください。');update()};
$('build').onclick=startBuild;$('query').onclick=startQuery;$('scale').onchange=renderPoints;$('id').onchange=renderPoint;$('lens').onchange=renderPoint;
$('checkStored').onclick=()=>storeAction('store-status');$('confirmSave').onchange=update;$('confirmDiscard').onchange=update;
$('saveStored').onclick=()=>{if(!$('saveStored').disabled)storeAction('save-index',{confirmed:true,expectedGeneration:storedStatus.generation})};
$('openStored').onclick=()=>{if(!$('openStored').disabled)storeAction('open-index')};
$('discardStored').onclick=()=>{if(!$('discardStored').disabled)storeAction('discard-index',{confirmed:true,expected:storedStatus})};
$('cancel').onclick=()=>{if(!job)return;if(job.type==='build'){terminate('点検を中断しました。部分索引を残しません。');chosen=null;$('file').value='';update()}else{worker?.postMessage({type:'cancel',jobId:job.id});setStatus('操作を中断しています。途中保存は別領域に残る場合があります。')}};
$('clear').onclick=()=>{chosen=null;$('file').value='';terminate('この画面の一時索引を閉じました。確定済み・途中保存は自動削除しません。保存状況を確認してください。元しおりは変更していません。')};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&job){if(job.type==='build'){chosen=null;$('file').value='';terminate('画面を離れたため点検を中断しました。')}else worker?.postMessage({type:'cancel',jobId:job.id})}});
window.addEventListener('pagehide',()=>terminate(),{once:true});update();
