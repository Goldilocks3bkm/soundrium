import {mountReceiptPack} from './common-receipt-pack-ui.mjs';
import {loadReceipts,saveReceipts,receiptFromExplicitObservation,addReceipt,removeReceipt} from './common-receipt-store.mjs';
const el=(t,text,cls)=>{const e=document.createElement(t);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
const fmt=x=>Number.isFinite(x)?x.toFixed(3):'—';
const time=r=>fmt(r.startTargetFrame/16000)+'–'+fmt(r.endTargetFrame/16000)+'秒';
export function mountCommonReceipts(root,{asset,sameAsset,allow,canObserve,replay,getAssets,readCore,factory=globalThis.indexedDB,store={loadReceipts,saveReceipts}}){
 let disposed=false,doc=null,pending=false,serial=0,warning='',needsReload=false,armed=null,packBusy=false,packPanel=null;
 const panel=el('div',null,'info-card'),status=el('p','観測証書の台帳を確認しています。','note');status.setAttribute('role','status');status.id='commonReceiptStatus';
 const list=el('div');list.id='commonReceiptList';
 const reload=btn('観測証書の台帳を読み直す',()=>void load());reload.id='commonReceiptReload';
 panel.append(el('b','観測証書（別の保存台帳）'),el('p','保存するのは元WAV SHA・観測区間・版・結果の指紋だけ。保存した証書は未照合です。元音を再観測して指紋が一致した新しい実測値だけを仮の観測庭へ戻します。音や値を自動復元しません。最大128件・録音ごと24件。しおりにはまだ含まれません。','note'),status,reload,list);
 root.append(panel);
 if(typeof getAssets==='function')packPanel=mountReceiptPack(panel,{getAssets,readCore,readState:()=>store.loadReceipts(factory),writeState:(n,e,o)=>store.saveReceipts(n,e,factory,o),getDoc:()=>doc,
  canStart:()=>!pending&&!needsReload&&!!doc&&sameAsset()&&allow()&&canObserve(),
  setBusy:v=>{packBusy=v;draw();},onCommit:d=>{doc=d;warning='観測証書を取り込みました。すべて未照合です。';draw();}});
 const matching=r=>r.sourceHash===asset.hash&&r.sampleRate===asset.sampleRate&&r.frameCount===asset.frameCount&&r.channels===asset.channels;
 function draw(){
  if(disposed)return;list.replaceChildren();reload.disabled=pending||packBusy;status.textContent=warning||(pending?'観測証書の台帳を処理中…':!doc?'台帳を読み込めません。仮の観測庭は引き続き使えます。':'原音・保存地図には変更なし。');
  packPanel?.update();if(!doc)return;
  const rows=doc.receipts.filter(r=>r.sourceHash===asset.hash);
  list.append(el('div',rows.length+'件（この元録音） / '+doc.receipts.length+'件（全観測証書）'));
  if(!rows.length)list.append(el('p','この元録音の保存済み観測証書はまだありません。','note'));
  for(let i=0;i<rows.length;i++){
   const r=rows[i],row=el('div',null,'growth-item');
   row.append(el('div',time(r)+' · '+r.scaleMs+'ms · 未照合'),el('small','結果指紋 '+r.resultDigest.slice(0,16)+'…'));
   const b=btn('元音を再観測して仮の庭へ戻す',()=>{if(!pending&&!packBusy&&!needsReload&&matching(r)&&sameAsset()&&canObserve()){armed=null;replay(r);}});b.id='commonReceiptReplay'+i;b.disabled=pending||packBusy||needsReload||!matching(r)||!sameAsset()||!canObserve();row.append(b);
   const remove=btn(armed===r.id?'証書だけを取り消す（確認）':'この観測証書を取り消す',()=>{
    if(pending||packBusy||needsReload||!doc||!sameAsset()||!allow())return;
    if(armed!==r.id){armed=r.id;warning='元録音や庭ではなく、この観測証書だけを取り消します。確認ボタンを押してね。';draw();return;}
    armed=null;void change(removeReceipt(doc,r.id),'観測証書だけを取り消しました。');
   });remove.id='commonReceiptRemove'+i;remove.disabled=pending||packBusy||needsReload||!sameAsset()||!allow();row.append(remove);
   if(!matching(r))row.append(el('p','元録音の保存情報が一致しないため再観測できません。','note'));list.append(row);
  }
 }
 async function load(){
  if(disposed||pending||packBusy)return;pending=true;warning='';armed=null;const id=++serial;draw();
  try{const d=await store.loadReceipts(factory);if(disposed||id!==serial)return;doc=d;needsReload=false;warning='観測証書を確認しました。すべて未照合です。';}
  catch(e){if(disposed||id!==serial)return;doc=null;needsReload=true;warning='証書の台帳を読めません：'+(e.message||'保存領域エラー');}
  finally{if(!disposed&&id===serial){pending=false;draw();}}
 }
 async function change(next,success){
  if(disposed||pending||packBusy||!doc||needsReload||!sameAsset()||!allow())return false;
  pending=true;warning='';const id=++serial,expected=doc.revision;draw();
  try{const saved=await store.saveReceipts(next,expected,factory);if(disposed||id!==serial)return false;doc=saved;warning=success;return true;}
  catch(e){if(!disposed&&id===serial){needsReload=true;warning='証書を保存できません：'+(e.message||'保存領域エラー')+'。再読込してから明示操作してね。';}return false;}
  finally{if(!disposed&&id===serial){pending=false;draw();}}
 }
 async function saveObservation(result){
  if(disposed||pending||packBusy||!doc||needsReload||!sameAsset()||!allow()){warning='保存台帳の状態を確認してから、もう一度明示操作してね。';draw();return false;}
  pending=true;warning='結果指紋を作成中…';const id=++serial;draw();
  let next;
  try{
   const r=await receiptFromExplicitObservation(result,asset);if(disposed||id!==serial||!sameAsset()||!allow())return false;
   next=addReceipt(doc,r);
   if(next.receipts.length===doc.receipts.length){warning='同じ観測証書は既にあります。重複保存しません。';return true;}
  }catch(e){warning='証書を作れません：'+(e.message||'定義エラー');return false;}
  finally{if(!disposed&&id===serial){pending=false;draw();}}
  if(!next||disposed||id!==serial||!sameAsset()||!allow())return false;
  return change(next,'観測証書を保存しました。次回は元音の再観測が必要です。');
 }
 void load();return {saveObservation,update:draw,notify(message){warning=message;draw();},destroy(){disposed=true;serial++;packPanel?.destroy();}};
}
