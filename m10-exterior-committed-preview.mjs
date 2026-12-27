// Independent Canvas2D exterior display from an actual committed-state adapter.
// Research only: orthographic centroid-depth painter, not GPU/depth/collision.
import {prepareCommittedExterior} from './m10-exterior-committed-adapter.mjs';
import {EXTERIOR_RULES} from './m10-exterior-projection.mjs';
export const COMMITTED_EXTERIOR_PREVIEW_VERSION='soundrium.exterior-committed-preview.canvas2d.v1';
const F=Number.isFinite,assert=(ok,m)=>{if(!ok)throw Error(m)},clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=a=>Math.hypot(...a),unit=a=>{const n=length(a);return n>1e-10?mul(a,1/n):null},centroid=v=>mul(add(add(v[0],v[1]),v[2]),1/3);
const yieldTask=()=>new Promise(r=>setTimeout(r,0));
const colorByte=x=>Math.round(clamp(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055,0,1)*255);
const rgb=x=>x.map(colorByte);
const verts=(a,i)=>[a[3*i],a[3*i+1],a[3*i+2]];
const transform=(p,m,o)=>[0,1,2].map(i=>m[o+i]*p[0]+m[o+4+i]*p[1]+m[o+8+i]*p[2]+m[o+12+i]);
function triangle(v,color,role,id=null,alpha=1,double=false){const normal=unit(cross(sub(v[1],v[0]),sub(v[2],v[0])));return normal?{v,normal,center:centroid(v),color,role,id,alpha,double}:null;}
export async function buildCommittedExteriorCanvasScene(candidate,{signal,cameraGenerationCheck=()=>true,chunk=1024,maxTriangles=180000}={}){
 assert(candidate?.projectionOnly===true&&candidate.walkable===false&&typeof candidate.verifyPayload==='function'&&await candidate.verifyPayload(),'Candidate exterior payload unverified');
 assert(Number.isSafeInteger(chunk)&&chunk>=32&&chunk<=4096&&Number.isSafeInteger(maxTriangles)&&maxTriangles>0&&maxTriangles<=180000,'Invalid preview budget');
 const check=()=>assert(!signal?.aborted&&candidate.isCurrent()&&cameraGenerationCheck(),'Exterior scene cancelled/stale');
 check();const triangles=[],g=candidate.ground,byId=new Map(candidate.nodes.map(n=>[n.id,n])),stats={groundTriangles:0,shapeTriangles:0,skippedDegenerate:0,processed:0};let rad=EXTERIOR_RULES.radius;
 function addTriangle(t){if(!t){stats.skippedDegenerate++;return;}triangles.push(t);rad=Math.max(rad,...t.v.map(length));assert(triangles.length<=maxTriangles,'Exterior Canvas2D triangle budget exceeded');if(t.role==='terrain')stats.groundTriangles++;else stats.shapeTriangles++;}
 async function step(){stats.processed++;if(stats.processed%chunk===0){await yieldTask();check();}}
 for(let i=0;i<g.indices.length;i+=3){const ids=[g.indices[i],g.indices[i+1],g.indices[i+2]],p=ids.map(k=>verts(g.positions,k)),c=rgb(mul(ids.map(k=>verts(g.colors,k)).reduce(add),1/3));addTriangle(triangle(p,c,'terrain'));if(stats.processed%chunk===chunk-1)await step();else stats.processed++;}
 for(const b of candidate.batches){
  const geo=b.geometry,p=geo.positions,index=geo.indices,limit=index?.length??p.length/3;
  assert(limit%3===0,'Nonindexed source geometry unsupported');
  for(let j=0;j<b.owners.length;j++){
   const id=b.owners[j],node=byId.get(id);assert(node,'Foreign detached owner');
   const color=rgb(verts(b.colors,j).map((x,i)=>x*b.material.color[i])),role=node.sourceZone==='sky'?'sky':'shape',alpha=b.material.transparent?b.material.opacity:1,double=b.material.side===2;
   for(let k=0;k<limit;k+=3){const ids=index?[index[k],index[k+1],index[k+2]]:[k,k+1,k+2],v=ids.map(i=>transform(verts(p,i),b.matrices,j*16));addTriangle(triangle(v,color,role,id,alpha,double));if(stats.processed%chunk===chunk-1)await step();else stats.processed++;}
  }
 }
 check();assert(F(rad)&&rad<90,'Exterior radius unsupported');
 return {version:COMMITTED_EXTERIOR_PREVIEW_VERSION,projectionOnly:true,worldHash:candidate.displayInputHash,projectionHash:candidate.projectionHash,triangles,radius:rad,stats,candidate};
}

