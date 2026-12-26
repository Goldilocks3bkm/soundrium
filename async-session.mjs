// One request owns one worker. Hidden time is never counted as a stall.
export function workerRequest(worker,payload,{signal,accept=()=>true,decode,onProgress=()=>{},timeoutMs=120000,env=globalThis}={}){
 const doc=env.document;let done=false,timer=null,finish,settle;const clear=()=>{if(timer!==null)env.clearTimeout(timer);timer=null;};
 const reset=()=>{clear();if(done||doc?.hidden)return;timer=env.setTimeout(()=>finish(Error('観測から応答がありません。中断しました。')),timeoutMs);};
 const abort=()=>{const e=Error('観測を中断しました。');e.name='AbortError';finish(e);};
 const promise=new Promise((resolve,reject)=>{settle={resolve,reject};});
 finish=(error,value)=>{if(done)return;done=true;clear();signal?.removeEventListener('abort',abort);doc?.removeEventListener('visibilitychange',reset);
 worker.onmessage=worker.onerror=worker.onmessageerror=null;try{worker.terminate()}catch{}
 error?settle.reject(error):settle.resolve(value);};
 if(signal?.aborted){abort();return {promise,cancel:abort};}
 signal?.addEventListener('abort',abort,{once:true});doc?.addEventListener('visibilitychange',reset);
 worker.onmessage=e=>{try{if(!accept(e.data))return;const m=decode(e.data);if(m?.kind==='progress'){reset();onProgress(m);return;}if(m?.kind==='result'){finish(null,m.value);return;}finish(Error(m?.error||'観測応答の形式を確認できません。'));}catch(e){finish(e);}};
 worker.onerror=()=>finish(Error('観測処理を続けられませんでした。'));
 worker.onmessageerror=()=>finish(Error('観測結果を読み取れませんでした。'));
 reset();try{worker.postMessage(payload)}catch(e){finish(e);}
 return {promise,cancel:abort};
}
// The play call must happen during the explicit gesture; timeout does not start
// playback or retry. Cancellation releases the pending await even if the UA hangs.
export function boundedPlay(audio,{timeoutMs=15000,env=globalThis}={}){
 let timer=null,done=false,settle;const promise=new Promise((resolve,reject)=>{settle={resolve,reject};});
 const finish=(error)=>{if(done)return;done=true;if(timer!==null)env.clearTimeout(timer);timer=null;error?settle.reject(error):settle.resolve();};
 timer=env.setTimeout(()=>finish(Error('再生開始の応答がありません。')),timeoutMs);
 try{Promise.resolve(audio.play()).then(()=>finish(),finish);}catch(e){finish(e);}
 return {promise,cancel:()=>finish(Error('再生を中断しました。'))};
}
