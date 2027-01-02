import {SKY_KINDS,describeSky} from './sky-intent.mjs';
// Renderer-only 3D mesh candidate and diagnostic view of a numerical revision packet.
// All sources participate in each same-scale layer. Other scales are selectable
// rather than merged into an invented acoustic metric. No terrain invented.
import {terrainLayerForView,terrainForView} from './terrain-sidecar.mjs';
import {SPECIMEN_KINDS,SPECIMEN_NAMES} from './specimen-intent.mjs';
import {focusPose,strollStep,automaticFrameInterval} from './globe-navigation.mjs';
import {moveInside} from './globe-inside-camera.mjs';
import {moveGarden,gardenStrollStep} from './planar-garden-camera.mjs';
import {ownerDecorationRows,describeDecoration,DECORATION_KINDS} from './acoustic-decoration-intent.mjs';
import {selectConfirmedThreadsAsync} from './acoustic-thread-geometry.mjs';
import {createMeshDispatch} from './mesh-dispatch.mjs';
import {selectMapEdges} from './map-edge-budget.mjs';
import {drawCpuGlobe,rotatePoint} from './globe-cpu-draw.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const meshMode=mode=>mode==='inside'?'inside':['garden','garden-walk'].includes(mode)?'garden':'outside';
const walking=mode=>mode==='inside'||mode==='garden-walk';
export function createWorldView(canvas,{onSelect=()=>{},onChange=()=>{}}={}){
 const ctx=canvas.getContext('2d'),state={packet:null,scale:1,yaw:.35,pitch:.32,zoom:1,selected:null,mode:'scene',walk:{x:0,z:0,heading:0,look:0}},r=43;let displayStyle='garden',auto=false,autoRaf=0,autoLast=0,tourTarget=null,tourVisited=[],projected=[],decorationProjected=[],drag=null,moved=false,mesh=null,meshId=0,meshState='empty',drawnTriangles=0,raf=0,renderChoice='cpu',gpu=null,gpuCanvas=null,gpuGeneration=0,renderReason=null,stereoOverlays=[],legacyArt=null,legacyReason=null,activeRenderer='cpu',commandMs=null,decorations=true,meshRequestedSelection=null,decorationFilter='all',threads=false,threadPlan=null,threadPlanLayer=null,threadPlanSelected=null,neighborCache=null,stageSeq=0,staged=null,mapEdgesCache=null;
 let worker;try{worker=new Worker(new URL('./globe-mesh-worker.mjs',import.meta.url),{type:'module'});}catch{}
 const layer=()=>state.packet?.layers.find(l=>l.scaleSeconds===state.scale);
 function recent(){return state.mode!=='map'&&mesh!==null;}
 function meshMessage(id,l,selected,plan,stereo=null,packet=state.packet){return {id,decorations,decorationFilter,threads,selected,mode:meshMode(state.mode),layer:{scaleSeconds:l.scaleSeconds,nodes:l.nodes,...terrainLayerForView(packet,l.scaleSeconds),...(stereo?{stereo}:{}),threadPlan:plan,scene:{...l.scene,nodes:l.scene.nodes.map(n=>({id:n.id,form:n.form,evidence:decorations?{shape:n.evidence?.shape??null,structure:{rhythm:n.evidence?.structure?.rhythm??null,recurrence:n.evidence?.structure?.recurrence??null,prediction:n.evidence?.structure?.prediction??null},motion:n.evidence?.motion??null}:null}))}}};}
 const dispatch=createMeshDispatch({post:m=>worker.postMessage(m),onReply:handleMeshReply,onError:handlePreparationError});
 function requestMesh(hold=false){
  // A style change while a new scene is staging should restage THAT
  // candidate, not enqueue an obsolete redraw of the old scene.
  if(staged&&staged.callbacks.isCurrent()){
   meshId++; // obsolete regular redraw cannot apply old configuration
   if(mesh&&(mesh.scaleSeconds!==state.scale||mesh.mode!==(meshMode(state.mode)))&&state.mode!=='map'){mesh=null;meshState='building';}
   if(mesh)meshState='ready';const s=staged;void stagePacket(s.p,s.callbacks);return;
  }
  if(!hold)mesh=null;drawnTriangles=0;meshState='empty';const id=++meshId,l=layer();if(!l?.scene||!worker){meshState='unavailable';dispatch.prune();return;}
  meshState='building';meshRequestedSelection=state.selected;
  const selected=state.selected,current=()=>id===meshId;
  dispatch.submit({id,isCurrent:current,prepare:active=>{
   const ready=plan=>{if(!active())return null;threadPlan=plan;threadPlanLayer=threads?l:null;threadPlanSelected=selected;const stereo=stereoOverlays.find(o=>o.worldRevision===state.packet?.revisionHash&&o.scaleSeconds===l.scaleSeconds);return meshMessage(id,l,selected,plan,stereo);};
   return threads?(threadPlanLayer===l&&threadPlanSelected===selected?ready(threadPlan):selectConfirmedThreadsAsync(l,l.scene.nodes.filter(n=>n.form),{selected,limit:48,isCurrent:active}).then(ready)):ready(null);
  }});
 }
 function cancelStage(){stageSeq++;staged=null;dispatch.prune();if(mesh&&mesh.scaleSeconds===state.scale&&mesh.mode===(meshMode(state.mode)))meshState='ready';}
 function stageConfig(){return JSON.stringify([state.mode,decorations,decorationFilter,threads,state.selected]);}
 function candidateScale(p){const preferred=p?.policy?.chosenScale;return p?.layers.some(l=>l.scaleSeconds===preferred)?preferred:(p?.layers[0]?.scaleSeconds??1);}
 function installStaged(p,newMesh,scale,selected){
  const initial=!state.packet;state.packet=p;state.scale=scale;state.selected=selected;neighborCache=null;mapEdgesCache=null;stereoOverlays=[];legacyArt=null;legacyReason=null;threadPlan=null;threadPlanLayer=null;meshRequestedSelection=selected;
  // Camera pose survives the replacement; old walk targets do not.
  tourTarget=null;tourVisited=[];if(initial){const f=focusPose(layer()?.nodes??[]);if(f){state.yaw=f.yaw;state.pitch=state.mode==='garden'?.85:f.pitch;state.walk=f.walk;}}
  mesh=newMesh;meshState=mesh?'ready':'unavailable';if(!mesh&&state.mode==='inside')state.mode='scene';meshId++;draw();
 }
 function stagePacket(p,callbacks){
  const stamp=++stageSeq,config=stageConfig(),scale=candidateScale(p),l=p?.layers.find(x=>x.scaleSeconds===scale),selected=l?.nodes.some(n=>n.id===state.selected&&n.comparable)?state.selected:null;
  const current=()=>stamp===stageSeq&&callbacks.isCurrent();if(!current())return;
  staged={stamp,config,p,scale,selected,callbacks};
  if(!p||!l||!l.scene||state.mode==='map'){if(current()){staged=null;dispatch.prune();installStaged(p,null,scale,selected);callbacks.onCommit();onChange();}return;}
  if(!worker){staged=null;if(!state.packet){installStaged(p,null,scale,selected);callbacks.onCommit();onChange();}else callbacks.onFail('描画ワーカーが利用できません。以前の景色を保持しています。');return;}
  dispatch.submit({id:-stamp,isCurrent:current,prepare:active=>{
   const ready=plan=>{if(!active())return null;if(config!==stageConfig()){stagePacket(p,callbacks);return null;}return meshMessage(-stamp,l,selected,plan,null,p);};
   if(config!==stageConfig()){stagePacket(p,callbacks);return null;}
   return threads?selectConfirmedThreadsAsync(l,l.scene.nodes.filter(n=>n.form),{selected,limit:48,isCurrent:active}).then(ready):ready(null);
  }});
 }
 function finishStage(m){const s=staged;if(!s||m.id!==-s.stamp||s.stamp!==stageSeq||!s.callbacks.isCurrent())return;
  if(s.config!==stageConfig()){void stagePacket(s.p,s.callbacks);return;}
  staged=null;if(!m.mesh){if(!state.packet){installStaged(s.p,null,s.scale,s.selected);s.callbacks.onCommit();onChange();}else s.callbacks.onFail(m.error??'新しい景色の造形ができません。以前の景色を保持します。');return;}
  installStaged(s.p,m.mesh,s.scale,s.selected);s.callbacks.onCommit();onChange();
 }
 function handleMeshReply(m){if(m.id<0){finishStage(m);return;}if(m.id!==meshId)return;mesh=m.mesh??null;meshState=mesh?'ready':'unavailable';if(mesh&&decorations&&state.mode!=='map'&&state.selected!==meshRequestedSelection&&selectedAllDecorations().some(d=>d.status==='eligible'&&(decorationFilter==='all'||d.kind===decorationFilter))&&needsSelectedDetail())requestMesh(true);draw();onChange();}
 function handlePreparationError(id,e){if(id<0)finishStage({id,error:String(e.message??e)});else if(id===meshId){meshState=mesh?'ready':'unavailable';draw();onChange();}}
 if(worker){worker.onmessage=({data:m})=>dispatch.reply(m);worker.onerror=()=>{dispatch.reset();if(staged){const s=staged;cancelStage();if(!state.packet&&s.callbacks.isCurrent()){installStaged(s.p,null,s.scale,s.selected);s.callbacks.onCommit();onChange();}else s.callbacks.onFail('新しい景色の造形が停止しました。以前の景色を保持します。');return;}meshState=mesh?'ready':'unavailable';draw();onChange();};}
 function hideGpu(){if(gpuCanvas)gpuCanvas.hidden=true;}
 function dropGpu(reason=null){if(walking(state.mode))stopAuto();gpuGeneration++;hideGpu();try{gpu?.dispose?.();}catch{}gpu=null;gpuCanvas?.remove();gpuCanvas=null;if(reason)renderReason=reason;activeRenderer='cpu';if(state.mode==='inside'){state.mode='scene';requestMesh();}else if(state.mode==='garden-walk'){state.mode='garden';state.pitch=.85;state.zoom=1;}}
 async function setRenderer(choice){
  if(!['cpu','gpu'].includes(choice))return;
  renderChoice=choice;renderReason=null;
  if(choice==='cpu'){dropGpu();draw();onChange();return;}
  if(gpu){draw();onChange();return;}
  const generation=++gpuGeneration;renderReason='GPU準備中';
  try{
   const {createGpuGlobe}=await import('./globe-gpu-draw.mjs');
   if(generation!==gpuGeneration||renderChoice!=='gpu')return;
   const overlay=document.createElement('canvas');overlay.hidden=true;overlay.className='m12-gpu-overlay';overlay.setAttribute('aria-hidden','true');canvas.parentElement.appendChild(overlay);gpuCanvas=overlay;
   const candidate=createGpuGlobe(overlay,{onLost:message=>{dropGpu(message);draw();onChange();}});
   if(!candidate.ok){dropGpu(candidate.reason);draw();onChange();return;}
   gpu=candidate;renderReason=null;draw();onChange();
  }catch(e){if(generation===gpuGeneration){dropGpu(String(e.message??e));draw();onChange();}}
 }
 function publishDraw(){
  canvas.dataset.renderer=activeRenderer;canvas.dataset.drawnTriangles=String(drawnTriangles);canvas.dataset.commandMs=commandMs===null?'':commandMs.toFixed(3);
  const s=gpu?.stats?.();canvas.dataset.meshUploads=String(s?.uploadCount??0);canvas.dataset.gpuBytes=String(s?.bufferBytes??0);canvas.dataset.gpuBackend=s?.backend??'';canvas.dataset.terrainMeasured=String(mesh?.terrain?.materials?.summary?.measuredSamples??0);canvas.dataset.skyShown=String(mesh?.skySummary?.shown??0);canvas.dataset.skyEligible=String(mesh?.skySummary?.eligible??0);canvas.dataset.specimenShown=String(mesh?.specimenSummary?.shown??0);canvas.dataset.decorationShown=String(mesh?.decorationSummary?.shown??0);canvas.dataset.decorationEligible=String(mesh?.decorationSummary?.eligible??0);canvas.dataset.threadShown=String(mesh?.threadSummary?.shown??0);canvas.dataset.threadKnots=String(mesh?.threadSummary?.knots??0);
 }
 const requestDraw=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw();});};
 const project=(n,cx,cy,radius)=>{const [x,y,z]=n.position;if(![x,y,z].every(Number.isFinite))return null;const lon=clamp(x/r,-1,1)*Math.PI,lat=clamp(z/r,-1,1)*Math.PI/2,radial=[Math.sin(lon)*Math.cos(lat),Math.sin(lat),Math.cos(lon)*Math.cos(lat)];const co=Math.cos(state.yaw),si=Math.sin(state.yaw),a=radial[0]*co+radial[2]*si,b=radial[1],c=-radial[0]*si+radial[2]*co;const cp=Math.cos(state.pitch),sp=Math.sin(state.pitch),d=b*cp-c*sp,e=b*sp+c*cp;return {x:cx+a*radius,y:cy-d*radius,depth:e,owner:n};};
 function projectDecorations(map,{cx,cy,radius}){
  if(!['outside','garden'].includes(mesh?.mode)||walking(state.mode))return [];
  const k=radius/mesh.radius;return (mesh.decorationAnchors??[]).map(a=>{const p=rotatePoint(a.pickPosition??a.position,state.yaw,state.pitch);return {x:cx+p[0]*k,y:cy-p[1]*k,depth:p[2]/mesh.radius,owner:map.get(a.ownerId)};}).filter(p=>p.owner&&(mesh.mode==='garden'||p.depth>=0));
 }
 function draw(){const rect=canvas.getBoundingClientRect(),dpr=Math.min(2,globalThis.devicePixelRatio??1),w=Math.max(1,Math.floor(rect.width*dpr)),h=Math.max(1,Math.floor(rect.height*dpr));if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;ctx.setTransform(dpr,0,0,dpr,0,0);const W=w/dpr,H=h/dpr,cx=W/2,cy=H/2,radius=Math.min(W,H)*Math.min(.42,state.mode==='scene'&&mesh?.skyExtent>mesh?.radius? .465*mesh.radius/mesh.skyExtent:.42)*state.zoom;
  const l=layer();projected=[];decorationProjected=[];drawnTriangles=0;commandMs=null;activeRenderer='cpu';
  if(l&&recent()&&renderChoice==='gpu'&&gpu){
   try{gpu.setMesh(mesh);try{gpu.setLegacy(state.scale===1&&legacyArt?.revisionHash===state.packet?.revisionHash?legacyArt:null,state.packet?.revisionHash);}catch(e){legacyReason=String(e.message??e);legacyArt=null;gpu.setLegacy(null);}const q=gpu.draw({W,H,dpr,cx,cy,radius,yaw:state.yaw,pitch:state.pitch,selected:state.selected,walk:state.walk,gardenWalk:state.mode==='garden-walk',style:displayStyle});if(!q)throw Error('GPU draw unavailable');
    const map=new Map(l.nodes.map(n=>[n.id,n]));projected=q.anchors.map(a=>({...a,owner:map.get(a.id)})).filter(a=>a.owner);decorationProjected=projectDecorations(map,{cx,cy,radius});drawnTriangles=q.drawnTriangles;commandMs=q.commandMs;activeRenderer='webgl2';gpuCanvas.hidden=false;publishDraw();return;
   }catch(e){dropGpu(String(e.message??e));}
  }
  hideGpu();ctx.clearRect(0,0,W,H);const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#eef4eb');bg.addColorStop(1,'#f9f2e2');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  if(l&&recent()&&(mesh.mode==='outside'||mesh.mode==='garden')){
   const t=performance.now(),q=drawCpuGlobe(ctx,mesh,{cx,cy,radius,yaw:state.yaw,pitch:state.pitch,selected:state.selected,style:displayStyle}),map=new Map(l.nodes.map(n=>[n.id,n]));projected=q.anchors.map(a=>({...a,owner:map.get(a.id)})).filter(a=>a.owner);decorationProjected=projectDecorations(map,{cx,cy,radius});drawnTriangles=q.drawnTriangles;commandMs=performance.now()-t;publishDraw();return;
  }
  if(l&&state.mode==='garden'){ctx.fillStyle='#466557';ctx.font='14px system-ui';ctx.textAlign='center';ctx.fillText('庭の描画を準備しています。',cx,cy);publishDraw();return;}
  const fill=ctx.createRadialGradient(cx-radius*.35,cy-radius*.4,radius*.12,cx,cy,radius);fill.addColorStop(0,'#fffdf3');fill.addColorStop(.65,'#cdddc7');fill.addColorStop(1,'#8ba494');ctx.fillStyle=fill;ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#9eb9a9';ctx.stroke();
  publishDraw();if(state.mode==='inside'){ctx.fillStyle='#466557';ctx.font='14px system-ui';ctx.textAlign='center';ctx.fillText('球内の描画を準備しています。',cx,cy);return;}if(!l){ctx.fillStyle='#466557';ctx.font='14px system-ui';ctx.textAlign='center';ctx.fillText('音を入れると地図が生まれます。',cx,cy);return;}
  const all=l.nodes.map(n=>project(n,cx,cy,radius)).filter(Boolean),map=new Map(all.map(x=>[x.owner.id,x]));const visible=all.filter(x=>x.depth>=0).sort((a,b)=>a.depth-b.depth);projected=visible;
  // Display only near witnesses; cap lines as a renderer-only budget, never
  // mutate packet or interpret unshown links as remote. Selected edges first.
  if(mapEdgesCache?.layer!==l||mapEdgesCache?.selected!==state.selected)mapEdgesCache={layer:l,selected:state.selected,edges:selectMapEdges(l.edges,state.selected,1800)};const drawEdges=mapEdgesCache.edges;ctx.lineWidth=.8;
  for(const e of drawEdges){const a=map.get(e.a),b=map.get(e.b);if(!a||!b||a.depth<0||b.depth<0)continue;ctx.strokeStyle=e.a===state.selected||e.b===state.selected?'#2a857b':'#799e9150';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
  for(const p of visible){const g=p.owner.textureGeometry??{},hue=clamp(g.spectralCentroid??.5,0,1)*260,entropy=clamp(g.spectralEntropy??.5,0,1),size=(p.owner.id===state.selected?8:2.5+entropy*2.5)*(0.55+.45*p.depth);ctx.fillStyle=p.owner.id===state.selected?'#d59b5b':`hsl(${90+hue} 37% ${48+entropy*14}%)`;ctx.beginPath();ctx.arc(p.x,p.y,size,0,Math.PI*2);ctx.fill();if(p.owner.id===state.selected){ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}}
 }
 function setPacket(p){cancelStage();const initial=!state.packet;const oldScale=state.scale;stereoOverlays=[];legacyArt=null;legacyReason=null;state.packet=p;state.selected=null;neighborCache=null;mapEdgesCache=null;const preferred=p?.policy?.chosenScale;state.scale=p?.layers.some(l=>l.scaleSeconds===preferred)?preferred:(p?.layers[0]?.scaleSeconds??1);if(state.scale!==oldScale)stopAuto();if(initial){const f=focusPose(layer()?.nodes??[]);if(f){state.yaw=f.yaw;state.pitch=state.mode==='garden'?.85:f.pitch;state.walk=f.walk;}}requestMesh();draw();}
 function setScale(s){stopAuto();if(state.packet?.layers.some(l=>l.scaleSeconds===s)){state.scale=s;state.selected=null;neighborCache=null;mapEdgesCache=null;requestMesh();draw();}}
 function selectedDecorations(){const l=layer(),n=l?.nodes.find(x=>x.id===state.selected),scene=l?.scene?.nodes.find(x=>x.id===state.selected);return n?ownerDecorationRows(n,scene,l.scaleSeconds):[];}
 function selectedTerrain(){const l=layer(),rr=terrainForView(state.packet)?.body.layers.find(x=>x.scaleSeconds===l?.scaleSeconds)?.rows.find(x=>x.id===state.selected);return rr??null;}
 function selectedAllDecorations(){return [...selectedDecorations(),...(selectedTerrain()?.specimens??[]),...(selectedTerrain()?.sky?.candidates??[])];}
 function needsSelectedDetail(){return selectedAllDecorations().filter(d=>d.status==='eligible'&&(decorationFilter==='all'||d.kind===decorationFilter)).some(d=>{const a=mesh?.decorationAnchors?.find(x=>x.ownerId===state.selected&&x.motif===d.kind);return !a||a.detail!==mesh?.detail;});}
 function select(id){stopAuto();const n=layer()?.nodes.find(x=>x.id===id);if(n){state.selected=id;const ds=selectedAllDecorations();if(threads&&state.mode!=='map')requestMesh(true);else if(decorations&&state.mode!=='map'&&meshState==='ready'&&ds.some(d=>d.status==='eligible'&&(decorationFilter==='all'||d.kind===decorationFilter))&&meshRequestedSelection!==id&&needsSelectedDetail())requestMesh(true);draw();onSelect(n);}}
 function setThreads(value){if(threads===!!value)return;stopAuto();threads=!!value;requestMesh();draw();onChange();}
 async function neighbors(page=0){const l=layer(),a=state.selected;if(!l||!a)return {total:0,rows:[],page:0,pages:0};
  if(neighborCache?.layer!==l||neighborCache?.id!==a){const m=new Map(l.nodes.map(x=>[x.id,x])),rows=[];
   for(let i=0;i<l.edges.length;i++){if(i%2048===2047){await new Promise(r=>setTimeout(r,0));if(layer()!==l||state.selected!==a)return null;}const e=l.edges[i],id=e.a===a?e.b:e.b===a?e.a:null;if(!id)continue;const n=m.get(id);if(!n?.comparable||!m.get(a)?.comparable||n.comparisonDomain!==m.get(a)?.comparisonDomain||!Number.isFinite(e.d)||e.d<0)continue;rows.push({id,d:e.d,sourceHash:n.sourceHash,startFrame:n.startFrame,endFrame:n.endFrame});}
   rows.sort((a,b)=>a.d-b.d||a.id.localeCompare(b.id));neighborCache={layer:l,id:a,rows};
  }
  const all=neighborCache.rows,pages=Math.ceil(all.length/80),p=Math.max(0,Math.min(Math.max(0,pages-1),Math.floor(page)||0));return {total:all.length,rows:all.slice(p*80,p*80+80),page:p,pages};
 }
 function setDecorationFilter(value){if(value!=='all'&&!DECORATION_KINDS.includes(value)&&!SPECIMEN_KINDS.includes(value)&&!SKY_KINDS.includes(value)||value===decorationFilter)return;stopAuto();decorationFilter=value;requestMesh(true);draw();onChange();}
 function setStyle(style){if(!['garden','light','abstract'].includes(style)||style===displayStyle)return;displayStyle=style;draw();onChange();}
 function setDecorations(value){if(decorations===!!value)return;stopAuto();decorations=!!value;requestMesh(true);draw();onChange();}
 canvas.addEventListener('pointerdown',e=>{stopAuto();drag={x:e.clientX,y:e.clientY};moved=false;canvas.setPointerCapture?.(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>2)moved=true;if(walking(state.mode)){state.walk.heading+=dx*.01;state.walk.look=clamp(state.walk.look-dy*.01,-1.15,1.15);}else{state.yaw+=dx*.01;state.pitch=clamp(state.pitch+dy*.01,state.mode==='garden'?.12:-1.5,1.5);}drag={x:e.clientX,y:e.clientY};requestDraw();});canvas.addEventListener('pointerup',e=>{if(!moved){const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;if(walking(state.mode)){const id=gpu?.pickInside(x,y,rect.width,rect.height);if(id)select(id);drag=null;return;}let closest=null,distance=12;for(const p of [...projected,...decorationProjected]){const d=Math.hypot(p.x-x,p.y-y);if(d<distance){closest=p;distance=d;}}if(closest)select(closest.owner.id);}drag=null;});canvas.addEventListener('pointercancel',()=>{drag=null;});
 const rotate=(dx,dy=0)=>{stopAuto();if(walking(state.mode)){state.walk.heading+=dx;state.walk.look=clamp(state.walk.look+dy,-1.15,1.15);}else{state.yaw+=dx;state.pitch=clamp(state.pitch+dy,state.mode==='garden'?.12:-1.5,1.5);}draw();};
 const zoom=f=>{stopAuto();if(walking(state.mode)){state.walk=(state.mode==='garden-walk'?moveGarden:moveInside)(state.walk,f>1?1:-1);draw();return;}state.zoom=clamp(state.zoom*f,.6,1.8);draw();};const ro=new ResizeObserver(()=>requestDraw());ro.observe(canvas);draw();
 async function setLegacyArt(art){
 legacyReason=null;legacyArt=art?.revisionHash===state.packet?.revisionHash?art:null;
 if(legacyArt&&!gpu)await setRenderer('gpu');draw();onChange();
 }
 function setStereoOverlays(overlays){stereoOverlays=Array.isArray(overlays)?overlays.filter(o=>o.worldRevision===state.packet?.revisionHash):[];requestMesh(true);draw();onChange();}
 async function setMode(mode){
 if(!['scene','map','inside','garden','garden-walk'].includes(mode)||mode===state.mode)return;
 stopAuto();const before=state.mode;state.mode=mode;if(mode==='garden'){state.pitch=.85;state.zoom=1;}if(meshMode(before)!==meshMode(mode)||threads&&before==='map'&&mode==='scene')requestMesh();
 if(walking(mode)){
  const n=layer()?.nodes.find(n=>n.id===state.selected)??layer()?.nodes.find(n=>n.zone!=='sky'&&n.comparable);
  if(n){state.walk.x=clamp(n.position[0],-43,42.999);state.walk.z=clamp(n.position[2],-41.5,41.5);}
  if(!gpu){await setRenderer('gpu');if(!gpu){state.mode=mode==='garden-walk'?'garden':'scene';requestMesh();draw();onChange();return;}}
 }
 draw();onChange();
 }
 canvas.tabIndex=0;
 canvas.addEventListener('keydown',e=>{
  if(!walking(state.mode))return;const k=e.key.toLowerCase();
  if(['w','s','a','d'].includes(k)){e.preventDefault();stopAuto();state.walk=(state.mode==='garden-walk'?moveGarden:moveInside)(state.walk,k==='w'?1:k==='s'?-1:0,k==='d'?1:k==='a'?-1:0);requestDraw();}
  else if(['arrowleft','arrowright','arrowup','arrowdown'].includes(k)){e.preventDefault();rotate(k==='arrowleft'?-.15:k==='arrowright'?.15:0,k==='arrowup'?.12:k==='arrowdown'?-.12:0);}
 });
 function focus(){stopAuto();if(state.mode==='garden'){state.pitch=.85;state.zoom=1;draw();onChange();return;}if(state.mode==='garden-walk'){const n=layer()?.nodes.find(n=>n.id===state.selected);if(n&&n.position.every(Number.isFinite)){state.walk.x=clamp(n.position[0],-42.5,42.5);state.walk.z=clamp(n.position[2]-(n.zone==='sky'?5:3),-42.5,42.5);state.walk.heading=0;state.walk.look=n.zone==='sky'?.65:-.12;}draw();onChange();return;}const f=focusPose(layer()?.nodes??[],state.selected);if(!f)return;state.yaw=f.yaw;state.pitch=state.mode==='garden'?.85:f.pitch;state.walk=f.walk;const target=layer()?.nodes.find(n=>n.id===state.selected);if(state.mode==='inside'&&target?.zone==='sky'){const z=target.position[2],back=z<-36;state.walk={...state.walk,z:clamp(z+(back?4.5:-4.5),-41.5,41.5),heading:back?Math.PI:0,look:.7};}draw();onChange();}
 function stopAuto(){if(!auto)return;auto=false;if(autoRaf)cancelAnimationFrame(autoRaf);autoRaf=0;autoLast=0;tourTarget=null;tourVisited=[];onChange();}
 function autoTick(t){
  if(!auto)return;if(document.hidden){stopAuto();return;}
  if(!autoLast)autoLast=t;
  const gap=t-autoLast;
  if(gap>=automaticFrameInterval(activeRenderer,commandMs)){autoLast=t;
   if(recent()){const dt=Math.min(.18,gap/1000);if(walking(state.mode)){const q=(state.mode==='garden-walk'?gardenStrollStep:strollStep)(state.walk,layer()?.nodes??[],tourTarget,tourVisited,dt);if(!q.moving){stopAuto();return;}state.walk=q.walk;tourTarget=q.target;tourVisited=q.visited;}else if(state.mode==='scene'){state.yaw+=dt*.19;}else{stopAuto();return;}draw();}
  }
  autoRaf=requestAnimationFrame(autoTick);
 }
 function toggleAuto(){if(auto){stopAuto();return;}if(state.mode==='garden')return;if(!recent()||state.mode==='map'||document.hidden)return;auto=true;autoLast=0;tourTarget=null;tourVisited=[];autoRaf=requestAnimationFrame(autoTick);onChange();}
 const onVisibility=()=>{if(document.hidden)stopAuto();};document.addEventListener('visibilitychange',onVisibility);
 return {setPacket,stagePacket,cancelStage,setScale,setThreads,neighbors,setStyle,setDecorations,setDecorationFilter,decorationDescription:()=>[...selectedDecorations().map(describeDecoration),...(selectedTerrain()?.specimens??[]).map(x=>SPECIMEN_NAMES[x.kind]+'：'+(x.status==='eligible'?'造形候補':x.status==='unavailable'?'未観測':'条件外')),describeSky(selectedTerrain()?.sky)].filter(Boolean).join(' ｜ '),selectedTerrain,focus,toggleAuto,stopAuto,setMode,setRenderer,setStereoOverlays,setLegacyArt,select,rotate,zoom,draw,stats:()=>({meshDispatch:dispatch.stats(),cameraPose:{yaw:state.yaw,pitch:state.pitch,zoom:state.zoom},scale:state.scale,selected:state.selected,owners:layer()?.nodes.length??0,nearEdges:layer()?.edges.length??0,front:projected.length,shownLineLimit:1800,mode:state.mode,style:displayStyle,auto,walk:walking(state.mode)?{...state.walk}:null,meshState,meshDetail:mesh?.detail??null,terrainVersion:terrainForView(state.packet)?.body.recipeVersion??null,terrainSummary:mesh?.terrain?.materials?.summary??null,specimenSummary:mesh?.specimenSummary??null,skySummary:mesh?.skySummary??null,sceneOwners:mesh?.anchors.length??0,stereoOwners:mesh?.stereoOwners??0,macroFamilies:mesh?.macroFamilies??{},decorations,threads,threadSummary:mesh?.threadSummary??null,decorationFilter,decorationSummary:mesh?.decorationSummary??null,legacyOwners:gpu?.stats?.().legacyOwners??0,legacyRequested:!!legacyArt,legacyReason,drawnTriangles,renderer:activeRenderer,rendererChoice:renderChoice,renderReason,commandMs,gpu:gpu?.stats?.()??null,meshTriangles:mesh?(mesh.terrain.indices.length/3+mesh.objects.length):0}),dispose:()=>{cancelStage();dispatch.dispose();meshId++;neighborCache=null;mapEdgesCache=null;stopAuto();document.removeEventListener('visibilitychange',onVisibility);ro.disconnect();state.mode='scene';worker?.terminate();dropGpu();if(raf)cancelAnimationFrame(raf);}};
}
