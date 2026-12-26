// M9-1-a: ephemeral navigation only. No DOM, storage, audio or world writes.
// Record only a completed intentional jump, and pop only after a successful view restore.
// A calibration token identifies a prepared geometry; this module cannot make or save one.
export const VIEW_HISTORY_LIMIT=30;
export const VIEW_HISTORY_KINDS=Object.freeze([
 'flower','growth','nearby','landing','placement','scale','explore','minimap','bookmark','panel'
]);
const kinds=new Set(VIEW_HISTORY_KINDS);
const finite=Number.isFinite;
const bounded=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max;
const nullable=(v,max)=>v===null||bounded(v,max);
const epoch=v=>bounded(v,512)||Number.isSafeInteger(v)&&v>=0;
const vector=(v,n,max)=>Array.isArray(v)&&v.length===n&&v.every(x=>finite(x)&&Math.abs(x)<=max);
function freezePose(s){
 if(!s||!['off','inside','outside'].includes(s.sphereMode)||!['walk','bird','map'].includes(s.view)||
 !finite(s.fov)||s.fov<20||s.fov>120||!vector(s.position,3,1e6)||
 !vector(s.quaternion,4,1.2)||!vector(s.up,3,1.2)||Math.abs(Math.hypot(...s.quaternion)-1)>.01||
 Math.hypot(...s.up)<.5||!finite(s.yaw)||!finite(s.pitch))return null;
 const c=s.controls;
 if(!c||!['lon','lat','heading','pitch','zoom'].every(k=>finite(c[k]))||Math.abs(c.lon)>Math.PI+.01||
 Math.abs(c.lat)>Math.PI/2||c.zoom<.5||c.zoom>3||Math.abs(c.pitch)>Math.PI/2)return null;
 if(s.far!==undefined&&(!finite(s.far)||s.far<=0||s.far>1e6))return null;
 return Object.freeze({
  sphereMode:s.sphereMode,view:s.view,fov:s.fov,...(s.far===undefined?{}:{far:s.far}),
  position:Object.freeze(s.position.slice()),quaternion:Object.freeze(s.quaternion.slice()),
  up:Object.freeze(s.up.slice()),controls:Object.freeze({lon:c.lon,lat:c.lat,heading:c.heading,pitch:c.pitch,zoom:c.zoom}),
  yaw:s.yaw,pitch:s.pitch,footCamera:!!s.footCamera
 });
}
// Strict whitelist: strip phase, playing, score, clock, revisions, Blob/File and other state.
export function cleanViewSnapshot(input){
 if(!input||!epoch(input.worldEpoch)||![50,250,1000].includes(input.scale)||
 !nullable(input.placement,2048)||(input.placement!==null&&input.scale!==1000)||!bounded(input.lens,128)||
 !bounded(input.comparisonLens,128)||!bounded(input.calibrationToken,2048)||
 !nullable(input.selectedId,512)||!nullable(input.panel,128)||
 (input.rankLens!==undefined&&!nullable(input.rankLens,128)))return null;
 const view=freezePose(input.view);if(!view)return null;
 return Object.freeze({
  worldEpoch:input.worldEpoch,scale:input.scale,placement:input.placement,lens:input.lens,
  comparisonLens:input.comparisonLens,rankLens:input.rankLens??null,
  calibrationToken:input.calibrationToken,selectedId:input.selectedId,view,panel:input.panel
 });
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sameGeometry=(a,b)=>a?.worldEpoch===b?.worldEpoch&&a?.scale===b?.scale&&a?.placement===b?.placement&&a?.lens===b?.lens&&a?.calibrationToken===b?.calibrationToken;
const deny=(reason)=>Object.freeze({ok:false,reason});
const allowed=(check,s)=>{try{return check(s)===true}catch{return false}};
const selectionStatus=(check,s)=>{if(s.selectedId===null)return 'none';try{return check(s)}catch{return 'unknown'}};
const REASONS=Object.freeze({
 blocked:'録音中・保存中は戻れません。終了してから戻ってね。',
 pending:'視点の移動を確認中です。',
 invalid:'現在の世界を確認できません。',
 empty:'まだ戻り道がありません。',
 unavailable:'以前の地図の条件を確認できません。現在の視点を保ちます。',
 calibration:'以前の定規を安全に復元できません。今の視点を保ちます。',
 alternate:'以前の一時地図が変わったため、もとの音色地図へ戻ります。',
 hidden:'以前の音は非表示です。視点だけ戻ります。',
 missing:'以前の音はこの地図にありません。視点だけ戻ります。',
 selectionUnknown:'以前の音が表示されるか確認できません。今の視点を保ちます。',
 skipped:'以前の視点の一部は今の地図で復元できないため、確認できた戻り先へ戻ります。'
});
function finishTarget(entry,dropFrom,skipped,reason,selection){
 const status=selectionStatus(selection,entry.snapshot);
 if(!['none','visible','hidden','missing'].includes(status))return deny(REASONS.selectionUnknown);
 const target=status==='hidden'||status==='missing'?Object.freeze({...entry.snapshot,selectedId:null,rankLens:null}):entry.snapshot;
 const notes=[reason,status==='hidden'?REASONS.hidden:status==='missing'?REASONS.missing:null].filter(Boolean);
 return Object.freeze({ok:true,target,reason:notes.join(' '),skipped,kind:entry.kind,selection:status,dropFrom});
}

export function createViewHistory({limit=VIEW_HISTORY_LIMIT}={}){
 if(!Number.isSafeInteger(limit)||limit<1||limit>VIEW_HISTORY_LIMIT)throw RangeError('Invalid view history limit');
 let stack=[],anchor=null,pending=null,serial=0,currentEpoch=null;
 // Opaque ticket identity rather than serial equality prevents cross-instance or forged completions.
 const ticket=type=>Object.freeze({type,serial:++serial});
 function reset(nextEpoch=null){
  if(nextEpoch!==null&&!epoch(nextEpoch))throw TypeError('Invalid world epoch');
  stack=[];anchor=null;pending=null;currentEpoch=nextEpoch;
 }
 function begin(kind,before){
  if(!kinds.has(kind))return null; // not a user-initiated discrete operation
  pending=null;const snapshot=cleanViewSnapshot(before);
  if(!snapshot||currentEpoch!==null&&snapshot.worldEpoch!==currentEpoch)return null;
  currentEpoch=snapshot.worldEpoch;
  const token=ticket('move');pending={token,kind,before:snapshot};return token;
 }
 function commit(token,after){
  if(!pending||pending.token!==token||token?.type!=='move')return false;
  const move=pending;pending=null;
  const snapshot=cleanViewSnapshot(after),before=move.before;
  if(!snapshot||snapshot.worldEpoch!==before.worldEpoch||snapshot.worldEpoch!==currentEpoch||same(snapshot,before))return false;
  const row=Object.freeze({seq:token.serial,snapshot:before,kind:move.kind});
  // The last canonical view immediately before entering a temporary map is
  // pinned independently of the bounded stack. It is not an extra ordinary step.
  if(before.placement===null&&snapshot.placement!==null)anchor=row;
  stack=[...stack,row].slice(-limit);
  return true;
 }
 function cancel(token){if(!pending||pending.token!==token)return false;pending=null;return true}
 function planBack(current,{blocked=true,supports,selection}={}){
  if(blocked!==false)return deny(REASONS.blocked);
  if(pending)return deny(REASONS.pending);
  const now=cleanViewSnapshot(current);
  if(!now||now.worldEpoch!==currentEpoch||typeof supports!=='function'||typeof selection!=='function')return deny(REASONS.invalid);
  const valid=s=>s.worldEpoch===now.worldEpoch&&allowed(supports,s);
  let skipped=0;
  for(let i=stack.length-1;i>=0;i--){
   const row=stack[i],s=row.snapshot;
   if(!valid(s)){
    if(s.placement!==null){
     // Never try one-by-one coordinates from a stale temporary map. Return
     // to the pinned canonical snapshot, if it remains safe, in one action.
     // Previously closed temporary-map sessions may still have an older
     // canonical entry in the bounded history; the pin covers the latest.
     const candidates=stack.slice(0,i).filter(r=>r.snapshot.placement===null);
     if(anchor&&anchor.snapshot.placement===null&&anchor.seq<=row.seq&&!candidates.some(r=>r.seq===anchor.seq))candidates.push(anchor);
     candidates.sort((a,b)=>b.seq-a.seq);
     const safe=candidates.find(r=>valid(r.snapshot)&&!same(r.snapshot,now));
     if(safe)return finishTarget(safe,safe.seq,stack.filter(r=>r.seq>=safe.seq).length,REASONS.alternate,selection);
     return deny(REASONS.calibration);
    }
    skipped++;continue;
   }
   if(same(s,now)){skipped++;continue;}
   return finishTarget(row,row.seq,skipped,skipped?REASONS.skipped:'',selection);
  }
  // When the normal stack has rolled beyond its cap, a temporary-map
  // session still has its non-evicted canonical destination.
  if(now.placement!==null&&anchor&&valid(anchor.snapshot)&&!same(anchor.snapshot,now))
   return finishTarget(anchor,anchor.seq,stack.filter(r=>r.seq>=anchor.seq).length,REASONS.alternate,selection);
  return deny(skipped?REASONS.unavailable:REASONS.empty);
 }
 function previewBack(current,context){return planBack(current,context)}
 function prepareBack(current,context){
  const plan=planBack(current,context);if(!plan.ok)return plan;
  const token=ticket('back');pending={token,plan};
  return Object.freeze({...plan,token});
 }
 function finishBack(token,{success=false,afterSnapshot}={}){
  if(!pending||pending.token!==token||token?.type!=='back')return false;
  const plan=pending.plan;pending=null;
  if(success!==true)return false;
  if(afterSnapshot!==undefined){
   const after=cleanViewSnapshot(afterSnapshot);
   if(!after||!sameGeometry(after,plan.target)||after.selectedId!==plan.target.selectedId||
      after.comparisonLens!==plan.target.comparisonLens||after.rankLens!==plan.target.rankLens||after.panel!==plan.target.panel)return false;
  }
  stack=stack.filter(r=>r.seq<plan.dropFrom);
  if(anchor&&anchor.seq>=plan.dropFrom)anchor=null;
  return true;
 }
 return Object.freeze({begin,commit,cancel,previewBack,prepareBack,finishBack,reset,
  // Useful for asynchronous invalidation that is not a new world.
  invalidate:()=>{pending=null;},
  state:()=>Object.freeze({size:stack.length,hasAnchor:!!anchor,hasPending:!!pending,worldEpoch:currentEpoch,
   entries:Object.freeze(stack.map(({kind,snapshot})=>Object.freeze({kind,snapshot}))),canonicalAnchor:anchor?.snapshot??null})
 });
}
