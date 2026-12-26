// Metadata-only pack; never treats imported receipts as measured features.
import {emptyReceipts,validateReceipts,loadReceipts,saveReceipts} from './common-receipt-store.mjs';
import {readSourceHeader,hashSourceBlob,checkAbort} from './long-source-io.mjs';
export const PACK_VERSION='soundrium.common-observation-receipt-pack.v1';
export const MAX_PACK_BYTES=256*1024;
const int=Number.isSafeInteger,hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x),fail=m=>{throw Error(m);};
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
const eq=(a,b)=>canonical(a)===canonical(b),byteSize=s=>new TextEncoder().encode(s).byteLength;
async function digest(x){if(!globalThis.crypto?.subtle)fail('証書パックの照合には安全なSHA環境が必要です。');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(x)))),n=>n.toString(16).padStart(2,'0')).join('');}
const proofKeys=['sha','sampleRate','channels','frameCount','format','bits','blockAlign','dataOffset','dataLength','fmtOffset','fmtLength','sourceByteLength','riffByteLength','channelMask'];
function proof(p){
 if(!keys(p,proofKeys)||!hash(p.sha)||!int(p.sampleRate)||p.sampleRate<16000||p.sampleRate>96000||
 !int(p.channels)||p.channels<1||p.channels>8||!int(p.frameCount)||p.frameCount<1||p.frameCount>p.sampleRate*360||
 ![1,3].includes(p.format)||![16,24,32].includes(p.bits)||(p.format===3&&p.bits!==32)||p.blockAlign!==p.channels*p.bits/8||
 p.dataLength!==p.frameCount*p.blockAlign||!int(p.dataOffset)||p.dataOffset<12||!int(p.fmtOffset)||p.fmtOffset<12||!int(p.fmtLength)||p.fmtLength<16||
 !int(p.sourceByteLength)||p.sourceByteLength>100*1024*1024||!int(p.riffByteLength)||p.riffByteLength>p.sourceByteLength||
 p.dataOffset+p.dataLength>p.riffByteLength||p.fmtOffset+p.fmtLength>p.riffByteLength||
 p.channelMask!==null&&(!int(p.channelMask)||p.channelMask<0||p.channelMask>0xffffffff))fail('元WAV照合値が不正です。');
 return {...p};
}
function cleanBody(b){
 if(!keys(b,['version','sources','receipts'])||b.version!==PACK_VERSION)fail('観測証書パックの版が不正です。');
 const receipts=validateReceipts({...emptyReceipts(),receipts:b.receipts}).receipts;
 if(!receipts.length)fail('空の観測証書パックは取り込めません。');
 const ids=[...new Set(receipts.map(r=>r.sourceHash))].sort();
 if(!Array.isArray(b.sources)||b.sources.length!==ids.length)fail('証書に対応する元WAV照合値が不足しています。');
 const sources=b.sources.map(proof);if(sources.some((p,i)=>p.sha!==ids[i]))fail('元WAVの重複または対応が不正です。');
 const by=new Map(sources.map(p=>[p.sha,p]));
 for(const r of receipts){const p=by.get(r.sourceHash);if(!p||r.sampleRate!==p.sampleRate||r.channels!==p.channels||r.frameCount!==p.frameCount)fail('証書と元WAV照合情報が一致しません。');}
 return {version:PACK_VERSION,sources,receipts};
}
export async function validateReceiptPack(raw){
 if(!keys(raw,['version','sources','receipts','checksum'])||!hash(raw.checksum))fail('観測証書パックの形式が不正です。');
 const {checksum,...body}=raw,clean=cleanBody(body);
 if(await digest(clean)!==checksum)fail('観測証書パックのチェックサムが一致しません。');
 return {...clean,checksum};
}
export async function readReceiptPackText(text){
 if(typeof text!=='string'||text.length<2||byteSize(text)>MAX_PACK_BYTES)fail('観測証書パックは256KiB以下のJSONです。');
 let raw;try{raw=JSON.parse(text)}catch{fail('証書パックのJSONを読めません。');}
 // Strict format rejects duplicate keys, unknown escape representations and non-export formatting.
 if(text.trim()!==JSON.stringify(raw)&&text.trim()!==JSON.stringify(raw,null,2))fail('書き出されたJSONの形式と一致しません。整形せず貼り付けてね。');
 return validateReceiptPack(raw);
}
function assetAt(getAssets,sha){
 const map=getAssets();if(!(map instanceof Map))fail('元WAVの接続を確認できません。');
 const a=map.get(sha),m=a?.analysis;
 if(a?.hash!==sha||!(a.file instanceof Blob)||!m||m.hash&&m.hash!==sha||!int(m.sampleRate)||!int(m.frameCount)||!int(m.channels))fail('参照する元WAVが揃っていません。先に元音付きしおりを復元してね。');
 return {a,blob:a.file,metadata:{sampleRate:m.sampleRate,channels:m.channels,frameCount:m.frameCount,sourceByteLength:m.sourceByteLength??null,layout:m.layout?{...m.layout}:null}};
}
async function inspect(s,sha,{signal}={}){
 const w=await readSourceHeader(s.blob,{signal}),m=s.metadata,l=m.layout;
 if(w.sampleRate!==m.sampleRate||w.frameCount!==m.frameCount||w.channels!==m.channels||(m.sourceByteLength!==null&&m.sourceByteLength!==w.sourceByteLength)||
 l&&(l.dataOffset!==w.dataOffset||l.blockAlign!==w.blockAlign||l.fmtOffset!==w.fmtOffset||l.fmtLength!==w.fmtLength||
 l.dataLength!==undefined&&l.dataLength!==w.length||l.riffByteLength!==undefined&&l.riffByteLength!==w.riffByteLength))fail('元WAVヘッダと保存済み情報が一致しません。');
 if(await hashSourceBlob(s.blob,{signal})!==sha)fail('元WAV SHA-256が一致しません。');
 const p={sha};for(const k of proofKeys.slice(1))p[k]=k==='channelMask'?(w[k]??null):k==='dataLength'?w.length:w[k];
 return proof(p);
}
async function coreSnapshot(readCore,getAssets,ids){
 if(typeof readCore!=='function')fail('保存済み世界の版を確認できません。');
 const c=await readCore(),map=getAssets();
 if(!int(c?.revision)||c.revision<1||!(map instanceof Map)||!Array.isArray(c.assetOrder)||!eq(c.assetOrder,[...map.keys()])||!ids.every(h=>c.assetOrder.includes(h)))fail('保存済み世界と参照元WAVが一致しません。');
 return {revision:c.revision,assetOrder:[...c.assetOrder]};
}
function snapshot(ids,getAssets){return ids.map(sha=>({sha,...assetAt(getAssets,sha)}));}
function sameSnap(s,getAssets){
 try{return s.every(x=>{const y=assetAt(getAssets,x.sha);return x.a===y.a&&x.blob===y.blob&&eq(x.metadata,y.metadata);});}catch{return false;}
}
async function rehash(sn,{signal,onProgress}={}){
 const p=[];for(const x of sn){checkAbort(signal);p.push(await inspect(x,x.sha,{signal}));onProgress?.(p.length,sn.length);}
 checkAbort(signal);return p;
}
export async function makeReceiptPack(state,{getAssets,readCore,readState=loadReceipts,signal,onProgress}={}){
 const doc=validateReceipts(state),ids=[...new Set(doc.receipts.map(r=>r.sourceHash))].sort();
 if(!ids.length)fail('保存済み観測証書がありません。');
 const core=await coreSnapshot(readCore,getAssets,ids),s=snapshot(ids,getAssets),sources=await rehash(s,{signal,onProgress});
 if(!sameSnap(s,getAssets)||!eq(core,await coreSnapshot(readCore,getAssets,ids))||!eq(doc,validateReceipts(await readState())))fail('照合中に元WAVまたは観測証書が変更されました。再確認してね。');
 const clean=cleanBody({version:PACK_VERSION,sources,receipts:doc.receipts});checkAbort(signal);
 return {...clean,checksum:await digest(clean)};
}
const tickets=new WeakMap();
export async function previewReceiptPack(raw,{getAssets,readCore,readState=loadReceipts,signal,onProgress}={}){
 const pack=await validateReceiptPack(raw),doc=validateReceipts(await readState());
 if(doc.receipts.length)fail('移行先の観測証書台帳は空ではありません。上書きや統合はできません。');
 const ids=pack.sources.map(p=>p.sha),core=await coreSnapshot(readCore,getAssets,ids),s=snapshot(ids,getAssets),actual=await rehash(s,{signal,onProgress});
 if(!eq(actual,pack.sources))fail('元WAVの照合値とパックが一致しません。');
 if(!sameSnap(s,getAssets)||!eq(core,await coreSnapshot(readCore,getAssets,ids))||!eq(doc,validateReceipts(await readState())))fail('照合中に元録音または観測証書が変更されました。');
 checkAbort(signal);const handle=Object.freeze({count:pack.receipts.length,sources:pack.sources.length,checksum:pack.checksum});
 tickets.set(handle,{pack,s,core,revision:doc.revision});return handle;
}
export async function commitReceiptPack(handle,{getAssets,readCore,readState=loadReceipts,writeState=(n,e)=>saveReceipts(n,e,undefined,{requireEmpty:true}),signal}={}){
 const t=tickets.get(handle);if(!t)fail('再度パックの照合が必要です。');tickets.delete(handle);
 const doc=validateReceipts(await readState());
 if(doc.receipts.length||doc.revision!==t.revision||!sameSnap(t.s,getAssets)||!eq(t.core,await coreSnapshot(readCore,getAssets,t.pack.sources.map(p=>p.sha))))fail('照合後に元WAVまたは移行先台帳が変わりました。再確認してね。');
 checkAbort(signal);
 const next=validateReceipts({...emptyReceipts(),revision:doc.revision,receipts:t.pack.receipts});
 // Atomic requireEmpty is checked by actual store transaction, not only this preview.
 return writeState(next,doc.revision,{requireEmpty:true});
}
