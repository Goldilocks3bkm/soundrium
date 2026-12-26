import {validateSourceProvenance,provenanceField} from './source-provenance.mjs';
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_PROJECT_AUDIO_BYTES,MAX_PROJECT_METADATA_BYTES,MAX_PROJECT_ASSETS,MAX_PROJECT_FRAGMENTS} from "./source-limits.mjs";
/** Local-only IndexedDB project storage. No audio processing or reconstruction. */
import {wavInfo,sha256Blob,validateProjectMetadata,normalizeShortSettings,validateWorldSnapshot,checkWorldVersions,normalizeWorldVersions,worldCompatibility,normalizeMigrationHistory,PROJECTION_VERSION,registeredAppearanceVersions,validateRecordedAsset} from "./world-backup.mjs";
import {SHORT_SOURCE_VERSION,SHORT_LEDGER_VERSION,validateShortLedger,shortRows,shortPointLimitOK} from "./short-ledger.mjs";
const DB_NAME='soundrium-local-project-v1', DB_VERSION=1, META_KEY='project';
const HASH=/^[a-f0-9]{64}$/i, CHUNK_BYTES=4*1024*1024;
const HASH_ALGORITHM='sha256-parts-v1';
export class ProjectStoreError extends Error {
 constructor(code,message,cause){super(message,{cause});this.name='ProjectStoreError';this.code=code;}
}
const fail=(code,message,cause)=>new ProjectStoreError(code,message,cause);
function classify(e){
 if(e instanceof ProjectStoreError)return e;
 if(e?.name==='QuotaExceededError')return fail('quota','端末の保存容量が不足しています。以前の世界は保持しました。',e);
 if(e?.name==='ConstraintError')return fail('duplicate','この録音はすでに保存されています。以前の世界は保持しました。',e);
 return fail('storage','端末内の世界を保存・読み込みできませんでした。',e);
}
// An IDB request can remain pending across browser suspension or a broken
// storage backend. A timed-out WRITE is not a confirmed rollback: its caller
// must stop further writes and reconcile a newly read durable snapshot.
const STORAGE_WAIT_MS=30000;
function openDB(){return new Promise((resolve,reject)=>{
 if(!globalThis.indexedDB){reject(fail('unavailable','このブラウザでは端末内保存を利用できません。'));return;}
 let req;try{req=indexedDB.open(DB_NAME,DB_VERSION)}catch(e){reject(classify(e));return;}
 let settled=false;
 const finish=(error,db)=>{if(settled)return false;settled=true;clearTimeout(timer);error?reject(error):resolve(db);return true;};
 const timer=setTimeout(()=>finish(fail('read-timeout','保存領域の応答がありません。元の世界を初期化せず、再読み込みしてください。')),STORAGE_WAIT_MS);
 req.onupgradeneeded=()=>{let db=req.result;if(settled){try{req.transaction.abort()}catch{}return;}if(!db.objectStoreNames.contains('assets'))db.createObjectStore('assets',{keyPath:'hash'});if(!db.objectStoreNames.contains('meta'))db.createObjectStore('meta');};
 req.onerror=()=>finish(classify(req.error));req.onblocked=()=>finish(fail('blocked','別のサウンドリウム画面が保存領域を使用しています。閉じて再試行してください。'));
 req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();if(!finish(null,db))db.close();};
});}
function rw(db){try{return db.transaction(['assets','meta'],'readwrite',{durability:'strict'});}catch(e){if(e instanceof TypeError||e?.name==='NotSupportedError')return db.transaction(['assets','meta'],'readwrite');throw e;}}
function transaction(db,write,run){return new Promise((resolve,reject)=>{
 let tx;try{tx=write?rw(db):db.transaction(['assets','meta'],'readonly');}catch(e){reject(classify(e));return;}
 let result,priorError,settled=false;
 const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value);};
 const timer=setTimeout(()=>{
  finish(fail(write?'write-uncertain':'read-timeout',write?'端末保存の成否を確認できません。この画面を開いたまま元WAVを確保し、保存台帳を確認してください。':'保存領域の応答がありません。元の世界を初期化せず、再読み込みしてください。'));
  try{tx.abort()}catch{/* Completion may already have happened; do not claim rollback. */}
 },STORAGE_WAIT_MS);
 function abort(e){if(!priorError)priorError=classify(e);try{tx.abort()}catch{ /* transaction already ending */ }}
 function request(req,fn){req.onsuccess=()=>{if(settled)return;try{fn(req.result)}catch(e){abort(e)}};req.onerror=()=>{if(!priorError)priorError=classify(req.error);};}
 tx.oncomplete=()=>finish(priorError,result);
 tx.onabort=()=>finish(priorError||classify(tx.error));
 tx.onerror=e=>{if(!priorError)priorError=classify(e.target?.error||tx.error);};
 try{run({assets:tx.objectStore('assets'),meta:tx.objectStore('meta'),request,abort,setResult:v=>{result=v}})}catch(e){abort(e)}
});}
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const sameOrder=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
function validateMeta(meta,legacy=false){
 if(!isObj(meta)||!Array.isArray(meta.assetOrder)||meta.assetOrder.some(h=>typeof h!=='string'||!HASH.test(h))||new Set(meta.assetOrder).size!==meta.assetOrder.length||(!(legacy&&meta.revision===undefined)&&(!Number.isSafeInteger(meta.revision)||meta.revision<1)))throw fail('invalid-meta','保存する世界の録音順が不正です。');
 return meta;
}
function storedMeta(meta){try{return validateMeta(meta,true)}catch(e){throw fail('corrupt','保存済みの世界の台帳が不完全です。自動で初期化しません。',e)}}
function compatibleMeta(meta,options){try{return {...meta,...checkWorldVersions(meta,options),...normalizeShortSettings(meta),appearanceMigrations:normalizeMigrationHistory(meta)}}catch(e){throw fail('world-version',e.message,e)}}
function archivedMeta(meta){try{return {...meta,...normalizeWorldVersions(meta),...normalizeShortSettings(meta),appearanceMigrations:normalizeMigrationHistory(meta)}}catch(e){throw fail('corrupt',e.message,e)}}
function preserveHistory(old,proposed){if(old!==undefined){const v=normalizeWorldVersions(old),n=normalizeWorldVersions(proposed);if(v.appearanceVersion!==n.appearanceVersion||v.projectionVersion!==n.projectionVersion)throw fail('world-version','通常の保存では造形・投影版を変更できません。');}if(JSON.stringify(normalizeMigrationHistory(old))!==JSON.stringify(normalizeMigrationHistory(proposed)))throw fail('conflict','造形規則の履歴は通常の更新では変更できません。');}
function validateAsset(asset){
 const a=asset?.analysis,b=asset?.file,l=a?.layout;
 if(!isObj(asset)||typeof asset.hash!=='string'||!HASH.test(asset.hash)||typeof asset.name!=='string'||!asset.name.trim()||!(b instanceof Blob)||b.size<12||b.size>MAX_SOURCE_BYTES||!isObj(a)||a.hash!==asset.hash||!Array.isArray(a.fragments)||(!a.fragments.length&&a.manifest?.version!==SHORT_SOURCE_VERSION)||!Number.isSafeInteger(a.frameCount)||a.frameCount<1||!Number.isSafeInteger(a.sampleRate)||a.sampleRate<1||a.frameCount>MAX_SOURCE_SECONDS*a.sampleRate||!Number.isSafeInteger(a.channels)||a.channels<1||!isObj(l)||!Number.isSafeInteger(l.dataOffset)||l.dataOffset<0||!Number.isSafeInteger(l.blockAlign)||l.blockAlign<1||!Number.isSafeInteger(l.fmtOffset)||l.fmtOffset<0||!Number.isSafeInteger(l.fmtLength)||l.fmtLength<16||l.fmtOffset+l.fmtLength>b.size||l.dataOffset+a.frameCount*l.blockAlign>b.size||!isObj(a.manifest)||(typeof a.manifest.comparisonDomain!=='string'&&a.manifest.version!==SHORT_SOURCE_VERSION))throw fail('invalid-asset','録音または解析結果が不完全です。');
 let end=0;const ids=new Set();for(const f of a.fragments){if(!isObj(f)||typeof f.id!=='string'||ids.has(f.id)||f.id!==`${asset.hash}:${f.startFrame}:${f.endFrame}`||!Number.isSafeInteger(f.startFrame)||!Number.isSafeInteger(f.endFrame)||f.startFrame<end||f.endFrame<=f.startFrame||f.endFrame>a.frameCount)throw fail('invalid-asset','録音区間の対応が不正です。');ids.add(f.id);end=f.endFrame;}
 try{validateSourceProvenance(asset.provenance,a)}catch(e){throw fail("invalid-asset","元録音の由来情報が不正です。",e)}return asset;
}
function checkRevision(old,proposed){if(proposed.revision!==(old?.revision??0)+1)throw fail('conflict','世界が別の画面で更新されました。再読み込みしてください。');}
function checkShortMarker(meta,rows){const expected=rows.some(r=>r.analysis.shortLedger!==undefined)?SHORT_LEDGER_VERSION:undefined;if(meta.shortLedgerVersion!==expected)throw fail("corrupt","短尺台帳の版参照が一致しません。");}
function checkMetadataBudget(meta,rows){const enc=new TextEncoder(),size=x=>enc.encode(JSON.stringify(x)).byteLength;let bytes=size({kind:"soundrium-world-backup",version:2,meta,assets:[]})+Math.max(0,rows.length-1);for(const r of rows){bytes+=size({hash:r.hash,name:r.name,byteLength:r.file.size,analysis:r.analysis,...provenanceField(r.provenance)});if(bytes>MAX_PROJECT_METADATA_BYTES)throw fail("limit","世界の観測台帳がバックアップ上限を超えます。");}}
function checkAllMetadata(meta,rows){try{if(!keysMatch(rows.map(r=>r.hash),meta.assetOrder))throw Error("録音台帳と実体が一致しません。");const byHash=new Map(rows.map(r=>[r.hash,r]));validateProjectMetadata(meta,meta.assetOrder.map(h=>byHash.get(h)))}catch(e){throw fail("invalid-meta",e.message,e)}}
function checkScore(meta,rows){if(!Array.isArray(meta.score))throw fail("invalid-meta","譜面が不正です。");const ids=new Set(rows.flatMap(r=>[...r.analysis.fragments,...shortRows(r.analysis)].map(x=>x.id)));if(meta.score.length>720||meta.score.some(id=>!ids.has(id)))throw fail("invalid-meta","譜面の観測区間が欠けています。");}
function keysMatch(keys,order){return keys.length===order.length&&order.every(k=>keys.includes(k));}
async function partHashes(blob){
 if(!globalThis.crypto?.subtle)throw fail('unavailable','録音の整合性確認には安全なブラウザ接続が必要です。');
 const hashes=[];for(let off=0;off<blob.size;off+=CHUNK_BYTES){const bytes=await blob.slice(off,Math.min(off+CHUNK_BYTES,blob.size)).arrayBuffer();const h=await crypto.subtle.digest('SHA-256',bytes);hashes.push(Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join(''));}
 return {algorithm:HASH_ALGORITHM,chunkBytes:CHUNK_BYTES,length:blob.size,hashes};
}
async function verifyShortAsset(asset){if(asset.analysis.shortLedger!==undefined||asset.analysis.manifest.version===SHORT_SOURCE_VERSION){const w=await wavInfo(asset.file);validateShortLedger(asset.analysis,w);if(await sha256Blob(asset.file)!==asset.hash)throw fail("corrupt","短尺の元録音SHA-256が一致しません。");}}
async function verifyStored(asset,onProgress){
 try{validateAsset(asset);const i=asset.integrity;if(!isObj(i)||i.algorithm!==HASH_ALGORITHM||i.chunkBytes!==CHUNK_BYTES||i.length!==asset.file.size||!Array.isArray(i.hashes)||i.hashes.length!==Math.ceil(i.length/CHUNK_BYTES)||i.hashes.some(x=>typeof x!=='string'||!HASH.test(x)))throw Error('integrity manifest missing');
  const v=await validateRecordedAsset(asset,{includeIntegrity:true,onProgress});if(!sameOrder(i.hashes,v.integrity.hashes))throw Error('byte hash differs');
  return {hash:v.hash,name:v.name,file:v.file,analysis:v.analysis,...provenanceField(v.provenance)};
 }catch(e){throw fail('corrupt','保存済み録音の欠損または不整合があります。元の記録を残し、自動で置き換えません。',e)}
}
function checkCoreCaps(rows){
 if(!Array.isArray(rows)||rows.length>MAX_PROJECT_ASSETS)throw fail('limit','世界の録音件数上限を超えています。');
 let bytes=0,points=0;
 for(const row of rows){try{validateAsset(row)}catch(e){throw fail('corrupt','保存済み録音の台帳が不完全です。',e)}bytes+=row.file.size;points+=row.analysis.fragments.length;}
 if(bytes>MAX_PROJECT_AUDIO_BYTES||points>MAX_PROJECT_FRAGMENTS||!shortPointLimitOK(rows))throw fail('limit','世界の録音または観測上限を超えています。');
}
// Read-only core snapshot. The ledger, actual keys and (when requested) one
// candidate row are captured in the SAME readonly transaction, never pieced
// together across reads. No hashing or awaiting inside the IDB transaction.
async function readRevisionSnapshot(candidateHash=null){
 const db=await openDB();try{return await transaction(db,false,({assets,meta,request,setResult})=>{
  request(meta.get(META_KEY),m=>{request(assets.getAllKeys(),keys=>{
   if(m===undefined){if(keys.length)throw fail('corrupt','録音と保存台帳が一致しません。');setResult({revision:0,assetOrder:[]});return;}
   storedMeta(m);if(!keysMatch(keys,m.assetOrder))throw fail('corrupt','録音と保存台帳が一致しません。');
   const core={revision:m.revision??0,assetOrder:m.assetOrder.slice()};
   if(candidateHash!==null&&core.assetOrder.includes(candidateHash)){
    request(assets.get(candidateHash),row=>{if(!row||row.hash!==candidateHash)throw fail('corrupt','録音と保存台帳が一致しません。');setResult({...core,row});});
   }else setResult(core);
  })});
 });}finally{db.close();}
}
// Independent display-history sidecars read only keys/metadata, not WAVs.
export async function readProjectRevision(){return readRevisionSnapshot();}

