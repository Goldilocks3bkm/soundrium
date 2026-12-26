// Independent immutable verification index, NOT a replacement for core/backup.
// No storage writes, no audio creation, no raw source duplication.
import {encodeExact,decodeExact,equalExact,MAX_RECORD_BYTES} from './exact-value.mjs';
import {compileLayeredWorld} from './layered-world.mjs';
import {compileShortWorld} from './short-world.mjs';
import {multiscaleDistance} from './multiscale-analysis.mjs';
import {shortRows} from './short-ledger.mjs';
import {validateWorldSnapshot,readWorldBackup} from './world-backup.mjs';
import {MAX_PROJECT_ASSETS,MAX_PROJECT_AUDIO_BYTES,MAX_PROJECT_FRAGMENTS,MAX_PROJECT_METADATA_BYTES} from './source-limits.mjs';
export const INDEX_VERSION='soundrium.paged-verification-index.v1';
export const PAGE_BYTES=512*1024,MAX_INDEX_BYTES=64*1024*1024,MAX_ROOT_BYTES=512*1024;
const HASH=/^[a-f0-9]{64}$/,finite=Number.isFinite,int=Number.isSafeInteger,enc=new TextEncoder(),lenses=['coarse','detail'],scales=[1000,50,250];
const need=(v,m='Invalid paged verification index')=>{if(!v)throw Error(m)};
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const checkAbort=s=>{if(s?.aborted)throw Object.assign(Error('Index operation cancelled'),{name:'AbortError'})};
const freeze=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}return x};
const canon=x=>JSON.stringify(x); // root is bounded integer/string-only schema, fixed field order
const rowKey=id=>'row/'+id,sourceKey=h=>'source/'+h;
function rootProb(n,lens){if(n.valid===false||n.notComparable===true)return null;const p=n[lens];if(!Array.isArray(p)||p.length!==(lens==='coarse'?8:32)||p.some(x=>!finite(x)||x<0))return null;const max=Math.max(...p);if(max===0)return null;const b=p.map(v=>v/max),sum=b.reduce((x,y)=>x+y,0);return b.map(v=>Math.sqrt(v/sum))}
const distance=(a,b)=>Math.sqrt(a.reduce((s,x,i)=>s+(x-b[i])**2,0)/2);
function projection(n,calibrationStable,tau,lens){return {root:rootProb(n,lens),xyz:calibrationStable&&!n.notComparable?[n.x,n.y,n.z]:null,clamped:calibrationStable&&!n.notComparable?n.displayClamped:null,threshold:calibrationStable?tau:null,projectionAvailable:calibrationStable&&!n.notComparable}}
function sameCal(a,b){return equalExact(a,b)}
function derive(snapshot){
 const {assets,meta}=snapshot,parents=assets.flatMap(a=>a.analysis.fragments.map(f=>({...f,sourceHash:a.hash,sourceName:a.name,numericOnly:false}))),grains=assets.flatMap(a=>shortRows(a.analysis).map(r=>({...r,sourceHash:a.hash,sourceName:a.name,shortOnly:true,rmsDb:r.level?.rmsDb??null,notComparable:!r.texture?.valid})));
 const derived=new Map();
 for(const ms of scales)for(const lens of lenses){
  let world,stable;
  if(ms===1000){const c=compileLayeredWorld(parents,{lens,calibrationByDomain:meta.calibrationByDomain,hiddenSourceHashes:[],seed:177});world=c.world;stable=sameCal(c.calibrationByDomain,meta.calibrationByDomain);need(stable,'Saved primary calibration drift')}
  else{const cal=meta.shortCalibrationByScale??{50:{},250:{}},r=compileShortWorld(grains,{scaleMs:ms,lens,calibrationByScale:cal,hiddenSourceHashes:[],compileLayeredWorld,multiscaleDistance,seed:177});world=r.world;stable=sameCal(r.calibrationByScale,cal)}
  for(const n of world.nodes){const d=derived.get(n.id)??{scale:ms,comparisonDomain:n.comparisonDomain,coarse:null,detail:null};need(d.scale===ms&&d.comparisonDomain===n.comparisonDomain,'Mixed scale or comparison domain');
   const dc=world.stats.domains.find(x=>x.domain===n.comparisonDomain);
   d[lens]=projection(n,stable,dc?.calibration?.threshold??null,lens);derived.set(n.id,d);}
 }
 return derived;
}
async function build(snapshot,scope,{signal,onProgress}={}){
 checkAbort(signal);const {assets,meta}=snapshot;
 need(assets.length>0&&assets.length<=MAX_PROJECT_ASSETS&&Array.isArray(meta.assetOrder)&&meta.assetOrder.length===assets.length&&meta.assetOrder.every((h,i)=>h===assets[i].hash&&HASH.test(h))&&new Set(meta.assetOrder).size===assets.length&&int(meta.revision)&&meta.revision>=1);
 need(assets.reduce((s,a)=>s+a.analysis.fragments.length,0)<=MAX_PROJECT_FRAGMENTS);
 let rawBytes=0,metaBytes=enc.encode(JSON.stringify(meta)).length;
 for(const a of assets){const length=a.file instanceof Blob?a.file.size:a.byteLength;need(int(length)&&length>0&&length<=100*1024*1024&&a.analysis.hash===a.hash);rawBytes+=length;metaBytes+=enc.encode(JSON.stringify({hash:a.hash,name:a.name,byteLength:length,analysis:a.analysis,...(a.provenance===undefined?{}:{provenance:a.provenance})})).length;}
 need(rawBytes<=MAX_PROJECT_AUDIO_BYTES&&metaBytes<=MAX_PROJECT_METADATA_BYTES);
 const derived=derive(snapshot),pages=[],descriptors=[],entries=[],keys=new Set();let page=new Uint8Array(PAGE_BYTES),fill=0,offset=0;
 async function flush(){if(!fill)return;checkAbort(signal);const bytes=page.slice(0,fill),i=pages.length;pages.push(bytes);descriptors.push({i,length:bytes.length,digest:await digest(bytes)});page=new Uint8Array(PAGE_BYTES);fill=0;onProgress?.({pages:pages.length,bytes:offset});checkAbort(signal)}
 async function record(key,value){need(typeof key==='string'&&key.length<=512&&!keys.has(key),'Duplicate observation record');keys.add(key);const bytes=encodeExact(value);need(offset+bytes.length<=MAX_INDEX_BYTES,'Paged index budget exceeded');entries.push({key,offset,length:bytes.length});
  for(let i=0;i<bytes.length;){checkAbort(signal);const n=Math.min(bytes.length-i,PAGE_BYTES-fill);page.set(bytes.subarray(i,i+n),fill);i+=n;fill+=n;offset+=n;if(fill===PAGE_BYTES)await flush()}
 }
 await record('meta',meta);
 let pointCounts={1000:0,50:0,250:0,residual:0};
 for(const a of assets){const analysis=a.analysis,base={...analysis,fragments:[]},items=[];
  for(const row of analysis.fragments)items.push({row,scale:1000});
  if(analysis.shortLedger!==undefined){const l=analysis.shortLedger;base.shortLedger={...l,scales:{...l.scales},residual:null};for(const ms of [50,250]){const s=l.scales[ms];base.shortLedger.scales[ms]={...s,observations:[]};for(const row of s.observations)items.push({row,scale:ms})}if(l.residual!==null&&l.residual!==undefined)items.push({row:l.residual,scale:null});}
  const {file,analysis:discard,...rest}=a,header={...rest,byteLength:file instanceof Blob?file.size:a.byteLength,analysisBase:base,rows:items.map(x=>({id:x.row.id,scale:x.scale}))};
  await record(sourceKey(a.hash),header);
  for(const {row,scale} of items){need(typeof row.id==='string'&&row.id.startsWith(a.hash+':')&&int(row.startFrame)&&int(row.endFrame)&&row.endFrame>row.startFrame&&row.startFrame>=0&&row.endFrame<=analysis.frameCount,'Invalid stable point support');
   const d=derived.get(row.id)??null;need(scale===null?d===null:d?.scale===scale,'Projection/source mismatch');pointCounts[scale??'residual']++;
   await record(rowKey(row.id),{sourceHash:a.hash,scale,row,derived:d});}
 }
 need(pointCounts[50]<=360&&pointCounts[250]<=360&&pointCounts.residual<=360);
 await flush();const body={version:INDEX_VERSION,scope,revision:meta.revision,sourceOrder:meta.assetOrder.slice(),pointCounts,rawBytes,totalIndexBytes:offset,pageBytes:PAGE_BYTES,pages:descriptors,entries};
 need(enc.encode(canon(body)).length<=MAX_ROOT_BYTES,'Index root exceeds 512KiB; original world retained');
 const root={...body,digest:await digest(enc.encode(canon(body)))};checkAbort(signal);
 return {root,pages}; // publish only here, after all pages/digests complete
}
export async function buildVerifiedPagedIndex(snapshot,options={}){checkAbort(options.signal);const v=await validateWorldSnapshot(snapshot,{onProgress:(n,total)=>{checkAbort(options.signal);options.onSourceProgress?.(n,total)}});return build(v,'verified-source-metadata-no-audio',options)}
export async function buildPagedIndexFromBackup(file,options={}){checkAbort(options.signal);const v=await readWorldBackup(file,{onProgress:(n,total)=>{checkAbort(options.signal);options.onSourceProgress?.(n,total)}});return build(v,'verified-source-metadata-no-audio',options)}
export function buildNumericStudyIndex(snapshot,options={}){need(snapshot.assets.every(a=>!(a.file instanceof Blob)),'Numeric study does not accept original audio');return build(snapshot,'hypothetical-numeric-study-no-audio',options)}
// A reader verifies root and every page it touches. No full file/DB dependencies.
// Page read callback may later use IDB get(key) without getAll.
export async function openPagedIndex(root,readPage){
 root=structuredClone(root);need(keys(root,['version','scope','revision','sourceOrder','pointCounts','rawBytes','totalIndexBytes','pageBytes','pages','entries','digest']));const {digest:token,...body}=root;need(typeof readPage==='function'&&root?.version===INDEX_VERSION&&['verified-source-metadata-no-audio','hypothetical-numeric-study-no-audio'].includes(root.scope)&&HASH.test(token)&&enc.encode(canon(body)).length<=MAX_ROOT_BYTES&&await digest(enc.encode(canon(body)))===token,'Index root checksum mismatch');
 need(int(root.revision)&&root.revision>=1&&int(root.rawBytes)&&root.rawBytes>0&&root.rawBytes<=MAX_PROJECT_AUDIO_BYTES&&keys(root.pointCounts,['1000','50','250','residual'])&&Object.values(root.pointCounts).every(n=>int(n)&&n>=0&&n<=360));
 need(root.pageBytes===PAGE_BYTES&&int(root.totalIndexBytes)&&root.totalIndexBytes>0&&root.totalIndexBytes<=MAX_INDEX_BYTES&&Array.isArray(root.pages)&&root.pages.length===Math.ceil(root.totalIndexBytes/PAGE_BYTES)&&Array.isArray(root.entries)&&root.entries.length<=1802);
 for(const [i,p] of root.pages.entries())need(keys(p,['i','length','digest'])&&p.i===i&&p.length===Math.min(PAGE_BYTES,root.totalIndexBytes-i*PAGE_BYTES)&&HASH.test(p.digest),'Missing or invalid index page reference');
 let offset=0;const byKey=new Map();
 for(const e of root.entries){need(keys(e,['key','offset','length'])&&typeof e.key==='string'&&e.key.length<=512&&!byKey.has(e.key)&&e.offset===offset&&int(e.length)&&e.length>0&&e.length<=MAX_RECORD_BYTES,'Invalid/overlapping record locator');byKey.set(e.key,e);offset+=e.length}
 need(offset===root.totalIndexBytes&&byKey.has('meta')&&Array.isArray(root.sourceOrder)&&root.sourceOrder.length<=MAX_PROJECT_ASSETS&&root.sourceOrder.every(h=>HASH.test(h)&&byKey.has(sourceKey(h)))&&new Set(root.sourceOrder).size===root.sourceOrder.length);
 const committed=structuredClone(root),cache=new Map();
 async function page(i,signal){checkAbort(signal);let b=cache.get(i);if(b){cache.delete(i);cache.set(i,b);return b}
  const raw=await readPage(i);checkAbort(signal);need(raw instanceof Uint8Array&&raw.length===committed.pages[i].length,'Missing or truncated index page');b=raw.slice();need(await digest(b)===committed.pages[i].digest,'Index page checksum mismatch');checkAbort(signal);cache.set(i,b);while(cache.size>2)cache.delete(cache.keys().next().value);return b}
 async function read(key,{signal}={}){checkAbort(signal);const e=byKey.get(key);if(!e)return null;const bytes=new Uint8Array(e.length);let at=0,off=e.offset;while(at<bytes.length){const i=Math.floor(off/PAGE_BYTES),p=await page(i,signal),start=off%PAGE_BYTES,n=Math.min(p.length-start,bytes.length-at);bytes.set(p.subarray(start,start+n),at);at+=n;off+=n}return decodeExact(bytes)}
 async function reconstructMetadata({signal}={}){const meta=await read('meta',{signal}),assets=[],seen=new Set(),counts={1000:0,50:0,250:0,residual:0};need(equalExact(meta.assetOrder,committed.sourceOrder)&&meta.revision===committed.revision);
  for(const hash of committed.sourceOrder){const h=await read(sourceKey(hash),{signal});need(h.hash===hash);const {analysisBase:analysis,rows,...rest}=h;need(Array.isArray(rows)&&analysis.hash===hash);
   for(const t of rows){need(!seen.has(t.id));seen.add(t.id);need([1000,50,250,null].includes(t.scale));counts[t.scale??'residual']++;const r=await read(rowKey(t.id),{signal});need(r?.row.id===t.id&&r.sourceHash===hash&&r.scale===t.scale);
    if(t.scale===1000)analysis.fragments.push(r.row);else if(t.scale===null){need(analysis.shortLedger.residual===null);analysis.shortLedger.residual=r.row}else{need([50,250].includes(t.scale));analysis.shortLedger.scales[t.scale].observations.push(r.row);}}
   assets.push({...rest,analysis});
  }need(seen.size===committed.entries.filter(e=>e.key.startsWith('row/')).length&&equalExact(counts,committed.pointCounts)&&assets.reduce((n,a)=>n+a.byteLength,0)===committed.rawBytes);return {meta,assets};}
 async function queryExact(id,{lens='detail',topK=8,threshold=undefined,signal,onProgress}={}){need(lenses.includes(lens)&&int(topK)&&topK>=0&&topK<=360&&(threshold===undefined||threshold===null||finite(threshold)&&threshold>=0&&threshold<=1+1e-12));
  const a=await read(rowKey(id),{signal});need(a,'Unknown observation ID');
  if(!a.derived?.[lens]?.root)return {status:'not-comparable',complete:true,anchor:id,eligible:0,evaluated:0,knownNear:[],knownFar:[],unresolved:[],rank:[]};
  const tau=threshold===undefined?a.derived[lens].threshold:threshold,rank=[],knownNear=[],knownFar=[],unresolved=[];let evaluated=0,notComparable=0,processed=0;
  const candidates=committed.entries.filter(e=>e.key.startsWith('row/')&&e.key!==rowKey(id));
  try{for(const e of candidates){checkAbort(signal);const b=await read(e.key,{signal});processed++;
   if(b.scale!==a.scale||b.derived?.comparisonDomain!==a.derived.comparisonDomain||!b.derived?.[lens]?.root){notComparable++;if(processed%16===0)await new Promise(r=>setTimeout(r,0));continue}
   const d=distance(a.derived[lens].root,b.derived[lens].root),entry={id:b.row.id,d};rank.push(entry);evaluated++;if(tau===null)unresolved.push(b.row.id);else(d<=tau?knownNear:knownFar).push(entry);onProgress?.({processed,total:candidates.length,evaluated});if(processed%16===0)await new Promise(r=>setTimeout(r,0));}}
  catch(e){if(e.name!=='AbortError')throw e;return {status:'cancelled',complete:false,anchor:id,evaluated,notComparable,unvisited:candidates.length-processed,eligible:null,knownNear,knownFar,unresolved,rank:[]};}
  rank.sort((a,b)=>a.d-b.d||(a.id<b.id?-1:a.id>b.id?1:0));return {status:'complete',complete:true,anchor:id,metric:'field-sonar-world/1 max-scaled probability Hellinger',threshold:tau,thresholdOrigin:threshold===undefined?(tau===null?'unavailable':'saved-calibration'):'caller-selected-nonpersistent',evaluated,eligible:evaluated,notComparable,unvisited:0,knownNear,knownFar,unresolved,rank:rank.slice(0,topK)};
 }
 return {root:freeze(structuredClone(committed)),readPoint:(id,o)=>read(rowKey(id),o),read,reconstructMetadata,queryExact,verifyAll:async({signal}={})=>{for(let i=0;i<committed.pages.length;i++)await page(i,signal);return true}};
}

