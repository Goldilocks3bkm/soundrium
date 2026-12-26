import {validateSourceProvenance,provenanceField} from './source-provenance.mjs';
import {validateM0Measurement} from './measurement-contract.mjs';
/** Soundrium portable backup v1. Local Blob bytes only; no audio decoding or playback. */
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_PROJECT_AUDIO_BYTES,MAX_PROJECT_METADATA_BYTES,MAX_PROJECT_ASSETS,MAX_PROJECT_FRAGMENTS} from "./source-limits.mjs";

import {SHORT_LEDGER_VERSION,SHORT_SOURCE_VERSION,validateShortLedger,shortRows,shortCalibrationRow,shortPointLimitOK} from "./short-ledger.mjs";
// Keep the legacy defaults fixed forever; raise current versions when rules change.
export const LEGACY_APPEARANCE_VERSION="soundrium.world-recipe.m1.2", LEGACY_PROJECTION_VERSION="field-sonar-world/1+layers/1";
export const APPEARANCE_VERSION="soundrium.world-recipe.m3.2-swirl-garden";
export const PROJECTION_VERSION="field-sonar-world/1+layers/1";
export {MAX_PROJECT_AUDIO_BYTES};
const MAX_JSON_BYTES=MAX_PROJECT_METADATA_BYTES, HEADER_BYTES=44;
export const MAX_BACKUP_BYTES=MAX_PROJECT_AUDIO_BYTES+MAX_JSON_BYTES+HEADER_BYTES;
export const BACKUP_EXTENSION='.soundrium';
const MAGIC=new Uint8Array([83,82,87,79,82,76,68,1]); // SRWORLD + format major 1
const HASH=/^[a-f0-9]{64}$/, MAX_ASSETS=MAX_PROJECT_ASSETS,MAX_FRAGMENTS=MAX_PROJECT_FRAGMENTS,MAX_SCORE=720;
const enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
export class WorldBackupError extends Error{constructor(code,message,cause){super(message,{cause});this.name='WorldBackupError';this.code=code;}}
const bad=(message='バックアップの内容が不正です。',cause)=>new WorldBackupError('invalid-backup',message,cause);
const limit=()=>new WorldBackupError('limit','世界のバックアップが研究版の容量上限を超えています。');
const assert=(test,message)=>{if(!test)throw bad(message)};
/** A missing older ledger version means the fixed legacy renderer, not whichever is current. */
const versionLabel=x=>typeof x==='string'&&x.length>0&&x.length<=128&&/^[A-Za-z0-9][A-Za-z0-9._/+:-]*$/.test(x);
/** Decode version provenance without claiming that this runtime can render it. */
export function normalizeWorldVersions(meta){const appearanceVersion=meta?.appearanceVersion===undefined?LEGACY_APPEARANCE_VERSION:meta.appearanceVersion,projectionVersion=meta?.projectionVersion===undefined?LEGACY_PROJECTION_VERSION:meta.projectionVersion;if(!versionLabel(appearanceVersion)||!versionLabel(projectionVersion))throw new WorldBackupError('world-version','世界の版情報が不正です。');return {appearanceVersion,projectionVersion};}
/** App-supplied Map of actual bundled renderer descriptors. No renderer is presumed
 * available merely because a version constant exists. Descriptors are runtime only. */
