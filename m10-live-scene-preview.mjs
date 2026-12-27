// Independent G3 live observation preview. Normal document flow; no official
// map, asset, terrain, controls, audio or persistence mutation. A genuine
// verified observation runner supplies status + projection; the preview is
// not a measurement authority or a map of real-world microphone locations.
import {createLiveSceneStager} from './m10-live-scene-revision.mjs';
import {LIVE_OBSERVATION_RUNNER_VERSION} from './m10-live-observation-runner.mjs';
export const LIVE_SCENE_PREVIEW_VERSION='soundrium.live-scene-preview.v1';
export const LIVE_PREVIEW_WIDTH=360,LIVE_PREVIEW_HEIGHT=184;
const STYLE=new URL('./m10-live-scene-preview.css',import.meta.url).href;
const COS=Math.sqrt(3)/2, X_SCALE=2.57,Y_SCALE=1.61;
const finite=Number.isFinite,int=Number.isSafeInteger,nonneg=x=>int(x)&&x>=0;
// Fixed 3-axis display transform. ±35 x/z and ±12 y fit padded canvas.
// No data-dependent bounding box, centroid, random scatter or repositioning.
export function projectLivePreviewPosition(position){
 if(!Array.isArray(position)||position.length!==3||!position.every((x,i)=>finite(x)&&Math.abs(x)<=[35,12,35][i]))throw Error('Unsupported live position');
 const [x,y,z]=position;
 return Object.freeze({x:LIVE_PREVIEW_WIDTH/2+(x-z)*COS*X_SCALE,y:LIVE_PREVIEW_HEIGHT/2+((x+z)*.5-y*1.25)*Y_SCALE});
}
function line(ctx,a,b){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
function disk(ctx,p,r){ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();}
function paintBase(ctx){
 const {width,height}={width:LIVE_PREVIEW_WIDTH,height:LIVE_PREVIEW_HEIGHT};
 ctx.clearRect(0,0,width,height);
 const g=ctx.createLinearGradient(0,0,0,height);g.addColorStop(0,'#f3f7f6');g.addColorStop(1,'#e9eee6');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
 // Faint fixed reference plane at y=0; this is an axis guide, not observed
 // terrain. The only visible marks representing observations are paintPoint.
 const corners=[[-35,0,-35],[35,0,-35],[35,0,35],[-35,0,35]].map(projectLivePreviewPosition);
 ctx.beginPath();ctx.moveTo(corners[0].x,corners[0].y);for(const p of corners.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();ctx.fillStyle='#dfe9df';ctx.fill();ctx.strokeStyle='#a9bdb2';ctx.lineWidth=.8;ctx.stroke();
 ctx.strokeStyle='#c1d0c5';ctx.lineWidth=.55;
 for(let v=-28;v<=28;v+=7){line(ctx,projectLivePreviewPosition([v,0,-35]),projectLivePreviewPosition([v,0,35]));line(ctx,projectLivePreviewPosition([-35,0,v]),projectLivePreviewPosition([35,0,v]));}
 const origin=projectLivePreviewPosition([0,0,0]);ctx.lineWidth=1;ctx.strokeStyle='#95a99b';line(ctx,origin,projectLivePreviewPosition([35,0,0]));line(ctx,origin,projectLivePreviewPosition([0,0,35]));
 ctx.strokeStyle='#9bb8c6';line(ctx,origin,projectLivePreviewPosition([0,12,0]));
 ctx.font='9px system-ui,sans-serif';ctx.fillStyle='#52736c';const px=projectLivePreviewPosition([35,0,0]),pz=projectLivePreviewPosition([0,0,35]),py=projectLivePreviewPosition([0,12,0]);ctx.fillText('X',px.x+3,px.y+4);ctx.fillText('Z',pz.x-9,pz.y+4);ctx.fillText('Y',py.x+4,py.y-2);
}
function paintPoint(ctx,r){
 const [x,y,z]=r.position,base=projectLivePreviewPosition([x,0,z]),p=projectLivePreviewPosition(r.position);
 // The stem is a display-only guide to the Y axis. The petal/dot is always
 // centered at the exact supported coordinate, including negative Y.
 ctx.lineWidth=.85;ctx.strokeStyle=y>=0?'#809f9a':'#a599b7';line(ctx,base,p);
 ctx.fillStyle='rgba(79,119,104,.16)';ctx.beginPath();ctx.ellipse(base.x,base.y,2.6,1.1,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=y>=0?'#c4ded0':'#dfd4ea';disk(ctx,p,3.8);
 ctx.fillStyle=y>=0?'#5c8c7c':'#8b79ad';disk(ctx,p,2.05);
 ctx.fillStyle='#f9fbf6';disk(ctx,{x:p.x-.6,y:p.y-.7},.58);
}
function el(doc,tag,cls,text){const n=doc.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;}
const stateVersion='soundrium.live-scene-preview.v1';
const phaseLabels={'cold-verify':'保存済み観測を照合中','verify-prefix':'確定範囲を照合中','analyze':'完全な1秒窓を解析中','preserve':'観測を保全中','drained':'確定済み観測を反映','idle':'観測を待っています'};
export function mountLiveScenePreview({host,descriptor,epochToken,lens='coarse',env=host?.ownerDocument?.defaultView??globalThis,document:doc=host?.ownerDocument??globalThis.document,maxObservations=360,chunkSize=32,onState=()=>{},yieldFrame}={}){
 if(!host||!doc||typeof onState!=='function')throw Error('Live scene preview requires a document host');
 if(!doc.querySelector('link[data-m10-scene-preview-style]')){const s=el(doc,'link','');s.rel='stylesheet';s.href=STYLE;s.dataset.m10ScenePreviewStyle='';doc.head.append(s);}
 const root=el(doc,'section','m10-scene-preview');root.setAttribute('aria-label','独立ライブ観測プレビュー');
 const title=el(doc,'h3','m10-scene-preview-title','観測の小庭');
 const label=el(doc,'p','m10-scene-preview-label','独立した観測座標の表示です。実際の地理的位置・既存の世界地図ではありません。');
 const viewport=el(doc,'div','m10-scene-preview-viewport');const empty=el(doc,'div','m10-scene-preview-empty','3軸の定規と、完全な1秒観測を待っています。');viewport.append(empty);
 const statusNode=el(doc,'p','m10-scene-preview-status','観測の準備中');statusNode.setAttribute('role','status');statusNode.setAttribute('aria-live','polite');
 const counts=el(doc,'p','m10-scene-preview-counts','観測 0 ｜ 表示 0');
 root.append(title,label,viewport,statusNode,counts);host.append(root);
 let alive=true,sequence=0,lastRevision=-1,requestSeq=0,visibleHandle=null,lastStatus=null,lastResult=null,message='観測の準備中';
 const ratio=Math.max(1,Math.min(2,finite(env.devicePixelRatio)?env.devicePixelRatio:1));
 const raf=env.requestAnimationFrame?.bind(env);
 const step=yieldFrame??(()=>new Promise(r=>raf?raf(()=>r()):setTimeout(r,0)));
 function release(handle){if(!handle)return;if(viewport.contains(handle.canvas))throw Error('Cannot dispose attached live canvas');handle.canvas.width=0;handle.canvas.height=0;handle.context=null;}
 const stager=createLiveSceneStager({descriptor,epochToken,lens,maxObservations,chunkSize,isCurrent:()=>alive,yieldFrame:step,
  prepare:({candidate})=>{
   const canvas=el(doc,'canvas','m10-scene-preview-canvas');canvas.width=Math.round(LIVE_PREVIEW_WIDTH*ratio);canvas.height=Math.round(LIVE_PREVIEW_HEIGHT*ratio);
   canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`観測の小庭：${candidate.drawableCount}個の支持座標、${candidate.heldCount}件保留。固定した3軸の投影表示。`);
   canvas.dataset.revision=String(candidate.revision);canvas.dataset.points=String(candidate.drawableCount);canvas.dataset.revisionHash=candidate.revisionHash;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas2D unavailable');
   // If base paint fails, this detached allocation has not been handed to
   // stager yet; explicitly release here.
   try{ctx.setTransform(canvas.width/LIVE_PREVIEW_WIDTH,0,0,canvas.height/LIVE_PREVIEW_HEIGHT,0,0);paintBase(ctx);}catch(e){canvas.width=0;canvas.height=0;throw e;}
   return {canvas,context:ctx};
  },
  draw:({handle,points})=>{for(const r of points)paintPoint(handle.context,r);},
  getView:()=>Object.freeze({version:'fixed-axonometric-v1',width:LIVE_PREVIEW_WIDTH,height:LIVE_PREVIEW_HEIGHT,ratio}),
  commit:({handle})=>{viewport.replaceChildren(handle.canvas);visibleHandle=handle;},
  dispose:({handle})=>release(handle)
 });
 function state(){const c=stager.current,accepted=stager.latestAccepted;return Object.freeze({version:stateVersion,epochToken,phase:lastResult?.status??'waiting',observationCount:lastStatus?.observationCount??0,drawableCount:c?.drawableCount??0,heldCount:accepted?.heldCount??0,revision:c?.revision??null,revisionHash:c?.revisionHash??null,occurrenceHash:c?.occurrenceHash??null,points:c?.points??Object.freeze([]),hasCanvas:!!visibleHandle,message,disposed:!alive});}
 function publish(text,result){if(!alive)return;message=text;if(result)lastResult=result;statusNode.textContent=text;
  const s=state(),comp=stager.latestAccepted?.comparableObservationCount??0;
  counts.textContent=`観測 ${s.observationCount} ｜ 比較可能 ${comp} ｜ 表示 ${s.drawableCount} ｜ 保留 ${s.heldCount}`;
  root.dataset.state=s.phase;root.dataset.visibleRevision=s.revision===null?'':String(s.revision);root.dataset.visiblePoints=String(s.drawableCount);
  try{onState(s)}catch{}
 }
 function validStatus(s){return s?.version===LIVE_OBSERVATION_RUNNER_VERSION&&s.projectionOnly===true&&s.sessionId===descriptor.sessionId&&s.epoch===descriptor.epoch&&nonneg(s.observationCount)&&nonneg(s.analyzedFrames)&&nonneg(s.verifiedFrames)&&s.analyzedFrames===s.observationCount*descriptor.sampleRate&&s.verifiedFrames>=s.analyzedFrames&&typeof s.phase==='string';}
 async function submit(status,projection,{signal}={}){
  if(!alive)return {status:'disposed'};
  if(!validStatus(status))return {status:'invalid-status'};
  const count=status.observationCount;
  if(count<lastRevision)return {status:'stale-status'};
  lastStatus={...status};lastRevision=count;
  if(['failed','aborted'].includes(status.phase)){requestSeq=++sequence;stager.cancel();publish('観測処理が停止しました。既存の表示は変更しません。',{status:'held'});return {status:'runner-stopped'};}
  if(!projection){publish(stager.busy?'表示更新を準備中。前の表示を維持します。':(phaseLabels[status.phase]??'観測を確認中')+'。完全な3軸座標を待っています。',stager.busy?undefined:{status:'waiting'});return {status:'waiting-projection'};}
  // Status and projection must describe the same canonical observation count;
  // never accept a newer view with an older count or mismatched epoch.
  if(projection.domains?.length!==1||projection.domains[0].canonicalObservations!==count){publish('観測の保存と表示の版が一致していません。前の表示を維持します。',{status:'held'});return {status:'stale-projection'};}
  const seq=++sequence;requestSeq=seq;
  publish('表示更新を準備中。前の表示を維持します。',{status:'preparing'});
  const result=await stager.submit({epochToken,sequence:seq,revision:count,projection},{signal});
  if(!alive||seq!==requestSeq)return result;
  if(result.status==='adopted'||result.status==='replayed')publish('支持された3軸座標のみ表示しています。保留観測に位置は付けません。',result);
  else if(result.status==='held'){
   const c=result.candidate;
   const text=c.rank===null?(c.holdReason==='held-sealed-before-30'?'基準30秒に満たず、録音が終了しました。座標表示は保留です。':`基準観測 ${Math.min(30,count)}/30秒。3軸の定規を待っています。`):c.rank<3?`3軸に必要な独立性が不足（rank ${c.rank}/3）。位置表示は保留です。`:'比較可能な観測を待っています。';
   publish(text,result);
  }else if(result.status==='failed')publish('表示更新を保留しました。前の表示を維持します。',result);
  else publish('表示更新を中断しました。前の表示を維持します。',result);
  return result;
 }
 function cancel(){if(!alive)return;requestSeq=++sequence;stager.cancel();publish('表示更新を中断しました。前の表示を維持します。',{status:'cancelled'});}
 function dispose(){if(!alive)return;alive=false;requestSeq=++sequence;stager.close();root.remove();viewport.replaceChildren();release(visibleHandle);visibleHandle=null;}
 return Object.freeze({submit,cancel,dispose,state,element:root,get busy(){return stager.busy}});
}
