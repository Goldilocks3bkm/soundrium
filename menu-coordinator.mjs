// Presentation only. The floating menus share one owner; no map/score/model
// or persisted recording state is changed by opening and closing them.
const gap=6;
const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
export function menuRectangle(view,obstacles,anchor,{width=340,minWidth=140,height=420,minHeight=56}={}){
 const {left,top,right,bottom}=view;
 const safe=obstacles.filter(o=>o.right>o.left&&o.bottom>o.top).map(o=>({left:Math.max(left,o.left-gap),top:Math.max(top,o.top-gap),right:Math.min(right,o.right+gap),bottom:Math.min(bottom,o.bottom+gap)})).filter(o=>o.right>o.left&&o.bottom>o.top);
 const xs=[left,right,...safe.flatMap(r=>[r.left,r.right])],ys=[top,bottom,...safe.flatMap(r=>[r.top,r.bottom])];
 let best=null;
 for(const l of xs)for(const r of xs){if(r-l<minWidth)continue;
  for(const t of ys)for(const b of ys){if(b-t<minHeight)continue;
   const free={left:l,right:r,top:t,bottom:b};if(safe.some(o=>overlaps(free,o)))continue;
   const w=Math.min(width,r-l),h=Math.min(height,b-t),x=Math.max(l,Math.min(r-w,anchor.left)),y=Math.max(t,Math.min(b-h,anchor.bottom+gap));
   const dx=x-anchor.left,dy=y-anchor.bottom;
   const score=w*h-(Math.abs(dx)+Math.abs(dy))*18+(w>=Math.min(width,220)&&h>=120?12000:0);
   if(!best||score>best.score)best={left:x,top:y,width:w,height:h,score};
  }
 }
 return best&&{left:best.left,top:best.top,width:best.width,height:best.height};
}

