// Detached read-only performance research. All async receipt/hash validation
// happens after a single IndexedDB transaction captures a consistent page.
import {DB_NAME,STORES,seal,rulersForSources,verifyPage,VERSION} from '../m11-g2-long-storage-research/model.mjs';
import {unpackCore} from '../m11-g2-long-storage-research/packed-core.mjs';
import {equal} from '../m11-g1-storage-bridge-research/manifest.mjs';
const need=(x,m)=>{if(!x)throw Error(m)},abortSignal=s=>{if(s?.aborted)throw Object.assign(Error('snapshot read aborted'),{name:'AbortError'});};
function openReadonly(factory,{signal,timeout=30000}={}){
 abortSignal(signal);
 return new Promise((resolve,reject)=>{
  let request,settled=false,absent=false;
  const finish=(e,v)=>{if(settled){v?.close?.();return;}settled=true;clearTimeout(timer);e?reject(e):resolve(v);};
  const timer=setTimeout(()=>finish(Error('snapshot open timeout')),timeout);
  try{request=factory.open(DB_NAME);}catch(e){finish(e);return;}
  request.onupgradeneeded=()=>{absent=true;request.transaction.abort();};
  request.onblocked=()=>finish(Error('snapshot open blocked'));
  request.onerror=()=>absent?finish(null,null):finish(request.error);
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();if(settled){db.close();return;}if(db.version!==1||!equal([...db.objectStoreNames].sort(),STORES.slice().sort())){db.close();finish(Error('snapshot schema mismatch'));return;}finish(null,db);};
 });
}
async function read(factory,requests,{signal,timeout=30000}={}){
 const db=await openReadonly(factory,{signal,timeout});if(!db)return null;
 try{
  abortSignal(signal);
  return await new Promise((resolve,reject)=>{
   let tx,settled=false,prior;
   const result={};
   const finish=(e,v)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);e?reject(e):resolve(v);};
   const cancel=()=>{prior??=Object.assign(Error('snapshot read aborted'),{name:'AbortError'});try{tx?.abort()}catch{}finish(prior);};
   const timer=setTimeout(()=>{try{tx?.abort()}catch{}finish(Error('snapshot transaction timeout'));},timeout);
   try{tx=db.transaction([...new Set(requests.map(r=>r[1]))],'readonly');}
   catch(e){finish(e);return;}
   signal?.addEventListener('abort',cancel,{once:true});
   tx.onerror=e=>prior??=e.target.error;tx.onabort=()=>finish(prior||tx.error||Error('snapshot read aborted'));tx.oncomplete=()=>finish(prior,result);
   // Queue all synchronous IDB requests now; no awaits or keepalive while
   // transaction is active. Leading/trailing root reads are same snapshot.
   try{for(const [as,store,key] of requests){const req=tx.objectStore(store).get(key);req.onsuccess=()=>{result[as]=req.result??null;};req.onerror=()=>{prior??=req.error;};}}
   catch(e){prior=e;try{tx.abort()}catch{}finish(e);}
  });
 }finally{db.close();}
}
const roots=[['first','manifest','world'],['pendingFirst','pending','active'],['last','manifest','world'],['pendingLast','pending','active']];
// A collecting operation is disjoint from the sealed manifest. A published
// marker is an unresolved ACK and must keep holding all new render adoption.
function sealedReadable(p,m){
 return p===null||!!m&&p?.phase==='collecting'&&p.version===VERSION&&p.setId===m.setId&&p.baseRoot===m.root&&p.baseRevision===m.revision&&!m.sources.some(s=>s.sourceHash===p.sourceHash);
}
function sameRoots(r,m){
 if(!r){need(m===null,'snapshot DB absent');return;}
 need(equal(r.first,m)&&equal(r.last,m)&&equal(r.pendingFirst,r.pendingLast)&&sealedReadable(r.pendingFirst,m),'snapshot root or pending changed');
}
export async function assertHeaderPinned(factory,m,opts){
 const v=await read(factory,roots,opts);sameRoots(v,m);abortSignal(opts?.signal);
}
export async function expectedPublicationReceipts(m){
 const result=new Map();if(!m)return result;
 need(m.version===VERSION&&m.genesisRulers&&typeof m.genesisRulers==='object','v4 append-only ruler manifest required');
 const {root,...f}=m;let previous=await seal({...f,rulers:await rulersForSources(m.genesisRulers,[]),revision:0,sources:[]});
 for(let i=0;i<m.sources.length;i++){
  const source=m.sources[i],next=await seal({...f,rulers:await rulersForSources(m.genesisRulers,m.sources.slice(0,i+1)),revision:i+1,sources:m.sources.slice(0,i+1)});
  result.set(source.sourceHash,{operationId:source.operationId,sourceHash:source.sourceHash,fromRoot:previous.root,toRoot:next.root});previous=next;
 }
 need(previous.root===m.root,'expected cold chain mismatch');return result;
}
export async function readPinnedPage(factory,m,source,receipt,publish,opts={}){
 need(m&&source&&receipt&&publish,'unknown pinned page');
 const r=await read(factory,[
  ...roots.slice(0,2),['core','cores',receipt.key],['detail','details',receipt.key],['publication','receipts',source.operationId],['raw','raw',source.sourceHash],...roots.slice(2)
 ],opts);sameRoots(r,m);need(r&&equal(r.publication,publish),'publication receipt changed');
 need(r.core?.key===receipt.key&&r.detail?.key===receipt.key,'pinned page missing');
 verifyRawBinding(r.raw,source);
 const p={...source,version:VERSION,phase:'published',setId:m.setId,cursor:source.observations};
 const q=await verifyPage(r.detail.page,p,m.rulers,{expectedStart:receipt.detail.startSecond});
 need(equal(q.receipt,receipt)&&equal(q.core,r.core)&&equal(q.detail,r.detail),'pinned exact page receipt mismatch');
 const core=unpackCore(r.core.packed),detail=r.detail.page.fragments;
 need(core.length===detail.length,'pinned page coverage');
 // Async receipt work outside transaction. Re-check current header once.
 await assertHeaderPinned(factory,m,opts);abortSignal(opts.signal);return {core,detail};
}