/** Resolve a lost append completion without reloading this tab or writing.
 * The candidate is identified by its actual pending Blob + SHA-256 and the
 * ledger identity immediately BEFORE the attempted append. A ledger hit
 * alone is insufficient: verify the stored full WAV SHA-256 and part hashes,
 * then check the ledger identity again. An external revision conflict never
 * authorizes a retry. Unknown retains the raw pending Blob in the caller.
 */
export async function reconcileUncertainAppend({hash,file,baseRevision,baseAssetOrder}={}){
 let observed=null,ledgerFound=null;
 const unknown=errorCode=>({state:'unknown',revision:observed?.revision??null,assetOrder:observed?.assetOrder.slice()??null,ledgerFound,verifiedOriginal:false,revisionConflict:true,errorCode});
 try{
  if(typeof hash!=='string'||!HASH.test(hash)||!(file instanceof Blob)||file.size<12||file.size>MAX_SOURCE_BYTES||
   !Number.isSafeInteger(baseRevision)||baseRevision<0||!Array.isArray(baseAssetOrder)||
   baseAssetOrder.some(h=>typeof h!=='string'||!HASH.test(h))||new Set(baseAssetOrder).size!==baseAssetOrder.length||baseAssetOrder.includes(hash))
   return unknown('invalid-candidate');
  // Do not let a stale/wrong File or name stand in for the actual attempted WAV.
  if(await sha256Blob(file)!==hash)return unknown('candidate-hash');
  observed=await readRevisionSnapshot(hash);
  const {revision,assetOrder,row}=observed;
  ledgerFound=assetOrder.includes(hash);
  if(!ledgerFound)return {state:'absent',revision,assetOrder:assetOrder.slice(),ledgerFound:false,verifiedOriginal:false,revisionConflict:revision!==baseRevision||!sameOrder(assetOrder,baseAssetOrder)};
  // Matching bytes, not just a matching key, are the condition for release.
  if(!row||row.hash!==hash||row.file?.size!==file.size)return unknown('candidate-identity');
  const verified=await verifyStored(row);
  if(verified.hash!==hash||verified.file.size!==file.size)return unknown('candidate-integrity');
  const current=await readProjectRevision();
  // Hashing may take time. A later update invalidates this observation;
  // the caller can re-check explicitly while retaining the original WAV.
  if(current.revision!==revision||!sameOrder(current.assetOrder,assetOrder))return unknown('revision-changed');
  return {state:'found',revision,assetOrder:assetOrder.slice(),ledgerFound:true,verifiedOriginal:true,
   revisionConflict:revision!==baseRevision+1||!sameOrder(assetOrder,[...baseAssetOrder,hash])};
 }catch(e){return unknown(e?.code||'verification-failed');}
}
/** Restore one exact snapshot. Throws on incomplete/corrupt data; never hides missing assets. */
export async function loadProject(options={}){
 const progress=(event)=>{try{options.onRestoreProgress?.(event)}catch{/* A status callback is not an integrity verdict. */}};
 progress({phase:'read'});
 const db=await openDB();let snapshot;
 try{snapshot=await transaction(db,false,({assets,meta,request,setResult})=>{
  request(meta.get(META_KEY),m=>{request(assets.getAll(),rows=>{
   if(m===undefined){if(rows.length)throw fail('corrupt','録音はありますが世界の台帳がありません。自動で初期化しません。');setResult(null);return;}
   storedMeta(m);const compatible=archivedMeta(m);if(!keysMatch(rows.map(x=>x.hash),m.assetOrder))throw fail('corrupt','世界の台帳と録音が一致しません。欠損した録音を補いません。');
   const map=new Map(rows.map(row=>[row.hash,row]));setResult({assets:m.assetOrder.map(h=>map.get(h)),meta:compatible});
  })});
 });}finally{db.close()}
 if(!snapshot)return null;
 checkCoreCaps(snapshot.assets);checkMetadataBudget(snapshot.meta,snapshot.assets);
 const verified=[],totalBytes=snapshot.assets.reduce((n,r)=>n+r.file.size,0);let bytes=0;
 for(const row of snapshot.assets){
  progress({phase:'verify',index:verified.length+1,count:snapshot.assets.length,bytes,totalBytes});
  verified.push(await verifyStored(row,done=>progress({phase:'verify',index:verified.length+1,count:snapshot.assets.length,bytes:bytes+done,totalBytes})));bytes+=row.file.size;
 }
 progress({phase:'validate'});if(!shortPointLimitOK(verified))throw fail("limit","短尺度の観測上限を超えています。");checkShortMarker(snapshot.meta,verified);checkScore(snapshot.meta,verified);checkAllMetadata(snapshot.meta,verified);
 return {assets:verified,meta:snapshot.meta,compatibility:worldCompatibility(snapshot.meta,options)};
}
/** Append one previously analysed original file and replace metadata atomically. */
export async function appendAsset(asset,meta,options={}){
 validateAsset(asset);validateMeta(meta);const stableMeta=structuredClone(compatibleMeta(meta,options));
 let row;try{row=await validateRecordedAsset(asset,{includeIntegrity:true});}catch(e){throw fail('invalid-asset','元録音または解析台帳が一致しません。追加しません。',e);}
 if(row.analysis.shortLedger!==undefined)stableMeta.shortLedgerVersion=SHORT_LEDGER_VERSION;
 const db=await openDB();try{return await transaction(db,true,({assets,meta,request,setResult})=>{
  request(meta.get(META_KEY),old=>{request(assets.getAll(),storedRows=>{
   checkCoreCaps(storedRows);const keys=storedRows.map(x=>x.hash);if(storedRows.length>=MAX_PROJECT_ASSETS||storedRows.reduce((s,x)=>s+x.file.size,0)+row.file.size>MAX_PROJECT_AUDIO_BYTES||storedRows.reduce((s,x)=>s+x.analysis.fragments.length,0)+row.analysis.fragments.length>MAX_PROJECT_FRAGMENTS||!shortPointLimitOK([...storedRows,row]))throw fail("limit","世界の録音または観測上限を超えています。");
   const order=old===undefined?[]:compatibleMeta(storedMeta(old),options).assetOrder;
   if(!keysMatch(keys,order))throw fail('corrupt','保存済み台帳が不完全です。録音を追加しません。');
   if(order.includes(row.hash))throw fail('duplicate','この録音はすでに保存されています。');
   checkRevision(old,stableMeta);preserveHistory(old,stableMeta);if(old?.shortLedgerVersion===SHORT_LEDGER_VERSION)stableMeta.shortLedgerVersion=SHORT_LEDGER_VERSION;else if(stableMeta.shortLedgerVersion!==undefined&&asset.analysis.shortLedger===undefined)throw fail("invalid-meta","短尺台帳の参照が不正です。");
   checkShortMarker(stableMeta,[...storedRows,row]);checkScore(stableMeta,[...storedRows,row]);checkAllMetadata(stableMeta,[...storedRows,row]);checkMetadataBudget(stableMeta,[...storedRows,row]);
   if(!sameOrder(stableMeta.assetOrder,[...order,row.hash]))throw fail('conflict','世界が別の画面で更新されました。再読み込みしてください。');
   request(assets.add(row),()=>{request(meta.put(stableMeta,META_KEY),()=>setResult(true));});
  })});
 });}finally{db.close()}
}
/** Metadata-only save. Asset list cannot be modified here. */
export async function saveMeta(value,options={}){
 validateMeta(value);const stable=structuredClone(compatibleMeta(value,options)),db=await openDB();try{return await transaction(db,true,({assets,meta,request,setResult})=>{
  request(meta.get(META_KEY),old=>{request(assets.getAll(),storedRows=>{
   checkCoreCaps(storedRows);const keys=storedRows.map(x=>x.hash);
   if(old===undefined)throw fail('conflict','保存済みの世界がありません。');const order=compatibleMeta(storedMeta(old),options).assetOrder;
   if(!keysMatch(keys,order))throw fail('corrupt','保存済み台帳が不完全です。');
   checkRevision(old,stable);preserveHistory(old,stable);if(old?.shortLedgerVersion===SHORT_LEDGER_VERSION)stable.shortLedgerVersion=SHORT_LEDGER_VERSION;else if(stable.shortLedgerVersion!==undefined)throw fail("invalid-meta","短尺台帳の参照が不正です。");
   checkShortMarker(stable,storedRows);checkScore(stable,storedRows);checkAllMetadata(stable,storedRows);checkMetadataBudget(stable,storedRows);
   if(!sameOrder(stable.assetOrder,order))throw fail('conflict','世界が別の画面で更新されました。再読み込みしてください。');
   request(meta.put(stable,META_KEY),()=>setResult(true));
  })});
 });}finally{db.close()}
}
/** Explicit reset only, both stores in the same atomic transaction. */
export async function resetProject(expectedRevision){const db=await openDB();try{return await transaction(db,true,({assets,meta,request,setResult})=>{request(meta.get(META_KEY),old=>{if(expectedRevision!==undefined&&(old?.revision??0)!==expectedRevision)throw fail('conflict','世界が別の画面で更新されました。再読み込みしてください。');request(assets.clear(),()=>request(meta.delete(META_KEY),()=>setResult(true)));});});}finally{db.close()}}

