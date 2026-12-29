// Detached current-R3 appearance research. Existing numerical and presentation
// kernels, no full threshold edge arrays. No official app, PCM or storage.
// Legacy structure/archive ledger is still bounded and can itself be dense.
import {ExactWorldIndex} from '../m11-g1-graph-research/exact-index.mjs';
import {compileIndexedContext} from '../m11-g1-context-research/context-adapter.mjs';
import {visualRecipe,SCENE_INTENT_VERSION} from '../../scene-intent.mjs';
import {addM7Projection,M7_SILHOUETTE_VERSION} from '../../m7-silhouette.mjs';
import {compileM7X5LocalProjection,M7_X5_LOCAL_VERSION} from '../../m7-x5-local-plan.mjs';
import {compileM7R1LocalProjection} from '../../m7r1-local-plan.mjs';
import {compileM7R2BLocalProjection} from '../../m7-r2b-local-layer.mjs';
import {compileM7R3LocalProjection} from '../../m7-r3-local-wall.mjs';
import {M7_SHEETS_VERSION} from '../../m7-terrain-sheets-plan.mjs';
import {M7_X5_VERSION} from '../../m7-x5-scene-intent.mjs';
import {annotateStructure,structureTimeline} from '../../structure-scene.mjs';
import {compileMacroObservations} from '../../macro-observer.mjs';
import {compileM6MacroLandscape,macroSceneIntentFor,M6_MACRO_VERSION} from '../../m6-macro-landscape.mjs';
import {compileM8SheetWitnesses} from '../../m8-sheet-witnesses.mjs';
import {compileM7X5RegionWitnesses} from '../../m7-x5-region-plan.mjs';
const assert=(c,m)=>{if(!c)throw Error(m)};
const cmp=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
function overwriteLocal(world,compile){
 for(const n of world.nodes){const r=visualRecipe(n);if(r?.m6)n.sceneIntent={version:SCENE_INTENT_VERSION,projection:{...r,m7x5:compile(n,r)}};}
}
function appendR3LocalIntents(world){
 // Same R3 call chain after the already exact M6 sceneIntent. Preserve
 // intermediate stages and setter order so dependent local witnesses see
 // the same projection. No alternative shape or geometry computation.
 for(const n of world.nodes)n.sceneIntent={version:SCENE_INTENT_VERSION,projection:addM7Projection(n,visualRecipe(n))};
 world.m7ShapeVersion=M7_SILHOUETTE_VERSION;
 overwriteLocal(world,compileM7X5LocalProjection);
 world.m7SheetVersion=M7_SHEETS_VERSION;world.m7X5Version=M7_X5_VERSION;world.m7X5LocalVersion=M7_X5_LOCAL_VERSION;
 overwriteLocal(world,compileM7R1LocalProjection);world.m7R2Stage='a';
 overwriteLocal(world,compileM7R2BLocalProjection);world.m7R2Stage='b';world.m7R2Stage='c';
 overwriteLocal(world,compileM7R3LocalProjection);world.m7R2Stage='r3';
 return world;
}
/** Same connected-component identifiers as old acousticGroupIds, not a
 * new metric. The index proves actual threshold-near connected components
 * (includes nonvisible records, excludes cross-domain/scale/numeric), and
 * the old canonical identifier includes the fixed calibration tag. */
export function exactComponentMap(index){
 assert(index instanceof ExactWorldIndex,'exact fixed index required');
 const out=new Map();
 for(const n of index.rows.slice().sort(cmp)){
  if(n.valid!==true||typeof n.comparisonDomain!=='string'||!n.comparisonDomain)continue;
  const i=index.lookup(n.id);if(!index.componentJoined[i])continue;
  // Read root without path compression: this adapter never changes index.
  let p=i;while(index.componentParent[p]!==p)p=index.componentParent[p];
  const root=index.rows[p]?.id,d=n.comparisonDomain,c=index.cals[d]?.[index.lens];
  assert(root&&c,'component root/calibration unavailable');
  const calTag=[c.version??'unknown',c.lens??'unknown',c.threshold??'undefined',c.referenceCount??'undefined'].join('|');
  out.set(n.id,'acoustic:'+M6_MACRO_VERSION+':'+encodeURIComponent(index.lens)+':'+encodeURIComponent(d)+':'+encodeURIComponent(calTag)+':'+(n.scaleMs??1000)+':'+encodeURIComponent(root));
 }
 return out;
}
export function compileIndexedR3(index,{hiddenSourceHashes=[],sourceMetadata=[],seed=177,componentMode='direct'}={}){
 assert(index instanceof ExactWorldIndex&&index.rows.length<=360,'R3 detached compatibility test cap: 360 rows; legacy structure/archive also caps at 2000');
 assert(['direct','iterator'].includes(componentMode),'unknown component mode');
 // Raw rows cloned to keep the returned structure witnesses detached.
 // Full source visibility semantics, not arbitrary geometry page selection:
 // 5/30s window witness admission needs the complete visible ledger.
 const fragments=structuredClone(index.rows),world=compileIndexedContext(index,{hiddenSourceHashes,seed,m6:true});
 appendR3LocalIntents(world);
 annotateStructure(world,fragments);
 let ledger=null;
 if(world.nodes.some(n=>visualRecipe(n)?.m6)){
  const metadata=new Map(sourceMetadata.map(a=>[a.hash,{hash:a.hash,sourceRate:a.sourceRate,frameCount:a.frameCount}]));
  ledger=compileMacroObservations(fragments,{structureTimeline:structureTimeline(fragments),sourceMetadataByHash:metadata});
  // This metadata exists only for the old acousticGroupIds call. It is not
  // an official world graph. Iterator yields actual near edges lazily; fast
  // mode passes an empty iterable internally then inserts the exact complete
  // component map. No fabricated star links and no exposed empty graph.
  const stats={lens:index.lens,domains:[...index.domains.keys()].map(d=>({domain:d,calibration:index.cals[d===null?'':d]?.[index.lens]??null}))};
  const acousticWorld={stats,allEdges:componentMode==='iterator'?index.edges():[]};
  const plan=compileM6MacroLandscape(world,ledger,{allFragments:fragments,acousticWorld});
  if(componentMode==='direct')plan.acousticGroupIdById=exactComponentMap(index);
  world.m6MacroPlan=plan;
  world.m7SheetWitnesses=compileM8SheetWitnesses(world,ledger,{allFragments:fragments});
  world.m7X5RegionWitnesses=compileM7X5RegionWitnesses(world,ledger,{allFragments:fragments});
  for(const n of world.nodes){const m=visualRecipe(n)?.m6;if(m)m.macro=macroSceneIntentFor(plan,n.id);}
 }
 return {world,macroLedger:ledger};
}
