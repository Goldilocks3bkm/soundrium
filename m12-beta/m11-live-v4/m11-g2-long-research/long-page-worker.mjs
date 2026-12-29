// Exact v4 numeric core, absolute second range within the immutable Blob.
// No hashing or adoption here: parent owns full SHA and final source proof.
import {readLongHeader,MAX_LONG_SECONDS} from './header.mjs';
import {analyzeCore} from './numeric-core.mjs';
import {readPcmSpan} from '../../long-source-io.mjs';
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
self.onmessage=async({data:m})=>{
 const id=m?.id;
 try{
  const {blob,options:{header,hash,startSecond,endSecond,metadataBudgetBytes}}=m;
  need(blob instanceof Blob&&typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash),'invalid long page source');
  const w=await readLongHeader(blob),count=Math.floor(w.frameCount/w.sampleRate);
  need(JSON.stringify(w)===JSON.stringify(header),'long page header mismatch');
  need(Number.isSafeInteger(startSecond)&&Number.isSafeInteger(endSecond)&&startSecond>=0&&endSecond>startSecond&&endSecond<=count&&endSecond-startSecond<=30,'invalid complete-second page range');
  const result=await analyzeCore({...w,frames:w.frameCount},{hash,metadataBudgetBytes,startSecond,endSecond,maximumSeconds:MAX_LONG_SECONDS,
    sampleFor:(a,b)=>readPcmSpan(blob,w,a,b),validateTail:async()=>{}});
  self.postMessage({id,result});
 }catch(e){self.postMessage({id,error:String(e?.message??e)})}
};
