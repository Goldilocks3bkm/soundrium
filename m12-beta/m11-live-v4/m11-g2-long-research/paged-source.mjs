// Research: bounded page generation over the original immutable Blob.
// No world mutation, no playback, not a durable store. The consumer MUST stage
// pages and only adopt the source after the final receipt and independent checks.
import {readLongHeader,MAX_LONG_SECONDS} from './header.mjs';
import {analyzeCore} from './numeric-core.mjs';
import {validateM0Page} from './measurement-page.mjs';
import {readPcmSpan,validateFloatSpan,checkAbort} from '../../long-source-io.mjs';
import {hashRawSource as hashSourceBlob,assertSourceCurrent} from '../raw-reader.mjs';
import {MAX_PROJECT_METADATA_BYTES} from '../../source-limits.mjs';
import {openLongPagePool,ordinaryBlob} from './long-page-pool.mjs';
const enc=new TextEncoder();
const hashPattern=/^[a-f0-9]{64}$/;
function require(ok,message){if(!ok)throw Error(message);}
export async function pageDigest(value){const bytes=enc.encode(JSON.stringify(value)),digest=await crypto.subtle.digest('SHA-256',bytes);return {length:bytes.length,sha:Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')}}
export async function* observeLongSource(blob,{signal,pageSeconds=30,knownHashes=[],metadataBudgetPerPage=20*1024*1024,onProgress,parallelRanges=1,WorkerClass=globalThis.Worker,workerTimeoutMs=180000,onRoute=()=>{}}={}){
 checkAbort(signal);require(Number.isSafeInteger(pageSeconds)&&pageSeconds>=1&&pageSeconds<=300,'invalid page policy');
 require(Number.isSafeInteger(metadataBudgetPerPage)&&metadataBudgetPerPage>0,'invalid metadata budget');
 require([1,2].includes(parallelRanges)&&Number.isFinite(workerTimeoutMs)&&workerTimeoutMs>0,'invalid parallel page policy');
 const w=await readLongHeader(blob,{signal}),count=Math.floor(w.frameCount/w.sampleRate);
 const sourceHash=await hashSourceBlob(blob,{signal,onProgress:(done,total)=>onProgress?.({stage:'hash',done,total})});
 checkAbort(signal);require(hashPattern.test(sourceHash)&&!knownHashes.includes(sourceHash),'unverified or duplicate source');
 let cursor=0,descriptor=null,descriptorString=null,bytes=0;const receipts=[];
 const cap=Math.min(metadataBudgetPerPage,MAX_PROJECT_METADATA_BYTES);
 const eligible=parallelRanges===2&&pageSeconds>=2&&pageSeconds<=30&&count>=2&&ordinaryBlob(blob);
 const pool=eligible?openLongPagePool({workers:2,WorkerClass,signal,timeoutMs:workerTimeoutMs}):null;
 try{
  onRoute(pool?{mode:'parallel-ranges',workers:2,pageSeconds}:{mode:'serial',reason:eligible?'nested-worker-unavailable-or-constructor':'sequential-policy-or-nonordinary-Blob'});
 while(cursor<count){
  checkAbort(signal);const start=cursor,end=Math.min(count,start+pageSeconds);
  let result;
  if(pool){
   pool.assertHealthy();
   const split=start+Math.floor((end-start)/2),ranges=split>start?[[start,split],[split,end]]:[[start,end]];
   // Parallelize only a single official page, never alter its boundaries.
   // Each range is exactly measured within full native-source coordinates.
   const parts=await Promise.all(ranges.map(([startSecond,endSecond])=>pool.run(blob,{header:w,hash:sourceHash,startSecond,endSecond,metadataBudgetBytes:cap})));
   pool.assertHealthy();
   let localDescriptor;
   for(let i=0;i<parts.length;i++){
    const p=parts[i],[a,b]=ranges[i];
    require(p&&Array.isArray(p.fragments)&&p.fragments.length===b-a,'long subrange coverage mismatch');
    // Verify descriptor identity between both independent computations before
    // assembling in absolute order. Full measurement validator runs below.
    const {fragments,...d}=p,ds=JSON.stringify(d);
    if(localDescriptor===undefined)localDescriptor=ds;
    require(ds===localDescriptor,'long subrange descriptor mismatch');
   }
   result={...parts[0],fragments:parts.flatMap(p=>p.fragments)};
   // Individually fitting ranges cannot exceed the combined page cap.
   require(enc.encode(JSON.stringify(result)).byteLength<=cap,'long page metadata budget exceeded');
   require(result?.manifest?.sourceFormat===(w.format===1?'PCM':'IEEE_FLOAT')&&result.manifest.sourceBits===w.bits&&result.manifest.channelMask===w.channelMask,'long page source format mismatch');
  }else result=await analyzeCore({...w,frames:w.frameCount},{hash:sourceHash,signal,metadataBudgetBytes:metadataBudgetPerPage,startSecond:start,endSecond:end,maximumSeconds:MAX_LONG_SECONDS,
   sampleFor:(a,b)=>readPcmSpan(blob,w,a,b,{signal}),validateTail:async()=>{}});
  validateM0Page(result,w,{startSecond:start,endSecond:end});
  require(result.hash===sourceHash&&result.channels===w.channels&&result.sampleRate===w.sampleRate&&result.frameCount===w.frameCount&&result.unobservedTailFrames===w.frameCount-count*w.sampleRate&&result.duration===w.frameCount/w.sampleRate&&result.layout.fmtOffset===w.fmtOffset&&result.layout.fmtLength===w.fmtLength&&result.layout.dataOffset===w.dataOffset&&result.layout.blockAlign===w.blockAlign,'source envelope mismatch');
  const {fragments,...meta}=result,ms=JSON.stringify(meta);
  if(descriptorString===null){descriptor=meta;descriptorString=ms;}
  require(ms===descriptorString,'descriptor changed');
  const receipt={startSecond:start,endSecond:end,...await pageDigest(fragments)};checkAbort(signal);
  receipts.push(receipt);bytes+=receipt.length;cursor=end;
  pool?.assertHealthy();checkAbort(signal);
  onProgress?.({stage:'observe',done:cursor,total:count});
  pool?.assertHealthy();checkAbort(signal);
  // Only provisional. This page is never an independent recording or island.
  yield {kind:'provisional-page',version:'m11.long-D.page.v1',sourceHash,startSecond:start,endSecond:end,fragments,receipt:structuredClone(receipt),descriptor:structuredClone(descriptor)};
 }
 pool?.assertHealthy();
 await validateFloatSpan(blob,w,count*w.sampleRate,w.frameCount,{signal});await assertSourceCurrent(blob);checkAbort(signal);
 require(cursor===count&&receipts.every((x,i)=>x.startSecond===(i?receipts[i-1].endSecond:0)),'incomplete source');
 const manifest={version:'m11.long-D.source.v1',sourceHash,sourceBytes:blob.size,header:w,descriptor,observations:count,unobservedTailFrames:w.frameCount-count*w.sampleRate,receipts,detailJsonBytes:bytes};
 const digest=await pageDigest(manifest);checkAbort(signal);
 pool?.assertHealthy();
 yield {kind:'complete-source',manifest,digest};
 }finally{pool?.close()}
}
