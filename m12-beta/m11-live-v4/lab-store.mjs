// Private opt-in M11 long-WAV candidate: old R10 archive is READ ONLY.
// No existing app/legacy DB write, no microphone, no auto playback.
import {readLegacyEvidenceReadonly,readArchivedLegacy,currentLegacyStatus,readLegacySourceReadonly,readCommitted,inspectState,initialize,beginCollecting,beginCollectingLegacy,selectNewLegacyReference,beginCollectingReference,resumeCollecting,finalize,acknowledge,reconcileCompletion,recoverOriginal,readCommittedOriginalReadonly,readDetailPage,collectingPending,quarantineCollecting,recoverQuarantinedOriginal,deleteQuarantined} from './m11-g2-long-storage-research/long-store.mjs';
import {emptyManifest,DB_NAME,LEGACY_DB} from './m11-g2-long-storage-research/model.mjs';
import {digest,equal} from './m11-g1-storage-bridge-research/manifest.mjs';
import {readLongHeader} from './m11-g2-long-research/header.mjs';
import {measurementDefinition} from './m11-g2-long-research/measurement-page.mjs';
import {observeLongSource} from './m11-g2-long-research/paged-source.mjs';
import {compileLayeredWorld} from '../layered-world.mjs';
import {wavInfo} from '../world-backup.mjs';
import {hashSourceBlob,checkAbort,validateFloatSpan} from '../long-source-io.mjs';
import {logicalStorageUsage} from './quarantine-usage.mjs';
import {openEpochReader,isRefReader,exportEpochParts} from './raw-reader.mjs';
export const STORAGE_TARGET_MAX=7200,DETACHED_VISUAL_LIMIT=1000;
const assert=(v,m)=>{if(!v)throw Error(m)};
const rootOf=s=>s?.manifest?.root??s?.legacy?.root?.root??null;
const compatiblePair=p=>p&&['coarse','detail'].every(l=>p[l]&&p[l].referenceCount>=2);
// Storage design ceiling is separate from the device's currently verified drawing gate.
// Callers that expose the user trial must pass its conservative limit before staging.
export function assertAdoptionCapacity(count,add,opts={}){
 const limit=opts.displayCapacity??STORAGE_TARGET_MAX;
 assert(Number.isSafeInteger(count)&&count>=0&&Number.isSafeInteger(add)&&add>=0&&Number.isSafeInteger(limit)&&limit>=0&&limit<=STORAGE_TARGET_MAX,'世界の採用枠を確認できません。');
 assert(count+add<=limit,'世界への追加は '+limit+'個まで（現在 '+count+'個、追加 '+add+'個）。原音と以前の確定世界は保持します。');
 return limit;
}
const countLegacy=old=>old.assets.reduce((n,a)=>n+a.analysis.fragments.length,0);
const total=(old,m)=>countLegacy(old)+(m?.sources??[]).reduce((n,s)=>n+s.observations,0);
export async function readSnapshot(factory,opts={}){
 const state=await readCommitted(factory,opts);
 assert(['empty','ready'].includes(state.state),'保存状態を照合できません。以前の世界を保持します。');
 const old=state.manifest?await readArchivedLegacy(factory,state.manifest,opts):await readLegacyEvidenceReadonly(factory,opts);
 const oldRulers=old.meta?.calibrationByDomain??{},rulers=state.manifest?.rulers??oldRulers;
 for(const [domain,pair] of Object.entries(oldRulers))assert(equal(pair,rulers[domain]),'元の世界の定規が変わりました。');
 const legacyStatus=state.manifest?await currentLegacyStatus(factory,old,rulers,opts,state.manifest.sources):{state:'live-baseline',added:[]};
 return {legacy:old,legacyStatus,manifest:state.manifest,pending:state.pending,quarantine:state.quarantine??[],rulers,count:total(old,state.manifest),root:state.manifest?.root??old.root.root??null};
}
export function snapshotSummary(s){
 return {root:s.root,count:s.count,legacyCount:countLegacy(s.legacy),sources:[...s.legacy.assets.map(a=>({hash:a.hash,label:a.name,seconds:a.analysis.duration,observations:a.analysis.fragments.length,kind:'legacy'})),...(s.manifest?.sources??[]).map((x,i)=>({hash:x.sourceHash,label:(x.rawRef?.reference?.unknownTail?'中断録音・確定秒のみ ':'追加録音 ')+(i+1),unknownTail:x.rawRef?.reference?.unknownTail===true,seconds:x.header.frameCount/x.header.sampleRate,observations:x.observations,kind:x.legacyRef?'legacy-reference':x.rawRef?'sealed-epoch':'long'}))],legacyScore:s.legacy.meta?.score??[],legacyStatus:s.legacyStatus??{state:'live-baseline',added:[]},pending:s.pending?{operationId:s.pending.operationId,phase:s.pending.phase,cursor:s.pending.cursor,sourceHash:s.pending.sourceHash,sourceBytes:s.pending.sourceBytes,kind:s.pending.legacyRef?'legacy-reference':s.pending.rawRef?'sealed-epoch':'long'}:null,quarantine:(s.quarantine??[]).map(q=>({operationId:q.operationId,sourceHash:q.sourceHash,sourceBytes:q.sourceBytes,kind:q.legacyRef?'legacy-reference':q.rawRef?'sealed-epoch':'long'})),storageUsage:logicalStorageUsage(s),visualLimit:DETACHED_VISUAL_LIMIT,storageLimit:STORAGE_TARGET_MAX,legacyReadOnly:true,recordingAvailable:true,liveReferenceResearch:true};
}
async function genesisRuler(blob,header,opts){
 // Exact first 30 valid complete D observations in chronological order,
 // at least two. Raw is not adopted or saved by this preflight. No sample
 // resampling, duplicate sources, or mutation of an existing ruler.
 const cohort=[];
 for await(const msg of observeLongSource(blob,{signal:opts.signal,pageSeconds:30,onProgress:(p)=>opts.onProgress?.({...p,stage:'ruler-reference',referenceStage:p.stage})})){
  if(msg.kind!=='provisional-page')break;
  for(const f of msg.fragments)if(f.valid&&cohort.length<30)cohort.push(f);
  if(cohort.length>=30)break;
 }
 assert(cohort.length>=2,'最初の共有定規には比較できる完全な1秒観測が2個以上必要です。原音ファイルは保持してください。');
 const result=compileLayeredWorld(cohort,{lens:'detail'}).calibrationByDomain,domain=measurementDefinition(header.sampleRate).comparisonDomain;
 assert(compatiblePair(result[domain]),'共有定規を確定できません。');
 opts.onProgress?.({stage:'ruler-registration-preflight',references:cohort.length,domain});
 return result[domain];
}
export async function importLong(factory,blob,opts={}){
 assert(blob instanceof Blob,'WAVを選んでください。');checkAbort(opts.signal);
 let s=await readSnapshot(factory,opts),header=await readLongHeader(blob,{signal:opts.signal});
 assert(s.legacyStatus?.state!=='read-only','旧世界の原音・定規が変わったため、既存の確定世界は読取専用です。');
 assert(!s.pending,'前の録音の保存処理が未確定です。先に復旧してください。');
 const add=Math.floor(header.frameCount/header.sampleRate);
 assertAdoptionCapacity(s.count,add,opts);
 const domain=measurementDefinition(header.sampleRate).comparisonDomain;
 if(!s.manifest){
  await validateFloatSpan(blob,header,0,header.frameCount,{signal:opts.signal});
  if(s.legacy.assets.length){const sha=await hashSourceBlob(blob,{signal:opts.signal});assert(!s.legacy.assets.some(a=>a.hash===sha),'この録音は既に旧世界の原音として登録されています。');}
  const rulers=structuredClone(s.rulers);
  if(!Object.hasOwn(rulers,domain))await genesisRuler(blob,header,opts); // preflight only; actual registration shares source publication
  else assert(compatiblePair(rulers[domain]),'既存の定規が1点または未確定です。既存定規は再校正しません。');
  checkAbort(opts.signal);
  const fresh=await readLegacyEvidenceReadonly(factory,opts);assert(equal(fresh.root,s.legacy.root),'最初の世界の保存根が変わりました。');
  await initialize(factory,await emptyManifest(crypto.randomUUID(),fresh.root,rulers),opts);
  s=await readSnapshot(factory,opts);
 }
 if(Object.hasOwn(s.rulers,domain))assert(compatiblePair(s.rulers[domain]),'この既存定規は1点または未確定です。既存定規は保持します。');
 const operationId=crypto.randomUUID();
 opts.onProgress?.({stage:'raw-staging',seconds:add,sourceBytes:blob.size});
 const pending=await beginCollecting(factory,s.manifest,blob,operationId,{...opts,onProgress:(done,total)=>opts.onProgress?.({stage:'hash',done,total}),onRegistrationProgress:p=>opts.onProgress?.({...p,stage:'ruler-reference',referenceStage:p.stage}),knownLegacyHashes:s.legacy.assets.map(a=>a.hash)});
 if(pending.registration)opts.onProgress?.({stage:'ruler-registration-pending',references:pending.registration.ids.length,domain});
 opts.onProgress?.({stage:s.quarantine?.some(q=>q.sourceHash===pending.sourceHash)?'quarantine-readmitted':'raw-staged',operationId,seconds:add,sourceBytes:blob.size});
 return completeCollecting(factory,operationId,opts);
}
/** Adopt one newly observed old-beta source, only on explicit user choice.
 * Use its exact original through the verified read-only legacy reference.
 * Register under the current M11 frozen ruler. No old PCM Blob is copied. */
