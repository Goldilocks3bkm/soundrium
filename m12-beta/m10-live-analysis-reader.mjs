// M10 G2 numeric-reader experiment. A new native-frame occurrence namespace,
// separate from legacy full-source WAV hash IDs and the M9 project ledger.
// No device access, persistence, calibration, scene adoption or audio output.
import {LIVE_JOURNAL_VERSION,MAX_BLOCK_BYTES,MAX_PAGE_BYTES,MAX_PAGE_RECORDS} from './m10-live-journal.mjs';
import {makeCapturedWav} from './capture-wav.mjs';
import {analyzeWavBlob} from './audio-analysis.mjs';
import {checkAbort} from './long-source-io.mjs';

export const LIVE_WINDOW_VERSION='soundrium.live-window.v1';
export const LIVE_OBSERVATION_VERSION='soundrium.live-observation.v1';
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const HASH=/^[0-9a-f]{64}$/;
const integer=Number.isSafeInteger;
const nonneg=x=>integer(x)&&x>=0;
const validId=x=>typeof x==='string'&&ID.test(x);
const validRate=x=>integer(x)&&x>=8000&&x<=192000;
const validChannels=x=>x===1||x===2;
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
function support({sessionId,epoch,sampleRate,channels,firstContextFrame}){
 assert(validId(sessionId)&&validId(epoch)&&validRate(sampleRate)&&validChannels(channels)&&nonneg(firstContextFrame),'Invalid live window epoch/format');
 return {sessionId,epoch,sampleRate,channels,firstContextFrame};
}
export function liveOccurrenceId({sessionId,epoch,startFrame,endFrame}){
 assert(validId(sessionId)&&validId(epoch)&&nonneg(startFrame)&&integer(endFrame)&&endFrame>startFrame,'Invalid observation occurrence');
 return LIVE_WINDOW_VERSION+':'+sessionId+':'+epoch+':'+startFrame+':'+endFrame;
}
function validatePcm(bytes){
 assert(bytes instanceof ArrayBuffer&&bytes.byteLength>0&&bytes.byteLength%4===0,'Invalid PCM bytes');
 const v=new DataView(bytes);
 for(let o=0;o<v.byteLength;o+=4)assert(Number.isFinite(v.getFloat32(o,true)),'Non-finite live PCM');
}

