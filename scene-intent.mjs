import {buildAffinityContext,compileM6Projection,M6_CANDIDATE} from './m6-visual-affinity.mjs';
// W1 identity presentation adapter. No new measurement, source, relation,
// coordinate, persistence record, or old recipe field is created/changed here.
export const SCENE_INTENT_VERSION='soundrium.scene-intent.v0';
const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);

export function intentOf(node){
 const intent=node?.sceneIntent;
 if(intent==null)return null;
 if(intent.version!==SCENE_INTENT_VERSION||!own(intent,'projection')||
    (intent.projection!==null&&(typeof intent.projection!=='object'||Array.isArray(intent.projection)))){
  // Older worlds have no intent. A present but unsupported intent is never
  // silently reinterpreted as the old recipe.
  throw new TypeError('Unsupported SceneIntent');
 }
 return intent;
}

/** The projection is a detached copy of the presentation recipe. Its old
 * fields currently have identical values (W1), but a future appearance
 * compiler can build different presentation without modifying recipe.
 * Call only after the selected recipe pipeline (including swirl attach).
 */
export function compileSceneIntents(world){
 if(!Array.isArray(world?.nodes))throw new TypeError('SceneIntent requires world.nodes');
 // Construct every copy before assignment, so invalid input cannot leave a
 // partially compiled view. Copies are independent of recipe and observers.
 const compiled=world.nodes.map(node=>{
  if(!node||typeof node!=='object')throw new TypeError('SceneIntent requires node objects');
  return {version:SCENE_INTENT_VERSION,projection:structuredClone(node.recipe??null)};
 });
 world.nodes.forEach((node,i)=>{node.sceneIntent=compiled[i];});
 return world;
}

/** Shared renderer accessor. Compiled null means no supported presentation;
 * only a world without an intent may use the old compatibility fallback.
 */
export function visualRecipe(node,fallback=null){
 const intent=intentOf(node);
 if(intent)return intent.projection;
 if(node?.recipe!=null)return node.recipe;
 return typeof fallback==='function'?fallback(node):null;
}

/** W2 new appearance only: preserve the legacy recipe, compile independent
 * presentation and supported contextual pigment through a separate compiler. */
export function compileM6SceneIntents(world,{allFragments=null,candidate=M6_CANDIDATE,topology=true}={}){
 if(!Array.isArray(world?.nodes))throw new TypeError('SceneIntent requires world.nodes');
 const affinityOf=buildAffinityContext(world,allFragments,candidate);
 const records=world.nodes.map(n=>({version:SCENE_INTENT_VERSION,projection:compileM6Projection(n,affinityOf(n),{topology})}));
 world.nodes.forEach((n,i)=>{n.sceneIntent=records[i];});return world;
}