export function registeredAppearanceVersions({appearanceRegistry}={}){
 if(!(appearanceRegistry instanceof Map))return [];
 return [...appearanceRegistry].filter(([v,descriptor])=>versionLabel(v)&&descriptor&&typeof descriptor==='object'&&descriptor.projectionVersion===PROJECTION_VERSION).map(([v])=>v);
}
export function worldCompatibility(meta,options={}){
 const saved=normalizeWorldVersions(meta),currentAppearanceVersion=versionLabel(options.currentAppearanceVersion)?options.currentAppearanceVersion:APPEARANCE_VERSION,registered=registeredAppearanceVersions(options),projectionMatches=saved.projectionVersion===PROJECTION_VERSION;
 const active=projectionMatches&&registered.includes(saved.appearanceVersion),mode=!active?'archive-only':saved.appearanceVersion===currentAppearanceVersion?'current':'legacy-active';
 const switchableAppearanceVersions=active?registered.filter(v=>v!==saved.appearanceVersion):[];
 return {...saved,currentAppearanceVersion,currentProjectionVersion:PROJECTION_VERSION,mode,registeredAppearanceVersions:registered,switchableAppearanceVersions,canSwitchAppearance:switchableAppearanceVersions.length>0,canUpgradeAppearance:switchableAppearanceVersions.includes(currentAppearanceVersion),canSwitchToLegacy:switchableAppearanceVersions.includes(LEGACY_APPEARANCE_VERSION)};
}
/** Strict gate for CURRENT rendering/writing, not reading/backup. */
export function checkWorldVersions(meta,options={}){const saved=normalizeWorldVersions(meta);if(worldCompatibility(saved,options).mode==='archive-only')throw new WorldBackupError('world-version','旧版の世界は保存されています。新版の景色へ変更する前に明示確認が必要です。');return saved;}
export function normalizeMigrationHistory(meta){const list=meta?.appearanceMigrations??[];if(!Array.isArray(list)||list.length>100||list.some(x=>!isObj(x)||!versionLabel(x.from)||!versionLabel(x.to)||x.from===x.to||!int(x.sourceRevision)||x.sourceRevision<1))throw bad('造形規則の移行履歴が不正です。');for(let i=1;i<list.length;i++)if(list[i-1].to!==list[i].from)throw bad('造形規則の移行履歴が連続していません。');if(list.length&&list.at(-1).to!==normalizeWorldVersions(meta).appearanceVersion)throw bad('現在の造形規則と移行履歴が一致しません。');return list.map(({from,to,sourceRevision})=>({from,to,sourceRevision}));}
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const hash=x=>typeof x==='string'&&HASH.test(x);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
// SHA-256 streaming with bounded source reads (FIPS 180-4). Never copy entire WAV into an ArrayBuffer.
const K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
class SHA256{
 constructor(){this.h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);this.w=new Uint32Array(64);this.buf=new Uint8Array(64);this.used=0;this.total=0;}
 block(bytes,off){const w=this.w,s=this.h;
  for(let i=0;i<16;i++){let j=off+4*i;w[i]=(bytes[j]<<24)|(bytes[j+1]<<16)|(bytes[j+2]<<8)|bytes[j+3];}
  for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(rotr(x,7)^rotr(x,18)^(x>>>3))+w[i-7]+(rotr(y,17)^rotr(y,19)^(y>>>10)))>>>0;}
  let [a,b,c,d,e,f,g,h]=s;
  for(let i=0;i<64;i++){const t1=(h+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0,t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c)))>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
  s[0]+=a;s[1]+=b;s[2]+=c;s[3]+=d;s[4]+=e;s[5]+=f;s[6]+=g;s[7]+=h;
 }
 update(bytes){this.total+=bytes.length;let i=0;if(this.used){const n=Math.min(64-this.used,bytes.length);this.buf.set(bytes.subarray(0,n),this.used);this.used+=n;i=n;if(this.used===64){this.block(this.buf,0);this.used=0;}}
  for(;i+64<=bytes.length;i+=64)this.block(bytes,i);if(i<bytes.length){this.buf.set(bytes.subarray(i),0);this.used=bytes.length-i;}}
 finish(){const bits=this.total*8,tail=new Uint8Array(this.used<56?64:128);tail.set(this.buf.subarray(0,this.used));tail[this.used]=128;const dv=new DataView(tail.buffer);dv.setUint32(tail.length-8,Math.floor(bits/0x100000000));dv.setUint32(tail.length-4,bits>>>0);for(let i=0;i<tail.length;i+=64)this.block(tail,i);const out=new Uint8Array(32),v=new DataView(out.buffer);this.h.forEach((x,i)=>v.setUint32(i*4,x));return out;}
}
function shaBytes(bytes){const sha=new SHA256();sha.update(bytes);return sha.finish();}
export async function sha256Blob(blob,{onProgress}={}){assert(blob instanceof Blob,'ファイルを確認できません。');const sha=new SHA256();const step=2*1024*1024;for(let i=0;i<blob.size;i+=step){const end=Math.min(i+step,blob.size);sha.update(new Uint8Array(await blob.slice(i,end).arrayBuffer()));onProgress?.(end,blob.size);}return hex(sha.finish());}
// For the local store, verify full-source SHA-256 and its existing 4 MiB
// part integrity manifest in a single bounded pass. No full Blob copy.
async function sha256AndPartHashes(blob,{onProgress}={}){
 assert(globalThis.crypto?.subtle,'録音の整合性確認には安全なブラウザ接続が必要です。');
 const chunkBytes=4*1024*1024,sha=new SHA256(),hashes=[];
 for(let off=0;off<blob.size;off+=chunkBytes){
  const end=Math.min(off+chunkBytes,blob.size),buffer=await blob.slice(off,end).arrayBuffer();
  assert(buffer.byteLength===end-off,'元録音のバイト範囲が不足しています。');
  // The full streaming hash retains identical bytes and part boundaries.
  // Yield the browser main thread during the pure JS part of each 4 MiB read.
  const bytes=new Uint8Array(buffer),slice=256*1024;
  for(let i=0;i<bytes.length;i+=slice){
   const stop=Math.min(i+slice,bytes.length);sha.update(bytes.subarray(i,stop));
   if(stop<bytes.length&&typeof window!=='undefined')await new Promise(resolve=>setTimeout(resolve,0));
  }
  hashes.push(hex(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))));
  onProgress?.(end,blob.size);
 }
 return {hash:hex(sha.finish()),integrity:{algorithm:'sha256-parts-v1',chunkBytes,length:blob.size,hashes}};
}
// Deep, bounded JSON normalization. No reviver, getters, prototype keys or undefined/nonfinite replacement.
function clean(value,budget={n:0},depth=0){if(++budget.n>3_000_000||depth>32)throw limit();if(value===null||typeof value==='boolean')return value;if(typeof value==='string'){if(value.length>65536)throw limit();return value;}if(finite(value))return value;if(Array.isArray(value)){if(value.length>100000)throw limit();return Array.from(value,v=>clean(v,budget,depth+1));}if(isObj(value)){const out={};for(const k of Object.keys(value)){if(k.length>1024||k==='__proto__'||k==='constructor'||k==='prototype')throw bad('安全でないメタデータキーです。');out[k]=clean(value[k],budget,depth+1);}return out;}throw bad('JSONで保存できないメタデータがあります。');}
const tag=(v,i,n=4)=>String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset+i,n));
function abortHeader(signal){if(signal?.aborted){const e=Error('WAVヘッダの確認を中断しました。');e.name='AbortError';throw e;}}
async function headerAt(blob,offset,len,signal){abortHeader(signal);const b=await blob.slice(offset,offset+len).arrayBuffer();abortHeader(signal);assert(b.byteLength===len,'WAVヘッダが途中で切れています。');return new DataView(b);}
/** Verify actual RIFF chunk boundaries/layout without decoding audio. */
export async function wavInfo(blob,{signal}={}){
 abortHeader(signal);
 if(!(blob instanceof Blob)||blob.size>MAX_SOURCE_BYTES)throw limit();
 const v=await headerAt(blob,0,12,signal),end=v.getUint32(4,true)+8;assert(tag(v,0)==='RIFF'&&tag(v,8)==='WAVE'&&end>=12&&end<=blob.size,'元録音が有効なRIFF/WAVEではありません。');
 let fmt=null,data=null,num=0;for(let i=12;i<end;){abortHeader(signal);if(++num>100000)throw limit();assert(i+8<=end,'WAVチャンクが不正です。');const h=await headerAt(blob,i,8,signal),t=tag(h,0),n=h.getUint32(4,true),o=i+8,next=o+n+(n&1);assert(next<=end,'WAVチャンクサイズが不正です。');
  if(t==='fmt '){assert(!fmt&&n>=16,'WAVのfmtが不正です。');const f=await headerAt(blob,o,Math.min(n,40),signal);let format=f.getUint16(0,true);const channels=f.getUint16(2,true),sampleRate=f.getUint32(4,true),byteRate=f.getUint32(8,true),blockAlign=f.getUint16(12,true),bits=f.getUint16(14,true);let channelMask=null;
   if(format===0xfffe){assert(n>=40&&f.getUint16(16,true)>=22&&f.getUint16(18,true)===bits,'WAVの拡張fmtが不正です。');const tail=[0,0,16,0,128,0,0,170,0,56,155,113];assert(tail.every((x,j)=>f.getUint8(28+j)===x),'WAVのサブ形式が不正です。');format=f.getUint32(24,true);channelMask=f.getUint32(20,true);}
   assert(((format===1&&[16,24,32].includes(bits))||(format===3&&bits===32))&&channels>=1&&channels<=8&&sampleRate>=1000&&sampleRate<=192000&&blockAlign===channels*bits/8&&byteRate===sampleRate*blockAlign,'対応していないWAV形式です。');fmt={format,channels,sampleRate,bits,blockAlign,channelMask,fmtOffset:o,fmtLength:n};
  }else if(t==='data'){assert(!data,'複数のdataチャンクは未対応です。');data={dataOffset:o,length:n};}
  i=next;
 }
 assert(fmt&&data&&data.length%fmt.blockAlign===0,'WAVのフレームが不正です。');return {...fmt,...data,frameCount:data.length/fmt.blockAlign,sourceByteLength:blob.size,riffByteLength:end};
}
const vec=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(finite);
function validateObservers(f,m,rate){
 const o=f.observers,s=o.shape,t=o.motion,h=o.morphology,version=m.observerVersion,unit=x=>finite(x)&&x>=-1e-9&&x<=1+1e-9,nullable=x=>x===null||unit(x),sum=x=>x.reduce((a,b)=>a+b,0);
 const n=Math.floor((rate-m.windowFrames)/m.hopFrames)+1;
 assert(n>0&&f.support.frameCount===n&&f.support.windowFrames===m.windowFrames&&f.support.hopFrames===m.hopFrames,'観測フレームの実支持が不正です。');
 assert(f.rmsDb===null?f.rms===0:finite(f.rmsDb)&&f.rms>0&&Math.abs(f.rmsDb-20*Math.log10(f.rms))<1e-9,'音量観測の値が不正です。');
 assert(f.centroid===null?!f.valid:finite(f.centroid)&&f.valid&&f.centroid>=0&&f.centroid<=rate/2,'音響重心が不正です。');
 if(s!==null){assert(isObj(s)&&s.version===version&&s.supportSeconds===1&&s.windowCount===20&&s.windowSeconds===.05&&vec(s.relativeRms,20)&&s.relativeRms.every(unit)&&Math.abs(Math.max(...s.relativeRms)-1)<1e-9&&finite(s.peakRms)&&s.peakRms>0&&unit(s.temporalCentroid)&&unit(s.temporalSpread)&&unit(s.contrast)&&int(s.peakIndex)&&s.peakIndex<20&&Math.abs(s.relativeRms[s.peakIndex]-1)<1e-9&&finite(s.earlyLate)&&Math.abs(s.earlyLate)<=1+1e-9,'Shape観測が不正です。');}
 if(t!==null){assert(isObj(t)&&t.version===version&&t.supportSeconds===1&&t.windowFrames===m.windowFrames&&t.hopFrames===m.hopFrames&&int(t.validPairs)&&t.validPairs>0&&t.validPairs<n&&unit(t.meanTV)&&finite(t.netCentroidChange)&&Array.isArray(t.trajectory)&&t.trajectory.length===n,'Motion観測が不正です。');let pairs=0;
  for(const [i,row] of t.trajectory.entries()){assert(isObj(row)&&finite(row.t)&&Math.abs(row.t-(i*m.hopFrames+m.windowFrames/2)/rate)<1e-9&&nullable(row.centroid)&&nullable(row.tv)&&(row.direction===null||finite(row.direction)&&Math.abs(row.direction)<=1+1e-9),'Motion時刻または値が不正です。');if(row.tv!==null){pairs++;assert(i>0&&row.centroid!==null&&row.direction!==null&&vec(row.delta,32)&&row.delta.every(x=>Math.abs(x)<=1+1e-9)&&Math.abs(sum(row.delta))<1e-6&&Math.abs(sum(row.delta.map(Math.abs))/2-row.tv)<1e-6,'Motion差分が不正です。');}else assert(row.direction===null,'未定義のMotion方向が不正です。');}
  assert(pairs===t.validPairs,'Motionの有効対数が不正です。');
 }
 if(h!==null){assert(isObj(h)&&h.version===version&&[h.H,h.P,h.R].every(unit)&&Math.abs(h.H+h.P+h.R-1)<=1e-6&&int(h.cells)&&h.cells>0&&h.windowFrames===m.windowFrames&&h.hopFrames===m.hopFrames&&h.fftSize===m.fftSize&&h.medianTimeFrames===9&&h.medianFrequencyBins===9&&h.margin===2&&h.centerCropFrames===4&&h.centerCropBins===4,'Morphology観測が不正です。');}
}
function validateAnalysis(a,assetHash,w){
 if(a?.manifest?.version===SHORT_SOURCE_VERSION){assert(a.hash===assetHash,"短尺の元録音SHA-256が一致しません。");try{validateShortLedger(a,w)}catch(e){throw bad("短尺の観測台帳が不正です。",e)}return;}
 const m=a?.manifest,l=a?.layout;assert(isObj(a)&&a.hash===assetHash&&isObj(m)&&isObj(l)&&m.version==='m0.source-rate.erb32-nested8.v1'&&m.observerVersion==='soundrium.shape-motion-hpr.local.v1','未対応の解析版です。');
 assert(a.sampleRate===w.sampleRate&&a.channels===w.channels&&a.frameCount===w.frameCount&&a.duration===w.frameCount/w.sampleRate&&a.unobservedTailFrames===w.frameCount%w.sampleRate&&w.frameCount>=w.sampleRate&&w.frameCount<=MAX_SOURCE_SECONDS*w.sampleRate&&l.fmtOffset===w.fmtOffset&&l.fmtLength===w.fmtLength&&l.dataOffset===w.dataOffset&&l.blockAlign===w.blockAlign,'解析の元録音範囲が一致しません。');
 assert(m.sourceRate===w.sampleRate&&m.sourceBits===w.bits&&m.sourceFormat===(w.format===1?'PCM':'IEEE_FLOAT')&&m.channelMask===w.channelMask&&m.scaleSeconds===1&&m.hopSeconds===1&&typeof m.comparisonDomain==='string'&&m.comparisonDomain.length>0&&int(m.windowFrames)&&m.windowFrames>0&&int(m.hopFrames)&&m.hopFrames>0&&int(m.fftSize)&&m.fftSize>=m.windowFrames,'解析条件と元録音形式が一致しません。');
 assert(Array.isArray(a.fragments)&&a.fragments.length===Math.floor(w.frameCount/w.sampleRate),'観測数が一致しません。');
 for(const [i,f] of a.fragments.entries()){
  const s=i*w.sampleRate,e=s+w.sampleRate;assert(isObj(f)&&f.startFrame===s&&f.endFrame===e&&f.start===s/w.sampleRate&&f.end===e/w.sampleRate&&f.id===`${assetHash}:${s}:${e}`&&f.comparisonDomain===m.comparisonDomain&&typeof f.valid==='boolean'&&vec(f.coarse,8)&&vec(f.detail,32)&&f.coarse.every(x=>x>=0)&&f.detail.every(x=>x>=0)&&finite(f.rms)&&f.rms>=0&&finite(f.peak)&&f.peak>=0&&finite(f.referenceOverFraction)&&f.referenceOverFraction>=0&&f.referenceOverFraction<=1&&isObj(f.observers)&&isObj(f.support),'観測区間または特徴量が不正です。');
  const sum=x=>x.reduce((u,v)=>u+v,0);assert((f.valid?Math.abs(sum(f.detail)-1)<=1e-6&&Math.abs(sum(f.coarse)-1)<=1e-6:sum(f.detail)===0&&sum(f.coarse)===0)&&f.coarse.every((x,k)=>Math.abs(x-sum(f.detail.slice(k*4,k*4+4)))<=1e-6),'観測分布が不正です。');
  validateObservers(f,m,w.sampleRate);
 }
 try{validateM0Measurement(a,w)}catch(e){throw bad("観測条件と内部整合が不正です。",e)}
 if(a.shortLedger!==undefined)try{validateShortLedger(a,w)}catch(e){throw bad("親なし短窓台帳が不正です。",e)}
}
/** Verify one original source/analysis pair before local storage or restore.
 * SHA, actual RIFF layout and complete observation ranges are always checked.
 * Internal normalized flag only avoids duplicate JSON cleaning within snapshot
 * validation; it never skips source/analysis verification. */