// All frames are relative to this epoch except contextStart/contextEnd. A
// record may straddle a full-second observation boundary. A resumed reader may
// start in the middle of the first record, but may never skip a later record or
// pad an incomplete window. Packet size does not define observation support.
// At most one full-window buffer, one record buffer and one newly emitted
// window buffer are here; no accumulation of prior observation or source bytes.
export function createLiveWindowAssembler(options){
 const fixed=support(options);
 const {sampleRate,channels,firstContextFrame,sessionId,epoch}=fixed,align=channels*4;
 const {startFrame=0,startSeq=0,initialRecordStartFrame=startFrame}=options;
 assert(nonneg(startFrame)&&startFrame%sampleRate===0&&nonneg(startSeq)&&nonneg(initialRecordStartFrame)&&
  initialRecordStartFrame<=startFrame&&startFrame-initialRecordStartFrame<sampleRate&&integer(firstContextFrame+startFrame+sampleRate),
  'Resume position must be an epoch-aligned complete-second boundary');
 let nextSeq=startSeq,nextRecordFrame=initialRecordStartFrame,nextWindowFrame=startFrame,
  windowBytes=new Uint8Array(sampleRate*align),filled=0,terminal=false,busy=false;
 async function consume(record,{signal}={}){
  assert(!busy,'Concurrent live window consume');busy=true;
  try{
   checkAbort(signal);
   const r={...record};
   assert(!terminal&&r.version===LIVE_JOURNAL_VERSION&&r.sessionId===sessionId&&r.epoch===epoch&&
    r.sampleRate===sampleRate&&r.channels===channels&&r.seq===nextSeq&&integer(r.seq+1)&&
    r.startFrame===nextRecordFrame&&integer(r.endFrame)&&r.endFrame>r.startFrame&&r.endFrame-r.startFrame<=sampleRate&&
    integer(firstContextFrame+r.endFrame)&&r.contextStart===firstContextFrame+r.startFrame&&r.contextEnd===firstContextFrame+r.endFrame&&
    typeof r.terminal==='boolean'&&r.payload instanceof Blob&&r.payload.size===(r.endFrame-r.startFrame)*align&&
    r.payload.size<=MAX_BLOCK_BYTES&&typeof r.pcmSha256==='string'&&HASH.test(r.pcmSha256),
    'Live PCM gap, order, duplicate, epoch, rate, channel or support mismatch');
   // For a resume, allow skipping only the initial already-observed head of
   // the containing block, never unseen support nor a mid-stream gap.
   assert(r.endFrame>=nextWindowFrame+filled&&
    (r.startFrame===nextWindowFrame+filled||(r.seq===startSeq&&filled===0&&r.startFrame<=nextWindowFrame)),
    'Record does not cover observation boundary');
   const raw=await r.payload.arrayBuffer();checkAbort(signal);validatePcm(raw);
   assert(raw.byteLength===r.payload.size&&await digest(raw)===r.pcmSha256,'Live PCM payload hash mismatch');checkAbort(signal);
   const from=Math.max(r.startFrame,nextWindowFrame+filled),bytes=new Uint8Array(raw,(from-r.startFrame)*align);
   const frames=bytes.byteLength/align,take=Math.min(frames,sampleRate-filled);
   windowBytes.set(bytes.subarray(0,take*align),filled*align);
   const nextFilled=filled+take;
   let emitted=null;
   if(nextFilled===sampleRate){
    const endFrame=nextWindowFrame+sampleRate;
    const occurrenceId=liveOccurrenceId({sessionId,epoch,startFrame:nextWindowFrame,endFrame});
    // The exact PCM digest is independent of packet boundaries and occurrence.
    const pcmSha256=await digest(windowBytes);checkAbort(signal);
    emitted={version:LIVE_WINDOW_VERSION,...fixed,occurrenceId,pcmSha256,
      startFrame:nextWindowFrame,endFrame,contextStart:firstContextFrame+nextWindowFrame,
      contextEnd:firstContextFrame+endFrame,bytes:windowBytes.buffer};
    // The caller owns the emitted buffer; never reuse or mutate it.
    nextWindowFrame=endFrame;windowBytes=new Uint8Array(sampleRate*align);filled=frames-take;
    windowBytes.set(bytes.subarray(take*align),0);
   }else filled=nextFilled;
   nextSeq++;nextRecordFrame=r.endFrame;terminal=r.terminal;
   return emitted;
  }finally{busy=false;}
 }
 function state(){
  assert(!busy,'Live reader state is not settled');
  const tail={kind:'incomplete-full-second',startFrame:nextWindowFrame,endFrame:nextWindowFrame+filled,frames:filled,
    contextStart:firstContextFrame+nextWindowFrame,contextEnd:firstContextFrame+nextWindowFrame+filled};
  return {...fixed,nextSeq,consumedFrame:nextRecordFrame,nextWindowFrame,terminal,residual:filled?tail:null};
 }
 return {consume,state};
}

