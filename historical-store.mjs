import {emptyManifestRing,validateManifestRing,appendManifest,verifyManifestToken,sameManifestRing,verifyHistoricalPackStructure,previewHistoricalPack,localMemoryBudget,LIMITS} from './historical-world.mjs';
const DB='soundrium-historical-world-v1',KEY='ring',STORE='history';
const fail=(code)=>Object.assign(new Error(code),{code});
export function createHistoricalStore({indexedDB=globalThis.indexedDB,readCoreSnapshot,loadVerifiedCore,validateMetadata,dbName=DB}={}){
 if(!indexedDB||typeof readCoreSnapshot!=='function')throw fail('unavailable');
 async function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);let blocked=false;req.onupgradeneeded=()=>{req.result.createObjectStore(STORE)};req.onblocked=()=>{blocked=true;reject(fail('blocked'))};req.onerror=()=>reject(req.error);req.onsuccess=()=>{if(blocked){req.result.close();return;}resolve(req.result)}})}
 async function rawRead(){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),r=tx.objectStore(STORE).get(KEY);tx.oncomplete=()=>resolve(r.result??null);tx.onabort=()=>reject(tx.error??fail('storage'));tx.onerror=()=>reject(tx.error??fail('storage'));});}finally{db.close()}}
 async function read(){const row=await rawRead();if(!row)return {generation:0,ring:emptyManifestRing()};if(!Number.isSafeInteger(row.generation)||row.generation<1)throw fail('damaged');const ring=await validateManifestRing(row.ring);const archive=row.archive===undefined?null:await verifyHistoricalPackStructure(row.archive);if(archive){const budget=localMemoryBudget(ring,archive);if(ring.manifests.length>budget.snapshots||new TextEncoder().encode(JSON.stringify(ring)).length>budget.bytes)throw fail('damaged');}return {generation:row.generation,ring,archive};}
 const matches=(m,c)=>m.revision===c?.revision&&Array.isArray(c.assetOrder)&&m.sourceOrder.length===c.assetOrder.length&&m.sourceOrder.every((h,i)=>h===c.assetOrder[i]);
 async function append(manifest,{expectedGeneration}={}){
  if(!await verifyManifestToken(manifest))throw fail('damaged');
  const known=await read();if(known.generation!==expectedGeneration)throw fail('conflict');
  if(!matches(manifest,await readCoreSnapshot()))throw fail('core-changed');
  const last=known.ring.manifests.at(-1);
  if(last&&(last.revision>=manifest.revision||last.sourceOrder.some((h,i)=>h!==manifest.sourceOrder[i])))throw fail('duplicate-or-other-world');
  const budget=localMemoryBudget(known.ring,known.archive);if(budget.snapshots<1||budget.bytes<1024)throw fail('snapshot-too-large');const ring=appendManifest(known.ring,manifest,{maxEvents:budget.snapshots,maxBytes:budget.bytes,snapshots:budget.snapshots,bytes:budget.bytes});if(!ring.manifests.some(m=>m.manifestToken===manifest.manifestToken))throw fail('snapshot-too-large');
  const db=await open();
  try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.get(KEY);let error;
   tx.oncomplete=resolve;tx.onabort=()=>reject(error??tx.error??fail('storage'));tx.onerror=()=>reject(error??tx.error??fail('storage'));
   req.onsuccess=()=>{const observed=req.result;if((observed?.generation??0)!==expectedGeneration||!sameManifestRing(observed?.ring??emptyManifestRing(),known.ring)||!sameManifestRing(observed?.archive??null,known.archive??null)){error=fail('conflict');tx.abort();return;}store.put({generation:expectedGeneration+1,ring,...(known.archive?{archive:known.archive}:{})},KEY)};
  });}finally{db.close()}
  // Different databases cannot be committed atomically. The captured manifest remains
  // a previously verified revision; mark the race rather than pretending it is current.
  let coreStatus="unverified";try{coreStatus=matches(manifest,await readCoreSnapshot())?"current":"changed"}catch{}
  return {generation:expectedGeneration+1,ring,archive:known.archive,coreStillCurrent:coreStatus==="current",coreStatus};
 }

 async function validateIncoming(pack){
  if(typeof loadVerifiedCore!=='function'||typeof validateMetadata!=='function')throw fail('unavailable');
  const core=await loadVerifiedCore();if(!core||core.compatibility?.mode==='archive-only')throw fail('unavailable');
  return previewHistoricalPack(pack,{currentMeta:core.meta,currentAssets:core.assets,verifiedSourceOrder:core.meta.assetOrder,validateMetadata});
 }
 async function previewImport(pack){
  const state=await read();if(state.generation!==0)throw fail('history-not-empty');
  const result=await validateIncoming(pack);
  return {...result,expectedGeneration:0};
 }
 async function importPack(pack,{expectedGeneration,expectedLocalRevision,expectedLocalSourceOrder,expectedPackToken,confirm=false}={}){
  if(!confirm)throw fail('confirmation');
  if(expectedGeneration!==0)throw fail('history-not-empty');
  const state=await read();if(state.generation!==0)throw fail('history-not-empty');
  const verified=await validateIncoming(pack);
  if(verified.pack.packToken!==expectedPackToken||verified.localRevision!==expectedLocalRevision||!sameManifestRing(verified.localSourceOrder,expectedLocalSourceOrder))throw fail('core-changed');
  const sameCore=c=>c?.revision===verified.localRevision&&sameManifestRing(c.assetOrder,verified.localSourceOrder);
  if(!sameCore(await readCoreSnapshot()))throw fail('core-changed');
  const ring=emptyManifestRing(),archive=verified.pack,budget=localMemoryBudget(ring,archive);
  if(budget.bytes<new TextEncoder().encode(JSON.stringify(ring)).length)throw fail('snapshot-too-large');
  const db=await open();try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.get(KEY);let error;
   tx.oncomplete=resolve;tx.onabort=()=>reject(error??tx.error??fail('storage'));tx.onerror=()=>reject(error??tx.error??fail('storage'));
   req.onsuccess=()=>{if(req.result!==undefined){error=fail('history-not-empty');tx.abort();return;}store.put({generation:1,ring,archive},KEY)};
  });}finally{db.close()}
  let coreStatus="unverified";try{coreStatus=sameCore(await readCoreSnapshot())?"current":"changed"}catch{}
  return {generation:1,ring,archive,coreStillCurrent:coreStatus==="current",coreStatus};
 }
 return {read,append,previewImport,importPack};
}
