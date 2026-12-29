import {existingResolver,scanEpochs,displayEpoch,withLiveLease,acquireLiveLease,reconcileOpenPrefix,verifySealedEpoch,RAW_JOURNAL_DB} from './live-service.mjs';
import {createLiveJournal} from '../m10-live-journal.mjs';
import {prepareLiveExport} from '../m10-live-export.mjs';
import {readSnapshot,snapshotSummary,importSealedEpoch,continuePending,getOriginalSpan} from './lab-store.mjs';
import {catchUpSealedCompact} from './compact-catchup.mjs';
import {openEpochReader,exportEpochParts} from './raw-reader.mjs';
import {createSealedReference} from './sealed-reference.mjs';
import {assertSourceCurrent} from './raw-reader.mjs';
import {streamRawReceipt} from './raw-stream.mjs';
import {digest,equal} from './m11-g1-storage-bridge-research/manifest.mjs';
const need=(c,m)=>{if(!c)throw Error(m)};
export function createLiveActions({factory,keyRange,locks}){
 let exportJob=null;
 async function withResolver(fn){const resolver=await existingResolver(factory,keyRange);try{return await fn(resolver)}finally{await resolver?.close?.()}}
 const options=(resolver,extra)=>({...extra,referenceJournal:resolver??undefined,onReferenceProgress:extra.onReferenceProgress??extra.onProgress});
 async function snapshot(extra={}){return withResolver(async ro=>snapshotSummary(await readSnapshot(factory,options(ro,extra))))}
 async function scan(){return withResolver(async ro=>{const state=await scanEpochs(ro);return {epochs:state.epochs.map(displayEpoch),open:state.open.map(displayEpoch)}})}
 async function heavy(fn){need(!exportJob,'分割原音の書出中です。');return withLiveLease(locks,()=>withResolver(fn));}
 async function adopt({sessionId,epoch,root},extra={}){
  return heavy(async ro=>{need(ro,'原音の録音台帳がありません。');const ref=await verifySealedEpoch(ro,sessionId,epoch,root,options(ro,extra));return snapshotSummary(await importSealedEpoch(factory,ref,options(ro,extra)))});
 }
 async function adoptPrefix({sessionId,epoch,root,confirmed,confirmedSeconds},extra={}){
  need(confirmed===true,'末尾不明の確定秒の採用には明示確認が必要です。');
  return heavy(async ro=>{need(ro,'原音の録音台帳がありません。');const m=await ro.metadata(sessionId,epoch);need(m?.state==='interrupted'&&m.root===root&&Number.isSafeInteger(confirmedSeconds)&&confirmedSeconds>0&&confirmedSeconds===Math.floor(m.committedFrames/m.sampleRate),'中断録音の確定秒が変わりました。');
   const ref=await createSealedReference(ro,sessionId,epoch,{...extra,mode:'prefix'});need(ref.sealRoot===root&&ref.nativeFrames===confirmedSeconds*m.sampleRate,'中断録音の照合が変わりました。');return snapshotSummary(await importSealedEpoch(factory,ref,options(ro,extra)));});
 }
 async function streamWav({sessionId,epoch,root,directory,confirmed,openRecoveredPrefix},extra={}){
  need(confirmed===true&&typeof directory?.getDirectoryHandle==='function','保存フォルダを明示選択してください。');
  return heavy(async ro=>{
   need(ro,'原音の録音台帳がありません。');const m=await ro.metadata(sessionId,epoch);need(m?.root===root&&(m.state==='complete'||m.state==='interrupted'&&openRecoveredPrefix===true),'録音の確定状態を明示確認してください。');
   const ref=await createSealedReference(ro,sessionId,epoch,{...extra,mode:m.state==='complete'?'complete':'preserved'});need(ref.sealRoot===root,'録音版が変わりました。');const reader=await openEpochReader(ro,ref,extra);
   const name='soundrium-wav-'+crypto.randomUUID();let exists=false;try{await directory.getDirectoryHandle(name);exists=true}catch(e){if(e?.name!=='NotFoundError')throw e}need(!exists,'書出先名が重複しました。');
   const folder=await directory.getDirectoryHandle(name,{create:true}),fileName=ref.unknownTail?'confirmed-prefix-unknown-tail.wav':'original.wav',handle=await folder.getFileHandle(fileName,{create:true}),w=await handle.createWritable();
   try{await streamRawReceipt({length:reader.size,read:reader.read},{signal:extra.signal,expected:ref.receipt,onPart:async p=>{await w.write(p.bytes);extra.onProgress?.({stage:'stream-wav',done:p.end,total:reader.size})}});await assertSourceCurrent(reader);await w.close();}
   catch(e){await w.abort?.().catch(()=>{});throw e}
   const file=await handle.getFile();need(file.size===ref.sourceBytes,'WAV保存サイズ不一致');await streamRawReceipt({length:file.size,read:async(a,b)=>new Uint8Array(await file.slice(a,b).arrayBuffer())},{signal:extra.signal,expected:ref.receipt});await assertSourceCurrent(reader);
   const manifest={version:'soundrium.m11.stream-wav.v1',fileName,rawReference:ref,unknownTail:ref.unknownTail===true,verified:true};const mh=await folder.getFileHandle('manifest.json',{create:true}),mw=await mh.createWritable();
   try{await mw.write(JSON.stringify(manifest));await mw.close()}catch(e){await mw.abort?.().catch(()=>{});throw e}
   need(equal(JSON.parse(await (await mh.getFile()).text()),manifest),'manifest readback mismatch');return {folder:name,sourceBytes:ref.sourceBytes,unknownTail:manifest.unknownTail,sourceHash:ref.sourceHash};
  });
 }
 async function resume(extra={}){return heavy(async ro=>snapshotSummary(await continuePending(factory,options(ro,extra))))}
 async function catchUp(args,extra={}){return heavy(async resolver=>{need(resolver,'原音の録音台帳がありません。');return catchUpSealedCompact({resolver,indexedDB:factory,...args,...extra});});}
 async function recoverOpen(args){need(!exportJob,'書出中です。');return reconcileOpenPrefix({factory,keyRange,locks,...args,writerFactory:async()=>createLiveJournal({indexedDB:factory,keyRange,name:RAW_JOURNAL_DB})});}
 async function span({sourceHash,startSecond},extra={}){
  return heavy(async ro=>{const s=await readSnapshot(factory,options(ro,extra));need(s.pending?.phase!=='published','確定処理中です。');const source=s.manifest?.sources.find(x=>x.sourceHash===sourceHash);need(source,'確定済み原音がありません。');
   need(Number.isSafeInteger(startSecond)&&startSecond>=0&&startSecond<source.observations,'観測秒の範囲外');const startFrame=startSecond*source.header.sampleRate,endFrame=startFrame+source.header.sampleRate;
   return getOriginalSpan(factory,s,{id:sourceHash+':'+startFrame+':'+endFrame,sourceHash,startFrame,endFrame},options(ro,extra));});
 }
 async function startRecoveryExport({sessionId,epoch,root,confirmed,openRecoveredPrefix},extra={}){
  need(!exportJob,'前の書出を終了してください。');need(confirmed===true,'原音の書出を明示確認してください。');
  const lease=await acquireLiveLease(locks);let ro;
  try{ro=await existingResolver(factory,keyRange);need(ro,'原音の録音台帳がありません。');const snapshot=await ro.metadata(sessionId,epoch);need(snapshot?.root===root,'録音台帳の版が変わりました。');
   const ex=await prepareLiveExport(ro,{snapshot,confirmed:true,openRecoveredPrefix:openRecoveredPrefix===true,signal:extra.signal,onVerifyProgress:p=>extra.onProgress?.({stage:'verify-export',...p})});
   exportJob={lease,ro,ex,snapshot};return {status:ex.status(),epoch:displayEpoch(snapshot)};
  }catch(e){await ro?.close?.();lease.release();await lease.done();throw e;}
 }
 async function cancelRecoveryExport(){const e=exportJob;exportJob=null;if(e){await e.ro.close?.();e.lease.release();await e.lease.done();}return {cancelled:true};}
 async function nextRecoveryPart(){
  const x=exportJob;need(x,'分割書出を先に準備してください。');
  try{need(equal(x.snapshot,await x.ro.metadata(x.snapshot.sessionId,x.snapshot.epoch)),'録音台帳が変わりました。');const part=await x.ex.nextPart();need(equal(x.snapshot,await x.ro.metadata(x.snapshot.sessionId,x.snapshot.epoch)),'録音台帳が変わりました。');return {part,status:x.ex.status()};}catch(e){await cancelRecoveryExport();throw e;}
 }
 async function finishRecoveryExport(){
  const x=exportJob;need(x,'分割書出がありません。');
  try{need(equal(x.snapshot,await x.ro.metadata(x.snapshot.sessionId,x.snapshot.epoch)),'録音台帳が変わりました。');const out=x.ex.manifest();await cancelRecoveryExport();return out;}catch(e){await cancelRecoveryExport();throw e;}
 }
 async function portable({sessionId,epoch,root,directory,confirmed},extra={}){
  need(confirmed===true&&typeof directory?.getDirectoryHandle==='function','保存フォルダを明示選択してください。');
  return heavy(async ro=>{need(ro,'原音の録音台帳がありません。');const ref=await verifySealedEpoch(ro,sessionId,epoch,root,options(ro,extra));const reader=await openEpochReader(ro,ref,options(ro,extra));const name='soundrium-original-'+ref.sourceHash.slice(0,12)+'-'+crypto.randomUUID();
   let exists=false;try{await directory.getDirectoryHandle(name);exists=true}catch(e){if(e?.name!=='NotFoundError')throw e}need(!exists,'書出先名が重複しました。');
   const folder=await directory.getDirectoryHandle(name,{create:true}),fileName=i=>'part-'+String(i+1).padStart(5,'0')+'.bin';
   const write=async(n,b)=>{const h=await folder.getFileHandle(n,{create:true}),w=await h.createWritable();try{await w.write(b);await w.close()}catch(e){await w.abort?.().catch(()=>{});throw e}return h};
   const sink={
    writePart:async p=>{await write(fileName(p.index),p.bytes);extra.onProgress?.({stage:'portable-export',done:p.end,total:ref.sourceBytes});return {index:p.index,start:p.start,end:p.end,sha:p.sha}},
    readPart:async i=>new Uint8Array(await (await (await folder.getFileHandle(fileName(i))).getFile()).arrayBuffer()),
    finish:async (manifest,hash)=>{const h=await write('manifest.json',new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'}));const check=JSON.parse(await (await h.getFile()).text());need(await digest(check)===hash,'書出したマニフェストが一致しません。');return {confirmed:true,manifestDigest:hash}},
   };
   const manifest=await exportEpochParts(reader,sink,extra);return {folder:name,sourceHash:manifest.sourceHash,sourceBytes:manifest.sourceBytes,parts:manifest.partHashes.length};
  });
 }
 return {snapshot,scan,adopt,adoptPrefix,streamWav,resume,catchUp,recoverOpen,span,startRecoveryExport,nextRecoveryPart,finishRecoveryExport,cancelRecoveryExport,portable};
}
