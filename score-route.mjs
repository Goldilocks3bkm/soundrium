// Navigation overlay of an explicitly selected score. This module never
// generates audio, chooses musical material, changes score order, or adds a
// measured relation. All endpoints are supplied existing presentation anchors.
export const SCORE_ROUTE_VERSION='soundrium.score-route.v1';
const finite=Number.isFinite,int=Number.isSafeInteger;
const defaultPosition=n=>[n.x,n.y,n.z];
function point(p){if(!p)return null;const x=Array.isArray(p)||ArrayBuffer.isView(p)?Array.from(p):[p.x,p.y,p.z];return x.length===3&&x.every(finite)?x.map(v=>Object.is(v,-0)?0:v):null;}
function scaleOf(n){
 if(n.levelOnly===true)return null;
 if([50,250,1000,5000,30000].includes(n.scaleMs))return n.scaleMs;
 if(n.scaleMs==null&&finite(n.start)&&finite(n.end)&&Math.abs(n.end-n.start-1)<1e-8)return 1000;
 return null;
}
const samePos=(a,b)=>a.every((x,i)=>x===b[i]);
const priority=(x,active)=>active>=0?Math.abs(x-active):x;
function cap(rows,max,active,indexOf){
 const picked=rows.slice().sort((a,b)=>priority(indexOf(a),active)-priority(indexOf(b),active)||indexOf(a)-indexOf(b)).slice(0,max);
 return picked.sort((a,b)=>indexOf(a)-indexOf(b));
}
function cueReason(n,res,scoreId,scale,hidden,visible){
 if(!n||n.id!==scoreId)return 'missing-id';
 if(n.numericOnly===true||res.available!==true||typeof n.sourceHash!=='string'||!n.sourceHash||!int(n.startFrame)||!int(n.endFrame)||n.startFrame<0||n.endFrame<=n.startFrame)return 'source-unavailable';
 if(hidden.has(n.sourceHash)||(visible&&!visible.has(scoreId)))return 'hidden';
 if(scaleOf(n)!==scale)return n.levelOnly===true?'level-only-residual':'other-scale';
 if(n.notComparable===true||n.valid===false)return 'unmeasured-anchor';
 return null;
}
/**
 * resolve(id) returns a canonical {node, available:boolean}, where available
 * means the exact stored source interval is available (caller checks access
 * and source identity). Position lookup must return null for non-located
 * current observations; not a substitute for canonical interval validation.
 * For independent placement, caller can pass the active measured node merged
 * with canonical source interval fields. Screen clipping belongs to renderer.
 */
