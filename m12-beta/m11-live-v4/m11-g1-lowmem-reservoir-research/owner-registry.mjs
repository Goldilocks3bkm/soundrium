// Compact render-only canonical observation point registry. Not local art,
// terrain height, source position, inferred geometry, or new acoustic proof.
import {individualAffinity,individualColor,M6_CANDIDATE} from '../../m6-visual-affinity.mjs';
import {shaStream} from '../m11-g1-single-world-research/streaming-fingerprint.mjs';
export const OWNER_REGISTRY_VERSION='soundrium.g1.owner-registry.research.v1';
const KEYS=['forest','snow','crystal','shore'],ZONES=[null,'ground','horizon','sky'],MAX=7200,MAX_BYTES=4*1024*1024,HEX=/^[a-f0-9]{64}$/;
const assert=(c,m)=>{if(!c)throw Error(m)},F=Number.isFinite,I=Number.isSafeInteger,enc=new TextEncoder();
const names=['coords','spans','sourceIndex','domainIndex','scaleMs','flags','zones','individualWeights','color','degree','visibleDegree'];
const byteView=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength),num=x=>F(x)?x:NaN,maybe=x=>F(x)?x:null;
const digest=(meta,arrays)=>shaStream((function*(){yield JSON.stringify(meta);for(const k of names)yield byteView(arrays[k]);})());
const payloadBytes=(meta,a)=>enc.encode(JSON.stringify(meta)).byteLength+names.reduce((s,k)=>s+a[k].byteLength,0);
export function buildOwnerRegistry(index,{hiddenSourceHashes=[],rootToken,candidateToken}={}){
 assert(index.rows.length<=MAX&&HEX.test(rootToken)&&HEX.test(candidateToken),'owner registry scope');
 const n=index.rows.length,hidden=new Set(hiddenSourceHashes),hi=index.rows.map((r,i)=>hidden.has(r.sourceHash)?i:-1).filter(i=>i>=0),sources=[],domains=[],sourceMap=new Map(),domainMap=new Map();
 const coords=new Float64Array(n*3).fill(NaN),spans=new Float64Array(n*2),sourceIndex=new Uint16Array(n),domainIndex=new Uint16Array(n),scaleMs=new Uint16Array(n),flags=new Uint8Array(n),zones=new Uint8Array(n),individualWeights=new Float64Array(n*4).fill(NaN),color=new Float64Array(n*3).fill(NaN),degree=new Uint32Array(n),visibleDegree=new Uint32Array(n),ids=[],colorReason=[];
 for(let i=0;i<n;i++){
  const r=index.rows[i],p=r.storedPositions?.[index.lens];assert(p,'stored canonical position required');
  ids.push(r.id);if(!sourceMap.has(r.sourceHash)){sourceMap.set(r.sourceHash,sources.length);sources.push(r.sourceHash);}if(!domainMap.has(r.comparisonDomain)){domainMap.set(r.comparisonDomain,domains.length);domains.push(r.comparisonDomain);}
  sourceIndex[i]=sourceMap.get(r.sourceHash);domainIndex[i]=domainMap.get(r.comparisonDomain);scaleMs[i]=1000;spans.set([r.startFrame,r.endFrame],i*2);coords.set([num(p.x),num(p.y),num(p.z)],i*3);
  const visible=!hidden.has(r.sourceHash);let f=(r.valid===true?1:0)|(p.notComparable?2:0)|(p.displayClamped?4:0)|(visible?8:0),z=ZONES.indexOf(p.zone);assert(z>=0,'owner zone');zones[i]=z;
  if(!p.notComparable){
   const a=individualAffinity(r,M6_CANDIDATE),c=individualColor(r,a);
   if(a.individual){f|=16;individualWeights.set(KEYS.map(k=>a.individual[k]),i*4);}
   if([c.h,c.s,c.l].every(F)){f|=32;color.set([c.h,c.s,c.l],i*3);}
   colorReason.push(c.reason??null);
  }else colorReason.push('texture-not-comparable');
  flags[i]=f;degree[i]=index.degree[i];if(visible){let d=degree[i];for(const j of hi)if(index.hasNear(i,j))d--;visibleDegree[i]=d;}
 }
 const meta={version:OWNER_REGISTRY_VERSION,rootToken,candidateToken,lens:index.lens,count:n,ids,sources,domains,colorReason,meaning:'fixed PCA display coordinate; not terrain-surface pose, physical source location, individual geometry or audio output',colorMeaning:'M6 individual display pigment/weights; context terrain pigment is separate'};
 const arrays={coords,spans,sourceIndex,domainIndex,scaleMs,flags,zones,individualWeights,color,degree,visibleDegree},bytes=payloadBytes(meta,arrays);
 assert(bytes<=MAX_BYTES,'owner registry payload held');return {meta,arrays,payloadBytes:bytes,digest:digest(meta,arrays)};
}
const typed=(x,C,n)=>x instanceof C&&x.length===n&&x.buffer instanceof ArrayBuffer&&x.byteOffset===0&&x.byteLength===x.buffer.byteLength;
export function registryTransferables(p){const a=p?.arrays;assert(a&&names.every(k=>ArrayBuffer.isView(a[k])&&a[k].buffer instanceof ArrayBuffer&&a[k].byteOffset===0&&a[k].byteLength===a[k].buffer.byteLength),'registry buffers');const b=names.map(k=>a[k].buffer);assert(new Set(b).size===b.length,'registry aliased buffers');return b;}
export function decodeOwnerRegistry(packet,{token}={}){
 const {meta,arrays:a,payloadBytes:declared,digest:receipt}=packet??{},n=meta?.count;
 assert(meta?.version===OWNER_REGISTRY_VERSION&&HEX.test(meta.rootToken)&&HEX.test(token)&&token===meta.candidateToken&&['coarse','detail'].includes(meta.lens)&&I(n)&&n>=0&&n<=MAX&&a&&HEX.test(receipt),'registry token/version');
 const {ids,sources,domains,colorReason}=meta;
 assert(Array.isArray(ids)&&ids.length===n&&ids.every(x=>typeof x==='string'&&x)&&new Set(ids).size===n&&Array.isArray(sources)&&sources.length<=n&&sources.every(x=>HEX.test(x))&&Array.isArray(domains)&&domains.length<=n&&domains.every(x=>typeof x==='string'&&x)&&Array.isArray(colorReason)&&colorReason.length===n&&colorReason.every(x=>x===null||typeof x==='string'),'registry metadata');
 assert(typed(a.coords,Float64Array,n*3)&&typed(a.spans,Float64Array,n*2)&&typed(a.sourceIndex,Uint16Array,n)&&typed(a.domainIndex,Uint16Array,n)&&typed(a.scaleMs,Uint16Array,n)&&typed(a.flags,Uint8Array,n)&&typed(a.zones,Uint8Array,n)&&typed(a.individualWeights,Float64Array,n*4)&&typed(a.color,Float64Array,n*3)&&typed(a.degree,Uint32Array,n)&&typed(a.visibleDegree,Uint32Array,n),'registry layouts');
 registryTransferables(packet);const bytes=payloadBytes(meta,a);assert(bytes===declared&&bytes<=MAX_BYTES&&digest(meta,a)===receipt,'registry digest/budget');
 return {version:OWNER_REGISTRY_VERSION,rootToken:meta.rootToken,candidateToken:token,lens:meta.lens,meaning:meta.meaning,colorMeaning:meta.colorMeaning,owners:ids.map((id,i)=>{
  const f=a.flags[i],s=a.sourceIndex[i],d=a.domainIndex[i],z=a.zones[i],rawP=Array.from(a.coords.subarray(i*3,i*3+3)),p=rawP.map(maybe),w=Array.from(a.individualWeights.subarray(i*4,i*4+4)),c=Array.from(a.color.subarray(i*3,i*3+3));
  assert(!(f&~63)&&s<sources.length&&d<domains.length&&z<ZONES.length&&a.scaleMs[i]===1000&&I(a.spans[i*2])&&I(a.spans[i*2+1])&&a.spans[i*2+1]>a.spans[i*2]&&a.degree[i]<Math.max(1,n)&&a.visibleDegree[i]<=a.degree[i],'registry owner bounds');
  assert(rawP.every(x=>F(x)||Number.isNaN(x))&&w.every(x=>F(x)||Number.isNaN(x))&&c.every(x=>F(x)||Number.isNaN(x))&&(p.every(x=>x===null)||p.every(F))&&(!(f&16)||w.every(x=>F(x)&&x>=0&&x<=1))&&(!(f&32)||c.every(x=>F(x)&&x>=0&&x<=1)),'registry numeric bounds');
  return {id,observationKind:'D',sourceHash:sources[s],comparisonDomain:domains[d],scaleMs:1000,startFrame:a.spans[i*2],endFrame:a.spans[i*2+1],x:p[0],y:p[1],z:p[2],zone:ZONES[z],valid:!!(f&1),notComparable:!!(f&2),displayClamped:!!(f&4),visible:!!(f&8),individualWeights:f&16?Object.fromEntries(KEYS.map((k,j)=>[k,w[j]])):null,individualColor:f&32?{h:c[0],s:c[1],l:c[2]}:null,colorReason:colorReason[i],allDegree:a.degree[i],visibleDegree:a.visibleDegree[i]};
 })};
}
