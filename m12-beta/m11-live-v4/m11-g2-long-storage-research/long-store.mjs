import {DB_NAME,LEGACY_DB,STORES,VERSION,fail,need,validateManifest,seal,makeCollecting,verifyPage,verifyComplete,verifyCompleteReceipt,validLegacyRef,publishManifest,rulersForSources,verifyRegistrationAgainstRows} from './model.mjs';
import {digest,equal} from '../m11-g1-storage-bridge-research/manifest.mjs';
import {verifyArchivedR10} from '../m11-g1-storage-bridge-research/r10-bridge.mjs';
import {checkAbort} from '../../long-source-io.mjs';
import {unpackCore,packedReceipt} from './packed-core.mjs';
import {observeLongSource} from '../m11-g2-long-research/paged-source.mjs';
import {readLongHeader} from '../m11-g2-long-research/header.mjs';
import {selectLongRanges} from '../m11-g2-long-research/parallel-policy.mjs';
import {ordinaryBlob} from '../m11-g2-long-research/long-page-pool.mjs';
import {openEpochReader,resolveStoredReference,hashRawSource as hashSourceBlob,assertSourceCurrent} from '../raw-reader.mjs';
import {ARCHIVE_KEY,archiveCandidate,verifyLegacyArchive,classifyLegacy,compareLegacySource,makeLegacyReference,matchesLegacyReference} from './legacy-archive.mjs';
import {validateRecordedAsset} from '../../world-backup.mjs';
const MK='world',PK='active',QK=hash=>'quarantine:'+hash;
const SHA=/^[a-f0-9]{64}$/;
export const collectingPending=p=>p===null||p===undefined||p.phase==='collecting';
// A quarantined source stays in the exact raw registry with no derived pages.
// It is never represented by a world observation until readmitted and sealed.
function checkQuarantine(q,m){
 need(q?.version===VERSION&&q.phase==='quarantined'&&q.setId===m.setId&&typeof q.operationId==='string'&&q.operationId.length&&SHA.test(q.sourceHash)&&Number.isSafeInteger(q.sourceBytes)&&q.sourceBytes>0&&q.header&&Array.isArray(q.receipts)&&q.receipts.length===0&&q.cursor===0&&q.detailJsonBytes===0,'quarantine identity');
 need(!m.sources.some(x=>x.sourceHash===q.sourceHash||x.operationId===q.operationId),'quarantine refers to committed source');
 if(q.legacyRef)need(!q.rawRef&&validLegacyRef(q.legacyRef,q.sourceHash,q.sourceBytes),'quarantine legacy reference receipt');
}
function quarantineRawMatches(row,q){
 need(row?.hash===q.sourceHash&&equal(row.header,q.header),'quarantine original identity');
 if(q.legacyRef)need(!Object.hasOwn(row,'file')&&!row.rawRef&&equal(row.legacyRef,q.legacyRef),'quarantine legacy reference identity');
 else if(q.rawRef)need(!Object.hasOwn(row,'file')&&equal(row.rawRef,q.rawRef),'quarantine reference identity');
 else need(!Object.hasOwn(row,'rawRef')&&!row.legacyRef&&row.file instanceof Blob&&row.file.size===q.sourceBytes,'quarantine original binding');
 return row;
}
function open(factory,name,{create=false,legacy=false,timeout=30000}={}){
 return new Promise((resolve,reject)=>{
  let request,settled=false,absent=false;
  const finish=(err,value)=>{if(settled){value?.close?.();return;}settled=true;clearTimeout(timer);err?reject(err):resolve(value)};
  const timer=setTimeout(()=>finish(fail('read-timeout')),timeout);
  try{request=create?factory.open(name,1):factory.open(name)}catch(e){finish(e);return;}
  request.onupgradeneeded=()=>{if(!create||settled){absent=true;request.transaction.abort();return;}for(const store of STORES)request.result.createObjectStore(store);};
  request.onblocked=()=>finish(fail('blocked'));
  request.onerror=()=>absent?finish(null,null):finish(request.error);
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();if(settled){db.close();return;}if(db.version!==1||!equal([...db.objectStoreNames].sort(),(legacy?['assets','meta']:STORES).slice().sort())){db.close();finish(fail('schema'));return;}finish(null,db);};
 });
}
async function transact(factory,name,names,write,run,opts={}){
 const db=await open(factory,name,{...opts,legacy:name===LEGACY_DB});if(!db)return null;
 try{return await new Promise((resolve,reject)=>{
  let tx,result,prior,settled=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(value)};
  const timer=setTimeout(()=>{finish(fail(write?'write-uncertain':'read-timeout'));try{tx?.abort()}catch{}},opts.timeout??30000);
  try{tx=write?db.transaction(names,'readwrite',{durability:'strict'}):db.transaction(names,'readonly')}catch(e){finish(e);return;}
  const abort=e=>{prior??=e;try{tx.abort()}catch{}};
  const req=(r,fn)=>{r.onsuccess=()=>{if(settled)return;try{fn?.(r.result)}catch(e){abort(e)}};r.onerror=()=>{prior??=r.error}};
  tx.onerror=e=>{prior??=e.target.error};tx.onabort=()=>finish(prior||tx.error||fail('abort'));
  tx.oncomplete=()=>{if(write&&opts.lostAck===true)finish(fail('write-uncertain','synthetic lost ACK'));else finish(prior,result)};
  try{run({s:n=>tx.objectStore(n),req,out:v=>{result=v}})}catch(e){abort(e)}
 })}finally{db.close()}
}
async function legacyOnce(factory,opts){
 const read=await transact(factory,LEGACY_DB,['assets','meta'],false,({s,req,out})=>req(s('meta').get('project'),meta=>req(s('assets').getAll(),rows=>out({meta,rows}))),opts);
 if(!read)return {state:'absent'};if(!read.meta){need(read.rows.length===0,'orphan old QA');return {state:'empty'};}
 const checked=await verifyArchivedR10(read);
 const sourceReceipts=[];for(const hash of read.meta.assetOrder){const r=read.rows.find(x=>x.hash===hash),{file,...rest}=r;need(checked.assets.some(x=>x.hash===hash),'old source lost');sourceReceipts.push({hash,receipt:await digest({...rest,size:file.size})});}
 return {state:'verified',revision:read.meta.revision,root:await digest({meta:read.meta,sourceReceipts}),assetOrder:read.meta.assetOrder.slice()};
}
export async function readLegacyRoot(factory,opts={}){
 const a=await legacyOnce(factory,opts),b=await legacyOnce(factory,opts);if(!equal(a,b))throw fail('legacy-changed');return a;
}
async function header(factory,opts={}){
 return transact(factory,DB_NAME,['manifest','pending'],false,({s,req,out})=>req(s('manifest').get(MK),manifest=>req(s('pending').get(PK),pending=>out({manifest:manifest??null,pending:pending??null}))),opts);
}
async function indexSnapshot(factory,opts={}){
 return transact(factory,DB_NAME,STORES,false,({s,req,out})=>{
  const r={};let waiting=STORES.length+3;const done=()=>{if(--waiting===0)out(r)};
  for(const n of STORES)req(s(n).getAllKeys(),keys=>{r[n+'Keys']=keys;done()});
  req(s('manifest').get(MK),m=>{r.manifest=m??null;done()});req(s('pending').get(PK),p=>{r.pending=p??null;done()});
  req(s('pending').getAll(),rows=>{r.pendingRows=rows;r.quarantine=rows.filter(x=>x?.phase==='quarantined');done()});
 },opts);
}
const hashProgressOpts=opts=>opts.onReferenceProgress?{...opts,onProgress:(done,total)=>opts.onReferenceProgress({stage:'verify-complete-hash',done,total})}:opts;
async function rawRow(factory,expected,opts={}){
 const sourceHash=expected.sourceHash,row=await transact(factory,DB_NAME,['raw'],false,({s,req,out})=>req(s('raw').get(sourceHash),r=>out(r??null)),opts);
 need(row?.hash===sourceHash,'raw original missing');
 if(expected.legacyRef){
  need(!Object.hasOwn(row,'file')&&!row.rawRef&&equal(row.header,expected.header)&&validLegacyRef(row.legacyRef,sourceHash,expected.sourceBytes)&&equal(row.legacyRef,expected.legacyRef),'legacy source reference storage mismatch');
  if(opts.metadataOnly===true)return row;
  return {hash:sourceHash,file:(await readLegacyReferencedAsset(factory,row.legacyRef,opts)).file};
 }
 if(expected.rawRef){
  need(!Object.hasOwn(row,'file')&&equal(row.rawRef,expected.rawRef),'raw reference storage mismatch');
  return {hash:sourceHash,file:await resolveStoredReference(row.rawRef,opts.referenceJournal,expected,{...opts,onProgress:undefined,onReferenceProgress:opts.onReferenceProgress})};
 }
 need(row.file instanceof Blob&&!Object.hasOwn(row,'rawRef'),'raw original missing or wrong representation');return row;
}
async function onePage(factory,key,opts={}){
 const r=await transact(factory,DB_NAME,['details','cores'],false,({s,req,out})=>req(s('details').get(key),detail=>req(s('cores').get(key),core=>out({detail,core}))),opts);
 need(r?.detail?.key===key&&r.core?.key===key,'page record missing');return r;
}
function indexExact(ix,m,p){
 const stage=p?.phase==='collecting'?p:null,quarantine=ix.quarantine??[];
 for(const q of quarantine)checkQuarantine(q,m);
 const pendingKeys=[...(p?[PK]:[]),...quarantine.map(q=>QK(q.sourceHash))].sort();
 need(equal(ix.manifestKeys.slice().sort(),[ARCHIVE_KEY,MK].sort())&&equal(ix.pendingKeys.slice().sort(),pendingKeys),'manifest/pending key');
 need(ix.pendingRows.length===ix.pendingKeys.length&&ix.pendingKeys.every((key,i)=>key===PK?equal(ix.pendingRows[i],p):ix.pendingRows[i]?.phase==='quarantined'&&key===QK(ix.pendingRows[i].sourceHash)),'pending registry key/value mismatch');
 if(p){need(p.version===VERSION&&p.setId===m.setId&&['collecting','published'].includes(p.phase),'pending identity');
  if(stage)need(stage.baseRoot===m.root&&stage.baseRevision===m.revision&&!m.sources.some(s=>s.sourceHash===stage.sourceHash),'staged base');
  else need(p.publishedRoot===m.root&&m.sources.some(s=>s.operationId===p.operationId&&s.sourceHash===p.sourceHash),'published state');
 }
 const all=[...m.sources,...(stage?[stage]:[]),...quarantine];
 need(new Set(all.map(x=>x.operationId)).size===all.length,'duplicate operation registry');
 const hashes=all.map(x=>x.sourceHash).sort(),pages=all.flatMap(x=>x.receipts.map(r=>r.key)).sort();
 need(new Set(hashes).size===hashes.length&&new Set(pages).size===pages.length,'duplicate registry');
 need(equal(ix.rawKeys.slice().sort(),hashes)&&equal(ix.detailsKeys.slice().sort(),pages)&&equal(ix.coresKeys.slice().sort(),pages)&&equal(ix.receiptsKeys.slice().sort(),m.sources.map(x=>x.operationId).sort()),'registry mismatch');
}
export async function initialize(factory,manifest,opts={}){
 await validateManifest(manifest);const old=await readLegacyEvidenceReadonly(factory,opts);need(manifest.revision===0&&equal(manifest.legacy,old.root),'initial legacy anchor');
 const archive=old.archive;await verifyLegacyArchive(archive,manifest.legacy);checkAbort(opts.signal);
 const r=await transact(factory,DB_NAME,STORES,true,({s,req,out})=>{let wait=STORES.length;
  for(const n of STORES)req(s(n).count(),c=>{if(c)throw fail('nonempty');if(--wait===0){req(s('manifest').add(archive,ARCHIVE_KEY));req(s('manifest').add(manifest,MK),()=>out(true));}})
 },{...opts,create:true});need(r,'initialize failed');return r;
}
export async function inspectState(factory,opts={}){
 const ix=await indexSnapshot(factory,opts);if(!ix)return {state:'empty',manifest:null,pending:null};
 if(!ix.manifest){need(STORES.every(n=>ix[n+'Keys'].length===0),'orphan registry');return {state:'empty',manifest:null,pending:null};}
 const m=ix.manifest,p=ix.pending;await validateManifest(m);indexExact(ix,m,p);
 const latest=await header(factory,opts);if(!equal(latest,{manifest:m,pending:p}))return {state:'changed',manifest:null,pending:null};
 // This is an exact key/root and legacy check, not yet a full raw/observation verification.
 return {state:'indexed',manifest:m,pending:p,quarantine:ix.quarantine??[]};
}
function matchCurrent(current,base,p){if(!equal(current,base))throw fail('conflict');}
export async function beginCollecting(factory,base,blob,operationId,opts={}){
 need(blob instanceof Blob,'explicit Blob admission only');return stageCollecting(factory,base,blob,operationId,opts);
}
export async function beginCollectingLegacy(factory,base,reference,operationId,opts={}){
 const asset=await readLegacyReferencedAsset(factory,reference,opts);
 return stageCollecting(factory,base,asset.file,operationId,opts,reference);
}
export async function beginCollectingReference(factory,base,reference,operationId,opts={}){
 const raw=await openEpochReader(opts.referenceJournal,reference,{...opts,onProgress:undefined,onReferenceProgress:opts.onReferenceProgress});return stageCollecting(factory,base,raw,operationId,opts);
}
async function stageCollecting(factory,base,blob,operationId,opts={},legacyRef=null){
 base=structuredClone(base);
 const before=await readCommitted(factory,opts);if(before.state!=='ready'||!equal(before.manifest,base))throw fail('conflict');if(before.pending)throw fail('write-uncertain');
 await assertLegacyWritable(factory,base,opts);
 const p=await makeCollecting(base,blob,operationId,opts);
 if(legacyRef){need(!p.rawRef&&validLegacyRef(legacyRef,p.sourceHash,p.sourceBytes),'legacy stage reference mismatch');p.legacyRef=structuredClone(legacyRef);}
 const quarantined=before.quarantine?.find(q=>q.sourceHash===p.sourceHash);
 if(quarantined){
  checkQuarantine(quarantined,base);
  need(equal(quarantined.header,p.header)&&quarantined.sourceBytes===p.sourceBytes&&equal(quarantined.rawRef??null,p.rawRef??null)&&equal(quarantined.legacyRef??null,p.legacyRef??null),'隔離中の原音形式が違います。同じ経路から再開してください。');
  // Verify the retained original, not just the newly picked source. Do not
  // copy or replace it; stale/corrupt data holds with an explicit exit.
  const old=(await rawRow(factory,quarantined,opts)).file;
  need(old.size===p.sourceBytes&&await hashSourceBlob(old,opts)===p.sourceHash,'隔離中の原音が一致しません。');
 }
 await assertSourceCurrent(blob);checkAbort(opts.signal);
 const r=await transact(factory,DB_NAME,['manifest','pending','raw'],true,({s,req,out})=>req(s('manifest').get(MK),m=>{
  matchCurrent(m,base);req(s('pending').get(PK),old=>{
   if(old)throw fail('write-uncertain');if(opts.inject==='raw-quota')throw fail('quota');
   req(s('pending').get(QK(p.sourceHash)),q=>{
    if(!equal(q??null,quarantined??null))throw fail('conflict');
    const admit=()=>{if(opts.inject==='raw-abort')throw fail('synthetic-abort');req(s('pending').add(p,PK),()=>out(p));};
    if(quarantined){
     req(s('raw').get(p.sourceHash),row=>{quarantineRawMatches(row,quarantined);req(s('pending').delete(QK(p.sourceHash)),admit);});
    }else{
     const raw=p.legacyRef?{hash:p.sourceHash,legacyRef:structuredClone(p.legacyRef),header:p.header}:p.rawRef?{hash:p.sourceHash,rawRef:structuredClone(p.rawRef),header:p.header}:{hash:p.sourceHash,file:blob,header:p.header};
     req(s('raw').add(raw,p.sourceHash),admit);
    }
   });
  })
 }),opts);
 need(r,'missing new database');return r;
}
export async function recoverOriginal(factory,operationId,opts={}){
 const h=await header(factory,opts),p=h?.pending;need(p?.operationId===operationId,'pending original unavailable');
 const row=await rawRow(factory,p,opts);need(row.file.size===p.sourceBytes&&await hashSourceBlob(row.file,hashProgressOpts(opts))===p.sourceHash,'pending raw digest');
 if(!equal(p,(await header(factory,opts))?.pending))throw fail('changed');
 return row.file;
}
// Explicit operation identity + expected committed root prevent stale UI
// from quarantining a new recording or an ACK awaiting receipt. No raw write.
export async function quarantineCollecting(factory,{expectedRoot,operationId,sourceHash},opts={}){
 const st=await inspectState(factory,opts),m=st.manifest,p=st.pending;
 need(st.state==='indexed'&&m?.root===expectedRoot&&p?.phase==='collecting'&&p.operationId===operationId&&p.sourceHash===sourceHash,'隔離対象が変化、または確定後です。先に照合してください。');
 const q={...p,phase:'quarantined',cursor:0,receipts:[],descriptor:null,detailJsonBytes:0,discardedPageCount:p.receipts.length};
 checkQuarantine(q,m);checkAbort(opts.signal);
 return transact(factory,DB_NAME,['manifest','pending','raw','details','cores'],true,({s,req,out})=>req(s('manifest').get(MK),current=>{
  matchCurrent(current,m);req(s('pending').get(PK),active=>{
   need(equal(active,p),'隔離対象が変わりました。');
   req(s('pending').get(QK(sourceHash)),old=>{
    need(!old,'隔離済みです。');req(s('raw').get(sourceHash),row=>{
     quarantineRawMatches(row,q);
     for(const r of p.receipts){req(s('details').delete(r.key));req(s('cores').delete(r.key));}
     if(opts.inject==='quarantine-abort')throw fail('synthetic-abort');
     req(s('pending').add(q,QK(sourceHash)));req(s('pending').delete(PK),()=>out(q));
    });
   });
  });
 }),opts);
}
export async function recoverQuarantinedOriginal(factory,{expectedRoot,operationId,sourceHash},opts={}){
 const st=await inspectState(factory,opts),q=st.quarantine?.find(x=>x.sourceHash===sourceHash);
 need(st.state==='indexed'&&st.manifest?.root===expectedRoot&&q?.operationId===operationId,'隔離対象が変わりました。');
 const raw=(await rawRow(factory,q,opts)).file;
 need(raw.size===q.sourceBytes&&await hashSourceBlob(raw,hashProgressOpts(opts))===q.sourceHash,'隔離した原音の照合ができません。');
 const again=await inspectState(factory,opts);
 need(again.manifest?.root===expectedRoot&&equal(q,again.quarantine?.find(x=>x.sourceHash===sourceHash)),'隔離対象が変わりました。');
 return raw;
}
// The permanent removal operation is intentionally separate. Both exact
// UI confirmation and the current detached source identity are required.
// References are detached, not a deletion of the underlying capture journal.
export async function deleteQuarantined(factory,{expectedRoot,operationId,sourceHash,confirmed},opts={}){
 need(confirmed===true,'削除の明示確認がありません。');
 const st=await inspectState(factory,opts),m=st.manifest,q=st.quarantine?.find(x=>x.sourceHash===sourceHash);
 need(st.state==='indexed'&&m?.root===expectedRoot&&q?.operationId===operationId,'隔離対象が変わりました。');
 checkQuarantine(q,m);checkAbort(opts.signal);
 return transact(factory,DB_NAME,['manifest','pending','raw'],true,({s,req,out})=>req(s('manifest').get(MK),current=>{
  matchCurrent(current,m);req(s('pending').get(PK),p=>{
   need(!current.sources.some(x=>x.sourceHash===sourceHash)&&p?.sourceHash!==sourceHash,'世界が参照しています。削除しません。');
   req(s('pending').get(QK(sourceHash)),saved=>{
    need(equal(saved,q),'隔離対象が変わりました。');
    req(s('raw').get(sourceHash),row=>{
     quarantineRawMatches(row,q);req(s('raw').delete(sourceHash));
     if(opts.inject==='delete-quarantine-abort')throw fail('synthetic-abort');
     req(s('pending').delete(QK(sourceHash)),()=>out({sourceHash,operationId,deleted:true,referenceDetached:!!(q.rawRef||q.legacyRef)}));
    });
   });
  });
 }),opts);
}
export async function appendPage(factory,operationId,page,opts={}){
 page=structuredClone(page);const h=await header(factory,opts),p=h?.pending,m=h?.manifest;
 if(!m||p?.operationId!==operationId||p.phase!=='collecting'||p.baseRoot!==m.root)throw fail('conflict');
 const q=await verifyPage(page,p,m.rulers),next={...p,cursor:page.endSecond,descriptor:p.descriptor??structuredClone(page.descriptor),receipts:[...p.receipts,q.receipt],detailJsonBytes:p.detailJsonBytes+page.receipt.length};
 checkAbort(opts.signal);
 const result=await transact(factory,DB_NAME,['manifest','pending','details','cores'],true,({s,req,out})=>req(s('manifest').get(MK),current=>{
  matchCurrent(current,m);req(s('pending').get(PK),old=>{
   if(!equal(old,p))throw fail('conflict');
   if(opts.inject==='page-quota')throw fail('quota');req(s('details').add(q.detail,q.receipt.key));
   if(opts.inject==='page-abort')throw fail('synthetic-abort');req(s('cores').add(q.core,q.receipt.key));
   req(s('pending').put(next,PK),()=>out(next));
  })
 }),opts);
 need(result,'missing new database');return result;
}
export async function reconcilePage(factory,operationId,page,opts={}){
 try{
 const h=await header(factory,opts),p=h?.pending,m=h?.manifest;if(!m||p?.operationId!==operationId||p.phase!=='collecting')return {state:'unknown'};
 if(p.cursor===page.startSecond){const q=await verifyPage(page,p,m.rulers),presence=await transact(factory,DB_NAME,['details','cores'],false,({s,req,out})=>req(s('details').get(q.receipt.key),d=>req(s('cores').get(q.receipt.key),c=>out(!!d||!!c))),opts);if(presence!==false||!equal(h,await header(factory,opts)))return {state:'unknown'};return {state:'absent',cursor:p.cursor};}
 const receipt=p.receipts.find(r=>r.detail.startSecond===page.startSecond);
 if(!receipt)return {state:'unknown'};
 const stored=await onePage(factory,receipt.key,opts),expected=await verifyPage(page,p,m.rulers,{expectedStart:receipt.detail.startSecond});
 const got=await verifyPage(stored.detail.page,p,m.rulers,{expectedStart:receipt.detail.startSecond});
 if(equal(expected.receipt,receipt)&&equal(got.receipt,receipt)&&equal(got.detail,stored.detail)&&equal(got.core,stored.core)&&equal(h,await header(factory,opts)))return {state:'found',cursor:p.cursor,receipt};
 }catch{}
 return {state:'unknown'};
}
async function checkStoredPages(factory,m,p,opts={}){
 let cursor=0,sum=0,cohort=[];
 for(const r of p.receipts){
  need(r.detail.startSecond===cursor,'page hole or order');
  const stored=await onePage(factory,r.key,opts),q=await verifyPage(stored.detail.page,p,m.rulers,{expectedStart:cursor});
  need(equal(q.receipt,r)&&equal(q.detail,stored.detail)&&equal(q.core,stored.core),'stored page mismatch');
  if(p.registration)for(const f of stored.detail.page.fragments)if(f.valid&&cohort.length<30)cohort.push(f);
  cursor=r.detail.endSecond;sum+=r.detail.length;opts.onVerifiedPage?.({sourceHash:p.sourceHash,cursor,detailBytes:r.detail.length,coreBytes:r.core.length});
 }
 need(cursor===p.cursor&&sum===p.detailJsonBytes,'page coverage');
 if(p.registration)await verifyRegistrationAgainstRows(p,cohort);
}
export async function finalize(factory,operationId,complete,opts={}){
 complete=structuredClone(complete);const h=await header(factory,opts),m=h?.manifest,p=h?.pending;if(!m||p?.operationId!==operationId||p.phase!=='collecting'||p.baseRoot!==m.root)throw fail('conflict');
 await assertLegacyWritable(factory,m,opts);
 const prior=await readCommitted(factory,opts);if(prior.state!=='ready'||!equal(prior.manifest,m)||!equal(prior.pending,p))throw fail('conflict');
 await checkStoredPages(factory,m,p,opts);
 const raw=(await rawRow(factory,p,opts)).file;
 const verified=await verifyComplete(complete,p,raw,hashProgressOpts(opts));
 // Optional independent numerical re-observation proof against original bytes.
 // No detail arrays retained beyond one emitted page.
 if(opts.reobserve===true||p.rawRef){
  let cursor=0,last=null;
  opts.onProgress?.({stage:'publication-reobserve',done:0,total:p.cursor});
  for await(const msg of observeLongSource(raw,{signal:opts.signal,pageSeconds:30,onProgress:q=>{if(q.stage==='observe')opts.onProgress?.({...q,stage:'publication-reobserve'});else if(q.stage==='hash')opts.onProgress?.({...q,stage:'publication-reobserve-hash'});}})){
   if(msg.kind==='provisional-page'){const r=p.receipts[cursor++];need(r&&equal(r.detail,msg.receipt),'source re-observe mismatch');}
   else last=msg;
  }
  need(cursor===p.receipts.length&&equal(last,complete),'source re-observe final mismatch');
 }
 const next=await publishManifest(m,verified);await assertSourceCurrent(raw);checkAbort(opts.signal);
 await assertLegacyWritable(factory,m,opts);
 return transact(factory,DB_NAME,['manifest','pending','receipts'],true,({s,req,out})=>req(s('manifest').get(MK),current=>{
  matchCurrent(current,m);req(s('pending').get(PK),old=>{
   if(!equal(old,p))throw fail('conflict');req(s('receipts').add({operationId,fromRoot:m.root,toRoot:next.root,sourceHash:p.sourceHash},operationId));
   if(opts.inject==='publish-abort')throw fail('synthetic-abort');
   req(s('manifest').put(next,MK));req(s('pending').put({...verified,phase:'published',publishedRoot:next.root},PK),()=>out(next));
  })
 }),opts);
}
function sourceAsPending(m,s){return {...s,version:VERSION,phase:'published',setId:m.setId,cursor:s.observations};}
export async function readCommitted(factory,opts={}){
 const state=await inspectState(factory,opts);if(state.state!=='indexed')return state;const {manifest:m,pending:p}=state;
 await readArchivedLegacy(factory,m,opts);
 for(const source of m.sources){
  const v=sourceAsPending(m,source);await checkStoredPages(factory,m,v,opts);
  if(source.legacyRef){await rawRow(factory,source,{...opts,metadataOnly:true});await verifyCompleteReceipt(source.complete,v);}else await verifyComplete(source.complete,v,(await rawRow(factory,source,opts)).file,hashProgressOpts(opts));
  const r=await transact(factory,DB_NAME,['receipts'],false,({s,req,out})=>req(s('receipts').get(source.operationId),x=>out(x)),opts);
  need(r?.operationId===source.operationId&&r.sourceHash===source.sourceHash&&typeof r.fromRoot==='string'&&typeof r.toRoot==='string','publish receipt');
 }
 let from=null;
 for(let i=0;i<m.sources.length;i++){
  const source=m.sources[i],r=await transact(factory,DB_NAME,['receipts'],false,({s,req,out})=>req(s('receipts').get(source.operationId),out),opts);
  const {root,...fields}=m;
  const expectedBase=await seal({...fields,rulers:await rulersForSources(m.genesisRulers,m.sources.slice(0,i)),revision:i,sources:m.sources.slice(0,i)});
  const expectedNext=await seal({...fields,rulers:await rulersForSources(m.genesisRulers,m.sources.slice(0,i+1)),revision:i+1,sources:m.sources.slice(0,i+1)});
  need(r.fromRoot===expectedBase.root&&r.toRoot===expectedNext.root&&(!from||from===r.fromRoot),'publish receipt chain');from=r.toRoot;
 }
 if(m.sources.length)need(from===m.root,'last receipt root');
 if(!equal({manifest:m,pending:p},await header(factory,opts)))return {state:'changed',manifest:null,pending:null};
 return {state:'ready',manifest:m,pending:p,quarantine:state.quarantine??[]};
}
export async function reconcileCompletion(factory,operationId,opts={}){
 try{
 const s=await readCommitted(factory,opts);if(s.state!=='ready')return {state:'unknown'};
 if(s.pending?.operationId===operationId)return s.pending.phase==='published'?{state:'found-held',manifest:s.manifest}: {state:'collecting',cursor:s.pending.cursor,manifest:s.manifest};
 if(!s.pending&&s.manifest.sources.some(x=>x.operationId===operationId))return {state:'found-acknowledged',manifest:s.manifest};
 }catch{}
 return {state:'unknown'};
}
export async function acknowledge(factory,operationId,opts={}){
 const r=await reconcileCompletion(factory,operationId,opts);if(r.state!=='found-held')throw fail('write-uncertain');
 return transact(factory,DB_NAME,['manifest','pending'],true,({s,req,out})=>req(s('manifest').get(MK),m=>{
  matchCurrent(m,r.manifest);req(s('pending').get(PK),p=>{if(p?.operationId!==operationId||p.phase!=='published'||p.publishedRoot!==m.root)throw fail('conflict');req(s('pending').delete(PK),()=>out(m))})
 }),opts);
}
export async function readCorePage(factory,sourceHash,startSecond,opts={}){
 // Core-only: read independently receipted packed data. Cold readCommitted
 // is required before adoption, and checks full detail/source records.
 const state=await inspectState(factory,opts),m=state.manifest,p=state.pending;
 if(state.state!=='indexed')throw fail(state.state);
 const source=m.sources.find(x=>x.sourceHash===sourceHash),r=source?.receipts.find(x=>x.detail.startSecond===startSecond);if(!r)return null;
 if(source.rawRef)await rawRow(factory,source,opts);
 const stored=await transact(factory,DB_NAME,['cores'],false,({s,req,out})=>req(s('cores').get(r.key),out),opts);
 need(stored?.key===r.key&&equal(await packedReceipt(stored.packed),r.core),'core receipt');
 const rows=unpackCore(stored.packed);
 need(rows.length===r.detail.endSecond-r.detail.startSecond&&rows.every((v,i)=>v.sourceHash===sourceHash&&v.comparisonDomain===source.domain&&v.rulerHash===source.rulerHash&&v.startFrame===r.startFrame+i*source.header.sampleRate&&v.endFrame===v.startFrame+source.header.sampleRate),'core identity');
 if(!equal({manifest:m,pending:p},await header(factory,opts)))throw fail('changed');return rows;
}
export async function readDetailPage(factory,sourceHash,startSecond,opts={}){
 const state=await inspectState(factory,opts),m=state.manifest,p=state.pending;
 if(state.state!=='indexed')throw fail(state.state);
 const source=m.sources.find(x=>x.sourceHash===sourceHash),r=source?.receipts.find(x=>x.detail.startSecond===startSecond);if(!r)return null;
 if(source.rawRef)await rawRow(factory,source,opts);
 const stored=await onePage(factory,r.key,opts),q=await verifyPage(stored.detail.page,sourceAsPending(m,source),m.rulers,{expectedStart:startSecond});
 need(equal(q.receipt,r)&&equal(q.core,stored.core)&&equal(q.detail,stored.detail),'detail receipt');
 if(!equal({manifest:m,pending:p},await header(factory,opts)))throw fail('changed');return stored.detail.page.fragments;
}
// Optional draw-only read after a verified page receipt. One readonly IDB
// transaction binds a provisional page to its exact pending operation + root.
// Not a publication, no official graph/terrain, and does not carry PCM.
export async function readPendingPreviewPage(factory,operationId,startSecond,opts={}){
 need(typeof operationId==='string'&&Number.isSafeInteger(startSecond)&&startSecond>=0&&startSecond%30===0,'preview query');
 const snapshot=await transact(factory,DB_NAME,['manifest','pending','cores'],false,({s,req,out})=>req(s('manifest').get(MK),m=>req(s('pending').get(PK),p=>{
  need(m&&p?.phase==='collecting'&&p.operationId===operationId&&p.baseRoot===m.root&&p.baseRevision===m.revision&&p.version===VERSION&&p.setId===m.setId&&!p.rawRef,'preview pending scope / ordinary WAV only');
  const r=p.receipts.find(x=>x.detail.startSecond===startSecond);need(r&&r.detail.endSecond<=p.cursor&&opts.expectedReceipt&&equal(r,opts.expectedReceipt),'preview page not durably confirmed');
  req(s('cores').get(r.key),core=>out({m,p,r,core}));
 })),opts);
 need(snapshot,'preview unavailable');const {m,p,r,core}=snapshot;
 await validateManifest(m);
 need(core?.key===r.key&&equal(await packedReceipt(core.packed),r.core),'preview core receipt');
 const rows=unpackCore(core.packed),rate=p.header.sampleRate,end=r.detail.endSecond;
 need(rows.length===end-startSecond&&rows.every((x,i)=>x.id===p.sourceHash+':'+(startSecond+i)*rate+':'+(startSecond+i+1)*rate&&x.sourceHash===p.sourceHash&&x.comparisonDomain===p.domain&&x.rulerHash===p.rulerHash),'preview canonical owner scope');
 const latest=await header(factory,opts);checkAbort(opts.signal);
 need(equal(latest,{manifest:m,pending:p}),'preview root advanced');
 return {kind:'soundrium.m11.pending-D-preview.v1',operationId,baseRoot:m.root,sourceHash:p.sourceHash,domain:p.domain,rulerHash:p.rulerHash,startSecond,endSecond:end,receipt:r.core.sha,rows:rows.map(x=>({id:x.id,startFrame:x.startFrame,endFrame:x.endFrame,valid:x.valid,rms:x.rms,detail:x.positions.detail,coarse:x.coarse}))};
}
// Explicit restart after crash/reload. The exact source observer starts at
// zero in its current research API; confirmed staged pages are compared and
// skipped, never rewritten or duplicated. No final publication is automatic.
export async function resumeCollecting(factory,operationId,opts={}){
 const original=await recoverOriginal(factory,operationId,opts);let skipped=0,added=0,complete=null,previewEnabled=original instanceof Blob&&typeof opts.onPreviewPage==='function';
 const offer=async (page,receipt)=>{if(!previewEnabled)return;try{need(receipt&&equal(receipt.detail,page.receipt),'preview observer receipt');const packet=await readPendingPreviewPage(factory,operationId,page.startSecond,{...opts,expectedReceipt:receipt});checkAbort(opts.signal);opts.onPreviewPage(packet);}catch(e){previewEnabled=false;try{opts.onPreviewError?.(String(e.message??e));}catch{}}};
 // Ordinary Blob only. Independent verifyPublication below remains serial.
 const dev=globalThis.navigator,eligible=ordinaryBlob(original)&&original.size>=10*1024*1024&&dev?.hardwareConcurrency>=8&&dev?.deviceMemory>=8;
 const parallelRanges=eligible?selectLongRanges(original,await readLongHeader(original,{signal:opts.signal}),dev):1;
 for await(const page of observeLongSource(original,{signal:opts.signal,pageSeconds:30,onProgress:opts.onProgress,parallelRanges,onRoute:r=>{opts.onProgress?.({stage:'long-analysis-route',mode:r.mode,workers:r.workers??1});}})){
  checkAbort(opts.signal);
  if(page.kind==='complete-source'){complete=page;break;}
  const status=await reconcilePage(factory,operationId,page,opts);
  if(status.state==='found'){skipped++;opts.onStagedPage?.({cursor:status.cursor,skipped:true});await offer(page,status.receipt);continue;}
  if(status.state!=='absent')throw fail('write-uncertain','page recovery held');
  const stored=await appendPage(factory,operationId,page,opts);added++;opts.onStagedPage?.({cursor:stored.cursor,skipped:false});await offer(page,stored.receipts[stored.receipts.length-1]);
 }
 need(complete,'source completion unavailable');
 return {state:'ready-to-verify',complete,skipped,added};
}
// Read the original legacy ledger without an upgrade or write, then match the
// independent before/after archive root. Entire R10 is bounded by its old cap.
export async function readLegacyEvidenceReadonly(factory,opts={}){
 const root=await readLegacyRoot(factory,opts);
 if(root.state==='absent'||root.state==='empty')return {root,assets:[],meta:null,archive:archiveCandidate(root,null,[])};
 const promised=await transact(factory,LEGACY_DB,['assets','meta'],false,({s,req,out})=>req(s('meta').get('project'),meta=>req(s('assets').getAll(),rows=>out({meta,rows}))),opts);
 need(promised?.meta,'legacy unavailable');
 const checked=await verifyArchivedR10(promised);
 const receipts=[];for(const hash of promised.meta.assetOrder){const row=promised.rows.find(x=>x.hash===hash),{file,...rest}=row;receipts.push({hash,receipt:await digest({...rest,size:file.size})});}
 const evidenceRoot=await digest({meta:promised.meta,sourceReceipts:receipts});
 need(evidenceRoot===root.root&&equal(root,await readLegacyRoot(factory,opts)),'legacy root changed');
 return {root,assets:checked.assets,meta:checked.meta,rawMeta:checked.rawMeta,archive:archiveCandidate(root,promised.meta,promised.meta.assetOrder.map(h=>promised.rows.find(x=>x.hash===h)))};
}
// Read private archive in the same transaction as the manifest. No old DB
// audio or metadata is read on the normal detail/selection path.
export async function readArchivedLegacy(factory,manifest,opts={}){
 const pair=await transact(factory,DB_NAME,['manifest'],false,({s,req,out})=>req(s('manifest').get(MK),m=>req(s('manifest').get(ARCHIVE_KEY),archive=>out({m,archive}))),opts);
 need(pair&&equal(pair.m,manifest),'legacy archive manifest changed');
 return verifyLegacyArchive(pair.archive,manifest.legacy);
}
export async function currentLegacyStatus(factory,archive,rulers,opts={},sources=[]){
 try{
  const live=await readLegacyEvidenceReadonly(factory,opts),verified=await verifyLegacyArchive(live.archive,live.root);
  const status=classifyLegacy(archive,verified,rulers);
  if(status.state==='read-only')return status;
  const adoptedMissing=[];for(const s of sources)if(s.legacyRef&&!await matchesLegacyReference(s.legacyRef,verified.assets.find(a=>a.hash===s.sourceHash)??{}))adoptedMissing.push(s.sourceHash);
  if(adoptedMissing.length)return {...status,state:'read-only',reason:'adopted-legacy-source-changed',missingOrChanged:adoptedMissing,added:[]};
  const added=status.added.filter(a=>!sources.some(s=>s.sourceHash===a.hash));return {...status,added,collisions:status.collisions?.filter(d=>added.some(x=>x.domain===d))??[],state:status.state==='new-sources'&&!added.length?'view-only':status.state};
 }catch(e){checkAbort(opts.signal);return {state:'read-only',reason:'legacy-unavailable-or-unverified',added:[],error:String(e.message??e)};}
}
export async function assertLegacyWritable(factory,m,opts={}){
 const archive=await readArchivedLegacy(factory,m,opts),status=await currentLegacyStatus(factory,archive,m.rulers,opts,m.sources);
 if(status.state==='read-only')throw fail('legacy-stale','旧世界の原音・定規が変わったため、既存の確定世界は読取専用です。');
 return status;
}
export async function readLegacyReferencedAsset(factory,reference,opts={}){
 const row=await transact(factory,LEGACY_DB,['assets'],false,({s,req,out})=>req(s('assets').get(reference.sourceHash),out),opts);
 need(row?.file instanceof Blob,'元の音が見つかりません。');
 const {file,...rest}=row;need(await matchesLegacyReference(reference,{...rest,size:file.size}),'旧原音の証拠が変わりました。');
 const verified=await validateRecordedAsset(row,{includeIntegrity:true});
 need(verified.hash===reference.sourceHash&&verified.file.size===reference.sourceBytes,'旧原音照合失敗');
 checkAbort(opts.signal);return verified;
}
export async function selectNewLegacyReference(factory,manifest,sourceHash,opts={}){
 const status=await assertLegacyWritable(factory,manifest,opts);
 need(status.added.some(a=>a.hash===sourceHash)&&!manifest.sources.some(s=>s.sourceHash===sourceHash),'旧世界に追加された未登録原音を選んでください。');
 const live=await readLegacyEvidenceReadonly(factory,opts),a=live.archive.assets.find(x=>x.hash===sourceHash);
 need(a,'legacy source changed');return makeLegacyReference(a);
}
export async function readLegacySourceReadonly(factory,expected,opts={}){
 const raw=await transact(factory,LEGACY_DB,['assets'],false,({s,req,out})=>req(s('assets').get(expected.hash),out),opts);
 need(raw?.file instanceof Blob&&compareLegacySource(expected,raw),'元の音が見つかりません、または観測根拠が変わりました。');
 const checked=await validateRecordedAsset(raw,{includeIntegrity:true});
 need(equal(checked.analysis,expected.analysis)&&equal(checked.integrity,expected.integrity),'旧原音の証拠が変わりました。');
 checkAbort(opts.signal);return checked;
}
// Explicit access to a verified committed original only, no pending raw
// leakage into world playback. Caller still pins snapshot before using it.
export async function readCommittedOriginalReadonly(factory,sourceHash,root,opts={}){
 const before=await inspectState(factory,opts),m=before.manifest;
 need(before.state==='indexed'&&m.root===root,'world root changed');
 const source=m.sources.find(s=>s.sourceHash===sourceHash);need(source,'unknown committed raw');
 const raw=await rawRow(factory,source,opts);
 need(raw.file.size===source.sourceBytes&&await hashSourceBlob(raw.file,hashProgressOpts(opts))===sourceHash,'raw original mismatch');
 need(equal(before,await inspectState(factory,opts)),'world changed');
 return {file:raw.file,header:source.header,hash:sourceHash};
}