function camera(lon,lat,w,h,radius){
 assert(F(lon)&&F(lat)&&F(w)&&F(h)&&w>=100&&h>=100,'Invalid QA camera');
 const c=Math.cos(lat),view=[Math.sin(lon)*c,Math.sin(lat),Math.cos(lon)*c],right=[Math.cos(lon),0,-Math.sin(lon)],up=cross(view,right);
 const scale=Math.min((w-40)/(radius*2),(h-42)/(radius*2));
 return {view,right,up,scale,cx:w/2,cy:h/2};
}
function shade(t,c){
 // Presentation-only soft directional shading; no additional observation.
 const light=unit(add(mul(c.view,.82),add(mul(c.up,.65),mul(c.right,-.45))));
 const n=dot(t.normal,c.view)<0?mul(t.normal,-1):t.normal,amount=t.role==='sky'?.83+.17*Math.max(0,dot(n,light)):.58+.42*Math.max(0,dot(n,light));
 return t.color.map(x=>Math.round(clamp(x*amount+10*(1-amount),0,255)));
}
const contextRadius=EXTERIOR_RULES.radius-.08;
function visiblePoint(p,c){
 const x=dot(p,c.right),y=dot(p,c.up),z=dot(p,c.view),d=x*x+y*y,r2=contextRadius*contextRadius;
 return d>=r2||z>=Math.sqrt(Math.max(0,r2-d))-.03;
}
export function projectCommittedExteriorView(scene,{lon=.25,lat=.22,width=840,height=720}={}){
 assert(scene?.version===COMMITTED_EXTERIOR_PREVIEW_VERSION,'Committed exterior scene required');
 const c=camera(lon,lat,width,height,scene.radius),project=p=>[c.cx+dot(p,c.right)*c.scale,c.cy-dot(p,c.up)*c.scale],rows=[];
 const visibleIds=new Set(),roleCounts={terrain:0,shape:0,sky:0};
 for(const t of scene.triangles){
  if(!t.double&&dot(t.normal,c.view)<=0)continue;
  // Orthographic sphere occlusion; conservative centroid visibility. This is
  // not exact per-pixel depth for triangles intersecting the limb.
  if(!visiblePoint(t.center,c))continue;
  const v=t.v.map(project),depth=dot(t.center,c.view),rgb=shade(t,c);
  rows.push({v,depth,role:t.role,id:t.id,color:rgb,alpha:t.alpha});roleCounts[t.role]++;
  if(t.id)visibleIds.add(t.id);
 }
 rows.sort((a,b)=>a.depth-b.depth);
 const grid=[];
 for(const deg of [-60,-30,0,30,60]){
  const lat=deg*Math.PI/180;let last=null;
  for(let j=0;j<=96;j++){const lon=j*Math.PI*2/96,p=[contextRadius*Math.sin(lon)*Math.cos(lat),contextRadius*Math.sin(lat),contextRadius*Math.cos(lon)*Math.cos(lat)],now=dot(p,c.view)>0?project(p):null;if(now&&last)grid.push([last,now]);last=now;}
 }
 for(let j=0;j<12;j++){const lon=j*Math.PI/6;let last=null;for(let i=0;i<=48;i++){const lat=i*Math.PI/48-Math.PI/2,p=[contextRadius*Math.sin(lon)*Math.cos(lat),contextRadius*Math.sin(lat),contextRadius*Math.cos(lon)*Math.cos(lat)],now=dot(p,c.view)>0?project(p):null;if(now&&last)grid.push([last,now]);last=now;}}
 return {version:COMMITTED_EXTERIOR_PREVIEW_VERSION,width,height,lon,lat,cx:c.cx,cy:c.cy,contextRadius:contextRadius*c.scale,grid,rows,roleCounts,visibleIds:[...visibleIds],worldHash:scene.worldHash,projectionOnly:true};
}
export function drawCommittedExteriorCanvas(canvas,view){
 const ctx=canvas.getContext('2d',{alpha:false});assert(ctx,'Canvas2D unavailable');if(canvas.width!==view.width)canvas.width=view.width;if(canvas.height!==view.height)canvas.height=view.height;
 const {width:w,height:h,cx,cy,contextRadius:r}=view;
 const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#182b3e');bg.addColorStop(.55,'#294653');bg.addColorStop(1,'#142537');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const halo=ctx.createRadialGradient(cx,cy,r*.7,cx,cy,r*1.15);halo.addColorStop(0,'#b8e2e000');halo.addColorStop(.73,'#91c6c221');halo.addColorStop(1,'#b8e2e000');ctx.fillStyle=halo;ctx.beginPath();ctx.arc(cx,cy,r*1.15,0,Math.PI*2);ctx.fill();
 const base=ctx.createRadialGradient(cx-r*.30,cy-r*.36,r*.04,cx,cy,r*1.06);base.addColorStop(0,'#69838a');base.addColorStop(.55,'#3e5965');base.addColorStop(1,'#243e50');ctx.fillStyle=base;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#a7c2c25a';ctx.lineWidth=.6;for(const [a,b] of view.grid){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}
 ctx.strokeStyle='#9ebdbb66';ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke();
 for(const t of view.rows){ctx.beginPath();ctx.moveTo(...t.v[0]);ctx.lineTo(...t.v[1]);ctx.lineTo(...t.v[2]);ctx.closePath();ctx.fillStyle='rgba('+t.color.join(',')+','+t.alpha+')';ctx.fill();if(t.role==='terrain'){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.35;ctx.stroke();}}
}

