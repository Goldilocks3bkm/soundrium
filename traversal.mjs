// Explicit navigation over authoritative confirmed texture edges; never adds
// an edge, evaluates a non-edge, changes recorded samples or plays audio.
export const TRAVERSAL_VERSION='soundrium.traversal.v1';
const finite=Number.isFinite,int=Number.isSafeInteger;
const hash=/^[a-f0-9]{64}$/;
const cmp=(a,b)=>String(a)<String(b)?-1:String(a)>String(b)?1:0;
const scaleOf=n=>n?.levelOnly===true?null:[50,250,1000].includes(n?.scaleMs)?n.scaleMs:n?.scaleMs==null&&finite(n?.start)&&finite(n?.end)&&Math.abs(n.end-n.start-1)<1e-8?1000:null;
const pair=(a,b)=>JSON.stringify(cmp(a,b)<=0?[a,b]:[b,a]);
const eligible=(n,s,hidden)=>n&&typeof n.id==='string'&&n.id&&n.valid===true&&n.notComparable===false&&[n.x,n.y,n.z].every(finite)&&scaleOf(n)===s&&typeof n.comparisonDomain==='string'&&n.comparisonDomain&&!hidden.has(n.sourceHash);
function domainInfo(world,domain){
 const rows=world.stats?.domains;
 const d=Array.isArray(rows)?rows.find(x=>x.domain===domain):null;
 const cal=d?.calibration??(world.calibration?.comparisonDomain===domain?world.calibration:null);
 if(!cal||cal.lens!==world.stats?.lens||cal.comparisonDomain!==domain||!finite(cal.threshold)||cal.threshold<0||cal.threshold>1)return null;
 const complete=d?.visible?.graphCompleteForComparablePairs===true||(!rows&&world.stats?.graphCompleteForComparablePairs===true);
 return {threshold:cal.threshold,referenceCount:cal.referenceCount??null,complete,metric:'Hellinger',lens:world.stats.lens};
}
function indexWorld(world,scale,hiddenSet){
 if(!world||!Array.isArray(world.nodes)||!Array.isArray(world.edges)||!['coarse','detail'].includes(world.stats?.lens)||world.stats?.oneSecondWorld===false&&world.stats?.physicalScaleMs!==scale)return null;
 const ids=new Set(),nodes=new Map(),adj=new Map(),edges=new Map(),badEdges=[];
 for(const n of world.nodes){if(typeof n?.id!=='string'||ids.has(n.id))throw Error('観測IDが重複または不正です。');ids.add(n.id);if(eligible(n,scale,hiddenSet)){nodes.set(n.id,n);adj.set(n.id,[]);}}
 const candidates=new Map();
 for(const e of world.edges){const a=nodes.get(e?.a),b=nodes.get(e?.b);if(!a||!b)continue;
  const k=pair(a.id,b.id);if(!candidates.has(k))candidates.set(k,[]);candidates.get(k).push(e);
 }
 for(const [k,list] of candidates){
  const e=list[0],a=nodes.get(e.a),b=nodes.get(e.b),cal=domainInfo(world,a.comparisonDomain);
  // Both directions must agree with the authoritative compiler's edge; zero
  // distance is eligible. Duplicate/conflicting witness is excluded.
  const ma=a.neighborDistances?.filter(x=>x.id===b.id),mb=b.neighborDistances?.filter(x=>x.id===a.id);
  const ok=list.length===1&&a.id!==b.id&&a.comparisonDomain===b.comparisonDomain&&!!a.numericOnly===!!b.numericOnly&&cal&&finite(e.d)&&e.d>=0&&e.d<=cal.threshold&&ma?.length===1&&mb?.length===1&&finite(ma[0].d)&&finite(mb[0].d)&&Math.abs(ma[0].d-e.d)<=1e-12&&Math.abs(mb[0].d-e.d)<=1e-12;
  if(!ok){badEdges.push({a:a.id,b:b.id,reason:'edge-witness-unconfirmed'});continue;}
  const edge={a:a.id,b:b.id,d:e.d,domain:a.comparisonDomain,lens:cal.lens,threshold:cal.threshold,metric:cal.metric};
  edges.set(k,edge);adj.get(a.id).push({id:b.id,d:e.d});adj.get(b.id).push({id:a.id,d:e.d});
 }
 for(const arr of adj.values())arr.sort((a,b)=>a.d-b.d||cmp(a.id,b.id));
 return {nodes,adj,edges,badEdges};
}
function routeEvidence(ix,path){
 const out=[];
 for(let i=1;i<path.length;i++){const e=ix.edges.get(pair(path[i-1],path[i]));if(!e)return null;
  out.push({...e,fromId:path[i-1],toId:path[i],step:i,relationKind:'confirmed texture edge',presentationOnly:false});
 }return out;
}
// Breadth by hop count; within the same depth, prefer smaller sum of
// measured edge lengths, then lexical path IDs. The sum is a route cost,
// NOT a direct distance or evidence of endpoint similarity.
function reach(ix,anchor,maxHops){
 const best=new Map([[anchor,{id:anchor,path:[anchor],hops:0,cost:0}]]);let layer=[best.get(anchor)];
 for(let h=1;h<=maxHops;h++){
  const next=new Map();
  for(const p of layer){for(const n of ix.adj.get(p.id)??[]){if(best.has(n.id))continue;
   const row={id:n.id,path:[...p.path,n.id],hops:h,cost:p.cost+n.d};
   const prior=next.get(n.id);if(!prior||row.cost<prior.cost||row.cost===prior.cost&&cmp(JSON.stringify(row.path),JSON.stringify(prior.path))<0)next.set(n.id,row);
  }}
  layer=[...next.values()];for(const x of layer)best.set(x.id,x);if(!layer.length)break;
 }
 return [...best.values()].filter(x=>x.hops>1).sort((a,b)=>a.hops-b.hops||a.cost-b.cost||cmp(a.id,b.id));
}
export function buildTraversalPlan(world,opts={}){
 const {activeScaleMs=1000,maxHops=3,maxPathLength=64,hiddenSourceHashes=[],path}=opts;
 if(![50,250,1000].includes(activeScaleMs)||!int(maxHops)||maxHops<1||maxHops>6||!int(maxPathLength)||maxPathLength<1||maxPathLength>256||!Array.isArray(path)||path.length<1||path.length>maxPathLength||path.some(x=>typeof x!=='string'||!x))throw TypeError('関係の道の設定が不正です。');
 const ix=indexWorld(world,activeScaleMs,new Set(hiddenSourceHashes)),base={version:TRAVERSAL_VERSION,path:path.slice(),activeScaleMs,lens:world?.stats?.lens??null,routeMeaning:'confirmed texture edge traversal; not geographic path, direct endpoint distance, or score'};
 const invalid=reason=>({...base,status:'unavailable',reason,currentId:path.at(-1),segments:[],direct:[],routes:[]});
 if(!ix)return invalid('not-original-texture-map');
 if(path.some(id=>!ix.nodes.has(id)))return invalid('path-anchor-unavailable');
 const origin=ix.nodes.get(path[0]),current=ix.nodes.get(path.at(-1)),cal=domainInfo(world,current.comparisonDomain);
 if(!cal)return invalid('threshold-unavailable');
 if(path.some(id=>ix.nodes.get(id).comparisonDomain!==origin.comparisonDomain))return invalid('mixed-domain-path');
 const segments=routeEvidence(ix,path);if(!segments)return invalid('path-edge-unavailable');
 const direct=(ix.adj.get(current.id)??[]).map(n=>({id:n.id,d:n.d,visited:path.includes(n.id),edge:ix.edges.get(pair(current.id,n.id))}));
 const routes=reach(ix,current.id,maxHops).map(x=>({...x,segments:routeEvidence(ix,x.path),endPointDistance:null}));
 return {...base,status:'ok',reason:null,currentId:current.id,domain:current.comparisonDomain,threshold:cal.threshold,metric:cal.metric,graphComplete:cal.complete,segments,direct,routes,
  stats:{directCount:direct.length,shortRouteCount:routes.length,eligibleVisibleSameDomain:[...ix.nodes.values()].filter(n=>n.comparisonDomain===current.comparisonDomain).length,unconfirmedEdgeWitnesses:ix.badEdges.length,screenOmissionChangesEvidence:false}};
}
export function extendTraversal(world,path,nextId,options={}){
 const plan=buildTraversalPlan(world,{...options,path});if(plan.status!=='ok'||!plan.direct.some(x=>x.id===nextId))throw Error('この音への確認済み関係がありません。');
 const next=[...path,nextId],checked=buildTraversalPlan(world,{...options,path:next});if(checked.status!=='ok')throw Error('経路を確認できません。');return next;
}
export function appendTraversalPath(world,path,targetId,options={}){
 const plan=buildTraversalPlan(world,{...options,path}),r=plan.routes.find(x=>x.id===targetId);
 if(plan.status!=='ok'||!r)throw Error('確認済み辺だけの短い道を確認できません。');
 const next=[...path,...r.path.slice(1)],checked=buildTraversalPlan(world,{...options,path:next});if(checked.status!=='ok')throw Error('経路を確認できません。');return next;
}
// Canonical interval verification. resolve must consult existing source
// ledger and availability; numeric-only/different source/range rejected.
export function traversalScoreAppend(score,world,path,{resolve,maxScore=720,...options}={}){
 if(!Array.isArray(score)||score.some(x=>typeof x!=='string')||!int(maxScore)||maxScore<1||typeof resolve!=='function'||score.length+path.length>maxScore)throw Error('譜面の追加条件を確認できません。');
 const plan=buildTraversalPlan(world,{...options,path});if(plan.status!=='ok')throw Error('関係の道を確認できません。');
 const byId=new Map(world.nodes.map(n=>[n.id,n]));
 for(const id of path){const n=byId.get(id),r=resolve(id),o=r?.node;
  if(n.numericOnly!==false||!hash.test(n.sourceHash??'')||!int(n.startFrame)||!int(n.endFrame)||n.startFrame<0||n.endFrame<=n.startFrame||!r||r.available!==true||o?.id!==id||o.numericOnly!==false||o.sourceHash!==n.sourceHash||o.startFrame!==n.startFrame||o.endFrame!==n.endFrame)throw Error('この道には元録音を確認できない音があります。');
 }
 return [...score,...path];
}
