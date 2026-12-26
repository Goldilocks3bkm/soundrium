// Dedicated worker: authorized local Blob -> exact stored numeric Stereo observations.
// No network, media playback, source export or persistence.
import {analyzeStereoSourceBlob,STEREO_VERSION,MAX_STEREO_ROWS} from './stereo-observer.mjs';
import {MAX_SOURCE_SECONDS as MAX_SECONDS,MAX_SOURCE_BYTES as MAX_BYTES} from './source-limits.mjs';
const MAX_ROWS=MAX_STEREO_ROWS,HASH=/^[0-9a-f]{64}$/;
function canonicalRows(a){return [...a.fragments,...(a.shortLedger?Object.values(a.shortLedger.scales).flatMap(s=>s.observations):[]),...(a.shortLedger?.residual?[a.shortLedger.residual]:[])];}
function selectRows(a,intervalIds){
 if(!a||typeof a.hash!=='string'||!HASH.test(a.hash)||!Number.isSafeInteger(a.sampleRate)||a.sampleRate<1000||a.sampleRate>192000||!Number.isSafeInteger(a.frameCount)||a.frameCount<1||a.frameCount>a.sampleRate*MAX_SECONDS||!Array.isArray(a.fragments))throw Error('保存済み元録音・観測台帳が不正です。');
 const rows=canonicalRows(a),map=new Map();if(rows.length>MAX_ROWS)throw Error('Stereo観測数上限を超えています。');
 for(const r of rows){if(typeof r?.id!=='string'||map.has(r.id)||!Number.isSafeInteger(r.startFrame)||!Number.isSafeInteger(r.endFrame)||r.startFrame<0||r.endFrame<=r.startFrame||r.endFrame>a.frameCount)throw Error('元録音区間が不正です。');map.set(r.id,r);}
 if(intervalIds===undefined||intervalIds===null)return rows;
 if(!Array.isArray(intervalIds)||intervalIds.length>MAX_ROWS||new Set(intervalIds).size!==intervalIds.length||intervalIds.some(id=>typeof id!=='string'||!map.has(id)))throw Error('保存済み観測ではない区間を指定できません。');return intervalIds.map(id=>map.get(id));
}
function complete(result,analysis,rows){return result?.version===STEREO_VERSION&&result.manifest?.complete===true&&result.source?.hash===analysis.hash&&result.manifest.sourceHash===analysis.hash&&Array.isArray(result.observations)&&result.observations.length===rows.length&&result.observations.every((o,i)=>o?.id===rows[i].id&&o.sourceHash===analysis.hash&&o.support?.startFrame===rows[i].startFrame&&o.support?.endFrame===rows[i].endFrame);}
export function createStereoWorkerHandler({send,run=analyzeStereoSourceBlob}={}){
 if(typeof send!=='function'||typeof run!=='function')throw TypeError('worker send/run required');let current=null;
 function cancel(reason='cancelled'){if(!current)return;const job=current;current=null;job.controller.abort();send({type:'cancelled',jobId:job.id,reason});}
 async function handle(message){
  if(!message||typeof message.jobId!=='string'||!message.jobId||message.jobId.length>128)return;
  if(message.type==='cancel'){if(current?.id===message.jobId)cancel();return;}if(message.type!=='start')return;if(current)cancel('superseded');
  const {jobId,file,analysis,intervalIds}=message;let rows;
  try{if(!(file instanceof Blob)||file.size<12||file.size>MAX_BYTES)throw Error('上限100MiB以内の元WAVが必要です。');rows=selectRows(analysis,intervalIds);}catch(e){send({type:'error',jobId,error:e.message||'Stereo観測の入力が不正です。'});return;}
  const job={id:jobId,controller:new AbortController()};current=job;
  try{if(current!==job||job.controller.signal.aborted)return;let previous=-1;
   const result=await run(file,{analysis,intervals:rows,signal:job.controller.signal,onProgress:(progress,detail)=>{if(current!==job||job.controller.signal.aborted)return;const p=Number.isFinite(progress)?Math.max(0,Math.min(1,progress)):previous;if(p<previous)return;previous=p;send({type:'progress',jobId,progress:p,detail:{done:detail?.done??0,total:rows.length,phase:detail?.phase??'observing'}});}});
   if(current!==job||job.controller.signal.aborted)return;if(!complete(result,analysis,rows))throw Error('元録音またはStereo観測範囲が一致しません。');current=null;send({type:'result',jobId,result});
  }catch(e){if(current!==job)return;current=null;send({type:e?.name==='AbortError'?'cancelled':'error',jobId,error:e?.message||'Stereo観測に失敗しました。'});}
 }
 return {handle,cancel,getCurrentId:()=>current?.id??null};
}
if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope){const h=createStereoWorkerHandler({send:m=>globalThis.postMessage(m)});globalThis.addEventListener('message',e=>{void h.handle(e.data);});}
