import {noteFor,editRecordingNote} from './recording-notes.mjs';
// One human edit per recording; no auto-tagging or measurement mutation.
// Caller persists via saveNotes AND then updates local state after success.
export function mountRecordingNote(container,{asset,notes,availableHashes,onSave,onCancel}){
 if(!asset?.hash||typeof asset.name!=='string'||typeof onSave!=='function')throw TypeError('録音参照が必要です');
 const el=(tag,txt,attrs={})=>{const e=document.createElement(tag);if(txt!==null)e.textContent=txt;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
 const form=el('form',null,{class:'recording-note-form'});
 const row=(name,input)=>{const l=el('label',name);l.append(input);return l;};
 const current=noteFor(notes,asset.hash);
 const title=el('input',null,{type:'text',maxlength:'100',placeholder:'例：木漏れ日の道'});title.value=current.title;
 const note=el('textarea',null,{maxlength:'2000',rows:'4',placeholder:'この音を録ったときのこと'});note.value=current.note;
 const group=el('select',null);group.append(el('option','訪問ラベルなし',{value:''}));
 const labelFor=(v,list)=>v.label+(list.filter(x=>x.label===v.label).length>1?' · '+v.id.slice(-4):'');
 for(const v of notes.visits)group.append(el('option',labelFor(v,notes.visits),{value:v.id}));group.append(el('option','新しい訪問ラベルを作る',{value:'new'}));group.value=current.visitId??'';
 const newName=el('input',null,{type:'text',maxlength:'80',placeholder:'例：冬の散歩'}),newRow=row('新しい訪問ラベル',newName);newRow.hidden=true;
 const confirmed=el('input',null,{type:'checkbox'});confirmed.checked=!!current.visitConfirmed;confirmed.disabled=!group.value;
 const confirmRow=row('この録音が、選んだ録音機会のものであることを自分で確認しました（任意）',confirmed);confirmRow.className='visit-confirm';
 group.addEventListener('change',()=>{newRow.hidden=group.value!=='new';confirmed.checked=false;confirmed.disabled=!group.value;});
 const status=el('p','保存するまでは録音メモを変更しません。',{role:'status','aria-live':'polite'});
 const save=el('button','メモを保存',{type:'submit'}),cancel=el('button','編集をやめる',{type:'button'}),buttons=el('div',null,{class:'recording-note-actions'});buttons.append(save,cancel);
 cancel.onclick=()=>onCancel?.();
 const style=el('style',`.recording-note-form{padding:12px;background:#fbf8e9;border:1px solid #d8e1cc;border-radius:15px;font:inherit}.recording-note-form label{display:grid;gap:4px;margin:10px 0;font-weight:650}.recording-note-form label[hidden]{display:none!important}.recording-note-form input,.recording-note-form textarea,.recording-note-form select{font:inherit;width:100%;box-sizing:border-box;min-height:44px;border:1px solid #bdccb6;border-radius:10px;padding:8px;background:#fffdf5;color:#385b4a}.recording-note-form .visit-confirm{display:flex;gap:9px;align-items:center;font-size:13px;min-height:44px}.recording-note-form .visit-confirm input{width:24px;height:24px;min-height:24px;flex:0 0 24px;accent-color:#668e75}.recording-note-form textarea{resize:vertical}.recording-note-form .recording-note-actions{display:flex;gap:6px}.recording-note-form button{min-height:44px}.recording-note-form p{font-size:12px;overflow-wrap:anywhere}.recording-note-form .recording-file{color:#567061;font-size:12px;overflow-wrap:anywhere;white-space:pre-wrap}`);
 form.append(style,el('h3','録音の名前とメモ'),el('div','元ファイル名：'+asset.name,{class:'recording-file'}),el('p','録音の呼び名と、自分で覚えておきたいこと。元のファイル名・音・地図は変えません。'),row('呼び名（任意）',title),row('メモ（任意）',note),row('訪問ラベル（任意）',group),newRow,confirmRow,el('p','チェックしないと整理用の名前だけです。チェックはこの録音1件にだけ付きます。別のラベルは別の統計的試行・別地点を証明しません。確認を外すと記憶の観測から除きます。'),buttons,status);
 let pending=false,destroyed=false;
 form.addEventListener('submit',async e=>{e.preventDefault();if(pending||destroyed)return;
  pending=true;save.disabled=true;cancel.disabled=true;title.disabled=note.disabled=group.disabled=newName.disabled=confirmed.disabled=true;
  try{const create=group.value==='new';const next=editRecordingNote(notes,asset.hash,{title:title.value,note:note.value,visitId:create?null:group.value||null,newVisitLabel:create?newName.value:null,newVisitId:create?crypto.randomUUID():null,visitConfirmed:confirmed.checked},availableHashes);
   const saved=await onSave(next,notes.revision);if(!saved)throw Error('保存を確認できませんでした。');
   if(!destroyed)status.textContent='メモを保存しました。';notes=saved;group.replaceChildren(el('option','訪問ラベルなし',{value:''}),...saved.visits.map(v=>el('option',labelFor(v,saved.visits),{value:v.id})),el('option','新しい訪問ラベルを作る',{value:'new'}));group.value=noteFor(saved,asset.hash).visitId??'';newRow.hidden=true;newName.value='';confirmed.checked=noteFor(saved,asset.hash).visitConfirmed===true;
  }catch(e){if(!destroyed)status.textContent=e.message||'メモを保存できませんでした。';}
  finally{pending=false;save.disabled=false;cancel.disabled=false;title.disabled=note.disabled=group.disabled=newName.disabled=false;confirmed.disabled=!group.value;}
 });
 container.append(form);return {destroy(){destroyed=true;form.remove();}};
}
