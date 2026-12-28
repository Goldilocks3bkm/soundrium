// Explicit user-run diagnostic. No microphone call, network, audio playback,
// persistence requests, import or source mutation.
import {preflightImport} from './import-preflight.mjs';
import {summarizeDImportIssue,capacityCheckLines} from './m11-d-capacity.mjs';
import {readSourceHeader,hashSourceBlob,checkAbort} from './long-source-io.mjs';
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_PROJECT_AUDIO_BYTES,MAX_PROJECT_FRAGMENTS,MAX_PROJECT_METADATA_BYTES} from './source-limits.mjs';
import {CAPTURE_MAX_SECONDS,CAPTURE_MAX_BYTES} from './capture-wav.mjs';
const mib=n=>Number.isFinite(n)?(n/1048576).toFixed(2)+' MiB':'不明';
const known=v=>v===true?'対応あり（未実試験）':v===false?'見つからない':'不明';
const el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e};
const btn=(t,action)=>{const e=el('button',t);e.type='button';e.onclick=action;return e};
const safeNumber=n=>Number.isFinite(n)&&n>=0?n:null;
export async function captureCapabilities(env=globalThis){
 const nav=env.navigator??{},storage=nav.storage;
 // Capability presence is NOT proof of usable permission, device or persistence.
 const out={secure:typeof env.isSecureContext==='boolean'?env.isSecureContext:null,microphoneApi:typeof nav.mediaDevices?.getUserMedia==='function',audioContext:typeof (env.AudioContext||env.webkitAudioContext)==='function',audioWorklet:typeof env.AudioWorkletNode==='function',worker:typeof env.Worker==='function',indexedDB:!!env.indexedDB,quotaBytes:null,usageBytes:null,persisted:null,basis:'capability and storage estimate only; microphone/recording/IDB writes NOT tested'};
 try{const s=await storage?.estimate?.();out.quotaBytes=safeNumber(s?.quota);out.usageBytes=safeNumber(s?.usage)}catch{}
 try{const p=await storage?.persisted?.();out.persisted=typeof p==='boolean'?p:null}catch{}
 return out;
}
export async function inspectImportCandidate(file,{assets=[],meta={},signal}={}){
 // Ask the exact import preflight first (its original priority/order).
 // Header-only facts, when available, supplement rather than replace its verdict.
 let plan=null,issue=null;
 try{plan=await preflightImport(file,{assets,meta,signal})}
 catch(e){if(e?.name==='AbortError')throw e;issue=summarizeDImportIssue(e)}
 checkAbort(signal);
 let facts=null;
 try{const h=await readSourceHeader(file,{signal});checkAbort(signal);
  facts={bytes:file.size,rate:h.sampleRate,channels:h.channels,bits:h.bits,format:h.format===3?'IEEE Float':'PCM',frames:h.frameCount,seconds:h.frameCount/h.sampleRate,riffBytes:h.riffByteLength};
 }catch(e){if(e?.name==='AbortError'||!issue)throw e;}
 return {facts,plan,readiness:issue?facts?'capacity-refused':'preflight-refused':'header-and-capacity-only',problem:issue?.message??null,checks:issue?.checks??[]};
}
export async function checkSourceIdentity(file,{knownHashes=[],signal,onProgress}={}){
 await readSourceHeader(file,{signal});const sha256=await hashSourceBlob(file,{signal,onProgress});return {sha256,duplicate:knownHashes.includes(sha256),basis:'whole selected file SHA-256, not sample quality or observation validation'};
}
export function mountCaptureDiagnostics(container,{getContext,blocked=()=>false,env=globalThis}={}){
 if(typeof getContext!=='function')throw TypeError('Project snapshot callback required');
 let destroyed=false,file=null,job=null,result=null,lastContext=null,capability=null,identityResult=null,reportURL=null;
 const details=el('details',undefined,'info-card');details.append(el('summary','録音・取込の点検（録音を開始しない）'),el('p','端末の対応機能・保存容量の目安と、追加前のWAVヘッダを点検します。マイク許可、実マイク、録音、原音再生、端末への保存は行いません。','note'));
 const caps=el('p','未点検'),probe=btn('端末の対応状況を確認',async()=>{if(destroyed)return;probe.disabled=true;try{const c=await captureCapabilities(env);if(destroyed)return;capability=c;report.disabled=!!job;caps.textContent='安全なページ: '+known(c.secure)+' ／ マイクAPI: '+known(c.microphoneApi)+' ／ AudioContext: '+known(c.audioContext)+' ／ AudioWorklet: '+known(c.audioWorklet)+' ／ Worker: '+known(c.worker)+' ／ IndexedDB: '+known(c.indexedDB)+'。保存推定: '+mib(c.usageBytes)+' / '+mib(c.quotaBytes)+' ／ 永続許可: '+(c.persisted===true?'あり':c.persisted===false?'なし':'不明')+'。実機録音や書込・保存の保証ではありません。'}catch(e){if(!destroyed)caps.textContent=e.message}finally{if(!destroyed)probe.disabled=false}});
 details.append(probe,caps,el('p','アプリ上限: 1録音 '+MAX_SOURCE_SECONDS+'秒・'+mib(MAX_SOURCE_BYTES)+'、世界内の合計 '+MAX_PROJECT_FRAGMENTS+'個の完全1秒窓・'+mib(MAX_PROJECT_AUDIO_BYTES)+'、観測台帳 '+mib(MAX_PROJECT_METADATA_BYTES)+'。録音試験版 '+CAPTURE_MAX_SECONDS+'秒・'+mib(CAPTURE_MAX_BYTES)+'。','note'));
 const input=el('input');input.type='file';input.accept='.wav,audio/wav,audio/x-wav';input.setAttribute('aria-label','点検する元WAV（世界に追加しない）');
 const status=el('p','点検するWAVを選んでください。');status.setAttribute('role','status');const card=el('div',undefined,'info-card');
 const out=el('div');const controls=el('div',undefined,'score-controls');
 const reset=()=>{job?.abort();job=null;result=null;lastContext=null;identityResult=null;out.replaceChildren();inspect.disabled=!file;identity.disabled=true;cancel.disabled=true;report.disabled=!capability};
 function begin(){if(destroyed||!file||job)return null;if(blocked()){status.textContent='現在の世界の状態を確認してから、もう一度点検してください。';return null;}const ctrl=new AbortController();job=ctrl;inspect.disabled=identity.disabled=report.disabled=true;cancel.disabled=false;return ctrl}
 function current(ctrl){return !destroyed&&job===ctrl&&!ctrl.signal.aborted}
 function finish(ctrl){if(job!==ctrl||destroyed)return;job=null;inspect.disabled=!file;identity.disabled=!result?.plan;cancel.disabled=true;report.disabled=!result&&!capability}
 const inspect=btn('ヘッダと現在の世界の容量を点検',async()=>{
  const ctrl=begin();if(!ctrl)return;
  result=null;identityResult=null;out.replaceChildren();status.textContent='選択したWAVのヘッダと保存上限を確認中…';
  try{
   const ctx=getContext();lastContext=ctx;
   const r=await inspectImportCandidate(file,{assets:ctx.assets,meta:ctx.meta,signal:ctrl.signal});if(!current(ctrl))return;
   result=r;report.disabled=false;const f=r.facts;
   if(f)out.append(el('div',f.seconds.toFixed(3)+'秒 · '+f.rate+' Hz · '+f.channels+'ch · '+f.bits+'bit '+f.format),el('div','元ファイル '+mib(f.bytes)+' ／ フレーム '+f.frames+' ／ RIFF範囲 '+mib(f.riffBytes)));
   else out.append(el('div','元ファイル '+mib(file.size)+' ／ ヘッダ情報は未確認'));
   if(r.problem){out.append(el('p','追加判定：'+r.problem));for(const t of capacityCheckLines(r))out.append(el('div',t));}
   if(r.plan){const p=r.plan;out.append(el('div','完全1秒の予定 '+p.completeFragments+'件（既存 '+p.existingFragments+' / '+MAX_PROJECT_FRAGMENTS+'）'),el('div','親なし予定: 50ms '+p.addedShort[50]+'、250ms '+p.addedShort[250]+'、残余 '+p.addedShort.residual),el('div','既存原音 '+mib(p.existingAudioBytes)+' ／ 台帳 '+mib(p.existingMetadataBytes)),el('div','演算の目安 FFT原frame '+p.work.fftFrames+' ／ morphology cells '+p.work.morphologyCells),el('div','台帳予算 '+mib(p.metadataBudgetBytes)+' ／ 解析推定 '+mib(p.estimatedAnalysisBytes)+(p.metadataRisk?'（推定上限注意）':'（推定範囲内）')))}
   status.textContent=r.problem?'追加前の判定で拒否されました。今の世界と選択WAVは変更していません。':'点検完了。ここでは元PCMの品質・観測・保存の成否は未確認。点検時の世界に対する目安です。';
  }catch(e){if(current(ctrl))status.textContent=e.message}
  finally{finish(ctrl)}
 });
 const identity=btn('元WAVのSHA-256も確認（追加・再生なし）',async()=>{
  if(!result?.plan)return;const ctrl=begin();if(!ctrl)return;status.textContent='元ファイルを順に照合中…';
  try{
   const snapshot=lastContext;const found=await checkSourceIdentity(file,{knownHashes:snapshot?.assets?.map(a=>a.hash)??[],signal:ctrl.signal,onProgress:(n,total)=>{if(current(ctrl))status.textContent='元ファイル照合 '+mib(n)+' / '+mib(total)}});
   if(!current(ctrl))return;identityResult={duplicate:found.duplicate,basis:found.basis};out.append(el('p','SHA-256 '+found.sha256),el('div',found.duplicate?'点検時の世界に同じ元WAVの識別子がありました。':'点検時の世界に同一SHAはありません。'));status.textContent='識別子の確認完了。品質・音響観測・保存の成否とは別の確認です。'
  }catch(e){if(current(ctrl))status.textContent=e.message}finally{finish(ctrl)}
 });
 function cancelCheck(){if(job){job.abort();job=null;result=null;lastContext=null;identityResult=null;out.replaceChildren();report.disabled=!capability;status.textContent='中断しました。世界・元WAVは変更していません。';inspect.disabled=!file;identity.disabled=true;cancel.disabled=true}}
 const cancel=btn('点検を中断',cancelCheck);
 input.onchange=()=>{file=input.files?.[0]??null;reset();status.textContent=file?'WAVを選びました。点検ボタンを押すまでファイルを解析しません。':'点検するWAVを選んでください。'};
 const report=btn('点検結果メモを保存（JSON）',()=>{
  if(destroyed||job||!result&&!capability)return;
  const plan=result?.plan?Object.fromEntries(Object.entries(result.plan).filter(([k])=>k!=='knownHashes')):null;
  const payload={version:'soundrium.capture-diagnostic.v1',checkedAt:new Date().toISOString(),capability,source:result?{facts:result.facts,plan,readiness:result.readiness,problem:result.problem,capacityChecks:result.checks}:null,identity:identityResult,
    note:'Header/capacity/capability observations only. No microphone, PCM quality, audio playback, write durability or real-device recording test. File name and hashes omitted.'};
  if(reportURL)URL.revokeObjectURL(reportURL);reportURL=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  const a=el('a');a.href=reportURL;a.download='Soundrium-diagnostic.json';document.body.append(a);a.click();a.remove();
 });report.disabled=true;
 controls.append(inspect,identity,cancel,report);card.append(input,controls,status,out);details.append(card);container.append(details);reset();
 return {cancel:cancelCheck,destroy(){destroyed=true;job?.abort();job=null;file=null;result=null;lastContext=null;if(reportURL)URL.revokeObjectURL(reportURL);reportURL=null;details.remove()}};
}
