// Opt-in experiment: existing CPU painter receives its input from bounded
// verified native observation suffixes retained inside the SAME Worker.
import './m10-live-offscreen-painter-worker.mjs';
import {createLiveArtPrefixInputCache} from './m10-live-art-prefix-input.mjs';
import {canonicalObservationData} from './m10-live-observation-store.mjs';
const VERSION='soundrium.live-offscreen-painter.v1',painter=self.onmessage,assert=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>canonicalObservationData(a)===canonicalObservationData(b);
let cache=null,epochToken=null,prefixBusy=false;
self.onmessage=async event=>{
 const e=event.data;
 if(!e?.type?.startsWith('prefix-')){if(e?.type==='init'&&epochToken===null&&e.version===VERSION&&/^[A-Za-z0-9_-]{1,100}$/.test(e.epochToken))epochToken=e.epochToken;return painter(event);}
 const reply=(result)=>self.postMessage({version:VERSION,epochToken,requestId:e.requestId,result});
 try{
  assert(e.version===VERSION&&epochToken!==null&&e.epochToken===epochToken,'Foreign prefix Worker epoch');
  if(e.type==='prefix-init'){assert(!cache&&!prefixBusy,'Already initialized');cache=createLiveArtPrefixInputCache({descriptor:e.descriptor,seed:e.seed??177,maxObservations:e.maxObservations??360});reply(cache.state());return;}
  assert(cache,'Prefix Worker not initialized');
  if(e.type==='prefix-status'){reply(cache.state());return;}
  assert(!prefixBusy,'Prefix transfer busy');prefixBusy=true;
  try{
   if(e.type==='prefix-begin'){reply(await cache.begin(e.metadata,{expectedBase:e.expectedBase}));return;}
   if(e.type==='prefix-page'){reply(await cache.pushPage(e.page));return;}
   if(e.type==='prefix-finish'){reply(cache.finish());return;}
   if(e.type==='prefix-discard'){reply(cache.discard());return;}
   if(e.type==='prefix-prepare'){
    assert(same(cache.state().head,e.expectedHead),'Stale requested verified prefix');
    const input=cache.artInput(e.lens??'detail');
    // Preserve painter's visual transaction and exact stage ID. No old rows
    // cross Worker boundary, and no canonical cache head is visual commit.
    return await painter({data:{...e,type:'prepare',input}});
   }
   throw Error('Unknown prefix command');
  }finally{prefixBusy=false;}
 }catch(error){self.postMessage({version:VERSION,epochToken,requestId:e.requestId,error:String(error?.message??error)});}
};
