// R2a F7: regional presentation only. Compare actual closed triangle solids,
// in both displayed coordinate systems; never mutate the input/observations.
export const R2_CONFLICT_VERSION='m7r2-a-conflict-v1';
const EPS=1e-6, AXIS_EPS=1e-14, VOLUME_EPS=1e-12, ANGLE_EPS=1e-5;
const sub=(a,b)=>a.map((v,k)=>v-b[k]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(...a);
const finite=Number.isFinite;
const str=v=>typeof v==='string'&&v.length>0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const aabb=points=>{const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const p of points)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}return {lo,hi};};
const union=boxes=>aabb(boxes.flatMap(b=>[b.lo,b.hi]));
const overlaps=(a,b)=>a.lo.every((v,k)=>v<=b.hi[k]+EPS&&b.lo[k]<=a.hi[k]+EPS);
const contains=(b,p)=>b.lo.every((v,k)=>v<=p[k]+EPS&&p[k]<=b.hi[k]+EPS);
const tri=(ids,vertices)=>{const p=ids.map(i=>vertices[i]),e=p.map((x,k)=>sub(p[(k+1)%3],x));return {ids,p,e,n:cross(e[0],e[1]),box:aabb(p)};};
// Triangle hierarchy, with deterministic median splits. Bounds are expanded
// by EPS only at query time. No topology or rendering indices are reordered.
function tree(faces){
 const box=union(faces.map(f=>f.box));if(faces.length<=4)return {box,faces};
 const axes=[0,1,2].sort((a,b)=>(box.hi[b]-box.lo[b])-(box.hi[a]-box.lo[a])||a-b),axis=axes[0];
 const sorted=faces.slice().sort((a,b)=>((a.box.lo[axis]+a.box.hi[axis])-(b.box.lo[axis]+b.box.hi[axis])));
 const mid=sorted.length>>1;return {box,left:tree(sorted.slice(0,mid)),right:tree(sorted.slice(mid))};
}
function prepareMode(vertices,indices,ends){
 if(!Array.isArray(vertices)||!Array.isArray(indices)||!Array.isArray(ends)||!ends.length||ends.at(-1)!==indices.length||!vertices.length||!vertices.every(p=>Array.isArray(p)&&p.length===3&&p.every(finite)))return null;
 let start=0;const solids=[];
 for(const end of ends){
  if(!Number.isInteger(end)||end<=start||end%3)return null;
  const faces=[],edges=new Map(),adj=[],origin=vertices[indices[start]];
  if(!origin)return null;
  let volume=0,volumeScale=0;
  for(let i=start;i<end;i+=3){
   const ids=indices.slice(i,i+3);if(ids.length!==3||ids.some(j=>!Number.isInteger(j)||j<0||j>=vertices.length)||new Set(ids).size!==3)return null;
   const f=tri(ids,vertices),n=len(f.n);if(!finite(n)||n<=AXIS_EPS)return null;
   const q=dot(sub(f.p[0],origin),cross(sub(f.p[1],origin),sub(f.p[2],origin)))/6;
   volume+=q;volumeScale+=Math.abs(q);
   const ix=faces.length;faces.push(f);adj.push([]);
   for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],key=a<b?a+':'+b:b+':'+a,dir=a<b?1:-1,r=edges.get(key);if(r){if(r.other!==undefined||r.dir===dir)return null;r.other=ix;adj[r.ix].push(ix);adj[ix].push(r.ix);}else edges.set(key,{ix,dir});}
  }
  if(!finite(volume)||Math.abs(volume)<=Math.max(VOLUME_EPS,volumeScale*1e-12)||[...edges.values()].some(r=>r.other===undefined))return null;
  // Per-solid must be a single connected closed manifold. Multiple closed
  // solids belong in separate spans, not one mixed winding-number surface.
  const seen=new Set([0]),queue=[0];for(let i=0;i<queue.length;i++)for(const j of adj[queue[i]])if(!seen.has(j)){seen.add(j);queue.push(j);}
  if(seen.size!==faces.length)return null;
  const bvh=tree(faces);solids.push({faces,box:bvh.box,bvh,point:faces[0].p[0]});start=end;
 }
 return {solids,box:union(solids.map(s=>s.box))};
}
// Standard separating axes for 3-D triangles + in-plane edge normals for
// coplanar triangles. Any proven separating interval is sufficient. Small
// axes skipped; touching, numerically ambiguous => no separation (conflict).
function triangleSeparate(a,b){
 const axes=[a.n,b.n,...a.e.flatMap(e=>b.e.map(f=>cross(e,f))),...a.e.map(e=>cross(a.n,e)),...b.e.map(e=>cross(b.n,e))];
 const origin=a.p[0],ap=a.p.map(p=>sub(p,origin)),bp=b.p.map(p=>sub(p,origin));
 for(const axis of axes){
  const l=len(axis);if(!finite(l)||l<=AXIS_EPS)continue;
  const d=axis.map(v=>v/l),x=ap.map(p=>dot(d,p)),y=bp.map(p=>dot(d,p));
  if(Math.max(...x)<Math.min(...y)-EPS||Math.max(...y)<Math.min(...x)-EPS)return true;
 }return false;
}
function surfacesMeet(a,b,stats){
 stats.bvhPairs++;if(!overlaps(a.box,b.box))return false;
 if(a.faces&&b.faces){
  for(const x of a.faces)for(const y of b.faces){stats.triangleBounds++;if(!overlaps(x.box,y.box))continue;stats.triangleSAT++;if(!triangleSeparate(x,y))return true;}return false;
 }
 if(a.faces)return surfacesMeet(a,b.left,stats)||surfacesMeet(a,b.right,stats);
 if(b.faces)return surfacesMeet(a.left,b,stats)||surfacesMeet(a.right,b,stats);
 return surfacesMeet(a.left,b.left,stats)||surfacesMeet(a.left,b.right,stats)||surfacesMeet(a.right,b.left,stats)||surfacesMeet(a.right,b.right,stats);
}
// Solid-angle winding handles containment without arbitrary rays or edge-hit
// degeneracy. Connected + closed + oriented surfaces are validated above.
// Only a sum near 0 proves exterior; inside or inconclusive is a conflict.
function exteriorPoint(p,s,stats){
 if(!contains(s.box,p))return true;
 stats.containmentTests++;
 let sum=0,correction=0;
 for(const f of s.faces){
  const [a,b,c]=f.p.map(q=>sub(q,p)),la=len(a),lb=len(b),lc=len(c);
  if(Math.min(la,lb,lc)<=EPS)return false;
  const numerator=dot(a,cross(b,c)),denominator=la*lb*lc+dot(a,b)*lc+dot(b,c)*la+dot(c,a)*lb;
  if(!finite(numerator)||!finite(denominator)||Math.abs(numerator)+Math.abs(denominator)<=1e-24)return false;
  const angle=2*Math.atan2(numerator,denominator),y=angle-correction,next=sum+y;
  correction=(next-sum)-y;sum=next;
 }
 return finite(sum)&&Math.abs(sum)<=ANGLE_EPS;
}
function modeConflict(a,b,stats){
 if(!overlaps(a.box,b.box))return null;
 for(let i=0;i<a.solids.length;i++)for(let j=0;j<b.solids.length;j++){
  const x=a.solids[i],y=b.solids[j];stats.solidBounds++;
  if(!overlaps(x.box,y.box))continue;
  if(surfacesMeet(x.bvh,y.bvh,stats))return {reason:'surface-touch-or-intersection',solidA:i,solidB:j};
  if(!exteriorPoint(x.point,y,stats)||!exteriorPoint(y.point,x,stats))return {reason:'containment-or-inconclusive',solidA:i,solidB:j};
 }return null;
}
const freshStats=()=>({candidatePairs:0,modeChecks:0,solidBounds:0,bvhPairs:0,triangleBounds:0,triangleSAT:0,containmentTests:0});
function compare(a,b,stats){
 stats.candidatePairs++;const modes=[],witness={};
 for(const m of ['flat','sphere']){stats.modeChecks++;const result=modeConflict(a[m],b[m],stats);if(result){modes.push(m);witness[m]=result;}}
 return {conflict:!!modes.length,modes,witness};
}
function geometry(c){
 if(c.vertices?.length!==c.sphereVertices?.length)return null;
 const flat=prepareMode(c.vertices,c.indices,c.solidEnds),sphere=prepareMode(c.sphereVertices,c.indices,c.solidEnds);
 return flat&&sphere?{flat,sphere}:null;
}
function intersectPrepared(a,b,prepare){
 const x=prepare(a),y=prepare(b),stats=freshStats();
 return x&&y?{...compare(x,y,stats),stats}:{conflict:true,modes:[],witness:{reason:'unproved-geometry'},stats};
}
export function intersectR2Components(a,b){return intersectPrepared(a,b,geometry);}
const idrow=c=>({key:typeof c?.key==='string'?c.key:null,ownerId:typeof c?.ownerId==='string'?c.ownerId:null,windowId:typeof c?.windowId==='string'?c.windowId:null});
function failure(c){
 const bad=v=>v===false||v?.valid===false;
 if(bad(c?.height)||bad(c?.heightBudget)||c?.heightValid===false||c?.reason?.includes?.('height'))return 'height-exceeded';
 if(bad(c?.support)||bad(c?.floor)||c?.supportValid===false||c?.reason?.includes?.('support')||c?.reason?.includes?.('floor'))return 'unsupported';
 if(c?.valid!==true||bad(c?.sphere)||bad(c?.flatContacts)||bad(c?.sphereContacts))return c?.reason??'unproved-component';
 return null;
}
function distances(c){return c?.centerline?.distances??c?.motion?.distances??c?.motion?.adjacentDetail?.distances??c?.distances;}
/** Deterministic priority selection: Σ of four measured distances descending;
 * stable code-unit key order for ties. Hidden is a reversible presentation
 * status, NOT a claimed acoustic distance, deletion or observation priority.
 * Both geometry modes must be nonconflicting; same-owner different windows
 * are also compared. Within each candidate, own approved contacts are left
 * untouched. */
