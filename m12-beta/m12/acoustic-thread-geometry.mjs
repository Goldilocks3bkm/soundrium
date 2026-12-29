// Presentation-only confirmed-near witnesses, not routes or distances.
// A shared knot leaves both original owner IDs and positions exactly intact.
const F=Number.isFinite,cmp=(a,b)=>a<b?-1:a>b?1:0,add=(a,b)=>a.map((v,i)=>v+b[i]),scale=(a,t)=>a.map(v=>v*t),sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const n=Math.hypot(...a);return n>1e-10?scale(a,1/n):null;},clamp=x=>Math.max(-1,Math.min(1,x));
const TEAL=[.26,.76,.73],GOLD=[.94,.72,.37],near=(a,b)=>Math.hypot(...sub(a,b))<1e-8;
const axis=a=>norm(cross(a,Math.abs(a[1])<.9?[0,1,0]:[1,0,0]));
export const THREAD_VERSION='soundrium.m12.acoustic-thread.v1';
function threadAccumulator(layer,anchors,{selected=null,limit=48}={}){
 if(!Number.isSafeInteger(limit)||limit<0||limit>512)throw Error('thread display limit');
 const nodes=new Map(layer.nodes.map(n=>[n.id,n])),byAnchor=new Map(anchors.map(a=>[a.id,a])),priority=[],other=[];let eligible=0,invalid=0,selectedTotal=0,previousKey=null;
 const rank=(a,b)=>a.d-b.d||cmp(a.a,b.a)||cmp(a.b,b.b);
 // Keep only bounded nearest records (not a materialized new graph).
 function keep(list,e){if(!limit||(list.length===limit&&rank(e,list.at(-1))>=0))return;let i=list.findIndex(x=>rank(e,x)<0);if(i<0)i=list.length;if(i<limit)list.splice(i,0,e);if(list.length>limit)list.pop();}
 function consume(e){const a=nodes.get(e.a),b=nodes.get(e.b),av=byAnchor.get(e.a),bv=byAnchor.get(e.b);
  if(!a||!b||a.id===b.id||!a.comparable||!b.comparable||a.scaleSeconds!==layer.scaleSeconds||b.scaleSeconds!==layer.scaleSeconds||a.comparisonDomain!==b.comparisonDomain||!F(e.d)||e.d<0||!av||!bv){invalid++;return;}
  const x=e.a,y=e.b,key=x+'\u0000'+y;if(x>=y||key===previousKey){invalid++;return;}previousKey=key;eligible++;
  const active=x===selected||y===selected,list=active?priority:other;if(active)selectedTotal++;if(limit&&(list.length<limit||e.d<=list.at(-1).d))keep(list,{a:x,b:y,d:e.d,comparisonDomain:a.comparisonDomain,scaleSeconds:layer.scaleSeconds});
 }
 return {consume,result:()=>({eligible,invalid,selectedTotal,edges:[...priority,...other].slice(0,limit)})};
}
export function selectConfirmedThreads(layer,anchors,opts={}){const a=threadAccumulator(layer,anchors,opts);for(const e of layer.edges??[])a.consume(e);return a.result();}
export async function selectConfirmedThreadsAsync(layer,anchors,{isCurrent=()=>true,...opts}={}){
 const a=threadAccumulator(layer,anchors,opts),edges=layer.edges??[];
 for(let i=0;i<edges.length;i++){if(!isCurrent())return null;a.consume(edges[i]);if(i%2048===2047&&i+1<edges.length)await new Promise(r=>setTimeout(r,0));}
 return isCurrent()?a.result():null;
}
// An arc's length is editorial. At distinct endpoints keep their exact
// mesh positions; between them lift in the displayed surface frame.
function arc(a,b,dir,surface){
 const u=a.radial,v=b.radial,angle=Math.acos(clamp(dot(u,v))),k=Math.max(4,Math.min(12,Math.ceil(angle*5))),out=[a.position];
 const perp=norm(sub(v,scale(u,dot(u,v))))??axis(u);
 for(let i=1;i<k;i++){const t=i/k,r=norm(add(scale(u,Math.cos(angle*t)),scale(perp,Math.sin(angle*t))))??u,
  linear=(1-t)*Math.hypot(...a.position)+t*Math.hypot(...b.position),ground=surface?.(r)??linear,base=dir===1?Math.max(linear,ground):Math.min(linear,ground);
  out.push(scale(r,base+dir*(.22+.65*Math.sin(Math.PI*t))));
 }
 out.push(b.position);return out;
}
function flatArc(a,b,surface){
 const d=Math.hypot(...sub(a.position,b.position)),k=Math.max(4,Math.min(12,Math.ceil(d/6))),out=[a.position];
 for(let i=1;i<k;i++){const t=i/k,x=a.position[0]*(1-t)+b.position[0]*t,z=a.position[2]*(1-t)+b.position[2]*t,y=a.position[1]*(1-t)+b.position[1]*t;
  out.push([x,Math.max(y,surface?.([x,0,z])??y)+.22+.65*Math.sin(Math.PI*t),z]);}
 out.push(b.position);return out;
}
function loop(a,dir,sign){const u=a.radial,e=axis(u),n=norm(cross(u,e)),out=[a.position];for(let i=1;i<12;i++){const t=i/12*2*Math.PI;
 // Two opposed loops touch at the exact common anchor.
 out.push(add(a.position,add(scale(e,sign*.85*(1-Math.cos(t))),add(scale(n,.70*Math.sin(t)),scale(u,dir*.65*(1-Math.cos(t))/2)))));
 }out.push(a.position);return out;}
