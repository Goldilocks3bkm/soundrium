// M8 review diagnostics. Read only; no geometry/appearance admission writes.
// Exact existing collision kernel is opt-in, never in ordinary render/plan.
import {createR2BuildIntersector} from './m7r2-conflict.mjs';
export const R2_REVIEW_DIAGNOSTICS_VERSION='soundrium.m7-r2.review-diagnostics.v1';
const cmp=(a,b)=>a<b?-1:a>b?1:0,F=Number.isFinite;
const limit=(n,d,max)=>Number.isSafeInteger(n)&&n>=0?Math.min(n,max):d;
function bounds(points){
 if(!Array.isArray(points)||!points.length)return null;
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const p of points){if(!Array.isArray(p)||p.length!==3||!p.every(F))return null;
  for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);}}
 return {lo,hi};
}
const meet=(a,b)=>a.lo.every((v,i)=>v<=b.hi[i]+1e-6&&b.lo[i]<=a.hi[i]+1e-6);
const keyed=c=>typeof c?.key==='string'&&typeof c?.ownerId==='string';
const shelfKind=k=>k==='alternating-layer-shelf'||k==='vertical-woven-wall';
/** Diagnostic only: static completed accepted regional solids against actual
 * accepted local shelf/wall transport components (including CPU-only native
 * root triangulation and indexed solids). Local legacy/glyph/sky objects and
 * transient poses are outside this gate. Unproved native mesh topology is
 * explicitly unproved; never an invented collision or clearance.
 * Pair count includes same-owner; stable ordered, bounded detailed tests. */
export function auditR2RegionalLocalContacts(plan,{maxDetailedPairs=128,maxBroadPairs=100000,maxWitnesses=32}={}){
 maxDetailedPairs=limit(maxDetailedPairs,128,1024);maxBroadPairs=limit(maxBroadPairs,100000,1000000);maxWitnesses=limit(maxWitnesses,32,256);
 const localOwners=new Set((plan?.localWitnesses??[]).filter(w=>w.acceptedStructures?.some(shelfKind)).map(w=>w.ownerId));
 const prepare=c=>({c,flat:bounds(c.vertices),sphere:bounds(c.sphereVertices)});
 const accepted=(plan?.components??[]).filter(c=>c.valid===true&&keyed(c)).slice().sort((a,b)=>cmp(a.key,b.key));
 const keys=new Map();for(const c of accepted)keys.set(c.key,(keys.get(c.key)??0)+1);
 const duplicateKeys=[...keys].filter(([,n])=>n>1).map(([k])=>k).sort(cmp);
 const regions=accepted.filter(c=>c.windowId&&keys.get(c.key)===1).map(prepare);
 const locals=accepted.filter(c=>!c.windowId&&localOwners.has(c.ownerId)&&keys.get(c.key)===1).map(prepare);
 const out={version:R2_REVIEW_DIAGNOSTICS_VERSION,readOnly:true,admissionChanged:false,scope:'completed accepted regional vs accepted local shelf/wall transport; flat and sphere',regions:regions.length,localComponents:locals.length,localOwners:localOwners.size,pairs:regions.length*locals.length,
  broadChecked:0,broadDisjoint:0,broadUnproved:0,detailedChecked:0,disjoint:0,contacts:0,unproved:0,deferred:0,notEnumerated:0,duplicateKeys,witnesses:[],witnessesOmitted:0};
 const engine=createR2BuildIntersector(),record=row=>{if(out.witnesses.length<maxWitnesses)out.witnesses.push(row);else out.witnessesOmitted++;};
 const contactOwners=new Set();
 outer:for(const r of regions)for(const l of locals){
  if(out.broadChecked>=maxBroadPairs)break outer;
  out.broadChecked++;
  const pair={regionalKey:r.c.key,regionalOwnerId:r.c.ownerId,localKey:l.c.key,localOwnerId:l.c.ownerId,sameOwner:r.c.ownerId===l.c.ownerId};
  if(!r.flat||!r.sphere||!l.flat||!l.sphere){out.broadUnproved++;out.unproved++;record({...pair,status:'unproved',reason:'missing-or-invalid-bounds'});continue;}
  if(!meet(r.flat,l.flat)&&!meet(r.sphere,l.sphere)){out.broadDisjoint++;out.disjoint++;continue;}
  if(out.detailedChecked>=maxDetailedPairs){out.deferred++;continue;}
  out.detailedChecked++;const hit=engine.intersect(r.c,l.c);
  if(!hit.conflict){out.disjoint++;continue;}
  if(!hit.modes?.length){out.unproved++;record({...pair,status:'unproved',reason:hit.witness?.reason??'unproved-geometry'});continue;}
  // Surface touch, intersection or containment-inconclusive per the exact
  // existing kernel. Do not claim these are always positive-volume overlap.
  out.contacts++;contactOwners.add(JSON.stringify([r.c.key,l.c.ownerId]));
  record({...pair,status:'contact-or-containment',modes:hit.modes.slice(),witness:hit.witness});
 }
 out.notEnumerated=out.pairs-out.broadChecked;out.contactRegionOwnerPairs=contactOwners.size;
 out.complete=out.deferred===0&&out.notEnumerated===0&&out.unproved===0&&!duplicateKeys.length;
 return out;
}
/** Read-only summary of *slots occupied by accepted vertical webs* (not
 * volume fraction, acoustic energy, or physical obstruction). A proved wall
 * spans its entire support gap in height; horizontal geometry is measured
 * separately by previous/current web span and observer adjacency coverage.
 * Missing witness does not become a zero or complete wall. */
