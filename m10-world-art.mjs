// M10 G1.2 candidate numeric art boundary. Only the 1s normal (unplaced)
// world path from M9.8 is reproduced. Call the existing frozen compilers
// unchanged; no Three.js Group/Mesh construction, terrain sampling, WebGL,
// DOM, source Blob, or saving. A main-thread fallback remains authoritative
// for any unsupported view / appearance or failed worker.
import {compileWorldBase} from './m10-world-base.mjs';
import {LEGACY_APPEARANCE_VERSION} from './world-backup.mjs';
import {attachRecipes} from './scene-recipe.mjs';
import {attachRecipes as attachRecipesRich,RECIPE_VERSION as RICH_VERSION} from './scene-recipe-rich.mjs';
import {attachRecipes as attachRecipesPaper,RECIPE_VERSION as PAPER_VERSION} from './scene-recipe-paper.mjs';
import {attachRecipes as attachRecipesMosaic,RECIPE_VERSION as MOSAIC_VERSION} from './scene-recipe-mosaic.mjs';
import {attachSwirlForms,SWIRL_APPEARANCE} from './swirl-forms.mjs';
import {compileSceneIntents,compileM6SceneIntents,visualRecipe} from './scene-intent.mjs';
import {M6_APPEARANCE} from './m6-visual-affinity.mjs';
import {compileM7SceneIntents,M7_APPEARANCE} from './m7-scene-intent.mjs';
import {M7_X3_APPEARANCE,M7_SHEETS_VERSION} from './m7-terrain-sheets-plan.mjs';
import {compileM7X5SceneIntents,M7_X5_APPEARANCE,M7_X5_VERSION} from './m7-x5-scene-intent.mjs';
import {compileM7R1SceneIntents,M7_R1_APPEARANCE} from './m7r1-scene-intent.mjs';
import {compileM7R2ASceneIntents,M7_R2A_APPEARANCE,compileM7R2BSceneIntents,M7_R2B_APPEARANCE,
 compileM7R2CSceneIntents,M7_R2C_APPEARANCE,compileM7R3SceneIntents,M7_R3_APPEARANCE} from './m7r2-scene-intent.mjs';
import {annotateStructure,structureTimeline} from './structure-scene.mjs';
import {compileMacroObservations} from './macro-observer.mjs';
import {compileM6MacroLandscape,macroSceneIntentFor} from './m6-macro-landscape.mjs';
import {compileM8SheetWitnesses} from './m8-sheet-witnesses.mjs';
import {compileM7X5RegionWitnesses} from './m7-x5-region-plan.mjs';

