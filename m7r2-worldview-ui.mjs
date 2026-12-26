// Display-only composition. All geometry and measured anchors are supplied by
// the active renderer's existing plans; this module neither creates records
// nor changes coordinates/camera/selection/time/persistence.
export const WORLDVIEW_LABELS=Object.freeze({figurative:'ソルの世界球',abstract:'抽象レイヤー',evidence:'音響可視化'});
export function worldviewState(mode='figurative',together=false){
 if(!Object.hasOwn(WORLDVIEW_LABELS,mode))throw new TypeError('unknown worldview');
 return {mode,together:!!together,structure:mode==='abstract',evidence:mode==='evidence'||!!together};
}
export function worldviewEvidence(nodes,edges,rows,selectedId,screenFor,limit=320){
 const observed=nodes.filter(n=>n.valid===true&&n.numericOnly===false&&!n.notComparable&&n.id!=null);
 const cmp=(a,b)=>a<b?-1:a>b?1:0,groupsBySource=new Map();
 const unknownSource=Symbol('unattributed'); // one fallback bucket, not a fabricated recording ID
 for(const n of observed){
  const key=typeof n.sourceHash==='string'&&n.sourceHash.length?n.sourceHash:unknownSource;
  if(!groupsBySource.has(key))groupsBySource.set(key,[]);
  groupsBySource.get(key).push(n);
 }
 // A fixed source order and owner order make both budgets deterministic even
 // when records arrive in another order. The selected real point is considered
 // first; it also consumes one of its own source's display slots.
 const groups=[...groupsBySource.entries()].sort(([a],[b])=>a===unknownSource?1:b===unknownSource?-1:cmp(a,b)).map(([source,ns])=>({
  source,ns:ns.sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId)||cmp(a.id,b.id)),cursor:0,visible:[],drawn:0
 }));
 const points=[],byId=new Map(),statuses=new Map();let inspected=0;const inspectionLimit=Math.max(limit,1200);
 for(const row of rows??[]){const list=statuses.get(row.ownerId)??[];if(typeof row.status==='string'&&row.status!=='accepted')list.push(row.status);statuses.set(row.ownerId,list);}
 function inspect(g,n){
  inspected++;const p=screenFor(n.id);if(!p||![p.x,p.y].every(Number.isFinite))return;
  g.visible.push({id:n.id,x:p.x,y:p.y,zone:n.zone,selected:n.id===selectedId,conditions:statuses.get(n.id)??[]});
 }
 const selectedGroup=groups.find(g=>g.ns[0]?.id===selectedId);
 if(limit>0&&selectedGroup){inspect(selectedGroup,selectedGroup.ns[0]);selectedGroup.cursor++;}
 // The largest equal visible quota required to fill the cap, accounting
 // for groups already exhausted with fewer points. As soon as all still
 // active groups meet it, further projection cannot change the chosen
 // prefix. This keeps the usual single-source case at its previous cost.
 function enoughVisible(){
  let remaining=limit,pending=groups.length;
  for(const g of groups.filter(g=>g.cursor>=g.ns.length).sort((a,b)=>a.visible.length-b.visible.length)){
   if(!pending||g.visible.length>=Math.ceil(remaining/pending))break;
   remaining-=g.visible.length;pending--;
  }
  const quota=pending?Math.ceil(remaining/pending):0;
  return groups.every(g=>g.cursor>=g.ns.length||g.visible.length>=quota);
 }
 // Scan in rounds so a large invisible source cannot consume the entire
 // inspection budget before the next (possibly visible) source is considered.
 if(limit>0)for(let more=true;more&&inspected<inspectionLimit&&!enoughVisible();){
  more=false;
  for(const g of groups){
   if(g.cursor>=g.ns.length||g.visible.length>=limit)continue;
   if(inspected>=inspectionLimit)break;
   inspect(g,g.ns[g.cursor++]);more=true;
  }
 }
 const append=(g,p)=>{points.push(p);byId.set(p.id,p);g.drawn++;};
 if(selectedGroup?.visible[0]?.selected&&limit>0)append(selectedGroup,selectedGroup.visible.shift());
 // The visible points already found are emitted in balanced rounds. A
 // priority-selected point counts toward its source's share (no double quota).
 for(let more=true;more&&points.length<limit;){
  more=false;
  const available=groups.filter(g=>g.visible.length),minDrawn=Math.min(...available.map(g=>g.drawn));
  const round=available.filter(g=>g.drawn===minDrawn);
  for(const g of round){
   if(points.length>=limit)break;
   append(g,g.visible.shift());more=true;
  }
 }
 const links=[];
 for(const e of edges??[]){if(!Number.isFinite(e.d)||e.a!==selectedId&&e.b!==selectedId)continue;const a=byId.get(e.a),b=byId.get(e.b);if(a&&b)links.push({a,b,d:e.d});if(links.length>=40)break;}
 return {points,links,total:observed.length,capped:inspected<observed.length||groups.some(g=>g.visible.length>0)};
}
// Every drawn abstract edge is an actual indexed triangle edge of a current
// visible component; clipped/behind-camera vertices omit their edge. No new
// morphology is synthesized. The cap is a display budget, not a data limit.
export function worldviewStructure(components,sphere,project,maxEdges=12000){
 const lines=[];let capped=false;
 for(const c of components??[]){
  const vertices=sphere?c.sphereVertices:c.vertices,screen=vertices.map(project),seen=new Set();
  for(let i=0;i<c.indices.length;i+=3)for(let j=0;j<3;j++){
   const a=c.indices[i+j],b=c.indices[i+(j+1)%3],key=a<b?a+':'+b:b+':'+a;
   if(seen.has(key))continue;seen.add(key);if(!screen[a]||!screen[b])continue;
   if(lines.length>=maxEdges){capped=true;return {lines,capped};}
   lines.push({a:screen[a],b:screen[b]});
  }
 }
 return {lines,capped};
}
export function drawWorldview(canvas,width,height,dpr,structure,evidence){
 const r=Math.min(2,Math.max(1,dpr||1)),w=Math.round(width*r),h=Math.round(height*r);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(r,0,0,r,0,0);ctx.clearRect(0,0,width,height);
 if(structure){
  ctx.strokeStyle='rgba(241,251,222,.88)';ctx.lineWidth=.9;ctx.beginPath();
  for(const e of structure.lines){ctx.moveTo(e.a.x,e.a.y);ctx.lineTo(e.b.x,e.b.y);}ctx.stroke();
 }
 if(evidence){
  ctx.strokeStyle='rgba(241,251,222,.9)';ctx.lineWidth=1.4;ctx.setLineDash([4,4]);ctx.beginPath();
  for(const e of evidence.links){ctx.moveTo(e.a.x,e.a.y);ctx.lineTo(e.b.x,e.b.y);}ctx.stroke();ctx.setLineDash([]);
  for(const p of evidence.points){
   ctx.fillStyle=p.zone==='sky'?'#bde5f1':p.zone==='horizon'?'#f4d790':'#d4f1bb';ctx.strokeStyle='#244b49';ctx.lineWidth=1.3;
   ctx.beginPath();ctx.arc(p.x,p.y,p.selected?5:3.2,0,Math.PI*2);ctx.fill();ctx.stroke();
   if(p.conditions.length){ctx.strokeStyle='#f4a960';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,7,0,Math.PI*2);ctx.stroke();}
  }
 }
}

