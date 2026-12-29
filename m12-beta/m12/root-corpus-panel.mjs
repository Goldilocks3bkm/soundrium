// Mounted in the old application's own Add Sound panel. The root session
// survives opening/closing the panel; completing a request cannot remount or
// overwrite a previously presented legacy scene.
const fmt=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':(n/1e6).toFixed(1)+' MB';
const make=(doc,tag,text,cls)=>{const x=doc.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x;};
export function mountRootCorpusPanel(host,session,{canMutate=()=>true,onCommitted=()=>{},doc=host.ownerDocument}={}){
 const box=make(doc,'div',null,'info-card m12-corpus-panel'),title=make(doc,'b','音の世界を育てる（新しい観測基盤）'),intro=make(doc,'p','長いWAVも複数の音も同じ世界で観測します。容量不足や解析待ちは原音の保存と別に扱います。','note');
 const choose=make(doc,'input');choose.type='file';choose.accept='.wav,audio/wav,audio/x-wav';choose.multiple=true;choose.setAttribute('aria-label','新しい観測世界にWAVを追加');
 const add=make(doc,'button','選んだWAVを追加');add.type='button';
 const inspect=make(doc,'button','以前の世界の原音を確認');inspect.type='button';
 const preview=make(doc,'p','以前の世界は変更しません。','note');
 const copy=make(doc,'button','原音をコピーして世界を再構築');copy.type='button';copy.hidden=true;
 const cancel=make(doc,'button','解析を中断');cancel.type='button';cancel.hidden=true;
 const status=make(doc,'p','新しい観測台帳はまだ開いていません。','note');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const previous=make(doc,'details',null,'m12-previous-world');previous.append(make(doc,'summary','以前の世界を引き継ぐ'),inspect,preview,copy);
 box.append(title,intro,choose,add,cancel,status,previous);host.append(box);
 let ownError=null,selectedFiles=[],planned=false;
 const alive=()=>box.isConnected;
 function draw(s){
  if(!alive())return;
  const blocked=!!s.active||s.closed||!canMutate();choose.disabled=blocked;add.disabled=blocked||!selectedFiles.length;inspect.disabled=blocked;copy.disabled=blocked||!s.plan;copy.hidden=!s.plan||s.plan.files.length===0;cancel.hidden=!s.active||s.active==='legacy-plan';
  if(s.plan)preview.textContent='従来の世界 '+s.plan.files.length+'原音。新規コピー '+s.plan.copyCount+'件（'+fmt(s.plan.copyBytes)+'）、照合済み '+s.plan.existingCount+'件。旧の譜面・世界・しおりはそのまま残ります。';
  else if(!s.active&&!ownError)preview.textContent=planned?'以前の保存済み世界は見つかりませんでした。':'以前の原音は確認するまで読み込みません。旧世界は保持します。';
  if(ownError||s.error)status.textContent=ownError??s.error;
  else if(s.progress){const labels={'legacy-source':'原音を照合・保全中','archive':'原音を保存中','observe-source':'全録音を観測中','observation':'観測値を準備中','world-reconstruction':'世界を再構築中'};status.textContent=labels[s.progress.stage]??'観測を準備中';}
  else if(s.active)status.textContent='端末内の処理を確認しています…';
  else if(s.catalog)status.textContent='保全 '+s.catalog.sources.length+'原音。'+(s.latest?'新しい観測版 '+s.latest.revisionHash.slice(0,10)+' を確定。景色の表示は別に切り替わります。':'まだ確定した観測世界はありません。');
 }
 async function run(kind,args){
  if(!canMutate())return;ownError=null;
  try{const r=await session.send(kind,args);if(kind==='legacy-plan')planned=true;
   if(kind!=='legacy-plan'){selectedFiles=[];choose.value='';if(r.failed?.length)ownError=r.failed.length+'件の追加が未確認です。原音と以前の確定世界を保持します。';if(r.packet)onCommitted(r);}
  }catch(e){ownError=String(e.message??e);}finally{draw(session.snapshot());}
 }
 choose.onchange=()=>{selectedFiles=Array.from(choose.files??[]);draw(session.snapshot());};
 add.onclick=()=>void run('import',{files:selectedFiles.slice()});inspect.onclick=()=>void run('legacy-plan',{});
 copy.onclick=()=>{const p=session.snapshot().plan;if(p)void run('legacy-copy',{confirmed:true,expectedRevision:p.legacyRevision});};cancel.onclick=()=>session.cancel();
 const unsubscribe=session.subscribe(draw);
 // When original panel is removed, stop observing DOM, but retain worker/job.
 const observer=typeof MutationObserver==='function'?new MutationObserver(()=>{if(!alive()){unsubscribe();observer.disconnect();}}):null;
 observer?.observe(doc.documentElement,{childList:true,subtree:true});
 return {box,refresh:()=>draw(session.snapshot()),dispose(){unsubscribe();observer?.disconnect();box.remove();}};
}
