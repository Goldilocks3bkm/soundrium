import {visualRecipe} from './scene-intent.mjs';
// Pure display scheduling. Never mutate world, graph, calibration, recipe or raw audio.
export const WORLD_LOD_VERSION='soundrium.world-lod.v1';
const finite=Number.isFinite, cmp=(a,b)=>a<b?-1:a>b?1:0;
const key=id=>JSON.stringify([typeof id,id]);
const materials=['forest','snow','crystal','shore'];
const pos=p=>Array.isArray(p)&&p.length===3&&p.every(finite);
function pigment(nodes){
 const sum={forest:0,snow:0,crystal:0,shore:0,neutral:0};
 for(const n of nodes){const w=visualRecipe(n)?.mosaic?.weights;
 if(w&&materials.every(k=>finite(w[k])&&w[k]>=0&&w[k]<=1)&&Math.abs(materials.reduce((s,k)=>s+w[k],0)-1)<1e-6){for(const k of materials)sum[k]+=w[k];}
 else sum.neutral++;}
 return Object.fromEntries(Object.entries(sum).map(([k,v])=>[k,v/nodes.length]));
}
/**
 * projectedById Map: entries {anchor:[x,y,z], x,y,depth,radius,visible:true, hemisphere?}
 * x/y/radius in CSS px; actual current 3D render anchors not PCA/similarity.
 * Renderer supplies frustum/occlusion eligibility; never group unavailable anchors.
 * prevDetail only supplies per-camera hysteresis, never persistent world state.
 */
export function planWorldLod(world,projectedById,{enabled=true,view='walk',pinIds=[],prevDetail=new Set(),enterPx=12,exitPx=9,cellPx=26,worldCell=6,depthRatio=1.5}={}){
 if(!Array.isArray(world?.nodes)||!(projectedById instanceof Map)||!(prevDetail instanceof Set)||![enterPx,exitPx,cellPx,worldCell,depthRatio].every(x=>finite(x)&&x>0)||exitPx>=enterPx||depthRatio<=1)throw new TypeError('invalid LOD inputs');
 const pins=new Set(pinIds),seen=new Set(),detail=[],small=[],offscreen=[],buckets=new Map();
 for(const n of world.nodes){
  if(!n||!['number','string'].includes(typeof n.id)||(typeof n.id==='number'&&!finite(n.id))||seen.has(n.id))throw new TypeError('invalid or duplicate id');
  seen.add(n.id);
  const p=projectedById.get(n.id);
  if(n.valid!==true||n.notComparable||(view!=='map'&&n.visualUnsupported)||!p||p.visible!==true||!pos(p.anchor)||![p.x,p.y,p.depth,p.radius].every(finite)||p.depth<=0||p.radius<0){offscreen.push(n.id);continue;}
  const rec={n,p};
  if(!enabled||view==='map'||pins.has(n.id)||p.radius>=(prevDetail.has(n.id)?exitPx:enterPx)){detail.push(rec);continue;}
  // No cross-domain/scale/zone/hemisphere aggregation, or projection-depth collapse.
  const b=JSON.stringify([WORLD_LOD_VERSION,n.comparisonDomain??null,n.scaleMs??1000,n.zone??null,p.hemisphere??null,p.anchor.map(v=>Math.floor(v/worldCell)),Math.floor(p.x/cellPx),Math.floor(p.y/cellPx),Math.floor(Math.log(p.depth)/Math.log(depthRatio))]);
  if(!buckets.has(b))buckets.set(b,[]);
  buckets.get(b).push(rec);
 }
 const groups=[];
 for(const [id,records] of buckets){
  records.sort((a,b)=>cmp(key(a.n.id),key(b.n.id)));
  if(records.length===1){small.push(records[0]);continue;}
  // Choose an actual medoid of SCREEN coordinates, never an invented new observation.
  const x=records.reduce((s,r)=>s+r.p.x,0)/records.length,y=records.reduce((s,r)=>s+r.p.y,0)/records.length;
  const rep=records.slice().sort((a,b)=>((a.p.x-x)**2+(a.p.y-y)**2)-((b.p.x-x)**2+(b.p.y-y)**2)||cmp(key(a.n.id),key(b.n.id)))[0];
  groups.push({kind:'display-group',groupId:id,representativeId:rep.n.id,anchor:rep.p.anchor.slice(),screen:[rep.p.x,rep.p.y],depth:rep.p.depth,count:records.length,
   memberIds:records.map(r=>r.n.id),zone:rep.n.zone,domain:rep.n.comparisonDomain??null,scaleMs:rep.n.scaleMs??1000,
   pigment:pigment(records.map(r=>r.n)),presentationOnly:true,meaning:'screen detail aggregate, not acoustic relation or sound source'});
 }
 const ids=a=>a.map(r=>r.n.id).sort((a,b)=>cmp(key(a),key(b)));
 groups.sort((a,b)=>cmp(a.groupId,b.groupId));
 return {version:WORLD_LOD_VERSION,detailIds:ids(detail),smallIds:ids(small),groups,hiddenIds:offscreen.sort((a,b)=>cmp(key(a),key(b))),
  stats:{total:world.nodes.length,visible:detail.length+small.length+groups.reduce((s,g)=>s+g.count,0),detail:detail.length,small:small.length,groups:groups.length,drawGlyphs:detail.length+small.length+groups.length}};
}
// No automatic source playback from a group. UI presents actual ID choices; selection can then pin.
export function lodChoices(world,group){
 if(group?.kind!=='display-group'||!Array.isArray(group.memberIds))return [];
 const byId=new Map(world.nodes.map(n=>[n.id,n]));
 return group.memberIds.flatMap(id=>{const n=byId.get(id);return n?[{id,sourceName:n.sourceName??null,start:n.start??null,end:n.end??null,scaleMs:n.scaleMs??1000}]:[];});
}
