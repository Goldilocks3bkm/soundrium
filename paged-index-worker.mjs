import {createCheckedBackupIndex,listPagedPointSummaries} from './paged-index.mjs';
import {createPagedIndexStore} from './paged-index-store.mjs';
import {MAX_BACKUP_BYTES} from './world-backup.mjs';
// Dedicated index-only Worker; production DB and original audio are untouched.
let ready=null,origin=null,builtRecord=null,job=null,store=null;
const send=m=>self.postMessage(m),getStore=()=>store??=createPagedIndexStore();
async function describe(built,{id,signal,stored=false}){
 const {reader,checked,scoreCount,sourceCount}=built,points=built.points??await listPagedPointSummaries(reader,{signal});
 if(signal.aborted)throw Object.assign(Error('中断'),{name:'AbortError'});
 ready=reader;origin=stored?'stored':'memory';builtRecord=stored?null:built;
 const r=reader.root;send({jobId:id,type:'ready',origin,summary:{version:r.version,scope:r.scope,revision:r.revision,pointCounts:r.pointCounts,sourceCount,scoreCount,rawBytes:r.rawBytes,totalIndexBytes:r.totalIndexBytes,pageCount:r.pages.length,digest:r.digest,checked},points});
}
self.onmessage=async ({data:m})=>{
 const id=m?.jobId;
 if(m?.type==='cancel'){if(job?.id===id)job.abort.abort();return}
 if(job){send({jobId:id,error:'busy'});return}
 if(!['build','query','store-status','save-index','open-index','discard-index'].includes(m?.type))return;
 const abort=new AbortController(),j={id,abort};job=j;
 try{
  if(m.type==='build'){
   ready=null;origin=null;builtRecord=null;if(!(m.file instanceof Blob)||m.file.size>MAX_BACKUP_BYTES)throw Error('しおりの容量上限を超えています。');
   const built=await createCheckedBackupIndex(m.file,{signal:abort.signal,onSourceProgress:(done,total)=>send({jobId:id,type:'progress',phase:'source',done,total}),onProgress:x=>send({jobId:id,type:'progress',phase:x.phase??'pages',...x})});
   await describe(built,{id,signal:abort.signal});
  }else if(m.type==='store-status'){
   send({jobId:id,type:'store-status',status:await getStore().status()});
  }else if(m.type==='save-index'){
   if(!builtRecord||origin!=='memory')throw Error('元しおりから照合した一時索引が必要です。');
   const status=await getStore().saveCheckedIndex({root:builtRecord.reader.root,readVerifiedPage:builtRecord.readVerifiedPage,checked:builtRecord.checked},{confirmed:m.confirmed===true,expectedGeneration:m.expectedGeneration,signal:abort.signal,onProgress:x=>send({jobId:id,type:'save-progress',...x})});
   // A successful durable root publish is not followed by a required status read.
   send({jobId:id,type:'saved-index',status});
  }else if(m.type==='open-index'){
   ready=null;origin=null;builtRecord=null;const loaded=await getStore().openCommitted({signal:abort.signal});
   await describe(loaded,{id,signal:abort.signal,stored:true});
  }else if(m.type==='discard-index'){
   const status=await getStore().discard(m.expected,{confirmed:m.confirmed===true}),drop=origin==='stored';if(drop){ready=null;origin=null;builtRecord=null}
   send({jobId:id,type:'discarded-index',status,drop});
  }else{
   if(!ready)throw Error('先にしおりの点検か保存索引の再開を行ってください。');
   const result=await ready.queryExact(m.id,{lens:m.lens,topK:360,signal:abort.signal,onProgress:p=>{if(p.processed%16===0||p.processed===p.total)send({jobId:id,type:'query-progress',...p})}});
   send({jobId:id,type:'query-result',result});
  }
 }catch(e){
  const stale=origin==='stored'&&e.code==='conflict';if(stale){ready=null;origin=null;builtRecord=null}
  send({jobId:id,type:e.name==='AbortError'?'cancelled':'error',error:e.message??'点検できませんでした。',code:e.code??null,stale});
 }finally{if(job===j)job=null;}
};
