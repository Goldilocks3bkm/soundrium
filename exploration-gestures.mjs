// One gesture owns landing across both the canvas and the draggable person.
// Use capture-phase tracking so a contact on another control cannot become
// invisible to the owner of an in-progress drag.  This is display-only.
const DRAG_THRESHOLD=5,TOUCH_DRAG_THRESHOLD=10,TAP_LIMIT_MS=550;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=e=>({x:e.clientX,y:e.clientY});

export function bindExplorationGestures({
 eventRoot,canvas,peg,pointerMap=new Map(),now=()=>performance.now(),
 isArmed,canArm,arm,cancel,preview,hidePreview,onCanvasPress,
 onLand,onPick,onOrbit,onPinch,
}){
 const active=new Map();let blocked=false,multiContact=false,pinchDist=null;
 const belongs=(el,e)=>e.composedPath?.().includes(el)||el===e.target||el.contains?.(e.target);
 const origin=e=>belongs(canvas,e)?'canvas':belongs(peg,e)?'peg':'other';
 const withinTap=(r,t)=>!r.moved&&now()-r.time<TAP_LIMIT_MS&&distance(r.start,t)<=r.threshold;
 const refreshPinch=()=>{
  const p=[...pointerMap.values()];
  pinchDist=p.length===2?distance(p[0],p[1]):null;
 };
 // Cancellation does not forget a still-held pointer: otherwise a new
 // contact could become a sole candidate before the cancelled one releases.
 function invalidate(){if(active.size)blocked=true;for(const r of active.values())r.candidate=false;hidePreview();}
 function reset(){invalidate();active.clear();pointerMap.clear();blocked=false;multiContact=false;pinchDist=null;}
 function down(e){
  if(e.button!==0)return;
  // A new primary-button press proves that this pointer ID was recycled.
  // Some platforms can miss the preceding up after losing capture. Retire
  // ONLY the old record with this ID; another contact still held must keep
  // the multi-contact latch blocked until actual final release. Reusing
  // the last ID after a multi-contact gesture cannot itself reset that latch.
  // A new *primary touch* with a different ID also proves no earlier
  // touch of the same pointer type is still active in the browser. A missed
  // up can otherwise poison every later tap. Only retire a sole touch
  // record; never infer that another device's pointer or a set of concurrent
  // contacts has ended. If multiContact was latched, retain blocked until
  // the actual release of this new contact (so recovery cannot land).
  const staleSingle=e.pointerType==='touch'&&e.isPrimary===true&&active.size===1?
   [...active.entries()].find(([id,r])=>id!==e.pointerId&&r.pointerType==='touch')?.[0]:undefined;
  const retiredId=active.has(e.pointerId)?e.pointerId:staleSingle;
  if(retiredId!==undefined){
   active.delete(retiredId);pointerMap.delete(retiredId);refreshPinch();
   if(!active.size){if(!multiContact)blocked=false;hidePreview();}
  }
  const target=origin(e),t=point(e),threshold=e.pointerType==='touch'?TOUCH_DRAG_THRESHOLD:DRAG_THRESHOLD,
   r={target,start:t,last:t,time:now(),threshold,moved:false,candidate:false,held:true,pointerType:e.pointerType};
  active.set(e.pointerId,r);
  if(active.size>1){multiContact=true;blocked=true;invalidate();}
  if(target==='peg'){
   if(!canArm())return;
   e.preventDefault();
   if(!blocked){arm();r.candidate=isArmed();}
   peg.setPointerCapture?.(e.pointerId);
  }else if(target==='canvas'){
   r.candidate=!blocked&&isArmed();
   onCanvasPress();canvas.setPointerCapture?.(e.pointerId);
   pointerMap.set(e.pointerId,t);refreshPinch();
   if(r.candidate)preview(t.x,t.y);
  }
 }
 function move(e){
  const t=point(e),r=active.get(e.pointerId);
  if(!r){
   // Desktop hover is informative, never a landing candidate.
   if(!active.size&&e.pointerType==='mouse'&&isArmed()&&origin(e)==='canvas')preview(t.x,t.y);
   return;
  }
  if(!r.held)return;
  const dx=t.x-r.last.x,dy=t.y-r.last.y;r.last=t;
  if(distance(r.start,t)>r.threshold)r.moved=true;
  if(r.target==='peg'){
   if(!blocked&&r.candidate&&isArmed()&&r.moved)preview(t.x,t.y);
   return;
  }
  if(r.target!=='canvas'||!pointerMap.has(e.pointerId))return;
  pointerMap.set(e.pointerId,t);
  if(pointerMap.size===2){
   hidePreview();const p=[...pointerMap.values()],d=distance(p[0],p[1]);
   if(pinchDist!==null)onPinch(d-pinchDist);
   pinchDist=d;return;
  }
  if(pointerMap.size>2){hidePreview();pinchDist=null;return;}
  if(r.moved||blocked){r.candidate=false;hidePreview();onOrbit(dx,dy);}
  else if(r.candidate&&isArmed())preview(t.x,t.y);
 }
 function finish(e,isCancel=false){
  const r=active.get(e.pointerId);if(!r)return;
  const t=point(e),armed=isArmed();
  // Recheck displacement on release (a pointermove need not precede it).
  if(distance(r.start,t)>r.threshold)r.moved=true;
  const sole=r.held&&!blocked&&active.size===1&&!isCancel;
  const land=sole&&armed&&r.candidate&&(
   r.target==='peg'?r.moved:r.target==='canvas'&&withinTap(r,t));
  const pick=sole&&!armed&&r.target==='canvas'&&withinTap(r,t)&&pointerMap.has(e.pointerId);
  if(isCancel){invalidate();if(armed)cancel();}
  active.delete(e.pointerId);pointerMap.delete(e.pointerId);refreshPinch();
  if(!active.size){blocked=false;multiContact=false;hidePreview();}
  if(land)onLand(t.x,t.y);
  else if(pick)onPick(t.x,t.y);
 }
 function lose(e){
  const r=active.get(e.pointerId);if(!r)return; // ordinary post-up loss is harmless
  if(r.target==='other')return;
  r.held=false;pointerMap.delete(e.pointerId);refreshPinch();invalidate();
  if(isArmed())cancel();
 }
 const handlers={
  pointerdown:down,pointermove:move,pointerup:e=>finish(e),
  pointercancel:e=>finish(e,true),lostpointercapture:lose,
 };
 for(const [type,handler] of Object.entries(handlers))eventRoot.addEventListener(type,handler,true);
 return {invalidate,reset,dispose(){for(const [type,handler] of Object.entries(handlers))eventRoot.removeEventListener(type,handler,true);reset();}};
}