// Exact values, object key order deliberately irrelevant; arrays/Float64 bits
// including negative zero remain exact. Used to compare the original metadata
// and independently re-derived positions, not just self-consistent page hashes.
function sameValue(a,b){
 if(Object.is(a,b))return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a))return a.length===b.length&&a.every((x,i)=>sameValue(x,b[i]));
 const ka=Object.keys(a).sort(),kb=Object.keys(b).sort();return ka.length===kb.length&&ka.every((k,i)=>k===kb[i]&&sameValue(a[k],b[k]));
}
async function compareSnapshot(reader,snapshot,{signal}={}){
 checkAbort(signal);await reader.verifyAll({signal});const reconstructed=await reader.reconstructMetadata({signal});
 const expected={meta:snapshot.meta,assets:snapshot.assets.map(a=>{const {file,...x}=a;return {...x,byteLength:file instanceof Blob?file.size:a.byteLength}})};
 need(sameValue(reconstructed,expected),'Exact metadata comparison failed');
 const derived=derive(snapshot);for(const a of snapshot.assets)for(const row of [...a.analysis.fragments,...shortRows(a.analysis)]){
  checkAbort(signal);const stored=await reader.readPoint(row.id,{signal});need(sameValue(stored.row,row)&&sameValue(stored.derived,derived.get(row.id)??null),'Observation or projection differs from original');
 }
 return {exactMetadata:true,exactProjection:true,sourceRawVerification:reader.root.scope==='verified-source-metadata-no-audio',scope:reader.root.scope};
}
export async function verifyAgainstVerifiedSnapshot(reader,snapshot,options={}){need(reader.root.scope==='verified-source-metadata-no-audio');const v=await validateWorldSnapshot(snapshot,{onProgress:options.onSourceProgress});return compareSnapshot(reader,v,options)}
export function verifyAgainstNumericStudy(reader,snapshot,options={}){need(reader.root.scope==='hypothetical-numeric-study-no-audio'&&snapshot.assets.every(a=>!(a.file instanceof Blob)));return compareSnapshot(reader,snapshot,options)}

