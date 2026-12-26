// X5 is a separate presentation pipeline; observer/recipe/coordinates unchanged.
import {compileM7SceneIntents} from './m7-scene-intent.mjs';
import {visualRecipe,SCENE_INTENT_VERSION} from './scene-intent.mjs';
import {compileM7X5LocalProjection,M7_X5_LOCAL_VERSION} from './m7-x5-local-plan.mjs';
import {M7_SHEETS_VERSION} from './m7-terrain-sheets-plan.mjs';
export const M7_X5_APPEARANCE='soundrium.world-recipe.m7-x5-structures';
export const M7_X5_VERSION='soundrium.structures.v0a';
export function compileM7X5SceneIntents(world,options={}){
 compileM7SceneIntents(world,options);
 const projections=world.nodes.map(n=>{
  const base=visualRecipe(n);
  return base?.m6?{...base,m7x5:compileM7X5LocalProjection(n,base)}:base;
 });
 world.nodes.forEach((n,i)=>{n.sceneIntent={version:SCENE_INTENT_VERSION,projection:projections[i]};});
 world.m7SheetVersion=M7_SHEETS_VERSION;
 world.m7X5Version=M7_X5_VERSION;
 world.m7X5LocalVersion=M7_X5_LOCAL_VERSION;
 return world;
}
