import {readSourceHeader,hashSourceBlob} from './long-source-io.mjs';
import {observeArchive} from './observer-structure.mjs';
export const VERSION='soundrium.real-visits.v1',DB='soundrium-real-visits-v1';
const H=/^[0-9a-f]{64}$/,hash=x=>typeof x==='string'&&H.test(x),int=x=>Number.isSafeInteger(x)&&x>=0;
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),keys=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(t=>Object.hasOwn(x,t));
const choices=new Set(['same-outing','derived','later-same-place','later-different-place']);
const comparison=new Set(['same','different','unknown']);
const fail=m=>{throw Error(m)};
export const emptyVisits=()=>({version:VERSION,revision:0,pairs:[]});
const pairKey=(a,b)=>[a,b].sort().join(':');
function proof(p){
 if(!keys(p,['sha','pcm','format','bits','rate','channels','frames'])||!hash(p.sha)||!hash(p.pcm)||![1,3].includes(p.format)||![16,24,32].includes(p.bits)||p.format===3&&p.bits!==32||!int(p.rate)||p.rate<1000||p.rate>192000||!int(p.channels)||p.channels<1||p.channels>8||!int(p.frames)||!p.frames)fail('原音の照合記録が不正です。');
 return {...p};
}
// Header-independent exact byte payload gate, not decoded cross-format/crop
// identification. Even differently tagged/encoded formats with same byte
// payload are conservatively blocked, rather than falsely counted.
export async function inspectVisitAsset(asset,{signal}={}){
 const file=asset?.file;if(!hash(asset?.hash)||!(file instanceof Blob))fail('元録音が見つかりません。');
 const w=await readSourceHeader(file,{signal}),sha=await hashSourceBlob(file,{signal});
 if(sha!==asset.hash||w.frameCount!==asset.analysis?.frameCount||w.sampleRate!==asset.analysis?.sampleRate||w.channels!==asset.analysis?.channels)fail('元録音のSHAまたは支持が一致しません。');
 const pcm=await hashSourceBlob(file.slice(w.dataOffset,w.dataOffset+w.length),{signal});
 return proof({sha,pcm,format:w.format,bits:w.bits,rate:w.sampleRate,channels:w.channels,frames:w.frameCount});
}
export function validateVisits(raw){
 if(!keys(raw,['version','revision','pairs'])||raw.version!==VERSION||!int(raw.revision)||!Array.isArray(raw.pairs)||raw.pairs.length>250)fail('実訪問の記録形式が不正です。元録音は変更しません。');
 const pairs=[],seen=new Set(),parent=new Map(),digests=new Map();
 const root=a=>{if(!parent.has(a))parent.set(a,a);let p=a;while(parent.get(p)!==p)p=parent.get(p);return p;};
 const union=(a,b)=>{a=root(a);b=root(b);if(a!==b)parent.set(b,a);};
 for(const p of raw.pairs){
  if(!keys(p,['a','b','kind','chain','processing','independentConfirmed','proofA','proofB'])||!hash(p.a)||!hash(p.b)||p.a===p.b||!choices.has(p.kind)||!comparison.has(p.chain)||!comparison.has(p.processing)||typeof p.independentConfirmed!=='boolean')fail('実訪問の組が不正です。');
  const k=pairKey(p.a,p.b);if(seen.has(k))fail('同じ録音の組が重複しています。');seen.add(k);
  const later=p.kind.startsWith('later-');
  if(later!==p.independentConfirmed||!later&&(p.chain!=='unknown'||p.processing!=='unknown'))fail('録音機会の確認内容が矛盾しています。');
  const pa=proof(p.proofA),pb=proof(p.proofB);if(pa.sha!==p.a||pb.sha!==p.b)fail('原音の照合先が不正です。');
  for(const v of [pa,pb]){if(digests.has(v.sha)&&JSON.stringify(digests.get(v.sha))!==JSON.stringify(v))fail('同じ原音への照合結果が矛盾しています。');digests.set(v.sha,v);}
  if(!later)union(p.a,p.b);
  pairs.push({...p,proofA:pa,proofB:pb});
 }
 const owners=new Map();for(const p of digests.values()){if(owners.has(p.pcm))union(p.sha,owners.get(p.pcm));else owners.set(p.pcm,p.sha);}
 const edges=new Map();
 for(const p of pairs){if(!p.kind.startsWith('later-'))continue;const a=root(p.a),b=root(p.b);
  if(a===b)fail('同じPCM・編集由来・同じ外出と別日再訪の確認が矛盾します。');
  if(!edges.has(a))edges.set(a,new Set());edges.get(a).add(b);
 }
 const done=new Set(),active=new Set();function walk(v){if(active.has(v))fail('別日の前後関係が矛盾しています。');if(done.has(v))return;active.add(v);for(const n of edges.get(v)??[])walk(n);active.delete(v);done.add(v);}
 for(const a of edges.keys())walk(a);
 return {version:VERSION,revision:raw.revision,pairs};
}
export function setVisitPair(state,p){
 const n=validateVisits(state),k=pairKey(p.a,p.b);n.pairs=n.pairs.filter(x=>pairKey(x.a,x.b)!==k);n.pairs.push(p);return validateVisits(n);
}
export function removeVisitPair(state,a,b){
 const n=validateVisits(state);n.pairs=n.pairs.filter(x=>pairKey(x.a,x.b)!==pairKey(a,b));return validateVisits(n);
}
export function describeVisitPair(p,assets){
 const a=assets.get(p.a),b=assets.get(p.b);
 if(!a||!b)return {state:'unavailable',reason:'原録音未接続',support:null,rarity:null};
 const matches=(asset,v)=>asset.hash===v.sha&&asset.analysis?.hash===v.sha&&asset.analysis?.frameCount===v.frames&&asset.analysis?.sampleRate===v.rate&&asset.analysis?.channels===v.channels;
 if(!matches(a,p.proofA)||!matches(b,p.proofB))return {state:'unavailable',reason:'元録音のSHA・支持と保存済み確認が一致しません',support:null,rarity:null};
 if(p.kind==='same-outing'||p.kind==='derived')return {state:'same-visit',reason:p.kind==='derived'?'同じ録音に由来する編集・再保存':'同じ外出・録音機会',support:null,rarity:null};
 if(p.kind==='later-different-place')return {state:'different-place',reason:'本人確認した別日の別の場所',support:null,rarity:null};
 if(p.proofA.pcm===p.proofB.pcm)return {state:'unavailable',reason:'同一PCM',support:null,rarity:null};
 if(p.chain!=='same'||p.processing!=='same')return {state:'provisional',reason:'本人確認した別日の同じ場所。録音系・処理の比較条件は未確定',support:null,rarity:null};
 if(p.proofA.rate!==p.proofB.rate||p.proofA.channels!==p.proofB.channels||p.proofA.bits!==p.proofB.bits||p.proofA.format!==p.proofB.format)return {state:'unavailable',reason:'録音形式と支持が異なるため比較不能',support:null,rarity:null};
 return {state:'eligible',reason:'本人確認した別日の同じ場所・同等の録音系/処理（統計独立性は未証明）',support:null,rarity:null};
}
// Per-pair support only, never summing pairs into independent visits.
// Scope = current annotation, query's known ingest-prefix. No date inference.
export function supportForPair(p,assets,rows,selected){
 const d=describeVisitPair(p,assets);if(d.state!=='eligible'||selected?.sourceHash!==p.b)return d;
 const i=rows.findIndex(r=>r.id===selected.id&&r.sourceHash===p.b);
 if(i<0)return {...d,reason:'選択した観測区間は未対応',support:null,rarity:null};
 const prefix=rows.slice(0,i).filter(r=>r.sourceHash===p.a&&r.numericOnly===false);
 const q=rows[i];if(q.numericOnly!==false)return {...d,support:null,rarity:null};
 const v=observeArchive(q,prefix,{visitOf:r=>r.sourceHash===p.a?'earlier':r.sourceHash===p.b?'later':null}).visitSupport;
 return {...d,support:v?.valid?{K:v.exposureK,tested:v.evidence[0]?.testedIds??[],supported:v.supportingVisits===1}:null};
}
function open(factory=globalThis.indexedDB){
 if(!factory)return Promise.reject(Error('実訪問の保存領域が利用できません。'));
 return new Promise((resolve,reject)=>{let stopped=false;const req=factory.open(DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('sidecar'))req.result.createObjectStore('sidecar')};req.onsuccess=()=>stopped?req.result.close():resolve(req.result);req.onerror=()=>{stopped=true;reject(req.error)};req.onblocked=()=>{stopped=true;reject(Error('別の画面が実訪問の記録を使用中です。'))}});
}
export async function loadVisits(factory){
 const db=await open(factory);try{return await new Promise((resolve,reject)=>{const tx=db.transaction('sidecar','readonly'),q=tx.objectStore('sidecar').get('visits');let value; q.onsuccess=()=>{try{value=q.result===undefined?emptyVisits():validateVisits(q.result)}catch(e){reject(e);tx.abort()}};tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(tx.error??Error('実訪問の読み込みを中止しました。'));});}finally{db.close()}
}
export async function saveVisits(next,expected,factory,{requireEmpty=false}={}){
 const clean=validateVisits(next);if(clean.revision!==expected||!int(expected)||expected===Number.MAX_SAFE_INTEGER)fail('実訪問の版参照が不正です。');
 const db=await open(factory);try{return await new Promise((resolve,reject)=>{const tx=db.transaction('sidecar','readwrite'),s=tx.objectStore('sidecar'),q=s.get('visits');let value,error;q.onsuccess=()=>{try{const old=q.result===undefined?emptyVisits():validateVisits(q.result);if(old.revision!==expected)fail('別の画面で実訪問が変更されました。再読み込みしてください。');if(requireEmpty&&old.pairs.length)fail('既存の実訪問記録があるため、復元しません。');value=validateVisits({...clean,revision:expected+1});s.put(value,'visits');}catch(e){error=e;tx.abort()}};tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(error??tx.error??Error('実訪問の保存を中止しました。'));});}finally{db.close()}
}
