// View scheduling only. Capture/observation/commit authority lives elsewhere.
// An explicit hold retains the visible revision; latest evidence still advances.
import {terrainViewKey} from './terrain-sidecar.mjs';
export function presentationKey(packet){
 if(!packet)return 'none';
 if(packet.provisional===true&&packet.prefix)return 'preview:'+packet.prefix.originRoot+':'+packet.prefix.root+':'+packet.prefix.analyzedFrames+':'+(packet.previousRevision??'none');
 if(typeof packet.revisionHash==='string')return 'confirmed:'+packet.revisionHash+(terrainViewKey(packet)?':terrain:'+terrainViewKey(packet):'');
 throw Error('unrecognized presentation packet');
}
export function createPresentationController({stage,cancelStage=()=>{},onChange=()=>{}}){
 let held=false,pressure=false,latest=null,visible=null,pending=null,error=null,generation=0,disposed=false;
 const same=(a,b)=>a?.key===b?.key;
 // Only monotonically growing previews of the same capture and base revision
 // may finish while a newer preview waits. Confirmed/invalidation changes
 // retain the old immediate-cancel rule.
 const canFinish=(a,b)=>!!a&&!!b&&a.packet?.provisional===true&&b.packet?.provisional===true&&
  a.scope!=null&&a.scope===b.scope&&a.packet.previousRevision===b.packet.previousRevision&&
  Number.isFinite(a.seconds)&&b.seconds>=a.seconds;
 const snapshot=()=>({held,pressure,latest,visible,pending:pending?.key??null,error});
 const notify=()=>onChange(snapshot());
 function cancel(){generation++;pending=null;cancelStage();}
 function drive(){
  if(disposed||held||pressure||!latest)return;
  if(same(visible,latest)){if(pending&&!same(pending,latest))cancel();visible=latest;notify();return;}
  if(same(pending,latest)||canFinish(pending,latest))return;
  cancel();error=null;const id=++generation,x=latest;pending=x;notify();
  const isCurrent=()=>id===generation&&!held&&!pressure&&pending?.key===x.key&&(latest?.key===x.key||canFinish(x,latest));
  const onCommit=()=>{if(!isCurrent())return false;visible=same(x,latest)?latest:x;pending=null;error=null;notify();if(!same(visible,latest))queueMicrotask(drive);return true;};
  const onFail=reason=>{if(!isCurrent())return;pending=null;error=String(reason??'景色の準備ができませんでした。');notify();if(!same(x,latest))queueMicrotask(drive);};
  try{stage(x.packet,{isCurrent,onCommit,onFail});}catch(e){onFail(e.message);}
 }
 return {offer(scene){if(disposed)return;const x={...scene,key:presentationKey(scene.packet)};latest=x;error=null;if(!held)drive();notify();},hold(value){if(held===!!value)return;held=!!value;if(held)cancel();else drive();notify();},pauseForPressure(value){if(pressure===!!value)return;pressure=!!value;if(pressure)cancel();else drive();notify();},retry(){if(held||pressure)return;cancel();drive();},snapshot,dispose(){disposed=true;cancel();}};
}
