import {createRevisionAppendJob} from './m11-revision-context.mjs';
const job=createRevisionAppendJob();
self.onmessage=async({data})=>{
 try{self.postMessage(await job(data));}
 catch(e){self.postMessage({type:'error',error:e?.message??'年輪の観測を完了できませんでした。'});}
};
