// Independent future sidecar: observation receipts only, never trust stored numbers as measured truth.
// Not wired into M4.3. No original audio stored or returned by this module.
import {VERSION,observeCommon} from './common-observer.mjs';
import {validateCommonGardenRow} from './common-garden.mjs';
const DB='soundrium-common-observation-receipts-v1',STORE='sidecar',KEY='receipts',SCHEMA='soundrium.common-observation-receipts.v1',MAX_ROWS=128,MAX_SOURCE_ROWS=24;
const scales=[50,250,1000,5000,30000],I=Number.isSafeInteger,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),fail=t=>{throw Error(t);};
const record=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const rowId=(hash,start,end)=>[hash,VERSION,start,end].join(':');
const canon=x=>Array.isArray(x)?'['+x.map(canon).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}':JSON.stringify(x);
async function digest(value){
 if(!globalThis.crypto?.subtle)fail('観測の証拠には安全なSHA環境が必要です。');
 const bytes=new TextEncoder().encode(canon(value)),hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
function validateReceipt(r){
 if(!record(r,['id','sourceHash','sampleRate','frameCount','channels','scaleMs','startTargetFrame','endTargetFrame','observationVersion','resultDigest','verification'])||
 !hex(r.sourceHash)||!hex(r.resultDigest)||r.observationVersion!==VERSION||r.verification!=='requires-explicit-reobservation'||
 !I(r.sampleRate)||r.sampleRate<16000||r.sampleRate>96000||!I(r.frameCount)||r.frameCount<1||r.frameCount>360*r.sampleRate||
 !I(r.channels)||r.channels<1||r.channels>8||!scales.includes(r.scaleMs)||
 !I(r.startTargetFrame)||r.startTargetFrame<0||r.startTargetFrame%(16*r.scaleMs)!==0||
 r.endTargetFrame!==r.startTargetFrame+16*r.scaleMs||r.endTargetFrame>Math.floor(r.frameCount*16000/r.sampleRate)||
 r.id!==rowId(r.sourceHash,r.startTargetFrame,r.endTargetFrame))fail('共通観測receiptの定義/範囲が不正です。');
 return {...r};
}
export const emptyReceipts=()=>({schema:SCHEMA,revision:0,receipts:[]});
export function validateReceipts(doc){
 if(!record(doc,['schema','revision','receipts'])||doc.schema!==SCHEMA||!I(doc.revision)||doc.revision<0||!Array.isArray(doc.receipts)||doc.receipts.length>MAX_ROWS)fail('共通観測receipt台帳が不正です。');
 const ids=new Set(),counts=new Map(),receipts=[];
 for(const r of doc.receipts){const z=validateReceipt(r);if(ids.has(z.id))fail('receiptの重複があります。');ids.add(z.id);const n=(counts.get(z.sourceHash)||0)+1;if(n>MAX_SOURCE_ROWS)fail('録音ごとのreceipt上限を越えています。');counts.set(z.sourceHash,n);receipts.push(z);}
 return {schema:SCHEMA,revision:doc.revision,receipts};
}
export async function receiptFromExplicitObservation(result,descriptor){
 const w=validateCommonGardenRow(result,descriptor);
 return validateReceipt({id:w.id,sourceHash:descriptor.hash,sampleRate:descriptor.sampleRate,frameCount:descriptor.frameCount,channels:descriptor.channels,
 scaleMs:w.scaleMs,startTargetFrame:w.start,endTargetFrame:w.end,observationVersion:VERSION,resultDigest:await digest(result),verification:'requires-explicit-reobservation'});
}
export function addReceipt(doc,receipt){
 const d=validateReceipts(doc),r=validateReceipt(receipt),prior=d.receipts.find(x=>x.id===r.id);
 if(prior){if(canon(prior)!==canon(r))fail('同じ観測receiptの異なる記録は自動上書きできません。');return d;}
 return validateReceipts({...d,receipts:[...d.receipts,r]});
}
export function removeReceipt(doc,id){const d=validateReceipts(doc);return validateReceipts({...d,receipts:d.receipts.filter(r=>r.id!==id)});}
export async function compareExplicitReobservation(receipt,blob,metadata,{signal,onSupplement}={}){
 // This function may only be invoked from explicit original-WAV observation, not on page startup.
 const r=validateReceipt(receipt);
 if(metadata?.sampleRate!==r.sampleRate||metadata?.frameCount!==r.frameCount||metadata?.channels!==r.channels)return {status:'source-metadata-mismatch',observation:null};
 const o=await observeCommon(blob,{sourceHash:r.sourceHash,startTargetFrame:r.startTargetFrame,scaleMs:r.scaleMs,conditionId:'source-only:'+r.sourceHash,expectedMetadata:metadata,signal,onSupplement});
 if(!o.valid||!o.texture?.valid)return {status:'unavailable',observation:null};
 const candidate=await receiptFromExplicitObservation(o,{hash:r.sourceHash,sampleRate:r.sampleRate,frameCount:r.frameCount,channels:r.channels});
 if(candidate.resultDigest!==r.resultDigest)return {status:'different-result',observation:null};
 return {status:'matched-fresh-observation',observation:o};
}
function open(factory=globalThis.indexedDB){
 if(!factory)return Promise.reject(Error('receipt保存領域がありません。'));
 return new Promise((resolve,reject)=>{let dead=false;const q=factory.open(DB,1);
 q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE);};
 q.onsuccess=()=>{if(dead)q.result.close();else resolve(q.result);};
 q.onerror=()=>{dead=true;reject(q.error??Error('receipt保存領域エラー'));};
 q.onblocked=()=>{dead=true;reject(Error('別画面がreceipt保存領域を使用しています。'));};
 });
}
export async function loadReceipts(factory){
 const db=await open(factory);try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),q=tx.objectStore(STORE).get(KEY);let data,error;
  q.onsuccess=()=>{try{data=q.result===undefined?emptyReceipts():validateReceipts(q.result);}catch(e){error=e;tx.abort();}};
  tx.oncomplete=()=>resolve(data);tx.onerror=tx.onabort=()=>reject(error??tx.error??Error('receiptの読み込みを中止しました。'));
 });}finally{db.close();}
}
export async function saveReceipts(next,expected,factory,{requireEmpty=false}={}){
 const clean=validateReceipts(next);
 if(clean.revision!==expected||!I(expected)||expected===Number.MAX_SAFE_INTEGER)fail('receiptの版参照が不正です。');
 const db=await open(factory);try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),q=store.get(KEY);let data,error;
  q.onsuccess=()=>{try{const old=q.result===undefined?emptyReceipts():validateReceipts(q.result);
   if(old.revision!==expected)fail('別画面でreceiptが変更されました。再読み込みしてください。');
   if(requireEmpty&&old.receipts.length)fail('移行先の証書台帳が空ではありません。');
   data=validateReceipts({...clean,revision:expected+1});store.put(data,KEY);
  }catch(e){error=e;tx.abort();}};
  tx.oncomplete=()=>resolve(data);tx.onerror=tx.onabort=()=>reject(error??tx.error??Error('receiptの保存を中止しました。'));
 });}finally{db.close();}
}
