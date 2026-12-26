import {SHEET_WORKER_PROTOCOL,sheetTerrainDigest} from './m7-sheet-worker-protocol.mjs';
import {buildTerrain} from './terrain-mosaic.mjs';
import {buildM7R2RenderPlan} from './m7r2-regional-plan.mjs';
import {M7_SHEETS_VERSION} from './m7-terrain-sheets-plan.mjs';
export async function executeSheetJob(job){
 if(job?.protocol!==SHEET_WORKER_PROTOCOL||!job.model||!job.binding)throw Error('sheet-worker-protocol');
 const terrain=buildTerrain(job.model,job.binding.style);
 try{
  const digest=await sheetTerrainDigest(terrain);
  if(digest!==job.digest)throw Error('sheet-terrain-mismatch');
  const plan=buildM7R2RenderPlan(job.model,terrain,job.binding.style,{includeRegional:job.binding.includeRegional});
  if(plan!==null&&plan.version!==M7_SHEETS_VERSION)throw Error('sheet-plan-version-mismatch');
  return {protocol:SHEET_WORKER_PROTOCOL,binding:job.binding,digest,plan};
 }finally{terrain.traverse(n=>{n.geometry?.dispose();for(const m of Array.isArray(n.material)?n.material:[n.material])m?.dispose();});}
}
if(typeof self!=='undefined')self.onmessage=async ({data})=>{
 try{self.postMessage(await executeSheetJob(data));}
 catch(e){self.postMessage({protocol:SHEET_WORKER_PROTOCOL,binding:data?.binding,error:e?.message??'sheet-worker-failed'});}
};
