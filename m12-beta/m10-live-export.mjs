// G2 experimental recovery export. One explicit pull produces one bounded
// IEEE float32 WAV transport piece, NOT a legacy source asset or formal map.
// Native frames are never padded, resampled, edited, merged or inserted.
// No device, UI, storage mutation, or automatic download is performed here.
import {LIVE_JOURNAL_VERSION,MAX_BLOCK_BYTES,MAX_PAGE_BYTES,MAX_PAGE_RECORDS,MAX_EPOCH_SECONDS,MAX_EPOCH_BYTES} from './m10-live-journal.mjs';
import {makeCapturedWav} from './capture-wav.mjs';
import {checkAbort} from './long-source-io.mjs';

export const LIVE_EXPORT_VERSION='soundrium.live-pcm-export.v1';
export const MAX_EXPORT_PART_SECONDS=30,MAX_EXPORT_PART_BYTES=8*1024**2,MAX_EXPORT_PART_COUNT=4096;
const WAV_HEADER_BYTES=56; // makeCapturedWav's IEEE-float RIFF/fmt/fact/data envelope
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const HASH=/^[0-9a-f]{64}$/;
const int=Number.isSafeInteger;
const nonneg=x=>int(x)&&x>=0;
const isId=x=>typeof x==='string'&&ID.test(x);
const isHash=x=>typeof x==='string'&&HASH.test(x);
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const gapOf=m=>m.seal?.gapStart!=null?{contextStart:m.seal.gapStart,contextEnd:m.seal.gapEnd}:null;
function validSnapshot(m){
 const {sampleRate,channels,firstContextFrame,committedFrames,blockFrames}=m??{};
 assert(m?.version===LIVE_JOURNAL_VERSION&&isId(m.sessionId)&&isId(m.epoch)&&nonneg(m.ordinal)&&
  int(sampleRate)&&sampleRate>=8000&&sampleRate<=192000&&(channels===1||channels===2)&&nonneg(firstContextFrame)&&
  nonneg(committedFrames)&&committedFrames<=sampleRate*MAX_EPOCH_SECONDS&&committedFrames*channels*4<=MAX_EPOCH_BYTES&&
  int(firstContextFrame+committedFrames)&&m.contextWatermark===firstContextFrame+committedFrames&&
  int(blockFrames)&&blockFrames>0&&blockFrames<=sampleRate&&blockFrames*channels*4<=MAX_BLOCK_BYTES&&
  nonneg(m.nextSeq)&&nonneg(m.revision)&&isHash(m.root)&&isHash(m.originRoot)&&typeof m.terminalLeaf==='boolean'&&
  (m.terminalLeaf?m.nextSeq>0&&(m.nextSeq-1)*blockFrames<committedFrames&&committedFrames<=m.nextSeq*blockFrames:
   m.nextSeq*blockFrames===committedFrames)&&
  ['open','complete','interrupted'].includes(m.state)&&
  (m.state==='open'?m.seal===null&&m.revision===m.nextSeq:
   m.seal?.kind===m.state&&m.seal.root===m.root&&isHash(m.seal.previousRoot)&&
   m.seal.unknownTail===(m.state!=='complete')&&m.revision===m.nextSeq+1),
  'Invalid frozen journal epoch for export');
 const gap=gapOf(m);
 assert(gap?m.state==='interrupted'&&gap.contextStart===m.contextWatermark&&int(gap.contextEnd)&&gap.contextEnd>gap.contextStart:
  m.seal?.gapEnd==null,'Invalid export gap support');
}
function sameGap(a,b){
 if(a===null||b===null)return a===b;
 return a?.contextStart===b?.contextStart&&a?.contextEnd===b?.contextEnd;
}
function verifyReceipt(m,r){
 assert(r?.version===LIVE_JOURNAL_VERSION&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&
  r.state===m.state&&r.sampleRate===m.sampleRate&&r.channels===m.channels&&r.root===m.root&&r.revision===m.revision&&
  r.verifiedFrames===m.committedFrames&&r.firstContextFrame===m.firstContextFrame&&r.endContextFrame===m.contextWatermark&&
  r.unknownTail===(m.state!=='complete')&&sameGap(r.knownGap,gapOf(m)),'Journal verification receipt does not match frozen epoch');
}
function checkRecord(m,r,seq,previousRoot){
 const n=r?.endFrame-r?.startFrame;
 assert(r?.version===LIVE_JOURNAL_VERSION&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&
  r.seq===seq&&seq<m.nextSeq&&r.startFrame===seq*m.blockFrames&&int(n)&&n>0&&n<=m.blockFrames&&r.endFrame<=m.committedFrames&&
  r.contextStart===m.firstContextFrame+r.startFrame&&r.contextEnd===m.firstContextFrame+r.endFrame&&
  r.sampleRate===m.sampleRate&&r.channels===m.channels&&typeof r.terminal==='boolean'&&
  (r.terminal?seq===m.nextSeq-1&&m.terminalLeaf:n===m.blockFrames&&!(seq===m.nextSeq-1&&m.terminalLeaf))&&
  r.previousRoot===previousRoot&&isHash(r.root)&&isHash(r.pcmSha256)&&r.payload instanceof Blob&&
  r.payload.size===n*m.channels*4&&r.payload.size<=MAX_BLOCK_BYTES,'Invalid journal export leaf support or chain');
}

