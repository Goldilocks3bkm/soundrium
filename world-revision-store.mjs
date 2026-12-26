import {emptyJournal,validateJournal,appendRevision,markRevisionGap,sourceOrderToken} from './world-revision.mjs';
const DB='soundrium-world-revision-v1',STORE='journal',KEY='revision';
const fail=code=>Object.assign(Error(code),{code});
// A journal can bind only to a source-order prefix of the current core, never
// to a different imported/reset world's coincidentally higher core revision.
export async function corePrefixMatches(token,assetOrder){
 if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token)||!Array.isArray(assetOrder))return false;
 // Validate full input once: duplicate/malformed source hashes are not a prefix proof.
 try{await sourceOrderToken(assetOrder)}catch{return false}
 for(let i=assetOrder.length;i>=0;i--)if(await sourceOrderToken(assetOrder.slice(0,i))===token)return true;
 return false;
}
/* A distinct database; never invokes core writes, even on quota or CAS failure. */
export function createWorldRevisionStore({indexedDB=globalThis.indexedDB,readCoreSnapshot,dbName=DB}={}){
 if(!indexedDB||typeof readCoreSnapshot!=='function')throw fail('unavailable');
 async function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);let blocked=false;req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onblocked=()=>{blocked=true;reject(fail('blocked'))};req.onerror=()=>reject(req.error);req.onsuccess=()=>{if(blocked){req.result.close();return}resolve(req.result)}})}
 async function rawRead(){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),q=tx.objectStore(STORE).get(KEY);tx.oncomplete=()=>resolve(q.result??null);tx.onabort=tx.onerror=()=>reject(tx.error??fail('storage'));});}finally{db.close()}}
 async function read(){const row=await rawRead();if(!row)return {generation:0,journal:await emptyJournal()};if(!Number.isSafeInteger(row.generation)||row.generation<1)throw fail('damaged-journal');const journal=await validateJournal(row.journal);if(row.generation!==journal.revision)throw fail('damaged-journal');return {generation:row.generation,journal};}
 async function coreMatches(key,core){core??=await readCoreSnapshot();return key.coreRevision===core?.revision&&Array.isArray(core.assetOrder)&&key.sourceOrderToken===await sourceOrderToken(core.assetOrder);}
 async function assertCoreBinding(key,known,{gap=false}={}){
  const core=await readCoreSnapshot();
  if(!core||!Array.isArray(core.assetOrder)||!Number.isSafeInteger(core.revision))throw fail('core-unverified');
  if(gap){if(key.coreRevision>core.revision||!await corePrefixMatches(key.sourceOrderToken,core.assetOrder))throw fail('core-changed');}
  else if(!await coreMatches(key,core))throw fail('core-changed');
  const last=known.journal.records.at(-1)?.bundle.key;
  if(last&&(last.coreRevision>core.revision||!await corePrefixMatches(last.sourceOrderToken,core.assetOrder)))throw fail('other-world');
  // Gap-only journals still have an identity; a missing commit must not
  // accidentally become a receipt for a different portable import.
  for(const mark of known.journal.gaps)if(mark.key.coreRevision>core.revision||!await corePrefixMatches(mark.key.sourceOrderToken,core.assetOrder))throw fail('other-world');
 }
 async function write(next,known,verify){
  const db=await open();try{await verify();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),q=store.get(KEY);let error;
   tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(error??tx.error??fail('storage'));
   q.onsuccess=()=>{const observed=q.result;if((observed?.generation??0)!==known.generation||(observed?.journal?.token??null)!==(known.generation?known.journal.token:null)){error=fail('conflict');tx.abort();return}store.put({generation:next.revision,journal:next},KEY)};
  });}finally{db.close()}
 }
 async function withStatus(journal,key,duplicate){let coreStatus='unverified';try{coreStatus=await coreMatches(key)?'current':'changed'}catch{}return {generation:journal.revision,journal,duplicate,coreStatus,coreStillCurrent:coreStatus==='current'};}
 async function append(bundle,{expectedGeneration}={}){
  const known=await read();const result=await appendRevision(known.journal,bundle);
  if(result.duplicate){await assertCoreBinding(bundle.key,known,{gap:true});return withStatus(known.journal,bundle.key,true);}
  if(known.generation!==expectedGeneration)throw fail('conflict');
  await assertCoreBinding(bundle.key,known);
  // Recheck after opening database, immediately before sidecar transaction.
  await write(result.journal,known,()=>assertCoreBinding(bundle.key,known));return withStatus(result.journal,bundle.key,false);
 }
 // The caller identifies a previously missed commit. Never synthesize its events.
 // Gap may refer to an older core revision, but only a verified current source prefix.
 async function markGap(key,{expectedGeneration,reason='sidecar-commit-missing'}={}){
  const known=await read();const result=await markRevisionGap(known.journal,key,reason);
  if(result.duplicate){await assertCoreBinding(key,known,{gap:true});return withStatus(known.journal,key,true);}
  if(known.generation!==expectedGeneration)throw fail('conflict');
  await assertCoreBinding(key,known,{gap:true});
  await write(result.journal,known,()=>assertCoreBinding(key,known,{gap:true}));return withStatus(result.journal,key,false);
 }
 return {read,append,markGap};
}