function strips(points,color,width,emit){
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],d=norm(sub(b,a));if(!d)continue;
  const e=axis(d),n=norm(cross(d,e));for(const q of [e,n]){const off=scale(q,width),p=add(a,off),r=sub(a,off),s=add(b,off),t=sub(b,off);emit(p,r,s,color);emit(r,t,s,color);}
 }
}
export function buildAcousticThreads(layer,anchors,{enabled=false,selected=null,mode='outside',triangleBudget=2600,limit=48,surface,emit=()=>{}}={}){
 if(!Number.isSafeInteger(triangleBudget)||triangleBudget<0||triangleBudget>32000)throw Error('thread triangle budget');
 const supplied=layer.threadPlan,chosen=enabled&&supplied?{...supplied,edges:selectConfirmedThreads({...layer,edges:supplied.edges},anchors,{selected,limit}).edges}:selectConfirmedThreads(layer,anchors,{selected,limit:enabled?limit:0}),byId=new Map(anchors.map(a=>[a.id,a])),dir=mode==='inside'?-1:1,records=[],knotGroups=new Map();let triangles=0,knots=0;
 for(const q of chosen.edges){const a=byId.get(q.a),b=byId.get(q.b),knot=near(a.position,b.position),active=q.a===selected||q.b===selected;
  const knotKey=knot?JSON.stringify(a.position):null,existing=knotKey?knotGroups.get(knotKey):null;
  if(existing){for(const id of [q.a,q.b])existing.ids.add(id);existing.edges++;records.push({...q,kind:'coincident-knot',endpoints:[a.position.slice(),b.position.slice()],paths:[],sharedKnot:knotKey});continue;}
  const paths=knot?[loop(a,dir,1),loop(b,dir,-1)]:[mode==='garden'?flatArc(a,b,surface):arc(a,b,dir,surface)],cost=paths.reduce((n,p)=>n+(p.length-1)*4,0);if(triangles+cost>triangleBudget)continue;
  for(let i=0;i<paths.length;i++)strips(paths[i],knot?(i===0?GOLD:TEAL):active?GOLD:TEAL,active?.075:.045,(a,b,c,color)=>{emit(a,b,c,color,q);triangles++;});
  if(knot){knots++;knotGroups.set(knotKey,{ids:new Set([q.a,q.b]),edges:1,position:a.position.slice()});}records.push({...q,kind:knot?'coincident-knot':'thread',endpoints:[a.position.slice(),b.position.slice()],paths});
 }
 return {version:THREAD_VERSION,enabled,eligible:chosen.eligible,invalid:chosen.invalid,selectedTotal:chosen.selectedTotal,shown:records.length,selectedShown:records.filter(q=>q.a===selected||q.b===selected).length,knots,knotGroups:[...knotGroups.values()].map(g=>({...g,ids:[...g.ids].sort(cmp)})),triangles,budget:triangleBudget,records,interpretation:'confirmed same-scale near witnesses only; editorial arc/loop length is not acoustic distance'};
}
