// Read-only research adapter. An open journal root is NOT an original-file SHA.
// All complete seconds use the same D numerical kernel; resulting observation
// IDs are explicitly ephemeral originRoot identities, never durable D rows.
import {analyzeCore} from '../m11-live-v4/m11-g2-long-research/numeric-core.mjs';
import {measurementDefinition,validateM0Page} from '../m11-live-v4/m11-g2-long-research/measurement-page.mjs';
import {MAX_LONG_SECONDS} from '../m11-live-v4/m11-g2-long-research/header.mjs';
import {checkAbort} from '../long-source-io.mjs';
const need=(v,m)=>{if(!v)throw Error(m)},hex=/^[0-9a-f]{64}$/;
export async function pinOpenPrefix(journal,sessionId,epoch,{signal,onProgress,priorPin=null}={}){
 checkAbort(signal);const snapshot=await journal.metadata(sessionId,epoch);
 need(snapshot?.state==='open'&&snapshot.sessionId===sessionId&&snapshot.epoch===epoch&&hex.test(snapshot.originRoot)&&hex.test(snapshot.root),'open live prefix unavailable');
 let proof;
 if(priorPin){
  const old=priorPin.snapshot;need(priorPin.proof.root===old.root&&old.state==='open'&&old.originRoot===snapshot.originRoot&&old.sessionId===sessionId&&old.epoch===epoch&&old.nextSeq<=snapshot.nextSeq&&old.revision<=snapshot.revision,'prior live pin no longer matches');
  let seq=old.nextSeq,root=old.root;
  while(seq<snapshot.nextSeq){checkAbort(signal);const page=await journal.readPage(sessionId,epoch,{snapshot,cursorSeq:seq});
   need(page.prefixRoot===snapshot.root&&page.cursorSeq===seq&&page.verified==='payload-and-adjacent-links-only'&&page.records.length>0,'verified suffix page mismatch');
   for(const r of page.records){need(r.seq===seq++&&r.previousRoot===root,'verified suffix continuity');root=r.root;}
   onProgress?.({verifiedRecords:seq,totalRecords:snapshot.nextSeq,verifiedFrames:Math.min(seq*snapshot.blockFrames,snapshot.committedFrames)});
  }
  need(root===snapshot.root&&seq===snapshot.nextSeq,'verified suffix root mismatch');
  proof={...priorPin.proof,root:snapshot.root,revision:snapshot.revision,verifiedFrames:snapshot.committedFrames,endContextFrame:snapshot.contextWatermark};
 }else proof=await journal.verify(sessionId,epoch,{snapshot,onProgress:p=>{checkAbort(signal);onProgress?.(p);}});
 checkAbort(signal);need(proof.root===snapshot.root&&proof.verifiedFrames===snapshot.committedFrames&&proof.state==='open'&&proof.unknownTail===true,'raw prefix receipt mismatch');
 const frames=Math.floor(snapshot.committedFrames/snapshot.sampleRate)*snapshot.sampleRate;
 return {snapshot,proof,source:{id:snapshot.originRoot,domain:measurementDefinition(snapshot.sampleRate).comparisonDomain,rate:snapshot.sampleRate,frames,knownSpans:frames?[{start:0,end:frames}]:[],unknownTail:true},identity:'ephemeral-journal-origin-root-not-file-sha'};
}
export async function* observePinnedOpenPrefix(journal,pin,{signal,onProgress,startSecond=0}={}){
 const m=pin.snapshot,src=pin.source,rate=m.sampleRate,frames=src.frames,channels=m.channels;need(m.state==='open'&&pin.identity==='ephemeral-journal-origin-root-not-file-sha'&&src.id===m.originRoot&&pin.proof.root===m.root&&frames<=m.committedFrames,'invalid pinned prefix');
 const w={sampleRate:rate,channels,frames,frameCount:frames,format:3,bits:32,channelMask:null,fmtOffset:20,fmtLength:16,dataOffset:56,blockAlign:channels*4};
 // The pinned journal was fully verified before starting. Each second then
 // independently reads only its bounded leaf support. A frozen open prefix
 // remains immutable if later appends occur. Never reads an unACKed tail.
 async function sampleFor(a,b){
  checkAbort(signal);const out=new Uint8Array((b-a)*w.blockAlign),first=Math.floor(a/m.blockFrames);let cursor=first,covered=a;
  while(covered<b){const page=await journal.readPage(m.sessionId,m.epoch,{snapshot:m,cursorSeq:cursor,limit:Math.min(32,Math.ceil((b-cursor*m.blockFrames)/m.blockFrames))});
   need(page.prefixRoot===m.root&&page.cursorSeq===cursor&&page.verified==='payload-and-adjacent-links-only'&&page.records.length>0,'pinned journal page mismatch');
   for(const r of page.records){need(r.seq===cursor++,'journal leaf order');const from=Math.max(a,r.startFrame),end=Math.min(b,r.endFrame);if(end<=from)continue;need(from===covered,'gap in complete second');const bytes=new Uint8Array(await r.payload.arrayBuffer());out.set(bytes.subarray((from-r.startFrame)*w.blockAlign,(end-r.startFrame)*w.blockAlign),(from-a)*w.blockAlign);covered=end;}
   checkAbort(signal);
  }
  const d=new DataView(out.buffer);return (frame,ch)=>d.getFloat32(((frame-a)*channels+ch)*4,true);
 }
 need(Number.isSafeInteger(startSecond)&&startSecond>=0&&startSecond%30===0&&startSecond<=frames/rate,'invalid preview suffix start');
 for(let first=startSecond;first<frames/rate;first+=30){
  checkAbort(signal);const end=Math.min(frames/rate,first+30),p=await analyzeCore(w,{hash:src.id,signal,metadataBudgetBytes:20*1024*1024,startSecond:first,endSecond:end,maximumSeconds:MAX_LONG_SECONDS,sampleFor,validateTail:async()=>{}});
  validateM0Page(p,w,{startSecond:first,endSecond:end});
  yield {startSecond:first,endSecond:end,fragments:p.fragments.map(r=>({...r,sourceHash:src.id,scaleMs:1000}))};
  await onProgress?.({done:end,total:frames/rate});checkAbort(signal);
 }
}