function validateSnapshot(m){
 const fixed=support(m??{});
 assert(m.version===LIVE_JOURNAL_VERSION&&nonneg(m.nextSeq)&&nonneg(m.revision)&&nonneg(m.committedFrames)&&
  integer(m.blockFrames)&&m.blockFrames>0&&m.blockFrames<=fixed.sampleRate&&m.blockFrames*4*fixed.channels<=MAX_BLOCK_BYTES&&
  integer(fixed.firstContextFrame+m.committedFrames)&&m.contextWatermark===fixed.firstContextFrame+m.committedFrames&&
  typeof m.root==='string'&&HASH.test(m.root)&&typeof m.originRoot==='string'&&HASH.test(m.originRoot)&&
  typeof m.terminalLeaf==='boolean'&&
  (m.terminalLeaf?m.nextSeq>0&&(m.nextSeq-1)*m.blockFrames<m.committedFrames&&m.committedFrames<=m.nextSeq*m.blockFrames:m.nextSeq*m.blockFrames===m.committedFrames)&&
  ['open','complete','interrupted'].includes(m.state)&&
  (m.state==='open'?m.seal===null&&m.revision===m.nextSeq:
    m.seal?.kind===m.state&&m.seal.root===m.root&&typeof m.seal.previousRoot==='string'&&HASH.test(m.seal.previousRoot)&&
    m.seal.unknownTail===(m.state!=='complete')&&m.revision===m.nextSeq+1),
  'Invalid frozen live epoch snapshot');
 const gap=m.seal?.gapStart!==null&&m.seal?.gapStart!==undefined;
 assert(gap ? m.state==='interrupted'&&m.seal.gapStart===m.contextWatermark&&integer(m.seal.gapEnd)&&m.seal.gapEnd>m.contextWatermark:
    m.seal?.gapEnd===null||m.seal?.gapEnd===undefined,'Invalid frozen gap boundary');
 return fixed;
}
// Pull a frozen transaction-committed snapshot through journal.readPage. The
// consumer may await expensive analysis/IO before the next record; the reader
// does not buffer an unbounded backlog. Callback completion only records delivery,
// not analysis or persistence. A resume may re-read the containing
// packet; fromFrame MUST be the last durably analyzed whole-second boundary.
// journal.verify should be run on cold recovery to distinguish full-prefix
// verification (including origin and seal) from this paged range reader.
export async function readLiveWindows(journal,{snapshot,fromFrame=0,onWindow,signal,limit=MAX_PAGE_RECORDS}={}){
 assert(journal&&typeof journal.readPage==='function'&&typeof onWindow==='function','Live journal and window consumer required');
 checkAbort(signal);
 const m=structuredClone(snapshot),fixed=validateSnapshot(m);
 assert(nonneg(fromFrame)&&fromFrame<=m.committedFrames&&fromFrame%fixed.sampleRate===0&&integer(limit)&&limit>=1&&limit<=MAX_PAGE_RECORDS,
  'Invalid live reader resume or page limit');
 const startSeq=fromFrame===m.committedFrames?m.nextSeq:Math.floor(fromFrame/m.blockFrames);
 const initialRecordStartFrame=fromFrame===m.committedFrames?fromFrame:startSeq*m.blockFrames;
 const assembler=createLiveWindowAssembler({...fixed,startFrame:fromFrame,startSeq,initialRecordStartFrame});
 let cursor=startSeq,previous=startSeq===0?m.originRoot:null,windows=0;
 // Always read at least one page so an empty/already-drained snapshot cannot
 // masquerade as a verified current prefix without journal root validation.
 do{
  checkAbort(signal);
  const p=await journal.readPage(m.sessionId,m.epoch,{cursorSeq:cursor,limit,snapshot:m});
  checkAbort(signal);
  assert(p?.verified==='payload-and-adjacent-links-only'&&p.prefixRoot===m.root&&p.cursorSeq===cursor&&
    Array.isArray(p.records)&&p.records.length<=limit&&p.records.length<=MAX_PAGE_RECORDS&&
    p.records.reduce((n,r)=>n+(r.payload instanceof Blob?r.payload.size:Infinity),0)<=MAX_PAGE_BYTES&&
    (p.records.length>0||cursor===m.nextSeq),'Unverified or oversized live page');
  let end=cursor,prior=previous;
  for(const r of p.records){
   assert(r.seq===end&&end<m.nextSeq&&r.startFrame===r.seq*m.blockFrames&&r.endFrame<=m.committedFrames&&
    (r.terminal?r.seq===m.nextSeq-1&&m.terminalLeaf&&r.endFrame-r.startFrame<=m.blockFrames:
     r.endFrame-r.startFrame===m.blockFrames&&!(r.seq===m.nextSeq-1&&m.terminalLeaf))&&
    typeof r.previousRoot==='string'&&HASH.test(r.previousRoot)&&typeof r.root==='string'&&HASH.test(r.root)&&
    (prior===null||r.previousRoot===prior),'Live page chain or boundary mismatch');
   end++;prior=r.root;
  }
  const expectedEndRoot=m.seal?.previousRoot??m.root;
  const expectedCursor=end<m.nextSeq?end:null;
  assert(p.nextCursor===expectedCursor&&
    (prior===null||p.lastLeafRoot===prior)&&
    (p.nextCursor!==null||p.lastLeafRoot===expectedEndRoot),'Live page terminal root/cursor mismatch');
  for(const r of p.records){
   const w=await assembler.consume(r,{signal});
   if(w){checkAbort(signal);await onWindow(w);windows++;checkAbort(signal);}
  }
  cursor=end;previous=p.lastLeafRoot;
  if(p.nextCursor===null)break;
 }while(cursor<m.nextSeq);
 const s=assembler.state();
 assert(s.nextSeq===m.nextSeq&&s.consumedFrame===m.committedFrames,'Live reader did not consume durable prefix');
 return {version:LIVE_WINDOW_VERSION,...fixed,snapshotRoot:m.root,snapshotRevision:m.revision,
  state:m.state,fromFrame,completedWindows:windows,windowThroughFrame:s.nextWindowFrame,
  durablePrefixFrame:m.committedFrames,residual:s.residual,unknownTail:m.state!=='complete',
  knownGap:m.seal?.gapStart!=null?{kind:'unobserved-gap',contextStart:m.seal.gapStart,contextEnd:m.seal.gapEnd}:null,
  verification:'paged payload / chain links; full origin-and-seal verification requires journal.verify'};
}

