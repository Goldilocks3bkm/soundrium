// M7 versioned detached presentation adapter; preserve M6 observations,
// calibration, recipe and projection fields. No original ledger mutation.
import {compileM6SceneIntents,visualRecipe,SCENE_INTENT_VERSION} from './scene-intent.mjs';
import {addM7Projection,M7_APPEARANCE,M7_SILHOUETTE_VERSION} from './m7-silhouette.mjs';
export {M7_APPEARANCE};
export function compileM7SceneIntents(world,options={}){
 compileM6SceneIntents(world,options);
 const projections=world.nodes.map(n=>addM7Projection(n,visualRecipe(n)));
 world.nodes.forEach((n,i)=>{n.sceneIntent={version:SCENE_INTENT_VERSION,projection:projections[i]};});
 world.m7ShapeVersion=M7_SILHOUETTE_VERSION;
 return world;
}
