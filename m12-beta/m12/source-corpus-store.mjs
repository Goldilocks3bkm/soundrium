// M12 isolated corpus research. Independent source/raw/page archive, no
// aggregate source or observation-count admission cap. Physical IndexedDB
// quota may still fail. Existing M11/PUBLIC DBs are never opened for writes.
import {exactObservedSpanWav,exactKnownSpanWav} from './original-span.mjs';
import {wavInfoLong,MAX_LONG_SECONDS} from '../m11-live-v4/m11-g2-long-research/header.mjs';
import {measurementDefinition,validateM0Page} from '../m11-live-v4/m11-g2-long-research/measurement-page.mjs';
import {observeLongSource,pageDigest} from '../m11-live-v4/m11-g2-long-research/paged-source.mjs';
import {isRawInput,hashRawSource,referenceBinding,resolveStoredReference,assertSourceCurrent} from '../m11-live-v4/raw-reader.mjs';
import {validateFloatSpan,checkAbort} from '../long-source-io.mjs';
import {reconstructObservedWorld} from './adaptive-observed-world.mjs';
import {makeWorldRevisionPacket,encodeWorldRevisionPacket,decodeWorldRevisionBytes} from './world-revision-contract.mjs';
import {terrainFromResult,terrainFromVerifiedPages,verifyTerrainSidecar,TERRAIN_SIDECAR_VERSION,hasCurrentSky} from './terrain-sidecar.mjs';
export const DB_NAME='soundrium-m12-corpus-research-v1',VERSION='soundrium.m12.corpus.v1';
const stores=['sources','raw','pages','occurrences','meta','revisions'],HEAD='head',COUNTER='catalog-revision',SCORE_KEY='m12-score-v1';
const need=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hex=/^[a-f0-9]{64}$/,clone=structuredClone;
// A valid short WAV must be preserved even when D has no complete second.
 // The earlier long-D parser remains unchanged. No zero-padding or invented D.
