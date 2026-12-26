import {makeReceiptPack,readReceiptPackText,previewReceiptPack,commitReceiptPack,MAX_PACK_BYTES} from './common-receipt-pack.mjs';
const el=(t,txt,cls)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;};
const btn=(l,fn)=>{const b=el('button',l);b.type='button';b.onclick=fn;return b;};
export function mountReceiptPack(root,{getAssets,readCore,readState,writeState,getDoc,canStart,setBusy,onCommit}){
 let busy=false,disposed=false,handle=null,previewText='',controller=null;
 const card=el('details');card.append(el('summary','観測証書の退避（JSON）'));
 const text=el('textarea');text.id='commonReceiptPackText';text.rows=5;text.placeholder='書き出したJSONを貼り付け';text.setAttribute('aria-label','観測証書パックJSON');
 text.style.cssText='width:100%;box-sizing:border-box;max-width:100%;';
 const status=el('p','退避・移行を明示するまで何も変更しません。','note');status.id='commonReceiptPackStatus';status.setAttribute('role','status');
 const exp=btn('全観測証書をJSONへ書き出す',()=>void exportPack());exp.id='commonReceiptPackExport';
 const preview=btn('貼り付けたJSONを照合',()=>void previewPack());preview.id='commonReceiptPackPreview';
 const confirm=btn('照合済み証書を空台帳へ取り込む（確認）',()=>void confirmPack());confirm.id='commonReceiptPackConfirm';
 const download=btn('表示中のJSONファイルを保存',downloadFile);download.id='commonReceiptPackDownload';
 const cancel=btn('照合を中断',()=>{controller?.abort();});cancel.id='commonReceiptPackCancel';
 card.append(el('p','証書の指紋・元音の照合情報だけを退避します。上限128件／元録音24件、256KiB。原音付きしおりを先に戻し、空の証書台帳にだけ別途取り込めます。取り込んだ証書は未照合。庭・元音・譜面を復元しません。','note'),exp,download,text,preview,confirm,cancel,status);root.append(card);
 let exported=false;
 function redraw(){if(disposed)return;const ready=canStart(),d=getDoc();exp.disabled=busy||!ready||!d?.receipts?.length;preview.disabled=busy||!ready||!d||d.receipts.length>0||!text.value;confirm.disabled=busy||!ready||!handle||text.value!==previewText;download.disabled=busy||!exported;cancel.disabled=!busy;text.disabled=busy;}
 function begin(){if(disposed||busy||!canStart())return false;busy=true;controller=new AbortController();setBusy(true);redraw();return true;}
 function finish(message){if(disposed)return;busy=false;controller=null;status.textContent=message;setBusy(false);redraw();}
 const context=()=>({getAssets,readCore,readState,writeState,signal:controller.signal,onProgress:(n,total)=>{if(!disposed)status.textContent='参照する元WAVの照合 '+n+'/'+total;}});
 async function exportPack(){if(!begin())return;handle=null;exported=false;
  try{const p=await makeReceiptPack(getDoc(),context());if(disposed)return;text.value=JSON.stringify(p,null,2);exported=true;finish('証書JSONを作成しました。元音・台帳は変更していません。');}
  catch(e){finish('書き出せません：'+(e.message||'照合エラー'));}
 }
 async function previewPack(){if(!begin())return;handle=null;exported=false;const source=text.value;
  try{const p=await readReceiptPackText(source);const token=await previewReceiptPack(p,context());if(disposed)return;handle=token;previewText=source;finish('照合完了：'+token.count+'件・元WAV '+token.sources+'件。取り込みを確認するまで保存しません。');}
  catch(e){finish('照合できません：'+(e.message||'照合エラー'));}
 }
 async function confirmPack(){if(!handle||text.value!==previewText||!begin())return;const t=handle;handle=null;
  try{const doc=await commitReceiptPack(t,context());if(disposed)return;onCommit(doc);finish('観測証書だけを取り込みました。元音を明示再観測するまで庭は変わりません。');}
  catch(e){finish('取り込めません：'+(e.message||'保存エラー')+'。もう一度照合してね。');}
 }
 function downloadFile(){if(!exported||busy||!text.value)return;const url=URL.createObjectURL(new Blob([text.value],{type:'application/json'})),a=el('a');a.href=url;a.download='soundrium-common-observation-receipts.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 text.oninput=()=>{handle=null;exported=false;status.textContent=new TextEncoder().encode(text.value).byteLength>MAX_PACK_BYTES?'256KiB上限を超えています。':'変更したJSONは再照合してください。';redraw();};
 redraw();return {update:redraw,destroy(){disposed=true;controller?.abort();handle=null;}};
}