// Detached canvas stage + atomic swap. No app control/state/DOM outside host.
export function mountCommittedExteriorPreview(host,{getCurrent,onClose=()=>{},width=560,height=440}={}){
 assert(host?.append&&typeof getCurrent==='function'&&Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>=100&&height>=100&&width*height<=1000000,'Invalid exterior viewer mount');
 let disposed=false,stage=null,scene=null,visible=null,generation=0,lon=.25,lat=.22,frame=0,orbitTimer=0,orbiting=false,lastOrbit=0;
 const root=document.createElement('section');root.className='m10-exterior-preview';root.dataset.state='idle';root.setAttribute('aria-label','地表と個体の外殻（試験）');
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='未実行';
 const title=document.createElement('h3');title.textContent='地表と個体の外殻（試験）';
 const text=document.createElement('p');text.textContent='軽量Canvas2D表示：支持地形と既存個体のみ。球の空白は未観測。歩行・音・地域層の表示は含みません。';
 const controls=document.createElement('div');controls.className='m10-exterior-controls';const surface=document.createElement('div');surface.className='m10-exterior-surface';
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;controls.append(b);return b;};
 const close=button('閉じる',()=>dispose('user'));
 const left=button('← 回す',()=>void move(-.45,0)),right=button('回す →',()=>void move(.45,0)),up=button('↑',()=>void move(0,.25)),down=button('↓',()=>void move(0,-.25));
 const orbitStart=button('自動周回を始める',startOrbit),orbitStop=button('周回停止',stopOrbit);orbitStop.hidden=true;
 const cameraButtons=[left,right,up,down,orbitStart];const enable=v=>{cameraButtons.forEach(b=>b.disabled=!v);orbitStart.disabled=!v||orbiting;orbitStop.hidden=!orbiting;};
 root.append(title,text,status,controls,surface);host.append(root);enable(false);
 const invalidate=(reason='source-changed')=>{if(disposed)return;stage?.abort();stage=null;generation++;stopOrbit();cancelAnimationFrame(frame);frame=0;visible?.remove();if(visible)visible.width=visible.height=0;visible=null;scene=null;root.dataset.state='retired';status.textContent=reason==='hidden'?'画面を離れたため表示を終了しました。':'元の庭が変わったため、開き直してね。';enable(false);};
 const monitor=()=>{if(disposed||!scene)return;if(!scene.candidate.isCurrent()||document.hidden){invalidate(document.hidden?'hidden':'source-changed');return;}frame=requestAnimationFrame(monitor);};
 function paint(myGeneration){
  assert(scene&&scene.candidate.isCurrent()&&!disposed&&myGeneration===generation,'Stale exterior paint');
  const v=projectCommittedExteriorView(scene,{lon,lat,width,height}),canvas=document.createElement('canvas');canvas.setAttribute('aria-label','外殻の軽量鑑賞表示');drawCommittedExteriorCanvas(canvas,v);
  if(disposed||myGeneration!==generation||!scene.candidate.isCurrent()){canvas.width=canvas.height=0;throw Error('Stale exterior bitmap');}
  const old=visible;surface.replaceChildren(canvas);visible=canvas;if(old)old.width=old.height=0;root.dataset.state='ready';status.textContent='支持地形 '+scene.candidate.counts.admittedTriangles+'面・個体部品 '+scene.candidate.counts.admittedInstances+'件（軽量表示）';enable(true);return v;
 }
 async function prepare(){
  if(disposed)return false;stopOrbit();stage?.abort();const ac=new AbortController();stage=ac;const my=++generation;root.dataset.state='preparing';status.textContent='確定した庭を読み取っています…';enable(false);
  try{const c=await prepareCommittedExterior(getCurrent,{signal:ac.signal});const next=await buildCommittedExteriorCanvasScene(c,{signal:ac.signal,cameraGenerationCheck:()=>my===generation&&!disposed});if(ac.signal.aborted||my!==generation||disposed||!await c.verifyPayload())throw Error('Stale exterior stage');if(ac.signal.aborted||my!==generation||disposed||!c.isCurrent())throw Error('Stale exterior adoption');scene=next;paint(my);cancelAnimationFrame(frame);frame=requestAnimationFrame(monitor);return true;}
  catch(e){if(!disposed&&my===generation){invalidate();root.dataset.state='unavailable';status.textContent='外殻を確認できません。元の庭はそのままです。';}return false;}
  finally{if(stage===ac)stage=null;}
 }
 async function move(dx,dy,{automatic=false}={}){if(!automatic)stopOrbit();if(disposed||!scene||root.dataset.state!=='ready'||!F(dx)||!F(dy))return false;const my=++generation;lon=((lon+dx+Math.PI*4)%(Math.PI*2));lat=clamp(lat+dy,-1.25,1.25);try{paint(my);return true;}catch{invalidate();return false;}}
 function stopOrbit(){orbiting=false;clearTimeout(orbitTimer);orbitTimer=0;root.dataset.orbit='off';if(orbitStart){orbitStart.disabled=root.dataset.state!=='ready';orbitStop.hidden=true;}}
 function startOrbit(){if(disposed||orbiting||document.hidden||!scene?.candidate.isCurrent()||root.dataset.state!=='ready')return false;orbiting=true;root.dataset.orbit='on';enable(true);lastOrbit=performance.now();const tick=async()=>{if(!orbiting||disposed||document.hidden||!scene?.candidate.isCurrent()){stopOrbit();return;}const now=performance.now(),dt=Math.min(.28,(now-lastOrbit)/1000);lastOrbit=now;if(!await move(dt*.24,0,{automatic:true})||!orbiting){stopOrbit();return;}orbitTimer=setTimeout(tick,160);};orbitTimer=setTimeout(tick,160);return true;}
 function dispose(reason='closed'){if(disposed)return;invalidate();disposed=true;root.remove();onClose(reason);}
 const hidden=()=>{if(document.hidden)invalidate('hidden');};
 document.addEventListener('visibilitychange',hidden);
 const end=dispose;dispose=function(reason){document.removeEventListener('visibilitychange',hidden);end(reason);};
 return {root,prepare,move,dispose,startOrbit,stopOrbit,get orbiting(){return orbiting;},get canvas(){return visible;},get scene(){return scene;},get state(){return root.dataset.state;}};
}