export function summarizeR3WallGapCoverage(plan){
 const rows=[],witnesses=(plan?.localWitnesses??[]).slice().sort((a,b)=>cmp(a.ownerId,b.ownerId));
 for(const w of witnesses){
  if(!w.acceptedStructures?.includes('alternating-layer-shelf'))continue;
  const shelf=w.structures?.find(s=>s.kind==='alternating-layer-shelf'&&s.valid===true),gaps=shelf?.metrics?.gaps;
  const wall=w.structures?.find(s=>s.kind==='vertical-woven-wall'&&s.valid===true),transition=w.r3WallTransition;
  const row={ownerId:w.ownerId,status:transition?.status??'none',reason:transition?.reason??null,gapCount:null,wallGapCount:null,gapCoverageRatio:null,observerAdjacencyCoverage:null,meanHorizontalSpanRatio:null};
  if(!Array.isArray(gaps)||!gaps.length||!gaps.every(g=>F(g)&&g>0)||shelf.metrics.slotCount!==gaps.length+1){rows.push(row);continue;}
  row.gapCount=gaps.length;
  if(!w.acceptedStructures.includes('vertical-woven-wall')){
   // Geometry fallback only, not a measured zero for missing direction.
   if(transition?.status!=='complete'){row.wallGapCount=0;row.gapCoverageRatio=0;}rows.push(row);continue;
  }
  const walls=wall?.metrics?.walls,proof=transition?.actualProof;
  const caps=v=>Array.isArray(v)&&v.length===2&&v.every(k=>Number.isSafeInteger(k)&&k>0);
  if(transition?.status!=='complete'||proof?.valid!==true||!Array.isArray(walls)||!walls.length||!Array.isArray(proof.contacts)||walls.length>gaps.length||new Set(walls.map(m=>m.key)).size!==walls.length||proof.contacts.length!==walls.length||
  !walls.every(m=>proof.contacts.some(c=>c.key===m.key&&caps(c.vertices?.capTriangles)&&caps(c.sphereVertices?.capTriangles))&&F(m.coverage)&&m.coverage>=0&&m.coverage<=1&&F(m.oldSpan)&&m.oldSpan>0&&F(m.span)&&m.span>0)){
   rows.push(row);continue;
  }
  row.wallGapCount=walls.length;row.gapCoverageRatio=walls.length/gaps.length;
  row.observerAdjacencyCoverage=walls.reduce((s,m)=>s+m.coverage,0)/walls.length;
  row.meanHorizontalSpanRatio=walls.reduce((s,m)=>s+m.span/m.oldSpan,0)/walls.length;
  rows.push(row);
 }
 const known=rows.filter(r=>r.gapCoverageRatio!==null),gapCount=known.reduce((s,r)=>s+r.gapCount,0),wallGapCount=known.reduce((s,r)=>s+r.wallGapCount,0);
 const complete=known.filter(r=>r.status==='complete'),completeGaps=complete.reduce((s,r)=>s+r.gapCount,0),completeWalls=complete.reduce((s,r)=>s+r.wallGapCount,0);
 return {version:R2_REVIEW_DIAGNOSTICS_VERSION,readOnly:true,admissionChanged:false,scope:'accepted local structural slots, not area/volume saturation',owners:rows.length,knownOwners:known.length,unknownOwners:rows.length-known.length,
  gapCount,wallGapCount,gapCoverageRatio:gapCount?wallGapCount/gapCount:null,completeWallOwners:complete.length,completeWallGapCount:completeGaps,completeWallOccupiedGapCount:completeWalls,completeWallGapCoverageRatio:completeGaps?completeWalls/completeGaps:null,rows};
}
