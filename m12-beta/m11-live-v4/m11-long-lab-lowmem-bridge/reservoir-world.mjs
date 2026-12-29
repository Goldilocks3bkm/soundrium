// Detached low-memory global D world from verified 30s page reservoir.
// Full Motion is never retained in the global graph or timeline. Only
// selected visible owner art reads full detail again. No runtime/DB writes.
import {buildOwnerRegistry} from '../m11-g1-lowmem-reservoir-research/owner-registry.mjs';
import {createDetailCache} from '../m11-g1-lowmem-reservoir-research/detail-cache.mjs';
import {isG2Reservoir} from './lab-provider.mjs';
import {ExactWorldIndex} from '../m11-g1-graph-research/exact-index.mjs';
import {exactComponentMap} from '../m11-g1-m7-context-research/m7-adapter.mjs';
import {compactRecord,assertResidentMatchesFull,RESIDENT_VERSION} from '../m11-g1-lowmem-reservoir-research/compact-record.mjs';
import {createResidentTimeline,TIMELINE_VERSION} from '../m11-g1-lowmem-reservoir-research/stream-timeline.mjs';
import {compileReservoirPageContext} from '../m11-g1-lowmem-reservoir-research/context-page-adapter.mjs';
import {compileMacroObservations} from '../m11-g1-structure-research/macro-observer-bounded.mjs';
import {baseStats} from '../m11-g1-single-world-research/base-stats.mjs';
import {viewToken} from '../m11-g1-single-world-research/streaming-fingerprint.mjs';
import {prepareTerrainInput} from '../m11-g1-single-world-research/terrain-input.mjs';
import {individualAffinity,individualColor,M6_CANDIDATE} from '../../m6-visual-affinity.mjs';
import {SCENE_INTENT_VERSION,visualRecipe} from '../../scene-intent.mjs';
import {addM7Projection,M7_SILHOUETTE_VERSION} from '../../m7-silhouette.mjs';
import {compileM7X5LocalProjection,M7_X5_LOCAL_VERSION} from '../../m7-x5-local-plan.mjs';
import {compileM7R1LocalProjection} from '../../m7r1-local-plan.mjs';
import {compileM7R2BLocalProjection} from '../../m7-r2b-local-layer.mjs';
import {compileM7R3LocalProjection} from '../../m7-r3-local-wall.mjs';
import {M7_SHEETS_VERSION} from '../../m7-terrain-sheets-plan.mjs';
import {M7_X5_VERSION} from '../../m7-x5-scene-intent.mjs';
import {visualForStructure} from '../../structure-scene.mjs';
import {compileM6MacroLandscape,macroSceneIntentFor} from '../../m6-macro-landscape.mjs';
import {compileM8SheetWitnesses} from '../../m8-sheet-witnesses.mjs';
import {compileM7X5RegionWitnesses} from '../../m7-x5-region-plan.mjs';
import {equal,digest} from '../m11-g1-storage-bridge-research/manifest.mjs';
export const RESERVOIR_WORLD_VERSION='soundrium.g1.reservoir-world.research.v2';
const I=Number.isSafeInteger,HEX=/^[0-9a-f]{64}$/,assert=(x,m)=>{if(!x)throw Error(m)},clone=structuredClone,enc=new TextEncoder();
const flags={m7ShapeVersion:M7_SILHOUETTE_VERSION,m7SheetVersion:M7_SHEETS_VERSION,m7X5Version:M7_X5_VERSION,m7X5LocalVersion:M7_X5_LOCAL_VERSION,m7R2Stage:'r3'};
function overwriteLocal(world,compile){for(const n of world.nodes){const r=visualRecipe(n);if(r?.m6)n.sceneIntent={version:SCENE_INTENT_VERSION,projection:{...r,m7x5:compile(n,r)}};}}
function addR3(world){
 for(const n of world.nodes)n.sceneIntent={version:SCENE_INTENT_VERSION,projection:addM7Projection(n,visualRecipe(n))};
 world.m7ShapeVersion=M7_SILHOUETTE_VERSION;overwriteLocal(world,compileM7X5LocalProjection);world.m7SheetVersion=M7_SHEETS_VERSION;world.m7X5Version=M7_X5_VERSION;world.m7X5LocalVersion=M7_X5_LOCAL_VERSION;
 overwriteLocal(world,compileM7R1LocalProjection);world.m7R2Stage='a';overwriteLocal(world,compileM7R2BLocalProjection);world.m7R2Stage='b';world.m7R2Stage='c';overwriteLocal(world,compileM7R3LocalProjection);world.m7R2Stage='r3';return world;
}
function facade(index,hidden){
 const nodes=[],all=[],hi=index.rows.map((r,i)=>hidden.has(r.sourceHash)?i:-1).filter(i=>i>=0);
 for(let i=0;i<index.rows.length;i++){
  const raw=index.rows[i],p=raw.storedPositions[index.lens],n={...raw,...p,geometry:p.geometry?{...p.geometry}:null,allDegree:index.degree[i]};
  if(n.geometry){let d=n.allDegree;for(const j of hi)if(index.hasNear(i,j))d--;n.geometry.degree=d;}
  if(!n.notComparable){const a=individualAffinity(n,M6_CANDIDATE);n.sceneIntent={version:SCENE_INTENT_VERSION,projection:{m6:{color:individualColor(n,a)}}};}
  all.push(n);if(!hidden.has(n.sourceHash))nodes.push(n);
 }
 return {nodes,all,...flags};
}
function macroContext(index,ledger,f){
 if(!f.nodes.some(n=>visualRecipe(n)?.m6))return {plan:null,sheets:null,regions:null};
 const allFragments=index.rows,plan=compileM6MacroLandscape(f,ledger,{allFragments,acousticWorld:{allEdges:[]}});plan.acousticGroupIdById=exactComponentMap(index);
 f.m7SheetWitnesses=compileM8SheetWitnesses(f,ledger,{allFragments});return {plan,sheets:f.m7SheetWitnesses,regions:compileM7X5RegionWitnesses(f,ledger,{allFragments})};
}
function validateDescriptor(d,capacity,lens){
 assert(d&&HEX.test(d.root)&&Array.isArray(d.sources)&&Array.isArray(d.pages)&&d.rulers&&['coarse','detail'].includes(lens)&&I(capacity)&&capacity>=1&&capacity<=7200,'reservoir descriptor');
 const sources=new Map(),pagesByKey=new Map(),order=[];let total=0;
 for(const s of d.sources){assert(HEX.test(s.sourceHash)&&!sources.has(s.sourceHash)&&HEX.test(s.rulerHash)&&I(s.header?.sampleRate)&&I(s.header?.frameCount)&&s.observations===Math.floor(s.header.frameCount/s.header.sampleRate),'source registry');sources.set(s.sourceHash,s);total+=s.observations;assert(total<=capacity,'reservoir world capacity held');}
 let cursor=0;
 for(const s of d.sources){let next=0;while(cursor<d.pages.length&&d.pages[cursor].sourceHash===s.sourceHash){const p=d.pages[cursor++];assert(p.startSecond===next&&next%30===0&&p.endSecond===Math.min(s.observations,next+30)&&p.endSecond>next,'page order/coverage');const k=p.sourceHash+':'+p.startSecond;assert(!pagesByKey.has(k),'duplicate page');pagesByKey.set(k,p);order.push(p);next=p.endSecond;}assert(next===s.observations,'source incomplete');}
 assert(cursor===d.pages.length,'foreign page');return {sources,pagesByKey,order,total};
}
export async function buildReservoirWorld(provider,{lens='detail',hiddenSourceHashes=[],capacity=7200,signal,onPage,detailCachePolicy={maxPages:2,maxBytes:3*1024*1024,maxPageBytes:4*1024*1024}}={}){
 assert(provider&&(provider.kind==='numeric-core-fixture'||isG2Reservoir(provider))&&typeof provider.descriptor==='function'&&typeof provider.readPage==='function'&&typeof provider.assertPinned==='function','explicit verified or diagnostic fixture page provider required');
 assert(detailCachePolicy&&typeof detailCachePolicy==='object'&&Object.keys(detailCachePolicy).every(k=>['maxPages','maxBytes','maxPageBytes'].includes(k)),'detail cache policy keys');
 const {maxPages=2,maxBytes=3*1024*1024,maxPageBytes=4*1024*1024}=detailCachePolicy;assert(I(maxPages)&&maxPages>=0&&maxPages<=4&&I(maxBytes)&&maxBytes>=0&&maxBytes<=8*1024*1024&&I(maxPageBytes)&&maxPageBytes>0&&maxPageBytes<=8*1024*1024,'detail cache bounds');
 const descriptor=provider.descriptor(),{sources,pagesByKey,order,total}=validateDescriptor(descriptor,capacity,lens),hidden=new Set(hiddenSourceHashes),seed=177;
 assert(Array.isArray(hiddenSourceHashes)&&[...hidden].every(h=>sources.has(h)),'unknown hidden source');
 const abort=()=>{if(signal?.aborted)throw Object.assign(Error('reservoir build aborted'),{name:'AbortError'});};
 await provider.assertPinned();abort();
 const domainTotals=new Map();for(const s of sources.values())domainTotals.set(s.domain,(domainTotals.get(s.domain)??0)+s.observations);
 for(const s of sources.values()){const c=descriptor.rulers[s.domain];assert(c&&await digest(c)===s.rulerHash&&['coarse','detail'].every(l=>c[l]&&!(c[l].referenceCount===1&&domainTotals.get(s.domain)>1)),'fixed ruler proof/initial bootstrap held');}
 const index=new ExactWorldIndex({lens,capacity,calibrationByDomain:descriptor.rulers}),timeline=createResidentTimeline(index,{capacity}),pageTokens=[],pageTokensByKey=new Map();
 let fullDetailBytesScanned=0,residentBytes=0,maxFullPageRows=0,maxFullPageBytes=0,fullRowsRetained=0;
 for(const spec of order){
  abort();await provider.assertPinned();const source=sources.get(spec.sourceHash);
  {
   const pair=await provider.readPage(spec);abort();assert(Array.isArray(pair.core)&&Array.isArray(pair.detail)&&pair.core.length===spec.endSecond-spec.startSecond&&pair.detail.length===pair.core.length,'page coverage mismatch');
   const detailBytes=enc.encode(JSON.stringify(pair.detail)).byteLength;assert(enc.encode(JSON.stringify(pair)).byteLength<=maxPageBytes,'full detail page byte capacity held');fullDetailBytesScanned+=detailBytes;maxFullPageBytes=Math.max(maxFullPageBytes,detailBytes);maxFullPageRows=Math.max(maxFullPageRows,pair.detail.length);
   const owners=[],locals=[];
   for(let j=0;j<pair.detail.length;j++){
    abort();const f=pair.detail[j];assert(f.startFrame===(spec.startSecond+j)*source.header.sampleRate,'page absolute frame order');
    const {owner,local}=compactRecord(pair.core[j],f,source,descriptor.rulers);
    assert(!Object.hasOwn(owner.observers.motion??{},'trajectory'),'full trajectory leaked into resident');
    residentBytes+=enc.encode(JSON.stringify(owner)).byteLength;owners.push(owner);locals.push(local);
   }
   // Bind detailed page bytes as well as resident summary, even for numeric
   // fixture provider. Production authority remains G2's verified root.
   const pageToken={detail:viewToken([descriptor.root,spec,'detail'],pair.detail),core:viewToken([descriptor.root,spec,'core'],pair.core)};pageTokens.push(pageToken);pageTokensByKey.set(spec.sourceHash+':'+spec.startSecond,pageToken);
   index.append(owners);timeline.appendIndexedThrough(index.rows.length,locals);
  }
  await provider.assertPinned();abort();onPage?.({count:index.rows.length,total,sourceHash:spec.sourceHash,cursor:spec.endSecond});
 }
 assert(index.rows.length===total&&timeline.ownershipStats().sharedOwnerReferences===total,'resident coverage');
 for(const r of index.rows)assert(r.residentRepresentation===RESIDENT_VERSION&&!Object.hasOwn(r.observers.motion??{},'trajectory'),'resident full-detail leak');
 const snapshot=timeline.snapshot(),metadata=new Map([...sources.values()].map(s=>[s.sourceHash,{hash:s.sourceHash,sourceRate:s.header.sampleRate,frameCount:s.header.frameCount}]));
 const ledger=compileMacroObservations(index.rows,{structureTimeline:snapshot,sourceMetadataByHash:metadata}),f=facade(index,hidden),base=baseStats(index,f,seed,hidden),macro=macroContext(index,ledger,f),visibleIds=f.nodes.map(n=>n.id),visibleSet=new Set(visibleIds),byMember=new Map();
 for(const w of snapshot.windows)for(const id of w.memberIds){if(!byMember.has(id))byMember.set(id,[]);byMember.get(id).push(w);}
 const candidateToken=viewToken([descriptor.root,lens,seed,[...hidden].sort(),pageTokens,descriptor.rulers],index.rows),revision=token=>assert(token===candidateToken,'stale or foreign reservoir view');
 const detailCache=createDetailCache(provider,{root:descriptor.root,pageTokens:pageTokensByKey,maxPages,maxBytes,maxPageBytes});let artBusy=false;
 const manifest={version:RESERVOIR_WORLD_VERSION,rootToken:descriptor.root,candidateToken,lens,mode:provider.kind,diagnosticOnly:true,sourceAuthority:'provider-bound cold proof only; candidate does not independently attest PCM',worldAdopted:false,totalRows:total,visibleRows:visibleIds.length,graph:index.stats(),archive:timeline.archive.stats(),baseStats:base.stats,macroStats:ledger.stats,
  resident:{representation:RESIDENT_VERSION,residentRows:index.rows.length,fullTrajectoriesRetained:fullRowsRetained,residentJsonBytes:residentBytes,fullDetailBytesScanned,maxFullPageRows,maxFullPageBytes,historyLimitSeconds:20,macroWindowLimitSeconds:30,selectedOwnerLimit:128},detailCachePolicy:detailCache.stats()};
 async function loadOwners(ids){
  const groups=new Map(),full=new Map();
  for(const id of ids){const r=index.rows[index.lookup(id)],ref=r.fullDetailRef,k=ref.sourceHash+':'+ref.startSecond;assert(pagesByKey.has(k),'missing full detail reference');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
  for(const [key,residents] of groups){
   abort();await provider.assertPinned();const spec=pagesByKey.get(key),pair=await detailCache.get(spec),byId=new Map(pair.detail.map(r=>[r.id,r]));abort();
   for(const resident of residents){const row=byId.get(resident.id);assert(row,'full owner missing');const source=sources.get(resident.sourceHash),fullRow=assertResidentMatchesFull(resident,row,source),core=pair.core.find(c=>c.id===resident.id);
    // Repeat full page root proof plus resident core position/PDF/level.
    assert(core&&equal(core.positions,resident.storedPositions)&&equal(core.detail,resident.detail)&&equal(core.coarse,resident.coarse)&&Object.is(core.rms,resident.rms)&&Object.is(core.peak,resident.peak),'full owner core mismatch');full.set(resident.id,fullRow);
   }
   await provider.assertPinned();
  }
  assert(full.size===ids.length,'full selected owner coverage');return full;
 }
 async function art(ids){assert(!artBusy,'another full-owner art query is active');artBusy=true;try{const full=await loadOwners(ids),world=addR3(compileReservoirPageContext(index,{hiddenSourceHashes:[...hidden],selectedIds:ids,detailRowsById:full,seed,m6:true}));
  for(const n of world.nodes){const m=visualRecipe(n)?.m6;if(m)m.macro=macroSceneIntentFor(macro.plan,n.id);
   const rec=snapshot.byId[n.id],{archiveSummary,...local}=rec,structure={...clone(local),longWindows:clone(byMember.get(n.id)??[])};
   n.structure={...structure,archiveSummary:clone(archiveSummary),representation:TIMELINE_VERSION};const v=visualForStructure(structure);delete v.archive;
   n.structureVisual={...v,version:'soundrium.structure-visual.m11.archive-page.v1',archiveSummary:clone(archiveSummary),archiveRef:{rootToken:descriptor.root,candidateToken,id:n.id}};
  }await provider.assertPinned();abort();return world;}catch(e){detailCache.clear();throw e;}finally{artBusy=false;}}
 await provider.assertPinned();abort();
 return Object.freeze({
  manifest:()=>clone(manifest),
  async page({token,offset=0,limit=32}={}){revision(token);assert(I(offset)&&offset>=0&&I(limit)&&limit>=1&&limit<=128,'art page bounds');const ids=visibleIds.slice(offset,offset+limit),world=await art(ids);return clone({version:RESERVOIR_WORLD_VERSION,rootToken:descriptor.root,candidateToken,lens,offset,limit,total:visibleIds.length,ids,nodes:world.nodes,pageSceneStats:world.sceneStats,flags});},
  async artPage({token,ids}={}){revision(token);assert(Array.isArray(ids)&&ids.length>=1&&ids.length<=128&&new Set(ids).size===ids.length&&ids.every(id=>visibleSet.has(id)),'selected art IDs must be unique visible canonical owners');const ordered=ids.slice().sort((a,b)=>index.lookup(a)-index.lookup(b)),world=await art(ordered);return clone({version:RESERVOIR_WORLD_VERSION,rootToken:descriptor.root,candidateToken,lens,scope:'selected canonical owners, global context',requestedIds:ids,ids:ordered,nodes:world.nodes,pageSceneStats:world.sceneStats,flags});},
  ownerRegistry({token}={}){revision(token);return buildOwnerRegistry(index,{hiddenSourceHashes:[...hidden],rootToken:descriptor.root,candidateToken});},
  nearPage({token,id,offset=0,limit=128,visibleOnly=false}={}){revision(token);assert(I(offset)&&offset>=0&&I(limit)&&limit>=1&&limit<=256,'near page bounds');const i=index.lookup(id),r=index.rows[i],d=r.comparisonDomain,cal=index.cals[d]?.[lens],threshold=cal?.threshold??null;
   const header={version:RESERVOIR_WORLD_VERSION,rootToken:descriptor.root,candidateToken,id,lens,comparisonDomain:d,rulerHash:r.rulerHash,threshold,thresholdDefinition:cal?.thresholdDefinition??null,distanceKind:'exact Hellinger, same-domain frozen lens',scope:visibleOnly?'visible threshold-near':'global threshold-near',offset,limit,allDegree:index.valid[i]&&threshold!==null?index.degree[i]:null};
   if(!index.valid[i])return {...header,status:'not-comparable',total:null,items:[]};if(threshold===null)return {...header,status:'threshold-unavailable',total:null,items:[]};if(visibleOnly&&hidden.has(r.sourceHash))return {...header,status:'hidden-query',total:0,items:[]};
   const xs=index.rankedNeighbors(id,{hiddenSourceHashes:[...hidden],visibleOnly});return {...header,status:'exact-complete',total:xs.length,items:xs.slice(offset,offset+limit)};
  },
  detailCacheStats:({token}={})=>{revision(token);return detailCache.stats();},
  clearDetailCache:({token}={})=>{revision(token);assert(!artBusy,'art query active');detailCache.clear();return detailCache.stats();},
  archivePage({token,id,offset=0,limit=128,order='admission',visibleOnly=false}={}){revision(token);return {...timeline.archive.page(id,{offset,limit,order,visibleIds:visibleOnly?visibleSet:null}),rootToken:descriptor.root,candidateToken};},
  archiveOne({token,id}={}){revision(token);return clone(timeline.archive.materializeOne(id));},
  macroSummary({token}={}){revision(token);return clone({stats:ledger.stats,regionalIntents:macro.plan?.regionalIntents.length??0,arrangementIntents:macro.plan?.arrangementIntents.length??0,componentMemberIds:macro.plan?.acousticGroupIdById.size??0,uniqueComponents:new Set(macro.plan?.acousticGroupIdById.values()??[]).size,sheetWitnesses:macro.sheets?.witnesses.length??0,regionWitnesses:macro.regions?.witnesses.length??0});},
  macroPage({token,kind='windows',offset=0,limit=16,scale=null}={}){revision(token);assert(I(offset)&&offset>=0&&I(limit)&&limit>=1&&limit<=64&&(scale===null||[5,30].includes(scale)),'macro page bounds');
   const lists={windows:ledger.windows,unknownWindows:ledger.unknownWindows,regionalIntents:macro.plan?.regionalIntents??[],arrangementIntents:macro.plan?.arrangementIntents??[],sheetWitnesses:macro.sheets?.witnesses??[],sheetRejected:macro.sheets?.rejected??[],regionWitnesses:macro.regions?.witnesses??[],regionRejected:macro.regions?.rejected??[]};assert(Object.hasOwn(lists,kind),'macro page kind');assert(scale===null||['windows','unknownWindows'].includes(kind),'scale filter only for source windows');const xs=scale===null?lists[kind]:lists[kind].filter(w=>(w.scaleSeconds??w.support?.scaleSeconds)===scale);return clone({kind,offset,limit,total:xs.length,items:xs.slice(offset,offset+limit)});},
  terrainInput({token}={}){revision(token);return prepareTerrainInput(index,{hiddenSourceHashes:[...hidden],seed,macroPlan:macro.plan,rootToken:descriptor.root,candidateToken});},
  oracle({token}={}){revision(token);assert(total<=360,'bulk oracle forbidden');const out=clone({timeline:timeline.materializeSmallLegacy(),ledger,baseStats:base.stats,component:macro.plan?.acousticGroupIdById??null,macroPlan:macro.plan,sheets:macro.sheets,regions:macro.regions,allEdges:[...index.edges()],edges:[...index.edges({visibleOnly:true,hiddenSourceHashes:[...hidden]})]});Object.setPrototypeOf(out.timeline.byId,null);Object.setPrototypeOf(out.ledger.byMemberId,null);return out;}
 });
}