/** Restore a fully verified backup into a genuinely empty database, never overwrite a world.
 * Source revision is informational in the portable file. Local CAS starts at revision 1.
 */
export async function importProject(snapshot,options={}){
 const verified=await validateWorldSnapshot(snapshot,{...options,includeIntegrity:true}),stableMeta={...verified.meta,revision:1};validateMeta(stableMeta);
 const rows=verified.assets;checkCoreCaps(rows);checkMetadataBudget(stableMeta,rows);
 const db=await openDB();try{await transaction(db,true,({assets,meta,request,setResult})=>{
  request(meta.get(META_KEY),old=>{request(assets.getAllKeys(),keys=>{
   if(old!==undefined||keys.length)throw fail('nonempty','保存済みの世界があるため、上書きせず復元を中止しました。');
   // Queue each write only while the transaction is active; completion gates success.
   const addNext=i=>{if(i===rows.length){request(meta.add(stableMeta,META_KEY),()=>setResult(true));return;}request(assets.add(rows[i]),()=>addNext(i+1));};addNext(0);
  })});
 });}finally{db.close()}
 return {assets:verified.assets.map(({integrity,...a})=>a),meta:stableMeta,compatibility:worldCompatibility(stableMeta,options)};
}

/** Explicit, user-confirmed appearance-only migration. The caller should preview and export
 * the archived version first. An incompatible projection is never migrated by this operation.
 * No raw records, analysis, projection calibration, score, display or visibility are written. */
