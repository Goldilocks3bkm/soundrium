// G3b-B1 research CPU adapter. The existing full-frame painter consumes these
// exact immutable cells; only the old duplicate cell extraction is skipped.
// Local object planning still uses the original function at the same style,
// phase and actual terrain. No local-object reuse or GPU changes in this B1.
import {LIVE_CPU_DIRTY_CELL_CACHE_VERSION} from './m10-live-cpu-dirty-cell-cache.mjs';
import {LIVE_CPU_CHUNK_PAINTER_VERSION} from './m10-live-cpu-chunk-painter.mjs';
import {planMosaicObject} from './objects-mosaic.mjs';
import {checkAbort} from './long-source-io.mjs';
const assert=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,int=Number.isSafeInteger;
const pause=()=>new Promise(r=>setTimeout(r,0));
export async function prepareLiveCpuSceneFromDirtyCells({world,terrain,style='garden',cellStage},{signal,guard=()=>{},yieldFrame=pause,clock=()=>performance.now(),onChunk=()=>{},chunkItems=128,budgetMs=6}={}){
 assert(world&&Array.isArray(world.nodes)&&world.nodes.length<=360&&['garden','abstract'].includes(style)&&cellStage?.version===LIVE_CPU_DIRTY_CELL_CACHE_VERSION&&cellStage.witness.style===style&&cellStage.witness.lens===world.stats?.lens&&Array.isArray(cellStage.cells)&&Object.isFrozen(cellStage.cells),'Invalid trusted dirty-cell scene');
 assert(int(chunkItems)&&chunkItems>=1&&chunkItems<=512&&finite(budgetMs)&&budgetMs>0&&budgetMs<=16&&[guard,yieldFrame,clock,onChunk].every(x=>typeof x==='function'),'Invalid CPU local plan scheduler');
 // Identical supported-grid assertion and original local plan loop.
 assert(cellStage.cells.length>0||!world.nodes.some(n=>n.zone!=='sky'),'Missing supported terrain cells');
 const local=[],metrics=[];let i=0;
 function check(){checkAbort(signal);guard();checkAbort(signal);}
 async function boundary(){check();await yieldFrame();check();}
 check();
 while(i<world.nodes.length){
  const offset=i,t=clock();
  do{const n=world.nodes[i++],recipe=n.sceneIntent.projection;local.push({n,recipe,plan:planMosaicObject(n,recipe,style==='abstract',terrain)});}while(i<world.nodes.length&&i-offset<chunkItems&&clock()-t<budgetMs);
  const c=Object.freeze({phase:'object-plan',offset,items:i-offset,total:world.nodes.length,ms:clock()-t});metrics.push(c);onChunk(c);check();if(i<world.nodes.length)await boundary();
 }
 if(world.nodes.length)await boundary();check();
 return Object.freeze({version:LIVE_CPU_CHUNK_PAINTER_VERSION,world,terrain,style,cells:cellStage.cells,local:Object.freeze(local),metrics:Object.freeze(metrics)});
}
