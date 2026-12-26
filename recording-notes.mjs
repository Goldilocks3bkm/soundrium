// Human-authored labels only; source asset, project revision, observations,
// graph, calibration, score and raw bytes are never written by this module.
export const NOTES_VERSION='soundrium.recording-notes.v2', NOTES_DB='soundrium-recording-notes-v1';
export const LEGACY_NOTES_VERSION='soundrium.recording-notes.v1';
const HASH=/^[a-f0-9]{64}$/,VISIT=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_BYTES=2*1024*1024,keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(t=>Object.hasOwn(x,t));
const text=(t,max,multi=false)=>typeof t==='string'&&t.length<=max&&!(multi?/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/:/[\x00-\x1F\x7F]/).test(t);
const fail=m=>{throw Error(m)};
export function emptyNotes(){return {version:NOTES_VERSION,revision:0,records:[],visits:[]};}
export function validateNotes(raw){
 if(!keys(raw,['version','revision','records','visits'])||![LEGACY_NOTES_VERSION,NOTES_VERSION].includes(raw.version)||!Number.isSafeInteger(raw.revision)||raw.revision<0||!Array.isArray(raw.records)||!Array.isArray(raw.visits)||raw.records.length>1000||raw.visits.length>250)fail('メモ帳の版・形式が未対応です。原本は変更しません。');
 const legacy=raw.version===LEGACY_NOTES_VERSION;
 const hashes=new Set(),visits=new Set(),groups=[],records=[];
 for(const v of raw.visits){if(!keys(v,['id','label'])||typeof v.id!=='string'||!VISIT.test(v.id)||visits.has(v.id)||!text(v.label,80)||!v.label.trim())fail('訪問ラベルが不正です。');visits.add(v.id);groups.push({id:v.id,label:v.label});}
 for(const r of raw.records){if(!keys(r,legacy?['sourceHash','title','note','visitId']:['sourceHash','title','note','visitId','visitConfirmed'])||typeof r.sourceHash!=='string'||!HASH.test(r.sourceHash)||hashes.has(r.sourceHash)||!text(r.title,100)||!text(r.note,2000,true)||r.visitId!==null&&!visits.has(r.visitId)||!legacy&&(typeof r.visitConfirmed!=='boolean'||r.visitConfirmed&&r.visitId===null))fail('録音メモ・訪問参照が不正です。');hashes.add(r.sourceHash);records.push({sourceHash:r.sourceHash,title:r.title,note:r.note,visitId:r.visitId,visitConfirmed:legacy?false:r.visitConfirmed});}
 const clean={version:NOTES_VERSION,revision:raw.revision,records,visits:groups};
 if(new TextEncoder().encode(JSON.stringify(clean)).byteLength>MAX_BYTES)fail('メモ帳の容量上限を超えています。');return clean;
}
export function noteFor(notes,hash){return notes.records.find(r=>r.sourceHash===hash)??{sourceHash:hash,title:'',note:'',visitId:null,visitConfirmed:false};}
export function titleFor(notes,asset){const t=noteFor(notes,asset.hash).title;return t.trim()?t:asset.name;}
export function describeNotes(notes,assets){const n=validateNotes(notes),have=new Set(assets.map(a=>a.hash));return {attached:n.records.filter(r=>have.has(r.sourceHash)),orphaned:n.records.filter(r=>!have.has(r.sourceHash)),visits:n.visits.map(v=>({...v,attachedCount:n.records.filter(r=>r.visitId===v.id&&have.has(r.sourceHash)).length,confirmedCount:n.records.filter(r=>r.visitId===v.id&&r.visitConfirmed&&have.has(r.sourceHash)).length,orphanCount:n.records.filter(r=>r.visitId===v.id&&!have.has(r.sourceHash)).length}))};}
export function editRecordingNote(notes,hash,{title='',note='',visitId=null,newVisitLabel=null,newVisitId=null,visitConfirmed=undefined}={},availableHashes){
 const n=validateNotes(notes);if(typeof hash!=='string'||!HASH.test(hash)||!new Set(availableHashes).has(hash))fail('元録音のSHA-256が確認できません。');
 if(!text(title,100)||!text(note,2000,true))fail('文字数または制御文字が無効です。');
 if(newVisitLabel!==null){if(!text(newVisitLabel,80)||!newVisitLabel.trim()||typeof newVisitId!=='string'||!VISIT.test(newVisitId)||n.visits.some(v=>v.id===newVisitId))fail('新しい訪問ラベルが不正です。');n.visits.push({id:newVisitId,label:newVisitLabel});visitId=newVisitId;}
 if(visitId!==null&&!n.visits.some(v=>v.id===visitId))fail('選んだ訪問ラベルが見つかりません。');
 const prior=noteFor(n,hash);
 // A label edit or a move does not inherit another recording's confirmation.
 // An explicit true applies only to this source SHA and selected visit ID.
 if(visitConfirmed!==undefined&&typeof visitConfirmed!=='boolean')fail('録音機会の確認値が不正です。');
 const confirmed=visitId===null?false:visitConfirmed===undefined?prior.visitId===visitId&&prior.visitConfirmed===true:visitConfirmed;
 if(visitId===null&&visitConfirmed===true)fail('確認する録音機会を選んでください。');
 n.records=n.records.filter(r=>r.sourceHash!==hash);if(title!==''||note!==''||visitId!==null)n.records.push({sourceHash:hash,title,note,visitId,visitConfirmed:confirmed});return validateNotes(n);
}
export function removeVisit(notes,id){const n=validateNotes(notes);if(n.records.some(r=>r.visitId===id))fail('先にこのラベルの割当を外してください。');n.visits=n.visits.filter(v=>v.id!==id);return validateNotes(n);}
export function renameVisit(notes,id,label){const n=validateNotes(notes),v=n.visits.find(v=>v.id===id);if(!v||!text(label,80)||!label.trim())fail('訪問ラベルが不正です。');v.label=label;return validateNotes(n);}
export function previewNotesImport(current,incoming,availableHashes){
 const a=validateNotes(current),b=validateNotes(incoming),have=new Set(availableHashes),merged=structuredClone(a),conflicts=[];
 for(const [list,key] of [['visits','id'],['records','sourceHash']]){const map=new Map(merged[list].map(x=>[x[key],x]));for(const x of b[list]){const old=map.get(x[key]);if(!old){merged[list].push(x);map.set(x[key],x);}else if(JSON.stringify(x)!==JSON.stringify(old))conflicts.push({list,key:x[key],current:old,incoming:x});}}
 return {conflicts,confirmedAttached:b.records.filter(r=>r.visitConfirmed&&have.has(r.sourceHash)).length,confirmedOrphaned:b.records.filter(r=>r.visitConfirmed&&!have.has(r.sourceHash)).length,attached:b.records.filter(r=>have.has(r.sourceHash)).length,orphaned:b.records.filter(r=>!have.has(r.sourceHash)).length,ready:conflicts.length===0,merged:conflicts.length===0?validateNotes(merged):null};
}
export function serializeNotes(notes){return JSON.stringify(validateNotes(notes));}
export async function parseNotes(file){if(!file||!Number.isSafeInteger(file.size)||file.size>MAX_BYTES||typeof file.text!=='function')fail('メモ帳ファイル形式・容量が不正です。');let raw;try{raw=JSON.parse(await file.text());}catch{fail('メモ帳JSONを読み込めませんでした。')}return validateNotes(raw);}
function open(dbFactory=globalThis.indexedDB){
 if(!dbFactory)return Promise.reject(Error('メモ帳保存領域を利用できません。'));
 return new Promise((resolve,reject)=>{let settled=false;const req=dbFactory.open(NOTES_DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('sidecar'))req.result.createObjectStore('sidecar')};req.onsuccess=()=>{if(settled){req.result.close();return;}settled=true;resolve(req.result);};req.onerror=()=>{settled=true;reject(req.error);};req.onblocked=()=>{settled=true;reject(Error('別の画面がメモ帳を使用中です。'));};});
}
export async function loadNotes(dbFactory){
 const db=await open(dbFactory);try{return await new Promise((resolve,reject)=>{const tx=db.transaction('sidecar','readonly'),req=tx.objectStore('sidecar').get('notes');let value;req.onsuccess=()=>{try{value=req.result===undefined?emptyNotes():validateNotes(req.result);}catch(e){reject(e);tx.abort();}};tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(tx.error??Error('メモ帳の読み込みを中止しました。'));});}finally{db.close();}
}
export async function saveNotes(next,expectedRevision,dbFactory){
 const clean=validateNotes(next);if(clean.revision!==expectedRevision||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)fail('メモ帳の版参照が不正です。');
 const db=await open(dbFactory);try{return await new Promise((resolve,reject)=>{const tx=db.transaction('sidecar','readwrite'),s=tx.objectStore('sidecar'),req=s.get('notes');let saved,err;req.onsuccess=()=>{try{const old=req.result===undefined?emptyNotes():validateNotes(req.result);if(old.revision!==expectedRevision)fail('別の画面でメモ帳が変更されました。再読込してください。');saved=validateNotes({...clean,revision:old.revision+1});s.put(saved,'notes');}catch(e){err=e;tx.abort();}};tx.oncomplete=()=>resolve(saved);tx.onerror=tx.onabort=()=>reject(err??tx.error??Error('メモ帳を保存できませんでした。'));});}finally{db.close();}
}

/** Ephemeral copies only. An imported measurement cannot self-elect as human
 * visit evidence. Notes v1 normalize to all-false in memory. This does not
 * establish statistical independence between distinct groups. */
export function visitEvidenceRows(fragments,notes){
 const n=validateNotes(notes),confirmed=new Map(n.records.filter(r=>r.visitConfirmed&&r.visitId!==null).map(r=>[r.sourceHash,r.visitId]));
 if(!Array.isArray(fragments))throw TypeError('観測行の配列が必要です。');
 return fragments.map(f=>{
  if(!f||typeof f!=='object'||Array.isArray(f))throw TypeError('観測行が不正です。');
  const group=f.numericOnly===false&&typeof f.sourceHash==='string'&&HASH.test(f.sourceHash)?confirmed.get(f.sourceHash):null;
  return {...f,visitGroup:group??null,visitGroupConfirmed:group!==null&&group!==undefined};
 });
}
