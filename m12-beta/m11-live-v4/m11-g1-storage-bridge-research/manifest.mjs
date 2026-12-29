import {sha256Blob,wavInfo} from '../../world-backup.mjs';
// Research only: independent single-world storage. No imports of old mutators.
export const VERSION='soundrium.m11.single-world.bridge.research.v1';
export const DB_NAME='soundrium-m11-qa-only-bridge-v1';
export const LEGACY_DB='soundrium-qa-only-legacy-r10-bridge-v1';
export const STORES=['manifest','sources','descriptors','cores','details','pages','spatial','receipts','pending'];
const SHA=/^[a-f0-9]{64}$/;
const ok=(x,m)=>{if(!x)throw new Error(m)};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
export function canonical(x){
 if(x===null)return ['null'];
 if(typeof x==='number'){ok(Number.isFinite(x),'nonfinite');return ['number',Object.is(x,-0)?'-0':String(x)]}
 if(['string','boolean'].includes(typeof x))return [typeof x,x];
 if(x===undefined)return ['undefined'];
 if(Array.isArray(x))return ['array',Array.from(x,canonical)];
 if(ArrayBuffer.isView(x)&&!(x instanceof DataView))return ['typed',x.constructor.name,Array.from(x,canonical)];
 ok(x&&[Object.prototype,null].includes(Object.getPrototypeOf(x)),'unsupported record');
 return ['object',Object.keys(x).sort().map(k=>[k,canonical(x[k])])];
}
const hex=a=>Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join('');
export async function bytesHash(blob){return sha256Blob(blob)}
export async function digest(record){return bytesHash(new Blob([JSON.stringify(canonical(record))]))}
export const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
// Hash each record independently to bound temporary JSON allocations; ordered
// record digests retain the exact full source receipt without concatenating details.
export async function sourceReceipt({source,cores,details,pages,spatial}){
 const receipts=async rows=>{const out=[];for(const row of rows)out.push([row.storageKey??row.id,await digest(row)]);return out};
 return digest({version:'soundrium.bridge.source-receipt.v1',source:await digest(source),cores:await receipts(cores),details:await receipts(details),pages:await receipts(pages),spatial:await receipts(spatial)});
}
export function estimateAppend(base,p,deviceEstimate=null){
 const jsonBytes=x=>new TextEncoder().encode(JSON.stringify(x)).byteLength;
 const ref=JSON.stringify([p.source.hash,p.source.domain]),repeat=Object.hasOwn(base.sourceReceipts,ref),newRawBytes=base.rawHashes.includes(p.source.hash)?0:p.source.file.size;
 const {file,...descriptor}=p.source;
 const metadataEstimate=repeat?0:jsonBytes(descriptor)+[p.cores,p.details,p.pages,p.spatial].reduce((n,rows)=>n+rows.reduce((q,r)=>q+jsonBytes(r),0),0);
 const pendingAndManifestEstimate=jsonBytes(base)*3+jsonBytes(p.occurrence)+jsonBytes(p.cores.map(c=>c.storageKey))*2+jsonBytes(p.pages.map(c=>c.id))*2+jsonBytes(p.spatial.map(c=>c.id))*2;
 const available=Number.isFinite(deviceEstimate?.quota)&&Number.isFinite(deviceEstimate?.usage)?Math.max(0,deviceEstimate.quota-deviceEstimate.usage):null;
 return {newRawBytes,metadataEstimate,pendingAndManifestEstimate,available,estimatedIncrement:newRawBytes+metadataEstimate+pendingAndManifestEstimate,deviceEstimateOnly:true,guarantee:false};
}