export async function importLegacyIncrement(factory,sourceHash,opts={}){
 const s=await readSnapshot(factory,opts);
 assert(s.manifest&&!s.pending&&s.legacyStatus?.state==='new-sources','追加旧原音の採用条件を確認できません。');
 const selected=s.legacyStatus.added.find(a=>a.hash===sourceHash);
 assert(selected,'追加する旧原音を確認してください。');assertAdoptionCapacity(s.count,selected.observations,opts);
 const reference=await selectNewLegacyReference(factory,s.manifest,sourceHash,opts),operationId=crypto.randomUUID();
 if(s.legacyStatus.collisions?.includes(selected.domain))opts.onProgress?.({stage:'legacy-ruler-conflict',domain:selected.domain});
 const p=await beginCollectingLegacy(factory,s.manifest,reference,operationId,{...opts,knownLegacyHashes:s.legacy.assets.map(a=>a.hash),onProgress:(done,total)=>opts.onProgress?.({stage:'hash',done,total})});
 return completeCollecting(factory,p.operationId,opts);
}
/** Explicit sealed epoch admission, not a recording start or live provisional
 * publication. Current 7200-observation world cap is independent of raw capture. */
export async function importSealedEpoch(factory,reference,opts={}){
 opts={...opts,onReferenceProgress:opts.onReferenceProgress??opts.onProgress};
 checkAbort(opts.signal);assert(reference?.version==='soundrium.g4.epoch-raw-reference.v1'||reference?.version==='soundrium.g4.interrupted-prefix-reference.v1','only complete or expressly confirmed complete-second prefix can be adopted');const reader=await openEpochReader(opts.referenceJournal,reference,{signal:opts.signal,onReferenceProgress:opts.onReferenceProgress});
 let s=await readSnapshot(factory,opts),header=await readLongHeader(reader,{signal:opts.signal});
 assert(s.legacyStatus?.state!=='read-only','旧世界の原音・定規が変わったため、既存の確定世界は読取専用です。');
 assert(!s.pending,'前の録音の保存処理が未確定です。先に復旧してください。');
 const add=Math.floor(header.frameCount/header.sampleRate);assertAdoptionCapacity(s.count,add,opts);
 assert(!s.legacy.assets.some(a=>a.hash===reference.sourceHash)&&!s.manifest?.sources.some(a=>a.sourceHash===reference.sourceHash),'この原音は既に登録されています。');
 const domain=measurementDefinition(header.sampleRate).comparisonDomain;
 if(!s.manifest){
  await validateFloatSpan(reader,header,0,header.frameCount,{signal:opts.signal});
  const rulers=structuredClone(s.rulers);
  if(!Object.hasOwn(rulers,domain))await genesisRuler(reader,header,opts);
  else assert(compatiblePair(rulers[domain]),'既存の定規が1点または未確定です。既存定規は再校正しません。');
  checkAbort(opts.signal);const fresh=await readLegacyEvidenceReadonly(factory,opts);assert(equal(fresh.root,s.legacy.root),'最初の世界の保存根が変わりました。');
  await initialize(factory,await emptyManifest(crypto.randomUUID(),fresh.root,rulers),opts);s=await readSnapshot(factory,opts);
 }
 if(Object.hasOwn(s.rulers,domain))assert(compatiblePair(s.rulers[domain]),'この既存定規は1点または未確定です。既存定規は保持します。');
 const operationId=crypto.randomUUID();
 opts.onProgress?.({stage:'raw-reference-staging',seconds:add,sourceBytes:reference.sourceBytes});
 const pending=await beginCollectingReference(factory,s.manifest,reference,operationId,{...opts,onProgress:(done,total)=>opts.onProgress?.({stage:'hash',done,total}),onRegistrationProgress:p=>opts.onProgress?.({...p,stage:'ruler-reference',referenceStage:p.stage}),knownLegacyHashes:s.legacy.assets.map(a=>a.hash)});
 opts.onProgress?.({stage:s.quarantine?.some(q=>q.sourceHash===pending.sourceHash)?'quarantine-readmitted':'raw-reference-staged',operationId,seconds:add,sourceBytes:reference.sourceBytes});
 return completeCollecting(factory,pending.operationId,opts);
}
async function completeCollecting(factory,operationId,opts){
 const ready=await resumeCollecting(factory,operationId,opts);
 checkAbort(opts.signal);opts.onProgress?.({stage:'verify-source',skipped:ready.skipped,added:ready.added});
 // Existing signed observation pages individually revalidated by finalize and
 // original hash/tail checked. A second full numerical proof is optional QA,
 // not a claimed live behavior.
 const published=await finalize(factory,operationId,ready.complete,opts);
 opts.onProgress?.({stage:'published-awaiting-ack'});
 await acknowledge(factory,operationId,opts);
 const registration=published.sources.find(s=>s.operationId===operationId)?.registration;
 if(registration)opts.onProgress?.({stage:'ruler-frozen',references:registration.ids.length,domain:registration.domain});
 return readSnapshot(factory,opts);
}
export async function continuePending(factory,opts={}){
 opts={...opts,onReferenceProgress:opts.onReferenceProgress??opts.onProgress};
 const s=await readSnapshot(factory,opts);
 assert(s.pending,'復旧対象がありません。');
 if(s.pending.phase==='collecting'){assertAdoptionCapacity(s.count,Math.floor(s.pending.header.frameCount/s.pending.header.sampleRate),opts);return completeCollecting(factory,s.pending.operationId,opts);}
 const r=await reconcileCompletion(factory,s.pending.operationId,opts);
 assert(r.state==='found-held','発行済みの保存確定を照合できません。');
 await acknowledge(factory,s.pending.operationId,opts);return readSnapshot(factory,opts);
}
export async function getPendingOriginal(factory,opts={}){
 const s=await readSnapshot(factory,opts);assert(s.pending,'保留中の原音がありません。');return recoverOriginal(factory,s.pending.operationId,opts);
}
export async function isolatePending(factory,scope,opts={}){
 await quarantineCollecting(factory,scope,opts);
 return readSnapshot(factory,opts);
}
export async function getQuarantineOriginal(factory,scope,opts={}){
 return recoverQuarantinedOriginal(factory,scope,opts);
}
export async function removeQuarantine(factory,scope,opts={}){
 await deleteQuarantined(factory,scope,opts);
 return readSnapshot(factory,opts);
}
function observedRow(f,hash,rate){return {...f,sourceHash:hash,sourceRate:rate,sampleRate:rate,scaleMs:1000,numericOnly:false};}
export async function readWorldInputs(factory,s,opts={}){
 assert(s&&collectingPending(s.pending),'保存確定の照合中は世界表示を更新しません。');
 assert(s?.count<=DETACHED_VISUAL_LIMIT,'現段階の描画検証上限を超えています。原音・観測は保存済みで、破棄しません。');
 assert(s.count===0||s.root,'保存済みの世界の根がありません。');
 const pages=[],sourceMetadata=[],seen=new Set();
 for(const a of s.legacy.assets){
  const rate=a.analysis.sampleRate,hash=a.hash;
  assert(!seen.has(hash),'重複原音');seen.add(hash);
  pages.push(a.analysis.fragments.map(f=>observedRow(f,hash,rate)));
  sourceMetadata.push({hash,sourceRate:rate,frameCount:a.analysis.frameCount});
 }
 for(const source of s.manifest?.sources??[]){
  const hash=source.sourceHash,rate=source.header.sampleRate;assert(!seen.has(hash),'旧世界との重複原音');seen.add(hash);
  for(const receipt of source.receipts){
   checkAbort(opts.signal);
   const rows=await readDetailPage(factory,hash,receipt.detail.startSecond,opts);
   assert(Array.isArray(rows)&&rows.length===receipt.detail.endSecond-receipt.detail.startSecond,'観測ページの欠落');
   pages.push(rows.map(f=>observedRow(f,hash,rate)));
  }
  sourceMetadata.push({hash,sourceRate:rate,frameCount:source.header.frameCount});
 }
 const after=await inspectState(factory,opts),oldAfter=s.manifest?await readArchivedLegacy(factory,s.manifest,opts):await readLegacyEvidenceReadonly(factory,opts);
 assert(equal(oldAfter.root,s.legacy.root)&&equal(after.manifest??null,s.manifest??null)&&equal(after.pending??null,s.pending??null),'世界の保存根が変わりました。');
 assert(pages.reduce((n,p)=>n+p.length,0)===s.count,'全世界の観測数不一致');
 return {pages,sourceMetadata,calibrationByDomain:s.rulers,rootToken:s.root,hiddenSourceHashes:s.legacy.meta?.hiddenSourceHashes??[],mode:'observed-D',capacity:STORAGE_TARGET_MAX};
}
// Slice ORIGINAL native PCM bytes: no decoder, no resampling or synthesis.
// New standalone RIFF header carries original fmt and fact only if necessary.
export async function exactSpanWav(blob,w,start,end){
 assert(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>start&&end<=w.frameCount&&end-start<=w.sampleRate,'元の観測範囲が不正です。');
 assert(w.fmtLength<=4096,'大きすぎるfmt拡張はこの再生経路では保持できません。元WAVを使用してください。');
 const fmt=await blob.slice(w.fmtOffset,w.fmtOffset+w.fmtLength).arrayBuffer();
 assert(fmt.byteLength===w.fmtLength,'fmt欠落');
 const size=(end-start)*w.blockAlign,a=w.dataOffset+start*w.blockAlign,b=a+size;
 assert(b<=blob.size,'元のPCM範囲欠落');
 const fmtPad=w.fmtLength&1,dataPad=size&1,fact=w.format===3?12:0,head=new Uint8Array(12+8+w.fmtLength+fmtPad+fact+8),v=new DataView(head.buffer);
 const tag=(o,s)=>{for(let i=0;i<s.length;i++)head[o+i]=s.charCodeAt(i);};
 tag(0,'RIFF');v.setUint32(4,head.length+size+dataPad-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,w.fmtLength,true);head.set(new Uint8Array(fmt),20);
 let p=20+w.fmtLength+fmtPad;if(fact){tag(p,'fact');v.setUint32(p+4,4,true);v.setUint32(p+8,end-start,true);p+=12;}
 tag(p,'data');v.setUint32(p+4,size,true);
 const pcm=isRefReader(blob)?await blob.slice(a,b).arrayBuffer():blob.slice(a,b);
 const out=new Blob([head,pcm,...(dataPad?[new Uint8Array(1)]:[])],{type:'audio/wav'});
 const checked=await wavInfo(out);assert(checked.frameCount===end-start&&checked.sampleRate===w.sampleRate&&checked.channels===w.channels&&checked.bits===w.bits&&checked.format===w.format,'出力のPCM支持範囲不一致');
 return out;
}
export async function getOriginalSpan(factory,s,{id,sourceHash,startFrame,endFrame},opts={}){
 assert(id===sourceHash+':'+startFrame+':'+endFrame,'観測ID不一致');
 const old=s.legacy.assets.find(a=>a.hash===sourceHash);
 if(old){const expected=s.manifest?old:s.legacy.archive?.assets.find(a=>a.hash===sourceHash);assert(expected?.analysis.fragments.some(x=>x.id===id),'観測ID未登録');const a=await readLegacySourceReadonly(factory,expected,opts);return exactSpanWav(a.file,await wavInfo(a.file),startFrame,endFrame);}
 const source=s.manifest?.sources.find(a=>a.sourceHash===sourceHash);assert(source,'確定原音なし');
 assert(startFrame%source.header.sampleRate===0&&endFrame-startFrame===source.header.sampleRate,'完全観測ではありません。');
 const page=await readDetailPage(factory,sourceHash,Math.floor(startFrame/source.header.sampleRate/30)*30,opts);
 assert(page?.some(f=>f.id===id),'観測ID未登録');
 const raw=await readCommittedOriginalReadonly(factory,sourceHash,s.root,opts);
 return exactSpanWav(raw.file,raw.header,startFrame,endFrame);
}
export const STORAGE_NAMESPACE={DB_NAME,LEGACY_DB};
