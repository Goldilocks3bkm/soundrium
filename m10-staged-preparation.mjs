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
export async function runStagedPreparation(iterator,{signal,onStage=()=>{},yieldFrame=yieldPreparationFrame}={}){
 try{
  abortPreparation(signal);
  await yieldFrame();
  for(;;){
   abortPreparation(signal);
   const started=performance.now(),step=iterator.next(),durationMs=performance.now()-started;
   // If a stage aborts synchronously while returning a completed candidate,
   // the caller receives it, checks its signal and releases its resources.
   if(step.done)return step.value;
   onStage({...step.value,durationMs});
   await yieldFrame();
  }
 }finally{iterator.return?.();}
}
