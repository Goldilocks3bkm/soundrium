const E=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function sameListeningExportContext(base,now){
 return !!now?.enabled&&base?.projectRevision===now.projectRevision&&base.worldToken===now.worldToken&&base.intensity===now.intensity&&base.storageMode===now.storageMode&&same(base.assetOrder,now.assetOrder)&&base.assets instanceof Map&&now.assets instanceof Map&&base.assetOrder.every(h=>base.assets.get(h)===now.assets.get(h));
}
export function mountListeningExport(container,{plan,getContext,readCoreSnapshot,createWorker=()=>new Worker(new URL('./world-listening-export-worker.mjs',import.meta.url),{type:'module'})}){
 const root=E('section',undefined,'info-card');root.append(E('b','元音のWAVを書き出す'),E('p','現在の比較可能な1秒区間を元の録音順に連結します。原音版はPCMをそのまま、世界版は速度と音量を編集（速度にピッチが連動）。新しい音や補間による欠損の復元、ミックス、フェード追加はしません。原音・地図・譜面は変えません。','note'));
 root.append(E('p','同じサンプルレート・チャンネル・ビット深度・WAV形式の録音のみ。混在時は録音の層で揃えてください。上限64MiB、520秒。非表示・未定義の区間は比較計画に含まれません。元音照合不可があれば書き出しを拒否します。','note'));
 const original=E('button','原音版を準備'),edited=E('button','世界版を準備'),cancel=E('button','準備を中止'),download=E('button','WAVを保存'),status=E('p','待機中','note');status.setAttribute('role','status');for(const b of [original,edited,cancel,download])b.type='button';cancel.disabled=true;download.hidden=true;
 root.append(original,edited,cancel,download,status);container.append(root);
 let active=true,job=null,serial=0,result=null,url=null,preparedContext=null;
 function clearResult(){if(url)URL.revokeObjectURL(url);url=null;result=null;preparedContext=null;download.hidden=true;}
 function controls(){const ready=active&&!job&&plan?.entries?.length>0&&plan.unavailable===0&&getContext()?.enabled;original.disabled=edited.disabled=!ready;cancel.disabled=!job;}
 function cancelJob(message='準備を中止しました。'){serial++;if(job){const worker=job.worker;job=null;try{worker?.terminate()}catch{}}clearResult();if(active)status.textContent=message;controls();}
 async function check(base){
  if(!active||!sameListeningExportContext(base,getContext()))return false;
  if(base.storageMode==='ready'){try{const core=await readCoreSnapshot();if(core.revision!==base.projectRevision||!same(core.assetOrder,base.assetOrder))return false;}catch{return false;}}
  return active&&sameListeningExportContext(base,getContext());
 }
 async function start(mode){
  if(job||!active||!plan?.entries?.length||plan.unavailable!==0)return;
  clearResult();const base=getContext();if(!base?.enabled)return;const s=++serial,token='wav-'+s;job={token,worker:null,base};controls();status.textContent='現在の元録音順を確認中…';
  try{
   if(!await check(base)||!job||s!==serial)throw Error('世界が更新されました。開き直してね。');
   const used=new Set(plan.entries.map(e=>e.sourceHash)),assets=base.assetOrder.filter(h=>used.has(h)).map(h=>{const a=base.assets.get(h);if(!a)throw Error('元録音が欠損しています。');return {hash:a.hash,file:a.file,analysis:a.analysis};});
   const w=createWorker();job.worker=w;
   const stale=()=>cancelJob('世界が更新されました。書き出しを中止しました。');
   w.onmessage=async({data:m})=>{
    if(!active||!job||s!==serial||m?.token!==token)return;
    if(m.type==='progress'){if(!sameListeningExportContext(base,getContext())){stale();return;}const p=m.progress;status.textContent=(p.phase==='verify'?'元録音SHAを照合中 ':'元PCMを連結・編集中 ')+p.done+' / '+p.total;return;}
    if(m.type==='error'){cancelJob(m.error||'WAVを準備できませんでした。');return;}
    if(m.type!=='done')return;
    // Worker may finish while the panel or core changes. Recheck before
    // allowing even a temporary downloadable URL to exist.
    if(!await check(base)||s!==serial||!job){if(active&&s===serial)stale();return;}
    w.terminate();job=null;result=m.result;preparedContext=base;
    if(!(result?.blob instanceof Blob)||result.blob.type!=='audio/wav'||result.bytes!==result.blob.size){cancelJob('書き出し結果を確認できません。');return;}
    status.textContent=(mode==='original'?'原音版':'世界版')+' · '+result.entries+'区間 · '+result.seconds.toFixed(2)+'秒 · '+result.sampleRate+'Hz / '+result.channels+'ch / '+result.bits+'bit · '+(result.bytes/1024/1024).toFixed(2)+'MiB。保存ボタンでダウンロードできます。';
    download.hidden=false;controls();
   };
   w.onerror=()=>{if(active&&s===serial)cancelJob('書き出し処理を開始できませんでした。');};
   w.postMessage({type:'export',token,input:{plan,assets,assetOrder:base.assetOrder,mode}});
  }catch(e){if(active&&s===serial)cancelJob(e.message||'WAVを準備できませんでした。');}
 }
 original.onclick=()=>void start('original');edited.onclick=()=>void start('world');cancel.onclick=()=>cancelJob();
 download.onclick=async()=>{
  if(!active||!result||!preparedContext)return;const s=serial,base=preparedContext,row=result;
  if(!await check(base)||s!==serial||result!==row){if(active&&s===serial)cancelJob('世界が更新されました。準備し直してください。');return;}
  if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(row.blob);const a=E('a');a.href=url;a.download='soundrium-'+(row.mode==='original'?'original':'world')+'-edit.wav';document.body.append(a);a.click();a.remove();
  // Keep the object URL alive until the panel closes or a new export starts;
  // some mobile browsers resolve the download asynchronously.
  status.textContent='ダウンロードを開始しました。元録音と譜面は変更していません。';
 };
 // Local display changes can invalidate a prepared result without a worker
 // progress event; the final click also rechecks the durable core revision.
 const interval=setInterval(()=>{if((job||result)&&!sameListeningExportContext(job?.base??preparedContext,getContext()))cancelJob('世界が更新されました。準備を中止しました。');else controls();},500);
 const hidden=()=>{if(document.hidden&&job)cancelJob('画面を離れたため準備を中止しました。');};document.addEventListener('visibilitychange',hidden);
 controls();queueMicrotask(()=>{if(active)controls()});return {destroy(){active=false;clearInterval(interval);document.removeEventListener('visibilitychange',hidden);cancelJob();root.remove();}};
}
