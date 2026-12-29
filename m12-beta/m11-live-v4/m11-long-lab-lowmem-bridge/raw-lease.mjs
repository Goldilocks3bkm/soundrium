// Private v4 root-scoped proof lease. Cold world has been fully verified by
// lab readSnapshot; no claim all bytes remain healthy between full proofs.
// Adoption re-verifies every raw once. Selected access authenticates fresh
// requested parts, never a cached verified part from an earlier read.
import {openSealedReference} from '../sealed-reference.mjs';
import {PART_BYTES,streamRawReceipt} from '../raw-stream.mjs';
import {HEADER_VERSION,HEADER_BYTES} from '../admission.mjs';
import {equal,digest} from '../m11-g1-storage-bridge-research/manifest.mjs';
import {wavInfo} from '../../world-backup.mjs';
import {readLegacyReferencedAsset} from '../m11-g2-long-storage-research/long-store.mjs';
import {readRawBindingPinned,assertHeaderPinned} from './pinned-read.mjs';
const assert=(x,m)=>{if(!x)throw Error(m)},I=Number.isSafeInteger,HEX=/^[a-f0-9]{64}$/;
import {RAW_JOURNAL_DB as authorizedNamespace} from '../live-service.mjs';
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
const abort=s=>{if(s?.aborted)throw Object.assign(Error('raw lease aborted'),{name:'AbortError'});};
function matchEpoch(meta,ref){
 const prefix=ref?.version==='soundrium.g4.interrupted-prefix-reference.v1';
 const complete=ref?.version==='soundrium.g4.epoch-raw-reference.v1';
 const sameSeal=meta&&meta.seal?.root===meta.root&&meta.sessionId===ref.sessionId&&meta.epoch===ref.epoch&&meta.originRoot===ref.originRoot&&meta.root===ref.sealRoot&&meta.revision===ref.revision&&meta.firstContextFrame===ref.firstContextFrame&&meta.sampleRate===ref.sampleRate&&meta.channels===ref.channels&&ref.headerVersion===HEADER_VERSION;
 const completeProof=complete&&meta?.state==='complete'&&meta.seal?.kind==='complete'&&meta.seal.unknownTail===false&&meta.seal.finalFrameCount===meta.committedFrames&&meta.seal.doneFirstContextFrame===meta.firstContextFrame&&meta.seal.doneEndContextFrame===meta.contextWatermark&&meta.seal.doneChannels===meta.channels&&meta.seal.doneSampleRate===meta.sampleRate&&meta.contextWatermark===ref.endContextFrame&&meta.committedFrames===ref.nativeFrames;
 const prefixFrames=meta?Math.floor(meta.committedFrames/meta.sampleRate)*meta.sampleRate:0;
 const prefixProof=prefix&&meta?.state==='interrupted'&&meta.seal?.kind==='interrupted'&&meta.seal.unknownTail===true&&ref.unknownTail===true&&ref.interruption===meta.seal.reason&&I(prefixFrames)&&prefixFrames>0&&ref.nativeFrames===prefixFrames&&ref.confirmedFrames===meta.committedFrames&&ref.excludedConfirmedFrames===meta.committedFrames-prefixFrames&&ref.endContextFrame===meta.firstContextFrame+prefixFrames&&ref.endContextFrame<=meta.contextWatermark;
 assert(sameSeal&&(completeProof||prefixProof)&&ref.sourceBytes===HEADER_BYTES+ref.nativeFrames*ref.channels*4&&ref.receipt?.algorithm==='sha256-parts-v1'&&ref.receipt.hash===ref.sourceHash&&HEX.test(ref.sourceHash)&&ref.receipt.length===ref.sourceBytes&&ref.receipt.chunkBytes===PART_BYTES&&Array.isArray(ref.receipt.hashes)&&ref.receipt.hashes.length===Math.ceil(ref.sourceBytes/PART_BYTES)&&ref.receipt.hashes.every(x=>HEX.test(x)),'sealed epoch or confirmed interrupted-prefix metadata/reference changed');
}
/** lease only constructed after independent full cold verification by provider. */
export async function createRawLease(factory,m,journal,{signal,timeout,onRawProgress,leaseMs=30*60*1000}={}){
 assert(I(leaseMs)&&leaseMs>=1000&&leaseMs<=2*60*60*1000,'invalid proof lease duration');
 const opts={signal,timeout},snapshots=new Map(),sources=m?.sources??[];let active=true,adoptedAt=null,verified=new Map();
 function invalidate(){active=false;verified.clear();adoptedAt=null;}
 function assertActive(){abort(signal);if(!active)throw Error('raw proof lease invalidated; new cold verification required');if(adoptedAt!==null&&Date.now()-adoptedAt>leaseMs){invalidate();throw Error('raw proof lease expired; explicit new cold verification required');}}
 if(sources.some(s=>s.rawRef)){
  assert(journal?.journalNamespace===authorizedNamespace&&typeof journal.metadata==='function'&&typeof journal.readPage==='function'&&typeof journal.verify==='function','authorized sealed journal resolver required');
  for(const source of sources)if(source.rawRef){
   const b=source.rawRef,r=b.reference;assert(b.journalNamespace===authorizedNamespace&&b.referenceDigest===await digest(r)&&r.sourceHash===source.sourceHash&&r.sourceBytes===source.sourceBytes,'raw reference binding mismatch');
   const meta=await journal.metadata(r.sessionId,r.epoch);matchEpoch(meta,r);snapshots.set(source.sourceHash,structuredClone(meta));
  }
 }
 async function assertEpoch(source){
  assertActive();if(!source.rawRef)return;
  const b=source.rawRef,r=b.reference;assert(journal?.journalNamespace===b.journalNamespace,'sealed journal namespace changed');
  const now=await journal.metadata(r.sessionId,r.epoch);matchEpoch(now,r);assert(equal(now,snapshots.get(source.sourceHash)),'sealed epoch snapshot changed');assertActive();
 }
 async function assertEpochs(){for(const s of sources)await assertEpoch(s);}
 const status=()=>({state:!active?'invalidated':adoptedAt===null?'cold-verified-detached':'raw-adoption-verified',rootToken:m?.root??null,adoptedAt,expiresAt:adoptedAt===null?null:adoptedAt+leaseMs,sourceCount:sources.length,epochCount:snapshots.size,legacyReferenceCount:sources.filter(x=>x.legacyRef).length,wholeSourceProofMeaning:'ordinary or sealed epoch raw verified at cold/adoption; legacy references preserve committed numeric evidence, selected old original verified on demand; fresh selected part proof does not certify unselected bytes'});
 async function verifyForAdoption(){
  assertActive();
  // Explicit adoption proof, once per candidate; no raw full scans during
  // numerical page construction or subsequent exact selected-span access.
  const staged=new Map();
  try{for(const source of sources){
   assertActive();await assertEpoch(source);const row=await readRawBindingPinned(factory,m,source,opts);
   if(source.legacyRef){
    // The old audio is not copied; the committed numeric receipt remains usable
    // even if that external old source is no longer available. Reverify the
    // selected original at playback, never silently substitute it.
    staged.set(source.sourceHash,{kind:'legacy',reference:source.legacyRef});
   }else if(source.rawRef){
    const ref=source.rawRef.reference,reader=await openSealedReference(journal,ref,{signal,onPart:p=>onRawProgress?.({stage:'epoch-raw-adoption',sourceHash:source.sourceHash,done:p.end,total:source.sourceBytes})});
    assert(equal(reader.reference,ref)&&reader.length===source.sourceBytes,'adoption reference reader mismatch');staged.set(source.sourceHash,{kind:'sealed',reader});
   }else{
    const receipt=await streamRawReceipt({length:row.file.size,read:async(a,b)=>new Uint8Array(await row.file.slice(a,b).arrayBuffer())},{signal,onPart:p=>onRawProgress?.({stage:'blob-raw-adoption',sourceHash:source.sourceHash,done:p.end,total:source.sourceBytes})});
    assert(receipt.hash===source.sourceHash&&receipt.length===source.sourceBytes,'adoption whole Blob SHA mismatch');staged.set(source.sourceHash,{kind:'blob',receipt});
   }
   await assertEpoch(source);await assertHeaderPinned(factory,m,opts);
  }
  assertActive();verified=staged;adoptedAt=Date.now();return status();
  }catch(e){staged.clear();invalidate();throw e;}
 }
 async function originalSpan(source,start,end){
  assertActive();assert(adoptedAt!==null,'raw adoption proof required before selected span');const entry=verified.get(source.sourceHash);assert(entry,'selected original proof missing');
  await assertEpoch(source);const row=await readRawBindingPinned(factory,m,source,opts);let read;
  if(entry.kind==='legacy'){
   const asset=await readLegacyReferencedAsset(factory,entry.reference,opts);const blob=asset.file;
   read=async(a,b)=>new Uint8Array(await blob.slice(a,b).arrayBuffer());
  }else if(entry.kind==='sealed'){
   // openSealedReference.read authenticates the CURRENT whole 4MiB parts
   // and uses no persistent cache across calls. Metadata check pre/post.
   await entry.reader.assertUnchanged();read=(a,b)=>entry.reader.read(a,b);
  }else{
   const receipt=entry.receipt,blob=row.file;
   read=async(a,b)=>{
    assert(I(a)&&I(b)&&a>=0&&b>a&&b<=blob.size&&b-a<=PART_BYTES,'selected range bounds');
    const out=new Uint8Array(b-a);for(let off=a;off<b;){assertActive();const i=Math.floor(off/PART_BYTES),from=i*PART_BYTES,to=Math.min(from+PART_BYTES,blob.size),bytes=new Uint8Array(await blob.slice(from,to).arrayBuffer());assert(bytes.length===to-from&&await sha(bytes)===receipt.hashes[i],'selected Blob part digest changed or missing');const last=Math.min(b,to);out.set(bytes.subarray(off-from,last-from),off-a);off=last;}return out;
   };
  }
  const out=await exactSpanFromReader(read,source.header,start,end);
  await assertEpoch(source);await assertHeaderPinned(factory,m,opts);assertActive();return out;
 }
 return Object.freeze({assertActive,assertEpoch,assertEpochs,verifyForAdoption,originalSpan,status,invalidate});
}
// Same original RIFF fmt/data/fact semantics as lab-store.exactSpanWav,
// except both verified byte sources expose an authenticated fresh range.
export async function exactSpanFromReader(read,w,start,end){
 assert(I(start)&&I(end)&&start>=0&&end>start&&end<=w.frameCount&&end-start<=w.sampleRate&&w.fmtLength<=4096,'selected original span outside exact one-second support');
 const fmt=await read(w.fmtOffset,w.fmtOffset+w.fmtLength),size=(end-start)*w.blockAlign,a=w.dataOffset+start*w.blockAlign,b=a+size,pcm=await read(a,b);assert(fmt.length===w.fmtLength&&pcm.length===size,'selected raw bytes missing');
 const fmtPad=w.fmtLength&1,dataPad=size&1,fact=w.format===3?12:0,head=new Uint8Array(12+8+w.fmtLength+fmtPad+fact+8),v=new DataView(head.buffer);
 const tag=(o,s)=>{for(let i=0;i<s.length;i++)head[o+i]=s.charCodeAt(i);};
 tag(0,'RIFF');v.setUint32(4,head.length+size+dataPad-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,w.fmtLength,true);head.set(fmt,20);
 let p=20+w.fmtLength+fmtPad;if(fact){tag(p,'fact');v.setUint32(p+4,4,true);v.setUint32(p+8,end-start,true);p+=12;}
 tag(p,'data');v.setUint32(p+4,size,true);
 const out=new Blob([head,pcm,...(dataPad?[new Uint8Array(1)]:[])],{type:'audio/wav'}),checked=await wavInfo(out);
 assert(checked.frameCount===end-start&&checked.sampleRate===w.sampleRate&&checked.channels===w.channels&&checked.bits===w.bits&&checked.format===w.format,'selected WAV header/support mismatch');return out;
}