// Do not use the storage key as a display, score or observation ID.
export const canonicalDId=(hash,start,end)=>hash+':'+start+':'+end;
export const observationStorageKey=(hash,domain,start,end)=>JSON.stringify(['D',hash,domain,start,end]);
export function verifyDIdentity(core,detail,descriptor){
 const {hash,domain,rate,frames}=descriptor;
 const {startFrame,endFrame}=core;
 ok(descriptor.observationKind==='D'&&core.observationKind==='D'&&detail?.observationKind==='D','unsupported observation definition');
 ok(integer(startFrame)&&integer(endFrame)&&startFrame<endFrame&&endFrame<=frames,'D native frame range');
 ok(core.hash===hash&&core.domain===domain&&core.rate===rate,'D descriptor mismatch');
 const id=canonicalDId(hash,startFrame,endFrame),key=observationStorageKey(hash,domain,startFrame,endFrame);
 ok(core.id===id&&detail.id===id&&core.storageKey===key&&detail.storageKey===key&&detail.record?.id===id&&detail.record.startFrame===startFrame&&detail.record.endFrame===endFrame&&detail.record.comparisonDomain===domain,'D canonical ID mismatch');
 if(detail.record.sourceHash!==undefined)ok(detail.record.sourceHash===hash,'D original source hash mismatch');
}
export async function sealManifest(m){const {root,...rest}=m;return {...rest,root:await digest(rest)}}
export async function validateManifest(m){ok(m?.version===VERSION&&typeof m.setId==='string'&&integer(m.revision)&&Array.isArray(m.sources)&&Array.isArray(m.rawHashes)&&Array.isArray(m.occurrences)&&Array.isArray(m.operations)&&Array.isArray(m.coreKeys)&&Array.isArray(m.pageIds)&&Array.isArray(m.spatialIds)&&m.rulers&&typeof m.rulers==='object','manifest schema');ok((await sealManifest(m)).root===m.root,'manifest digest');}
export async function emptyManifest(setId,legacy,rulers={}){ok(typeof setId==='string'&&setId.length,'setId');ok(['absent','empty','verified'].includes(legacy?.state),'legacy must be verified');return sealManifest({version:VERSION,setId,revision:0,legacy,rulers:structuredClone(rulers),sources:[],rawHashes:[],occurrences:[],operations:[],coreKeys:[],pageIds:[],spatialIds:[],sourceReceipts:{}})}
// Research gate limited to canonical PCM16 RIFF WAV. No fallback or conversion.
// Production admission must use exact R10 validateRecordedAsset / wavInfo.
async function wavCheck(file,rate,frames){
 const w=await wavInfo(file);ok(w.sampleRate===rate&&w.frameCount===frames,'R10 native WAV span mismatch');
}
// Deliberate short-WAV admission gate: production still must call existing R10 validateRecordedAsset.
// Schema-only samples are not real measured observations.
export async function prepareSource({file,hash,rate,frames,domain,observations,occurrenceId,metadata={},rulerHash,observationKind}){
 ok(observationKind==='D','only D research admission; C/L requires separate identity');
 ok(file instanceof Blob&&file.size>=44&&file.size<=100*1024*1024,'short WAV size');
 ok(SHA.test(hash)&&await bytesHash(file)===hash,'source hash');
 ok(integer(rate)&&rate>0&&integer(frames)&&frames>0&&frames/rate<=360,'native span');
 await wavCheck(file,rate,frames);
 ok(typeof domain==='string'&&domain.length&&SHA.test(rulerHash)&&typeof occurrenceId==='string'&&occurrenceId.length&&Array.isArray(observations),'source descriptor');
 const cores=[],details=[],pageMap=new Map(),spatialMap=new Map(),seen=new Set();
 for(const original of observations){
  const {startFrame,endFrame,core}=original;
  ok(integer(startFrame)&&integer(endFrame)&&startFrame<endFrame&&endFrame<=frames,'observation native span');
  ok(core&&typeof core==='object','core required');
  const id=canonicalDId(hash,startFrame,endFrame),storageKey=observationStorageKey(hash,domain,startFrame,endFrame);ok(!seen.has(id),'duplicate observation');seen.add(id);
  const c={id,storageKey,observationKind,hash,domain,startFrame,endFrame,rate,rulerHash,core:structuredClone(core)};
  const {core:derivedCore,...originalRecord}=original;
  const full={id,storageKey,observationKind,record:structuredClone(originalRecord)};verifyDIdentity(c,full,{hash,domain,rate,frames,observationKind});c.detailHash=await digest(full);
  cores.push(c);details.push(full);
  // The same owner may be indexed by two pages; it is stored once.
  for(let p=Math.floor(startFrame/(rate*300));p<=Math.floor((endFrame-1)/(rate*300));p++){
   const key=JSON.stringify([hash,domain,p]);if(!pageMap.has(key))pageMap.set(key,[]);pageMap.get(key).push(storageKey);
  }
  const {x,y,z}=core;if([x,y,z].every(Number.isFinite)){
   const key=JSON.stringify([hash,domain,Math.floor(x/5),Math.floor(y/5),Math.floor(z/5)]);
   if(!spatialMap.has(key))spatialMap.set(key,[]);spatialMap.get(key).push(storageKey);
  }
 }
 const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;cores.sort((a,b)=>byId({id:a.storageKey},{id:b.storageKey}));details.sort((a,b)=>byId({id:a.storageKey},{id:b.storageKey}));
 const pages=[...pageMap].map(([id,ids])=>({id,ids:ids.sort()})).sort(byId);
 const spatial=[...spatialMap].map(([id,ids])=>({id,ids:ids.sort()})).sort(byId);
 const source={hash,rate,frames,domain,observationKind,rulerHash,metadata:structuredClone(metadata),size:file.size};
 const receipt=await sourceReceipt({source,cores,details,pages,spatial});
 return {source:{...source,file,receipt},cores,details,pages,spatial,occurrence:{id:occurrenceId,hash,domain,rate,startFrame:0,endFrame:frames},receipt};
}
export async function validatePrepared(p){
 const {file,receipt,...descriptor}=p.source;
 ok(file instanceof Blob&&file.size===descriptor.size&&await bytesHash(file)===descriptor.hash,'prepared raw mismatch');
 await wavCheck(file,descriptor.rate,descriptor.frames);
 ok(p.receipt===receipt&&receipt===await sourceReceipt({source:descriptor,cores:p.cores,details:p.details,pages:p.pages,spatial:p.spatial}),'prepared source receipt mismatch');
 for(const c of p.cores){const d=p.details.find(d=>d.storageKey===c.storageKey);verifyDIdentity(c,d,descriptor);ok(await digest(d)===c.detailHash,'prepared detail mismatch');}
 ok(p.occurrence.hash===descriptor.hash&&p.occurrence.domain===descriptor.domain&&p.occurrence.rate===descriptor.rate&&p.occurrence.startFrame===0&&p.occurrence.endFrame===descriptor.frames,'prepared occurrence mismatch');
}
export async function planAppend(base,prepared,operationId){
 await validatePrepared(prepared);
 await validateManifest(base);
 const p=prepared, m=structuredClone(base);ok(typeof operationId==='string'&&operationId.length,'operationId');
 ok(!m.occurrences.some(o=>o.id===p.occurrence.id),'duplicate occurrence');
 ok(m.rulers[p.source.domain]===p.source.rulerHash,'ruler frozen mismatch');
 const ref=JSON.stringify([p.source.hash,p.source.domain]);
 const existing=m.sourceReceipts[ref];
 ok(existing===undefined||existing===p.receipt,'source observation identity conflict');
 if(!existing){m.sources.push(ref);if(!m.rawHashes.includes(p.source.hash))m.rawHashes.push(p.source.hash);m.sourceReceipts[ref]=p.receipt;m.coreKeys.push(...p.cores.map(x=>x.storageKey));m.pageIds.push(...p.pages.map(x=>x.id));m.spatialIds.push(...p.spatial.map(x=>x.id))}
 m.sources.sort();m.rawHashes.sort();m.coreKeys.sort();m.pageIds.sort();m.spatialIds.sort();m.occurrences.push(p.occurrence);
 ok(!m.operations.some(o=>o.id===operationId),'duplicate operation');m.operations.push({id:operationId,from:base.root});m.revision++;
 return {expected:{setId:base.setId,revision:base.revision,root:base.root},manifest:await sealManifest(m),rows:existing?null:p,operationId};
}
