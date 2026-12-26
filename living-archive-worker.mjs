// Read-only worker: no database, network, playback, or source files.
import {verifyLivingExport,MAX_LIVING_PACK_BYTES} from './living-export.mjs';
export async function verifyArchiveInput(input){
 if(input instanceof Blob){if(input.size>MAX_LIVING_PACK_BYTES)throw Error('archive-size');input=await input.text();}
 if(typeof input!=='string'||input.length>MAX_LIVING_PACK_BYTES||new TextEncoder().encode(input).length>MAX_LIVING_PACK_BYTES)throw Error('archive-size');
 return verifyLivingExport(input);
}
if(typeof self!=='undefined'&&typeof self.postMessage==='function'&&typeof document==='undefined'){
 self.onmessage=async ({data})=>{
  const {jobId,input}=data??{};
  try{const pack=await verifyArchiveInput(input);self.postMessage({jobId,pack})}
  catch(e){self.postMessage({jobId,error:e?.message==='archive-size'?'archive-size':'archive-unverified'})}
 };
}