// Confirmation is for generating the user-downloadable pieces only. Open
// snapshots require an additional explicit recovered-prefix selection; that
// does NOT stop or seal a session. Caller must not present their bytes as a
// complete recording. Full origin/leaf/seal verification precedes all output.
export async function prepareLiveExport(journal,{snapshot,confirmed=false,openRecoveredPrefix=false,
 signal,partSeconds=MAX_EXPORT_PART_SECONDS,maxPartBytes=MAX_EXPORT_PART_BYTES,onVerifyProgress=null}={}){
 assert(confirmed===true,'Explicit PCM recovery export confirmation required');
 assert(journal&&typeof journal.verify==='function'&&typeof journal.readPage==='function','Verified live journal required');
 checkAbort(signal);
 const m=structuredClone(snapshot);validSnapshot(m);
 assert(m.state!=='open'||openRecoveredPrefix===true,'Open epoch requires explicit recovered-prefix export (unknown end)');
 const align=m.channels*4;
 assert(Number.isFinite(partSeconds)&&partSeconds>0&&partSeconds<=MAX_EXPORT_PART_SECONDS&&
  int(maxPartBytes)&&maxPartBytes>=WAV_HEADER_BYTES+align&&maxPartBytes<=MAX_EXPORT_PART_BYTES,'Invalid bounded WAV export limits');
 const partFrames=Math.min(Math.floor(m.sampleRate*partSeconds),Math.floor((maxPartBytes-WAV_HEADER_BYTES)/align));
 assert(partFrames>=1,'Export part must support at least one native frame');
 const totalParts=Math.ceil(m.committedFrames/partFrames);
 assert(totalParts<=MAX_EXPORT_PART_COUNT,'Too many WAV pieces for bounded manifest; select larger parts');
 const report=await journal.verify(m.sessionId,m.epoch,{snapshot:structuredClone(m),onProgress:async info=>{
  checkAbort(signal);await onVerifyProgress?.({...info});checkAbort(signal);
 }});
 checkAbort(signal);verifyReceipt(m,report);

 const prefix=m.sessionId+'-'+m.epoch,expectedLeafRoot=m.seal?.previousRoot??m.root;
 let phase='ready',busy=false,exportedFrames=0,cursorSeq=0,prior=m.originRoot,terminalPage=false,page=[],pageIndex=0,
  recordBytes=null,recordOffset=0,recordEndFrame=0;
 const parts=[]; // metadata only; capped above. No emitted Blob retained.
 function status(){
  return {state:phase,exportedFrames,committedFrames:m.committedFrames,partsEmitted:parts.length,totalParts,partFrames};
 }
 async function pullRecord(){
  // Only after current record bytes have been consumed.
  assert(recordBytes===null,'Previous export record was not released');
  if(pageIndex>=page.length){
   assert(!terminalPage,'Missing journal PCM at end of export');
   page=[];pageIndex=0;
   const p=await journal.readPage(m.sessionId,m.epoch,{cursorSeq,limit:MAX_PAGE_RECORDS,snapshot:structuredClone(m)});
   checkAbort(signal);
   assert(p?.verified==='payload-and-adjacent-links-only'&&p.prefixRoot===m.root&&p.cursorSeq===cursorSeq&&Array.isArray(p.records)&&
    p.records.length>=1&&p.records.length<=MAX_PAGE_RECORDS&&
    p.records.reduce((sum,r)=>sum+(r.payload instanceof Blob?r.payload.size:Infinity),0)<=MAX_PAGE_BYTES,'Invalid bounded verified export page');
   let seq=cursorSeq,prev=prior;
   for(const r of p.records){checkRecord(m,r,seq++,prev);prev=r.root;}
   const next=seq<m.nextSeq?seq:null;
   assert(p.nextCursor===next&&p.lastLeafRoot===prev&&(next!==null||prev===expectedLeafRoot),'Export page root/cursor mismatch');
   page=p.records;cursorSeq=seq;prior=prev;terminalPage=next===null;
  }
  const r=page[pageIndex++],raw=await r.payload.arrayBuffer();checkAbort(signal);
  assert(raw.byteLength===r.payload.size&&await digest(raw)===r.pcmSha256,'Recorded PCM changed during export');
  checkAbort(signal);
  recordBytes=new Uint8Array(raw);recordOffset=0;recordEndFrame=r.endFrame;
 }
 async function nextPart(){
  assert(!busy,'Await prior export piece before requesting another');
  if(phase==='complete')return null;
  assert(phase!=='failed','Export failed; prepare a new verified export');
  busy=true;
  try{
   checkAbort(signal);
   if(exportedFrames===m.committedFrames){
    // Empty verified epochs may be preserved as manifest only, not as
    // invented silence or an empty WAV source.
    assert(totalParts===0&&parts.length===0,'Inconsistent completed export');
    phase='complete';return null;
   }
   phase='exporting';
   const startFrame=exportedFrames,endFrame=Math.min(m.committedFrames,startFrame+partFrames),
    raw=new Uint8Array((endFrame-startFrame)*align);
   let offset=0;
   while(offset<raw.byteLength){
    if(recordBytes===null)await pullRecord();
    checkAbort(signal);
    const frameAtOffset=startFrame+offset/align;
    assert(recordEndFrame-(recordBytes.byteLength-recordOffset)/align===frameAtOffset,'Export PCM span discontinuity');
    const n=Math.min(raw.byteLength-offset,recordBytes.byteLength-recordOffset);
    assert(n>0&&n%align===0,'Invalid native frame export boundary');
    raw.set(recordBytes.subarray(recordOffset,recordOffset+n),offset);
    offset+=n;recordOffset+=n;
    if(recordOffset===recordBytes.byteLength){recordBytes=null;recordOffset=0;}
   }
   const frames=endFrame-startFrame,pcmSha256=await digest(raw);checkAbort(signal);
   const wav=makeCapturedWav({sampleRate:m.sampleRate,channels:m.channels,chunks:[raw.buffer],frames,maxBytes:maxPartBytes});
   assert(wav.size===WAV_HEADER_BYTES+raw.byteLength&&wav.size<=maxPartBytes,'WAV piece size mismatch');
   const wavSha256=await digest(await wav.arrayBuffer());checkAbort(signal);
   const index=parts.length+1,fileName=prefix+'-pcm-'+String(index).padStart(4,'0')+'.wav';
   const part={index,fileName,startFrame,endFrame,contextStart:m.firstContextFrame+startFrame,contextEnd:m.firstContextFrame+endFrame,
    frames,pcmSha256,wavSha256,pcmByteLength:raw.byteLength,byteLength:wav.size};
   if(endFrame===m.committedFrames){
    assert(index===totalParts&&terminalPage&&cursorSeq===m.nextSeq&&prior===expectedLeafRoot&&
     recordBytes===null&&pageIndex===page.length,'Export did not consume exactly verified journal support');
   }
   parts.push(part);exportedFrames=endFrame;
   if(exportedFrames===m.committedFrames){phase='complete';page=[];}
   return {fileName,wav,part:{...part}};
  }catch(e){
   // The reader's partial state is deliberately non-resumable after a failed
   // export. Prior emitted pieces are exact, but no "all-parts-produced"
   // manifest can be obtained for a truncated/rejected run.
   phase='failed';page=[];recordBytes=null;throw e;
  }finally{busy=false;}
 }
 function manifest(){
  assert(!busy&&phase==='complete'&&parts.length===totalParts&&exportedFrames===m.committedFrames,'Export manifest unavailable until all pieces have been produced');
  const terminalBlockFrames=m.terminalLeaf?m.committedFrames-(m.nextSeq-1)*m.blockFrames:null;
  const data={version:LIVE_EXPORT_VERSION,exportState:'all-parts-produced',journalVersion:LIVE_JOURNAL_VERSION,
   sessionId:m.sessionId,epoch:m.epoch,ordinal:m.ordinal,snapshotRevision:m.revision,snapshotRoot:m.root,
   sampleRate:m.sampleRate,channels:m.channels,pcmFormat:'IEEE_FLOAT32_LE_INTERLEAVED',
   firstContextFrame:m.firstContextFrame,endContextFrame:m.contextWatermark,committedFrames:m.committedFrames,
   sourceState:m.state,unknownTail:m.state!=='complete',knownGap:gapOf(m),gapIncludedInWav:false,
   terminalLeaf:m.terminalLeaf,terminalBlockFrames,terminalBlockIsPartial:terminalBlockFrames!==null&&terminalBlockFrames<m.blockFrames,
   incompleteObservationTailFrames:m.committedFrames%m.sampleRate,
   seal:m.seal?{kind:m.seal.kind,reason:m.seal.reason,at:m.seal.at,finalFrameCount:m.seal.finalFrameCount,
    gapStart:m.seal.gapStart,gapEnd:m.seal.gapEnd,unknownTail:m.seal.unknownTail}:null,
   maxPartSeconds:partSeconds,maxPartBytes,partFrames,exportedFrames,parts:parts.map(p=>({...p})),
   supportBasis:'WebAudio context PCM; verified transaction-committed contiguous prefix, no hardware timing or storage-survival guarantee',
   formalMapInsertion:false,automaticMerge:false,
   caveat:'WAV pieces each contain only their indicated exact native-frame support. Relative WAV time is not a formal world position. No unknown tail, known-gap silence, or other synthetic samples are included. Produced does not mean downloaded or independently backed up.'};
  return {fileName:prefix+'-pcm-manifest.json',manifest:data,blob:new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'})};
 }
 return {nextPart,manifest,status};
}
