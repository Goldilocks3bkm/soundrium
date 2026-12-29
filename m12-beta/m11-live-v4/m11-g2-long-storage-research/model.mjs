// M11 G2 long-storage research only. Exact D measurement/source contract is
// imported from detached G2 analysis proof; no changes to R10 or G1 bridge.
import {digest,equal,canonicalDId} from '../m11-g1-storage-bridge-research/manifest.mjs';
import {readLongHeader} from '../m11-g2-long-research/header.mjs';
import {measurementDefinition,validateM0Page} from '../m11-g2-long-research/measurement-page.mjs';
import {observeLongSource,pageDigest} from '../m11-g2-long-research/paged-source.mjs';
import {validateFloatSpan,checkAbort} from '../../long-source-io.mjs';
import {isRawInput,hashRawSource as hashSourceBlob,referenceBinding,assertSourceCurrent} from '../raw-reader.mjs';
import {packCore,packedReceipt} from './packed-core.mjs';
import {compileLayeredWorld} from '../../layered-world.mjs';
import {compileWorld} from '../../world-field.mjs';
export const DB_NAME='soundrium-m11-long-live-v5',LEGACY_DB='soundrium-local-project-v1',VERSION='soundrium.g2.long-storage.epoch-reference.research.v4';
export const STORES=['manifest','raw','details','cores','receipts','pending'],DETAIL_SECONDS=30,TIME_SECONDS=300;
export const fail=(code,msg=code)=>Object.assign(Error(msg),{code});
export const need=(v,msg='integrity')=>{if(!v)throw fail('invalid',msg)};
const sha=/^[a-f0-9]{64}$/;
export const pageKey=(hash,start,end)=>JSON.stringify([hash,start,end]);
export const coreKey=(hash,domain,start,end)=>JSON.stringify(['D',hash,domain,start,end]);
export async function seal(value){const {root,...m}=value;return {...m,root:await digest(m)}}
const REG='soundrium.g2.frozen-domain-registration.v1';
const referenceCap=30,minimum=2;
const pairValid=p=>p&&['coarse','detail'].every(l=>p[l]&&Number.isSafeInteger(p[l].referenceCount)&&p[l].referenceCount>=minimum);
export async function validateRegistration(r,sourceHash,domain){
 need(r?.version===REG&&r.sourceHash===sourceHash&&r.domain===domain&&r.policy==='first-30-valid-complete-D-native-order-min2'&&r.seed===177&&Array.isArray(r.ids)&&r.ids.length>=minimum&&r.ids.length<=referenceCap&&new Set(r.ids).size===r.ids.length&&r.ids.every(id=>typeof id==='string'&&id.startsWith(sourceHash+':'))&&sha.test(r.cohortDigest)&&pairValid(r.pair)&&['coarse','detail'].every(l=>r.pair[l].comparisonDomain===domain&&r.pair[l].lens===l&&r.pair[l].referenceCount===r.ids.length)&&await digest(r.pair)===r.rulerHash,'ruler registration receipt invalid');
}
export async function rulersForSources(genesis,sources){
 const rulers=structuredClone(genesis);need(rulers&&typeof rulers==='object'&&!Array.isArray(rulers),'ruler genesis');
 for(const x of sources){
  if(x.registration){need(!Object.hasOwn(rulers,x.domain),'ruler domain already frozen');await validateRegistration(x.registration,x.sourceHash,x.domain);rulers[x.domain]=structuredClone(x.registration.pair);}
  need(Object.hasOwn(rulers,x.domain)&&await digest(rulers[x.domain])===x.rulerHash,'source ruler history mismatch');
 }
 return rulers;
}
export async function validateManifest(m){
 need(m?.version===VERSION&&typeof m.setId==='string'&&Number.isSafeInteger(m.revision)&&m.revision>=0&&Array.isArray(m.sources)&&m.sources.length===m.revision&&m.rulers&&typeof m.rulers==='object'&&m.genesisRulers&&typeof m.genesisRulers==='object'&&m.root===(await seal(m)).root,'manifest');
 need(equal(m.rulers,await rulersForSources(m.genesisRulers,m.sources)),'ruler history mismatch');
 for(const x of m.sources){if(x.legacyRef)need(!x.rawRef&&validLegacyRef(x.legacyRef,x.sourceHash,x.sourceBytes),'legacy source reference binding');if(x.rawRef)need(x.rawRef.kind==='sealed-epoch-v1'&&typeof x.rawRef.journalNamespace==='string'&&x.rawRef.journalNamespace.length>0&&x.rawRef.referenceDigest===await digest(x.rawRef.reference)&&x.rawRef.reference.sourceHash===x.sourceHash&&x.rawRef.reference.sourceBytes===x.sourceBytes,'raw reference manifest binding');}
}
export const validLegacyRef=(ref,hash,bytes)=>ref?.kind==='legacy-asset-v1'&&ref.sourceHash===hash&&ref.sourceBytes===bytes&&sha.test(ref.evidenceDigest)&&Object.keys(ref).length===4;
export async function emptyManifest(setId,legacy,rulers){need(typeof setId==='string'&&setId.length&&['absent','empty','verified'].includes(legacy?.state),'manifest start');return seal({version:VERSION,setId,revision:0,legacy,genesisRulers:structuredClone(rulers),rulers:structuredClone(rulers),sources:[]})}
async function registrationFromRows(rows,sourceHash,domain){
 need(rows.length>=minimum&&rows.length<=referenceCap&&rows.every(r=>r.valid===true&&r.comparisonDomain===domain&&r.id.startsWith(sourceHash+':')),'first reference requires at least two valid complete observations');
 const fit=compileLayeredWorld(rows,{lens:'detail',seed:177}).calibrationByDomain,pair=fit[domain];
 need(pairValid(pair),'frozen reference unavailable');
 const r={version:REG,policy:'first-30-valid-complete-D-native-order-min2',seed:177,sourceHash,domain,ids:rows.map(x=>x.id),cohortDigest:await digest(rows),pair,rulerHash:await digest(pair)};
 await validateRegistration(r,sourceHash,domain);return r;
}
export async function verifyRegistrationAgainstRows(p,rows){
 if(!p.registration)return;
 const actual=await registrationFromRows(rows,p.sourceHash,p.domain);
 need(equal(actual,p.registration),'new ruler cohort or exact calibration mismatch');
}
async function deriveRegistration(blob,sourceHash,domain,{signal,onProgress,onRegistrationProgress}={}){
 const first=[];
 for await(const msg of observeLongSource(blob,{signal,pageSeconds:30,onProgress:p=>onRegistrationProgress?.(p)})){
  if(msg.kind!=='provisional-page')break;
  need(msg.sourceHash===sourceHash,'registration source hash mismatch');
  for(const f of msg.fragments)if(f.valid&&first.length<referenceCap)first.push(f);
  if(first.length===referenceCap)break;
 }
 return registrationFromRows(first,sourceHash,domain);
}
export async function effectiveRulers(rulers,p){
 if(!p.registration){need(Object.hasOwn(rulers,p.domain),'frozen domain ruler required');return rulers;}
 await validateRegistration(p.registration,p.sourceHash,p.domain);
 if(p.phase==='published'){
  need(Object.hasOwn(rulers,p.domain)&&equal(rulers[p.domain],p.registration.pair),'published ruler registration mismatch');return rulers;
 }
 need(!Object.hasOwn(rulers,p.domain),'existing ruler cannot be refit');
 return {...rulers,[p.domain]:p.registration.pair};
}
export async function makeCollecting(base,blob,operationId,{signal,onProgress,onRegistrationProgress,knownLegacyHashes=[]}={}){
 await validateManifest(base);need(isRawInput(blob)&&typeof operationId==='string'&&operationId.length&&!base.sources.some(x=>x.operationId===operationId),'collecting identity');
 const header=await readLongHeader(blob,{signal});
 // No staged state may be created for a malformed float WAV, including the
 // subsecond tail which ordinarily carries no complete observation.
 await validateFloatSpan(blob,header,0,header.frameCount,{signal});
 const sourceHash=await hashSourceBlob(blob,{signal,onProgress});checkAbort(signal);
 need(sha.test(sourceHash)&&Array.isArray(knownLegacyHashes)&&!knownLegacyHashes.includes(sourceHash)&&!(base.legacy.assetOrder??[]).includes(sourceHash)&&!base.sources.some(s=>s.sourceHash===sourceHash),'source duplicate');
 const domain=measurementDefinition(header.sampleRate).comparisonDomain;
 let registration=null,pair=base.rulers[domain];
 if(!Object.hasOwn(base.rulers,domain)){registration=await deriveRegistration(blob,sourceHash,domain,{signal,onProgress,onRegistrationProgress});pair=registration.pair;}
 // Existing singleton/null domain is explicitly held, never refitted.
 need(pairValid(pair),'existing singleton/undefined ruler held; explicit new version required');
 const rawRef=await referenceBinding(blob);
 return {version:VERSION,phase:'collecting',operationId,...(rawRef?{rawRef}:{}),baseRoot:base.root,baseRevision:base.revision,setId:base.setId,sourceHash,sourceBytes:blob.size,header,domain,rulerHash:await digest(pair),registration,cursor:0,receipts:[],detailJsonBytes:0,descriptor:null,detailSeconds:DETAIL_SECONDS,timeSeconds:TIME_SECONDS};
}
export async function deriveCore(page,pending,rulers){
 const effective=await effectiveRulers(rulers,pending),pair=effective[pending.domain];need(pair&&await digest(pair)===pending.rulerHash,'ruler mismatch');
 const byLens={};
 for(const lens of ['coarse','detail']){
  need(pair[lens]!==null||!page.fragments.some(f=>f.valid),'frozen reference absent, no refit');
  const world=compileWorld(page.fragments,{lens,calibration:pair[lens],seed:177});need(equal(world.calibration,pair[lens]),'ruler refit refused');
  byLens[lens]=world.nodes;
 }
 return page.fragments.map((f,i)=>{
  const id=canonicalDId(pending.sourceHash,f.startFrame,f.endFrame);need(id===f.id,'canonical D ID');
  const positions={};for(const lens of ['coarse','detail']){const n=byLens[lens][i];need(n.id===id,'ruler position ID');positions[lens]={x:n.x,y:n.y,z:n.z,zone:n.zone,palette:n.palette,notComparable:n.notComparable,displayClamped:n.displayClamped,geometry:n.geometry?{seed:n.geometry.seed,spectralCentroid:n.geometry.spectralCentroid,spectralEntropy:n.geometry.spectralEntropy,spectralSpread:n.geometry.spectralSpread}:null};}
  // No page-local degree/edges/affinity claim. All detailed original numeric
  // fields are retained separately in the exact observation page.
  return {id,storageKey:coreKey(pending.sourceHash,pending.domain,f.startFrame,f.endFrame),observationKind:'D',sourceHash:pending.sourceHash,comparisonDomain:pending.domain,startFrame:f.startFrame,endFrame:f.endFrame,rulerHash:pending.rulerHash,coarse:f.coarse,detail:f.detail,valid:f.valid,rms:f.rms,peak:f.peak,positions};
 });
}
export async function verifyPage(page,p,rulers,{expectedStart=p.cursor}={}){
 need(p.phase==='collecting'||p.phase==='published','pending phase');
 need(page?.kind==='provisional-page'&&page.version==='m11.long-D.page.v1'&&page.sourceHash===p.sourceHash,'page identity');
 const start=page.startSecond,end=page.endSecond,total=Math.floor(p.header.frameCount/p.header.sampleRate);
 need(Number.isSafeInteger(start)&&start===expectedStart&&start%DETAIL_SECONDS===0&&end===Math.min(total,start+DETAIL_SECONDS)&&end>start,'page range');
 need(page.descriptor?.hash===p.sourceHash&&page.descriptor?.manifest?.comparisonDomain===p.domain&&page.descriptor.channels===p.header.channels&&page.descriptor.duration===p.header.frameCount/p.header.sampleRate&&page.descriptor.manifest.sourceFormat===(p.header.format===1?'PCM':'IEEE_FLOAT')&&page.descriptor.manifest.sourceBits===p.header.bits&&page.descriptor.manifest.channelMask===p.header.channelMask&&['fmtOffset','fmtLength','dataOffset','blockAlign'].every(k=>page.descriptor.layout[k]===p.header[k]),'page source descriptor');
 if(p.descriptor)need(equal(p.descriptor,page.descriptor),'descriptor changed');
 validateM0Page({...page.descriptor,fragments:page.fragments},p.header,{startSecond:start,endSecond:end});
 const d=await pageDigest(page.fragments);need(equal(page.receipt,{startSecond:start,endSecond:end,...d}),'exact page receipt');
 const cores=await deriveCore(page,p,rulers),packed=packCore(cores),coreDigest=await packedReceipt(packed),key=pageKey(p.sourceHash,start,end);
 const receipt={key,startFrame:start*p.header.sampleRate,endFrame:end*p.header.sampleRate,timePage:Math.floor(start/TIME_SECONDS),detail:structuredClone(page.receipt),core:coreDigest};
 return {receipt,detail:{key,page:structuredClone(page)},core:{key,packed}};
}
export async function verifyCompleteReceipt(complete,p){
 need(complete?.kind==='complete-source'&&complete.manifest?.version==='m11.long-D.source.v1'&&equal(await pageDigest(complete.manifest),complete.digest),'final receipt');
 const m=complete.manifest,total=Math.floor(p.header.frameCount/p.header.sampleRate);
 need(p.cursor===total&&m.observations===total&&m.sourceHash===p.sourceHash&&m.sourceBytes===p.sourceBytes&&m.unobservedTailFrames===p.header.frameCount%p.header.sampleRate&&equal(m.header,p.header)&&equal(m.descriptor,p.descriptor)&&equal(m.receipts,p.receipts.map(r=>r.detail))&&m.detailJsonBytes===p.detailJsonBytes,'incomplete/final source mismatch');
 return {...p,complete:structuredClone(complete)};
}
export async function verifyComplete(complete,p,raw,{signal,onProgress}={}){
 await verifyCompleteReceipt(complete,p);const total=Math.floor(p.header.frameCount/p.header.sampleRate);
 need(isRawInput(raw)&&raw.size===p.sourceBytes&&equal(await readLongHeader(raw,{signal}),p.header),'stored raw header');
 need(await hashSourceBlob(raw,{signal,onProgress})===p.sourceHash,'whole source SHA');
 need(equal(await referenceBinding(raw),p.rawRef??null),'raw reference binding mismatch');
 await validateFloatSpan(raw,p.header,total*p.header.sampleRate,p.header.frameCount,{signal});await assertSourceCurrent(raw);checkAbort(signal);
 return {...p,complete:structuredClone(complete)};
}
export async function publishManifest(base,p){
 await validateManifest(base);
 need(p.complete&&p.baseRoot===base.root&&p.baseRevision===base.revision&&p.setId===base.setId&&!base.sources.some(s=>s.sourceHash===p.sourceHash||s.operationId===p.operationId),'source publication CAS');
 const rulers=await effectiveRulers(base.rulers,p);
 return seal({...base,rulers:structuredClone(rulers),revision:base.revision+1,sources:[...base.sources,{operationId:p.operationId,registration:p.registration??null,...(p.rawRef?{rawRef:structuredClone(p.rawRef)}:{}),...(p.legacyRef?{legacyRef:structuredClone(p.legacyRef)}:{}),sourceHash:p.sourceHash,sourceBytes:p.sourceBytes,domain:p.domain,rulerHash:p.rulerHash,header:p.header,descriptor:p.descriptor,observations:p.cursor,receipts:p.receipts,detailJsonBytes:p.detailJsonBytes,complete:p.complete}]});
}
