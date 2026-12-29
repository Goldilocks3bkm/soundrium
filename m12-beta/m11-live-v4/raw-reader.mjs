// Explicit branded byte reader (not Blob impersonation). Durable reference
// contains only metadata; raw PCM stays in the existing sealed journal.
import {openSealedReference} from './sealed-reference.mjs';
import {PART_BYTES,streamRawReceipt} from './raw-stream.mjs';
import {hashSourceBlob,checkAbort} from '../long-source-io.mjs';
import {digest,equal} from './m11-g1-storage-bridge-research/manifest.mjs';
const readers=new WeakMap(),need=(x,m)=>{if(!x)throw Error(m)};
const range=(a,b,n)=>need(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>=0&&b>a&&b<=n&&b-a<=PART_BYTES,'bounded source range');
export const isRefReader=x=>readers.has(x);
export const isRawInput=x=>x instanceof Blob||isRefReader(x);
export async function referenceBinding(source,{allowPreserved=false}={}){
 if(source instanceof Blob)return null;
 const x=readers.get(source);need(x,'unverified original reader');
 need(allowPreserved===true||x.ref.version!=='soundrium.g4.interrupted-preserved-reference.v1','export-only interrupted bytes cannot be admitted as world source');
 return {kind:'sealed-epoch-v1',journalNamespace:x.namespace,reference:structuredClone(x.ref),referenceDigest:await digest(x.ref)};
}
export async function assertSourceCurrent(source){
 if(source instanceof Blob)return;
 const x=readers.get(source);need(x,'unverified original reader');await x.check();
}
export async function openEpochReader(journal,reference,{signal,onProgress,onReferenceProgress}={}){
 need(journal&&typeof journal.journalNamespace==='string'&&journal.journalNamespace.length>0&&typeof journal.metadata==='function'&&typeof journal.readPage==='function'&&typeof journal.verify==='function','authorized epoch resolver missing');
 const ref=structuredClone(reference),source=await openSealedReference(journal,ref,{signal,onVerifyProgress:p=>onReferenceProgress?.({stage:'verify-reference-chain',done:p.verifiedRecords,total:p.totalRecords}),onPart:p=>{onProgress?.(p.end,ref.sourceBytes);onReferenceProgress?.({stage:'verify-reference-bytes',done:p.end,total:ref.sourceBytes})}});let cache=null;
 const check=async()=>{checkAbort(signal);await source.assertUnchanged();checkAbort(signal)};
 const read=async(a,b)=>{
  range(a,b,source.length);await check();const out=new Uint8Array(b-a);
  for(let off=a;off<b;){
   const ix=Math.floor(off/PART_BYTES),start=ix*PART_BYTES,end=Math.min(start+PART_BYTES,source.length);let local=cache;
   if(local?.ix!==ix){const bytes=await source.read(start,end);local={ix,bytes};cache=local;}
   const last=Math.min(b,end);out.set(local.bytes.subarray(off-start,last-start),off-a);off=last;
  }
  await check();return out;
 };
 const view=Object.freeze({size:source.length,read,
  // Existing exact numeric core uses only slice(a,b).arrayBuffer(). This is
  // explicitly branded raw read support, not instanceof Blob or a writable file.
  slice(a,b){range(a,b,source.length);return Object.freeze({arrayBuffer:async()=>(await read(a,b)).buffer});}
 });
 readers.set(view,{ref,check,namespace:journal.journalNamespace});onProgress?.(source.length,source.length);return view;
}
export async function hashRawSource(source,opts={}){
 checkAbort(opts.signal);if(source instanceof Blob)return hashSourceBlob(source,opts);
 const x=readers.get(source);need(x,'unverified original reader');await x.check();opts.onProgress?.(source.size,source.size);return x.ref.sourceHash;
}
/** Dedicated verified raw reference reader; never accept a caller-created
 * arbitrary function masquerading as a source. Full chain + full SHA verified
 * on open, then per-part digest and pre/post root checks each range. */
export async function resolveStoredReference(binding,journal,expected,opts={}){
 need(journal,'authorized epoch resolver missing');
 need(binding?.kind==='sealed-epoch-v1'&&binding.journalNamespace===journal?.journalNamespace&&binding.referenceDigest===await digest(binding.reference)&&binding.reference.sourceHash===expected.sourceHash&&binding.reference.sourceBytes===expected.sourceBytes,'stored raw reference receipt mismatch');
 const reader=await openEpochReader(journal,binding.reference,opts);
 need(equal(await referenceBinding(reader,{allowPreserved:opts.allowPreserved===true}),binding),'stored raw reference identity mismatch');return reader;
}
/** Portable self-contained export: the sink persists only bounded original
 * byte chunks and a final manifest after every hash and final root check.
 * Sink may keep incomplete staging; no success/portable manifest on failure. */
const shaBytes=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
export async function exportEpochParts(reader,sink,{signal,observationReceipt=null}={}){
 const binding=await referenceBinding(reader);need(binding&&typeof sink?.writePart==='function'&&typeof sink?.readPart==='function'&&typeof sink?.finish==='function','sealed reference and verifiable portable sink required');
 const receipt=await streamRawReceipt({length:reader.size,read:reader.read},{signal,expected:binding.reference.receipt,onPart:async p=>{
  const ack=await sink.writePart({index:p.index,start:p.start,end:p.end,sha:p.hash,bytes:p.bytes});
  need(ack?.index===p.index&&ack?.start===p.start&&ack?.end===p.end&&ack?.sha===p.hash,'portable part ACK unknown');
  const check=await sink.readPart(p.index);need(check instanceof Uint8Array&&check.length===p.end-p.start&&await shaBytes(check)===p.hash,'portable readback part mismatch');checkAbort(signal);
 }});
 await assertSourceCurrent(reader);checkAbort(signal);
 const manifest={version:'soundrium.g4.portable-epoch-wav-parts.v1',sourceHash:receipt.hash,sourceBytes:receipt.length,chunkBytes:receipt.chunkBytes,partHashes:receipt.hashes,rawReference:binding.reference,observationReceipt};
 const manifestDigest=await digest(manifest),ack=await sink.finish(structuredClone(manifest),manifestDigest);
 need(ack?.manifestDigest===manifestDigest&&ack?.confirmed===true,'portable manifest ACK unknown; reconcile explicitly');
 return manifest;
}
/** Read portable parts independently and verify every part plus original whole
 * hash. A final manifest is necessary, not sufficient without existing bytes. */
export async function verifyPortableExport(manifest,sink,{signal}={}){
 need(manifest?.version==='soundrium.g4.portable-epoch-wav-parts.v1'&&manifest.chunkBytes===PART_BYTES&&manifest.rawReference?.sourceHash===manifest.sourceHash&&manifest.rawReference?.sourceBytes===manifest.sourceBytes&&manifest.rawReference?.receipt?.hash===manifest.sourceHash&&manifest.rawReference?.receipt?.length===manifest.sourceBytes&&equal(manifest.partHashes,manifest.rawReference?.receipt?.hashes)&&typeof sink?.readPart==='function','portable manifest binding');
 const raw={length:manifest.sourceBytes,read:async(a,b)=>{const ix=Math.floor(a/PART_BYTES);need(a===ix*PART_BYTES&&b===Math.min(a+PART_BYTES,manifest.sourceBytes),'portable part range');return sink.readPart(ix);}};
 return streamRawReceipt(raw,{signal,expected:manifest.rawReference.receipt});
}
