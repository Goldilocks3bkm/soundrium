import {inspectVisitAsset,setVisitPair,removeVisitPair,describeVisitPair} from './real-visit-store.mjs';
export function mountRealVisit(container,{state,getAssets,titleForAsset,onSave,onRefresh,onBack}){
 const el=(tag,txt,attrs={})=>{const e=document.createElement(tag);if(txt!==null)e.textContent=txt;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
 const box=el('section',null,{class:'recording-note-form'}),form=el('form',null),status=el('p','未確認の録音を自動で再訪にしません。',{role:'status','aria-live':'polite'});
 let dead=false,pending=false,job=null;const controls=[];
 const select=(opts)=>{const s=el('select',null);for(const [v,t] of opts)s.append(el('option',t,{value:v}));controls.push(s);return s};
 const row=(t,s)=>{const l=el('label',t);l.append(s);return l;};
 const opts=[['','選んでください'],...[...getAssets().values()].map(a=>[a.hash,titleForAsset(a)+' · '+a.hash.slice(0,8)])];
 const a=select(opts),b=select(opts),kind=select([['','確認内容を選ぶ'],['same-outing','同じ外出・録音機会'],['derived','同じ録音の編集・切り出し・再保存'],['later-same-place','Aは前の日、Bは別の日に同じ場所へ再訪'],['later-different-place','Aは前の日、Bは別の日・別の場所']]);
 const chain=select([['unknown','不明・未確認'],['same','同等と本人確認'],['different','異なる']]),processing=select([['unknown','不明・未確認'],['same','同等と本人確認'],['different','異なる']]);
 const independent=el('input',null,{type:'checkbox'});controls.push(independent);
 const check=row('AとBは同じ録音の複製・編集・同じ外出ではなく、別の日にそれぞれ録音したことを確認しました。',independent);check.className='visit-confirm';
 const more=el('div',null);more.append(row('同じ録音機器・マイク経路か',chain),row('同じ処理・自動処理条件か',processing),check);more.hidden=true;
 function changed(){more.hidden=!kind.value.startsWith('later-');independent.checked=false;chain.value=processing.value='unknown';}
 kind.addEventListener('change',changed);a.addEventListener('change',changed);b.addEventListener('change',changed);
 const save=el('button','組の確認を保存',{type:'submit'}),cancel=el('button','戻る',{type:'button'});controls.push(save,cancel);
 cancel.onclick=()=>onBack();
 const style=el('style',null);style.textContent='.recording-note-form label{display:block;margin:10px 0}.recording-note-form select{display:block;width:100%;min-height:44px;font:inherit}.recording-note-form button{min-height:44px;margin:4px}.recording-note-form input[type=checkbox]{margin-left:10px;min-width:24px;min-height:24px}.recording-note-form p{overflow-wrap:anywhere}';
 box.append(style,el('h3','実際の訪問を確かめる'),el('p','世界が育った回数とは別の記録。本人が覚えている録音の組だけを確認します。正確な日付や場所名、GPSは不要です。元の録音、世界、譜面を変更しません。'));
 form.append(row('録音A（別の日なら先の日）',a),row('録音B（別の日なら後の日）',b),row('録音の関係',kind),more,el('p','原WAVのSHAとPCMペイロードの一致を確認します。異なる形式への変換や未知の切り出しを機械的に検出することはできないため、本人確認が必要です。'),save,cancel,status);box.append(form);
 async function work(fn){
  if(dead||pending)return;pending=true;controls.forEach(c=>c.disabled=true);job=new AbortController();
  try{await fn(job.signal);}catch(e){if(!dead)status.textContent=e.message||'確認に失敗しました。';}
  finally{job=null;pending=false;controls.forEach(c=>c.disabled=false);}
 }
 form.onsubmit=e=>{e.preventDefault();void work(async signal=>{
  if(!a.value||!b.value||a.value===b.value||!kind.value)throw Error('異なる原録音2件と関係を選んでください。');
  const later=kind.value.startsWith('later-');if(later&&!independent.checked)throw Error('別日の録音であることを確認してください。');
  const assets=getAssets(),aa=assets.get(a.value),bb=assets.get(b.value);
  status.textContent='原音の照合中。音は再生しません。';
  const proofA=await inspectVisitAsset(aa,{signal}),proofB=await inspectVisitAsset(bb,{signal});
  if(dead||signal.aborted||getAssets().get(a.value)!==aa||getAssets().get(b.value)!==bb)throw Error('原録音の変更または画面を閉じたため中止しました。');
  const existing=state.pairs.some(p=>[p.a,p.b].includes(a.value)&&[p.a,p.b].includes(b.value));
  if(existing)throw Error('保存済みの組は先に取り消してから、改めて確認してください。');
  const next=setVisitPair(state,{a:a.value,b:b.value,kind:kind.value,chain:later?chain.value:'unknown',processing:later?processing.value:'unknown',independentConfirmed:later&&independent.checked,proofA,proofB});
  await onSave(next,state.revision);if(!dead)onRefresh();
 })};
 for(const p of state.pairs){
  const d=describeVisitPair(p,getAssets()),a=getAssets().get(p.a),b=getAssets().get(p.b),card=el('div',null,{class:'info-card'});
  card.append(el('b',(a?titleForAsset(a):p.a.slice(0,8)+'（未接続）')+' → '+(b?titleForAsset(b):p.b.slice(0,8)+'（未接続）')),el('p',d.reason));
  let armed=false;const del=el('button','この確認を取り消す',{type:'button'});controls.push(del);
  del.onclick=()=>{if(!armed){armed=true;del.textContent='確認記録だけ取り消す（確定）';return;}void work(async()=>{await onSave(removeVisitPair(state,p.a,p.b),state.revision);if(!dead)onRefresh();})};
  card.append(del);box.append(card);
 }
 container.append(box);return {destroy(){dead=true;job?.abort();box.remove();}};
}
