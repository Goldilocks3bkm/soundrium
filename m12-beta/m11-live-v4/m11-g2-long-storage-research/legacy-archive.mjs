// B1: Retain the verified, bounded R10 observations in the private M11
// namespace. Old PCM is never copied. Archive is bound by the original
// archival root, not by current presentation metadata.
import {digest,equal} from '../m11-g1-storage-bridge-research/manifest.mjs';
import {need} from './model.mjs';
export const ARCHIVE_KEY='legacy-archive',ARCHIVE_VERSION='soundrium.m11.legacy-observation-archive.v1',ARCHIVE_LIMIT=20*1024*1024;
const rawless=({file,...rest})=>({...rest,size:file.size});
export const sourceBasis=a=>({hash:a.hash,size:a.size,analysis:a.analysis,integrity:a.integrity,provenance:a.provenance??null});
export function archiveCandidate(root,rawMeta,rows){
 const payload={version:ARCHIVE_VERSION,root:structuredClone(root),rawMeta:rawMeta?structuredClone(rawMeta):null,assets:rows.map(rawless)};
 need(payload.assets.every(a=>!(a.file instanceof Blob)&&!Object.hasOwn(a,'file')),'legacy archive cannot contain PCM');
 const bytes=new TextEncoder().encode(JSON.stringify(payload)).byteLength;
 need(bytes<=ARCHIVE_LIMIT,'legacy observation archive exceeds 20 MiB; no incomplete representation');
 return payload;
}
export async function verifyLegacyArchive(payload,expected){
 need(payload?.version===ARCHIVE_VERSION&&equal(payload.root,expected)&&Array.isArray(payload.assets),'legacy archive identity mismatch');
 const assets=payload.assets,meta=payload.rawMeta;
 need(assets.every(a=>!Object.hasOwn(a,'file')&&Number.isSafeInteger(a.size)&&a.size>0&&Array.isArray(a.analysis?.fragments)),'legacy archive source records');
 need(assets.reduce((n,a)=>n+a.analysis.fragments.length,0)<=360&&new TextEncoder().encode(JSON.stringify(payload)).byteLength<=ARCHIVE_LIMIT,'legacy archive capacity');
 if(expected.state==='absent'||expected.state==='empty'){
  need(!meta&&!assets.length,'empty legacy archive mismatch');
 }else{
  need(expected.state==='verified'&&meta&&meta.revision===expected.revision&&equal(meta.assetOrder,expected.assetOrder)&&equal(assets.map(a=>a.hash),expected.assetOrder)&&new Set(meta.assetOrder).size===meta.assetOrder.length,'legacy archive order');
  const receipts=[];
  for(const a of assets)receipts.push({hash:a.hash,receipt:await digest(a)});
  need(await digest({meta,sourceReceipts:receipts})===expected.root,'legacy archive root mismatch');
 }
 // Raw metadata was independently validated when sealed. Presentation settings
 // are frozen at import; R10 UI edits must not affect this archive.
 return {root:structuredClone(expected),meta:meta?structuredClone(meta):null,assets:structuredClone(assets),archiveJsonBytes:new TextEncoder().encode(JSON.stringify(payload)).byteLength};
}
export function classifyLegacy(archived,current,rulers={}){
 // Only observation-bearing source fields and used calibration domains
 // constrain addition. The archived full metadata root is still immutable.
 const a=archived.assets,b=current.assets,oldHashes=a.map(x=>x.hash),liveHashes=b.map(x=>x.hash);
 const used=new Set(a.flatMap(x=>x.analysis.fragments.map(f=>f.comparisonDomain)));
 const baseCal=archived.meta?.calibrationByDomain??{},liveCal=current.meta?.calibrationByDomain??{};
 const badOrder=!equal(liveHashes.filter(x=>oldHashes.includes(x)),oldHashes);
 const missingOrChanged=a.filter(x=>{const y=b.find(z=>z.hash===x.hash);return !y||!equal(sourceBasis(x),sourceBasis(y));}).map(x=>x.hash);
 const changedDomains=[...used].filter(d=>!equal(baseCal[d],liveCal[d]));
 if(badOrder||missingOrChanged.length||changedDomains.length)return {state:'read-only',reason:'source-or-ruler-changed',missingOrChanged,changedDomains,added:[],viewChanged:!equal(archived.root,current.root)};
 const added=b.filter(x=>!oldHashes.includes(x.hash)).map(x=>({hash:x.hash,name:x.name,observations:x.analysis.fragments.length,domain:x.analysis.fragments[0]?.comparisonDomain??null}));
 const collisions=[...new Set(added.map(x=>x.domain).filter(d=>d&&Object.hasOwn(rulers,d)&&Object.hasOwn(liveCal,d)&&!equal(rulers[d],liveCal[d])))];
 return {state:added.length?'new-sources':equal(archived.root,current.root)?'same':'view-only',added,collisions,viewChanged:!equal(archived.root,current.root)};
}
export async function makeLegacyReference(asset){
 return {kind:'legacy-asset-v1',sourceHash:asset.hash,sourceBytes:asset.size,evidenceDigest:await digest(sourceBasis(asset))};
}
export function legacyReferenceShape(ref,hash,bytes){
 return ref?.kind==='legacy-asset-v1'&&ref.sourceHash===hash&&ref.sourceBytes===bytes&&/^[a-f0-9]{64}$/.test(ref.evidenceDigest)&&Object.keys(ref).length===4;
}
export async function matchesLegacyReference(ref,raw){return legacyReferenceShape(ref,raw.hash,raw.size)&&equal(ref,await makeLegacyReference(raw));}
export function compareLegacySource(archived,raw){
 return !!archived&&!!raw&&equal(sourceBasis(archived),sourceBasis(rawless(raw)));
}
