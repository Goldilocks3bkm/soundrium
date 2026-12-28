// Private G0b SHA overlap. No canonical ID or preview packet until whole
// original SHA. Exactly one unbound page per lane waiting for that proof.
import {analyzeWavBlob} from './m10-audio-analysis.mjs';
import {checkAbort} from './long-source-io.mjs';
import {assembleOverlap} from './m11-analysis-overlap-assemble.mjs';
// High-resource route only. Short files were slower in native A/B; keep
// previous serial/parallel behavior below the measured size or core budget.
export const OVERLAP_MIN_BYTES=10*1024*1024;
export function shouldOverlap(source,cores){return source instanceof Blob&&source.size>=OVERLAP_MIN_BYTES&&Number.isSafeInteger(cores)&&cores>=8;}
const abortError=()=>Object.assign(Error('観測を中断しました。'),{name:'AbortError'});
export async function analyzeOverlapBlob(blob,{signal,workers=4,chunkSeconds=5,onProgress,metadataBudgetBytes,knownHashes,previewProgress=false,WorkerClass=globalThis.Worker,timeoutMs=null,onRoute=()=>{}}={}){
 checkAbort(signal);const serial=reason=>{onRoute({mode:'serial',reason});return analyzeWavBlob(blob,{signal,onProgress,metadataBudgetBytes,knownHashes,previewProgress});};
 if(!Number.isSafeInteger(workers)||workers<1||workers>4)throw RangeError('invalid worker count');
 if(timeoutMs!==null&&(!Number.isFinite(timeoutMs)||timeoutMs<=0))throw RangeError('invalid worker timeout');
 if(workers===1||typeof WorkerClass!=='function')return serial(workers===1?'low-cpu':'nested-worker-unavailable');
 const states=[];let ended=false,terminal=null,sequence=0;
 function shutdown(e=abortError()){if(ended)return;ended=true;terminal=e;for(const s of states){s.active?.finish(e);s.worker.onmessage=s.worker.onerror=s.worker.onmessageerror=null;try{s.worker.terminate()}catch{}}}
 const onAbort=()=>shutdown(abortError());signal?.addEventListener('abort',onAbort,{once:true});
 try{
  try{for(let i=0;i<workers+1;i++){
   const s={worker:new WorkerClass(new URL('./m11-analysis-overlap-worker.mjs',import.meta.url),{type:'module'}),active:null,index:i};states.push(s);
   s.worker.onmessage=({data:m})=>{
    if(!s.active||m?.id!==s.active.id)return shutdown(Error('観測応答IDが不一致'));
    if(m.kind==='hash-progress'){if(s.index!==0||!Number.isSafeInteger(m.hashed)||!Number.isSafeInteger(m.total)||m.hashed<0||m.hashed>m.total)return shutdown(Error('SHA進捗が不正'));s.active.progress?.(m.hashed,m.total);return;}
    if(m.error||!m.result)return shutdown(Error(m.error||'観測応答が空'));
    s.active.finish(null,m.result);
   };
   s.worker.onerror=()=>shutdown(Error('観測処理を続けられませんでした。'));s.worker.onmessageerror=()=>shutdown(Error('観測応答を読み取れませんでした。'));
  }}catch(e){shutdown(e);checkAbort(signal);return serial('nested-worker-constructor-failed');}
  onRoute({mode:'sha-overlap',workers,hashWorkers:1,chunkSeconds});
  const call=(s,kind,source,options,progress)=>new Promise((resolve,reject)=>{
   if(ended)return reject(terminal??abortError());if(!s||s.active)return reject(Error('worker capacity mismatch'));
   const id=++sequence;let done=false,timer=null;
   function finish(err,value){if(done)return;done=true;if(timer!==null)clearTimeout(timer);s.active=null;err?reject(err):resolve(value);}
   s.active={id,finish,progress};if(timeoutMs!==null)timer=setTimeout(()=>shutdown(Error('観測応答がありません。')),timeoutMs);
   try{s.worker.postMessage({id,kind,blob:source,options})}catch(e){shutdown(e)}
  });
  return await assembleOverlap(blob,{runHash:(b,o)=>call(states[0],'hash',b,{},o.onProgress),runRange:(b,{signal:_,...o})=>call(states.slice(1).find(s=>!s.active),'range',b,o),workers,chunkSeconds,signal,onProgress,metadataBudgetBytes,knownHashes,previewProgress,onFailure:shutdown});
 }finally{signal?.removeEventListener('abort',onAbort);shutdown()}
}