/** Retention evidence only. No journal deletion method is provided.
 * Any missing/corrupt registry is a hold, not permission to delete an epoch. */
export async function retentionRoots(factory,opts={}){
 const state=await inspectState(factory,opts);need(state.state==='indexed','retention registry unavailable: hold all epochs');
 const {manifest,pending}=state,all=[...manifest.sources,...(pending?.phase==='collecting'?[pending]:[]),...(state.quarantine??[])],roots=[];
 for(const x of all)if(x.rawRef){
  const binding=x.rawRef,ref=binding.reference;need(typeof binding.journalNamespace==='string'&&binding.journalNamespace.length>0&&binding.referenceDigest===await digest(ref)&&ref.sourceHash===x.sourceHash&&ref.sourceBytes===x.sourceBytes,'retention reference mismatch');
  const row=await transact(factory,DB_NAME,['raw'],false,({s,req,out})=>req(s('raw').get(x.sourceHash),out),opts);
  need(row?.hash===x.sourceHash&&!Object.hasOwn(row,'file')&&equal(row.rawRef,binding),'retention original row mismatch');
  roots.push({journalNamespace:binding.journalNamespace,sessionId:ref.sessionId,epoch:ref.epoch,originRoot:ref.originRoot,sealRoot:ref.sealRoot,sourceHash:x.sourceHash,phase:x.phase==='quarantined'?'quarantined':x===pending?'collecting':'published'});
 }
 if(!equal({manifest,pending},await header(factory,opts)))throw fail('changed');
 return {registryRoot:manifest.root,roots,deletionAllowed:false};
}
export async function openPublishedOriginal(factory,sourceHash,opts={}){
 const state=await readCommitted(factory,opts);need(state.state==='ready'&&collectingPending(state.pending),'published source not acknowledged');
 const source=state.manifest.sources.find(x=>x.sourceHash===sourceHash);need(source,'source missing');
 const file=(await rawRow(factory,source,opts)).file;
 if(!equal({manifest:state.manifest,pending:state.pending},await header(factory,opts)))throw fail('changed');
 return file;
}
