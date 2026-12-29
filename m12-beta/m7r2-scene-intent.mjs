// Separate versioned presentation pipeline, canonical observation unchanged.
import {compileM7R1SceneIntents} from './m7r1-scene-intent.mjs';
import {compileM7R2BLocalProjection} from './m7-r2b-local-layer.mjs';
import {compileM7R3LocalProjection} from './m7-r3-local-wall.mjs';
import {visualRecipe,SCENE_INTENT_VERSION} from './scene-intent.mjs';
export const M7_R2A_APPEARANCE='soundrium.world-recipe.m7-r2a-overlapping-strata';
export function compileM7R2ASceneIntents(world,options={}){
 compileM7R1SceneIntents(world,options);
 world.m7R2Stage='a';
 return world;
}
export const M7_R2B_APPEARANCE='soundrium.world-recipe.m7-r2b-alternating-shelves';
export function compileM7R2BSceneIntents(world,options={}){
 compileM7R2ASceneIntents(world,options);
 for(const n of world.nodes){
  const r=visualRecipe(n);
  if(r?.m6)n.sceneIntent={version:SCENE_INTENT_VERSION,projection:{...r,m7x5:compileM7R2BLocalProjection(n,r)}};
 }
 world.m7R2Stage='b';return world;
}
export const M7_R2C_APPEARANCE='soundrium.world-recipe.m7-r2c-draped-landforms';
export function compileM7R2CSceneIntents(world,options={}){
 compileM7R2BSceneIntents(world,options);world.m7R2Stage='c';return world;
}
export const M7_R3_APPEARANCE='soundrium.world-recipe.m7-r3-vertical-weave';
export function compileM7R3SceneIntents(world,options={}){
 compileM7R2CSceneIntents(world,options);
 for(const n of world.nodes){const r=visualRecipe(n);if(r?.m6)n.sceneIntent={version:SCENE_INTENT_VERSION,projection:{...r,m7x5:compileM7R3LocalProjection(n,r)}};}
 world.m7R2Stage='r3';return world;
}
export function r2Appearance(v){return [M7_R2A_APPEARANCE,M7_R2B_APPEARANCE,M7_R2C_APPEARANCE,M7_R3_APPEARANCE].includes(v);}

