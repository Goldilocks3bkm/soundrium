// Trusted internally generated growth sidecar, separate from core project DB.
// No media I/O, no core writes, no external import. Caller supplies historyOps.
export const GROWTH_STORE_VERSION='soundrium.growth-store.v1';
const DB_NAME='soundrium-growth-sidecar-v1',STORE='growth',KEY='history',HISTORY_VERSION='soundrium.growth-history.v1';
const CAP={events:64,bytes:2*1024*1024,evidence:1200};
const int=Number.isSafeInteger,finite=Number.isFinite,obj=x=>x&&typeof x==='object'&&!Array.isArray(x),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),str=x=>typeof x==='string'&&x.length>0&&x.length<=1024;
const sources=x=>Array.isArray(x)&&x.length<=360&&x.every(hash)&&new Set(x).size===x.length;
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]),prefix=(a,b)=>a.length<=b.length&&a.every((x,i)=>x===b[i]);
const copy=x=>structuredClone(x);
export class GrowthStoreError extends Error{constructor(code,message,cause){super(message,{cause});this.name='GrowthStoreError';this.code=code;}}
const fail=(code,message,cause)=>new GrowthStoreError(code,message,cause);
const must=(q,msg)=>{if(!q)throw fail('corrupt',msg);};
function scan(x,depth=0,count={n:0}){
 must(depth<=32&&++count.n<=2000000,'Growth history object limit exceeded');
 if(x===null||typeof x==='boolean'||finite(x))return;
 if(typeof x==='string'){must(x.length<=65536,'Growth history text too long');return;}
 must(Array.isArray(x)||obj(x),'Growth history contains invalid data');
 if(Array.isArray(x)){must(x.length<=10000,'Growth history list too long');x.forEach(v=>scan(v,depth+1,count));}
 else{must(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null,'Invalid history object');for(const k of Object.keys(x)){must(k.length<=1024&&!['__proto__','prototype','constructor'].includes(k),'Unsafe history key');scan(x[k],depth+1,count);}}
}
function view(v){return obj(v)&&[50,250,1000,5000,30000].includes(v.scaleMs)&&str(v.lens)&&str(v.appearanceVersion)&&str(v.projectionVersion)&&str(v.style)&&['all-records','visible-only','not-observed'].includes(v.scope);}
const unit=x=>finite(x)&&x>=0&&x<=1,materialKeys=['forest','snow','crystal','shore'];
const validWeights=w=>w===null||w===undefined||obj(w)&&materialKeys.every(k=>unit(w[k]))&&Math.abs(materialKeys.reduce((a,k)=>a+w[k],0)-1)<1e-6;
function sameView(a,b){return view(a)&&view(b)&&['scaleMs','lens','appearanceVersion','projectionVersion','style','scope'].every(k=>a[k]===b[k]);}
function calibrationEvidence(c,domain=null){
 if(c===null)return;
 must(obj(c)&&['version','lens','domain'].every(k=>c[k]===null||str(c[k]))&&(c.referenceCount===null||IRevision(c.referenceCount))&&(c.threshold===null||finite(c.threshold)&&c.threshold>=0),'Malformed calibration summary');
 if(domain!==null&&c.domain!==null)must(c.domain===domain,'Calibration summary domain disagreement');
 // Legacy generated v1 sidecars may have no token or explicit null token.
 must(c.contentToken===undefined||c.contentToken===null||hash(c.contentToken),'Invalid calibration content token');
}
function evidence(x,id,allowed,scale){
 must(obj(x)&&x.id===id&&hash(x.sourceHash)&&allowed.includes(x.sourceHash)&&Array.isArray(x.sourceSpan)&&x.sourceSpan.length===2&&x.sourceSpan.every(int)&&x.sourceSpan[0]>=0&&x.sourceSpan[1]>x.sourceSpan[0]&&typeof x.available==='boolean','Invalid history observation evidence');
 must(id===(scale===1000?x.sourceHash+':'+x.sourceSpan[0]+':'+x.sourceSpan[1]:x.sourceHash+':'+scale+'ms:'+x.sourceSpan[0]+':'+x.sourceSpan[1]),'History observation ID does not match source span');
 must((x.position===null&&!x.available)||(Array.isArray(x.position)&&x.position.length===3&&x.position.every(finite)&&x.available),'Invalid history coordinate evidence');
 must(x.mosaic==null||obj(x.mosaic)&&validWeights(x.mosaic.weights)&&validWeights(x.mosaic.individualWeights),'Invalid historical mosaic weights');
 if(x.mosaic?.context!=null)must(obj(x.mosaic.context)&&(x.mosaic.context.mix==null||unit(x.mosaic.context.mix)),'Invalid historical mosaic context');
 if(x.mosaic?.context?.usedNeighbors!=null)must(Array.isArray(x.mosaic.context.usedNeighbors)&&x.mosaic.context.usedNeighbors.length<=8&&x.mosaic.context.usedNeighbors.every(e=>str(e.id)&&finite(e.d)&&e.d>=0&&finite(e.influence)&&e.influence>=0),'Invalid context evidence');
}
function validateEvent(e,g){
 must(obj(e)&&e.version===HISTORY_VERSION&&['append','appearance-change','calibration-change','view-recompute','legacy-gap'].includes(e.kind)&&IRevision(e.beforeRevision)&&e.afterRevision===e.beforeRevision+1&&e.afterRevision===g.revision&&sources(e.beforeSources)&&sources(e.afterSources)&&same(e.afterSources,g.sourceOrder)&&prefix(e.beforeSources,e.afterSources),'Invalid committed history event');
 must(e.kind==='append'?hash(e.sourceHash)&&e.afterSources.length===e.beforeSources.length+1&&e.afterSources.at(-1)===e.sourceHash:e.sourceHash===null&&same(e.beforeSources,e.afterSources),'Invalid history event source order');
 must(typeof e.recordedAt==='string'&&finite(Date.parse(e.recordedAt))&&(e.beforeView===null||view(e.beforeView))&&view(e.afterView)&&['comparable-full-view','partial-or-different-view'].includes(e.coverage),'Invalid history observation view');
 if(e.coverage==='comparable-full-view')must(e.beforeView!==null&&sameView(e.beforeView,e.afterView)&&e.afterView.scope==='all-records','Full comparison without identical full view');
 must(obj(e.counts)&&['added','unsupported','changed','unchanged','unknown'].every(k=>IRevision(e.counts[k]))&&Array.isArray(e.deltas)&&Array.isArray(e.unknown)&&e.deltas.length+e.unknown.length<=CAP.evidence&&IRevision(e.omittedEvidence),'Invalid history evidence counts');
 must(e.deltas.length<=e.counts.added+e.counts.unsupported+e.counts.changed&&e.unknown.length<=e.counts.unknown&&e.deltas.length+e.unknown.length+e.omittedEvidence===e.counts.added+e.counts.unsupported+e.counts.changed+e.counts.unknown,'History counts disagree with retained evidence');
 const ids=new Set(),retained={added:0,unsupported:0,changed:0};
 for(const d of e.deltas){must(obj(d)&&str(d.id)&&['added','unsupported','changed'].includes(d.status)&&Array.isArray(d.changes)&&d.changes.every(str),'Malformed history delta');must(!ids.has(d.id),'Duplicate history evidence ID');ids.add(d.id);retained[d.status]++;
 evidence(d.after,d.id,e.afterSources,e.afterView.scaleMs);
 if(d.status==='added')must(d.after.available===true,'Added history observation unavailable');
 if(d.status==='unsupported')must(d.after.available===false,'Unsupported history observation claims anchor');
 if(d.status==='changed')must(d.changes.length>0,'Changed history observation lacks reason');
 if(d.status==='changed'){evidence(d.before,d.id,e.beforeSources,e.beforeView?.scaleMs??e.afterView.scaleMs);must(d.before.sourceHash===d.after.sourceHash&&same(d.before.sourceSpan,d.after.sourceSpan),'History source interval changed');}else must(d.before===null&&d.after.sourceHash===e.sourceHash,'Malformed added evidence');}
 for(const k of Object.keys(retained))must(retained[k]<=e.counts[k],'History status counts disagree');
 for(const u of e.unknown){
  must(obj(u)&&str(u.id)&&str(u.reason),'Malformed missing history evidence');
  must(!ids.has(u.id),'Duplicate history evidence ID');ids.add(u.id);
  if(u.beforeCalibration!==undefined)calibrationEvidence(u.beforeCalibration);
  if(u.afterCalibration!==undefined)calibrationEvidence(u.afterCalibration);
 }
 must(Array.isArray(e.calibrationChanges)&&e.calibrationChanges.length<=360,'Malformed history calibration evidence');
 const domains=new Set();
 for(const c of e.calibrationChanges){
  must(obj(c)&&str(c.domain)&&!domains.has(c.domain)&&typeof c.same==='boolean','Malformed or duplicate calibration comparison');
  domains.add(c.domain);calibrationEvidence(c.before,c.domain);calibrationEvidence(c.after,c.domain);
  must(!c.same||c.before!==null&&c.after!==null,'Equal calibration lacks both summaries');
  if(hash(c.before?.contentToken)&&hash(c.after?.contentToken))must(c.same===(c.before.contentToken===c.after.contentToken),'Calibration equality disagrees with content tokens');
 }
}
const IRevision=x=>int(x)&&x>=0;
export function validateGrowthRecord(r){
 scan(r);must(obj(r)&&r.version===GROWTH_STORE_VERSION&&IRevision(r.generation)&&r.generation>=1&&obj(r.history),'Invalid growth sidecar envelope');
 const h=r.history;must(h.version===HISTORY_VERSION&&IRevision(h.baselineRevision)&&IRevision(h.headRevision)&&h.headRevision>=h.baselineRevision&&sources(h.baselineSources)&&sources(h.sourceOrder)&&prefix(h.baselineSources,h.sourceOrder)&&Array.isArray(h.events)&&h.events.length<=CAP.events&&obj(h.omitted)&&IRevision(h.omitted.events)&&IRevision(h.omitted.evidence)&&(h.omitted.throughRevision===null||IRevision(h.omitted.throughRevision))&&['starts-here-no-prior-claims','contains-explicit-gap'].includes(h.continuity),'Malformed growth history root');
 must(h.omitted.events===0?h.omitted.throughRevision===null:h.omitted.throughRevision!==null&&h.omitted.throughRevision<=h.headRevision,'Invalid history omission watermark');
 let last=h.omitted.throughRevision??h.baselineRevision,prev=h.baselineSources;
 for(const g of h.events){
  must(obj(g)&&IRevision(g.revision)&&g.revision>last&&g.revision<=h.headRevision&&sources(g.sourceOrder)&&prefix(prev,g.sourceOrder)&&prefix(g.sourceOrder,h.sourceOrder)&&Array.isArray(g.views)&&g.views.length>0&&g.views.length<=16,'Invalid history commit group');
  if(g.gapBefore!==null)must(obj(g.gapBefore)&&str(g.gapBefore.reason)&&IRevision(g.gapBefore.fromRevision)&&sources(g.gapBefore.fromSources)&&sources(g.gapBefore.toSources)&&prefix(g.gapBefore.fromSources,g.gapBefore.toSources),'Malformed history gap');
  const keys=new Set();for(const e of g.views){validateEvent(e,g);const k=JSON.stringify(e.afterView);must(!keys.has(k),'Duplicate history view');keys.add(k);}
  last=g.revision;prev=g.sourceOrder;
 }
 must(h.events.length?last===h.headRevision&&same(prev,h.sourceOrder):h.omitted.events>0?h.omitted.throughRevision===h.headRevision:h.headRevision===h.baselineRevision&&same(h.sourceOrder,h.baselineSources),'History head does not match retained commit');
 must(new TextEncoder().encode(JSON.stringify(h)).length<=CAP.bytes,'Growth history byte budget exceeded');return r;
}
function checkCore(x){if(!obj(x)||!IRevision(x.revision)||!sources(x.assetOrder))throw fail('core-unavailable','Current core snapshot unavailable');return {revision:x.revision,assetOrder:x.assetOrder.slice()};}
function exactCore(a,b){return a.revision===b.revision&&same(a.assetOrder,b.assetOrder);}
function binding(h,c){return h.headRevision<=c.revision&&prefix(h.sourceOrder,c.assetOrder)?{ok:true,state:same(h.sourceOrder,c.assetOrder)?'current-source-order':'older-prefix',missingSources:c.assetOrder.length-h.sourceOrder.length}:{ok:false,state:'foreign-or-newer-history'};}
const head=r=>({generation:r.generation,headRevision:r.history.headRevision,sourceOrder:r.history.sourceOrder.slice()});
function sameHead(a,b){return obj(a)&&a.generation===b.generation&&a.headRevision===b.headRevision&&Array.isArray(a.sourceOrder)&&same(a.sourceOrder,b.sourceOrder);}
function wrap(error){return error instanceof GrowthStoreError?error:fail(error?.name==='QuotaExceededError'?'quota':'storage','Growth history storage failed; core project was not changed',error);}
export function createGrowthStore({indexedDB=globalThis.indexedDB,readCoreSnapshot,historyOps,dbName=DB_NAME}={}){
 if(!indexedDB||typeof indexedDB.open!=='function'||typeof readCoreSnapshot!=='function'||typeof historyOps?.emptyGrowthHistory!=='function'||typeof historyOps?.appendGrowthHistory!=='function'||!str(dbName))throw TypeError('Growth store dependencies unavailable');
 async function core(){try{return checkCore(await readCoreSnapshot());}catch(e){throw e instanceof GrowthStoreError?e:fail('core-unavailable','Core read failed',e);}}
 function open(){return new Promise((resolve,reject)=>{let req,blocked=false;try{req=indexedDB.open(dbName,1);}catch(e){reject(wrap(e));return;}req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);};req.onblocked=()=>{blocked=true;reject(fail('blocked','Growth history database blocked by another tab'));};req.onerror=()=>reject(wrap(req.error));req.onsuccess=()=>{const db=req.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};});}
 async function tx(mode,operation){const db=await open();try{return await new Promise((resolve,reject)=>{
  let t;try{t=db.transaction(STORE,mode);}catch(e){reject(wrap(e));return;}
  let value,ownError=null;
  const stop=e=>{ownError=wrap(e);try{t.abort();}catch{reject(ownError);}};
  t.oncomplete=()=>ownError?reject(ownError):resolve(value);t.onabort=()=>reject(ownError??wrap(t.error));t.onerror=()=>{if(!ownError)ownError=wrap(t.error);};
  try{const s=t.objectStore(STORE),get=s.get(KEY);get.onerror=()=>stop(get.error);get.onsuccess=()=>{
   try{const raw=get.result,record=raw===undefined?null:validateGrowthRecord(raw),out=operation(record);value=out.value;
    if(out.put){const result=validateGrowthRecord(out.put);const put=s.put(result,KEY);put.onerror=()=>stop(put.error);}
   }catch(e){stop(e);}
  };}catch(e){stop(e);}
 });}finally{db.close();}}
 async function read(){const record=await tx('readonly',r=>({value:r?copy(r):null}));const c=await core();return record?{status:'ready',history:record.history,head:head(record),coreBinding:binding(record.history,c)}:{status:'uninitialized',history:null,head:null,coreBinding:null};}
 async function initializeBaseline({expectedCore,confirm=false}={}){
  if(confirm!==true)throw fail('confirmation','Explicit baseline creation required');const expected=checkCore(expectedCore),c=await core();
  if(!exactCore(c,expected))throw fail('conflict','Core changed before baseline initialization');
  const r=await tx('readwrite',current=>{if(current)throw fail('exists','Existing growth history will not be overwritten');const next={version:GROWTH_STORE_VERSION,generation:1,history:historyOps.emptyGrowthHistory(c.assetOrder,{baselineRevision:c.revision})};return {put:next,value:copy(next)};});
  let post;try{post=binding(r.history,await core());}catch{post={ok:false,state:'core-unavailable-after-sidecar-commit'};}
  return {status:'ready',history:r.history,head:head(r),coreBinding:post};
 }
 async function append({expectedHead,events,committedCore}={}){
  const expected=checkCore(committedCore),c=await core();if(!exactCore(c,expected))throw fail('conflict','Core no longer matches successful append commit');
  const r=await tx('readwrite',current=>{
   if(!current)throw fail('uninitialized','Initialize explicit baseline first');
   if(!sameHead(expectedHead,head(current)))throw fail('conflict','Growth history was updated by another tab');
   const bound=binding(current.history,c);if(!bound.ok)throw fail('foreign','History belongs to a different core ledger');
   if(current.generation===Number.MAX_SAFE_INTEGER)throw fail('limit','Growth history generation exhausted');
   const history=historyOps.appendGrowthHistory(current.history,events,{committedRevision:c.revision,committedSources:c.assetOrder});
   const next={version:GROWTH_STORE_VERSION,generation:current.generation+1,history};return {put:next,value:copy(next)};
  });
  // Cross-database atomicity is impossible. A concurrent core replacement
  // after successful sidecar commit cannot be rolled back as though it failed.
  // Return explicit post-commit binding; do not update or erase either DB.
  let post;try{post=binding(r.history,await core());}catch{post={ok:false,state:'core-unavailable-after-sidecar-commit'};}
  return {status:'committed',history:r.history,head:head(r),coreBinding:post};
 }
 async function exportJson(){const r=await read();if(!r.history)throw fail('uninitialized','No growth history exists');return JSON.stringify({kind:'soundrium-growth-sidecar',version:1,storeVersion:GROWTH_STORE_VERSION,head:r.head,history:r.history,coreBinding:r.coreBinding});}
 return {read,initializeBaseline,append,exportJson};
}
