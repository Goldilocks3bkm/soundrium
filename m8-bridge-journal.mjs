// M8 bridge receipts are an independent, local interpretation sidecar.
// Call only after the append of the original core has committed. No audio,
// source edits, projection/calibration, or original ledger writes.
import {validateSupportedSecond} from './m7-motion-covariance.mjs';
import {auditM8Bridges,M8_BRIDGE_VERSION} from './m8-bridge-bottleneck.mjs';
import {canonical,revisionHash,sourceOrderToken} from './world-revision.mjs';
export const M8_BRIDGE_RECEIPT_VERSION='soundrium.m8-bridge-receipt.v1';
export const M8_BRIDGE_JOURNAL_VERSION='soundrium.m8-bridge-journal.v1';
export const M8_BRIDGE_JOURNAL_DB='soundrium-m8-bridge-journal-v1';
export const M8_BRIDGE_RECEIPT_LIMITS=Object.freeze({rows:360,domains:360,witnessesPerDomain:8,stagesPerDomain:8,receiptBytes:512*1024,receipts:64,journalBytes:4*1024*1024});
export const M8_BRIDGE_COMPARISON_DEFINITION='soundrium.m8-detail32-hellinger-complete-second.v1';
export const M8_BRIDGE_BACKUP_SCOPE='device-only bridge receipts; not included in the existing world backup';
const L=M8_BRIDGE_RECEIPT_LIMITS,STORE='receipts',KEY='journal',cmp=(a,b)=>a<b?-1:a>b?1:0;
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x),uint=x=>Number.isSafeInteger(x)&&x>=0;
const unique=a=>Array.isArray(a)&&a.every(hash)&&new Set(a).size===a.length;
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
const fail=code=>Object.assign(Error(code),{code}),require=(v,code='invalid-bridge-receipt')=>{if(!v)throw fail(code);};
const bytes=x=>new TextEncoder().encode(canonical(x)).length;
const ref=f=>({id:f.id,sourceHash:f.sourceHash,startFrame:uint(f.startFrame)?f.startFrame:null,endFrame:uint(f.endFrame)?f.endFrame:null});
const domain=f=>typeof f.comparisonDomain==='string'&&f.comparisonDomain.length>0?f.comparisonDomain:null;
const reason=f=>domain(f)===null?'missing-comparison-domain':validateSupportedSecond(f).reason;
const signature=f=>JSON.stringify([f.id,f.sourceHash,domain(f),f.startFrame??null,f.endFrame??null,f.start??null,f.end??null,f.sampleRate??null,f.sourceRate??null,f.rms??null,f.valid??null,f.gapWithin===true,f.partial===true,f.missing===true,f.deviceMuted===true,f.support?.windowFrames??null,f.support?.hopFrames??null,f.support?.frameCount??null,f.detail??null]);
function rowsIndex(rows,order){
 require(Array.isArray(rows)&&rows.length<=L.rows,'bridge-row-budget');
 const out=new Map(),sources=new Set(order),spans=new Set();
 for(const f of rows){
  require(f&&typeof f.id==='string'&&f.id.length>0&&f.id.length<=512&&sources.has(f.sourceHash)&&f.numericOnly!==true,'foreign-or-demo-observation');
  require(!out.has(f.id),'duplicate-observation-id');
  const k=JSON.stringify([f.sourceHash,f.startFrame??null,f.endFrame??null]);
  // Invalid support may have unavailable span; that does not collapse two
  // different missing observations into a manufactured duplicate source.
  if(uint(f.startFrame)&&uint(f.endFrame)&&f.endFrame>f.startFrame){require(!spans.has(k),'duplicate-observation-span');spans.add(k);}
  out.set(f.id,f);
 }return out;
}
const resultBase=(d,old,added)=>{
 const oldEligible=old.filter(f=>reason(f)===null),addedEligible=added.filter(f=>reason(f)===null),reasons=new Map(),unavailableRows=[];
 for(const [kind,rows] of [['old',old],['added',added]])for(const f of rows){const r=reason(f);if(!r)continue;const v=reasons.get(r)??{reason:r,old:0,added:0};v[kind]++;reasons.set(r,v);unavailableRows.push({...ref(f),kind,reason:r});}
 unavailableRows.sort((a,b)=>cmp(a.id,b.id));
 const counts={oldTotal:old.length,newTotal:old.length+added.length,addedTotal:added.length,oldEligible:oldEligible.length,addedEligible:addedEligible.length,unavailableOld:old.length-oldEligible.length,unavailableAdded:added.length-addedEligible.length};
 return {domain:d,counts,unavailable:[...reasons.values()].sort((a,b)=>cmp(a.reason,b.reason)),unavailableRows,oldEligible,addedEligible};
};
function compactResult(r,rows){
 const byId=new Map(rows.map(f=>[f.id,ref(f)]));
 const witnesses=r.witnesses.map(w=>({...w,sourceReferences:[...new Set([...w.oldPath.ids,...w.newPath.ids])].sort(cmp).map(id=>byId.get(id))}));
 // Store the stage's actual endpoint and concise counts. Full component
 // memberships remain a runtime result, not copied into the durable sidecar.
 const stages=r.stages.slice(0,L.stagesPerDomain).map(s=>({level:s.level,oldGroupCount:s.oldGroups.length,newComponentCount:s.newComponent.length,improvedPairCount:s.improvedPairCount,endpointPair:s.endpointPair,pathWitnessStatus:s.pathWitnessStatus}));
 return {version:r.version,oldPairsCount:r.pairs.length,improvedCount:r.improvedCount,maxReduction:r.maxReduction,nearestOldMax:r.nearestOldMax,exactDuplicateCount:r.exactDuplicateCount,duplicateBound:r.duplicateBound,stageCount:r.stages.length,stages,stageOmitted:r.stages.length-stages.length,witnesses,witnessOmitted:r.witnessOmitted,counterfactuals:r.counterfactuals};
}
function scopeFor(c){return c.unavailableOld+c.unavailableAdded?'eligible-subset':'complete-domain';}
function solveDomain(d,old,added,changed){
 const {oldEligible,addedEligible,...report}=resultBase(d,old,added),scope=scopeFor(report.counts),partial=scope==='eligible-subset';
 const failStatus=(status,reason)=>({...report,status,scope,reason,result:null});
 if(changed)return failStatus('unsupported','old-observation-set-or-definition-changed');
 if(d===null)return failStatus('unsupported','missing-comparison-domain');
 if(old.length===0)return failStatus('no-old-observations','domain-has-no-previous-seconds');
 if(added.length===0)return failStatus('no-new-observations','appended-recording-has-no-seconds-in-domain');
 if(oldEligible.length===0)return failStatus('no-old-support','all-previous-seconds-unavailable');
 if(addedEligible.length===0)return failStatus('no-new-support','all-added-seconds-unavailable');
 if(oldEligible.length<2)return failStatus('insufficient-old-pairs','fewer-than-two-eligible-old-seconds');
 const eligible=[...oldEligible,...addedEligible];
 const r=auditM8Bridges(oldEligible,eligible,{oldDefinition:M8_BRIDGE_COMPARISON_DEFINITION,newDefinition:M8_BRIDGE_COMPARISON_DEFINITION,witnessLimit:L.witnessesPerDomain});
 if(!r.valid)return failStatus('unsupported',r.reason);
 return {...report,status:partial?'partial-support':'complete',scope,reason:partial?'ineligible-observations-not-compared':null,result:compactResult(r,eligible)};
}
function checkIdentity(x){
 require(uint(x.beforeRevision)&&uint(x.afterRevision)&&x.afterRevision===x.beforeRevision+1&&hash(x.sourceHash)&&unique(x.beforeSourceOrder)&&unique(x.afterSourceOrder),'invalid-append-identity');
 require(!x.beforeSourceOrder.includes(x.sourceHash)&&same(x.afterSourceOrder,[...x.beforeSourceOrder,x.sourceHash]),'not-an-append-source-order');
}
/** Pure receipt construction from the actual committed append snapshots.
 * Supports first source/short-only recording with zero complete seconds.
 * All original old rows must survive unchanged, even unavailable rows.
 */