export async function upgradeProjectAppearance({expectedRevision,expectedAppearanceVersion,expectedAssetOrder,targetAppearanceVersion,confirm=false}={},options={}){
 if(confirm!==true||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||typeof expectedAppearanceVersion!=='string'||!Array.isArray(expectedAssetOrder)||!registeredAppearanceVersions(options).includes(targetAppearanceVersion))throw fail('migration-confirmation','旧版を確認し、新しい造形規則への変更を明示的に確定してください。');
 const db=await openDB();try{return await transaction(db,true,({assets,meta,request,setResult})=>{
  request(meta.get(META_KEY),old=>{request(assets.getAll(),storedRows=>{
   checkCoreCaps(storedRows);const keys=storedRows.map(x=>x.hash);
   if(old===undefined)throw fail('conflict','保存済みの世界がありません。');
   const stable=archivedMeta(storedMeta(old)),compat=worldCompatibility(stable,options);
   if(expectedRevision!==stable.revision||expectedAppearanceVersion!==stable.appearanceVersion||!sameOrder(expectedAssetOrder,stable.assetOrder))throw fail('conflict','世界が別の画面で更新されました。再読み込みしてください。');
   if(!keysMatch(keys,stable.assetOrder)||!keys.length)throw fail('corrupt','保存済み台帳が不完全です。');
   if(stable.projectionVersion!==PROJECTION_VERSION||!compat.switchableAppearanceVersions.includes(targetAppearanceVersion))throw fail('world-version','投影版が異なるか、すでに現在の造形規則です。見た目だけの変更は行いません。');
   if(stable.appearanceMigrations.length>=100||stable.revision>=Number.MAX_SAFE_INTEGER)throw fail('limit','移行履歴が上限です。バックアップは保持してください。');
   const next={...stable,revision:stable.revision+1,appearanceVersion:targetAppearanceVersion,appearanceMigrations:[...stable.appearanceMigrations,{from:stable.appearanceVersion,to:targetAppearanceVersion,sourceRevision:stable.revision}]};
   normalizeMigrationHistory(next);validateMeta(next);checkShortMarker(next,storedRows);checkScore(next,storedRows);checkAllMetadata(next,storedRows);checkMetadataBudget(next,storedRows);request(meta.put(next,META_KEY),()=>setResult({meta:next,compatibility:worldCompatibility(next,options)}));
  })});
 });}finally{db.close()}
}

