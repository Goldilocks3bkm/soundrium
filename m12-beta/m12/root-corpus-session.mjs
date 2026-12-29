// The original application's single M12 corpus session. The session owns a
// worker job, not a renderer; the latest committed packet is not a promise
// that a new scene has been displayed.
export function rootCorpusBudget(preset='balanced',deviceMemory=globalThis.navigator?.deviceMemory){
 const device=Number(deviceMemory)||4,mult=preset==='light'?.4:preset==='fine'?1.6:1,rows=Math.round(Math.max(250,Math.min(1800,device*180))*mult);
 return {rows,pairs:Math.floor(rows*(rows-1)/2),bytes:Math.round(Math.min(32,Math.max(4,device*2))*1024*1024*mult)};
}
export function createRootCorpusSession({worker=new Worker(new URL('./corpus-worker.mjs',import.meta.url),{type:'module'}),budgets=rootCorpusBudget()}={}){
 const subscribers=new Set();let seq=0,pending=null,closed=false,latest=null,catalog=null,plan=null,error=null,progress=null;
 const snapshot=()=>({active:pending?.kind??null,latest,catalog,plan,error,progress,closed});
 const emit=()=>{for(const fn of subscribers)try{fn(snapshot());}catch{}};
 function finish(m){
  if(!pending||m?.id!==pending.id)return;
  if(m.kind==='progress'){progress=m;emit();return;}
  if(!['result','error','legacy-plan','original','fringe-original','stereo','legacy-art','world-export','grain-original','score','score-original','synth-input','microscope','fringe-microscope'].includes(m.kind))return;
  const job=pending;pending=null;progress=null;
  if(m.kind==='error'){error=m.message??'観測処理が未確認です。';if(m.snapshot?.catalog)catalog=m.snapshot.catalog;if(m.snapshot?.packet)latest=m.snapshot.packet;job.reject(Error(error));}
  else{error=null;if(m.kind==='legacy-plan')plan=m.plan;else if(m.kind==='result'){if(m.catalog)catalog=m.catalog;if(Object.hasOwn(m,'packet'))latest=m.packet;if(job.kind==='legacy-copy')plan=null;}job.resolve(m);}
  emit();
 }
 worker.onmessage=({data})=>finish(data);
 worker.onerror=()=>{if(pending){let j=pending;pending=null;error='観測処理が停止しました。元の世界と保全済み原音を照合してください。';j.reject(Error(error));}progress=null;closed=true;worker.terminate();emit();};
 function send(kind,args={}){
  if(closed)return Promise.reject(Error('観測処理を開き直してください。'));
  if(pending)return Promise.reject(Error('前の観測処理が進行中です。'));
  if(kind==='legacy-copy'&&(args.confirmed!==true||args.expectedRevision!==plan?.legacyRevision))return Promise.reject(Error('コピーする従来世界を先に確認してください。'));
  const id=++seq;error=null;progress=null;
  return new Promise((resolve,reject)=>{pending={id,kind,resolve,reject};emit();try{worker.postMessage({...args,id,kind,budgets:args.budgets??budgets});}catch(e){pending=null;error=String(e.message??e);emit();reject(e);}});
 }
 function cancel(){if(!pending)return false;worker.postMessage({id:pending.id,kind:'cancel'});return true;}
 function dispose(){if(closed)return;closed=true;if(pending){pending.reject(Error('観測画面を閉じました。保全済み原音の照合が必要です。'));pending=null;}worker.terminate();emit();subscribers.clear();}
 return {snapshot,send,cancel,subscribe(fn){subscribers.add(fn);fn(snapshot());return ()=>subscribers.delete(fn);},dispose};
}
