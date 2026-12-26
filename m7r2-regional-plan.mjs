// R2a detached region-only build: old X3, X5, and R1 modules remain separate.
// New sheets use the same original aligned five-second witnesses. No change
// to measured rows, terrain, walking, IDs, edges, or selection coordinates.
import {sheetCenterline,M7_SHEETS_VERSION,M7_SHEETS_RULES} from './m7-terrain-sheets-plan.mjs';
import {X5_REGION_VERSION,planM7X5Rim,planM7X5Shelf} from './m7-x5-region-plan.mjs';
import {buildM7X5RenderPlan} from './m7-x5-render-plan.mjs';
import {buildR2PlateAssembly,auditR2AssemblyContacts} from './m7r2-plate-geometry.mjs';
import {certifyR2Floor,R2_FLOOR_RULES} from './m7r2-floor.mjs';
import {createR2BuildIntersector} from './m7r2-conflict.mjs';
import {planM7R2CRim,planM7R2CShelf} from './m7r2-draped-region.mjs';
import {summarizeM7R2StructureCounts} from './m7r2-counts.mjs';
export const M7_R2A_REGIONAL_VERSION='soundrium.m7-r2a-regional.v1';
export const M7_R2A_REGIONAL_RULES=Object.freeze({plates:5,joints:4,sheetMaxTriangles:144,totalMaxTriangles:304});
const R=M7_R2A_REGIONAL_RULES,cmp=(a,b)=>a<b?-1:a>b?1:0,finite=Number.isFinite;
const statusOf=reason=>reason==='below-active-step-floor'?'low-direction-variation':/height|lift|radial|radius-budget|pedestal|base.*cap/i.test(reason??'')?'height-exceeded':/support|guard|datum|floor.*unavailable|incomplete|domain|foreign|missing|undefined|gap|conflicted/i.test(reason??'')?'support-unavailable':'unproved';
function fail(w,reason,extra={}){
 return {valid:false,version:M7_R2A_REGIONAL_VERSION,ownerId:w?.ownerId??null,windowId:w?.windowId??null,
 key:w?.ownerId&&w?.windowId?[w.ownerId,w.windowId,M7_R2A_REGIONAL_VERSION].join('|'):null,
 reason,status:statusOf(reason),structure:'layered-strata',viewLayer:'acoustic-evidence',...extra};
}
// Rejected geometry has no complete clearance certificate. Keep only bounded,
// finite fields that the failed gate actually computed, never a fabricated
// successful clearance or raw geometry/audio. Missing values remain absent.
function floorFailureProof(f){
 const finiteFields=(row,keys)=>Object.fromEntries(keys.filter(k=>finite(row?.[k])).map(k=>[k,row[k]]));
 const reason=x=>typeof x?.reason==='string'?x.reason:null;
 const out={reason:reason(f),...finiteFields(f,['lift','baseHeight','footprintMin','heightRise','triangleCount','triangleLimit','min','coverage','faceArea','pairs','candidates'])};
 if(f?.reason==='floor-height-cap'){out.pedestalLimit=R2_FLOOR_RULES.pedestalCap;out.heightRiseLimit=M7_SHEETS_RULES.maxHeightRise;}
 if(f?.support)out.support={reason:reason(f.support),...finiteFields(f.support,['ownerRadius','minSupport','maxGuard','minHeight','triangles'])};
 if(f?.sphere)out.sphere={reason:reason(f.sphere),...finiteFields(f.sphere,['minRadial','maxR'])};
 if(f?.flat)out.flat={reason:reason(f.flat),...finiteFields(f.flat,['min','max','groundMin','groundMax','pairs','coverage','faceArea'])};
 if(['gpu','cpu','cpu-alt'].includes(f?.mode))out.mode=f.mode;
 return out;
}
function colorsFor(w){return {h:w.color.h,s:w.longColor?.saturation??w.color.s,l:w.color.l,conditional:w.longColor??null,surface:w.surface??null};}
export function planM7R2ASheet(owner,w,terrain){
 if(!owner||w?.ownerId!==owner.id)return fail(w,'foreign-owner');
 const base=sheetCenterline(w.motion);if(!base)return fail(w,'undefined-or-unavailable-five-second-witness');
 const centerline={...base,distances:w.motion.distances.slice()};
 const assembly=buildR2PlateAssembly(centerline,owner,0);
 if(!assembly?.valid)return fail(w,assembly?.reason??'unproved-plate-assembly');
 const floor=certifyR2Floor(owner,terrain,assembly);
 if(!floor?.valid)return fail(w,floor?.reason??'floor-support-unavailable',{clearance:null,failureProof:floorFailureProof(floor)});
 const {vertices,sphereVertices,indices,faceKinds,solidEnds,solids,base:pedestal,clearance,support,sphere}=floor;
 if(!Array.isArray(vertices)||!Array.isArray(sphereVertices)||vertices.length!==sphereVertices.length||!Array.isArray(indices)||indices.length%3||indices.length/3>R.sheetMaxTriangles||faceKinds?.length!==indices.length/3||solidEnds?.at(-1)!==indices.length)return fail(w,'plate-geometry-budget-or-unavailable');
 const flatContacts=auditR2AssemblyContacts(solids,{sphere:false,base:pedestal});
 const sphereContacts=auditR2AssemblyContacts(solids,{sphere:true,base:pedestal});
 if(!(flatContacts?.valid&&sphereContacts?.valid))return fail(w,'assembled-plate-contact-unproved',{flatContacts,sphereContacts});
 const ys=vertices.map(v=>v[1]),delta=Math.max(...ys)-Math.min(...ys);
 if(!finite(delta)||delta>M7_SHEETS_RULES.maxHeightRise+1e-6)return fail(w,'sheet-height-budget',{clearance});
 return {valid:true,version:M7_R2A_REGIONAL_VERSION,ownerId:owner.id,windowId:w.windowId,key:[owner.id,w.windowId,M7_R2A_REGIONAL_VERSION].join('|'),
 source:w.source,centerline,localIntervals:assembly.localIntervals,vertices,sphereVertices,indices,faceKinds:faceKinds.map(k=>k==='upper'?'panel-top':k==='lower'?'panel-bottom':k==='side'?'panel-edge':k),solidEnds,
 colors:colorsFor(w),support,sphere,flatContacts,sphereContacts,clearance,viewLayer:'abstract',evidenceLayer:'acoustic-evidence',
 role:'x5-r2a-strata',geometryKind:centerline.angles[0]<45&&centerline.angles.at(-1)>=70?'strata-tower':'layered-strata',
 selectable:false,walkable:false,status:'accepted',reason:null,stats:{triangles:indices.length/3,boards:R.plates,stitches:R.joints}};
}
export function buildM7R2ARegionalPlan(world,terrain,{rimPlan=planM7X5Rim,shelfPlan=planM7X5Shelf}={}){
 const source=world?.m7SheetWitnesses;
 if(source?.version!==M7_SHEETS_VERSION)return {version:M7_R2A_REGIONAL_VERSION,components:[],evidence:[],rejected:[],stats:{requested:0,accepted:0,hidden:0,heightExceeded:0,supportUnavailable:0,lowDirectionVariation:0,unproved:0,regionalExtras:0}};
 const nodes=new Map(world.nodes.map(n=>[n.id,n])),lens=world.stats?.lens??'detail';
 const proposed=source.witnesses.map(w=>planM7R2ASheet(nodes.get(w.ownerId),w,terrain));
 const valid=proposed.filter(c=>c.valid),invalid=proposed.filter(c=>!c.valid);
 const intersector=createR2BuildIntersector(),result=intersector.select(valid);
 const accepted=result.accepted??result.components;
 const candidateByKey=new Map(proposed.map(c=>[c.key,c]));
 const hidEvidence=h=>{const c=candidateByKey.get(h.key);return {...h,source:c?.source??null,centerline:c?.centerline??null,clearance:c?.clearance??null,status:'conflict-hidden',structure:'layered-strata',viewLayer:'acoustic-evidence'}};
 const hidden=(result.hidden??[]).map(hidEvidence);
 const invalidCandidates=(result.rejected??[]).map(h=>({...h,status:statusOf(h.reason),structure:'layered-strata',viewLayer:'acoustic-evidence'}));
 const witnessRejected=source.rejected.map(w=>({...w,status:statusOf(w.reason),structure:'layered-strata',viewLayer:'acoustic-evidence'}));
 const allInvalid=[...invalid,...invalidCandidates,...witnessRejected];
 const witnessByWindow=new Map(source.witnesses.map(w=>[w.windowId,w]));
 const evidenceOf=c=>{const w=witnessByWindow.get(c.windowId);return {...c,source:c.source??w?.source??null,distances:c.distances??c.centerline?.distances??w?.motion?.distances??null}};
 // X5 optional regional forms retain their original source, criteria and
 // priority rules for R2a. Between-component proof ignores registered stitch
 // contacts *within* a plate assembly; any cross-owner contact is disallowed.
 const regionWitness=world.m7X5RegionWitnesses,extras=[],extraRejected=(regionWitness?.rejected??[]).slice();
 if(regionWitness?.version===X5_REGION_VERSION)for(const w of regionWitness.witnesses)for(const fn of [rimPlan,shelfPlan]){
  const p=fn(nodes.get(w.ownerId),w,terrain,lens);
  (p?.valid?extras:extraRejected).push(p);
 }
 extras.sort((a,b)=>cmp(a.key,b.key));
 const blocked=new Map(),byPlate=new Set();
 for(const c of extras){
  const hits=accepted.filter(p=>intersector.intersect(p,c).conflict);
  if(hits.length){blocked.set(c.key,{reason:'region-conflicts-with-supported-layered-strata',blockingKeys:hits.map(h=>h.key)});byPlate.add(c.key);}
 }
 for(let i=0;i<extras.length;i++)for(let j=i+1;j<extras.length;j++){
  const a=extras[i],b=extras[j];if(byPlate.has(a.key)||byPlate.has(b.key))continue;
  if(intersector.intersect(a,b).conflict){
   for(const [p,q] of [[a,b],[b,a]]){const prev=blocked.get(p.key);blocked.set(p.key,{reason:'region-conflicts-with-other-new-component',blockingKeys:[...(prev?.blockingKeys??[]),q.key]});}
  }
 }
 const extraAccepted=[],budgets=new Map();
 for(const p of accepted)budgets.set(p.windowId,p.indices.length/3);
 for(const p of extras){
  const b=blocked.get(p.key),count=(budgets.get(p.windowId)??0)+p.indices.length/3;
  if(b||count>R.totalMaxTriangles){extraRejected.push({valid:false,key:p.key,ownerId:p.ownerId,windowId:p.windowId,structure:p.structure,reason:b?.reason??'combined-region-budget',blockingKeys:b?.blockingKeys??[]});continue;}
  budgets.set(p.windowId,count);extraAccepted.push({...p,viewLayer:'abstract',evidenceLayer:'acoustic-evidence'});
 }
 const evidence=[...accepted.map(c=>({ownerId:c.ownerId,windowId:c.windowId,key:c.key,centerline:c.centerline,clearance:c.clearance,status:'accepted',viewLayer:'acoustic-evidence'})),...hidden,...allInvalid].map(evidenceOf)
  .sort((a,b)=>cmp(a.windowId??'',b.windowId??'')||cmp(a.key??'',b.key??''));
 const stats={requested:source.witnesses.length,attemptedWindows:source.witnesses.length+source.rejected.length,accepted:accepted.length,hidden:hidden.length,heightExceeded:allInvalid.filter(x=>x.status==='height-exceeded').length,
 supportUnavailable:allInvalid.filter(x=>x.status==='support-unavailable').length,lowDirectionVariation:allInvalid.filter(x=>x.status==='low-direction-variation').length,unproved:allInvalid.filter(x=>x.status==='unproved').length,
 regionalExtras:extraAccepted.length,regionalExtraRejected:extraRejected.length,maxTrianglesByWindow:Math.max(0,...budgets.values()),triangleBudget:R.totalMaxTriangles};
 return {version:M7_R2A_REGIONAL_VERSION,components:[...accepted,...extraAccepted].sort((a,b)=>cmp(a.key,b.key)),plates:accepted,extras:extraAccepted,evidence,rejected:[...allInvalid,...hidden,...extraRejected],stats};
}
export function buildM7R2RenderPlan(world,terrain,style='garden',{includeRegional=true,...regionalOptions}={}){
 const old=buildM7X5RenderPlan(world,terrain,style,{includeRegional:false});
 if(!world?.m7R2Stage)return old;
 const cStage=['c','r3'].includes(world.m7R2Stage);
 const opts=cStage?{rimPlan:planM7R2CRim,shelfPlan:planM7R2CShelf,...regionalOptions}:regionalOptions;
 const reg=includeRegional?buildM7R2ARegionalPlan(world,terrain,opts):{components:[],plates:[],extras:[],evidence:[],rejected:[],stats:{requested:0,accepted:0,hidden:0,heightExceeded:0,supportUnavailable:0,lowDirectionVariation:0,unproved:0,regionalExtras:0}};
 const local=(old.components??[]).map(c=>({...c,viewLayer:'abstract',evidenceLayer:'acoustic-evidence'})),components=[...reg.components,...local];
 const kinds=new Map();const record=(k,id)=>{if(!k)return;if(!kinds.has(k))kinds.set(k,new Set());kinds.get(k).add(id)};
 for(const p of reg.components)record(p.geometryKind,p.ownerId);
 for(const w of old.localWitnesses??[])for(const k of w.acceptedStructures)record(k,w.ownerId);
 const owners=new Set([...kinds.values()].flatMap(v=>[...v]));
 const f8=cStage?summarizeM7R2StructureCounts(reg.components,old.localWitnesses):null;
 return {...old,version:M7_SHEETS_VERSION,r2Version:M7_R2A_REGIONAL_VERSION,components,rejected:[...reg.rejected,...old.rejected],r2Evidence:reg.evidence,
 stats:{...old.stats,kinds:Object.fromEntries([...kinds].sort(([a],[b])=>cmp(a,b)).map(([k,v])=>[k,v.size])),structureOwners:owners.size,...(f8?{kinds:f8.primaryKinds,structureOwners:f8.structureOwners,structureCounts:f8}:{}),originalX3:0,newRegional:reg.components.length,
 renderable:components.length,rejected:reg.rejected.length+old.rejected.length,r2Regional:reg.stats}};
}
