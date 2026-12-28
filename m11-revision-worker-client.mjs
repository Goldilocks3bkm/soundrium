// Dedicated per-job two-phase protocol. A constructor/unsupported fallback is
// chosen by the caller BEFORE start. After postMessage, no serial retry.
const hash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const tokens=m=>m&&hash(m.observationToken)&&hash(m.intentToken);
const event=e=>e&&['A','B','D','G'].includes(e.kind)&&Array.isArray(e.affectedIds)&&Array.isArray(e.witnessIds)&&e.evidence&&typeof e.evidence==='object';
const sane=m=>m?.type==='after'?tokens(m)&&Object.keys(m).length===3:m?.type==='result'?Object.keys(m).length===3&&tokens(m.before)&&Object.keys(m.before).length===2&&Array.isArray(m.evidence)&&m.evidence.every(event):false;
export function createRevisionWorkerSession(worker,{env=globalThis,timeoutMs=120000}={}){
 let stage='idle',pending=null,timer=null,failure=null,closed=false;
 const doc=env.document;
 const clear=()=>{if(timer!==null){env.clearTimeout(timer);timer=null;}};
 const dispose=()=>{if(closed)return;closed=true;clear();doc?.removeEventListener('visibilitychange',reset);env.removeEventListener?.('pagehide',pagehide);worker.onmessage=worker.onerror=worker.onmessageerror=null;try{worker.terminate();}catch{}};
 const fail=e=>{if(closed)return;failure=e instanceof Error?e:Error(String(e));stage='failed';const p=pending;pending=null;dispose();p?.reject(failure);};
 const reset=()=>{clear();if(!pending||closed||doc?.hidden)return;timer=env.setTimeout(()=>fail(Error('年輪の観測応答がありません。保存済みの世界を保持します。')),timeoutMs);};
 const pagehide=()=>fail(Error('ページを離れたため年輪の観測は未確認です。'));
 doc?.addEventListener('visibilitychange',reset);env.addEventListener?.('pagehide',pagehide);
 worker.onmessage=({data})=>{if(closed)return;if(data?.type==='error'){fail(Error(typeof data.error==='string'?data.error:'年輪の観測処理が失敗しました。'));return;}
  if(!pending||data?.type!==pending.expected||!sane(data)){fail(Error('年輪の観測応答の順序または形式を確認できません。'));return;}
  const p=pending;pending=null;clear();stage=data.type==='after'?'after-ready':'finished';if(stage==='finished')dispose();p.resolve(data);
 };
 worker.onerror=()=>fail(Error('年輪の観測Workerを続けられませんでした。'));
 worker.onmessageerror=()=>fail(Error('年輪の観測応答を読み取れませんでした。'));
 const send=(input,from,to,expected)=>{
  if(closed||stage!==from)return Promise.reject(failure??Error('年輪の観測世代が不正です。'));
  stage=to;const promise=new Promise((resolve,reject)=>{pending={resolve,reject,expected};});reset();try{worker.postMessage(input);}catch(e){fail(e);}return promise;
 };
 return {after:input=>send({type:'start',input},'idle','after-running','after'),continue:()=>send({type:'continue'},'after-ready','before-running','result'),cancel:()=>fail(Error('年輪の観測を中断しました。'))};
}
