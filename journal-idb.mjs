// One pending draft per origin. Separate from world project and source ledgers.
// User explicitly opts into recovery-mode recording BEFORE starting mic.
// IndexedDB commit is atomic within this DB; no persistence/backup guarantee.
import {beginEpoch,prepareLeaf,applyLeaf,prepareSeal,applySeal,verifyJournal,expected} from './capture-journal.mjs';
export const DB_NAME='soundrium-capture-recovery-v1';
export function createJournalStore({indexedDB=globalThis.indexedDB,name=DB_NAME}={}){
 if(!indexedDB)throw Error('Capture journal storage unavailable');
 let opening=null;
 function db(){return opening??=(new Promise((resolve,reject)=>{
  const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('journal',{keyPath:'key'});
  r.onerror=()=>{opening=null;reject(r.error)};r.onblocked=()=>{opening=null;reject(Error('Capture journal blocked'))};
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();opening=null};resolve(r.result)};
 }))}
 async function tx(mode,work){
  const d=await db();
  return new Promise((resolve,reject)=>{
   let t;try{t=d.transaction('journal',mode,{durability:'strict'})}catch{t=d.transaction('journal',mode)}
   const s=t.objectStore('journal');let output,issue;
   const fail=e=>{issue=e;try{t.abort()}catch{}};
   t.onabort=()=>reject(issue??t.error??Error('Journal transaction aborted'));
   t.onerror=()=>{};t.oncomplete=()=>resolve(output);
   const get=(key,fn)=>{const r=s.get(key);r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};};
   try{work({s,get,result:x=>{output=x},fail})}catch(e){fail(e)}
  });
 }
 const metadata=()=>tx('readonly',({get,result})=>get('meta',x=>result(x?.value??null)));
 async function start(options){
  const proposed=await beginEpoch(options);
  return tx('readwrite',({s,get,result})=>get('meta',x=>{
   if(x)throw Error('未処理の録音があります。確認してから新しい録音を開始してください。');
   s.add({key:'meta',value:proposed});result(proposed);
  }));
 }
 async function append(expect,chunk){
  const m=await metadata();
  if(!m||JSON.stringify(expected(m))!==JSON.stringify(expect))throw Error('録音の書込権限または確定位置が変わりました。');
  const p=await prepareLeaf(m,chunk); // SHA outside IDB transaction
  return tx('readwrite',({s,get,result})=>get('meta',x=>{
   const next=applyLeaf(x?.value,p);s.add(p.record);s.put({key:'meta',value:next});result(next);
  }));
 }
 async function seal(expect,evidence){
  const m=await metadata();
  if(!m||JSON.stringify(expected(m))!==JSON.stringify(expect))throw Error('書込権限または確定位置が変わりました。');
  const p=await prepareSeal(m,evidence);
  return tx('readwrite',({s,get,result})=>get('meta',x=>{
   const next=applySeal(x?.value,p);s.put({key:'meta',value:next});result(next);
  }));
 }
 async function load(){
  const snap=await tx('readonly',({s,result})=>{const r=s.getAll();r.onsuccess=()=>{const all=r.result,m=all.find(x=>x.key==='meta')?.value??null,records=all.filter(x=>x.key!=='meta').sort((a,b)=>a.seq-b.seq);result({m,records})}});
  if(!snap.m){if(snap.records.length)throw Error('Orphan journal leaves: preserve for manual review');return null}
  const verified=await verifyJournal(snap.m,snap.records);return {...snap,verified};
 }
 // Never auto-delete after download. Explicit abandonment or independent
 // re-import verification is a UI policy; this CAS prevents stale deletion.
 async function clear(expect,{confirmed=false}={}){
  if(!confirmed)throw Error('Explicit discard required');
  return tx('readwrite',({s,get,result})=>get('meta',x=>{
   if(!x||x.value.state==='open'||JSON.stringify(expected(x.value))!==JSON.stringify(expect))throw Error('Journal changed or active writer');
   s.clear();result(true);
  }));
 }
 return {start,append,seal,load,metadata,clear};
}
