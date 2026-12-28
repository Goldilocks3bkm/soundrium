// G1: preserve the legacy builder's exact operations/order while letting the
// browser service input and paint between independent preparation stages.
// A stage may still be expensive; this is not a claim of 4ms geometry work.
export function abortPreparation(signal){
 if(signal?.aborted){const e=Error('観測を中断しました。');e.name='AbortError';throw e;}
}
export function exhaustPreparation(iterator){
 try{for(;;){const step=iterator.next();if(step.done)return step.value;}}
 finally{iterator.return?.();}
}
export function yieldPreparationFrame(env=globalThis){
 return new Promise(resolve=>{
  let done=false,frame=null,timer=null;
  const finish=()=>{if(done)return;done=true;if(frame!==null)env.cancelAnimationFrame?.(frame);if(timer!==null)env.clearTimeout(timer);resolve();};
  // Hidden or unsupported rAF must not strand a completed import.
  if(!env.requestAnimationFrame||env.document?.hidden){timer=env.setTimeout(finish,0);return;}
  timer=env.setTimeout(finish,60);
  frame=env.requestAnimationFrame(()=>{frame=null;if(!done){env.clearTimeout(timer);timer=env.setTimeout(finish,0);}});
 });
}
export function yieldCooperativePreparationTask(env=globalThis){return new Promise(resolve=>env.setTimeout(resolve,0));}
// Cooperative stages provide finer safe boundaries, not promised task times.
// Coalesce cheap items, and give the event loop a turn once the time budget is
// consumed. Legacy stages retain their previous frame-yield behavior.
export async function runStagedPreparation(iterator,{signal,isCurrent=()=>true,onStage=()=>{},yieldFrame=yieldPreparationFrame,yieldTask=yieldCooperativePreparationTask,cooperativeBudgetMs=4,now=()=>performance.now()}={}){
 const check=()=>{abortPreparation(signal);if(!isCurrent()){const e=Error('観測の世代または世界の版が変わりました。');e.name='AbortError';throw e;}};
 try{
  if(!Number.isFinite(cooperativeBudgetMs)||cooperativeBudgetMs<=0)throw RangeError('Invalid cooperative preparation budget');
  check();
  await yieldFrame();
  let sliceStarted=now();
  for(;;){
   check();
   const started=now(),step=iterator.next(),durationMs=now()-started;
   // If a stage aborts synchronously while returning a completed candidate,
   // the caller receives it, checks its signal and releases its resources.
   if(step.done)return step.value;
   onStage({...step.value,durationMs});
   if(step.value?.cooperative===true){
    if(now()-sliceStarted>=cooperativeBudgetMs){await yieldTask();sliceStarted=now();}
   }else{await yieldFrame();sliceStarted=now();}
  }
 }finally{iterator.return?.();}
}
