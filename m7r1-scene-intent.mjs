// R1 is a new, explicit visual choice; the X5 compiler and measurements
// remain the original implementation for earlier appearances.
import {compileM7X5SceneIntents} from './m7-x5-scene-intent.mjs';
import {compileM7R1LocalProjection} from './m7r1-local-plan.mjs';
import {visualRecipe,SCENE_INTENT_VERSION} from './scene-intent.mjs';
export const M7_R1_APPEARANCE='soundrium.world-recipe.m7-r1-preserved-forms';
export function compileM7R1SceneIntents(world,options={}){
 compileM7X5SceneIntents(world,options);
 for(const n of world.nodes){
  const base=visualRecipe(n);
  if(base?.m6)n.sceneIntent={version:SCENE_INTENT_VERSION,projection:{...base,m7x5:compileM7R1LocalProjection(n,base)}};
 }
 return world;
}
