// Separate experimental, single-slot, read-only verification-index journal.
// No core DB, original WAV storage, audio generation or source restoration.
import {INDEX_VERSION,MAX_INDEX_BYTES,PAGE_BYTES,openPagedIndex,verifyPagedMetadataOnly,listPagedPointSummaries} from './paged-index.mjs';
export const DB_NAME='soundrium-paged-audit-v1';
const CONTROL='control',PAGES='pages',KEY='slot';
const HASH=/^[a-f0-9]{64}$/,ID=/^[a-zA-Z0-9_-]{1,100}$/;
const fail=(code,msg=code)=>Object.assign(Error(msg),{code});
const need=(x,code,msg)=>{if(!x)throw fail(code,msg)};
const checkAbort=s=>{if(s?.aborted)throw Object.assign(Error('点検索引の保存を中断しました。'),{name:'AbortError'})};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const blank=(generation=0)=>({version:INDEX_VERSION,generation,stage:null,committed:null});
const key=(id,i)=>id+':'+i;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keys=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const itemOf=c=>c.committed??c.stage;
function control(raw){
 if(raw===undefined)return blank();
 need(keys(raw,['version','generation','stage','committed'])&&raw.version===INDEX_VERSION&&Number.isSafeInteger(raw.generation)&&raw.generation>=1&&(raw.stage===null||typeof raw.stage==='object'&&raw.stage!==null)&&(raw.committed===null||typeof raw.committed==='object'&&raw.committed!==null)&&!(raw.stage&&raw.committed),'damaged');
 const item=itemOf(raw);if(item){need(keys(item,['id','root','written','createdAt'])&&typeof item.id==='string'&&ID.test(item.id)&&typeof item.createdAt==='number'&&Number.isSafeInteger(item.createdAt)&&item.createdAt>=0&&Number.isSafeInteger(item.written)&&item.written>=0&&item.root?.version===INDEX_VERSION&&item.root.scope==='verified-source-metadata-no-audio'&&HASH.test(item.root.digest)&&Array.isArray(item.root.pages)&&item.written<=item.root.pages.length&&item.root.totalIndexBytes<=MAX_INDEX_BYTES,'damaged');if(raw.committed)need(item.written===item.root.pages.length,'damaged')}
 else need(raw.stage===null&&raw.committed===null,'damaged');
 return raw;
}
function token(c){const i=itemOf(c);return {generation:c.generation,state:c.committed?'committed':c.stage?'staging':'empty',id:i?.id??null,digest:i?.root.digest??null,written:i?.written??0,pageCount:i?.root.pages.length??0}}
function matches(c,t){const x=token(c);return !!t&&['generation','state','id','digest','written','pageCount'].every(k=>x[k]===t[k])}
function stageMatches(c,x){return c.stage&&c.generation===x.generation&&c.stage.id===x.id&&c.stage.root.digest===x.root.digest&&c.stage.written===x.written&&same(c.stage.root,x.root)}
export function createPagedIndexStore({indexedDB=globalThis.indexedDB,dbName=DB_NAME,uuid=()=>crypto.randomUUID(),clock=()=>Date.now()}={}){
 need(indexedDB,'unavailable','この端末では点検索引を保存できません。');
 async function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);let blocked=false;r.onupgradeneeded=()=>{r.result.createObjectStore(CONTROL);r.result.createObjectStore(PAGES)};r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(fail('blocked','別の画面で点検索引を利用しています。'))};r.onsuccess=()=>{if(blocked){r.result.close();return;}resolve(r.result)}})}
 async function tx(mode,work){const db=await open();try{return await new Promise((resolve,reject)=>{let t;try{t=db.transaction([CONTROL,PAGES],mode,{durability:'strict'})}catch{t=db.transaction([CONTROL,PAGES],mode)}
  const c=t.objectStore(CONTROL),p=t.objectStore(PAGES);let out,reason;
  t.oncomplete=()=>resolve(out);t.onabort=()=>reject(reason??t.error??fail('storage'));t.onerror=()=>{};
  function abort(e){reason=e;try{t.abort()}catch{}}
  function req(r,fn){r.onsuccess=()=>{try{fn(r.result)}catch(e){abort(e)}};r.onerror=()=>{reason=r.error}}
  try{work({c,p,req,out:v=>out=v})}catch(e){abort(e)}
 })}finally{db.close()}}
 async function readControl(){return tx('readonly',({c,p,req,out})=>req(c.get(KEY),raw=>req(p.count(),count=>out({control:control(raw),count}))))}
 async function validateRoot(root){await openPagedIndex(root,()=>null);return root}
 async function status(){const {control:c,count}=await readControl(),i=itemOf(c);if(i)await validateRoot(i.root);const expected=i?.written??0;return {...token(c),integrity:count===expected?'count-matches':'page-count-mismatch',createdAt:i?.createdAt??null,sourceVerifiedAtCreation:!!i,totalIndexBytes:i?.root.totalIndexBytes??0};}
 async function begin(root,expectedGeneration){
  await validateRoot(root);need(root.scope==='verified-source-metadata-no-audio','unsupported');
  const id=uuid(),createdAt=clock();need(typeof id==='string'&&ID.test(id)&&Number.isSafeInteger(createdAt)&&createdAt>=0,'invalid');
  return tx('readwrite',({c,p,req,out})=>req(c.get(KEY),raw=>req(p.count(),count=>{
   const old=control(raw);need(old.generation===expectedGeneration,'conflict','点検索引が別の画面で変更されました。');need(!itemOf(old)&&count===0,'nonempty','保存済みまたは途中の索引があります。上書きしません。');
   const stage={id,root:structuredClone(root),written:0,createdAt},next={...blank(old.generation+1),stage};c.put(next,KEY);out({...stage,generation:next.generation});
  })));
 }
 async function append(stage,bytes){const i=stage.written,d=stage.root.pages[i];need(d&&bytes instanceof Uint8Array&&bytes.length===d.length,'damaged');const copy=bytes.slice();need(await digest(copy)===d.digest,'damaged','保存するページのSHAが一致しません。');
  return tx('readwrite',({c,p,req,out})=>req(c.get(KEY),raw=>req(p.count(),count=>{
   const old=control(raw);need(stageMatches(old,stage)&&count===stage.written,'conflict','途中索引が変更されました。');const nextStage={...old.stage,written:i+1};p.add(copy,key(stage.id,i));c.put({...old,stage:nextStage},KEY);out({...nextStage,generation:stage.generation});
  })));
 }
 async function readPage(expected,i,signal){checkAbort(signal);
  const bytes=await tx('readonly',({c,p,req,out})=>req(c.get(KEY),raw=>{const old=control(raw);need(matches(old,expected),'conflict','保存済み索引の状態が変更されました。');req(p.get(key(expected.id,i)),out)}));
  checkAbort(signal);return bytes??null;
 }
 async function publish(stage){
  return tx('readwrite',({c,p,req,out})=>req(c.get(KEY),raw=>req(p.count(),count=>{
   const old=control(raw);need(stageMatches(old,stage)&&stage.written===stage.root.pages.length&&count===stage.written,'conflict','検証の途中で索引が変更されました。');
   const next={...blank(old.generation+1),committed:old.stage};c.put(next,KEY);out({...token(next),integrity:'count-matches',createdAt:old.stage.createdAt,sourceVerifiedAtCreation:true,totalIndexBytes:old.stage.root.totalIndexBytes});
  })));
 }
 async function saveCheckedIndex({root,readVerifiedPage,checked},{confirmed=false,expectedGeneration,signal,onProgress}={}){
  need(confirmed&&Number.isSafeInteger(expectedGeneration),'confirmation','保存する操作を明示してください。');need(checked?.exactMetadata===true&&checked?.exactProjection===true&&checked?.sourceRawVerification===true&&root?.scope==='verified-source-metadata-no-audio'&&typeof readVerifiedPage==='function','unverified','元しおりまで照合した索引だけ保存できます。');
  checkAbort(signal);root=structuredClone(root);
  const inputReader=await openPagedIndex(root,i=>readVerifiedPage(i));await inputReader.verifyAll({signal});await verifyPagedMetadataOnly(inputReader,{signal});checkAbort(signal);
  let stage=await begin(root,expectedGeneration);
  for(let i=0;i<root.pages.length;i++){checkAbort(signal);const bytes=await readVerifiedPage(i);checkAbort(signal);stage=await append(stage,bytes);onProgress?.({phase:'stage',written:stage.written,total:root.pages.length});checkAbort(signal)}
  // Full independent readback from IDB; may leave a complete but unpublished
  // stage if no commit follows. Never reuse/resume it implicitly.
  const expected={generation:stage.generation,state:'staging',id:stage.id,digest:stage.root.digest,written:stage.written,pageCount:stage.root.pages.length};
  const reader=await openPagedIndex(stage.root,i=>readPage(expected,i,signal));onProgress?.({phase:'readback',written:stage.written,total:root.pages.length});
  await verifyPagedMetadataOnly(reader,{signal});checkAbort(signal);
  return publish(stage); // atomic root pointer; do not report a later status read as a failed commit
 }
 async function openCommitted({signal}={}){
  checkAbort(signal);const {control:c,count}=await readControl(),i=c.committed;need(i&&count===i.root.pages.length,'damaged','確定索引がない、またはページが欠けています。');
  const expected=token(c);await validateRoot(i.root);
  const reader=await openPagedIndex(i.root,j=>readPage(expected,j));const checked=await verifyPagedMetadataOnly(reader,{signal}),points=await listPagedPointSummaries(reader,{signal});checkAbort(signal);
  const stillCurrent=async()=>{const current=await readControl();need(matches(current.control,expected)&&current.count===expected.pageCount&&same(current.control.committed?.root,i.root),'conflict','別の画面で保存済み索引が変更されました。');};
  await stillCurrent();
  const guarded=fn=>async(...args)=>{await stillCurrent();const value=await fn(...args);await stillCurrent();return value};
  return {reader:{root:reader.root,readPoint:guarded(reader.readPoint),read:guarded(reader.read),queryExact:guarded(reader.queryExact),verifyAll:guarded(reader.verifyAll),reconstructMetadata:guarded(reader.reconstructMetadata)},checked,scoreCount:checked.scoreCount,sourceCount:checked.sourceCount,points,stored:expected};
 }
 async function discard(expected,{confirmed=false}={}){
  need(confirmed&&expected?.state!=='empty','confirmation','破棄を明示確認してください。');
  const {control:c}=await readControl(),i=itemOf(c);need(i&&matches(c,expected),'conflict','確認した索引は変更されました。');await validateRoot(i.root);
  return tx('readwrite',({c,p,req,out})=>req(c.get(KEY),raw=>{
   const old=control(raw),item=itemOf(old);need(item&&matches(old,expected)&&same(item.root,i.root),'conflict','確認した索引は変更されました。');
   // Remove only keys belonging to the explicitly confirmed epoch. Unrecognized
   // orphan pages are not cleared and keep the slot blocked for manual review.
   for(let j=0;j<item.root.pages.length;j++)p.delete(key(item.id,j));
   const next=blank(old.generation+1);c.put(next,KEY);out(token(next));
  }));
 }
 return {status,saveCheckedIndex,openCommitted,discard};
}