async function readCorpusHeader(raw,opts={}){
 const w=await wavInfoLong(raw,opts);
 need(w.frameCount>0&&w.frameCount<=MAX_LONG_SECONDS*w.sampleRate,'録音のフレーム数が対応範囲外です。');
 return w;
}
function sourceReceipt(s){return {sourceHash:s.sourceHash,sourceBytes:s.sourceBytes,header:s.header,domain:s.domain,state:s.state,cursor:s.cursor,receipts:s.receipts,evidenceRoot:s.evidenceRoot??null,binding:s.binding??null,unknownTail:s.unknownTail};}
export function createSourceCorpus({factory=globalThis.indexedDB,name=DB_NAME,referenceJournal=null}={}){
 need(factory&&name.startsWith('soundrium-m12-corpus-'),'isolated M12 store required');let connection=null;
 async function db(){if(connection)return connection;return connection=new Promise((resolve,reject)=>{const req=factory.open(name,1);req.onupgradeneeded=()=>{for(const s of stores)req.result.createObjectStore(s,{keyPath:'key'});};req.onerror=()=>{connection=null;reject(req.error)};req.onblocked=()=>{connection=null;reject(Error('corpus open blocked'))};req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null};resolve(req.result);};});}
 async function tx(names,mode,work){const d=await db();return new Promise((resolve,reject)=>{let t;try{t=d.transaction(names,mode,{durability:'strict'})}catch{t=d.transaction(names,mode)}
  let output,err;const fail=e=>{err=e;try{t.abort()}catch{}};t.onabort=()=>reject(err??t.error??Error('corpus transaction aborted'));t.onerror=()=>{};t.oncomplete=()=>resolve(output);const req=(r,fn)=>{r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};};try{work({s:n=>t.objectStore(n),req,out:x=>output=x})}catch(e){fail(e)}});}
 const get=(store,key)=>tx([store],'readonly',({s,req,out})=>req(s(store).get(key),out));
 const count=(x)=>x?.value??0;
 const bump=({s,req},fn)=>req(s('meta').get(COUNTER),v=>{const old=count(v);need(Number.isSafeInteger(old)&&old>=0&&old<Number.MAX_SAFE_INTEGER,'catalog revision exhausted');fn(old+1);s('meta').put({key:COUNTER,value:old+1});});
 const pageKey=(hash,start)=>hash+':'+start;
 async function catalog(){return tx(['sources','occurrences','meta'],'readonly',({s,req,out})=>req(s('sources').getAll(),sources=>req(s('occurrences').getAll(),occurrences=>req(s('meta').get(COUNTER),revision=>req(s('meta').get(HEAD),head=>out({revision:count(revision),sources:sources.map(sourceReceipt).sort((a,b)=>a.sourceHash.localeCompare(b.sourceHash)),occurrences:occurrences.sort((a,b)=>a.order-b.order),head:head?.value??null}))))));}
 async function rawFor(source,opts={}){
  const row=await get('raw',source.sourceHash);need(row?.key===source.sourceHash,'original missing');
  let raw;if(source.binding){need(!Object.hasOwn(row,'file')&&same(row.binding,source.binding),'raw reference changed');raw=await resolveStoredReference(source.binding,referenceJournal,source,{...opts,allowPreserved:true});}
  else{need(row.file instanceof Blob&&!Object.hasOwn(row,'binding'),'original blob missing');raw=row.file;}
  need(raw.size===source.sourceBytes&&await hashRawSource(raw,opts)===source.sourceHash,'original bytes mismatch');const header=await readCorpusHeader(raw,opts);need(same(header,source.header),'original format changed');return raw;
 }
 // Raw archive transaction succeeds independently of analysis/rendering.
 // Identical content shares the original, but a chosen import is an occurrence
 // (not automatic independent visit evidence). No analysis limit is consulted.
 async function registerRaw(raw,{occurrenceId=crypto.randomUUID(),label='',signal,onProgress,replayOccurrence=false}={}){
  need(isRawInput(raw)&&typeof occurrenceId==='string'&&occurrenceId.length>0&&occurrenceId.length<=160&&typeof label==='string'&&label.length<=512,'explicit supported source required');
  const header=await readCorpusHeader(raw,{signal});await validateFloatSpan(raw,header,0,header.frameCount,{signal});const sourceHash=await hashRawSource(raw,{signal,onProgress});need(hex.test(sourceHash),'invalid source hash');const binding=await referenceBinding(raw,{allowPreserved:true});await assertSourceCurrent(raw);checkAbort(signal);
  // Each occurrence keeps its own capture evidence, even when its bytes share
  // a deduplicated raw source. Imported WAV metadata is not a recording clock.
  const captureBinding=binding?clone(binding):null;
  const source={key:sourceHash,version:VERSION,sourceHash,sourceBytes:raw.size,header,domain:measurementDefinition(header.sampleRate).comparisonDomain,binding,unknownTail:binding?.reference?.unknownTail===true,state:'raw-preserved',cursor:0,receipts:[]};
  const existing=await get('sources',sourceHash);if(existing)await rawFor(existing,{signal});
  return tx(['sources','raw','occurrences','meta'],'readwrite',({s,req,out})=>req(s('sources').get(sourceHash),prior=>req(s('occurrences').get(occurrenceId),occ=>{
   need(same(prior??null,existing??null),'source changed; retry');
   if(occ){need(replayOccurrence===true&&prior&&occ.sourceHash===sourceHash&&occ.label===label&&occ.unknownTail===source.unknownTail&&(!Object.hasOwn(occ,'captureBinding')||same(occ.captureBinding,captureBinding)),'occurrence identity already used');out({sourceHash,duplicateContent:true,occurrenceId,order:occ.order,state:prior.state,replayed:true});return;}
   if(prior){need(prior.sourceBytes===source.sourceBytes&&same(prior.header,header),'existing source hash conflict');}
   else{s('sources').add(source);s('raw').add(binding?{key:sourceHash,binding}:{key:sourceHash,file:raw});}
   bump({s,req},order=>{s('occurrences').add({key:occurrenceId,sourceHash,label,order,visitEvidence:false,unknownTail:source.unknownTail,...(captureBinding?{captureBinding}:{})});out({sourceHash,duplicateContent:!!prior,occurrenceId,order,state:(prior??source).state});});
  })));
 }
 async function verifyPageRow(source,start,row,receipt){
  need(row?.key===pageKey(source.sourceHash,start)&&row.sourceHash===source.sourceHash&&row.startSecond===start&&row.endSecond===receipt.endSecond,'page scope');
  need(row.receipt&&same(row.receipt,receipt)&&row.descriptor?.hash===source.sourceHash,'page receipt binding');
  need(same(await pageDigest(row.fragments),{length:receipt.length,sha:receipt.sha}),'page content digest mismatch');
  validateM0Page({...row.descriptor,fragments:row.fragments},source.header,{startSecond:start,endSecond:row.endSecond});return row;
 }
 async function observeSource(hash,{signal,onProgress}={}){
  let source=await get('sources',hash);need(source&&source.version===VERSION,'unknown corpus source');
  if(source.state==='observed'){for await(const _ of verifiedPages(hash,source.evidenceRoot,{signal})){}return sourceReceipt(source);}
  const raw=await rawFor(source,{signal,onProgress});let final=null;
  if(source.header.frameCount<source.header.sampleRate){
   // The receipt explicitly records the lack of a D window. The raw SHA
   // and exact frame count remain part of the same corpus, not a new island.
   const manifest={version:'soundrium.m12.short-raw-coverage.v1',sourceHash:hash,sourceBytes:raw.size,header:source.header,descriptor:null,observations:0,unobservedTailFrames:source.header.frameCount,receipts:[],detailJsonBytes:0};
   final={manifest,digest:await pageDigest(manifest)};
  }else for await(const m of observeLongSource(raw,{pageSeconds:30,signal,onProgress})){checkAbort(signal);
   if(m.kind==='complete-source'){final=m;break;}
   const current=await get('sources',hash);need(same(current,source),'source writer changed');
   if(m.endSecond<=source.cursor){const r=source.receipts.find(x=>x.startSecond===m.startSecond);need(r&&same(r,m.receipt),'replayed observation differs');const stored=await get('pages',pageKey(hash,m.startSecond));await verifyPageRow(source,m.startSecond,stored,r);need(same(stored.fragments,m.fragments),'replayed source detail differs');continue;}
   need(m.startSecond===source.cursor&&m.sourceHash===hash,'noncontiguous source page');
   const p={key:pageKey(hash,m.startSecond),sourceHash:hash,startSecond:m.startSecond,endSecond:m.endSecond,receipt:m.receipt,descriptor:m.descriptor,fragments:m.fragments};await verifyPageRow(source,m.startSecond,p,m.receipt);await assertSourceCurrent(raw);checkAbort(signal);
   const next={...source,state:'observing',cursor:m.endSecond,receipts:[...source.receipts,m.receipt]};
   await tx(['sources','pages','meta'],'readwrite',({s,req,out})=>req(s('sources').get(hash),v=>{need(same(v,source),'source page CAS conflict');s('pages').add(p);s('sources').put(next);bump({s,req},()=>out(true));}));source=next;
  }
  need(final&&final.manifest.sourceHash===hash&&final.manifest.observations===source.cursor&&same(final.manifest.receipts,source.receipts)&&same(final.manifest.header,source.header)&&same(await pageDigest(final.manifest),final.digest),'source completion receipt mismatch');
  // Re-read and hash raw to confirm it is still the same original. No new
  // PCM or generated audio is stored; raw ref points to existing journal.
  await rawFor(source,{signal});checkAbort(signal);
  const next={...source,state:'observed',evidenceRoot:final.digest.sha,analysisManifest:final.manifest};
  await tx(['sources','meta'],'readwrite',({s,req,out})=>req(s('sources').get(hash),v=>{need(same(v,source),'source completion CAS conflict');s('sources').put(next);bump({s,req},()=>out(true));}));return sourceReceipt(next);
 }
 async function* verifiedPages(hash,expectedEvidence,{signal}={}){
  const s=await get('sources',hash);need(s?.state==='observed'&&s.evidenceRoot===expectedEvidence&&hex.test(expectedEvidence)&&await pageDigest(s.analysisManifest).then(d=>d.sha)===expectedEvidence&&same(s.analysisManifest.receipts,s.receipts)&&s.analysisManifest.sourceHash===hash&&same(s.analysisManifest.header,s.header),'observed source evidence changed');
  await rawFor(s,{signal});let next=0;
  for(const r of s.receipts){checkAbort(signal);need(r.startSecond===next,'missing observation interval');const row=await get('pages',pageKey(hash,next));await verifyPageRow(s,next,row,r);
   yield {startSecond:next,endSecond:r.endSecond,fragments:row.fragments.map(f=>({...f,sourceHash:hash,scaleMs:1000}))};next=r.endSecond;}
  need(next===Math.floor(s.header.frameCount/s.header.sampleRate)&&next===s.cursor,'complete observation count mismatch');need(same(s,await get('sources',hash)),'source changed while reading');
 }
 async function verifiedRows(hash,expectedEvidence,opts={}){const rows=[];for await(const p of verifiedPages(hash,expectedEvidence,opts))rows.push(...p.fragments);return rows;}
 async function exportCurrentWorld(expectedRevision,{signal}={}){
  need(hex.test(expectedRevision),'有効な世界版が必要です。');checkAbort(signal);
  const h=(await get('meta',HEAD))?.value;need(h===expectedRevision,'世界版が変わりました。');
  const row=await get('revisions',h);need(row?.key===h&&row.body instanceof Blob,'world revision missing');
  const bodyBytes=new Uint8Array(await row.body.arrayBuffer());const packet=await decodeWorldRevisionBytes(bodyBytes,h);checkAbort(signal);
  need((await get('meta',HEAD))?.value===h,'世界版が変わりました。');return {bodyBytes,revisionHash:h,version:packet.version};
 }
 async function readCurrentWorld(){const h=(await get('meta',HEAD))?.value;if(!h)return null;const row=await get('revisions',h);need(row?.key===h&&row.body instanceof Blob,'world revision missing');return decodeWorldRevisionBytes(new Uint8Array(await row.body.arrayBuffer()),h);}
 const terrainKey=h=>TERRAIN_SIDECAR_VERSION+':'+h;
 async function storeTerrain(packet,receipt){need(await verifyTerrainSidecar(packet,receipt),'terrain receipt mismatch');return tx(['meta'],'readwrite',({s,req,out})=>req(s('meta').get(HEAD),h=>{need(h?.value===packet.revisionHash,'terrain world head changed');s('meta').put({key:terrainKey(packet.revisionHash),value:receipt});out(receipt);}));}
 async function readTerrain(packet,{generate=false,signal,onProgress}={}){if(!packet||!hex.test(packet.revisionHash))return null;const saved=(await get('meta',terrainKey(packet.revisionHash)))?.value;if(saved&&await verifyTerrainSidecar(packet,saved)&&(!generate||hasCurrentSky(saved)))return saved;if(!generate)return null;const receipt=await terrainFromVerifiedPages({verifiedPages},packet,{signal,onProgress});checkAbort(signal);try{return await storeTerrain(packet,receipt);}catch(e){/* Independent optional presentation cache; no numeric archive mutation. */if((await get('meta',HEAD))?.value===packet.revisionHash)return receipt;throw e;}}
 // Numeric packet publication with atomic corpus revision CAS. Failure or
 // unobserved sources never retire prior world. Renderer adoption separate.
 async function reconstruct({budgets,signal,lens='detail'}={}){
  const initial=await catalog(),pending=initial.sources.filter(s=>s.state!=='observed');
  if(pending.length)return {state:'waiting-observations',pending:pending.map(s=>s.sourceHash),previousWorld:initial.head};
  if(!initial.sources.length)return {state:'empty',previousWorld:initial.head};
  const previous=await readCurrentWorld();need((previous?.revisionHash??null)===initial.head,'world head changed');
  const calibrationByScale=clone(previous?.calibrationByScale??{});for(const l of previous?.layers??[])calibrationByScale[l.scaleSeconds]=l.calibration;
  const sources=initial.sources.map(s=>({id:s.sourceHash,domain:s.domain,rate:s.header.sampleRate,frames:s.header.frameCount,knownSpans:[{start:0,end:s.header.frameCount}],unknownTail:s.unknownTail}));
  const evidence=initial.sources.map(s=>({sourceHash:s.sourceHash,evidenceRoot:s.evidenceRoot,frames:s.header.frameCount,rate:s.header.sampleRate,unknownTail:s.unknownTail}));
  const result=await reconstructObservedWorld({sources,budgets,calibrationByScale,previousRoot:initial.head,lens,signal,readSourcePages:id=>verifiedPages(id,initial.sources.find(s=>s.sourceHash===id)?.evidenceRoot,{signal})});
  if(result.state!=='numeric-reconstructed'&&result.state!=='numeric-partial')return {state:result.state,plan:result.plan,previousWorld:initial.head};
  const packet=await makeWorldRevisionPacket({result,sourceEvidence:evidence,includeScene:true,previousRevision:initial.head});
  const unchanged=previous?await makeWorldRevisionPacket({result,sourceEvidence:evidence,includeScene:true,previousRevision:previous.previousRevision}):null;
  const encoded=await encodeWorldRevisionPacket(packet);checkAbort(signal);
  const final=await catalog();need(final.revision===initial.revision&&final.head===initial.head&&same(final.sources,initial.sources),'corpus changed during reconstruction');
  if(unchanged?.revisionHash===initial.head){let terrain=null;try{terrain=await readTerrain(previous);if(!hasCurrentSky(terrain)){terrain=await terrainFromResult(previous,result);try{await storeTerrain(previous,terrain);}catch{}}}catch{}return {state:'unchanged',packet:previous,terrain,plan:result.plan};}
  await tx(['meta','revisions'],'readwrite',({s,req,out})=>req(s('meta').get(COUNTER),counter=>req(s('meta').get(HEAD),head=>{
   need(count(counter)===initial.revision&&(head?.value??null)===initial.head,'world publication CAS conflict');s('revisions').add({key:packet.revisionHash,body:new Blob([encoded.bodyBytes],{type:'application/json'}),catalogRevision:initial.revision,previous:initial.head});s('meta').put({key:HEAD,value:packet.revisionHash});out(true);
  })));let terrain=null;try{terrain=await terrainFromResult(packet,result);try{await storeTerrain(packet,terrain);}catch{}}catch{}return {state:result.state,packet,terrain,plan:result.plan};
 }
 async function selectedOriginal({revisionHash,id,signal}){
  const packet=await readCurrentWorld();need(packet?.revisionHash===revisionHash,'selected world revision has changed');const support=packet.support.find(s=>s.id===id);need(support?.state==='observed','selected support has no confirmed observation');
  const evidence=packet.sourceEvidence.find(s=>s.sourceHash===support.sourceHash),source=await get('sources',support.sourceHash);need(source?.state==='observed'&&source.evidenceRoot===evidence?.evidenceRoot&&source.header.sampleRate===support.rate,'source evidence changed');
  const raw=await rawFor(source,{signal}),blob=await exactObservedSpanWav(raw,source.header,support,{signal});await assertSourceCurrent(raw);checkAbort(signal);
  need((await get('meta',HEAD))?.value===revisionHash&&same(source,await get('sources',support.sourceHash)),'source/world changed during original recovery');
  return {revisionHash,id,sourceHash:support.sourceHash,startFrame:support.startFrame,endFrame:support.endFrame,scaleSeconds:support.scaleSeconds,blob};
 }
 // An original-audio score is a user-selected arrangement of exact,
 // historically verified source spans. Changing the world, scale or display
 // must not change what a saved cue plays. No new audio is synthesized.
 const emptyScore=()=>({version:'soundrium.m12.original-score.v1',revision:0,cues:[]});
 function validScore(v){
  need(v?.version==='soundrium.m12.original-score.v1'&&Number.isSafeInteger(v.revision)&&v.revision>=0&&Array.isArray(v.cues)&&v.cues.length<=2000,'原音の譜面が不完全です。');
  need(v.cues.every(c=>c&&typeof c.key==='string'&&c.key.length>0&&hex.test(c.worldRevision)&&typeof c.id==='string'&&hex.test(c.sourceHash)&&hex.test(c.evidenceRoot)&&Number.isSafeInteger(c.startFrame)&&Number.isSafeInteger(c.endFrame)&&c.endFrame>c.startFrame&&c.startFrame>=0&&Number.isSafeInteger(c.rate)&&c.rate>0)&&new Set(v.cues.map(c=>c.key)).size===v.cues.length,'譜面の原音区間が不完全です。');return v;
 }
 async function readOriginalScore(){const row=await get('meta',SCORE_KEY);return clone(row?validScore(row.value):emptyScore());}
 async function cueProof(revisionHash,id,{signal,current=false}={}){
  need(hex.test(revisionHash)&&typeof id==='string','確認済みの世界と観測点が必要です。');checkAbort(signal);
  if(current)need((await get('meta',HEAD))?.value===revisionHash,'世界版が変わりました。');
  const row=await get('revisions',revisionHash);need(row?.key===revisionHash&&row.body instanceof Blob,'譜面の元の世界版が見つかりません。');
  const packet=await decodeWorldRevisionBytes(new Uint8Array(await row.body.arrayBuffer()),revisionHash),support=packet.support.find(x=>x.id===id);
  need(support?.state==='observed','確認済み原音区間がありません。');
  const ev=packet.sourceEvidence.find(x=>x.sourceHash===support.sourceHash),source=await get('sources',support.sourceHash);
  need(source?.state==='observed'&&source.evidenceRoot===ev?.evidenceRoot&&source.header.sampleRate===support.rate,'元の音の根拠が変わりました。');checkAbort(signal);
  return {source,support,proof:{worldRevision:revisionHash,id,sourceHash:support.sourceHash,evidenceRoot:source.evidenceRoot,startFrame:support.startFrame,endFrame:support.endFrame,rate:support.rate}};
 }
 async function writeScore(expected,next,{expectedWorld=null}={}){
  validScore(next);return tx(['meta'],'readwrite',({s,req,out})=>req(s('meta').get(SCORE_KEY),row=>{
   const prior=row?validScore(row.value):emptyScore();need(prior.revision===expected,'譜面が変更されました。開き直してください。');
   const commit=()=>{s('meta').put({key:SCORE_KEY,value:clone(next)});out(clone(next));};
   if(expectedWorld!==null)req(s('meta').get(HEAD),head=>{need(head?.value===expectedWorld,'世界版が変わりました。');commit();});else commit();
  }));
 }
 async function appendOriginalCue({expectedRevision,worldRevision,id,signal}={}){
  const before=await readOriginalScore();need(before.revision===expectedRevision,'譜面が変更されました。');
  const {proof}=await cueProof(worldRevision,id,{signal,current:true});checkAbort(signal);
  return writeScore(expectedRevision,{...before,revision:expectedRevision+1,cues:[...before.cues,{key:crypto.randomUUID(),...proof}]},{expectedWorld:worldRevision});
 }
 async function reorderOriginalScore({expectedRevision,keys}={}){
  const before=await readOriginalScore();need(before.revision===expectedRevision&&Array.isArray(keys)&&new Set(keys).size===keys.length,'譜面が変更されました。');
  const byKey=new Map(before.cues.map(c=>[c.key,c]));need(keys.every(k=>byKey.has(k)),'譜面の項目が一致しません。');
  return writeScore(expectedRevision,{...before,revision:expectedRevision+1,cues:keys.map(k=>byKey.get(k))});
 }
 async function originalScoreCue({expectedRevision,key,signal}={}){
  const before=await readOriginalScore();need(before.revision===expectedRevision,'譜面が変更されました。');
  const cue=before.cues.find(c=>c.key===key);need(cue,'譜面の音が見つかりません。');
  const {source,support,proof}=await cueProof(cue.worldRevision,cue.id,{signal});const {key:_,...stored}=cue;
  need(same(stored,proof),'譜面の区間が元の観測と一致しません。');
  const raw=await rawFor(source,{signal}),blob=await exactObservedSpanWav(raw,source.header,support,{signal});await assertSourceCurrent(raw);checkAbort(signal);
  need(same(before,await readOriginalScore())&&same(source,await get('sources',cue.sourceHash)),'譜面または原音が変わりました。');
  return {scoreRevision:expectedRevision,key,cue,blob};
 }
 // Explicit, verified known fractional tail. Not a selectable D owner.
 async function selectedFringeOriginal({revisionHash,sourceHash,signal}){
  const packet=await readCurrentWorld();need(packet?.revisionHash===revisionHash,'世界版が変わりました。');
  const evidence=packet.sourceEvidence.find(s=>s.sourceHash===sourceHash),coverage=packet.coverage.find(s=>s.sourceHash===sourceHash),source=await get('sources',sourceHash);
  need(evidence&&coverage&&source?.state==='observed'&&source.evidenceRoot===evidence.evidenceRoot&&source.header.frameCount===evidence.frames&&source.header.sampleRate===evidence.rate,'短い原音の根拠が変わりました。');
  const rate=evidence.rate,end=evidence.frames,start=Math.floor(end/rate)*rate;
  // Current corpus has one continuous known span per immutable source.
  // Do not generalize this to a source with gaps or infer an unknown tail.
  need(end>start&&coverage.knownSpans.length===1&&coverage.knownSpans[0].start===0&&coverage.knownSpans[0].end===end&&coverage.knownFringeFrames===end-start,'確認できる短い末尾がありません。');
  const raw=await rawFor(source,{signal}),whole=start===0&&raw instanceof Blob,blob=whole?raw:await exactKnownSpanWav(raw,source.header,{startFrame:start,endFrame:end,rate},{signal});
  await assertSourceCurrent(raw);checkAbort(signal);need((await get('meta',HEAD))?.value===revisionHash&&same(source,await get('sources',sourceHash)),'原音または世界版が変わりました。');
  return {revisionHash,sourceHash,startFrame:start,endFrame:end,rate,whole,blob};
 }
 // Integrity-only duplicate check for explicit legacy-world migration.
 // A source need not have completed observation yet. Do not return raw bytes.
 async function verifyPreservedOriginal(hash,{signal}={}){
  const s=await get('sources',hash);need(s?.version===VERSION,'unknown preserved source');
  await rawFor(s,{signal});need(same(s,await get('sources',hash)),'preserved source changed during verification');
  return sourceReceipt(s);
 }
 // Internal supplemental-observer route. No UI worker exposes the raw reader.
 async function verifiedOriginalForSupplement(hash,{signal}={}){
  const s=await get('sources',hash);need(s?.state==='observed'&&hex.test(s.evidenceRoot),'confirmed D source required');
  const raw=await rawFor(s,{signal});need(same(s,await get('sources',hash)),'source changed during supplement access');
  return {raw,source:sourceReceipt(s)};
 }
 // Scope verification to the recorded occurrence, not the surviving dedup
 // source's binding. Legacy binding fallback requires matching capture key.
 async function verifiedCaptureChronology(occurrence,expected,{signal}={}){
  need(occurrence?.sourceHash===expected.sourceHash,'capture occurrence scope');
  let binding=occurrence.captureBinding??null;
  if(!binding&&expected.binding){
   const ref=expected.binding.reference,key='capture-'+(await pageDigest([ref.sessionId,ref.epoch])).sha;
   if(occurrence.key===key)binding=expected.binding;
  }
  if(!binding)return {recordedAt:null,authority:null,status:'recording-time-unknown'};
  if(!referenceJournal)return {recordedAt:null,authority:null,status:'capture-journal-unavailable'};
  const ref=binding.reference,raw=await resolveStoredReference(binding,referenceJournal,expected,{signal,allowPreserved:true});
  const meta=await referenceJournal.metadata(ref.sessionId,ref.epoch);
  need(meta?.originRoot===ref.originRoot&&meta.root===ref.sealRoot&&meta.revision===ref.revision&&Number.isSafeInteger(meta.startedAt)&&meta.startedAt>=0,'capture chronology binding mismatch');
  await assertSourceCurrent(raw);checkAbort(signal);
  return {recordedAt:meta.startedAt,authority:'verified-journal-startedAt-ms',status:'verified-capture',originRoot:ref.originRoot,sealRoot:ref.sealRoot,referenceDigest:binding.referenceDigest,nativeFrames:ref.nativeFrames,unknownTail:ref.unknownTail===true};
 }
 async function close(){const d=await connection;d?.close();connection=null;}
 return {registerRaw,observeSource,verifiedRows,verifiedPages,catalog,reconstruct,readCurrentWorld,readTerrain,exportCurrentWorld,selectedOriginal,selectedFringeOriginal,verifiedOriginalForSupplement,verifyPreservedOriginal,verifiedCaptureChronology,readOriginalScore,appendOriginalCue,reorderOriginalScore,originalScoreCue,close};
}
