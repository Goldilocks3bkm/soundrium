// Post-stop research candidate; exact selected G2 epoch only. Read-only
// verification of existing C/TL stores DOES NOT call scan/startEpoch/append.
// Deliberate explicit analysis action is separate, writes only its C/TL.
import {expectedToken} from './m10-live-journal.mjs';
import {createLiveCompactObservationStore,expectedCompactToken,LIVE_COMPACT_STORE_DB} from './m10-live-compact-observation-store.mjs';
import {createLiveCompactBlockStore,LIVE_COMPACT_BLOCK_STORE_DB} from './m10-live-compact-block-store.mjs';
import {compactBlockOriginAnchor,aggregateCompactBlock} from './m10-live-compact-block-aggregate.mjs';
import {canonicalObservationData as canonical} from './m10-live-observation-store.mjs';
import {checkAbort} from './long-source-io.mjs';
const assert=(ok,msg)=>{if(!ok)throw Error(msg)},same=(a,b)=>canonical(a)===canonical(b);
const admitted=new WeakSet();
export const isVerifiedSpecimenReplay=x=>admitted.has(x);
export async function verifySpecimenRaw(journal,verified,{signal}={}){
 checkAbort(signal);
 const s=verified?.snapshot,r=verified?.report;
 assert(s&&r&&['complete','interrupted'].includes(s.state)&&s.state===r.state&&s.sessionId===r.sessionId&&s.epoch===r.epoch&&s.root===r.root&&s.revision===r.revision&&s.committedFrames===r.verifiedFrames,'停止・照合済みの録音区間だけ利用できます。');
 const actual=await journal.metadata(s.sessionId,s.epoch);
 assert(actual&&same(expectedToken(actual),expectedToken(s)),'録音区間が変わりました。再照合してください。');
 const report=await journal.verify(s.sessionId,s.epoch,{snapshot:actual,onProgress:()=>checkAbort(signal)});checkAbort(signal);
 assert(same(report,r),'録音照合結果が変わりました。再照合してください。');
 return {snapshot:actual,report};
}
const sourceState=(m,c,r)=>({compactRows:c.count,compactOriginRoot:c.originRoot,compactRoot:c.root,compactThroughFrame:c.analyzedThroughFrame,rawRoot:r.root,verifiedRawFrames:r.verifiedFrames,rawResidualFrames:r.verifiedFrames%m.sampleRate,unprocessedCompleteSeconds:Math.floor(r.verifiedFrames/m.sampleRate)-c.count,rawState:r.state,knownGap:r.knownGap,unknownTail:r.unknownTail,T:{count:m.heads[5].count,root:m.heads[5].root,throughFrame:m.heads[5].count*5*m.sampleRate,remainingCompleteCSeconds:c.count-m.heads[5].count*5},L:{count:m.heads[30].count,root:m.heads[30].root,throughFrame:m.heads[30].count*30*m.sampleRate,remainingCompleteCSeconds:c.count-m.heads[30].count*30},geometryAdmitted:false});
// Provider options exist only for isolated QA dependency injection; normal
// callers use real journal/C/TL store methods. No proof object from UI/URL.
export async function replayExistingSpecimen({journal,compactStore,blockStore,verified,signal,onProgress=()=>{}}){
 const raw=await verifySpecimenRaw(journal,verified,{signal}),{sessionId:s,epoch:e}=raw.snapshot;
 const cMeta=await compactStore.metadata(s,e,{signal}),m=await blockStore.metadata(s,e,{signal});
 if(!cMeta||!m)return {status:'missing',reason:'この区間の時間標本は未作成です。必要なら独立観測を実行してください。'};
 const cp=await compactStore.verify(s,e,{signal,onProgress:p=>onProgress({phase:'verify-c',completed:p.rows,total:p.totalRows})}),c=cp.meta;
 assert(cp.locallyVerified===true&&cp.numericAuthenticityVerified===false&&same(cp.verifiedRawReceipt,raw.report)&&same(c,cMeta)&&m.sessionId===s&&m.epoch===e&&m.rawOriginRoot===c.rawOrigin.originRoot&&m.compactOriginRoot===c.originRoot&&m.sampleRate===raw.report.sampleRate&&m.channels===raw.report.channels,'保存された観測の原音・区間が一致しません。');
 const records=[];
 for(const scale of [5,30]){
  const h=m.heads[scale];assert(h.count<=Math.floor(c.count/scale),'時間台帳がCを超えています。');
  let anchor=await compactBlockOriginAnchor(c),cursor=0,prev=null,bytes=0;
  while(cursor<h.count){
   checkAbort(signal);
   const p=await blockStore.readPage(s,e,{snapshot:m,scaleSeconds:scale,cursor,limit:8,signal});
   assert(p.cursor===cursor&&p.scaleRoot===h.root&&p.scaleCount===h.count&&p.records.length===Math.min(8,h.count-cursor)&&(!cursor||p.anchor?.root===prev),'時間台帳ページ不一致');
   for(const stored of p.records){
    assert(stored.index===cursor&&(!prev||stored.previousRoot===prev),'時間台帳順序不一致');
    const page=await compactStore.readPage(s,e,{snapshot:c,cursorSeq:anchor.count,limit:scale,signal});
    assert(page.records.length===scale&&page.prefixRoot===c.root&&page.cursorSeq===anchor.count,'Cの確定範囲不一致');
    const result=await aggregateCompactBlock({snapshot:c,anchor,records:page.records,scaleSeconds:scale,signal});
    assert(same(result.block,stored.block),'保存済み時間観測が実際のCと一致しません。');
    anchor=result.nextAnchor;cursor++;prev=stored.root;bytes+=stored.recordBytes;if(scale===30)records.push(stored);
    await onProgress({phase:'replay-'+scale,completed:cursor,total:h.count});
   }
   assert(p.lastRoot===prev&&p.nextCursor===(cursor<h.count?cursor:null),'時間台帳末尾不一致');
  }
  assert(same(anchor,h.cAnchor)&&(!cursor||prev===h.root)&&bytes===h.rowBytes,'時間台帳/Cアンカー不一致');
 }
 assert(same(await compactStore.metadata(s,e,{signal}),c)&&same(await blockStore.metadata(s,e,{signal}),m)&&same(expectedToken(await journal.metadata(s,e)),expectedToken(raw.snapshot)),'照合中に元の範囲が変更されました。再確認してください。');
 // This is explicitly a read-only replay evidence, not a scan result or
 // independent numerical/raw proof minted by the renderer.
 const actualReadOnlyReplayResult={kind:'actual-c-tl-read-only-replay',meta:m,state:sourceState(m,c,raw.report),verifiedRawReceipt:raw.report,cVerification:'actual C verify + T/L readPage and exact C reaggregation',locallyVerified:true,numericAuthenticityVerified:false,mutatedLedger:false};
 const read={snapshot:m,records,actualReadOnlyReplayResult};admitted.add(read);
 return {status:'ready',read,partial:m.heads[5].count<Math.floor(c.count/5)||m.heads[30].count<Math.floor(c.count/30)||c.count<Math.floor(raw.report.verifiedFrames/m.sampleRate)};
}
async function buildView(result,blockStore,signal){
 if(result.status!=='ready')return result;
 const {buildCompanionResearchViews}=await import('./m10-l30-t5-view-model-research.mjs');
 const view=await buildCompanionResearchViews({blockStore,read:result.read,signal});
 return {status:'ready',view,partial:result.partial,proof:result.read.actualReadOnlyReplayResult};
}
export async function inspectStoredSpecimen({journal,verified,indexedDB=globalThis.indexedDB,signal,onProgress}){
 const raw=await verifySpecimenRaw(journal,verified,{signal});
 if(typeof indexedDB?.databases!=='function')return {status:'missing',reason:'このブラウザでは既存の観測保管庫を非作成で確認できません。必要なら独立観測を選んでください。'};
 const names=new Set((await indexedDB.databases()).map(d=>d.name));checkAbort(signal);
 if(!names.has(LIVE_COMPACT_STORE_DB)||!names.has(LIVE_COMPACT_BLOCK_STORE_DB))return {status:'missing',reason:'時間標本はまだありません。開く操作だけでは解析を始めません。'};
 const c=createLiveCompactObservationStore({journal,indexedDB}),b=createLiveCompactBlockStore({compactStore:c,indexedDB});
 try{return await buildView(await replayExistingSpecimen({journal,compactStore:c,blockStore:b,verified:raw,signal,onProgress}),b,signal);}
 finally{await b.close();await c.close();}
}
export async function analyzeSpecimenExplicit({journal,verified,indexedDB=globalThis.indexedDB,signal,onProgress=()=>{}}){
 const raw=await verifySpecimenRaw(journal,verified,{signal}),{sessionId:s,epoch:e,sampleRate:rate}=raw.snapshot;
 // This cold post-stop prototype is capped to the lab's tested 600 complete
 // seconds, not a long capture guarantee. Larger sources need a separate gate.
 assert(Math.floor(raw.report.verifiedFrames/rate)<=600,'この研究版の解析上限は完全600秒です。原音は保持されます。');
 const {createLiveCompactWorkerClient}=await import('./m10-live-compact-worker-client.mjs'),{readLiveWindows}=await import('./m10-live-analysis-reader.mjs');
 const c=createLiveCompactObservationStore({journal,indexedDB}),b=createLiveCompactBlockStore({compactStore:c,indexedDB});let w=null;
 try{
  let m=await c.metadata(s,e,{signal});
  if(m){const p=await c.verify(s,e,{signal});assert(same(p.verifiedRawReceipt,raw.report),'既存Cの原音範囲が異なります');m=p.meta;}
  else m=(await c.startEpoch(s,e,{signal})).meta;
  w=createLiveCompactWorkerClient();
  await readLiveWindows(journal,{snapshot:raw.snapshot,fromFrame:m.analyzedThroughFrame,signal,onWindow:async window=>{
   checkAbort(signal);const row=await w.analyze(window,{signal});
   checkAbort(signal);m=(await c.append(expectedCompactToken(m),row,{verifiedSnapshot:raw.snapshot,verifiedReceipt:raw.report,signal})).meta;
   await onProgress({phase:'analyze-c',completed:m.count,total:Math.floor(raw.report.verifiedFrames/rate)});
  }});
  w.close();w=null;const scanned=await b.scan(s,e,{signal,onProgress:x=>onProgress({phase:'build-tl',completed:x.committed,total:null})});
  assert(scanned.locallyVerified===true&&scanned.numericAuthenticityVerified===false,'独立時間台帳の照合失敗');
  return await buildView(await replayExistingSpecimen({journal,compactStore:c,blockStore:b,verified:raw,signal,onProgress}),b,signal);
 }finally{w?.close();await b.close();await c.close();}
}
