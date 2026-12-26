// Candidate: independent read-only manifests. Never carries audio, never writes core data.
export const VERSION='soundrium.historical-world.v1';
export const LIMITS=Object.freeze({snapshots:64,bytes:2*1024*1024});
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const uniq=x=>Array.isArray(x)&&new Set(x).size===x.length;
const prefix=(a,b)=>a.length<=b.length&&a.every((x,i)=>x===b[i]);
const encode=x=>new TextEncoder().encode(x);
function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string')return JSON.stringify(x);
 if(typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(obj(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x)))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 throw new TypeError('Non-JSON manifest input');
}
const copy=x=>JSON.parse(canonical(x));
const equal=(a,b)=>canonical(a)===canonical(b);
function demand(ok,code){if(!ok)throw Object.assign(new Error(code),{code});}
async function digest(x){demand(globalThis.crypto?.subtle,'hash-unavailable');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode(canonical(x)))),x=>x.toString(16).padStart(2,'0')).join('');}
const metaKeys=['calibrationByDomain','shortCalibrationByScale','worldScale','view','style','lens','sphereMode','appearanceVersion','projectionVersion','hiddenSourceHashes'];
function validateMeta(m,order){
 demand(obj(m)&&metaKeys.every(k=>own(m,k)),'display-or-calibration-missing');
 demand(obj(m.calibrationByDomain)&&obj(m.shortCalibrationByScale)&&obj(m.shortCalibrationByScale[50])&&obj(m.shortCalibrationByScale[250]),'calibration-missing');
 demand([50,250,1000].includes(m.worldScale),'unsupported-scale');
 demand(['view','style','lens','sphereMode','appearanceVersion','projectionVersion'].every(k=>typeof m[k]==='string'&&m[k].length),'display-or-calibration-missing');
 demand(uniq(m.hiddenSourceHashes)&&m.hiddenSourceHashes.every(h=>order.includes(h)),'invalid-visibility');
 return copy(Object.fromEntries(metaKeys.map(k=>[k,m[k]])));
}
function index(assets){demand(Array.isArray(assets)&&uniq(assets.map(a=>a.hash))&&assets.every(a=>sha(a.hash)),'invalid-source-order');return new Map(assets.map(a=>[a.hash,a]));}
// Only persisted, confirmed source analysis. verifiedSourceOrder is supplied by the host's verified core reader, not this manifest.
export async function captureHistoricalWorld({meta,assets,verifiedSourceOrder,implementationToken}){
 demand(Number.isSafeInteger(meta?.revision)&&meta.revision>=0,'invalid-revision');
 demand(sha(implementationToken),'implementation-unidentified');
 const map=index(assets),order=meta.assetOrder;
 demand(uniq(order)&&order.every(sha)&&equal(order,[...map.keys()])&&equal(order,verifiedSourceOrder),'unverified-source-order');
 const display=validateMeta(meta,order),sources=[];
 for(const h of order){const a=map.get(h);demand(obj(a.analysis)&&Array.isArray(a.analysis.fragments)&&typeof a.name==='string','analysis-missing');sources.push({hash:h,name:a.name,analysisToken:await digest(a.analysis),oneSecondCount:a.analysis.fragments.length,shortCounts:Object.fromEntries([50,250].map(ms=>[ms,Array.isArray(a.analysis.shortLedger?.scales?.[ms]?.observations)?a.analysis.shortLedger.scales[ms].observations.length:null]))});}
 const body={version:VERSION,revision:meta.revision,sourceOrder:order.slice(),sources,display,implementationToken,scope:'persisted-base-world',createdAt:new Date().toISOString()};
 return {...body,manifestToken:await digest(body)};
}
export async function resolveHistoricalWorld(manifest,{currentMeta,currentAssets,verifiedSourceOrder,implementationToken,historicalOrigin='local'}){
 try{
  demand(historicalOrigin==='local','transferred-revision-axis');
  demand(manifest?.version===VERSION,'legacy-numeric-only');
  const {manifestToken,...body}=manifest;demand(sha(manifestToken)&&await digest(body)===manifestToken,'manifest-damaged');
  demand(manifest.scope==='persisted-base-world'&&manifest.implementationToken===implementationToken&&sha(implementationToken),'implementation-not-available');
  demand(Number.isSafeInteger(manifest.revision)&&manifest.revision>=0&&manifest.revision<=currentMeta?.revision,'invalid-revision');
  const order=manifest.sourceOrder,map=index(currentAssets);
  demand(uniq(order)&&order.every(sha)&&equal(currentMeta.assetOrder,[...map.keys()])&&equal(currentMeta.assetOrder,verifiedSourceOrder)&&prefix(order,currentMeta.assetOrder),'historical-sources-missing-or-reordered');
  demand(Array.isArray(manifest.sources)&&equal(manifest.sources.map(s=>s.hash),order),'manifest-damaged');
  const display=validateMeta(manifest.display,order),assets=[];
  for(const entry of manifest.sources){const a=map.get(entry.hash);demand(obj(a?.analysis)&&Array.isArray(a.analysis.fragments),'analysis-missing');demand(a.name===entry.name&&await digest(a.analysis)===entry.analysisToken,'historical-analysis-changed');assets.push({hash:a.hash,name:a.name,analysis:copy(a.analysis)});}
  return {ok:true,revision:manifest.revision,display,assets,scope:manifest.scope,readOnly:true};
 }catch(e){return {ok:false,reason:e.code??'invalid-manifest'};}
}
// Build candidate using supplied matching implementation only. Reject any implicit ruler fit.
export async function reconstructHistoricalWorld(manifest,context,compile){
 const plan=await resolveHistoricalWorld(manifest,context);if(!plan.ok)return plan;
 try{const built=await compile(copy(plan));demand(obj(built)&&own(built,'world')&&equal(built.calibrationByDomain,plan.display.calibrationByDomain)&&equal(built.shortCalibrationByScale,plan.display.shortCalibrationByScale),'reconstruction-calibration-drift');return {ok:true,readOnly:true,revision:plan.revision,display:plan.display,world:built.world};}catch(e){return {ok:false,reason:e.code??'reconstruction-failed'};}
}
// Separate manifest ring: evictions never affect core assets/legacy numeric history.
export function appendManifest(ring,manifest,{snapshots=LIMITS.snapshots,bytes=LIMITS.bytes}={}){
 demand(obj(ring)&&ring.version===VERSION&&Array.isArray(ring.manifests)&&Number.isSafeInteger(ring.omitted)&&ring.omitted>=0,'invalid-sidecar');
 demand(manifest?.version===VERSION&&Number.isSafeInteger(manifest.revision)&&sha(manifest.manifestToken),'invalid-manifest');
 demand(Number.isSafeInteger(snapshots)&&snapshots>0&&Number.isSafeInteger(bytes)&&bytes>0,'invalid-limit');
 const next=copy(ring);demand(!next.manifests.length||manifest.revision>next.manifests.at(-1).revision,'revision-not-ascending');next.manifests.push(copy(manifest));
 while(next.manifests.length>snapshots||encode(canonical(next)).length>bytes){if(!next.manifests.length)throw Error('Manifest ring limit');next.manifests.shift();next.omitted++;}
 return next;
}
export const emptyManifestRing=()=>({version:VERSION,manifests:[],omitted:0});

