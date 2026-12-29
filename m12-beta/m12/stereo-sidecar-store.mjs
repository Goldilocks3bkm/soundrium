// A separate, versioned supplement ledger. Never edits the existing D world,
// original bytes or portable v3 body. A caller may expose the resulting
// independent overlay only with its own source and receipt witnesses.
import {observeStereoSidecar,VERSION} from './stereo-sidecar.mjs';
import {pageDigest} from '../m11-live-v4/m11-g2-long-research/paged-source.mjs';
import {checkAbort} from '../long-source-io.mjs';
export const DB_NAME='soundrium-m12-stereo-research-v1';
const need=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),key=(h,s)=>h+':'+s;
export function createStereoSidecarStore({factory=globalThis.indexedDB,name=DB_NAME}={}){
 need(factory&&name.startsWith('soundrium-m12-stereo-'),'isolated stereo store required');let connection=null;
 const db=()=>connection??=new Promise((res,rej)=>{const r=factory.open(name,1);r.onupgradeneeded=()=>{r.result.createObjectStore('sources',{keyPath:'key'});r.result.createObjectStore('pages',{keyPath:'key'});};r.onsuccess=()=>res(r.result);r.onerror=()=>{connection=null;rej(r.error)};r.onblocked=()=>{connection=null;rej(Error('stereo store blocked'))};});
 async function tx(names,mode,work){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(names,mode);let out,error;const fail=e=>{error=e;try{t.abort()}catch{}};t.onabort=()=>rej(error??t.error??Error('stereo transaction aborted'));t.onerror=()=>{};t.oncomplete=()=>res(out);const req=(r,fn)=>r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}};try{work({s:n=>t.objectStore(n),req,out:v=>out=v})}catch(e){fail(e)}});}
 const get=(s,k)=>tx([s],'readonly',({s:store,req,out})=>req(store(s).get(k),out));
 async function verifyPage(entry,receipt){const p=await get('pages',key(entry.key,receipt.startSecond));need(p?.sourceHash===entry.key&&p.startSecond===receipt.startSecond&&p.endSecond===receipt.endSecond,'stereo page mismatch');const body={startSecond:p.startSecond,endSecond:p.endSecond,rows:p.rows,macro:p.macro};need(same(await pageDigest(body),{length:receipt.length,sha:receipt.sha}),'stereo page digest mismatch');return p;}
 async function derive(api,hash,{signal,onProgress}={}){
  const {raw,source}=await api.verifiedOriginalForSupplement(hash,{signal});let e=await get('sources',hash);
  if(e){need(e.dEvidenceRoot===source.evidenceRoot&&e.version===VERSION,'stereo source D root changed; separate revision needed');if(e.state==='complete'){need(same(await pageDigest(e.manifest),e.digest),'stereo manifest receipt mismatch');for(const r of e.manifest.receipts)await verifyPage(e,r);return e;}}
  else{e={key:hash,version:VERSION,dEvidenceRoot:source.evidenceRoot,state:'pending',cursor:0,receipts:[]};await tx(['sources'],'readwrite',({s,req,out})=>req(s('sources').get(hash),v=>{need(!v,'stereo source CAS');s('sources').add(e);out(true);}));}
  let final=null;
  for await(const p of observeStereoSidecar(raw,{expectedHash:hash,signal,onProgress})){
   if(p.kind==='stereo-complete'){final=p;break;}checkAbort(signal);
   const receipt={startSecond:p.startSecond,endSecond:p.endSecond,...p.digest};
   if(p.endSecond<=e.cursor){const old=e.receipts.find(r=>r.startSecond===p.startSecond);need(same(receipt,old),'stereo replay differs');await verifyPage(e,old);continue;}
   need(p.startSecond===e.cursor,'stereo observation gap');const next={...e,cursor:p.endSecond,receipts:[...e.receipts,receipt]};
   await tx(['sources','pages'],'readwrite',({s,req,out})=>req(s('sources').get(hash),v=>{need(same(v,e),'stereo page CAS');s('pages').add({key:key(hash,p.startSecond),sourceHash:hash,startSecond:p.startSecond,endSecond:p.endSecond,rows:p.rows,macro:p.macro});s('sources').put(next);out(true);}));e=next;
  }
  need(final&&same(final.manifest.receipts,e.receipts)&&same(final.manifest.header,source.header)&&same(await pageDigest(final.manifest),final.digest),'stereo final receipt mismatch');
  const next={...e,state:'complete',manifest:final.manifest,digest:final.digest};checkAbort(signal);const fresh=(await api.catalog()).sources.find(s=>s.sourceHash===hash);need(fresh?.evidenceRoot===e.dEvidenceRoot,'D source changed while supplementing');
  await tx(['sources'],'readwrite',({s,req,out})=>req(s('sources').get(hash),v=>{need(same(v,e),'stereo final CAS');s('sources').put(next);out(true);}));return next;
 }
 async function overlay(packet,scale,{signal}={}){
  const supports=packet?.support?.filter(s=>s.scaleSeconds===scale&&s.state==='observed')??[],bySource=new Map(),witnesses=[],rows=[];
  need([1,5,30].includes(scale)&&typeof packet?.revisionHash==='string'&&!packet.provisional,'confirmed world and scale required');
  for(const s of supports){const x=bySource.get(s.sourceHash)??[];x.push(s);bySource.set(s.sourceHash,x);}
  for(const [hash,supports] of bySource){checkAbort(signal);const d=packet.sourceEvidence.find(x=>x.sourceHash===hash),e=await get('sources',hash);
   if(!e||e.state!=='complete'||e.dEvidenceRoot!==d?.evidenceRoot){for(const s of supports)rows.push({ownerId:s.id,state:'unmeasured',observation:null});continue;}
   need(same(await pageDigest(e.manifest),e.digest),'stereo manifest digest mismatch');witnesses.push({sourceHash:hash,dEvidenceRoot:e.dEvidenceRoot,stereoRoot:e.digest.sha,version:VERSION});
   const cached=new Map();
   for(const s of supports){
    checkAbort(signal);const pageStart=Math.floor(s.startFrame/s.rate/30)*30,receipt=e.receipts.find(r=>r.startSecond===pageStart);
    need(receipt,'missing stereo support receipt');let p=cached.get(pageStart);if(!p){p=await verifyPage(e,receipt);cached.clear();cached.set(pageStart,p);}
    const o=[...p.rows,...p.macro].find(r=>r.support.scaleSeconds===scale&&r.support.startFrame===s.startFrame&&r.support.endFrame===s.endFrame&&r.support.rate===s.rate);
    need(o,'missing stereo measurement in confirmed support');rows.push({ownerId:s.id,state:o.valid?'observed':'unavailable',observation:o});
   }
  }
  return {version:'soundrium.m12.stereo-overlay.v1',worldRevision:packet.revisionHash,scaleSeconds:scale,witnesses,rows,physicalLocalization:false,canonicalDUnchanged:true};
 }
 async function close(){const d=await connection;d?.close();connection=null;}
 return {derive,overlay,close};
}