function selectPrepared(candidates,prepare){
 if(!Array.isArray(candidates))throw new TypeError('R2 regional candidates must be an array');
 const prepared=[],rejected=[],hidden=[],accepted=[],winners=[],stats=freshStats(),keys=new Map();
 const reject=(c,reason)=>rejected.push({...idrow(c),reason,blockingKeys:[]});
 for(const c of candidates)if(str(c?.key))keys.set(c.key,(keys.get(c.key)??0)+1);
 for(const c of candidates){
  const bad=failure(c);if(bad){reject(c,bad);continue;}
  if(!str(c?.key)||!str(c?.ownerId)||!str(c?.windowId)){reject(c,'invalid-component-identity');continue;}
  if(keys.get(c.key)>1){reject(c,'duplicate-key');continue;}
  const d=distances(c);if(!Array.isArray(d)||d.length!==4||!d.every(v=>finite(v)&&v>=0&&v<=1)){reject(c,'invalid-motion-distances');continue;}
  const g=prepare(c);if(!g){reject(c,'unproved-geometry');continue;}
  prepared.push({c,g,distanceSum:d.reduce((s,v)=>s+v,0)});
 }
 prepared.sort((a,b)=>b.distanceSum-a.distanceSum||cmp(a.c.key,b.c.key));
 for(const item of prepared){
  const conflicts=[];
  // Compare ALL previously selected winners: keep every proven blocking key,
  // not only the first. Hidden candidates cannot block later ones.
  for(const w of winners){const r=compare(item.g,w.g,stats);if(r.conflict)conflicts.push({key:w.c.key,modes:r.modes,witness:r.witness});}
  conflicts.sort((a,b)=>cmp(a.key,b.key));
  if(conflicts.length)hidden.push({...idrow(item.c),reason:'regional-geometry-conflict',distanceSum:item.distanceSum,blockingKeys:conflicts.map(r=>r.key),conflicts});
  else winners.push(item);
 }
 accepted.push(...winners.map(w=>w.c).sort((a,b)=>cmp(a.key,b.key)));
 hidden.sort((a,b)=>cmp(a.key,b.key));
 const compareRows=(a,b)=>cmp(a.key??'',b.key??'')||cmp(a.ownerId??'',b.ownerId??'')||cmp(a.windowId??'',b.windowId??'')||cmp(a.reason,b.reason);
 rejected.sort(compareRows);
 return {version:R2_CONFLICT_VERSION,accepted,components:accepted,hidden,rejected,stats:{...stats,requested:candidates.length,eligible:prepared.length,accepted:accepted.length,hidden:hidden.length,rejected:rejected.length,heightExceeded:rejected.filter(r=>r.reason==='height-exceeded').length,unsupported:rejected.filter(r=>r.reason==='unsupported').length}};
}

export function selectR2RegionalComponents(candidates){return selectPrepared(candidates,geometry);}
// One build only; caller owns the closure. Geometry is immutable within the
// construction pass, and no cache survives into a future world/terrain build.
// Standalone public probes remain uncached and validate inputs independently.
export function createR2BuildIntersector(){
 const cache=new WeakMap();let requests=0,prepared=0;
 const prepare=c=>{requests++;if(!c||typeof c!=='object')return null;
  if(cache.has(c))return cache.get(c);const g=geometry(c);cache.set(c,g);prepared++;return g;};
 return Object.freeze({select:c=>selectPrepared(c,prepare),intersect:(a,b)=>intersectPrepared(a,b,prepare),stats:()=>({requests,prepared,cacheHits:requests-prepared})});
}
