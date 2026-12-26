// Browser-local worker; only the newly selected import supplied by caller.
import {prepareM8ChildSource} from './m8-child-store.mjs';
self.onmessage=async({data})=>{
 try{const result=await prepareM8ChildSource(data.file,data.analysis,{onProgress:(progress,detail)=>self.postMessage({progress,detail})});self.postMessage({result});}
 catch(e){self.postMessage({error:e?.message||'短尺度の観測を完了できませんでした。'});}
};
