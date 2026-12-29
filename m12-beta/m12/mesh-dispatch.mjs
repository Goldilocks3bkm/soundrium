// One mesh worker slot plus one lazy latest intent. A posted synchronous mesh
// cannot be interrupted, but stale backlog is never posted behind it. Capture
// and observation workers are not involved.
export function createMeshDispatch({post,onReply,onError=()=>{}}){
 let current=null,next=null,closed=false,settling=false;
 const valid=j=>!!j&&!closed&&j.isCurrent();
 function prune(){if(next&&!valid(next))next=null;}
 function finishPreparation(job,payload){
  if(current!==job)return;
  prune();
  if(!valid(job)||next){current=null;drain();return;}
  if(!payload){current=null;
   // A newer intent may have been cancelled after async preparation
   // noticed it. Recover the still-current configuration, not a stale job.
   if(job.superseded&&valid(job)){next=job;drain();return;}
   onError(job.id,Error('mesh preparation produced no payload'));drain();return;
  }
  try{job.posted=true;post(payload);}catch(e){current=null;onError(job.id,e);drain();}
 }
 function failPreparation(job,e){if(current!==job)return;current=null;if(valid(job))onError(job.id,e);drain();}
 function drain(){
  if(closed||settling||current)return;prune();if(!next)return;
  const job=next;next=null;current=job;job.posted=false;job.superseded=false;
  try{const result=job.prepare(()=>{prune();if(current!==job||!valid(job))return false;if(next){job.superseded=true;return false;}return true;});if(result&&typeof result.then==='function')Promise.resolve(result).then(p=>finishPreparation(job,p),e=>failPreparation(job,e));else finishPreparation(job,result);}
  catch(e){failPreparation(job,e);}
 }
 return {
  submit(job){if(closed||!valid(job))return false;next=job;drain();return true;},
  prune(){prune();drain();},
  reply(message){if(!current||!current.posted||message?.id!==current.id)return false;
   const job=current;current=null;settling=true;try{if(valid(job))onReply(message);}finally{settling=false;drain();}return true;},
  reset(){current=null;next=null;},dispose(){closed=true;current=null;next=null;},
  stats:()=>({inFlight:current?.id??null,posted:current?.posted===true,pending:next?.id??null})
 };
}