export async function buildM8BridgeReceipt(input={}){
 checkIdentity(input);
 const {beforeRows,afterRows,beforeRevision,afterRevision,sourceHash,beforeSourceOrder,afterSourceOrder}=input;
 const o=rowsIndex(beforeRows,beforeSourceOrder),n=rowsIndex(afterRows,afterSourceOrder);
 const changedOld=[];
 for(const [id,a] of o){const b=n.get(id);if(!b||signature(a)!==signature(b))changedOld.push(id);}
 for(const [id,b] of n)if(b.sourceHash!==sourceHash&&!o.has(id))changedOld.push(id);
 changedOld.sort(cmp);
 const added=[...n.values()].filter(f=>f.sourceHash===sourceHash),groups=new Map();
 const at=d=>{if(!groups.has(d))groups.set(d,{old:[],added:[]});return groups.get(d);};
 for(const f of o.values())at(domain(f)).old.push(f);for(const f of added)at(domain(f)).added.push(f);
 const domains=[...groups].sort((a,b)=>cmp(a[0]??'',b[0]??'')).map(([d,x])=>solveDomain(d,x.old,x.added,changedOld.length>0));
 require(domains.length<=L.domains,'bridge-domain-budget');
 const body={version:M8_BRIDGE_RECEIPT_VERSION,comparisonDefinition:M8_BRIDGE_COMPARISON_DEFINITION,backupScope:M8_BRIDGE_BACKUP_SCOPE,beforeRevision,afterRevision,sourceHash,beforeSourceOrder:beforeSourceOrder.slice(),afterSourceOrder:afterSourceOrder.slice(),beforeSourceOrderToken:await sourceOrderToken(beforeSourceOrder),afterSourceOrderToken:await sourceOrderToken(afterSourceOrder),
  status:changedOld.length?'unsupported':domains.length?'reported':'no-complete-seconds',reason:changedOld.length?'old-observation-set-or-definition-changed':domains.length?null:'no-one-second-rows',changedOld,domains,evidenceOmittedByStorageBudget:0};
 // Enforce receipt budget without turning omitted display evidence into
 // "no bridge". Keep exact counts and reasons even when paths are omitted.
 const fits=()=>bytes(body)+128<=L.receiptBytes;
 while(!fits()){
  const candidate=domains.filter(d=>d.result?.witnesses.length).sort((a,b)=>bytes(b.result.witnesses.at(-1))-bytes(a.result.witnesses.at(-1))||cmp(a.domain??'',b.domain??''))[0];
  if(!candidate)break;
  const w=candidate.result.witnesses.pop();candidate.result.witnessOmitted++;body.evidenceOmittedByStorageBudget++;
  for(const s of candidate.result.stages)if(s.endpointPair[0]===w.a&&s.endpointPair[1]===w.b)s.pathWitnessStatus='omitted-by-storage-budget';
  if(candidate.result.counterfactuals?.rows)candidate.result.counterfactuals.rows=candidate.result.counterfactuals.rows.filter(r=>r.a!==w.a||r.b!==w.b);
 }
 require(fits(),'bridge-receipt-byte-budget');
 return {...body,id:await revisionHash(body)};
}
async function validateReceipt(r){
 require(r?.version===M8_BRIDGE_RECEIPT_VERSION&&r.comparisonDefinition===M8_BRIDGE_COMPARISON_DEFINITION&&r.backupScope===M8_BRIDGE_BACKUP_SCOPE&&hash(r.id)&&Array.isArray(r.domains)&&r.domains.length<=L.domains,'invalid-bridge-receipt');
 checkIdentity(r);
 require(r.beforeSourceOrderToken===await sourceOrderToken(r.beforeSourceOrder)&&r.afterSourceOrderToken===await sourceOrderToken(r.afterSourceOrder),'bridge-source-token-mismatch');
 require(bytes(r)<=L.receiptBytes,'bridge-receipt-byte-budget');
 for(const d of r.domains){require(d&&Array.isArray(d.unavailable)&&Array.isArray(d.unavailableRows)&&d.counts&&typeof d.status==='string'&&(!d.result||d.result.version===M8_BRIDGE_VERSION&&Array.isArray(d.result.witnesses)&&d.result.witnesses.length<=L.witnessesPerDomain),'invalid-bridge-domain');}
 const {id,...body}=r;require(id===await revisionHash(body),'bridge-receipt-digest-mismatch');return structuredClone(r);
}
const sameCore=(r,c)=>c&&uint(c.revision)&&r.afterRevision===c.revision&&same(r.afterSourceOrder,c.assetOrder);
const sameKey=(a,b)=>a.afterRevision===b.afterRevision&&a.afterSourceOrderToken===b.afterSourceOrderToken&&a.sourceHash===b.sourceHash;
/** Distinct IndexedDB atomic journal. No shared core transaction or write.
 * A second check after write covers a concurrently changed current project;
 * the stored historical receipt cannot become current by that race.
 */