// One full validated source pass, then a readback check of the exact metadata
// and independently rederived coordinates. No source Blob retained by reader.
export async function createCheckedBackupIndex(file,options={}){
 checkAbort(options.signal);
 let snapshot=await readWorldBackup(file,{onProgress:(n,total)=>{checkAbort(options.signal);options.onSourceProgress?.(n,total)}});
 const bundle=await build(snapshot,'verified-source-metadata-no-audio',options),reader=await openPagedIndex(bundle.root,i=>bundle.pages[i]);
 options.onProgress?.({phase:'rechecking',pages:bundle.pages.length,bytes:bundle.root.totalIndexBytes});
 const checked=await compareSnapshot(reader,snapshot,options);checkAbort(options.signal);
 const scoreCount=snapshot.meta.score.length,sourceCount=snapshot.assets.length;snapshot=null;file=null;
 return {reader,checked,scoreCount,sourceCount,readVerifiedPage:i=>bundle.pages[i]?.slice()??null};
}

// On reopening an independent metadata-only index, verify every stored page
// and rederive projection from exact stored rows/calibration. Raw source SHA
// was checked only when the index was created, not on this reopen.
export async function verifyPagedMetadataOnly(reader,{signal}={}){
 need(reader.root.scope==='verified-source-metadata-no-audio');checkAbort(signal);await reader.verifyAll({signal});const snapshot=await reader.reconstructMetadata({signal}),derived=derive(snapshot);
 for(const a of snapshot.assets)for(const row of [...a.analysis.fragments,...shortRows(a.analysis)]){
  checkAbort(signal);const stored=await reader.readPoint(row.id,{signal});need(stored.sourceHash===a.hash&&sameValue(stored.row,row)&&sameValue(stored.derived,derived.get(row.id)??null),'Stored point/projection changed');
 }
 return {exactMetadata:true,exactProjection:true,sourceRawVerification:false,sourceVerifiedAtCreation:true,scope:reader.root.scope,scoreCount:snapshot.meta.score.length,sourceCount:snapshot.assets.length};
}

// Compact list item descriptors only; no raw data or full observation vectors.
export async function listPagedPointSummaries(reader,{signal}={}){
 const points=[];
 for(const e of reader.root.entries){checkAbort(signal);if(!e.key.startsWith('row/'))continue;
  const p=await reader.readPoint(e.key.slice(4),{signal}),d=p.derived;
  points.push({id:p.row.id,sourceHash:p.sourceHash,scale:p.scale,startFrame:p.row.startFrame,endFrame:p.row.endFrame,comparisonDomain:d?.comparisonDomain??null,coarse:d?{xyz:d.coarse.xyz,comparable:!!d.coarse.root,threshold:d.coarse.threshold}:null,detail:d?{xyz:d.detail.xyz,comparable:!!d.detail.root,threshold:d.detail.threshold}:null});
 }
 return points;
}