export async function verifyManifestToken(manifest){
 try{const {manifestToken,...body}=manifest;return body.version===VERSION&&sha(manifestToken)&&await digest(body)===manifestToken;}catch{return false;}
}
export async function validateManifestRing(ring){
 demand(obj(ring)&&ring.version===VERSION&&Array.isArray(ring.manifests)&&Number.isSafeInteger(ring.omitted)&&ring.omitted>=0&&ring.manifests.length<=LIMITS.snapshots&&encode(canonical(ring)).length<=LIMITS.bytes,'invalid-sidecar');
 let r=-1;for(const m of ring.manifests){demand(Number.isSafeInteger(m.revision)&&m.revision>r&&await verifyManifestToken(m),'invalid-sidecar');r=m.revision;}
 return copy(ring);
}
export function sameManifestRing(a,b){try{return equal(a,b)}catch{return false}}
// Optional v1 extension. Stored static canvas capture, not a regenerated world.
// The byte cap and dimensions bound decoding and make ring budget predictable.
export const PREVIEW_LIMITS=Object.freeze({bytes:160*1024,width:960,height:960});
function inspectPng(bytes){
 demand(bytes instanceof Uint8Array&&bytes.length>=33&&bytes.length<=PREVIEW_LIMITS.bytes,'preview-size');
 demand([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((b,i)=>bytes[i]===b),'preview-png');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=v.getUint32(16),height=v.getUint32(20);
 demand(width>0&&height>0&&width<=PREVIEW_LIMITS.width&&height<=PREVIEW_LIMITS.height,'preview-dimensions');
 return {width,height};
}
async function byteDigest(bytes){demand(globalThis.crypto?.subtle,'hash-unavailable');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
function encodeB64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
function decodeB64(s){
 demand(typeof s==='string'&&s.length<=Math.ceil(PREVIEW_LIMITS.bytes/3)*4&&s.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(s),'preview-base64');
 const bytes=Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));demand(encodeB64(bytes)===s,'preview-base64');return bytes;
}
export async function attachHistoricalPreview(manifest,bytes){
 demand(await verifyManifestToken(manifest)&&!own(manifest,'preview'),'manifest-damaged');
 const {width,height}=inspectPng(bytes),{manifestToken,...body}=manifest;
 const preview={kind:'saved-static-base-world-png.v1',mime:'image/png',width,height,bytes:bytes.length,sha256:await byteDigest(bytes),data:encodeB64(bytes)};
 const next={...body,preview};return {...next,manifestToken:await digest(next)};
}
export async function verifiedHistoricalPreview(manifest){
 try{
  demand(await verifyManifestToken(manifest),'manifest-damaged');
  const p=manifest.preview;if(!p)return {ok:false,reason:'no-saved-preview'};
  demand(p.kind==='saved-static-base-world-png.v1'&&p.mime==='image/png'&&sha(p.sha256),'preview-format');
  const bytes=decodeB64(p.data),{width,height}=inspectPng(bytes);
  demand(p.width===width&&p.height===height&&p.bytes===bytes.length&&p.sha256===await byteDigest(bytes),'preview-damaged');
  return {ok:true,bytes,width,height};
 }catch(e){return {ok:false,reason:e.code??'preview-damaged'};}
}

