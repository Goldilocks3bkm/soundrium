// Bounded detached ordinary-Blob page execution. Call only AFTER full SHA and
// trusted long header verification. No durable writes here.
const abortError=()=>Object.assign(Error('観測を中断しました。'),{name:'AbortError'});
export function ordinaryBlob(x){
 return x instanceof Blob&&[Blob.prototype,typeof File==='function'?File.prototype:Blob.prototype].includes(Object.getPrototypeOf(x))&&
 x.slice===Blob.prototype.slice&&!Object.hasOwn(x,'size');
}
export function openLongPagePool({workers,WorkerClass=globalThis.Worker,signal,timeoutMs=180000}={}){
 if(!Number.isSafeInteger(workers)||workers!==2||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw RangeError('invalid bounded long worker plan');
 if(signal?.aborted)throw abortError();
 if(typeof WorkerClass!=='function')return null;
 const states=[];let terminal=null,closed=false,id=0;
 const shutdown=e=>{
  if(closed)return;closed=true;terminal=e??abortError();
  for(const s of states){s.active?.finish(terminal);s.w.onmessage=s.w.onerror=s.w.onmessageerror=null;try{s.w.terminate()}catch{}}
 };
 const onAbort=()=>shutdown(abortError());
 signal?.addEventListener('abort',onAbort,{once:true});
 try{
  for(let i=0;i<workers;i++){
   const s={w:new WorkerClass(new URL('./long-page-worker.mjs',import.meta.url),{type:'module'}),active:null};states.push(s);
   s.w.onmessage=({data:m})=>{
    if(!s.active||m?.id!==s.active.id){shutdown(Error('long page worker identity mismatch'));return}
    if(m.error||!m.result){shutdown(Error(typeof m.error==='string'?m.error:'invalid long page response'));return}
    s.active.finish(null,m.result);
   };
   s.w.onerror=()=>shutdown(Error('long page worker failed'));
   s.w.onmessageerror=()=>shutdown(Error('long page worker response could not be read'));
  }
 }catch(e){signal?.removeEventListener('abort',onAbort);shutdown(e);if(signal?.aborted)throw abortError();return null}
 const assertHealthy=()=>{if(signal?.aborted)throw abortError();if(closed)throw terminal};
 return {
  run(blob,options){
   return new Promise((resolve,reject)=>{
    try{assertHealthy();if(!ordinaryBlob(blob))throw Error('ordinary immutable Blob required');}
    catch(e){reject(e);return}
    const s=states.find(x=>!x.active);if(!s){const e=Error('long page worker capacity mismatch');shutdown(e);reject(e);return}
    const myId=++id;let finished=false,timer=null;
    const finish=(err,value)=>{if(finished)return;finished=true;clearTimeout(timer);s.active=null;err?reject(err):resolve(value)};
    s.active={id:myId,finish};timer=setTimeout(()=>shutdown(Error('long page observation timeout')),timeoutMs);
    try{s.w.postMessage({id:myId,blob,options});}catch(e){shutdown(e);}
   })
  },
  assertHealthy,close(){signal?.removeEventListener('abort',onAbort);shutdown();}
 }
}