// Match hit targets to the points actually drawn, not the solid's independent
// picking geometry. All overlapping candidate IDs are returned for explicit
// user disambiguation; the tolerance is CSS pixels, not acoustic distance.
export function worldviewEvidenceHits(points,x,y,radius=14){
 if(![x,y,radius].every(Number.isFinite)||radius<0)return [];
 const matches=[];
 for(const p of points??[]){
  if(typeof p?.id!=='string'||![p.x,p.y].every(Number.isFinite))continue;
  const d2=(p.x-x)**2+(p.y-y)**2;
  if(d2<=radius*radius)matches.push({id:p.id,d2});
 }
 matches.sort((a,b)=>a.d2-b.d2||(a.id<b.id?-1:a.id>b.id?1:0));
 return [...new Set(matches.map(m=>m.id))];
}
// A scene can move during the throttled overlay's preceding draw. Candidate
// positions are reconfirmed using exactly the same projection and visibility
// logic before allowing any ID to be selected. If any candidate has gone
// stale, do not silently choose a different overlapping identity or geometry.
export function worldviewConfirmedEvidenceHits(points,x,y,projectCurrent,radius=14,maxDrift=6){
 const ids=worldviewEvidenceHits(points,x,y,radius);
 if(!ids.length)return {ids:[],stale:false};
 const byId=new Map(points.map(p=>[p.id,p]));
 for(const id of ids){
  const before=byId.get(id),now=projectCurrent(id);
  if(!now||![now.x,now.y].every(Number.isFinite)||
      Math.hypot(now.x-before.x,now.y-before.y)>maxDrift||
      Math.hypot(now.x-x,now.y-y)>radius)return {ids:[],stale:true};
 }
 return {ids,stale:false};
}
export function worldviewFrameMatches(frame,current){
 return !!frame&&current?.state?.evidence===true&&!current.quiet&&!current.hidden&&
  frame.world===current.world&&frame.view===current.view&&frame.sphereMode===current.sphereMode&&
  frame.state===current.state&&frame.width===current.width&&frame.height===current.height;
}
