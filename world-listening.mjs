// A reversible listening edit of user-provided source intervals, not a new
// observation, a physical sonification claim, or a synthesized audio source.
// Order is the existing recording order. All audio comes from verified PCM.
export const WORLD_LISTENING_VERSION='world-listening-edit/1';
const names=['forest','snow','crystal','shore'];
const inUnit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function weights(recipe){
 const w=recipe?.mosaic?.weights;
 if(!w||!names.every(k=>inUnit(w[k]))||Math.abs(names.reduce((s,k)=>s+w[k],0)-1)>1e-5)return null;
 return w;
}
export function worldListeningEdit(node,intensity=1){
 if(!node||node.numericOnly||node.notComparable||node.valid!==true||!inUnit(intensity))return null;
 const w=weights(node.recipe);
 if(!w)return null;
 // The same effective four-way field that paints the world shapes the edit.
 // These explicit, artistic transfer functions are not inverse acoustics.
 const targetRate=clamp(w.forest*.76+w.snow*.88+w.crystal*1.26+w.shore*1.10,.76,1.26);
 const motion=node.recipe.motion?.meanTV;
 const motionFactor=inUnit(motion)?clamp((motion-.08)*.15,-.03,.035):0;
 const targetVolume=clamp(w.forest*.93+w.snow*.55+w.crystal*.82+w.shore*.71,.55,.93);
 const rate=clamp(1+intensity*(targetRate+motionFactor-1),.70,1.32);
 const volume=clamp(1+intensity*(targetVolume-1),.55,1);
 return {id:node.id,rate,volume,weights:Object.fromEntries(names.map(k=>[k,w[k]])),
  contextual:node.recipe.mosaic.context?.version?true:false, motion:inUnit(motion)?motion:null,
  version:WORLD_LISTENING_VERSION};
}
export function buildWorldListeningPlan(fragments,world,{resolve,intensity=1}={}){
 if(!Array.isArray(fragments)||!Array.isArray(world?.nodes)||typeof resolve!=='function'||!inUnit(intensity))
  throw new TypeError('World listening inputs are invalid.');
 const byId=new Map(world.nodes.map(n=>[n.id,n])), entries=[],seen=new Set();
 let hiddenOrMissing=0,undefinedCount=0,unavailable=0;
 for(const original of fragments){
  const id=original?.id;if(typeof id!=='string'||seen.has(id))continue;seen.add(id);
  const node=byId.get(id);if(!node){hiddenOrMissing++;continue;}
  const edit=worldListeningEdit(node,intensity);if(!edit){undefinedCount++;continue;}
  const src=resolve(id);
  if(!src?.asset||!src?.node||src.node.id!==id||src.node.sourceHash!==node.sourceHash||
    src.node.startFrame!==node.startFrame||src.node.endFrame!==node.endFrame){unavailable++;continue;}
  const duration=(src.node.endFrame-src.node.startFrame)/src.asset.analysis.sampleRate;
  if(!Number.isFinite(duration)||duration<=0){unavailable++;continue;}
  entries.push({...edit,sourceHash:src.node.sourceHash,startFrame:src.node.startFrame,endFrame:src.node.endFrame,duration});
 }
 return {version:WORLD_LISTENING_VERSION,entries,hiddenOrMissing,undefinedCount,unavailable,
  duration:entries.reduce((s,e)=>s+e.duration,0),editedDuration:entries.reduce((s,e)=>s+e.duration/e.rate,0)};
}