// Compute exactly the existing M0 numeric kernel on one unmodified, complete
// native-second PCM window. Its temporary WAV envelope is a transport to that
// kernel, NOT an original source asset, and its header hash/legacy ID is never
// returned. This re-creates the FFT plan per window; optimize/benchmark only
// under an explicit later measurement-equivalence gate.
export async function analyzeLiveWindow(window,{signal}={}){
 checkAbort(signal);
 const w={...window},fixed=support(w),{sampleRate,channels,firstContextFrame}=fixed;
 assert(w.version===LIVE_WINDOW_VERSION&&nonneg(w.startFrame)&&w.startFrame%sampleRate===0&&w.endFrame===w.startFrame+sampleRate&&
  integer(firstContextFrame+w.endFrame)&&w.contextStart===firstContextFrame+w.startFrame&&w.contextEnd===firstContextFrame+w.endFrame&&
  w.occurrenceId===liveOccurrenceId(w)&&typeof w.pcmSha256==='string'&&HASH.test(w.pcmSha256)&&
  w.bytes instanceof ArrayBuffer&&w.bytes.byteLength===sampleRate*channels*4,'Invalid complete live observation window');
 const bytes=w.bytes.slice(0);
 assert(await digest(bytes)===w.pcmSha256,'Live window content hash mismatch');checkAbort(signal);
 const wav=makeCapturedWav({sampleRate,channels,chunks:[bytes],frames:sampleRate});
 const a=await analyzeWavBlob(wav,{signal});checkAbort(signal);
 assert(a.fragments.length===1&&a.unobservedTailFrames===0&&a.frameCount===sampleRate,'Unexpected analysis support');
 const {id,start,end,startFrame,endFrame,...observation}=a.fragments[0];
 return {version:LIVE_OBSERVATION_VERSION,occurrenceId:w.occurrenceId,pcmSha256:w.pcmSha256,
  ...fixed,startFrame:w.startFrame,endFrame:w.endFrame,contextStart:w.contextStart,contextEnd:w.contextEnd,
  measurementVersion:a.manifest.version,observerVersion:a.manifest.observerVersion,observation};
}
