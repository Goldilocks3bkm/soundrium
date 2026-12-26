import {readVisitPack,makeVisitPack,previewVisitPack,applyVisitPack} from './real-visit-pack.mjs';
export function mountVisitPack(container,{getState,getAssets,readCore,readState,onSaved,onNotice,onRefresh}){
 const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!==null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
 const root=el('div',null,{class:'info-card'}),status=el('p','原音を含まない別JSON。元音付きしおりと一緒に保管してください。',{role:'status','aria-live':'polite'}),previewBox=el('div',null);
 const button=t=>el('button',t,{type:'button'});
 const exp=button('実訪問パックを保存'),imp=button('実訪問パックを読み込む'),stop=button('照合を中止'),file=el('input',null,{type:'file',accept:'.json,application/json'});file.hidden=true;stop.hidden=true;
 const textDetails=el('details',null),summary=el('summary','ファイル保存ができない場合（JSONテキスト）'),output=el('textarea',null,{'aria-label':'書き出した実訪問JSON',readonly:'readonly',rows:'4'}),input=el('textarea',null,{'aria-label':'復元する実訪問JSON',rows:'4'}),makeText=button('実訪問JSONを表示'),readText=button('入力JSONを照合');
 for(const a of [output,input])a.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:.78rem;';textDetails.append(summary,makeText,output,input,readText);
 let ready=true,pending=false,controller=null,preview=null;
 const options=(signal)=>({readCore,getAssets,readState,signal,onProgress:(n,total)=>{if(ready)status.textContent='原録音照合 '+n+'/'+total+'（音は再生しません）';}});
 function update(){exp.disabled=pending;imp.disabled=pending;makeText.disabled=pending;readText.disabled=pending;stop.hidden=!pending;}
 async function work(fn){if(!ready||pending)return;pending=true;controller=new AbortController();update();try{await fn(controller.signal);}catch(e){if(ready)status.textContent=e.message||'実訪問パックを処理できませんでした。';}finally{pending=false;controller=null;if(ready)update();}}
 exp.onclick=()=>void work(async signal=>{
  preview=null;previewBox.replaceChildren();
  const pack=await makeVisitPack(getState(),options(signal));
  if(!ready||signal.aborted)return;const blob=new Blob([JSON.stringify(pack)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a',null,{href:url,download:'Soundrium-real-visits-pack.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
  status.textContent='原録音 '+pack.coreSourceOrder.length+'件、確認 '+pack.visits.pairs.length+'組の記録を書き出しました。録音バイトは含みません。';
 });
 makeText.onclick=()=>void work(async signal=>{const pack=await makeVisitPack(getState(),options(signal));if(!ready||signal.aborted)return;output.value=JSON.stringify(pack);status.textContent='原録音 '+pack.coreSourceOrder.length+'件・確認 '+pack.visits.pairs.length+'組を照合済み。テキストを選んで保存できます。';});
 imp.onclick=()=>file.click();stop.onclick=()=>controller?.abort();
 const startImport=selected=>{if(!selected)return;preview=null;previewBox.replaceChildren();void work(async signal=>{
  const pack=await readVisitPack(selected);if(!ready||signal.aborted)return;
  preview=await previewVisitPack(pack,options(signal));if(!ready||signal.aborted)return;
  const p=preview;previewBox.replaceChildren(el('b','復元の内容を確認'),el('p','原録音 '+p.sourceCount+'件の順序・全WAV SHA・PCMペイロードを照合済み。現在の実訪問は空です。'),
   el('p','同外出 '+p.counts.sameOuting+'組 / 編集由来 '+p.counts.derived+'組 / 別日同場所 '+p.counts.laterSame+'組 / 別日別場所 '+p.counts.laterDifferent+'組。比較条件未確定 '+p.counts.provisional+'組。'),
   el('p','元世界rev '+p.sourceCoreRevision+' → 現世界rev '+p.localCoreRevision+'（移行元の版は情報のみ。世界の版は変更しません）。'));
  const list=el('details',null);list.append(el('summary','確認する録音の組と関係'));
  const name=h=>getAssets().get(h)?.name??h.slice(0,8);
  const kinds={'same-outing':'同じ外出','derived':'編集・切り出し由来','later-same-place':'別日・同場所','later-different-place':'別日・別場所'};
  for(const x of p.pairs)list.append(el('p',name(x.a)+' → '+name(x.b)+'：'+kinds[x.kind]+'（録音系 '+x.chain+' / 処理 '+x.processing+'）'));
  previewBox.append(list);
  const check=el('input',null,{type:'checkbox'}),lab=el('label','このファイルの本人確認記録を引き継ぎます。元音・世界・譜面は変えません。');lab.append(check);
  const accept=button('実訪問の記録だけ復元'),cancel=button('復元をやめる');accept.disabled=true;
  check.onchange=()=>accept.disabled=!check.checked;cancel.onclick=()=>{preview=null;previewBox.replaceChildren();status.textContent='復元をやめました。何も書き込んでいません。';};
  accept.onclick=()=>{if(preview!==p||!check.checked)return;accept.disabled=cancel.disabled=check.disabled=true;
   void work(async signal=>{
    const r=await applyVisitPack(p,{confirm:true,signal});preview=null;
    // A cross-DB race is reported even if the panel no longer exists.
    onSaved(r.saved,r.coreStillCurrent);
    onNotice(r.coreStillCurrent?'実訪問の記録だけ復元しました。':'記録はSHA付きで保存しましたが、同時に世界が変更されました。現在の世界との一致を再確認してください。');
    if(ready){previewBox.replaceChildren();status.textContent=r.coreStillCurrent?'復元済み。世界はそのままです。':'世界の変更を検出しました。原音SHAを再確認してください。';onRefresh?.();}
   });
  };
  previewBox.append(lab,accept,cancel);status.textContent='プレビューのみ。確認するまで書き込みません。';
 });};
 file.onchange=()=>{const f=file.files?.[0];file.value='';startImport(f);};readText.onclick=()=>startImport(new Blob([input.value],{type:'application/json'}));
 root.append(el('b','実訪問の記憶パック（別JSON）'),el('p','しおりを復元した後、同じ原録音順の空の実訪問へ読み込めます。未知の録音・編集と希少性は推定しません。既存記録は上書きしません。'),exp,imp,stop,file,status,textDetails,previewBox);container.append(root);
 return {destroy(){ready=false;controller?.abort();root.remove();}};
}