// Explicit portable memory pack. Origin revision numbers are preserved verbatim,
// even after core restoration gives the receiver a separate local CAS revision.
export const PACK_VERSION='soundrium.historical-memory-pack.v1';
const exactKeys=(o,keys)=>obj(o)&&equal(Object.keys(o).sort(),keys.slice().sort());
const count=x=>Number.isSafeInteger(x)&&x>=0;
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
function checkFullPng(bytes){
 const dims=inspectPng(bytes),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let pos=8,header=false,data=false,ended=false,afterData=false,plte=false,color=null;
 while(pos+12<=bytes.length){
  const n=v.getUint32(pos),end=pos+12+n;demand(end<=bytes.length&&!ended,'preview-png-structure');
  const t=String.fromCharCode(...bytes.slice(pos+4,pos+8));demand(/^[A-Za-z]{4}$/.test(t)&&t[2]===t[2].toUpperCase(),'preview-png-structure');
  demand(crc32(bytes.subarray(pos+4,pos+8+n))===v.getUint32(pos+8+n),'preview-png-crc');
  if(!header){demand(t==='IHDR'&&n===13,'preview-png-structure');header=true;const depth=bytes[pos+16];color=bytes[pos+17];const allowed={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};demand(allowed[color]?.includes(depth)&&bytes[pos+18]===0&&bytes[pos+19]===0&&[0,1].includes(bytes[pos+20]),'preview-png-structure');}
  else if(t==='IHDR')throw Object.assign(Error('preview-png-structure'),{code:'preview-png-structure'});
  else if(t==='PLTE'){demand(!data&&!plte&&n>0&&n%3===0&&n<=768&&![0,4].includes(color),'preview-png-structure');plte=true;}
  else if(t==='IDAT'){demand(!afterData&&(color!==3||plte),'preview-png-structure');data=true;}
  else if(t==='IEND'){demand(data&&n===0&&end===bytes.length,'preview-png-structure');ended=true;}
  else {demand(t[0]===t[0].toLowerCase(),'preview-png-structure');if(data)afterData=true;}
  pos=end;
 }
 demand(ended&&pos===bytes.length,'preview-png-structure');return dims;
}
function strictManifestShape(m){
 demand(exactKeys(m,['version','revision','sourceOrder','sources','display','implementationToken','scope','createdAt','manifestToken',...(own(m,'preview')?['preview']:[])]),'manifest-shape');
 demand(m.version===VERSION&&m.scope==='persisted-base-world'&&count(m.revision)&&sha(m.implementationToken)&&sha(m.manifestToken)&&typeof m.createdAt==='string'&&Number.isFinite(Date.parse(m.createdAt)),'manifest-shape');
 demand(uniq(m.sourceOrder)&&m.sourceOrder.length<=360&&m.sourceOrder.every(sha)&&Array.isArray(m.sources)&&equal(m.sources.map(s=>s.hash),m.sourceOrder),'manifest-source-order');
 demand(exactKeys(m.display,metaKeys),'manifest-display-shape');validateMeta(m.display,m.sourceOrder);
 for(const s of m.sources){
  const keys=['hash','name','analysisToken',...(own(s,'oneSecondCount')?['oneSecondCount']:[]),...(own(s,'shortCounts')?['shortCounts']:[])];
  demand(exactKeys(s,keys)&&sha(s.hash)&&typeof s.name==='string'&&s.name.length>0&&s.name.length<=1024&&sha(s.analysisToken),'manifest-source');
  if(own(s,'oneSecondCount'))demand(count(s.oneSecondCount),'manifest-source');
  if(own(s,'shortCounts'))demand(exactKeys(s.shortCounts,['50','250'])&&Object.values(s.shortCounts).every(x=>x===null||count(x)),'manifest-source');
 }
 if(own(m,'preview'))demand(exactKeys(m.preview,['kind','mime','width','height','bytes','sha256','data']),'preview-format');
}
export async function createHistoricalMemoryPack(ring){
 ring=await validateManifestRing(ring);demand(ring.manifests.length>0,'empty-pack');
 demand(exactKeys(ring,['version','manifests','omitted']),'invalid-sidecar');
 for(const m of ring.manifests){strictManifestShape(m);if(own(m,'preview')){const p=await verifiedHistoricalPreview(m);demand(p.ok,p.reason??'preview-damaged');checkFullPng(p.bytes);}}
 const body={version:PACK_VERSION,exportedAt:new Date().toISOString(),ring};
 return {...body,packToken:await digest(body)};
}
export async function verifyHistoricalPackStructure(pack){
 demand(exactKeys(pack,['version','exportedAt','ring','packToken'])&&pack.version===PACK_VERSION&&sha(pack.packToken)&&Number.isFinite(Date.parse(pack.exportedAt)),'pack-format');
 const {packToken,...body}=pack;demand(await digest(body)===packToken,'pack-damaged');
 const ring=await validateManifestRing(pack.ring);
 demand(exactKeys(ring,['version','manifests','omitted'])&&ring.manifests.length>0,'empty-pack');
 let last=[];for(const m of ring.manifests){strictManifestShape(m);demand(prefix(last,m.sourceOrder),'manifest-source-order');last=m.sourceOrder;if(own(m,'preview')){const p=await verifiedHistoricalPreview(m);demand(p.ok,p.reason??'preview-damaged');checkFullPng(p.bytes);}}
 return copy(pack);
}
// The verified host must supply authoritative source list from loadProject(), not from the pack.
// validateMetadata is the existing production calibration/schema validator. No fake revision remapping.
export async function previewHistoricalPack(pack,{currentMeta,currentAssets,verifiedSourceOrder,validateMetadata}){
 const accepted=await verifyHistoricalPackStructure(pack),map=index(currentAssets),order=currentMeta?.assetOrder;
 demand(Array.isArray(order)&&equal(order,[...map.keys()])&&equal(order,verifiedSourceOrder)&&count(currentMeta.revision),'unverified-source-order');
 demand(typeof validateMetadata==='function','metadata-validator-unavailable');
 const digests=new Map();
 for(const m of accepted.ring.manifests){
  demand(prefix(m.sourceOrder,order),'historical-sources-missing-or-reordered');
  const assets=[];
  for(const s of m.sources){const a=map.get(s.hash);demand(obj(a?.analysis)&&Array.isArray(a.analysis.fragments)&&a.name===s.name,'historical-analysis-changed');
   if(!digests.has(a.hash))digests.set(a.hash,await digest(a.analysis));
   demand(digests.get(a.hash)===s.analysisToken,'historical-analysis-changed');
   if(own(s,'oneSecondCount'))demand(s.oneSecondCount===a.analysis.fragments.length,'historical-analysis-changed');
   if(own(s,'shortCounts'))for(const ms of [50,250]){const r=a.analysis.shortLedger?.scales?.[ms]?.observations;demand(s.shortCounts[ms]===(Array.isArray(r)?r.length:null),'historical-analysis-changed');}
   assets.push({hash:a.hash,name:a.name,analysis:copy(a.analysis)});
  }
  // Validate historical exact calibration and saved display against exactly the historical rows; no PCM or score copied into pack.
  try{validateMetadata({...copy(m.display),version:'soundrium-ledger-v1',revision:m.revision,assetOrder:m.sourceOrder.slice(),score:[]},assets);}catch{throw Object.assign(Error('historical-metadata-invalid'),{code:'historical-metadata-invalid'});}
 }
 return {pack:accepted,localRevision:currentMeta.revision,localSourceOrder:order.slice(),count:accepted.ring.manifests.length,originalRevisions:accepted.ring.manifests.map(m=>m.revision),reconstructAllowed:false};
}
export const PACK_LIMIT_BYTES=LIMITS.bytes+4096;
export function parseHistoricalPack(text){
 demand(typeof text==='string'&&encode(text).length<=PACK_LIMIT_BYTES,'pack-size');
 try{return JSON.parse(text)}catch{throw Object.assign(Error('pack-format'),{code:'pack-format'});}
}
export function localMemoryBudget(localRing,archivePack=null){
 const a=archivePack?.ring;return {snapshots:LIMITS.snapshots-(a?.manifests?.length??0),bytes:LIMITS.bytes-(a?encode(canonical(a)).length:0)};
}