export const WORLD_ART_PROTOCOL='soundrium.m10-world-art.v1';
const WEAVE_VERSION='soundrium.world-recipe.m2.5-weave',LAND_VERSION='soundrium.world-recipe.m2.6-landscape';
// Exact numeric-only completion from the old app's attachPaper. Recorded
// fragments remain unchanged. Do not reinterpret an unsupported demo as audio.
function attachPaper(world){
 for(const n of world.nodes)if(n.numericOnly&&n.observers?.shape?.relativeRms?.length){
  const sh=n.observers.shape,mo=n.observers.motion,vals=sh.relativeRms,power=vals.map(v=>v*v),total=power.reduce((a,b)=>a+b,0),center=total?power.reduce((a,b,i)=>a+b*(i+.5)/vals.length,0)/total:null;
  const vt=mo?.trajectory,delta=vt?.length?vt.at(-1).centroid-vt[0].centroid:null;
  n.observers={...n.observers,shape:{...sh,temporalCentroid:center},motion:mo?{...mo,netCentroidChange:delta,validPairs:Math.max(0,(vt?.length||1)-1)}:null};
 }
 return attachRecipesPaper(world);
}
const attachSwirl=(w,o)=>attachSwirlForms(attachRecipesMosaic(w,o));
// Only presentation-call entries, in the frozen registry order. No new
// compilers or geometry policies. Tests extract the actual pinned app registry
// and compare complete results for every supported appearance.
const pipelines=new Map([
 [LEGACY_APPEARANCE_VERSION,[attachRecipes,compileSceneIntents]],
 [RICH_VERSION,[attachRecipesRich,compileSceneIntents]],
 [PAPER_VERSION,[attachPaper,compileSceneIntents]],
 [MOSAIC_VERSION,[attachRecipesMosaic,compileSceneIntents]],
 [WEAVE_VERSION,[attachRecipesMosaic,compileSceneIntents]],
 [LAND_VERSION,[attachRecipesMosaic,compileSceneIntents]],
 [SWIRL_APPEARANCE,[attachSwirl,compileSceneIntents]],
 [M6_APPEARANCE,[attachSwirl,compileM6SceneIntents]],
 [M7_APPEARANCE,[attachSwirl,compileM7SceneIntents]],
 [M7_X3_APPEARANCE,[attachSwirl,(w,o)=>{const out=compileM7SceneIntents(w,o);out.m7SheetVersion=M7_SHEETS_VERSION;return out}]],
 [M7_X5_APPEARANCE,[attachSwirl,compileM7X5SceneIntents]],
 [M7_R1_APPEARANCE,[attachSwirl,compileM7R1SceneIntents]],
 [M7_R2A_APPEARANCE,[attachSwirl,compileM7R2ASceneIntents]],
 [M7_R2B_APPEARANCE,[attachSwirl,compileM7R2BSceneIntents]],
 [M7_R2C_APPEARANCE,[attachSwirl,compileM7R2CSceneIntents]],
 [M7_R3_APPEARANCE,[attachSwirl,compileM7R3SceneIntents]],
]);
export const WORLD_ART_APPEARANCES=Object.freeze([...pipelines.keys()]);
export function supportsWorldArt({appearance,scale=1000,placement=null}={}){
 return scale===1000&&placement===null&&pipelines.has(appearance);
}
function stageTracker(measure){
 const stageDurations=[];
 const step=(stage,work)=>{
  if(!measure)return work();
  const started=performance.now(),value=work();
  stageDurations.push({stage,durationMs:performance.now()-started});return value;
 };
 return {step,stageDurations};
}
// The same in-place mutation of provisional base as the original pipeline;
// input fragments and sourceMetadata stay untouched. This is pure of external
// state (except structureTimeline's original immutable-input weak cache).
// Do not apply to an already compiled/decorated or live adopted world.
export function compileWorldArt({base,fragments,appearance,sourceMetadata=[],scale=1000,placement=null}={}, {measure=false}={}){
 if(!supportsWorldArt({appearance,scale,placement}))throw RangeError('Unsupported M10 1s art boundary');
 if(!base||!Array.isArray(base.nodes)||!Array.isArray(base.edges)||!Array.isArray(base.allEdges)||!Array.isArray(fragments)||!Array.isArray(sourceMetadata))throw TypeError('Invalid provisional world art input');
 if(base.sceneStats||base.structureStats||base.m6MacroPlan||base.nodes.some(n=>Object.hasOwn(n,'sceneIntent')||Object.hasOwn(n,'recipe')))throw TypeError('World art requires an undecorated provisional base');
 const {step,stageDurations}=stageTracker(measure),[attach,compile]=pipelines.get(appearance),options={allFragments:fragments};
 let world=step('art-recipe',()=>attach(base,options));
 world=step('art-intent',()=>compile(world,options));
 step('art-structure',()=>annotateStructure(world,fragments));
 if(world.nodes.some(n=>visualRecipe(n)?.m6)){
  // Exact slim metadata projection formerly derived from full sourceAssets.
  // Metadata, not WAV/audio data. Keep original order and Map last-wins behavior.
  const metadata=new Map(sourceMetadata.map(a=>[a.hash,{hash:a.hash,sourceRate:a.sourceRate,frameCount:a.frameCount}]));
  const ledger=step('art-macro-ledger',()=>compileMacroObservations(fragments,{structureTimeline:structureTimeline(fragments),sourceMetadataByHash:metadata}));
  const plan=step('art-macro-landscape',()=>compileM6MacroLandscape(world,ledger,{allFragments:fragments,acousticWorld:world}));
  world.m6MacroPlan=plan;
  if(world.m7SheetVersion===M7_SHEETS_VERSION)world.m7SheetWitnesses=step('art-sheet-witnesses',()=>compileM8SheetWitnesses(world,ledger,{allFragments:fragments}));
  if(world.m7X5Version===M7_X5_VERSION)world.m7X5RegionWitnesses=step('art-region-witnesses',()=>compileM7X5RegionWitnesses(world,ledger,{allFragments:fragments}));
  step('art-node-macro',()=>{for(const n of world.nodes){const m=visualRecipe(n)?.m6;if(m)m.macro=macroSceneIntentFor(plan,n.id);}});
 }
 return {world,stageDurations};
}
// In one worker, base and allFragments retain the original compiler's local
// aliases; the result is posted once to avoid cloning the base twice. Existing
// restoreWorldBasePrototypes remains necessary for the known calibration maps
// after structured clone. Maps and witness aliases in art stay cloneable.
// The worker's structureTimeline cache is NOT transferred back to main.
export function compileWorldBaseAndArt(input,{measure=true}={}){
 if(!supportsWorldArt(input))throw RangeError('Unsupported M10 1s art boundary');
 const numerical=compileWorldBase(input,{measure});
 const {world,stageDurations}=compileWorldArt({...input,base:numerical.base},{measure});
 if(world!==numerical.base)throw TypeError('Unexpected world art base alias');
 return {...numerical,artReady:true,artAppearance:input.appearance,artProtocol:WORLD_ART_PROTOCOL,
  stageDurations:[...(numerical.stageDurations??[]),...stageDurations]};
}
