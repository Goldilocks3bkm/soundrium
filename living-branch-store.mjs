import {VERSION,LIMITS,captureLivingBase,validateLivingBranch,startLivingBranch,advanceLivingBranch} from './living-branch.mjs';
const DB='soundrium-living-display-v1',STORE='branches',KEY='ledger';
const fail=code=>Object.assign(Error(code),{code});
const blank=()=>({version:VERSION,generation:0,branches:[]});
export function createLivingBranchStore({indexedDB=globalThis.indexedDB,loadVerifiedCore,readCoreSnapshot,dbName=DB}={}){
 if(!indexedDB||typeof loadVerifiedCore!=='function'||typeof readCoreSnapshot!=='function')throw fail('unavailable');
 async function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);let blocked=false;req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onblocked=()=>{blocked=true;reject(fail('blocked'))};req.onerror=()=>reject(req.error);req.onsuccess=()=>{if(blocked){req.result.close();return;}resolve(req.result)}})}
 async function raw(){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(KEY);tx.oncomplete=()=>resolve(req.result??blank());tx.onabort=()=>reject(tx.error??fail('storage'));tx.onerror=()=>reject(tx.error??fail('storage'))})}finally{db.close()}}
 async function read(){const x=await raw();if(x?.version!==VERSION||!Number.isSafeInteger(x.generation)||x.generation<0||!Array.isArray(x.branches)||x.branches.length>LIMITS.branches||new Set(x.branches.map(b=>b.id)).size!==x.branches.length||new TextEncoder().encode(JSON.stringify(x)).byteLength>LIMITS.bytes)throw fail('damaged');for(const b of x.branches)await validateLivingBranch(b);return x;}
 const matches=(base,core)=>base.revision===core?.revision&&Array.isArray(core?.assetOrder)&&base.sourceOrder.length===core.assetOrder.length&&base.sourceOrder.every((h,i)=>h===core.assetOrder[i]);
 // Explicit user commits only; generated event is bound to fully verified core state.
 async function commit({expectedGeneration,branchId=null,domain,settings,kind='start'}){
  const before=await read();if(before.generation!==expectedGeneration)throw fail('conflict');
  const saved=await loadVerifiedCore(),base=await captureLivingBase(saved,domain);
  if(!matches(base,await readCoreSnapshot()))throw fail('core-changed');
  const old=before.branches.find(b=>b.id===branchId);
  let b;if(kind==='start'){if(branchId!==null||before.branches.length>=LIMITS.branches)throw fail('branch-limit');b=await startLivingBranch(base,settings);if(before.branches.some(x=>x.id===b.id))throw fail('duplicate-branch');}
  else{if(!old)throw fail('missing-branch');b=await advanceLivingBranch(old,base,settings,{kind});}
  const next={version:VERSION,generation:expectedGeneration+1,branches:kind==='start'?[...before.branches,b]:before.branches.map(x=>x.id===b.id?b:x)};
  if(new TextEncoder().encode(JSON.stringify(next)).byteLength>LIMITS.bytes)throw fail('branch-budget');if(!matches(base,await readCoreSnapshot()))throw fail('core-changed');
  const db=await open();try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),r=s.get(KEY);let error;
   tx.oncomplete=resolve;tx.onabort=()=>reject(error??tx.error??fail('storage'));tx.onerror=()=>reject(error??tx.error??fail('storage'));
   r.onsuccess=()=>{const known=r.result??blank();if(known.generation!==expectedGeneration||JSON.stringify(known)!==JSON.stringify(before)){error=fail('conflict');tx.abort();return;}s.put(next,KEY)};
  })}finally{db.close()}
  let coreStatus="unverified";try{coreStatus=matches(base,await readCoreSnapshot())?"current":"changed"}catch{}
  return {generation:next.generation,branch:b,coreStillCurrent:coreStatus==="current",coreStatus};
 }
 return {read,commit};
}