export function buildScoreRoutePlan(score,{resolve,positionOf=defaultPosition,activeScaleMs=1000,hiddenSourceHashes=[],visibleIds=null,activeIndex=-1,maxBadgeGroups=120,maxSegments=180}={}){
 if(!Array.isArray(score)||typeof resolve!=='function'||typeof positionOf!=='function'||
 ![50,250,1000,5000,30000].includes(activeScaleMs)||!int(activeIndex)||activeIndex< -1||
 !int(maxBadgeGroups)||maxBadgeGroups<0||!int(maxSegments)||maxSegments<0)throw new TypeError('Invalid score route options');
 const hidden=new Set(hiddenSourceHashes),visible=visibleIds===null?null:new Set(visibleIds),cues=[],groups=new Map(),segments=[],coincidentTransitions=[];
 // Same explicit ID may occur repeatedly. Resolve once for this snapshot;
 // preserve every individual ordinal, including unavailable cues.
 const memo=new Map();
 for(let i=0;i<score.length;i++){
  const id=score[i];
  if(typeof id!=='string'||!id)throw new TypeError('Score must be a sequence of explicit observation IDs');
  if(!memo.has(id))memo.set(id,resolve(id)??null);
  const res=memo.get(id),n=res?.node;
  let reason=cueReason(n,res,id,activeScaleMs,hidden,visible),position=null;
  if(!reason){position=point(positionOf(n));if(!position)reason='no-display-anchor';}
  const cue={id,index:i,order:i+1,sourceHash:n?.sourceHash??null,sourceName:n?.sourceName??null,
   start:n?.start??null,end:n?.end??null,startFrame:n?.startFrame??null,endFrame:n?.endFrame??null,
   scaleMs:n?scaleOf(n):null,status:reason??'located',position,active:i===activeIndex};
  cues.push(cue);
  if(reason)continue;
  let badge=groups.get(id);
  if(!badge){badge={id,position:position.slice(),sourceHash:cue.sourceHash,sourceName:cue.sourceName,scaleMs:cue.scaleMs,
   indices:[],orders:[],active:false};groups.set(id,badge);}
  badge.indices.push(i);badge.orders.push(i+1);badge.active ||= cue.active;
 }
 // Adjacent score entries only. A hidden/unavailable/other-scale cue breaks
 // the path; filtering first would forge an adjacency and is prohibited.
 for(let i=1;i<cues.length;i++){
  const a=cues[i-1],b=cues[i];if(a.status!=='located'||b.status!=='located')continue;
  const e={fromId:a.id,toId:b.id,fromIndex:i-1,toIndex:i,fromOrder:i,toOrder:i+1,
   from:a.position.slice(),to:b.position.slice(),active:a.active||b.active,
   presentationOnly:true,relationKind:'explicit score adjacency'};
  if(a.id===b.id||samePos(a.position,b.position))coincidentTransitions.push({...e,reason:a.id===b.id?'repeated-id':'coincident-display-anchors'});
  else segments.push(e);
 }
 const allBadges=Array.from(groups.values()).map(g=>({...g,count:g.orders.length,firstIndex:g.indices[0],
  label:g.orders.length===1?String(g.orders[0]):g.orders.length<=4?g.orders.join('·'):g.orders.slice(0,3).join('·')+'… ×'+g.orders.length,
  accessibleLabel:'譜面 '+g.orders.join('、')+'番、観測ID '+g.id,
  // When multiple occurrences share a badge, caller must offer their list.
  // It must not guess the starting index or auto-play on badge selection.
  choiceRequired:g.indices.length>1,preferredIndex:g.active?activeIndex:g.indices[0]}));
 const badges=cap(allBadges,maxBadgeGroups,activeIndex,g=>activeIndex>=0?g.indices.reduce((best,i)=>priority(i,activeIndex)<priority(best,activeIndex)?i:best,g.indices[0]):g.firstIndex);
 const visibleSegments=cap(segments,maxSegments,activeIndex,e=>e.active?activeIndex:e.toIndex);
 const counts={};for(const c of cues)counts[c.status]=(counts[c.status]??0)+1;
 return {version:SCORE_ROUTE_VERSION,activeScaleMs,activeIndex,activeCue:activeIndex>=0?cues[activeIndex]??null:null,
  cues,badges,segments:visibleSegments,coincidentTransitions,
  stats:{scoreLength:cues.length,locatedCues:counts.located??0,statusCounts:counts,badgeGroups:allBadges.length,
   renderedBadgeGroups:badges.length,omittedBadgeGroups:allBadges.length-badges.length,
   pathSegments:segments.length,renderedSegments:visibleSegments.length,omittedSegments:segments.length-visibleSegments.length,
   coincidentTransitions:coincidentTransitions.length},
  routeMeaning:'user-selected explicit score order; not acoustic graph, distance, physical path, or playback-generated event',
  style:'dashed presentation line; separate from measured acoustic relations'};
}
/** Accessible choices of explicit cue ordinals; no playback/action is invoked. */
export function scoreBadgeChoices(plan,id){
 const rows=plan?.cues?.filter(c=>c.id===id&&c.status==='located')??[];
 return rows.map(c=>({id:c.id,index:c.index,order:c.order,active:c.active,
   label:'譜面 '+c.order+'番',accessibleLabel:'譜面 '+c.order+'番、観測ID '+c.id}));
}