export function installMenuCoordinator(root=document,{onMapPreference=()=>{},onNoFit=()=>{}}={}){
 const $=id=>root.getElementById(id),docEl=root.documentElement,win=root.defaultView;
 const groupIds=['sceneryMenu','recordingTools','projectMore','activeWorldControls'];
 const menus=groupIds.map(id=>{const el=$(id);return el&&{id,el,trigger:el.querySelector('summary'),panel:el.querySelector('.world-dock-popover'),get:()=>el.open,set:v=>{el.open=v;}};}).filter(Boolean);
 const map=$('miniMapPanel');if(map)menus.push({id:map.id,el:map,trigger:map.querySelector('summary'),panel:map,get:()=>map.open,set:v=>{map.open=v;}});
 for(const [id,tid] of [['exploreMenu','viewBtn'],['worldviewMenu','worldviewBtn']]){
  const el=$(id),trigger=$(tid);if(el&&trigger)menus.push({id,el,trigger,panel:el,get:()=>!el.hidden,set:v=>{el.hidden=!v;trigger.setAttribute('aria-expanded',String(v));}});
 }
 let active=null,queued=false,anchorRect=null;
 const mapHome=map?.parentNode, mapNext=map?.nextSibling, narrow=win.matchMedia('(max-width:600px) and (min-height:501px)');
 function placeMap(){if(!map||!mapHome)return;const home=narrow.matches?$('viewNavHome'):mapHome;if(map.parentNode!==home){if(home===mapHome)home.insertBefore(map,mapNext?.parentNode===home?mapNext:null);else home.append(map);}}
 placeMap();narrow.addEventListener?.('change',()=>{placeMap();schedule();});
 const protect=()=>[...root.querySelectorAll('.top,.statuspane,.rightcontrols,#moveControls,.bottom,#landingHint,#quietSceneControls,#miniMapPanel:not([open])')];
 const rect=e=>e.getBoundingClientRect();
 const visible=e=>e&&e.getClientRects().length>0&&win.getComputedStyle(e).visibility!=='hidden';
 function layout(){
  queued=false;if(!active||!active.get()||!visible(active.panel))return;
  const css=win.getComputedStyle(docEl),inset=k=>Math.max(0,parseFloat(css.getPropertyValue('--menu-safe-'+k))||0);
  const viewport={left:8+inset('left'),top:8+inset('top'),right:docEl.clientWidth-8-inset('right'),bottom:docEl.clientHeight-8-inset('bottom')};
  const shelf=root.querySelector('.bottom');if(visible(shelf))docEl.style.setProperty('--m8-bottom-height',Math.ceil(rect(shelf).height)+'px');
  // Safe area insets are already reflected in the actual protected HUD rects.
  const obs=protect().filter(e=>e!==active.panel&&visible(e)).map(rect);
  // The statuspane includes only its in-flow controls, not the fixed menu.
  const anchor=anchorRect||rect($('worldDock'));
  let fit=menuRectangle(viewport,obs,anchor,{width:active.id==='miniMapPanel'?240:340,height:active.id==='miniMapPanel'?290:430,minWidth:active.id==='miniMapPanel'?140:150,minHeight:active.id==='miniMapPanel'?100:56});
  if(!fit){
   // On very cramped layouts reserve the important movement/back controls
   // first. Non-interactive status and the lower secondary shelf are compacted.
   docEl.dataset.menuTight='true';
   if(visible(shelf))docEl.style.setProperty('--m8-bottom-height',Math.ceil(rect(shelf).height)+'px');
   const compactObs=protect().filter(e=>e!==active.panel&&visible(e)).map(rect);
   fit=menuRectangle(viewport,compactObs,anchor,{width:active.id==='miniMapPanel'?240:340,height:430,minWidth:140,minHeight:active.id==='miniMapPanel'?100:56});
  }
  if(!fit){
   const unavailable=active;
   closeAll();
   // No usable rectangle: never silently swallow a tap or cover navigation.
   // Closing due to layout is temporary and cannot alter an explicit map preference.
   onNoFit(unavailable.id);
   return;
  }
  const p=active.panel.style;
  for(const [k,v] of Object.entries(fit))p.setProperty('--menu-'+k,Math.floor(v)+'px');
 }
 function schedule(){if(!queued){queued=true;win.requestAnimationFrame(layout);}}
 function clear(m){m.panel.removeAttribute('data-coordinated-menu');for(const k of ['left','top','width','height'])m.panel.style.removeProperty('--menu-'+k);}
 function closeAll(except=null){
  for(const m of menus)if(m!==except){if(m.get())m.set(false);clear(m);}
  if(!except){active=null;anchorRect=null;delete docEl.dataset.openMenu;delete docEl.dataset.menuTight;}
 }
 function activate(m){
  if(!m)return;const anchor=visible(m.trigger)?rect(m.trigger):rect($('worldDock'));closeAll(m);active=m;anchorRect=anchor;docEl.dataset.openMenu=m.id;
  delete docEl.dataset.menuTight;m.panel.dataset.coordinatedMenu='true';
  if(!m.get())m.set(true);layout();schedule();
 }
 function set(id,on,{explicit=false}={}){const m=menus.find(v=>v.id===id);if(!m)return false;
  if(on)activate(m);else{m.set(false);clear(m);if(active===m){active=null;anchorRect=null;delete docEl.dataset.openMenu;delete docEl.dataset.menuTight;}}
  // Native toggle events may arrive after another menu or a modal temporarily
  // closes the map. Persist only the synchronous explicit disclosure action.
  if(explicit&&m.id==='miniMapPanel'&&(!on||m.get()))onMapPreference(!!on);
  return true;
 }
 // Native details toggle events are queued and can arrive out of order. Handle
 // summary activation synchronously (also keyboard-generated click).
 function isNavigationTarget(target){return !!target.closest?.('#moveControls,#world');}
 function isInsideOrTrigger(target){
  return active&&(active.panel.contains(target)||active.trigger.contains(target)||menus.some(m=>m.trigger.contains(target)));
 }
 root.addEventListener('click',e=>{
  const m=menus.find(v=>v.el.tagName==='DETAILS'&&v.trigger.contains(e.target));
  if(m){e.preventDefault();set(m.id,!m.get(),{explicit:true});return;}
  // Do not reflow the HUD between pointerdown and click on Back/other controls.
  // Click capture closes the menu, then the original target callback still runs.
  if(active&&!isInsideOrTrigger(e.target)&&!(active.id==='miniMapPanel'&&isNavigationTarget(e.target)))closeAll();
 },true);
 root.addEventListener('pointerdown',e=>{
  if(!active||isInsideOrTrigger(e.target))return;
  // A held arrow must start moving with the first touch, not just dismiss the
  // menu. The arrow's existing pointer-capture handler runs on this same event.
  if(active.id!=='miniMapPanel'&&isNavigationTarget(e.target))closeAll();
 },true);
 root.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!active)return;const menu=active,trigger=menu.trigger;set(menu.id,false,{explicit:true});
  // A nested trigger can now be hidden; focus its owning dock summary.
  (visible(trigger)?trigger:$('sceneryMenu')?.querySelector('summary'))?.focus({preventScroll:true});
  e.preventDefault();e.stopPropagation();
 },true);
 for(const m of menus){
  if(m.el.tagName==='DETAILS')m.el.addEventListener('toggle',()=>{
   if(m.get()&&active!==m)activate(m);
   else if(!m.get()&&active===m){clear(m);active=null;anchorRect=null;delete docEl.dataset.openMenu;delete docEl.dataset.menuTight;}
  });
 }
 const resize=typeof win.ResizeObserver==='function'?new win.ResizeObserver(schedule):null;
 for(const e of protect())resize?.observe(e);
 win.addEventListener('resize',schedule);win.visualViewport?.addEventListener('resize',schedule);
 const initial=menus.find(m=>m.get());if(initial)activate(initial);
 return {set,closeAll,schedule,isOpen:()=>!!active?.get()};
}