export function createM8BridgeJournal({indexedDB=globalThis.indexedDB,readCoreSnapshot,dbName=M8_BRIDGE_JOURNAL_DB}={}){
 if(!indexedDB||typeof readCoreSnapshot!=='function')throw fail('bridge-storage-unavailable');
 const open=()=>new Promise((resolve,reject)=>{const q=indexedDB.open(dbName,1);let blocked=false;q.onupgradeneeded=()=>q.result.createObjectStore(STORE);q.onblocked=()=>{blocked=true;reject(fail('bridge-storage-blocked'));};q.onerror=()=>reject(q.error??fail('bridge-storage'));q.onsuccess=()=>{if(blocked){q.result.close();return;}resolve(q.result);};});
 async function rawRead(){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),q=tx.objectStore(STORE).get(KEY);tx.oncomplete=()=>resolve(q.result??null);tx.onabort=tx.onerror=()=>reject(tx.error??fail('bridge-storage'));});}finally{db.close();}}
 async function readState(){const raw=await rawRead();if(raw===null)return {version:M8_BRIDGE_JOURNAL_VERSION,generation:0,receipts:[],digest:null};
  require(raw.version===M8_BRIDGE_JOURNAL_VERSION&&uint(raw.generation)&&Array.isArray(raw.receipts)&&raw.generation===raw.receipts.length&&raw.receipts.length<=L.receipts&&hash(raw.digest)&&bytes(raw)<=L.journalBytes,'damaged-bridge-journal');
  const {digest,...body}=raw;require(digest===await revisionHash(body),'damaged-bridge-journal');
  for(const r of raw.receipts)await validateReceipt(r);return raw;
 }
 async function readLatest(){
  try{
   const first=await readCoreSnapshot(),state=await readState(),second=await readCoreSnapshot();
   if(!first||!second||first.revision!==second.revision||!same(first.assetOrder,second.assetOrder)||!unique(second.assetOrder)||!uint(second.revision))return {status:'unverified',reason:'core-changed-or-unverified',receipt:null};
   const r=state.receipts.find(r=>sameCore(r,second));
   return r?{status:'current',reason:null,receipt:structuredClone(r)}:{status:state.receipts.length?'stale':'missing',reason:state.receipts.length?'no-receipt-matches-current-core':'no-bridge-receipts',receipt:null};
  }catch(e){return {status:'unavailable',reason:e?.code??e?.name??'bridge-storage',receipt:null};}
 }
 /** Read only the receipts bound to a verified source-order prefix of
  * the current project. Metadata-only saves can legitimately advance the
  * core revision: the old receipt remains history, never becomes current.
  */
 async function readHistory(){
  try{
   const first=await readCoreSnapshot(),state=await readState(),second=await readCoreSnapshot();
   if(!first||!second||first.revision!==second.revision||!same(first.assetOrder,second.assetOrder)||!unique(second.assetOrder)||!uint(second.revision))return {status:'unverified',reason:'core-changed-or-unverified',receipts:[]};
   const receipts=state.receipts.filter(r=>r.afterRevision<=second.revision&&same(r.afterSourceOrder,second.assetOrder.slice(0,r.afterSourceOrder.length))).sort((a,b)=>b.afterRevision-a.afterRevision||cmp(a.id,b.id)).map(r=>({status:sameCore(r,second)?'current':'historical',receipt:structuredClone(r)}));
   return {status:'ready',reason:null,scope:'verified-source-order-prefix-only; historical receipts are not the current revision',receipts};
  }catch(e){return {status:'unavailable',reason:e?.code??e?.name??'bridge-storage',receipts:[]};}
 }
 async function append(input){
  const receipt=await validateReceipt(input),known=await readState();
  require(sameCore(receipt,await readCoreSnapshot()),'core-changed');
  const duplicate=known.receipts.find(r=>sameKey(r,receipt));
  if(duplicate){require(duplicate.id===receipt.id,'bridge-receipt-key-conflict');return {duplicate:true,generation:known.generation,coreStillCurrent:sameCore(receipt,await readCoreSnapshot())};}
  require(known.receipts.length<L.receipts,'bridge-journal-receipt-limit');
  const body={version:M8_BRIDGE_JOURNAL_VERSION,generation:known.generation+1,receipts:[...known.receipts,receipt]},next={...body,digest:await revisionHash(body)};
  require(bytes(next)<=L.journalBytes,'bridge-journal-byte-limit');
  const db=await open();try{
   require(sameCore(receipt,await readCoreSnapshot()),'core-changed');
   await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),q=store.get(KEY);let error;
    tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(error??tx.error??fail('bridge-storage'));
    q.onsuccess=()=>{const seen=q.result;if((seen?.generation??0)!==known.generation||(seen?.digest??null)!==known.digest){error=fail('bridge-journal-conflict');tx.abort();return;}store.put(next,KEY);};
   });
  }finally{db.close();}
  let current=false;try{current=!!sameCore(receipt,await readCoreSnapshot());}catch{}
  return {duplicate:false,generation:next.generation,coreStillCurrent:current};
 }
 return {append,readLatest,readHistory};
}