// External adoption additionally reads every tiny publication receipt in
// one coherent snapshot. No source/detail/PCM pages are reread for this.
export async function assertPublicationChainPinned(factory,m,publish,opts={}){
 if(!m){await assertHeaderPinned(factory,m,opts);return;}
 const requests=m.sources.map((s,i)=>['publication'+i,'receipts',s.operationId]);
 const r=await read(factory,[...roots.slice(0,2),...requests,...roots.slice(2)],opts);sameRoots(r,m);
 for(let i=0;i<m.sources.length;i++)need(equal(r['publication'+i],publish.get(m.sources[i].sourceHash)),'publication receipt chain changed');
 abortSignal(opts.signal);
}

export function verifyRawBinding(row,source){
 need(row?.hash===source.sourceHash&&equal(row.header,source.header),'raw original row/header changed');
 if(source.legacyRef)need(!Object.hasOwn(row,'file')&&!row.rawRef&&equal(row.legacyRef,source.legacyRef),'legacy reference row changed');
 else if(source.rawRef)need(!Object.hasOwn(row,'file')&&!row.legacyRef&&equal(row.rawRef,source.rawRef),'raw reference row changed');
 else need(row.file instanceof Blob&&!Object.hasOwn(row,'rawRef')&&!row.legacyRef&&row.file.size===source.sourceBytes,'raw Blob row changed');
 return row;
}
export async function readRawBindingPinned(factory,m,source,opts={}){
 const r=await read(factory,[...roots.slice(0,2),['raw','raw',source.sourceHash],...roots.slice(2)],opts);sameRoots(r,m);return verifyRawBinding(r?.raw,source);
}
// Read all raw row bindings in one coherent snapshot, never the Blob bytes.
export async function assertRawBindingsPinned(factory,m,opts={}){
 if(!m){await assertHeaderPinned(factory,m,opts);return;}
 const req=m.sources.map((s,i)=>['raw'+i,'raw',s.sourceHash]),r=await read(factory,[...roots.slice(0,2),...req,...roots.slice(2)],opts);sameRoots(r,m);
 for(let i=0;i<m.sources.length;i++)verifyRawBinding(r?.['raw'+i],m.sources[i]);
 abortSignal(opts.signal);
}
