// Navigation-only grouping. No coordinates, observations, source data, graph
// edges, calibration or distances are modified or inferred.
export const CLUSTER_VERSION='soundrium.projection-clusters.v1';
const finite=Number.isFinite;
const idKey=id=>JSON.stringify([typeof id,id]);
const byText=(a,b)=>a<b?-1:a>b?1:0;
const cmp=(a,b)=>byText(idKey(a.id),idKey(b.id));
const defaultPos=n=>[n.x,n.y,n.z];
function coords(p,d){
 if(p==null)return null;
 const a=Array.isArray(p)||ArrayBuffer.isView(p)?Array.from(p):d===2?[p.x,p.y]:[p.x,p.y,p.z];
 if(a.length<d||!a.slice(0,d).every(finite))return null;
 // -0/+0 are the same mathematical coordinate; no epsilon rounding.
 return a.slice(0,d).map(v=>Object.is(v,-0)?0:v);
}
function member(n){
 return {id:n.id,sourceHash:n.sourceHash??null,sourceName:n.sourceName??null,
  start:n.start??null,end:n.end??null,startFrame:n.startFrame??null,endFrame:n.endFrame??null,
  comparisonDomain:n.comparisonDomain??null,scaleMs:n.scaleMs??null,zone:n.zone??null,
  displayClamped:n.displayClamped===true};
}
/**
 * mode exact: equal supplied mathematical 3D coordinates. Use default x/y/z
 * for projection overlap, or a supplied rendered anchor (e.g. globe-space).
 * mode screen-cell: group by fixed [i*cellPx,(i+1)*cellPx) CSS pixel cells,
 * using positionOf(node) projected to the current screen. This is view-only:
 * nearby points straddling a cell can remain separate and two in a cell do
 * not necessarily occlude; no transitive chaining or near-distance claim.
 *
 * positionOf can return [x,y,z], {x,y,z}, or null (offscreen/unavailable).
 * For 2D callers, projection/frustum/occlusion policy belongs to renderer:
 * return null for points that must not be grouped.
 */
export function clusterProjectedNodes(nodes,{positionOf=defaultPos,mode='exact',cellPx=24,hiddenSourceHashes=[],visibleIds=null}={}){
 if(!Array.isArray(nodes)||typeof positionOf!=='function'||!['exact','screen-cell'].includes(mode))throw new TypeError('Invalid cluster options');
 if(mode==='screen-cell'&&(!finite(cellPx)||cellPx<=0))throw new RangeError('screen cell must be positive finite CSS pixels');
 const hidden=new Set(hiddenSourceHashes),visible=visibleIds===null?null:new Set(visibleIds);
 const dim=mode==='exact'?3:2,seen=new Set(),map=new Map(),skipped=[];
 const records=[];
 for(const n of nodes){
  const id=n?.id;
  if((typeof id!=='string'&&!(typeof id==='number'&&finite(id)))||seen.has(id))throw new TypeError('Missing or duplicate observation ID');
  seen.add(id);
  if(n.notComparable||n.valid===false){skipped.push({id,reason:'no measured projection'});continue;}
  if(hidden.has(n.sourceHash)||(visible&&!visible.has(id))){skipped.push({id,reason:'hidden'});continue;}
  const p=coords(positionOf(n),dim);
  if(!p){skipped.push({id,reason:'position unavailable or outside view'});continue;}
  const bucket=mode==='exact'?p:p.map(v=>Math.floor(v/cellPx));
  // Key includes space type, cell size (where applicable), and exact numeric
  // tuple; IDs remain immutable and group order is independent of traversal.
  const groupId=JSON.stringify([CLUSTER_VERSION,mode,mode==='screen-cell'?cellPx:null,bucket]);
  let g=map.get(groupId);
  if(!g){g={id:groupId,mode,coordinate:mode==='exact'?bucket.slice():null,
    cell:mode==='screen-cell'?{i:bucket[0],j:bucket[1],cssPx:cellPx}:null,records:[]};map.set(groupId,g);}
  g.records.push({node:member(n),position:p});records.push({id,groupId});
 }
 const groups=Array.from(map.values()).map(g=>{
  const items=g.records.sort((a,b)=>cmp(a.node,b.node)).map(r=>({...r.node,presentationPosition:r.position}));
  const {records,...base}=g;
  return {...base,count:items.length,memberIds:items.map(x=>x.id),members:items,
    presentationOnly:true,interpretation:mode==='exact'?'same supplied display coordinate; not acoustic equivalence':'same screen cell; not acoustic or 3D equivalence'};
 }).sort((a,b)=>byText(a.id,b.id));
 records.sort(cmp);skipped.sort(cmp);
 return {version:CLUSTER_VERSION,mode,groups,overlapping:groups.filter(g=>g.count>1),assignments:records,skipped,
  groupCount:groups.length,observationCount:records.length,overlapGroupCount:groups.filter(g=>g.count>1).length,
  overlappingObservationCount:groups.reduce((n,g)=>n+(g.count>1?g.count:0),0),
  relationKind:'navigation-only, no added or changed acoustic relation'};
}
export function clusterFor(result,id){
 if(!result||!Array.isArray(result.assignments)||!Array.isArray(result.groups))return null;
 const a=result.assignments.find(x=>x.id===id);
 return a?result.groups.find(g=>g.id===a.groupId)??null:null;
}
/** Pure accessible chooser rows; target IDs are original observations. The
 * view is free to create normal buttons from these rows. No point is chosen
 * merely because it shares a coordinate with a selected observation.
 */
export function clusterChoices(group,{selectedId=null}={}){
 if(!group||!Array.isArray(group.members))return [];
 return group.members.map((m,i)=>{
  const src=m.sourceName??m.sourceHash??'元記録不明';
  const validTime=finite(m.start)&&finite(m.end);
  const interval=validTime?`${m.start.toFixed(3)}–${m.end.toFixed(3)}秒`:'支持時刻不明';
  const scale=finite(m.scaleMs)?`・${m.scaleMs}ms`:'';
  return {id:m.id,selected:m.id===selectedId,index:i+1,count:group.members.length,
    label:`${i+1}/${group.members.length} · ${src} · ${interval}${scale}`,
    accessibleLabel:`重なり表示 ${i+1}件目、全${group.members.length}件、${src}、${interval}${scale}、観測ID ${m.id}`};
 });
}