function equalValue(a,b){if(Object.is(a,b))return true;if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;const ka=Object.keys(a).sort(),kb=Object.keys(b).sort();return sameOrder(ka,kb)&&ka.every(k=>equalValue(a[k],b[k]));}
function withoutShort(a){const v={...a};delete v.shortLedger;return v;}
function protectedAttachMeta(old,next){const strip=m=>{const x={...m};delete x.revision;delete x.shortLedgerVersion;delete x.shortCalibrationByScale;return x;};return equalValue(strip(old),strip(next));}
/** Add only the previously unobserved tail ledger to an existing recorded source.
 * Original Blob, old analysis, score, 1s calibration and project/display state are not replaced. */
export async function attachShortLedger(hash,newAnalysis,meta,options={}){
 if(typeof hash!=="string"||!HASH.test(hash)||!newAnalysis?.shortLedger)throw fail('invalid-asset','追加する短尺台帳が不正です。');
 validateMeta(meta);const proposed=structuredClone(compatibleMeta(meta,options)),nextAnalysis=structuredClone(newAnalysis);
 // Read one committed snapshot; hashing is deliberately outside the transaction.
 let db=await openDB(),before;try{before=await transaction(db,false,({assets,meta,request,setResult})=>{request(meta.get(META_KEY),m=>{if(m===undefined)throw fail('conflict','保存済みの世界がありません。');request(assets.get(hash),row=>{if(!row)throw fail('conflict','元録音が見つかりません。');setResult({meta:compatibleMeta(storedMeta(m),options),row});});});});}finally{db.close()}
 if(before.row.analysis.shortLedger!==undefined)throw fail('duplicate','この録音の末尾観測はすでに保存されています。');
 if(!equalValue(withoutShort(nextAnalysis),before.row.analysis)||nextAnalysis.hash!==hash||!before.row.analysis.fragments.length)throw fail('invalid-asset','元の1秒観測・元録音の定義が一致しません。');
 checkRevision(before.meta,proposed);preserveHistory(before.meta,proposed);if(!protectedAttachMeta(before.meta,proposed))throw fail('conflict','末尾観測の追加では元の世界・譜面・表示を変更できません。');
 const row={...before.row,analysis:nextAnalysis};validateAsset(row);await verifyStored(before.row);await verifyShortAsset(row);proposed.shortLedgerVersion=SHORT_LEDGER_VERSION;
 db=await openDB();try{await transaction(db,true,({assets,meta,request,setResult})=>{request(meta.get(META_KEY),old=>{request(assets.getAll(),rows=>{
   if(old===undefined)throw fail('conflict','世界が別の画面で更新されました。');const currentMeta=compatibleMeta(storedMeta(old),options);checkRevision(currentMeta,proposed);if(!equalValue(currentMeta,before.meta)||!keysMatch(rows.map(x=>x.hash),currentMeta.assetOrder))throw fail('conflict','世界が別の画面で更新されました。');
   const current=rows.find(x=>x.hash===hash);if(!current||current.analysis.shortLedger!==undefined)throw fail('duplicate','末尾観測が追加済みか元録音がありません。');
   if(!equalValue(current.analysis,before.row.analysis)||!equalValue(current.integrity,before.row.integrity)||current.file.size!==before.row.file.size||current.name!==before.row.name||!equalValue(current.provenance??null,before.row.provenance??null))throw fail('conflict','元録音の台帳が別の画面で更新されました。');
   const changed=rows.map(x=>x.hash===hash?{...x,analysis:nextAnalysis}:x);if(!shortPointLimitOK(changed))throw fail('limit','短尺観測の上限を超えます。');checkShortMarker(proposed,changed);checkScore(proposed,changed);checkAllMetadata(proposed,changed);checkMetadataBudget(proposed,changed);
   request(assets.put({...current,analysis:nextAnalysis}),()=>{request(meta.put(proposed,META_KEY),()=>setResult(true));});
  });});});}finally{db.close()}
 return {asset:{hash:row.hash,name:row.name,file:row.file,analysis:nextAnalysis,...provenanceField(row.provenance)},meta:proposed};
}
