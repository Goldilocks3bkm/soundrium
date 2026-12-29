// M10 experimental live-capture ledger (not part of M9 project/import format).
// No input device access. IndexedDB transaction completion is a commit receipt,
// not a guarantee against eviction, OS failure, or a browser losing data.
export const LIVE_JOURNAL_VERSION = 'soundrium.live-journal.v1';
export const LIVE_JOURNAL_DB = 'soundrium-live-journal-v1';
export const MAX_EPOCH_SECONDS = 7200;
export const MAX_EPOCH_BYTES = 8 * 1024 ** 3;
export const MAX_BLOCK_BYTES = 2 * 1024 ** 2;
export const MAX_PAGE_BYTES = 8 * 1024 ** 2;
export const MAX_PAGE_RECORDS = 32;
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const HASH = /^[0-9a-f]{64}$/;
const validId=x=>typeof x==='string'&&ID.test(x);
const int = Number.isSafeInteger;
const nonneg = x => int(x) && x >= 0;
const natural = x => int(x) && x > 0;
const finite = Number.isFinite;
const assert = (condition, message) => { if (!condition) throw Error(message); };
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x => x.toString(16).padStart(2,'0')).join('');
const hashTuple = data => digest(new TextEncoder().encode(JSON.stringify(data)));
const INTERRUPTED = new Set(['known-gap','track-ended','track-muted','rate-change','channel-change','processor-error','context-state','hidden','pagehide','timeout','quota','backpressure','order-error','recovered-after-crash','user-stop-unconfirmed','storage-error','clock-gap']);
export const sameToken = (a,b) => !!a && !!b && ['sessionId','epoch','revision','root','nextSeq','committedFrames','contextWatermark','state'].every(k => a[k] === b[k]);
export function expectedToken(m) {
  checkMetadata(m);
  const {sessionId,epoch,revision,root,nextSeq,committedFrames,contextWatermark,state}=m;
  return {sessionId,epoch,revision,root,nextSeq,committedFrames,contextWatermark,state};
}
const originTuple = m => [LIVE_JOURNAL_VERSION,'origin',m.sessionId,m.epoch,m.ordinal,m.sampleRate,m.channels,m.firstContextFrame,m.blockFrames,m.maxFrames,m.maxBytes,m.startedAt];
const leafTuple = r => [LIVE_JOURNAL_VERSION,'leaf',r.sessionId,r.epoch,r.seq,r.startFrame,r.endFrame,r.contextStart,r.contextEnd,r.sampleRate,r.channels,r.pcmSha256,r.previousRoot,r.terminal];
const sealTuple = (m,s) => [LIVE_JOURNAL_VERSION,'seal',m.sessionId,m.epoch,s.previousRoot,m.nextSeq,m.committedFrames,m.contextWatermark,s.kind,s.reason,s.at,s.finalFrameCount,s.doneFirstContextFrame,s.doneEndContextFrame,s.doneChannels,s.doneSampleRate,s.gapStart,s.gapEnd,s.unknownTail];
function checkMetadata(m){
  assert(m?.version===LIVE_JOURNAL_VERSION && validId(m.sessionId) && validId(m.epoch) && nonneg(m.ordinal) &&
    nonneg(m.startedAt) && int(m.sampleRate) && m.sampleRate>=8000 && m.sampleRate<=192000 && [1,2].includes(m.channels) &&
    nonneg(m.firstContextFrame) && natural(m.blockFrames) && m.blockFrames<=m.sampleRate && m.blockFrames*4*m.channels<=MAX_BLOCK_BYTES &&
    natural(m.maxFrames) && m.maxFrames<=m.sampleRate*MAX_EPOCH_SECONDS && natural(m.maxBytes) && m.maxBytes<=MAX_EPOCH_BYTES &&
    m.maxFrames*4*m.channels<=m.maxBytes && int(m.firstContextFrame+m.maxFrames) && nonneg(m.committedFrames) &&
    m.committedFrames<=m.maxFrames && m.contextWatermark===m.firstContextFrame+m.committedFrames &&
    nonneg(m.nextSeq) && m.nextSeq<=Math.ceil(m.maxFrames/m.blockFrames) &&
    typeof m.terminalLeaf==='boolean' && (!m.terminalLeaf || m.nextSeq>0) &&
    (m.terminalLeaf ? (m.nextSeq-1)*m.blockFrames<m.committedFrames && m.committedFrames<=m.nextSeq*m.blockFrames : m.nextSeq*m.blockFrames===m.committedFrames) &&
    HASH.test(m.root) && HASH.test(m.originRoot) && ['open','complete','interrupted'].includes(m.state) &&
    (m.state==='open' ? m.seal===null && m.revision===m.nextSeq : m.seal?.kind===m.state && m.revision===m.nextSeq+1),
  'Invalid live-journal metadata');
}
async function makeEpoch(options,ordinal) {
  const {sessionId,epoch,sampleRate,channels,firstContextFrame,startedAt=Date.now(),
    blockFrames=Math.floor(sampleRate/4),maxFrames=sampleRate*MAX_EPOCH_SECONDS,maxBytes=Math.min(MAX_EPOCH_BYTES,maxFrames*4*channels)}=options;
  const actualFrames=Math.min(maxFrames,Math.floor(maxBytes/(4*channels)));
  assert(natural(maxFrames)&&natural(maxBytes)&&maxFrames<=sampleRate*MAX_EPOCH_SECONDS && maxBytes<=MAX_EPOCH_BYTES,'Invalid capture cap');
  const m={version:LIVE_JOURNAL_VERSION,sessionId,epoch,ordinal,sampleRate,channels,firstContextFrame,startedAt,blockFrames,
    maxFrames:actualFrames,maxBytes,revision:0,nextSeq:0,committedFrames:0,contextWatermark:firstContextFrame,
    state:'open',terminalLeaf:false,seal:null,root:'0'.repeat(64),originRoot:'0'.repeat(64)};
  checkMetadata(m);
  m.root=m.originRoot=await hashTuple(originTuple(m));
  return m;
}
function checkChunk(m,c) {
  const {seq,startFrame,contextStart,contextEnd,sampleRate,channels,bytes,terminal=false,terminalEvidence=null}=c;
  const frames=contextEnd-contextStart;
  assert(nonneg(seq)&&nonneg(startFrame)&&nonneg(contextStart)&&nonneg(contextEnd)&&natural(frames)&&frames<=m.blockFrames &&
    int(startFrame+frames)&&startFrame+frames<=m.maxFrames &&
    contextStart===m.firstContextFrame+startFrame && sampleRate===m.sampleRate&&channels===m.channels &&
    bytes instanceof ArrayBuffer && bytes.byteLength===frames*4*channels && typeof terminal==='boolean' &&
    (terminal ? terminalEvidence==='explicit-worklet-finish' : frames===m.blockFrames), 'Unverified PCM block support');
  assert(startFrame===seq*m.blockFrames, 'Wrong occurrence frame/sequence');
  return frames;
}
async function prepareRecord(m,c,previousRoot) {
  const frames=checkChunk(m,c);
  // Freeze input bytes before any await. Caller may reuse the transferred buffer.
  const bytes=c.bytes, view=new DataView(bytes);
  for(let i=0;i<bytes.byteLength;i+=4) assert(finite(view.getFloat32(i,true)), 'Non-finite PCM');
  const r={version:LIVE_JOURNAL_VERSION,sessionId:m.sessionId,epoch:m.epoch,seq:c.seq,startFrame:c.startFrame,endFrame:c.startFrame+frames,
    contextStart:c.contextStart,contextEnd:c.contextEnd,sampleRate:c.sampleRate,channels:c.channels,terminal:c.terminal??false,
    pcmSha256:await digest(bytes),previousRoot,root:null,payload:new Blob([bytes])};
  r.root=await hashTuple(leafTuple(r));
  return r;
}
function checkRecord(m,r){
  assert(r?.version===LIVE_JOURNAL_VERSION&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&nonneg(r.seq)&&r.seq<m.nextSeq&&
    r.startFrame===r.seq*m.blockFrames && natural(r.endFrame-r.startFrame) && r.endFrame<=m.committedFrames &&
    r.endFrame-r.startFrame<=m.blockFrames && r.contextStart===m.firstContextFrame+r.startFrame &&
    r.contextEnd===m.firstContextFrame+r.endFrame && r.sampleRate===m.sampleRate && r.channels===m.channels &&
    typeof r.terminal==='boolean' && (r.terminal ? r.seq===m.nextSeq-1 && m.terminalLeaf : r.endFrame-r.startFrame===m.blockFrames) &&
    (!r.terminal && r.seq===m.nextSeq-1 ? !m.terminalLeaf : true) &&
    r.payload instanceof Blob && r.payload.size===(r.endFrame-r.startFrame)*m.channels*4 && HASH.test(r.previousRoot)&&HASH.test(r.pcmSha256)&&HASH.test(r.root),
    'Corrupt or foreign PCM record');
}
async function verifyRecord(m,r) {
  checkRecord(m,r);
  assert(await digest(await r.payload.arrayBuffer())===r.pcmSha256 && await hashTuple(leafTuple(r))===r.root, 'Corrupt PCM block');
}
const receipt = r => ({sessionId:r.sessionId,epoch:r.epoch,seq:r.seq,startFrame:r.startFrame,endFrame:r.endFrame,contextStart:r.contextStart,contextEnd:r.contextEnd,pcmSha256:r.pcmSha256,root:r.root});
const sameRecord = (a,b) => !!a&&!!b&&JSON.stringify(leafTuple(a))===JSON.stringify(leafTuple(b))&&a.root===b.root;
async function prepareSeal(m,e) {
  checkMetadata(m);
  const {kind,reason,at=Date.now(),finalFrameCount=null,doneFirstContextFrame=null,doneEndContextFrame=null,doneChannels=null,doneSampleRate=null,gapStart=null,gapEnd=null}=e;
  const complete=kind==='complete';
  assert(nonneg(at) && (complete
   ? ['stopped','limit'].includes(reason)&&m.committedFrames>0&&finalFrameCount===m.committedFrames&&doneFirstContextFrame===m.firstContextFrame&&doneEndContextFrame===m.contextWatermark&&doneChannels===m.channels&&doneSampleRate===m.sampleRate&&(reason!=='limit'||m.committedFrames===m.maxFrames)
   : kind==='interrupted'&&INTERRUPTED.has(reason)&&[finalFrameCount,doneFirstContextFrame,doneEndContextFrame,doneChannels,doneSampleRate].every(x=>x===null)),
   'Invalid stop evidence');
  assert(reason==='known-gap'||reason==='clock-gap' ? !complete && gapStart===m.contextWatermark && int(gapEnd) && gapEnd>gapStart : gapStart===null&&gapEnd===null,'Gap evidence must match durable prefix');
  const s={kind,reason,at,finalFrameCount,doneFirstContextFrame,doneEndContextFrame,doneChannels,doneSampleRate,gapStart,gapEnd,unknownTail:!complete,previousRoot:m.root,root:null};
  s.root=await hashTuple(sealTuple(m,s));
  return s;
}
function publicReport(m) {
  return {version:LIVE_JOURNAL_VERSION,sessionId:m.sessionId,epoch:m.epoch,state:m.state,sampleRate:m.sampleRate,channels:m.channels,
    root:m.root,revision:m.revision,verifiedFrames:m.committedFrames,firstContextFrame:m.firstContextFrame,endContextFrame:m.contextWatermark,
    unknownTail:m.state!=='complete',knownGap:m.seal?.gapStart!=null?{contextStart:m.seal.gapStart,contextEnd:m.seal.gapEnd}:null,
    basis:'WebAudio context PCM, transaction-committed contiguous prefix (not hardware clock / not storage guarantee)'};
}
export function createLiveJournal({indexedDB=globalThis.indexedDB,keyRange=globalThis.IDBKeyRange,name=LIVE_JOURNAL_DB,readOnlyExisting=false}={}) {
  if(!indexedDB) throw Error('Live journal storage unavailable');
  let opening=null, closed=false, writeInFlight=false;
  function db() {
    assert(!closed,'Store closed');
    return opening??=new Promise((resolve,reject)=>{
      const r=readOnlyExisting?indexedDB.open(name):indexedDB.open(name,1);
      r.onupgradeneeded=()=>{
        if(readOnlyExisting){r.transaction.abort();return;}
        r.result.createObjectStore('sessions',{keyPath:'sessionId'});
        r.result.createObjectStore('epochs',{keyPath:['sessionId','epoch']});
        r.result.createObjectStore('leaves',{keyPath:['sessionId','epoch','seq']});
      };
      r.onerror=()=>{opening=null;reject(r.error)};
      let blocked=false;
      r.onblocked=()=>{blocked=true;opening=null;reject(Error('Live journal blocked'))};
      r.onsuccess=()=>{
        if(closed||blocked){r.result.close();reject(Error('Live journal unavailable'));return;}
        if(readOnlyExisting&&(r.result.version!==1||JSON.stringify([...r.result.objectStoreNames].sort())!==JSON.stringify(['epochs','leaves','sessions']))){r.result.close();opening=null;reject(Error('Existing journal schema mismatch'));return;}
        r.result.onversionchange=()=>{r.result.close();opening=null};
        resolve(r.result);
      };
    });
  }
  function key(s,e) { assert(validId(s)&&validId(e),'Invalid session/epoch'); return [s,e]; }
  async function tx(names,mode,work) {
    const d=await db();
    return new Promise((resolve,reject)=>{
      let t; try { t=d.transaction(names,mode,mode==='readwrite'?{durability:'strict'}:undefined); } catch { t=d.transaction(names,mode); }
      let output,problem;
      const fail=e=>{problem=e;try{t.abort()}catch{}};
      t.onabort=()=>reject(problem??t.error??Error('Journal transaction aborted'));
      t.onerror=()=>{}; t.oncomplete=()=>resolve(output);
      const store=n=>t.objectStore(n);
      const req=(r,fn)=>{ r.onsuccess=()=>{try{fn(r.result)}catch(e){fail(e)}}; };
      try{work({store,req,get:(n,k,f)=>req(store(n).get(k),f),result:x=>{output=x},durability:t.durability??'unknown',fail})}catch(e){fail(e)}
    });
  }
  // Each handle allows one write, forcing transport to retain its input until ACK
  // and preventing an unbounded in-memory queue. Independent handles still rely on DB CAS.
  async function exclusive(f) {
    if(readOnlyExisting)throw Error('Read-only existing journal');
    if(writeInFlight) throw Error('Backpressure: await prior journal commit before writing more PCM');
    writeInFlight=true; try{return await f();}finally{writeInFlight=false;}
  }
  const metadata = (s,e)=>tx(['epochs'],'readonly',({get,result})=>get('epochs',key(s,e),m=>{if(m)checkMetadata(m);result(m??null)}));
  const sessionMetadata=s=>{assert(validId(s),'Invalid session');return tx(['sessions'],'readonly',({get,result})=>get('sessions',s,m=>result(m??null)))};
  // Discover pending or historical epochs after losing a page instance.
  // Only metadata is enumerated, never PCM. Pagination is lexical by key.
  async function listSessions({after=null,limit=MAX_PAGE_RECORDS}={}) {
    assert(keyRange&&natural(limit)&&limit<=MAX_PAGE_RECORDS&&(after===null||validId(after)), 'Invalid session page');
    return tx(['sessions'],'readonly',({store,req,result})=>{
      const rows=[],range=after===null?undefined:keyRange.lowerBound(after,true);
      const r=store('sessions').openCursor(range);
      req(r,c=>{
        if(!c||rows.length>=limit){result({sessions:rows,nextCursor:c?rows.at(-1).sessionId:null});return;}
        rows.push(c.value);c.continue();
      });
    });
  }
  async function listEpochs(sessionId,{after=null,limit=MAX_PAGE_RECORDS}={}) {
    assert(validId(sessionId)&&keyRange&&natural(limit)&&limit<=MAX_PAGE_RECORDS&&(after===null||validId(after)), 'Invalid epoch page');
    return tx(['epochs'],'readonly',({store,req,result})=>{
      const rows=[],range=keyRange.bound([sessionId,after??''],[sessionId,'\uffff'],after!==null,false);
      const r=store('epochs').openCursor(range);
      req(r,c=>{
        if(!c||rows.length>=limit){result({epochs:rows,nextCursor:c?rows.at(-1).epoch:null});return;}
        checkMetadata(c.value);rows.push(c.value);c.continue();
      });
    });
  }
  async function startEpoch(options) {
    return exclusive(async()=>{
      options={...options};
      const {sessionId,epoch}=options,k=key(sessionId,epoch),ss=await sessionMetadata(sessionId);
      assert(!ss?.activeEpoch,'Previous epoch must explicitly terminate');
      const proposed=await makeEpoch(options,ss?.nextOrdinal??0);
      return tx(['sessions','epochs'],'readwrite',({store,get,result})=>get('sessions',sessionId,current=>{
        assert(!current?.activeEpoch && (current?.nextOrdinal??0)===proposed.ordinal,'Concurrent epoch start');
        get('epochs',k,old=>{
          assert(!old,'Epoch already exists');
          store('epochs').add(proposed);
          store('sessions').put({version:LIVE_JOURNAL_VERSION,sessionId,activeEpoch:epoch,nextOrdinal:proposed.ordinal+1,lastEpoch:epoch});
          result(proposed);
        });
      }));
    });
  }
  async function append(expect,chunk) {
    return exclusive(async()=>{
      assert(chunk?.bytes instanceof ArrayBuffer && chunk.bytes.byteLength>0 && chunk.bytes.byteLength<=MAX_BLOCK_BYTES,'Invalid block buffer');
      expect={...expect};chunk={...chunk,bytes:chunk.bytes.slice(0)};
      const k=key(expect.sessionId,expect.epoch),m=await metadata(...k);
      assert(m,'Unknown epoch');
      // Lost ACK retry may be older than current prefix, even after seal.
      // The caller must present the original token; record's prior root pins it.
      if(chunk.seq<m.nextSeq) {
        assert(expect.state==='open'&&expect.nextSeq===chunk.seq&&expect.revision===chunk.seq&&expect.committedFrames===chunk.startFrame&&expect.contextWatermark===chunk.contextStart && HASH.test(expect.root),'Retry token mismatch');
        const r=await prepareRecord(m,chunk,expect.root);
        const existing=await tx(['leaves'],'readonly',({get,result})=>get('leaves',[...k,chunk.seq],x=>result(x??null)));
        assert(sameRecord(existing,r),'Conflicting retry: occurrence already committed');
        await verifyRecord(m,existing);
        return {meta:m,receipt:receipt(existing),replayed:true,durability:'prior-commit'};
      }
      assert(sameToken(expect,expectedToken(m))&&m.state==='open'&&!m.terminalLeaf&&chunk.seq===m.nextSeq&&chunk.startFrame===m.committedFrames&&chunk.contextStart===m.contextWatermark,'Stale writer or out-of-order block');
      const r=await prepareRecord(m,chunk,m.root);
      const committed=await tx(['epochs','leaves','sessions'],'readwrite',({store,get,result,durability})=>get('epochs',k,current=>{
        assert(current,'Epoch missing');checkMetadata(current);
        // A competing handle may win after hash work. Reconcile instead of duplicating.
        if(current.nextSeq>r.seq){
          get('leaves',[...k,r.seq],existing=>{
            assert(sameRecord(existing,r),'Conflicting retry: occurrence already committed during hash');
            // Existing bytes are reverified by the paged recovery gate; metadata/root
            // compared here, no asynchronous crypto in an IDB transaction.
            result({meta:current,receipt:receipt(existing),replayed:true,durability:'prior-commit',existing});
          });return;
        }
        assert(sameToken(expect,expectedToken(current))&&current.state==='open'&&!current.terminalLeaf,'Stale write transaction');
        get('sessions',k[0],ss=>{
          assert(ss?.activeEpoch===k[1],'Epoch no longer owns session');
          const next={...current,revision:current.revision+1,nextSeq:current.nextSeq+1,committedFrames:r.endFrame,contextWatermark:r.contextEnd,root:r.root,terminalLeaf:r.terminal};
          checkMetadata(next);store('leaves').add(r);store('epochs').put(next);
          result({meta:next,receipt:receipt(r),replayed:false,durability});
        });
      }));
      if(committed.existing){await verifyRecord(committed.meta,committed.existing);delete committed.existing;}
      return committed;
    });
  }
  async function seal(expect,evidence) {
    return exclusive(async()=>{
      expect={...expect};evidence={...evidence};
      const k=key(expect.sessionId,expect.epoch),m=await metadata(...k);
      assert(m,'Unknown epoch');
      if(m.state!=='open'){
        const old={...m,state:'open',seal:null,revision:m.revision-1,root:m.seal.previousRoot};
        assert(sameToken(expect,expectedToken(old)),'Stale seal token');
        const s=await prepareSeal(old,{...evidence,at:evidence.at??m.seal.at});
        assert(s.root===m.seal.root,'Conflicting seal retry');
        return {meta:m,replayed:true,durability:'prior-commit'};
      }
      assert(sameToken(expect,expectedToken(m)),'Stale seal token');
      const s=await prepareSeal(m,evidence);
      return tx(['epochs','sessions'],'readwrite',({store,get,result,durability})=>get('epochs',k,current=>{
        checkMetadata(current);
        if(current.state!=='open'){
          assert(current.seal?.root===s.root,'Conflicting seal retry');result({meta:current,replayed:true,durability:'prior-commit'});return;
        }
        assert(sameToken(expect,expectedToken(current)),'Stale seal transaction');
        get('sessions',k[0],ss=>{
          assert(ss?.activeEpoch===k[1],'Epoch no longer owns session');
          const next={...current,revision:current.revision+1,state:s.kind,seal:s,root:s.root};checkMetadata(next);
          store('epochs').put(next);store('sessions').put({...ss,activeEpoch:null});
          result({meta:next,replayed:false,durability});
        });
      }));
    });
  }
  // A frozen prefix can be paged even if later appends occur. Per-page checks
  // validate payloads and adjacent links. Only verify() checks the full chain.
  async function readPage(sessionId,epoch,{cursorSeq=0,limit=MAX_PAGE_RECORDS,snapshot=null}={}) {
    snapshot=snapshot?structuredClone(snapshot):null;
    const k=key(sessionId,epoch),current=await metadata(...k);assert(current,'Unknown epoch');
    const m=snapshot??current;checkMetadata(m);
    assert(m.sessionId===sessionId&&m.epoch===epoch&&m.originRoot===current.originRoot&&m.nextSeq<=current.nextSeq&&m.revision<=current.revision,'Foreign or future snapshot');
    assert(nonneg(cursorSeq)&&cursorSeq<=m.nextSeq&&natural(limit)&&limit<=MAX_PAGE_RECORDS,'Invalid page');
    // Enforce byte budget before reads (including one preceding anchor).
    const effective=Math.min(limit,Math.max(1,Math.floor(MAX_PAGE_BYTES/(m.blockFrames*4*m.channels))-1));
    const end=Math.min(cursorSeq+effective,m.nextSeq);
    const rows=await tx(['leaves'],'readonly',({get,result})=>{
      let seq=cursorSeq>0?cursorSeq-1:cursorSeq;const out=[];
      const next=()=>{if(seq>=end){result(out);return;}get('leaves',[...k,seq],r=>{assert(r,'Missing journal leaf');out.push(r);seq++;next()});};next();
    });
    let prev=m.originRoot,records=rows;
    if(cursorSeq>0){const anchor=rows[0];await verifyRecord(m,anchor);prev=anchor.root;records=rows.slice(1);}
    for(const r of records){await verifyRecord(m,r);assert(r.previousRoot===prev,'Broken page chain');prev=r.root;}
    if(end===m.nextSeq)assert(prev===(m.seal?.previousRoot??m.root),'Prefix root mismatch');
    return {records,cursorSeq,nextCursor:end<m.nextSeq?end:null,prefixRoot:m.root,verified:'payload-and-adjacent-links-only',lastLeafRoot:prev};
  }
  async function verify(sessionId,epoch,{snapshot=null,onProgress=()=>{}}={}) {
    const m=snapshot?structuredClone(snapshot):await metadata(sessionId,epoch);checkMetadata(m);
    assert(await hashTuple(originTuple(m))===m.originRoot,'Corrupt epoch origin');
    let seq=0,prev=m.originRoot;
    // Always call once, so empty snapshots receive the same origin/current checks.
    do {
      const p=await readPage(sessionId,epoch,{cursorSeq:seq,snapshot:m});
      for(const r of p.records){assert(r.seq===seq++&&r.previousRoot===prev,'Broken prefix chain');prev=r.root;}
      await onProgress({verifiedRecords:seq,totalRecords:m.nextSeq,verifiedFrames:Math.min(seq*m.blockFrames,m.committedFrames)});
      if(p.nextCursor===null)break;
      assert(p.nextCursor===seq,'Page discontinuity');
    } while(seq<m.nextSeq);
    assert(seq===m.nextSeq,'Missing leaves');
    if(m.seal){
      const pre={...m,state:'open',seal:null,revision:m.revision-1,root:prev};
      const verified=await prepareSeal(pre,m.seal);assert(verified.root===m.root&&verified.root===m.seal.root&&m.seal.previousRoot===prev&&verified.unknownTail===m.seal.unknownTail,'Corrupt seal');
    }else assert(prev===m.root,'Corrupt prefix root');
    return publicReport(m);
  }
  async function close(){closed=true;const d=await opening?.catch(()=>null);d?.close();opening=null;}
  return {startEpoch,metadata,sessionMetadata,listSessions,listEpochs,append,seal,readPage,verify,close,get writeInFlight(){return writeInFlight;}};
}

/** Trusted caller chooses exact journal namespace, never an arbitrary user
 * input. No create/upgrade or write method. Absence race aborts upgrade. */
export async function openExistingJournalResolver({indexedDB,keyRange,name=LIVE_JOURNAL_DB}={}){
 assert(indexedDB&&validId(name),'authorized journal namespace missing');
 // IDB databases() is an advisory precheck; readOnlyExisting aborts on any
 // missing database race rather than creating the namespace.
 const list=await indexedDB.databases?.();
 if(list)assert(list.some(x=>x.name===name&&x.version===1),'existing journal missing');
 const j=createLiveJournal({indexedDB,keyRange,name,readOnlyExisting:true});
 return Object.freeze({journalNamespace:name,metadata:j.metadata,sessionMetadata:j.sessionMetadata,listSessions:j.listSessions,listEpochs:j.listEpochs,readPage:j.readPage,verify:j.verify,close:j.close});
}
