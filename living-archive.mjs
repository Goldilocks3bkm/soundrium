// Independent archive viewer. The only loaded data is the user's selected JSON.
// No local core/sidecar APIs. No play, restore, import, save or network operations.
import {MAX_LIVING_PACK_BYTES} from './living-export.mjs';
import {livingVisual,projectLivingVisual,paintLivingVisual} from './living-branch-visual.mjs';
const fmt=(x,n=4)=>Number.isFinite(x)?Number(x).toFixed(n):'未定義';
export function mountLivingArchive(root,{doc=globalThis.document,env=globalThis,workerFactory=()=>new Worker(new URL('./living-archive-worker.mjs',import.meta.url),{type:'module'})}={}){
 const el=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 let disposed=false,job=null,serial=0,pack=null,branchIndex=0,eventIndex=0,mode='3d',yaw=-Math.PI/4,pitch=.55,selected=null,inputKind=null;
 const status=el('p','ファイルかJSONテキストを選び、照合を開始してください。','note');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const panel=el('section'),content=el('section');content.hidden=true;
 const file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Living表示枝の退避JSONファイル');
 const paste=el('textarea');paste.maxLength=MAX_LIVING_PACK_BYTES;paste.rows=5;paste.placeholder='退避したJSONテキスト';paste.setAttribute('aria-label','Living表示枝の退避JSONテキスト');
 const fileLabel=el('label','退避JSONファイル');fileLabel.append(file);
 const textLabel=el('label','または退避JSONテキスト');textLabel.append(paste);
 const button=(text,fn)=>{const e=el('button',text);e.type='button';e.onclick=fn;return e};
 const open=button('照合して閲覧',()=>verify()),cancel=button('照合を中断',()=>abort('照合を中断しました。')),clear=button('閲覧内容を閉じる',()=>reset('閲覧内容を閉じました。元の退避ファイルは変更していません。'));
 cancel.disabled=true;open.disabled=true;clear.disabled=true;
 panel.append(el('h2','退避した枝を選ぶ'),el('p','最大6MiB＋4KiB。選択したファイルまたは貼り付けたJSONだけを、このページ内で照合します。'),fileLabel,textLabel,open,cancel,clear,status);
 root.append(panel,content);
 function controls(){open.disabled=disposed||!!job||!inputKind;cancel.disabled=!job;clear.disabled=!job&&!pack&&!inputKind}
 function clearView(){pack=null;content.hidden=true;content.replaceChildren();selected=null;branchIndex=eventIndex=0}
 function abort(message){if(job){clearTimeout(job.timer);job.worker.terminate();job=null;serial++}clearView();if(message)status.textContent=message;controls()}
 function reset(message){abort(message);file.value='';paste.value='';inputKind=null;controls()}
 function change(kind){abort('新しい入力を選びました。照合するまで内容は表示しません。');if(kind==='file'){paste.value='';inputKind=file.files?.[0]?'file':null}else{file.value='';inputKind=paste.value.trim()?'text':null}controls()}
 file.onchange=()=>change('file');paste.oninput=()=>change('text');
 async function verify(){
  if(disposed||job||!inputKind)return;clearView();const input=inputKind==='file'?file.files?.[0]:paste.value;
  if(input instanceof Blob?input.size>MAX_LIVING_PACK_BYTES:typeof input!=='string'||input.length>MAX_LIVING_PACK_BYTES||new TextEncoder().encode(input).length>MAX_LIVING_PACK_BYTES){status.textContent='退避JSONの容量上限を超えています。表示しません。';controls();return}
  let worker;try{worker=workerFactory()}catch{status.textContent='この端末では照合Workerを利用できません。元ファイルは変更しません。';return}
  const id=++serial,j={id,worker,timer:null};job=j;controls();status.textContent='全枝・全段階とSHAを照合しています…';
  const fail=message=>{if(job!==j)return;abort(message)};
  try{
   j.timer=setTimeout(()=>fail('照合の時間上限に達しました。元のJSONは変更せず、閲覧を停止します。'),90000);
   worker.onerror=()=>fail('この端末では照合を完了できません。退避JSONの元の版で確認してください。');
   worker.onmessage=({data})=>{
    if(disposed||job!==j||data?.jobId!==id)return;clearTimeout(j.timer);worker.terminate();job=null;
    if(!data.pack){clearView();status.textContent=data.error==='archive-size'?'退避JSONの容量上限を超えています。':'この版で退避JSONの整合性を確認できません。欠損・版の違い・計算環境差などを区別できないため、復元・表示は行いません。';controls();return}
    pack=data.pack;branchIndex=0;eventIndex=pack.ledger.branches[0].events.length-1;selected=null;mode='3d';yaw=-Math.PI/4;pitch=.55;
    // Release raw input after successful read-only verification.
    file.value='';paste.value='';inputKind=null;
    status.textContent='全枝・全段階の内部照合が完了しました。元WAVや現在の世界との照合はしていません。';controls();render();
   };
   worker.postMessage({jobId:id,input});
  }catch{fail('照合を開始できませんでした。元のJSONは変更しません。')}
 }
 function select(label,options,value,onchange){const labelEl=el('label',label),s=el('select');s.setAttribute('aria-label',label);for(const [id,title]of options){const o=el('option',title);o.value=String(id);s.append(o)}s.value=String(value);s.onchange=()=>onchange(s.value);labelEl.append(s);return labelEl}
 function render(){
  if(disposed||!pack)return;content.hidden=false;content.replaceChildren();
  const ledger=pack.ledger,b=ledger.branches[branchIndex],e=b.events[eventIndex];
  content.append(el('h2','退避した世界の枝（閲覧専用）'),el('p','元の端末の世界版・保存順をそのまま表示します。現在の世界版や録音の存在を確認していません。退避された座標を表示した比較図で、当時の歩行景観そのものではありません。','note'),
   el('p','書出し日時：'+pack.exportedAt+' ／ '+ledger.branches.length+'枝・'+ledger.generation+'段階 ／ 版 '+ledger.version),
   select('保存した枝',ledger.branches.map((b,i)=>[i,'枝 '+(i+1)+' · '+b.events.length+'段階']),branchIndex,v=>{branchIndex=Number(v);eventIndex=ledger.branches[branchIndex].events.length-1;selected=null;render()}),
   select('元端末の保存段階',b.events.map((e,i)=>[i,'段階 '+(i+1)+' · 元世界版 '+e.base.revision+' · '+({start:'起点',settings:'設定',append:'録音追加'}[e.kind])]),eventIndex,v=>{eventIndex=Number(v);selected=null;render()}),
   el('p','元世界版 '+e.base.revision+' ／ '+e.base.sourceOrder.length+'録音 ／ '+e.nodes.length+'点 ／ 仮想経過 '+e.virtualDay+'日'),
   el('p','保存済み確定近 '+e.knownNear+' ／ 確定遠 '+e.knownFar+' ／ 未判定 '+e.unknown+' ／ 再訪成熟なし。現在の録音への分類・比較は行いません。','note'));
  const view={...b,events:b.events.slice(0,eventIndex+1)},original=livingVisual(view,{original:true}),scene=livingVisual(view);
  const figures=el('div',undefined,'figures'),canvases=[original,scene].map((data,i)=>{const wrap=el('div'),canvas=el('canvas');canvas.width=600;canvas.height=380;canvas.setAttribute('aria-label',i?'保存されたLiving表示の図':'保存された元座標の図');wrap.append(el('b',i?'保存されたLiving表示':'保存された元の座標'),canvas);figures.append(wrap);return{data,canvas}});
  const draw=()=>{for(const {data,canvas} of canvases){const ctx=canvas.getContext('2d');if(ctx)paintLivingVisual(ctx,projectLivingVisual(data,{width:600,height:380,mode,yaw,pitch,selected}));}};
  const modes=el('div',undefined,'controls'),rot1=button('左へ回る',()=>{yaw-=.3;draw()}),rot2=button('右へ回る',()=>{yaw+=.3;draw()}),up=button('上から',()=>{pitch=Math.min(1.25,pitch+.2);draw()}),down=button('横から',()=>{pitch=Math.max(.1,pitch-.2);draw()});for(const x of [rot1,rot2,up,down])x.disabled=mode==='map';
  modes.append(button(mode==='3d'?'平面図へ':'立体図へ',()=>{mode=mode==='3d'?'map':'3d';render()}),rot1,rot2,up,down);
  const point=el('div');const pointInfo=()=>{
   const n=scene.nodes.find(n=>n.id===selected);point.replaceChildren();
   if(!n){point.append(el('p','点を選ぶと保存された座標と、その点の確認済み辺だけを表示します。','note'));return}
   point.append(el('p','選択した元区間ID：'+n.id,'hash'),el('p','元座標 '+n.position.map(x=>fmt(x)).join(' / ')+' ／ 保存表示座標 '+n.center.map(x=>fmt(x)).join(' / ')),
    el('p','仮想年齢 '+n.ageDays+'日 ／ alpha '+fmt(n.alpha)+' ／ この段階の移動 '+fmt(n.eventDisplacement)+' ／ 造形seed '+scene.seed));
   const members=scene.edges.filter(x=>x.a===n.id||x.b===n.id);const details=el('details');details.append(el('summary','この点の保存された確定辺 '+members.length+'件'));
   for(const edge of members)details.append(el('p',(edge.a===n.id?edge.b:edge.a)+' ／ 距離 '+fmt(edge.d),'hash'));point.append(details);
  };
  content.append(figures,modes,select('保存された点の選択',[['','点を選ぶ'],...scene.nodes.map(n=>[n.id,n.id.slice(0,12)+'… '+n.id.split(':').slice(-2).join('–')])],selected??'',v=>{selected=v||null;draw();pointInfo()}),point);
  pointInfo();draw();
  const info=el('details');info.append(el('summary','当時の設定・録音識別子・整合性の証拠'),el('p','保存された観測台帳のSHAは、元音や分析を再取得した証明ではありません。退避JSON内部の照合だけです。','note'));
  const p=el('pre');p.textContent=JSON.stringify({packDigest:pack.digest,branchId:b.id,eventToken:e.eventToken,baseToken:e.base.baseToken,previousToken:e.previousToken,worldRevision:e.base.revision,sourceOrder:e.base.sourceOrder,sources:e.base.sources,hiddenSourceHashes:e.base.hiddenSourceHashes,domain:e.base.domain,lens:e.base.lens,calibrationToken:e.base.calibrationToken,projectionVersion:e.base.projectionVersion,settings:e.settings,echo:e.echo},null,2);info.append(p);content.append(info);
 }
 const hide=()=>{if(doc.hidden&&job)abort('画面を離れたため照合を中断しました。')};
 const pagehide=()=>destroy();
 doc.addEventListener?.('visibilitychange',hide);env.addEventListener?.('pagehide',pagehide);
 function destroy(){if(disposed)return;disposed=true;abort();file.value='';paste.value='';inputKind=null;doc.removeEventListener?.('visibilitychange',hide);env.removeEventListener?.('pagehide',pagehide)}
 return{destroy};
}
