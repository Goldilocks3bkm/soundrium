// Independent T/L numeric ledger. The only writer is scan(), which directly
// invokes the borrowed C store's actual verification API and reads pinned C
// pages. No caller-supplied proof/append/publish authority, no geometry, ruler,
// raw writes or PCM output. Hot suffix reuse is in-memory only; C full cold
// verification still precedes every scan until its API offers opaque hot proof.
import {canonicalObservationData as canonical} from './m10-live-observation-store.mjs';
import {LIVE_COMPACT_STORE_VERSION,expectedCompactToken,acquireHotCompactPin} from './m10-live-compact-observation-concurrent-research.mjs';
import {LIVE_COMPACT_BLOCK_VERSION,compactBlockOriginAnchor,aggregateCompactBlock} from './m10-live-compact-block-aggregate.mjs';
import {LIVE_JOURNAL_VERSION,MAX_EPOCH_SECONDS} from './m10-live-journal.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_COMPACT_BLOCK_STORE_VERSION='soundrium.live-compact-block-store.v1';
export const LIVE_COMPACT_BLOCK_STORE_DB='soundrium-live-compact-block-concurrent-research-v1';
export const MAX_BLOCK_RECORD_BYTES=128*1024;
export const MAX_BLOCK_EPOCH_BYTES=64*1024*1024;
export const MAX_BLOCK_PAGE_ROWS=8;
export const MAX_BLOCK_PAGE_BYTES=MAX_BLOCK_RECORD_BYTES*(MAX_BLOCK_PAGE_ROWS+1);
const SCALES=[5,30],I=Number.isSafeInteger,F=Number.isFinite,N=x=>I(x)&&x>=0,positive=x=>I(x)&&x>0,H=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),ID=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)},clone=structuredClone,eq=(a,b)=>canonical(a)===canonical(b),enc=new TextEncoder();
const bytes=v=>enc.encode(canonical(v));
const sha=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
const digest=(tag,v)=>sha(bytes([LIVE_COMPACT_BLOCK_STORE_VERSION,tag,v]));
const exact=(v,k)=>v&&Object.keys(v).sort().join('|')===k.slice().sort().join('|');
const key=(s,e)=>{assert(ID(s)&&ID(e),'Invalid T/L epoch');return [s,e]};
const metaKeys=['version','sessionId','epoch','rawOriginRoot','compactOriginRoot','compactRowVersion','blockVersion','sampleRate','channels','maxBytes','originRoot','revision','rowBytes','heads','metadataDigest'];
const headKeys=['scaleSeconds','count','root','cAnchor','rowBytes'];
const recKeys=['version','sessionId','epoch','scaleSeconds','index','previousRoot','blockDigest','block','root','recordBytes'];
function originPayload(m){return {sessionId:m.sessionId,epoch:m.epoch,rawOriginRoot:m.rawOriginRoot,compactOriginRoot:m.compactOriginRoot,compactRowVersion:m.compactRowVersion,blockVersion:m.blockVersion,sampleRate:m.sampleRate,channels:m.channels,maxBytes:m.maxBytes};}
const headHash=m=>{const {metadataDigest,...rest}=m;return digest('head',rest)};
const recHash=r=>{const {root,recordBytes,...rest}=r;return digest('stored-block',rest)};
const blockHash=b=>{const {blockDigest,...v}=b;return sha(bytes([LIVE_COMPACT_BLOCK_VERSION,'aligned-block',v]))};
const scaleRoot=(originRoot,scaleSeconds)=>digest('scale-origin',{originRoot,scaleSeconds});
const headToken=m=>({originRoot:m.originRoot,revision:m.revision,metadataDigest:m.metadataDigest});
const mapKey=m=>[m.sessionId,m.epoch];
function sameScope(m,c){return m.sessionId===c.rawOrigin.sessionId&&m.epoch===c.rawOrigin.epoch&&m.rawOriginRoot===c.rawOrigin.originRoot&&m.compactOriginRoot===c.originRoot&&m.compactRowVersion===c.rowVersion&&m.sampleRate===c.rawOrigin.sampleRate&&m.channels===c.rawOrigin.channels;}
async function validMeta(m){
 assert(exact(m,metaKeys)&&m.version===LIVE_COMPACT_BLOCK_STORE_VERSION&&ID(m.sessionId)&&ID(m.epoch)&&H(m.rawOriginRoot)&&H(m.compactOriginRoot)&&typeof m.compactRowVersion==='string'&&m.blockVersion===LIVE_COMPACT_BLOCK_VERSION&&positive(m.sampleRate)&&m.sampleRate>=8000&&m.sampleRate<=192000&&[1,2].includes(m.channels)&&positive(m.maxBytes)&&m.maxBytes<=MAX_BLOCK_EPOCH_BYTES&&H(m.originRoot)&&H(m.metadataDigest)&&N(m.revision)&&N(m.rowBytes)&&m.rowBytes<=m.maxBytes&&exact(m.heads,['5','30']),'Invalid T/L metadata');
 assert(await digest('origin',originPayload(m))===m.originRoot&&await headHash(m)===m.metadataDigest,'T/L origin or head digest mismatch');
 let total=0,count=0;
 for(const scale of SCALES){const h=m.heads[scale],a=h?.cAnchor;
  assert(exact(h,headKeys)&&h.scaleSeconds===scale&&N(h.count)&&h.count<=Math.floor(MAX_EPOCH_SECONDS/scale)&&H(h.root)&&N(h.rowBytes)&&a?.originRoot===m.compactOriginRoot&&a.count===h.count*scale&&H(a.root)&&H(a.metadataDigest)&&N(a.rowBytes),'Invalid T/L scale head');
  if(h.count===0)assert(h.rowBytes===0&&h.root===await scaleRoot(m.originRoot,scale)&&a.receipt===null,'Invalid empty T/L head');
  else assert(h.rowBytes>0&&a.receipt?.verifiedFrames>=a.count*m.sampleRate,'Invalid T/L head support');
  count+=h.count;total+=h.rowBytes;
 }
 assert(count===m.revision&&total===m.rowBytes,'T/L head count/bytes mismatch');return m;
}
async function makeOrigin(c,maxBytes){
 const r=c.rawOrigin,m={version:LIVE_COMPACT_BLOCK_STORE_VERSION,sessionId:r.sessionId,epoch:r.epoch,rawOriginRoot:r.originRoot,compactOriginRoot:c.originRoot,compactRowVersion:c.rowVersion,blockVersion:LIVE_COMPACT_BLOCK_VERSION,sampleRate:r.sampleRate,channels:r.channels,maxBytes,originRoot:null,revision:0,rowBytes:0,heads:{},metadataDigest:null};
 m.originRoot=await digest('origin',originPayload(m));const a=await compactBlockOriginAnchor(c);
 for(const scale of SCALES)m.heads[scale]={scaleSeconds:scale,count:0,root:await scaleRoot(m.originRoot,scale),cAnchor:clone(a),rowBytes:0};
 m.metadataDigest=await headHash(m);return m;
}
// Lossless persisted representation. Exact raw 50ms energies are stored
// once; frame ranges, sample counts, RMS and relative RMS are deterministic
// functions of the unchanged native block scope and shape peak. The expanded
// block must reproduce E2's immutable blockDigest; no quantization/reanalysis.
function packBlock(b){
 const {bins,relativeRms,...shape}=b.shape;
 return {...b,shape:{...shape,packing:'native-floor-energy-v1',binSumSquares:bins.map(x=>x.sumSquares)}};
}
function expandBlock(b){
 const shape=b?.shape,{sampleRate:rate,channels,startFrame,scaleSeconds}=b.support;
 assert(shape?.packing==='native-floor-energy-v1'&&Array.isArray(shape.binSumSquares)&&shape.binSumSquares.length===20*scaleSeconds&&shape.binSumSquares.every(x=>F(x)&&x>=0)&&!Object.hasOwn(shape,'bins')&&!Object.hasOwn(shape,'relativeRms'),'Invalid packed T/L shape');
 const {packing,binSumSquares,...rest}=shape,bins=binSumSquares.map((energy,i)=>{
  const sec=Math.floor(i/20),j=i%20,a=startFrame+sec*rate+Math.floor(j*rate/20),end=startFrame+sec*rate+Math.floor((j+1)*rate/20),sampleCount=(end-a)*channels;
  return {startFrame:a,endFrame:end,sumSquares:energy,sampleCount,rms:Math.sqrt(energy/sampleCount)};
 });
 return {...b,shape:{...rest,bins,relativeRms:shape.valid?bins.map(x=>x.rms/shape.peakRms):null}};
}
async function validRecord(m,r,scale,index){
 assert(exact(r,recKeys)&&r.version===LIVE_COMPACT_BLOCK_STORE_VERSION&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&r.scaleSeconds===scale&&r.index===index&&N(index)&&H(r.previousRoot)&&H(r.root)&&H(r.blockDigest)&&positive(r.recordBytes)&&r.recordBytes<=MAX_BLOCK_RECORD_BYTES&&bytes(r).byteLength===r.recordBytes&&await recHash(r)===r.root,'Corrupt persisted T/L block');
 const b=expandBlock(r.block),s=b?.support;
 assert(b.version===LIVE_COMPACT_BLOCK_VERSION&&b.geometryAdmitted===false&&b.independentAnalysisEquivalent===false&&b.blockDigest===r.blockDigest&&await blockHash(b)===b.blockDigest&&s.originRoot===m.compactOriginRoot&&s.rawOriginRoot===m.rawOriginRoot&&s.sessionId===m.sessionId&&s.epoch===m.epoch&&s.sampleRate===m.sampleRate&&s.channels===m.channels&&s.scaleSeconds===scale&&s.startFrame===index*scale*m.sampleRate&&s.endFrame===s.startFrame+scale*m.sampleRate&&s.cBefore.count===index*scale&&s.cAfter.count===(index+1)*scale&&s.members.length===scale,'Invalid persisted T/L block support');
 return {...r,block:b};
}
function applyRecord(m,r){
 const scale=r.scaleSeconds,h=m.heads[scale],b=r.block;
 assert(r.index===h.count&&r.previousRoot===h.root&&eq(b.support.cBefore,h.cAnchor),'T/L scale CAS anchor mismatch');
 assert(m.rowBytes+r.recordBytes<=m.maxBytes&&h.count<Math.floor(MAX_EPOCH_SECONDS/scale),'T/L capacity held; C and raw preserved');
 return {...m,revision:m.revision+1,rowBytes:m.rowBytes+r.recordBytes,heads:{...m.heads,[scale]:{scaleSeconds:scale,count:h.count+1,root:r.root,cAnchor:b.support.cAfter,rowBytes:h.rowBytes+r.recordBytes}}};
}
async function makeRecord(m,b){
 const scale=b.support.scaleSeconds,h=m.heads[scale],r={version:LIVE_COMPACT_BLOCK_STORE_VERSION,sessionId:m.sessionId,epoch:m.epoch,scaleSeconds:scale,index:h.count,previousRoot:h.root,blockDigest:b.blockDigest,block:packBlock(b),root:null,recordBytes:0};
 r.root=await recHash(r);for(let i=0;i<8&&r.recordBytes!==bytes(r).byteLength;i++)r.recordBytes=bytes(r).byteLength;
 assert(r.recordBytes<=MAX_BLOCK_RECORD_BYTES,'T/L block record capacity held');
 const expanded=await validRecord(m,r,scale,h.count);assert(eq(expanded.block,b),'T/L lossless packing round-trip mismatch');return r;
}
function validateProof(p,s,e){
 const c=p?.meta,r=p?.verifiedRawReceipt;
 assert(p?.locallyVerified===true&&p.numericAuthenticityVerified===false&&c?.version===LIVE_COMPACT_STORE_VERSION&&p.verifiedRows===c.count&&p.verifiedCBytes===c.rowBytes&&c.rawOrigin?.sessionId===s&&c.rawOrigin.epoch===e&&r?.version===LIVE_JOURNAL_VERSION&&r.sessionId===s&&r.epoch===e&&r.sampleRate===c.rawOrigin.sampleRate&&r.channels===c.rawOrigin.channels&&r.firstContextFrame===c.rawOrigin.firstContextFrame&&r.verifiedFrames>=c.analyzedThroughFrame&&r.verifiedFrames<=c.rawOrigin.maxFrames&&H(r.root)&&N(r.revision)&&r.unknownTail===(r.state!=='complete'),'Missing actual verified C/raw head');
}
function nowState(m,p){
 const C=p.meta.count,raw=p.verifiedRawReceipt,rate=m.sampleRate;
 return {version:LIVE_COMPACT_BLOCK_STORE_VERSION,compactRows:C,compactOriginRoot:m.compactOriginRoot,compactRoot:p.meta.root,compactThroughFrame:p.meta.analyzedThroughFrame,rawRoot:raw.root,verifiedRawFrames:raw.verifiedFrames,
  rawResidualFrames:raw.verifiedFrames%rate,unprocessedCompleteSeconds:Math.floor(raw.verifiedFrames/rate)-C,rawState:raw.state,knownGap:clone(raw.knownGap),unknownTail:raw.unknownTail,
  T:{count:m.heads[5].count,root:m.heads[5].root,throughFrame:m.heads[5].count*5*rate,remainingCompleteCSeconds:C-m.heads[5].count*5},
  L:{count:m.heads[30].count,root:m.heads[30].root,throughFrame:m.heads[30].count*30*rate,remainingCompleteCSeconds:C-m.heads[30].count*30},rowBytes:m.rowBytes,geometryAdmitted:false};
}
export function createLiveCompactBlockStore({compactStore,indexedDB=globalThis.indexedDB,name=LIVE_COMPACT_BLOCK_STORE_DB,maxBytes=MAX_BLOCK_EPOCH_BYTES}={}){
 assert(compactStore&&['verify','readPage','metadata'].every(k=>typeof compactStore[k]==='function')&&indexedDB&&positive(maxBytes)&&maxBytes<=MAX_BLOCK_EPOCH_BYTES,'T/L store needs actual C verifier and bounded capacity');
 let opening=null,closed=false,busy=false,trusted=null;
 function db(){
  assert(!closed,'T/L store closed');return opening??=new Promise((resolve,reject)=>{
   let blocked=false;const q=indexedDB.open(name,1);
   q.onupgradeneeded=()=>{q.result.createObjectStore('epochs',{keyPath:['sessionId','epoch']});q.result.createObjectStore('blocks',{keyPath:['sessionId','epoch','scaleSeconds','index']})};
   q.onerror=()=>{opening=null;reject(q.error)};q.onblocked=()=>{blocked=true;opening=null;reject(Error('T/L DB blocked'))};
   q.onsuccess=()=>{if(closed||blocked){q.result.close();return}q.result.onversionchange=()=>{q.result.close();opening=null;trusted=null};resolve(q.result)};
  })
 }
 async function tx(stores,mode,work,signal){
  checkAbort(signal);const d=await db();checkAbort(signal);return new Promise((resolve,reject)=>{
   let t;try{t=d.transaction(stores,mode,{durability:'strict'})}catch{t=d.transaction(stores,mode)}
   let output,error;const fail=e=>{error??=e;try{t.abort()}catch{}},abort=()=>{const e=Error('T/L transaction aborted');e.name='AbortError';fail(e)},clean=()=>signal?.removeEventListener('abort',abort);
   t.onabort=()=>{clean();reject(error??t.error??Error('T/L transaction failed'))};t.oncomplete=()=>{clean();resolve(output)};
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return}
   const s=n=>t.objectStore(n),get=(n,k,cb)=>{const q=s(n).get(k);q.onsuccess=()=>{try{cb(q.result)}catch(e){fail(e)}}};
   try{work({s,get,result:x=>{output=x},durability:t.durability??'unknown'})}catch(e){fail(e)}
  });
 }
 const getBlock=(k,scale,index,signal)=>tx(['blocks'],'readonly',({get,result})=>get('blocks',[...k,scale,index],result),signal);
 async function metadata(s,e,{signal}={}){const m=await tx(['epochs'],'readonly',({get,result})=>get('epochs',key(s,e),x=>result(x??null)),signal);return m?validMeta(m):null}
 async function origin(c,signal){
  const proposed=await makeOrigin(c,maxBytes),k=mapKey(proposed);
  const m=await tx(['epochs'],'readwrite',({s,get,result})=>get('epochs',k,old=>{if(old){assert(old.originRoot===proposed.originRoot,'T/L origin/configuration changed');result(old);}else{s('epochs').add(proposed);result(proposed);}}),signal);
  return validMeta(m);
 }
 // Internal only. Private scan's frozen proof and candidate never enter from
 // public callers. Revision/row bytes and both heads share one transaction.
 async function append(m,b,signal){
  const r=await makeRecord(m,b),next=applyRecord(m,r);next.metadataDigest=await headHash(next);checkAbort(signal);
  const out=await tx(['epochs','blocks'],'readwrite',({s,get,result,durability})=>get('epochs',mapKey(m),actual=>{
   assert(actual&&eq(headToken(actual),headToken(m)),'Stale T/L writer; reverify required');
   get('blocks',[...mapKey(m),r.scaleSeconds,r.index],old=>{assert(!old,'Unexpected T/L existing index; cold verify required');s('blocks').add(r);s('epochs').put(next);result({meta:next,record:r,durability});});
  }),signal);
  await validMeta(out.meta);return out;
 }
 // One C page plus at most 30 distinct C records (the L buffer includes T
 // suffix whenever both active); no old-block accumulation. The callback
 // validates/replays or appends each complete block before dropping it.
 async function traverse(c,anchors,until,consume,signal){
  const counts={5:anchors[5].count,30:anchors[30].count},buffers={5:[],30:[]};
  let cursor=Math.min(counts[5],counts[30]),prev=anchors[counts[5]<=counts[30]?5:30].root,seen=0,maxBuffered=0;
  while(cursor<until){
   checkAbort(signal);const page=await compactStore.readPage(c.rawOrigin.sessionId,c.rawOrigin.epoch,{snapshot:c,cursorSeq:cursor,limit:Math.min(32,until-cursor),signal});
   assert(page.prefixRoot===c.root&&page.prefixRevision===c.revision&&page.cursorSeq===cursor&&page.records.length>0&&page.records.length<=32,'T/L C page scope mismatch');
   for(const r of page.records){
    checkAbort(signal);assert(r.seq===cursor&&r.previousRoot===prev,'T/L C suffix anchor mismatch');prev=r.root;cursor++;seen++;
    for(const scale of SCALES){
     if(r.seq<counts[scale]){if(r.seq+1===counts[scale])assert(r.root===anchors[scale].root,'T/L overlapping scale anchor mismatch');continue;}
     const batch=buffers[scale];batch.push(r);maxBuffered=Math.max(maxBuffered,batch.length);
     if(batch.length===scale){const o=await aggregateCompactBlock({snapshot:c,anchor:anchors[scale],records:batch,scaleSeconds:scale,signal});anchors[scale]=o.nextAnchor;await consume(o.block);buffers[scale]=[];}
    }
   }
   assert(page.lastRoot===prev&&page.nextCursor===(cursor<c.count?cursor:null),'T/L C page final anchor mismatch');
  }
  assert(cursor===until&&(until!==c.count||prev===c.root),'T/L C scan end mismatch');
  return {seen,maxBuffered,anchors,remaining:{5:buffers[5].length,30:buffers[30].length}};
 }
 async function scan(s,e,{signal,onProgress=()=>{}}={}){
  key(s,e);assert(!closed&&!busy&&typeof onProgress==='function','T/L scan busy or closed');busy=true;
  const oldTrust=trusted;trusted=null;let committed=0,replayed=0,readRows=0,maxBuffered=0;
  try{
   // No user-deserialized authority accepted. C verifier must check actual
   // raw + persisted C history; this pin is kept inside this call.
   const pin=await acquireHotCompactPin(compactStore,s,e,{signal});pin.guard();const proof=pin.proof;checkAbort(signal);validateProof(proof,s,e);const c=clone(proof.meta);
   let m=await origin(c,signal);assert(sameScope(m,c)&&m.heads[5].cAnchor.count<=c.count&&m.heads[30].cAnchor.count<=c.count,'T/L extends beyond actual C prefix');
   const warm=oldTrust&&pin.mode!=='cold-full'&&oldTrust.cGeneration===pin.generation&&eq(oldTrust.token,headToken(m))&&oldTrust.compactOriginRoot===c.originRoot&&oldTrust.cCount<=c.count;
   if(!warm){
    // Verify BOTH existing scale histories against actual C before admitting
    // any new row. Store content equality checked, not only stored hashes.
    const start=await makeOrigin(c,m.maxBytes),replay={...start,heads:{...start.heads}};
    let simulated=replay;
    const stop=Math.max(m.heads[5].cAnchor.count,m.heads[30].cAnchor.count);
    if(stop>0){
     const a=await traverse(c,{5:clone(start.heads[5].cAnchor),30:clone(start.heads[30].cAnchor)},stop,async b=>{
      const scale=b.support.scaleSeconds,h=simulated.heads[scale];
      if(h.count>=m.heads[scale].count)return;
      const r=await getBlock(mapKey(m),scale,h.count,signal);assert(r,'Missing persisted T/L block');
      const expanded=await validRecord(m,r,scale,h.count);assert(eq(expanded.block,b),'Stored T/L block differs from actual C derivation');
      simulated=applyRecord(simulated,r);replayed++;
     },signal);readRows+=a.seen;maxBuffered=Math.max(maxBuffered,a.maxBuffered);
    }
    simulated.metadataDigest=await headHash(simulated);assert(eq(simulated,m),'T/L cold replay head mismatch');
   }
   const result=await traverse(c,{5:clone(m.heads[5].cAnchor),30:clone(m.heads[30].cAnchor)},c.count,async b=>{
    pin.guard();const out=await append(m,b,signal);pin.guard();m=out.meta;committed++;
    // Caller only receives a compact progress state, never mutable authority.
    await onProgress({committed,scaleSeconds:b.support.scaleSeconds,throughFrame:b.support.endFrame,state:nowState(m,proof)});checkAbort(signal);
   },signal);
   readRows+=result.seen;maxBuffered=Math.max(maxBuffered,result.maxBuffered);
   assert(eq(result.anchors[5],m.heads[5].cAnchor)&&eq(result.anchors[30],m.heads[30].cAnchor)&&m.heads[5].count===Math.floor(c.count/5)&&m.heads[30].count===Math.floor(c.count/30),'Incomplete T/L aligned scan');
   pin.guard();const actual=await metadata(s,e,{signal}),cNow=await compactStore.metadata(s,e,{signal});await pin.checkHead();
   // A real C append after the verified pin is fine. Same count must be the
   // identical head. A reset/rollback or different origin is not fine.
   assert(eq(headToken(actual),headToken(m))&&cNow.originRoot===c.originRoot&&cNow.count>=c.count&&(cNow.count!==c.count||eq(expectedCompactToken(cNow),expectedCompactToken(c))),'T/L or C changed incompatibly; reverify');
   trusted={token:headToken(m),compactOriginRoot:c.originRoot,cCount:c.count,cGeneration:pin.generation};
   return {meta:m,state:nowState(m,proof),committed,replayed,readRows,maxBuffered,mode:warm?'verified-prefix-suffix':'cold-replay',cVerification:pin.mode,cHotMetrics:pin.metrics,locallyVerified:true,numericAuthenticityVerified:false};
  }finally{busy=false;}
 }
 async function readPage(s,e,{scaleSeconds,cursor=0,limit=MAX_BLOCK_PAGE_ROWS,snapshot=null,signal}={}){
  assert(SCALES.includes(scaleSeconds)&&positive(limit)&&limit<=MAX_BLOCK_PAGE_ROWS,'Invalid T/L page scale or limit');
  const actual=await metadata(s,e,{signal});assert(actual,'Unknown T/L epoch');
  const m=snapshot?await validMeta(clone(snapshot)):actual,h=m.heads[scaleSeconds],cur=actual.heads[scaleSeconds];
  assert(m.sessionId===s&&m.epoch===e&&m.originRoot===actual.originRoot&&h.count<=cur.count&&(h.count!==cur.count||eq(h,cur))&&N(cursor)&&cursor<=h.count,'Invalid T/L page snapshot/cursor');
  const end=Math.min(h.count,cursor+limit),stored=await tx(['blocks'],'readonly',({get,result})=>{
   let i=Math.max(0,cursor-1);const rows=[],next=()=>{if(i>=end){result(rows);return}get('blocks',[s,e,scaleSeconds,i++],r=>{assert(r,'Missing T/L page record');rows.push(r);next()})};next();
  },signal);
  let prev=await scaleRoot(m.originRoot,scaleSeconds),anchor=null,index=cursor,rows=stored;
  if(cursor){anchor=await validRecord(m,stored[0],scaleSeconds,cursor-1);prev=anchor.root;rows=stored.slice(1);}
  for(let i=0;i<rows.length;i++){const r=rows[i]=await validRecord(m,rows[i],scaleSeconds,index++);assert(r.previousRoot===prev,'T/L page chain mismatch');prev=r.root;}
  assert(index===end&&(end!==h.count||prev===h.root)&&stored.reduce((n,r)=>n+r.recordBytes,0)<=MAX_BLOCK_PAGE_BYTES,'T/L page boundary/cap mismatch');
  return {records:rows,anchor,cursor,nextCursor:end<h.count?end:null,lastRoot:prev,scaleRoot:h.root,scaleCount:h.count,recordBytesBasis:'persisted-v1-energy-packed-canonical',verified:'local block digests and adjacent chain only'};
 }
 async function close(){assert(!busy,'Wait for T/L scan before close');closed=true;trusted=null;(await opening?.catch(()=>null))?.close();opening=null;}
 return Object.freeze({scan,metadata,readPage,close,get busy(){return busy}});
}
