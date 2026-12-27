// Experimental separate viewport. No capture, permission or output calls.
// Mount only after user explicitly selects the independent rendered garden.
// Fallback compact point view is owned by caller and remains mounted.
import {createLiveOffscreenSceneControllerV3} from './m10-live-offscreen-scene-controller-v3.mjs';
import {createLiveObservationStore,expectedObservationToken} from './m10-live-observation-store.mjs';
export const LIVE_OFFSCREEN_VIEWPORT_VERSION='soundrium.live-offscreen-viewport.v1';
const SCOPE=['sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame'];
const el=(doc,tag,text)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;return n;};
const eqScope=(a,b)=>SCOPE.every(k=>a?.[k]===b?.[k]);
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
export function mountLiveOffscreenViewport({host,descriptor,epochToken,lens='coarse',maxObservations=360,storeFactory=()=>createLiveObservationStore(),workerFactory,controllerFactory=createLiveOffscreenSceneControllerV3,isCurrent=()=>true,onState=()=>{},width=480,height=320}={}){
 if(!host?.ownerDocument||!descriptor||!epochToken)throw Error('Independent viewport requires an epoch and host');
 const doc=host.ownerDocument;
 const root=el(doc,'section');root.className='m10-offscreen-viewport';root.setAttribute('aria-label','独立造形の庭（試験）');root.style.pointerEvents='auto';
 const title=el(doc,'h3','独立造形の庭（試験）'),desc=el(doc,'p','観測した音から育つ別の庭です。公式世界と実際の位置ではありません。'),info=el(doc,'p','確定した観測を待っています。');info.setAttribute('role','status');info.setAttribute('aria-live','polite');
 const surface=el(doc,'div');surface.className='m10-offscreen-surface';surface.style.aspectRatio=width+'/'+height;surface.style.background='#e8ede3';surface.style.overflow='hidden';surface.style.borderRadius='8px';
 const controls=el(doc,'div');controls.className='m10-offscreen-controls';controls.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin:.3em 0';
 const buttons=[];
 root.append(title,desc,surface,controls,info);host.append(root);
 let alive=true,ctl=null,pending=null,lastOffer=null,viewPending=false,running=false,visible=null,message='確定した観測を待っています。',disposePromise=null,fallbackReason=null;
 function current(){try{return alive&&isCurrent()===true}catch{return false}}
 function state(){return {version:LIVE_OFFSCREEN_VIEWPORT_VERSION,epochToken,offeredRevision:lastOffer?.revision??null,queuedRevision:pending?.revision??null,busy:running,visibleRevision:visible?.dataset?.revision?Number(visible.dataset.revision):null,controller:ctl?.status()??null,fallbackReason,disposed:!alive};}
 function publish(text){if(!alive)return;if(text)message=text;info.textContent=message;const s=state();root.dataset.state=s.controller?.phase??'waiting';root.dataset.visibleRevision=s.visibleRevision==null?'':String(s.visibleRevision);for(const b of buttons)b.disabled=!s.controller?.lastCommittedEvidence||!!s.controller?.blocked;try{onState(s)}catch{}}
 let store;try{store=storeFactory()}catch(e){root.remove();throw e}
 // Deliberately expose only reading + teardown to the rendering controller.
 const reader=Object.freeze({metadata:(...a)=>store.metadata(...a),readPage:(...a)=>store.readPage(...a),close:()=>store.close()});
 const display={
  prepareBitmap({bitmap,frame}){if(!current())throw Error('Retired viewport');const canvas=el(doc,'canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.style.cssText='display:block;width:100%;height:auto';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','独立した音の庭');const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas2D unavailable');try{ctx.drawImage(bitmap,0,0)}catch(e){canvas.width=0;canvas.height=0;throw e}canvas.dataset.revision=String(frame.observationHead?.observationCount??frame.observationCount??frame.revision??'');return canvas;},
  swap({next,previous,frame,rollback}){if(!rollback&&!current())return false;if(visible!==previous)return false;if(next){const revision=frame?.observationHead?.observationCount??frame?.observationCount??frame?.revision;if(Number.isSafeInteger(revision))next.dataset.revision=String(revision);surface.replaceChildren(next);}else surface.replaceChildren();visible=next??null;return true;},
  dispose(handle){if(surface.contains(handle))throw Error('Cannot dispose visible canvas');handle.width=0;handle.height=0;}
 };
 try{ctl=controllerFactory({descriptor,epochToken,lens,maxObservations,store:reader,ownsStore:true,display,workerFactory,isCurrent:current,onStatus:s=>{if(!current())return;if(s.blocked){fallbackReason=s.blocked;publish('立体表示を保留しました。点の庭を引き続き利用できます。')}},initialView:{azimuth:.72,elevation:.68,zoom:1,width,height}})}catch(e){fallbackReason=String(e?.message??e);void Promise.resolve(reader.close()).catch(()=>{});}
 function camera(label,change){const b=el(doc,'button',label);b.type='button';b.disabled=true;controls.append(b);buttons.push(b);b.onclick=()=>{if(!current()||!ctl||ctl.status().blocked)return;const {view}=ctl.status();ctl.setView(change(view));viewPending=true;void pump();};}
 camera('←',v=>({azimuth:v.azimuth-.18}));camera('→',v=>({azimuth:v.azimuth+.18}));camera('↑',v=>({elevation:clamp(v.elevation+.12,.2,1.43)}));camera('↓',v=>({elevation:clamp(v.elevation-.12,.2,1.43)}));camera('＋',v=>({zoom:clamp(v.zoom+.12,.65,2.25)}));camera('－',v=>({zoom:clamp(v.zoom-.12,.65,2.25)}));
 async function pump(){if(!current()||!ctl||running||ctl.status().blocked)return;running=true;
  try{
   while(current()&&(pending||viewPending)&&!ctl.status().blocked){
    const next=pending;pending=null;const cameraOnly=!next;viewPending=false;
    if(cameraOnly&&!ctl.status().lastCommittedEvidence)continue;
    publish(next?'独立造形を更新中。前の景色を維持します。':'視点を描画中。');
    const result=next?await ctl.submit(next.metadata):await ctl.repaint();
    if(!current())return;
    if(['adopted','adopted-camera','replayed'].includes(result.status)){
      // Dataset is purely display instrumentation; receipt still lives within controller.
      const e=result.scene?.lastCommittedEvidence;
      const n=e?.observationHead?.observationCount??e?.observationCount??next?.revision;
      if(visible&&Number.isSafeInteger(n))visible.dataset.revision=String(n);
      publish('独立造形を表示しました。公式世界は未変更です。');
    }else if(['held','waiting'].includes(result.status)){publish('座標が確定するまで立体表示を保留します。');}
    else{fallbackReason=result.error??result.status;publish('立体表示を保留しました。点の庭を引き続き利用できます。');}
   }
  }catch(e){fallbackReason=String(e?.message??e);publish('立体表示を保留しました。点の庭を引き続き利用できます。');}
  finally{running=false;publish();}
 }
 function offer(value){
  if(!current()||!ctl||!value||value.epochToken!==epochToken||!eqScope(value.descriptor,descriptor)||!eqScope(value.metadata,descriptor)||value.geometryEligible!==true)return false;
  let token;try{token=expectedObservationToken(value.metadata)}catch{return false}
  if(value.revision!==token.observationCount||value.revision<30||lastOffer&&(token.revision<lastOffer.metadata.revision||token.observationCount<lastOffer.revision||token.revision===lastOffer.metadata.revision&&token.metadataDigest!==lastOffer.metadata.metadataDigest))return false;
  // Same-count seal is accepted as latest metadata, but no redraw needed.
  if(lastOffer?.revision===value.revision){lastOffer=structuredClone(value);return true}
  lastOffer=structuredClone(value);pending=structuredClone(value);void pump();return true;
 }
 function cancel(){pending=null;viewPending=false;ctl?.cancel();publish('立体表示を停止しました。以前の表示を保持します。')}
 function dispose(){if(disposePromise)return disposePromise;alive=false;pending=null;viewPending=false;root.hidden=true;disposePromise=Promise.resolve(ctl?.dispose()).catch(()=>{}).finally(()=>root.remove());return disposePromise}
 publish(fallbackReason?'この端末では立体表示を準備できません。点の庭を利用できます。':message);
 return Object.freeze({offer,cancel,dispose,state,element:root});
}
