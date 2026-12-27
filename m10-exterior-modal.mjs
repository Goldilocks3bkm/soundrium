// Explicit private exterior viewer. No official camera, persistence, recording,
// playback or sphere-mode mutation. The labelled stop-first action is the only
// permitted synth/stroll state change; nothing is auto-resumed.
import {mountCommittedExteriorPreview} from './m10-exterior-committed-preview.mjs';
import {EXTERIOR_COMMITTED_APPEARANCES} from './m10-exterior-committed-adapter.mjs';
export const EXTERIOR_MODAL_VERSION='soundrium.exterior-modal.v1';
export function exteriorEntryGate(s,{stopFirst=false}={}){
 return !!s?.coreReady&&!s.recording&&!s.sourcePlayback&&!s.demo&&!s.placement&&!s.renderingHalted&&!s.documentHidden&&!s.animate&&!s.pendingImport&&s.completedPoseConfirmed&&s.storageMode==='ready'&&s.scale===1000&&s.sphereMode==='off'&&['walk','bird'].includes(s.view)&&EXTERIOR_COMMITTED_APPEARANCES.includes(s.appearance)&&!!s.world?.nodes?.length&&s.world===s.renderWorld&&(!s.synthEnabled||stopFirst)&&(!s.autoStrolling||stopFirst);
}
export function exteriorStopChoice(s){
 const audio=!!s?.synthEnabled,stroll=!!s?.autoStrolling;
 return audio&&stroll?'地形の音と自動散歩を止めて外殻を開く':audio?'地形の音を止めて外殻を開く':stroll?'自動散歩を止めて外殻を開く':'';
}
export function createExteriorModal({getCurrent,beforeOpen=()=>{},afterClose=()=>{},notice=()=>{},stopSynth=()=>{},stopStroll=()=>{},doc=document}={}){
 let active=null,disposed=false;
 const close=()=>{
  const m=active;if(!m)return;active=null;cancelAnimationFrame(m.raf);m.viewer?.dispose();try{if(m.dialog.open)m.dialog.close();}finally{m.dialog.remove();afterClose();}
 };
 function onKey(e){if(!active)return;e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();close();}}
 function hidden(){if(doc.hidden)close();}
 doc.addEventListener('keydown',onKey,true);doc.addEventListener('visibilitychange',hidden);doc.defaultView?.addEventListener('pagehide',close);
 async function open({stopFirst=false}={}){
  if(disposed||active)return false;
  const first=getCurrent();
  if(!exteriorEntryGate(first,{stopFirst})){notice('確定した通常の庭・完成表示で、録音と再生を止めてから開いてね。');return false;}
  // The user clicked the separately named stop-first button. Never synth
  // unlock, alter storage/settings, pause an unrelated player, or resume later.
  if(stopFirst){if(first.autoStrolling)stopStroll();if(first.synthEnabled)stopSynth();}
  if(!exteriorEntryGate(getCurrent())){notice('音と自動散歩の停止を確認できませんでした。');return false;}
  beforeOpen();
  if(!exteriorEntryGate(getCurrent()))return false;
  const dialog=doc.createElement('dialog');dialog.id='m10ExteriorDialog';dialog.setAttribute('aria-label','外殻の試験表示');doc.body.append(dialog);
  const m={dialog,viewer:null,raf:0};active=m;
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});dialog.addEventListener('close',()=>{if(active===m)close()});
  const block=e=>e.stopPropagation();dialog.addEventListener('pointerdown',block);dialog.addEventListener('wheel',block);
  try{
   dialog.showModal();m.viewer=mountCommittedExteriorPreview(dialog,{getCurrent,onClose:close});
   const ok=await m.viewer.prepare();if(active!==m)return false;if(!ok){close();notice('外殻を確認できません。元の庭はそのままです。');return false;}
   const monitor=()=>{if(active!==m)return;if(!m.viewer.scene?.candidate.isCurrent()||m.viewer.state!=='ready'){close();notice('元の庭が変わったため、外殻を閉じました。');return;}m.raf=requestAnimationFrame(monitor);};m.raf=requestAnimationFrame(monitor);return true;
  }catch(e){if(active===m)close();notice('外殻を開けませんでした。元の庭はそのままです。');return false;}
 }
 function dispose(){close();disposed=true;doc.removeEventListener('keydown',onKey,true);doc.removeEventListener('visibilitychange',hidden);doc.defaultView?.removeEventListener('pagehide',close);}
 return {open,close,dispose,get isOpen(){return !!active;}};
}
