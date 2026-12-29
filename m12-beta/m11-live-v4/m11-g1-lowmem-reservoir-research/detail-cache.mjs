// Bounded exact full-detail page LRU. Global resident core stays trajectory
// free. Every hit/miss checks pinned provider state; initial full page token
// binds trajectory bytes, not merely compact summary. Never auto retries.
import {viewToken} from '../m11-g1-single-world-research/streaming-fingerprint.mjs';
const assert=(c,m)=>{if(!c)throw Error(m)},I=Number.isSafeInteger,enc=new TextEncoder();
export const PAGE_CACHE_VERSION='soundrium.g1.detail-page-lru.research.v1';
export function createDetailCache(provider,{root,pageTokens,maxPages=2,maxBytes=3*1024*1024,maxPageBytes=4*1024*1024}={}){
 assert(I(maxPages)&&maxPages>=0&&maxPages<=4&&I(maxBytes)&&maxBytes>=0&&maxBytes<=8*1024*1024&&I(maxPageBytes)&&maxPageBytes>0&&maxPageBytes<=8*1024*1024,'detail cache bounds');
 const cache=new Map();let bytes=0,hits=0,misses=0,evictions=0;
 function clear(){cache.clear();bytes=0;}
 function stats(){return {version:PAGE_CACHE_VERSION,pages:cache.size,rows:[...cache.values()].reduce((n,p)=>n+p.value.detail.length,0),logicalBytes:bytes,hits,misses,evictions,maxPages,maxBytes,maxPageBytes};}
 async function get(spec){
  try{
   await provider.assertPinned();const key=spec.sourceHash+':'+spec.startSecond,expected=pageTokens.get(key);assert(expected,'unknown pinned detail page');
   if(cache.has(key)){const p=cache.get(key);cache.delete(key);cache.set(key,p);hits++;await provider.assertPinned();return p.value;}
   misses++;const value=await provider.readPage(spec);
   assert(Array.isArray(value?.core)&&Array.isArray(value?.detail)&&value.detail.length===spec.endSecond-spec.startSecond&&value.core.length===value.detail.length&&viewToken([root,spec,'detail'],value.detail)===expected.detail&&viewToken([root,spec,'core'],value.core)===expected.core,'full detail/core page token mismatch');
   const size=enc.encode(JSON.stringify(value)).byteLength;assert(size<=maxPageBytes,'full detail page byte capacity held');
   await provider.assertPinned();
   if(maxPages>0&&size<=maxBytes){while(cache.size>=maxPages||bytes+size>maxBytes){const first=cache.keys().next().value,p=cache.get(first);cache.delete(first);bytes-=p.size;evictions++;}cache.set(key,{value,size});bytes+=size;}
   return value;
  }catch(e){clear();throw e;}
 }
 return Object.freeze({get,clear,stats});
}
