// Separate exact M6 historical contract. v1 manifest/pack validators and
// stores stay untouched. v2 contains a verified v1-shaped base snapshot,
// never PCM, score, copied observations or a claimed historical renderer.
import {captureHistoricalWorld,resolveHistoricalWorld,verifyManifestToken,createHistoricalMemoryPack,emptyManifestRing,appendManifest,attachHistoricalPreview,verifiedHistoricalPreview} from './historical-world.mjs';
import {intentOf} from './scene-intent.mjs';
export const HISTORICAL_V2_VERSION='soundrium.historical-world.v2';
export const HISTORICAL_V2_PACK_VERSION='soundrium.historical-memory-pack.v2';
export const HISTORICAL_INTENT_SIGNATURE_VERSION='soundrium.historical-intent-signature.v2';
const LEGACY_INTENT_SIGNATURE_VERSION='soundrium.historical-intent-signature.v1';
export const HISTORICAL_V2_LIMITS=Object.freeze({snapshots:64,bytes:2*1024*1024,packBytes:2*1024*1024+4096});
const JOURNAL_VERSION='soundrium.world-revision.v1';
const finite=Number.isFinite,isCount=x=>Number.isSafeInteger(x)&&x>=0,sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const text=x=>typeof x==='string'&&x.length>0&&x.length<=1024;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const enc=x=>new TextEncoder().encode(x),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function need(ok,code){if(!ok)throw Object.assign(Error(code),{code});}
const keys=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(key=>own(o,key));
function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string'||finite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(plain(x)){
  const ks=Object.keys(x).sort();need(!ks.some(k=>['__proto__','constructor','prototype'].includes(k)),'unsafe-key');
  return '{'+ks.map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 }
 throw Object.assign(TypeError('noncanonical-history-value'),{code:'noncanonical-history-value'});
}
const clone=x=>JSON.parse(canonical(x)),same=(a,b)=>canonical(a)===canonical(b),bytes=x=>enc(canonical(x)).length;
async function digest(v){need(globalThis.crypto?.subtle,'hash-unavailable');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',enc(canonical(v))))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function binding(v){
 need(plain(v)&&v.version===JOURNAL_VERSION,'sidecar-binding-invalid');
 if(v.revision===null&&v.token===null){need(keys(v,['version','revision','token','reason'])&&v.reason==='not-recorded','sidecar-binding-invalid');return clone(v);}
 need(keys(v,['version','revision','token'])&&isCount(v.revision)&&sha(v.token),'sidecar-binding-invalid');
 return clone(v);
}
export function historicalSidecarBinding(journal=null){
 return journal===null?{version:JOURNAL_VERSION,revision:null,token:null,reason:'not-recorded'}:binding({version:journal.version,revision:journal.revision,token:journal.token});
}
const coord=n=>[n.x,n.y,n.z].every(finite)?[n.x,n.y,n.z]:null;
function signatureData(world){
 need(Array.isArray(world?.nodes)&&Array.isArray(world.edges)&&Array.isArray(world.allEdges),'intent-world-missing');
 const ids=new Set();
 // Preserve the producer's node/edge order: ordering may be significant to
 // deterministic renderer sampling. JSON keys alone are canonicalized.
 const nodes=world.nodes.map(n=>{
  need(plain(n)&&text(n.id)&&!ids.has(n.id)&&n.numericOnly!==true,'intent-node-invalid');ids.add(n.id);
  need(sha(n.sourceHash)&&isCount(n.startFrame)&&isCount(n.endFrame)&&n.endFrame>n.startFrame,'intent-source-invalid');
  const intent=intentOf(n);
  need(intent!==null,'intent-not-compiled');
  const available=n.valid===true&&!n.notComparable;
  need(!available||coord(n)!==null,'intent-coordinate-invalid');
  return {id:n.id,sourceHash:n.sourceHash,span:[n.startFrame,n.endFrame],scaleMs:n.scaleMs??1000,domain:n.comparisonDomain??null,valid:n.valid===true,notComparable:!!n.notComparable,visualUnsupported:!!n.visualUnsupported,zone:n.zone??null,coordinate:coord(n),displayClamped:n.displayClamped===true,intent,structureVisual:n.structureVisual??null};
 });
 // Graph identity includes the authoritative allEdges as well as the
 // visible edge list. A matching intent but changed graph is not exact.
 // W6's renderer reads the detached macro plan directly for terrain
 // character and group labels. Signing only node intent would miss changes
 // to byMemberId while a stale per-node projection remained unchanged.
 const m=world.m6MacroPlan;
 let macroPlan=null;
 if(m!=null){
   need(plain(m)&&text(m.version)&&Array.isArray(m.regionalIntents)&&Array.isArray(m.arrangementIntents)&&m.byMemberId instanceof Map&&m.acousticGroupIdById instanceof Map,'intent-macro-plan-invalid');
   const byMemberId=[...m.byMemberId],acousticGroupIdById=[...m.acousticGroupIdById];
   need(byMemberId.every(([id,v])=>text(id)&&ids.has(id)&&plain(v))&&acousticGroupIdById.every(([id,v])=>text(id)&&(v===null||text(v))),'intent-macro-plan-invalid');
   macroPlan={version:m.version,regionalIntents:m.regionalIntents,arrangementIntents:m.arrangementIntents,byMemberId,acousticGroupIdById};
 }
 return {version:HISTORICAL_INTENT_SIGNATURE_VERSION,nodes,edges:world.edges,allEdges:world.allEdges,macroPlan};
}
export async function historicalIntentSignature(world){
 const data=signatureData(world);
 return {version:HISTORICAL_INTENT_SIGNATURE_VERSION,sha256:await digest(data),nodeCount:data.nodes.length};
}
function sourceBinding(world,base,assets){
 // Exact source row provenance and full visible coverage, not only hash
 // membership. Parentless short rows are the only independent short world.
 need(Array.isArray(world?.nodes)&&Array.isArray(world?.edges)&&Array.isArray(world?.allEdges)&&Array.isArray(assets),'intent-world-missing');
 const hidden=new Set(base.display.hiddenSourceHashes),all=new Map(),visible=[];
 for(const a of assets){
  const rows=base.display.worldScale===1000?a.analysis.fragments:
    (a.analysis.shortLedger?.scales?.[base.display.worldScale]?.observations??[]).filter(r=>Array.isArray(r.parents)&&r.parents.length===0);
  for(const r of rows){
   need(text(r.id)&&!all.has(r.id)&&isCount(r.startFrame)&&isCount(r.endFrame)&&r.endFrame>r.startFrame,'intent-source-invalid');
   all.set(r.id,{sourceHash:a.hash,startFrame:r.startFrame,endFrame:r.endFrame});
   if(!hidden.has(a.hash))visible.push(r.id);
  }
 }
 need(same(world.nodes.map(n=>n.id),visible)&&world.nodes.every(n=>{const r=all.get(n.id);return r?.sourceHash===n.sourceHash&&r.startFrame===n.startFrame&&r.endFrame===n.endFrame;}),'intent-source-order-mismatch');
 const visibleSet=new Set(visible);
 need(world.allEdges.every(e=>all.has(e.a)&&all.has(e.b))&&world.edges.every(e=>visibleSet.has(e.a)&&visibleSet.has(e.b)),'intent-edge-source-invalid');
}
async function validateBase(base){
 need(plain(base)&&await verifyManifestToken(base),'manifest-damaged');
 // Reuse the old strict shape/limits/optional PNG validator exactly,
 // without exporting or touching its persisted ring.
 await createHistoricalMemoryPack(appendManifest(emptyManifestRing(),base));
}
async function verifyManifest(m){
 need(keys(m,['version','base','transformVersion','sidecarBinding','intentSignature','manifestToken'])&&m.version===HISTORICAL_V2_VERSION&&sha(m.manifestToken)&&text(m.transformVersion),'manifest-v2-shape');
 const s=m.intentSignature;
 need(keys(s,['version','sha256','nodeCount'])&&[HISTORICAL_INTENT_SIGNATURE_VERSION,LEGACY_INTENT_SIGNATURE_VERSION].includes(s.version)&&sha(s.sha256)&&isCount(s.nodeCount),'manifest-intent-signature');
 binding(m.sidecarBinding);
 const {manifestToken,...body}=m;
 need(bytes(m)<=HISTORICAL_V2_LIMITS.bytes&&await digest(body)===manifestToken,'manifest-damaged');
 await validateBase(m.base);
 return clone(m);
}
export async function verifyHistoricalManifestV2(m){try{await verifyManifest(m);return true}catch{return false}}
export async function captureHistoricalWorldV2({meta,assets,verifiedSourceOrder,implementationToken,transformVersion,sidecarBinding,world}){
 need(text(transformVersion),'transform-version-unidentified');
 const b=binding(sidecarBinding);
 const base=await captureHistoricalWorld({meta,assets,verifiedSourceOrder,implementationToken});
 sourceBinding(world,base,assets);
 const intentSignature=await historicalIntentSignature(world),body={version:HISTORICAL_V2_VERSION,base,transformVersion,sidecarBinding:b,intentSignature};
 return verifyManifest({...body,manifestToken:await digest(body)});
}
// Context carries only a verified, actually available implementation and
// exact sidecar revision, not arbitrary requested historical version labels.
// Unknown/missing/foreign revision never falls back to present-day rules.
export async function resolveHistoricalWorldV2(manifest,context={}){
 try{
  need((context.historicalOrigin??'local')==='local','transferred-revision-axis');
  const m=await verifyManifest(manifest);
  need(sha(context.implementationToken)&&context.implementationToken===m.base.implementationToken,'implementation-not-available');
  need(text(context.transformVersion)&&context.transformVersion===m.transformVersion,'transform-version-unavailable');
  need(m.intentSignature.version===HISTORICAL_INTENT_SIGNATURE_VERSION,'intent-signature-version-unavailable');
  let b;try{b=binding(context.sidecarBinding)}catch{need(false,'sidecar-revision-unavailable');}
  need(same(b,m.sidecarBinding),'sidecar-revision-unavailable');
  const plan=await resolveHistoricalWorld(m.base,context);
  if(!plan.ok)return plan;
  // Counts are explicitly stored and must match the signed source analyses.
  for(let i=0;i<plan.assets.length;i++){
   const a=plan.assets[i].analysis,e=m.base.sources[i];
   need(e.oneSecondCount===a.fragments.length,'historical-analysis-changed');
   for(const ms of [50,250]){const x=a.shortLedger?.scales?.[ms]?.observations;need(e.shortCounts?.[ms]===(Array.isArray(x)?x.length:null),'historical-analysis-changed');}
  }
  return {...plan,transformVersion:m.transformVersion,sidecarBinding:clone(m.sidecarBinding),intentSignature:clone(m.intentSignature)};
 }catch(e){return {ok:false,reason:e.code??'invalid-manifest'};}
}
export async function reconstructHistoricalWorldV2(manifest,context,compile){
 const plan=await resolveHistoricalWorldV2(manifest,context);if(!plan.ok)return plan;
 try{
  need(typeof compile==='function','implementation-not-available');
  const built=await compile(clone(plan));
  need(plain(built)&&own(built,'world')&&same(built.calibrationByDomain,plan.display.calibrationByDomain)&&same(built.shortCalibrationByScale,plan.display.shortCalibrationByScale),'reconstruction-calibration-drift');
  sourceBinding(built.world,manifest.base,plan.assets);
  need(same(await historicalIntentSignature(built.world),plan.intentSignature),'reconstruction-intent-drift');
  return {ok:true,readOnly:true,revision:plan.revision,display:plan.display,world:built.world,transformVersion:plan.transformVersion,sidecarBinding:plan.sidecarBinding,intentSignature:plan.intentSignature};
 }catch(e){return {ok:false,reason:e.code??'reconstruction-failed'};}
}
export async function attachHistoricalPreviewV2(manifest,png){
 const m=await verifyManifest(manifest),{manifestToken,...body}=m;
 const next={...body,base:await attachHistoricalPreview(m.base,png)};
 return verifyManifest({...next,manifestToken:await digest(next)});
}
export async function verifiedHistoricalPreviewV2(manifest){
 try{const m=await verifyManifest(manifest);return verifiedHistoricalPreview(m.base)}catch(e){return {ok:false,reason:e.code??'invalid-manifest'};}
}
// Independent ring: no migration or overwrite of v1 ring. The persisted
// revision axis and bounded omission watermark remain explicit.
export function emptyHistoricalRingV2(){return {version:HISTORICAL_V2_VERSION,manifests:[],omitted:{count:0,throughRevision:null,throughSidecarRevision:null}}}
const prefix=(a,b)=>a.length<=b.length&&a.every((x,i)=>x===b[i]);
const axis=m=>[m.base.revision,m.sidecarBinding.revision??-1];
const later=(a,b)=>a[0]>b[0]||a[0]===b[0]&&a[1]>b[1];
export async function validateHistoricalRingV2(ring){
 need(keys(ring,['version','manifests','omitted'])&&ring.version===HISTORICAL_V2_VERSION&&Array.isArray(ring.manifests)&&ring.manifests.length<=HISTORICAL_V2_LIMITS.snapshots&&bytes(ring)<=HISTORICAL_V2_LIMITS.bytes,'invalid-sidecar');
 const o=ring.omitted;need(keys(o,['count','throughRevision','throughSidecarRevision'])&&isCount(o.count)&&(o.count===0?o.throughRevision===null&&o.throughSidecarRevision===null:isCount(o.throughRevision)&&(o.throughSidecarRevision===null||isCount(o.throughSidecarRevision))),'invalid-sidecar');
 let revision=[o.throughRevision??-1,o.throughSidecarRevision??-1],order=[];
 for(const m of ring.manifests){await verifyManifest(m);need(later(axis(m),revision)&&prefix(order,m.base.sourceOrder),'invalid-sidecar');revision=axis(m);order=m.base.sourceOrder;}
 return clone(ring);
}
export async function appendHistoricalManifestV2(ring,manifest,{snapshots=HISTORICAL_V2_LIMITS.snapshots,byteLimit=HISTORICAL_V2_LIMITS.bytes}={}){
 const next=await validateHistoricalRingV2(ring),m=await verifyManifest(manifest);
 need(isCount(snapshots)&&snapshots>0&&snapshots<=HISTORICAL_V2_LIMITS.snapshots&&isCount(byteLimit)&&byteLimit>=1024&&byteLimit<=HISTORICAL_V2_LIMITS.bytes,'invalid-limit');
 const last=next.manifests.at(-1);
 if(last?.manifestToken===m.manifestToken)return next; // exact idempotent retry
 need(later(axis(m),last?axis(last):[next.omitted.throughRevision??-1,next.omitted.throughSidecarRevision??-1])&&(!last||prefix(last.base.sourceOrder,m.base.sourceOrder)),'revision-not-ascending');
 next.manifests.push(m);
 while(next.manifests.length>snapshots||bytes(next)>byteLimit){const dropped=next.manifests.shift();need(dropped&&dropped!==m,'snapshot-too-large');next.omitted.count++;next.omitted.throughRevision=dropped.base.revision;next.omitted.throughSidecarRevision=dropped.sidecarBinding.revision;}
 return validateHistoricalRingV2(next);
}
export async function createHistoricalPackV2(ring){
 const accepted=await validateHistoricalRingV2(ring);need(accepted.manifests.length>0,'empty-pack');
 const body={version:HISTORICAL_V2_PACK_VERSION,exportedAt:new Date().toISOString(),ring:accepted};
 return {...body,packToken:await digest(body)};
}
export function parseHistoricalPackV2(text){
 need(typeof text==='string'&&enc(text).length<=HISTORICAL_V2_LIMITS.packBytes,'pack-size');
 try{return JSON.parse(text)}catch{need(false,'pack-format');}
}
export async function verifyHistoricalPackV2(pack){
 need(keys(pack,['version','exportedAt','ring','packToken'])&&pack.version===HISTORICAL_V2_PACK_VERSION&&finite(Date.parse(pack.exportedAt))&&sha(pack.packToken),'pack-format');
 const {packToken,...body}=pack;
 need(bytes(pack)<=HISTORICAL_V2_LIMITS.packBytes&&await digest(body)===packToken,'pack-damaged');
 const ring=await validateHistoricalRingV2(pack.ring);need(ring.manifests.length>0,'empty-pack');
 // A portable pack remains foreign revision axis; never supplies authority
 // to reconstruct through a current implementation.
 return {pack:clone(pack),reconstructAllowed:false};
}