async function validateRecordedAssetCore(item,{onProgress,includeIntegrity=false,normalized=false}={}){
 assert(isObj(item)&&hash(item.hash)&&typeof item.name==='string'&&item.name.trim()&&item.name.length<=1024&&item.file instanceof Blob&&item.file.size>=12,'録音の名前・識別子またはデータが不正です。');
 if(item.file.size>MAX_SOURCE_BYTES)throw limit();
 const sourceHash=item.hash,name=item.name,file=item.file,analysis=normalized?item.analysis:clean(item.analysis),w=await wavInfo(file);
 validateAnalysis(analysis,sourceHash,w);
 const provenance=validateSourceProvenance(item.provenance,{hash:sourceHash,sampleRate:w.sampleRate,channels:w.channels,frameCount:w.frameCount});
 const result=includeIntegrity?await sha256AndPartHashes(file,{onProgress}):{hash:await sha256Blob(file,{onProgress})};
 assert(result.hash===sourceHash,'元録音のSHA-256が一致しません。元の記録は変更しません。');
 return {hash:sourceHash,name,file,analysis,...provenanceField(provenance),...(includeIntegrity?{integrity:result.integrity}:{})};
}
export async function validateRecordedAsset(item,options={}){const {onProgress,includeIntegrity=false}=options;return validateRecordedAssetCore(item,{onProgress,includeIntegrity});}
function exactSnapshotMetadataBytes(meta,assets){
 const size=v=>enc.encode(JSON.stringify(v)).byteLength;
 let count=size({kind:'soundrium-world-backup',version:2,meta,assets:[]})+Math.max(0,assets.length-1);
 for(const a of assets){count+=size({hash:a.hash,name:a.name,byteLength:a.file.size,analysis:a.analysis,...provenanceField(a.provenance)});if(count>MAX_JSON_BYTES)throw limit();}
 if(count>MAX_JSON_BYTES)throw limit();return count;
}
export function validateProjectMetadata(meta,assets){
 assert(isObj(meta)&&meta.version==='soundrium-ledger-v1'&&int(meta.revision)&&Array.isArray(meta.assetOrder)&&same(meta.assetOrder,assets.map(a=>a.hash))&&Array.isArray(meta.hiddenSourceHashes)&&new Set(meta.hiddenSourceHashes).size===meta.hiddenSourceHashes.length&&meta.hiddenSourceHashes.every(h=>meta.assetOrder.includes(h))&&Array.isArray(meta.score)&&meta.score.length<=MAX_SCORE&&isObj(meta.calibrationByDomain),'世界の台帳または譜面が不正です。');
 assert(['walk','bird','map'].includes(meta.view)&&['garden','abstract'].includes(meta.style)&&['coarse','detail'].includes(meta.lens)&&['off','inside','outside'].includes(meta.sphereMode),'保存された視点・世界の表示設定が不正です。');
 const ids=new Map(),scoreIds=new Set(),domains=new Set(),shortIds={50:new Map(),250:new Map()};for(const asset of assets){for(const f of asset.analysis.fragments){assert(!ids.has(f.id),'重複した観測IDです。');ids.set(f.id,f);scoreIds.add(f.id);domains.add(f.comparisonDomain);}for(const r of shortRows(asset.analysis)){assert(!scoreIds.has(r.id),"重複した短尺IDです。");scoreIds.add(r.id);if(r.scaleMs===50||r.scaleMs===250)shortIds[r.scaleMs].set(r.id,shortCalibrationRow(r));}}
 assert(meta.score.every(id=>typeof id==='string'&&scoreIds.has(id)),'譜面の元録音参照が欠けています。');
 validateCalibrationMap(meta.calibrationByDomain,ids,domains);
 const short=normalizeShortSettings(meta);for(const ms of [50,250]){const rowIds=shortIds[ms],domainSet=new Set([...rowIds.values()].map(r=>r.comparisonDomain)),cals=short.shortCalibrationByScale[ms];
  // An empty map is explicitly not yet calibrated until that scale is displayed.
  if(Object.keys(cals).length||short.worldScale===ms)validateCalibrationMap(cals,rowIds,domainSet);
 }
}
export function normalizeShortSettings(meta){const worldScale=meta?.worldScale===undefined?1000:meta.worldScale,shortCalibrationByScale=meta?.shortCalibrationByScale===undefined?{50:{},250:{}}:meta.shortCalibrationByScale;assert([50,250,1000].includes(worldScale)&&isObj(shortCalibrationByScale)&&same(Object.keys(shortCalibrationByScale).sort(),['250','50'])&&isObj(shortCalibrationByScale[50])&&isObj(shortCalibrationByScale[250]),'短尺世界の尺度・校正が不正です。');return {worldScale,shortCalibrationByScale};}
function validateCalibrationMap(calibration,ids,domains){
 // Require all active domains and both lens calibrations, including explicit null for no comparable data.
 assert(same(Object.keys(calibration).sort(),[...domains].sort()),'校正の比較ドメインが一致しません。');
 for(const [d,pair] of Object.entries(calibration)){
  assert(isObj(pair)&&same(Object.keys(pair).sort(),['coarse','detail']),'校正のレンズが不正です。');
  for(const l of ['coarse','detail']){const c=pair[l],n=l==='coarse'?8:32;
   if(c===null){assert(![...ids.values()].some(f=>f.comparisonDomain===d&&f.valid),'比較可能な観測の校正が欠けています。');continue;}
   assert(isObj(c)&&c.version==='field-sonar-world/1'&&c.lens===l&&c.dimension===n&&c.comparisonDomain===d&&vec(c.center,n)&&Array.isArray(c.basis)&&c.basis.length===3&&c.basis.every(x=>vec(x,n))&&vec(c.bounds,3)&&c.bounds.every(x=>x>0)&&vec(c.worldLimits,3)&&c.worldLimits.every(x=>x>0)&&vec(c.eigenvalues,n)&&c.eigenvalues.every(x=>x>=0)&&int(c.referenceCount)&&c.referenceCount>0&&int(c.referencePairCount)&&c.referencePairCount===c.referenceCount*(c.referenceCount-1)/2&&Array.isArray(c.referenceIds)&&c.referenceIds.length===c.referenceCount&&new Set(c.referenceIds).size===c.referenceIds.length&&c.referenceIds.every(id=>ids.has(id)&&ids.get(id).valid&&ids.get(id).comparisonDomain===d)&&(c.threshold===null||(finite(c.threshold)&&c.threshold>=0&&c.threshold<=1+1e-12)),'校正の参照または値が不正です。');
   for(let i=0;i<3;i++)for(let j=i;j<3;j++){const dot=c.basis[i].reduce((s,x,k)=>s+x*c.basis[j][k],0);assert(Math.abs(dot-Number(i===j))<=1e-7,'校正基底が不正です。');}
  }
 }
}
/** Full verification; returns a normalized independent metadata snapshot and original Blob handles. */
export async function validateWorldSnapshot(snapshot,{onProgress,includeIntegrity=false}={}){
 assert(isObj(snapshot)&&Array.isArray(snapshot.assets)&&snapshot.assets.length>0&&snapshot.assets.length<=MAX_ASSETS,'録音がある世界を指定してください。');
 const assets=[],seen=new Set();let bytes=0,fragments=0;const budget={n:0};
 for(const item of snapshot.assets){assert(isObj(item)&&hash(item.hash)&&!seen.has(item.hash)&&typeof item.name==='string'&&item.name.trim()&&item.name.length<=1024&&item.file instanceof Blob&&item.file.size>=12,'録音の名前・識別子またはデータが不正です。');seen.add(item.hash);if(item.file.size>MAX_SOURCE_BYTES)throw limit();bytes+=item.file.size;if(bytes>MAX_PROJECT_AUDIO_BYTES)throw limit();const analysis=clean(item.analysis,budget);assert(Array.isArray(analysis?.fragments),'解析結果が不正です。');fragments+=analysis.fragments.length;if(fragments>MAX_FRAGMENTS)throw limit();assets.push({hash:item.hash,name:item.name,file:item.file,analysis,...provenanceField(validateSourceProvenance(item.provenance,analysis))});}
 const rawMeta=clean(snapshot.meta,budget);assert(isObj(rawMeta),'世界の台帳が不正です。');
 const meta={...normalizeWorldVersions(rawMeta),...normalizeShortSettings(rawMeta),appearanceMigrations:normalizeMigrationHistory(rawMeta),version:rawMeta.version,revision:rawMeta.revision,assetOrder:rawMeta.assetOrder,calibrationByDomain:rawMeta.calibrationByDomain,hiddenSourceHashes:rawMeta.hiddenSourceHashes,score:rawMeta.score,view:rawMeta.view===undefined?'walk':rawMeta.view,style:rawMeta.style===undefined?'garden':rawMeta.style,lens:rawMeta.lens===undefined?'coarse':rawMeta.lens,sphereMode:rawMeta.sphereMode===undefined?'off':rawMeta.sphereMode};if(assets.some(a=>a.analysis.shortLedger!==undefined))meta.shortLedgerVersion=SHORT_LEDGER_VERSION;else assert(rawMeta.shortLedgerVersion===undefined,"短尺台帳の参照が欠けています。");if(rawMeta.shortLedgerVersion!==undefined)assert(rawMeta.shortLedgerVersion===SHORT_LEDGER_VERSION,"未対応の短尺台帳版です。");let done=0;
 exactSnapshotMetadataBytes(meta,assets);
 const verified=[];for(const asset of assets){verified.push(await validateRecordedAssetCore(asset,{normalized:true,includeIntegrity,onProgress:n=>onProgress?.(done+n,bytes)}));done+=asset.file.size;}
 if(!shortPointLimitOK(verified))throw limit();validateProjectMetadata(meta,verified);return {assets:verified,meta};
}
/** Serialize only bounded JSON and a fixed header; Blob parts preserve exact original WAV bytes. */
export async function createWorldBackup(snapshot,options={}){
 const v=await validateWorldSnapshot(snapshot,options);const records=v.assets.map(({hash,name,file,analysis,provenance})=>({hash,name,byteLength:file.size,analysis,...provenanceField(provenance)}));
 const json=enc.encode(JSON.stringify({kind:'soundrium-world-backup',version:v.assets.some(a=>a.provenance!==undefined)?3:v.meta.shortLedgerVersion===SHORT_LEDGER_VERSION?2:1,meta:v.meta,assets:records}));if(json.length>MAX_JSON_BYTES)throw limit();
 const header=new Uint8Array(HEADER_BYTES);header.set(MAGIC);new DataView(header.buffer).setUint32(8,json.length,true);header.set(shaBytes(json),12);
 return new Blob([header,json,...v.assets.map(a=>a.file)],{type:'application/octet-stream'});
}
/** Parse and fully verify before any application or database mutation. */
export async function readWorldBackup(file,options={}){
 assert(file instanceof Blob&&file.size>=HEADER_BYTES,'バックアップファイルが不正です。');if(file.size>MAX_BACKUP_BYTES)throw limit();
 const h=new Uint8Array(await file.slice(0,HEADER_BYTES).arrayBuffer());assert(same(h.subarray(0,8),MAGIC),'未対応のバックアップ形式です。');const len=new DataView(h.buffer).getUint32(8,true);assert(len>0&&len<=MAX_JSON_BYTES&&HEADER_BYTES+len<=file.size,'バックアップの台帳サイズが不正です。');
 const json=new Uint8Array(await file.slice(HEADER_BYTES,HEADER_BYTES+len).arrayBuffer());assert(same(shaBytes(json),h.subarray(12)),'バックアップの台帳SHA-256が一致しません。');let doc;try{doc=JSON.parse(dec.decode(json));}catch(e){throw bad('バックアップの台帳を読み込めません。',e);}
 assert(isObj(doc)&&doc.kind==='soundrium-world-backup'&&[1,2,3].includes(doc.version)&&Array.isArray(doc.assets)&&doc.assets.length>0&&doc.assets.length<=MAX_ASSETS,'未対応の台帳形式です。');
 let pos=HEADER_BYTES+len,total=0;const assets=[];for(const item of doc.assets){assert(isObj(item)&&int(item.byteLength)&&item.byteLength>=12&&pos+item.byteLength<=file.size,'元録音のバイト範囲が不正です。');if(item.byteLength>MAX_SOURCE_BYTES)throw limit();total+=item.byteLength;if(total>MAX_PROJECT_AUDIO_BYTES)throw limit();assets.push({hash:item.hash,name:item.name,analysis:item.analysis,...provenanceField(item.provenance),file:file.slice(pos,pos+item.byteLength,'audio/wav')});pos+=item.byteLength;}
 assert(pos===file.size,'バックアップに欠けたデータまたは余分なバイトがあります。');const hasShort=assets.some(a=>a.analysis?.shortLedger!==undefined),hasProvenance=assets.some(a=>a.provenance!==undefined);assert((doc.version===3)===hasProvenance&&(doc.version===3||(doc.version===2)===hasShort)&&(!hasShort||doc.meta?.shortLedgerVersion===SHORT_LEDGER_VERSION),'バックアップの版と録音台帳が一致しません。');return validateWorldSnapshot({assets,meta:doc.meta},options);
}
