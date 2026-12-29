// Memory-only preview cache. Raw + exact full D remain in their respective
// durable journals. Local recurrence is measured before releasing trajectories.
// This representation is never admitted into a durable world packet.
import {observeStructure} from '../observer-structure.mjs';
import {observePinnedOpenPrefix} from './provisional-prefix-observer.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
export function compactPreviewRow(r){
 const local=observeStructure(r),{trajectory,...motion}=r.observers?.motion??{};
 // Scene contract consumes these exact measured scalars only. The full
 // local curves/trajectory stay derivable from durable raw, not in preview.
 const rhythm=local.rhythm?.valid===true?{valid:true,strongest:local.rhythm.strongest??null}:{valid:false};
 const recurrence=local.recurrence?.valid===true?{valid:true,RR:local.recurrence.RR,DET:local.recurrence.DET,LAM:local.recurrence.LAM}:{valid:false};
 return {...r,previewCompact:true,observers:{...r.observers,motion:r.observers?.motion?motion:null},previewLocalStructure:{rhythm,recurrence}};
}
function compactPage(p){const page={...p,fragments:p.fragments.map(compactPreviewRow)};return {page,bytes:new TextEncoder().encode(JSON.stringify(page)).byteLength};}
export function createProvisionalCache({maxBytes=32*1024*1024}={}){
 need(Number.isSafeInteger(maxBytes)&&maxBytes>0,'preview cache budget');const archive=new Map(),live=new Map();let bytes=0,hits=0,liveMeasured=0,archivedPagesRead=0;
 const discard=entry=>{for(const p of entry.pages)bytes-=p.bytes;};
 function put(entry,p){const c=compactPage(p);need(bytes+c.bytes<=maxBytes,'preview compact memory budget exceeded; raw recording unaffected');entry.pages.push(c);bytes+=c.bytes;}
 function clear(){archive.clear();live.clear();bytes=0;}
 async function* archivePages(id,root,provider){
  let e=archive.get(id);if(e&&e.root!==root){discard(e);archive.delete(id);e=null;}
  if(e?.complete){hits++;for(const p of e.pages)yield p.page;return;}
  if(e){discard(e);archive.delete(id);}e={root,pages:[],complete:false};archive.set(id,e);
  try{for await(const p of provider()){put(e,p);archivedPagesRead++;yield e.pages.at(-1).page;}e.complete=true;}finally{if(!e.complete){discard(e);archive.delete(id);}}
 }
 const priorPin=id=>live.get(id)?.pin??null;
 async function* livePages(journal,pin,opts={}){
  const id=pin.source.id,count=pin.source.frames/pin.source.rate;let e=live.get(id);
  if(!e){e={pin:null,pages:[]};live.set(id,e);}
  let start=0;
  if(e.pin){
   need(e.pin.snapshot.originRoot===id&&e.pin.snapshot.revision<=pin.snapshot.revision,'cached pin changed');
   while(e.pages.length&&e.pages.at(-1).page.endSecond%30!==0&&e.pin.source.frames!==pin.source.frames){const p=e.pages.pop();bytes-=p.bytes;}
   start=e.pages.at(-1)?.page.endSecond??0;
   for(const p of e.pages)yield p.page;
  }
  // Only a complete old tail page can be extended. If the old partial
  // endpoint has not changed, it already represents every known second.
  if(start===count){e.pin=pin;hits++;return;}
  need(start%30===0&&start<count,'cached preview suffix scope');
  try{for await(const p of observePinnedOpenPrefix(journal,pin,{...opts,startSecond:start})){put(e,p);liveMeasured+=p.fragments.length;yield e.pages.at(-1).page;}e.pin=pin;}
  finally{if(e.pin!==pin){discard(e);live.delete(id);}}
 }
 return {archivePages,livePages,priorPin,clear,stats:()=>({bytes,maxBytes,hits,archivedPagesRead,liveMeasured})};
}
