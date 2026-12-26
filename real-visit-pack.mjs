// Portable companion metadata only. No WAV bytes, output, playback, or core writes.
import {inspectVisitAsset,validateVisits,saveVisits,loadVisits} from './real-visit-store.mjs';
import {MAX_PROJECT_ASSETS} from './source-limits.mjs';
const VERSION='soundrium.real-visit-pack.v1',MAX_BYTES=512*1024;
const H=/^[a-f0-9]{64}$/,hash=x=>typeof x==='string'&&H.test(x),int=x=>Number.isSafeInteger(x)&&x>=0;
const keys=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const fail=m=>{throw Error(m)};
const encode=x=>new TextEncoder().encode(x);
function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string'||typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(x&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x)))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 fail('記憶パックの値が不正です。');
}
const eq=(a,b)=>canonical(a)===canonical(b);
async function digest(body){const bytes=encode(canonical(body));if(bytes.byteLength>MAX_BYTES)fail('記憶パックが大きすぎます。');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function sourceOrder(order){
 if(!Array.isArray(order)||!order.length||order.length>MAX_PROJECT_ASSETS||order.some(h=>!hash(h))||new Set(order).size!==order.length)fail('原録音順が不正です。');
 return order.slice();
}
function proof(p){
 if(!keys(p,['sha','pcm','format','bits','rate','channels','frames'])||!hash(p.sha)||!hash(p.pcm)||![1,3].includes(p.format)||![16,24,32].includes(p.bits)||p.format===3&&p.bits!==32||!int(p.rate)||p.rate<1000||p.rate>192000||!int(p.channels)||p.channels<1||p.channels>8||!int(p.frames)||p.frames<1||p.frames>p.rate*360)fail('原録音の照合値が不正です。');
 return {...p};
}
function checkBody(b){
 if(!keys(b,['version','coreSourceOrder','sourceCoreRevision','proofs','visits'])||b.version!==VERSION||!int(b.sourceCoreRevision)||b.sourceCoreRevision===0)fail('実訪問パックの版が未対応です。');
 const order=sourceOrder(b.coreSourceOrder);
 if(!Array.isArray(b.proofs)||b.proofs.length!==order.length)fail('全原録音の照合値がありません。');
 const proofs=b.proofs.map(proof);if(!proofs.every((p,i)=>p.sha===order[i]))fail('原録音順と照合値の対応が不正です。');
 const map=new Map(proofs.map(p=>[p.sha,p])),visits=validateVisits(b.visits);
 for(const p of visits.pairs){if(!map.has(p.a)||!map.has(p.b)||!eq(p.proofA,map.get(p.a))||!eq(p.proofB,map.get(p.b)))fail('実訪問と原録音照合値が一致しません。');}
 return {version:VERSION,coreSourceOrder:order,sourceCoreRevision:b.sourceCoreRevision,proofs,visits};
}
export async function validateVisitPack(raw){
 if(!keys(raw,['version','coreSourceOrder','sourceCoreRevision','proofs','visits','checksum'])||!hash(raw.checksum))fail('実訪問パックの形式が不正です。');
 const {checksum,...body}=raw,clean=checkBody(body);
 if(await digest(clean)!==checksum)fail('実訪問パックのチェックサムが一致しません。');
 return {...clean,checksum};
}
export async function readVisitPack(file){
 if(!(file instanceof Blob)||file.size>MAX_BYTES||file.size<2)fail('実訪問パックは512KiB以下のJSONです。');
 let raw;try{raw=JSON.parse(await file.text())}catch{fail('実訪問パックJSONを読み込めませんでした。');}
 return validateVisitPack(raw);
}
function abort(signal){if(signal?.aborted)fail('実訪問パックの照合を中止しました。');}
async function snapshot({readCore,getAssets}){
 const c=await readCore();if(!int(c?.revision)||c.revision<1)fail('空の世界です。元音付きしおりを先に復元してください。');
 const order=sourceOrder(c.assetOrder),assets=getAssets();
 if(!(assets instanceof Map)||!eq(order,[...assets.keys()]))fail('表示中の世界と保存済み原録音順が一致しません。');
 return {revision:c.revision,order,assets:new Map(assets)};
}
function sameSnapshot(a,b){return a.revision===b.revision&&eq(a.order,b.order)&&a.order.every(h=>a.assets.get(h)===b.assets.get(h));}
async function rehash(s,{signal,inspect,onProgress}){
 const proofs=[];for(const h of s.order){abort(signal);const p=proof(await inspect(s.assets.get(h),{signal}));if(p.sha!==h)fail('元録音のSHAが一致しません。');proofs.push(p);onProgress?.(proofs.length,s.order.length);}
 abort(signal);return proofs;
}
export async function makeVisitPack(state,{readCore,getAssets,readState=loadVisits,inspect=inspectVisitAsset,signal,onProgress}={}){
 const visits=validateVisits(state),ctx={readCore,getAssets},s=await snapshot(ctx);
 if(!visits.pairs.every(p=>s.assets.has(p.a)&&s.assets.has(p.b)))fail('未接続の実訪問があります。原音がすべて揃うまで移行パックは作成できません。記録は保持します。');
 const proofs=await rehash(s,{signal,inspect,onProgress});
 if(!sameSnapshot(s,await snapshot(ctx))||!eq(visits,validateVisits(await readState())))fail('照合中に世界または実訪問が更新されました。再度確認してください。');
 abort(signal);
 const body=checkBody({version:VERSION,coreSourceOrder:s.order,sourceCoreRevision:s.revision,proofs,visits});
 return {...body,checksum:await digest(body)};
}
const ticket=new WeakMap();
// Preview is read-only. Token is bound to actual verified Blob-bearing assets,
// current core CAS and empty destination sidecar revision; no imported CAS reuse.
export async function previewVisitPack(raw,{readCore,getAssets,readState=loadVisits,inspect=inspectVisitAsset,signal,onProgress}={}){
 const pack=await validateVisitPack(raw),ctx={readCore,getAssets},s=await snapshot(ctx),current=validateVisits(await readState());
 if(current.pairs.length)fail('既存の実訪問記録があります。上書きや結合は行いません。');
 if(!eq(s.order,pack.coreSourceOrder))fail('原録音のSHAと順序が移行元の世界と一致しません。');
 const proofs=await rehash(s,{signal,inspect,onProgress});
 if(!eq(proofs,pack.proofs))fail('原WAVまたはPCMペイロードが移行元の照合記録と一致しません。');
 if(!sameSnapshot(s,await snapshot(ctx))||!eq(current,validateVisits(await readState())))fail('照合中に世界または実訪問が更新されました。');
 abort(signal);
 const counts={sameOuting:0,derived:0,laterSame:0,laterDifferent:0,provisional:0};
 for(const p of pack.visits.pairs){counts[p.kind==='same-outing'?'sameOuting':p.kind==='derived'?'derived':p.kind==='later-same-place'?'laterSame':'laterDifferent']++;if(p.kind==='later-same-place'&&(p.chain!=='same'||p.processing!=='same'))counts.provisional++;}
 const preview=Object.freeze({sourceCoreRevision:pack.sourceCoreRevision,localCoreRevision:s.revision,sourceVisitRevision:pack.visits.revision,
  sourceCount:s.order.length,pairCount:pack.visits.pairs.length,counts:Object.freeze(counts),pairs:Object.freeze(pack.visits.pairs.map(p=>Object.freeze({a:p.a,b:p.b,kind:p.kind,chain:p.chain,processing:p.processing})))});
 ticket.set(preview,{pack,ctx,s,current,readState});
 return preview;
}
export async function applyVisitPack(preview,{confirm=false,signal,saveState=(n,r)=>saveVisits(n,r,undefined,{requireEmpty:true})}={}){
 const t=ticket.get(preview);if(!t||confirm!==true)fail('表示された内容を本人が確認してください。');
 abort(signal);
 if(!sameSnapshot(t.s,await snapshot(t.ctx))||!eq(t.current,validateVisits(await t.readState())))fail('プレビュー後に世界または実訪問が更新されました。照合し直してください。');
 abort(signal);
 ticket.delete(preview);
 // The imported revision is informational: destination CAS starts from its own
 // empty state revision. requireEmpty is checked inside the writer transaction.
 const next=validateVisits({...t.pack.visits,revision:t.current.revision});
 const saved=await saveState(next,t.current.revision);
 // No cross-DB atomic commit. If changed mid-commit, preserve the confirmed
 // SHA-bound sidecar but do not imply it currently matches the whole world.
 let coreStillCurrent=false;try{coreStillCurrent=sameSnapshot(t.s,await snapshot(t.ctx));}catch{}
 return {saved,coreStillCurrent};
}
