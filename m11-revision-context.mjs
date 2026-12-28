// M11 G0b.3: exact historical revision evidence, not the visible display world.
// No store, DOM, raw PCM, presentation mesh, or mutation of caller rows.
import {compileLayeredWorld} from './layered-world.mjs';
import {worldRevisionTokens,deriveAppendEvidence} from './world-revision-evidence.mjs';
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
 compileM7R2CSceneIntents,M7_R2C_APPEARANCE,compileM7R3SceneIntents,M7_R3_APPEARANCE,r2Appearance} from './m7r2-scene-intent.mjs';
import {structureTimeline} from './structure-scene.mjs';
import {compileMacroObservations} from './macro-observer.mjs';
import {compileM6MacroLandscape,macroSceneIntentFor} from './m6-macro-landscape.mjs';
import {compileM8SheetWitnesses} from './m8-sheet-witnesses.mjs';
import {compileM7X5RegionWitnesses} from './m7-x5-region-plan.mjs';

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
const x5Family=v=>v===M7_X5_APPEARANCE||v===M7_R1_APPEARANCE||r2Appearance(v);
const m7Family=v=>v===M7_APPEARANCE||v===M7_X3_APPEARANCE||x5Family(v);
const m6Family=v=>v===M6_APPEARANCE||m7Family(v);
export const REVISION_CONTEXT_APPEARANCES=Object.freeze([...pipelines.keys()]);
export const supportsRevisionAppend=(before,after)=>pipelines.has(before?.appearance)&&pipelines.has(after?.appearance);
// The old app deliberately uses all observations, detail lens, garden style,
// and **does not annotateStructure** on this historyWorld path. Do not replace
// this with compileWorldArt or a view-dependent world.
export async function historicalRevisionContext(snapshot,contextMetadata,implementationToken){
 const [attach,compile]=pipelines.get(snapshot.appearance)??[];
 if(!attach||!compile)throw Error('未対応の年輪の造形版です。');
 const rows=snapshot.rows;
 const base=compileLayeredWorld(rows,{lens:'detail',calibrationByDomain:snapshot.cals,hiddenSourceHashes:[],seed:177}).world;
 const opts={allFragments:rows},w=compile(attach(base,opts),opts);
 if(m6Family(snapshot.appearance)&&w.nodes.some(n=>visualRecipe(n)?.m6)){
  const metadata=new Map(contextMetadata.map(a=>[a.hash,a]));
  const ledger=compileMacroObservations(rows,{structureTimeline:structureTimeline(rows),sourceMetadataByHash:metadata});
  const plan=compileM6MacroLandscape(w,ledger,{allFragments:rows,acousticWorld:w});
  w.m6MacroPlan=plan;
  if(w.m7SheetVersion===M7_SHEETS_VERSION)w.m7SheetWitnesses=compileM8SheetWitnesses(w,ledger,{allFragments:rows});
  if(w.m7X5Version===M7_X5_VERSION)w.m7X5RegionWitnesses=compileM7X5RegionWitnesses(w,ledger,{allFragments:rows});
  for(const n of w.nodes){const m=visualRecipe(n)?.m6;if(m)m.macro=macroSceneIntentFor(plan,n.id);}
 }
 const tokens=await worldRevisionTokens({world:w,rows,grains:snapshot.grains,calibration:{cals:snapshot.cals,short:snapshot.shortCals},implementationToken,appearance:snapshot.appearance});
 return {world:w,...tokens};
}
const compact=c=>({observationToken:c.observationToken,intentToken:c.intentToken});
// A single job maintains the after world in its own worker between the two
// phases. Main does the old provisional receipt + current fence before continue.
export function createRevisionAppendJob(){
 let stage='idle',input=null,afterContext=null;
 return async message=>{
  try{
   if(message?.type==='start'&&stage==='idle'){
    stage='after-running';input=message.input;
    if(!supportsRevisionAppend(input.before,input.after)||!Array.isArray(input.contextMetadata)||!(input.evidenceMetadata instanceof Map))throw Error('年輪の観測入力が不正です。');
    afterContext=await historicalRevisionContext(input.after,input.contextMetadata,input.implementationToken);
    if(stage!=='after-running')throw Error('年輪の観測世代が不正です。');stage='after-ready';
    return {type:'after',...compact(afterContext)};
   }
   if(message?.type==='continue'&&stage==='after-ready'){
    stage='before-running';
    const prior=await historicalRevisionContext(input.before,input.contextMetadata,input.implementationToken);
    const macro=compileMacroObservations(input.after.rows,{structureTimeline:structureTimeline(input.after.rows),sourceMetadataByHash:input.evidenceMetadata});
    const evidence=await deriveAppendEvidence({beforeWorld:prior.world,afterWorld:afterContext.world,newRows:input.newRows,newGrains:input.newGrains,macroLedger:macro,beforeCalibration:input.before.cals,afterCalibration:input.after.cals});
    if(stage!=='before-running')throw Error('年輪の観測世代が不正です。');stage='finished';input=null;afterContext=null;
    return {type:'result',before:compact(prior),evidence};
   }
   throw Error('年輪の観測応答の順序が不正です。');
  }catch(error){stage='failed';input=null;afterContext=null;throw error;}
 };
}
