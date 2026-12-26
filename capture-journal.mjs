// Experimental capture recovery sidecar. Never accesses mic/audio devices itself.
// Journal contains completed real PCM leaves only. Missing input is metadata.
export const VERSION='soundrium.capture-journal.v1';
export const LEAF_FRAMES=4096, MAX_SECONDS=30, MAX_BYTES=24*1024*1024;
const HASH=/^[0-9a-f]{64}$/, ID=/^[a-zA-Z0-9_-]{1,100}$/, int=Number.isSafeInteger;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const bytes=v=>new TextEncoder().encode(JSON.stringify(v));
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
const validTime=x=>int(x)&&x>=0;
const reasons=['hidden','pagehide','blur','track-ended','track-muted','timeout','processor-error','context-state','order-error','quota','user-stop-unconfirmed','recovered-after-crash','known-gap'];
const safeSettings=s=>Object.fromEntries(Object.entries(s??{}).filter(([k,v])=>['sampleRate','channelCount'].includes(k)?int(v)&&v>0:['echoCancellation','noiseSuppression','autoGainControl'].includes(k)&&typeof v==='boolean'));
const checkMeta=m=>assert(m?.version===VERSION&&ID.test(m.epoch)&&int(m.generation)&&m.generation>=1&&int(m.revision)&&m.revision>=0&&HASH.test(m.root)&&int(m.nextSeq)&&m.nextSeq>=0&&int(m.committedFrames)&&m.committedFrames>=0&&int(m.sampleRate)&&m.sampleRate>=8000&&m.sampleRate<=192000&&[1,2].includes(m.channels)&&int(m.firstContextFrame)&&m.firstContextFrame>=0&&int(m.maxFrames)&&m.maxFrames>=1&&m.maxFrames<=MAX_SECONDS*m.sampleRate&&int(m.maxBytes)&&m.maxBytes>=60&&m.maxBytes<=MAX_BYTES&&m.maxFrames*4*m.channels+56<=m.maxBytes&&m.committedFrames<=m.maxFrames&&m.contextWatermark===m.firstContextFrame+m.committedFrames&&validTime(m.startedAt)&&m.settings&&Object.keys(m.settings).length===Object.keys(safeSettings(m.settings)).length&&['open','complete','interrupted'].includes(m.state),'Invalid journal metadata');
const origin=(m)=>[VERSION,'epoch',m.epoch,m.sampleRate,m.channels,m.firstContextFrame,m.maxFrames,m.maxBytes,m.startedAt,Object.entries(m.settings).sort(([a],[b])=>a.localeCompare(b))];
const leafMeta=(m,r)=>[VERSION,r.kind,m.epoch,r.seq,r.previousRoot,r.startFrame,r.endFrame,r.contextStart,r.contextEnd,r.pcmSha256,r.terminal,r.reason??null];
const sealMeta=(m,s)=>[VERSION,'seal',m.epoch,m.root,m.nextSeq,m.committedFrames,m.contextWatermark,s.kind,s.reason,s.finalFrameCount??null,s.doneFirstContextFrame??null,s.doneEndContextFrame??null,s.doneChannels??null,s.doneSampleRate??null,s.gapStart??null,s.gapEnd??null,s.unknownTail,s.at];
export async function beginEpoch({epoch,sampleRate,channels,firstContextFrame,maxSeconds=MAX_SECONDS,maxBytes=MAX_BYTES,settings={},startedAt}){
 assert(ID.test(epoch)&&int(sampleRate)&&sampleRate>=8000&&sampleRate<=192000&&[1,2].includes(channels)&&int(firstContextFrame)&&firstContextFrame>=0&&validTime(startedAt)&&Number.isFinite(maxSeconds)&&maxSeconds>0&&maxSeconds<=MAX_SECONDS&&int(maxBytes)&&maxBytes>=60&&maxBytes<=MAX_BYTES,'Invalid capture epoch');
 const maxFrames=Math.min(Math.floor(sampleRate*maxSeconds),Math.floor((maxBytes-56)/(4*channels)));
 assert(maxFrames>0,'No capture capacity');
 const m={version:VERSION,epoch,generation:1,revision:0,sampleRate,channels,firstContextFrame,maxFrames,maxBytes,settings:safeSettings(settings),startedAt,originRoot:null,root:null,nextSeq:0,committedFrames:0,contextWatermark:firstContextFrame,terminalLeaf:false,state:'open',seal:null};
 m.root=m.originRoot=await digest(bytes(origin(m)));return m;
}
const sameExpected=(m,x)=>m.epoch===x.epoch&&m.generation===x.generation&&m.revision===x.revision&&m.root===x.root&&m.nextSeq===x.nextSeq&&m.committedFrames===x.committedFrames&&m.contextWatermark===x.contextWatermark&&m.state==='open';
export function expected(m){checkMeta(m);return {epoch:m.epoch,generation:m.generation,revision:m.revision,root:m.root,nextSeq:m.nextSeq,committedFrames:m.committedFrames,contextWatermark:m.contextWatermark};}
// Transport chunks need a sequence and actual context support; only 4096-frame
// canonical leaves are accepted for ongoing capture. A deliberate terminal
// partial leaf may be admitted solely with explicit final boundary evidence.
// Caller may assemble transport fragments in RAM; never infer missing frames.
export async function prepareLeaf(m,{seq,startFrame,frames,contextStart,contextEnd,channels,sampleRate,bytes:raw,terminal=false,terminalEvidence=null}){
 checkMeta(m);assert(m.state==='open'&&!m.terminalLeaf,'Epoch is closed or already terminal');
 assert(seq===m.nextSeq&&startFrame===m.committedFrames&&int(frames)&&frames>0&&frames<=LEAF_FRAMES&&startFrame+frames<=m.maxFrames&&contextStart===m.contextWatermark&&contextEnd===contextStart+frames&&channels===m.channels&&sampleRate===m.sampleRate&&typeof terminal==='boolean'&&raw instanceof ArrayBuffer&&raw.byteLength===frames*4*channels,'Unverified leaf support');
 assert(terminal?terminalEvidence==='explicit-worklet-finish':frames===LEAF_FRAMES,'Incomplete ongoing leaf');
 const copy=raw.slice(0),v=new DataView(copy);for(let i=0;i<v.byteLength;i+=4)assert(Number.isFinite(v.getFloat32(i,true)),'Invalid PCM');
 const r={key:m.epoch+':leaf:'+seq,kind:'pcm-f32le',epoch:m.epoch,seq,previousRoot:m.root,startFrame,endFrame:startFrame+frames,contextStart,contextEnd,terminal,pcmSha256:await digest(copy),payload:new Blob([copy]),root:null};
 r.root=await digest(bytes(leafMeta(m,r)));return {expected:expected(m),record:r};
}
// Atomic commit transition; caller commits record PLUS next metadata in one tx.
export function applyLeaf(m,prepared){
 checkMeta(m);const r=prepared.record;
 assert(sameExpected(m,prepared.expected)&&!m.terminalLeaf&&r.epoch===m.epoch&&r.seq===m.nextSeq&&r.previousRoot===m.root&&r.startFrame===m.committedFrames&&r.contextStart===m.contextWatermark&&r.contextEnd-r.contextStart===r.endFrame-r.startFrame&&r.endFrame<=m.maxFrames&&r.payload instanceof Blob&&r.payload.size===(r.endFrame-r.startFrame)*m.channels*4&&HASH.test(r.root)&&HASH.test(r.pcmSha256),'Stale writer or leaf mismatch');
 return {...m,revision:m.revision+1,root:r.root,nextSeq:m.nextSeq+1,committedFrames:r.endFrame,contextWatermark:r.contextEnd,terminalLeaf:r.terminal};
}
export async function prepareSeal(m,{kind,reason,at,finalFrameCount=null,doneFirstContextFrame=null,doneEndContextFrame=null,doneChannels=null,doneSampleRate=null,gapStart=null,gapEnd=null}){
 checkMeta(m);assert(m.state==='open'&&validTime(at),'Cannot seal');
 const complete=kind==='complete';
 assert(complete?['stopped','limit'].includes(reason)&&finalFrameCount===m.committedFrames&&doneFirstContextFrame===m.firstContextFrame&&doneEndContextFrame===m.contextWatermark&&doneChannels===m.channels&&doneSampleRate===m.sampleRate&&m.committedFrames>0&& (reason!=='limit'||m.committedFrames===m.maxFrames):kind==='interrupted'&&reasons.includes(reason)&&finalFrameCount===null&&doneFirstContextFrame===null&&doneEndContextFrame===null&&doneChannels===null&&doneSampleRate===null,'Invalid final evidence');
 const knownGap=gapStart!==null||gapEnd!==null;
 assert(!knownGap||!complete&&reason==='known-gap'&&gapStart===m.contextWatermark&&int(gapEnd)&&gapEnd>gapStart,'Invalid gap support');
 assert(reason!=='known-gap'||knownGap,'Gap length absent; use unknown tail');
 const seal={kind,reason,at,finalFrameCount,doneFirstContextFrame,doneEndContextFrame,doneChannels,doneSampleRate,gapStart,gapEnd,unknownTail:!complete,root:null};
 seal.root=await digest(bytes(sealMeta(m,seal)));return {expected:expected(m),seal};
}
export function applySeal(m,prepared){
 checkMeta(m);assert(sameExpected(m,prepared.expected)&&HASH.test(prepared.seal.root),'Stale writer');
 return {...m,state:prepared.seal.kind,generation:m.generation+1,revision:m.revision+1,seal:prepared.seal,root:prepared.seal.root};
}
// Recover only a verified sequence. Corrupt/missing middle leaf blocks export;
// never silently concatenate a later leaf or reconstruct missing material.
export async function verifyJournal(m,records){
 checkMeta(m);assert(await digest(bytes(origin(m)))===m.originRoot&&records.length===m.nextSeq,'Missing/foreign journal leaf');
 let prev=m.originRoot,frame=0,ctx=m.firstContextFrame,terminal=false;
 for(const [i,r] of records.entries()){
  assert(!terminal&&r.key===m.epoch+':leaf:'+i&&r.kind==='pcm-f32le'&&r.epoch===m.epoch&&r.seq===i&&r.previousRoot===prev&&r.startFrame===frame&&r.contextStart===ctx&&int(r.endFrame)&&r.endFrame>frame&&r.contextEnd===ctx+r.endFrame-frame&&r.endFrame-frame<=LEAF_FRAMES&&(r.terminal===true||r.endFrame-frame===LEAF_FRAMES)&&r.endFrame<=m.maxFrames&&r.payload instanceof Blob&&r.payload.size===(r.endFrame-frame)*m.channels*4,'Missing/out-of-order leaf');
  assert(await digest(await r.payload.arrayBuffer())===r.pcmSha256&&await digest(bytes(leafMeta(m,r)))===r.root,'Corrupt recorded bytes');
  prev=r.root;frame=r.endFrame;ctx=r.contextEnd;terminal=r.terminal;
 }
 assert(frame===m.committedFrames&&ctx===m.contextWatermark&&terminal===m.terminalLeaf,'Watermark mismatch');
 if(m.seal){assert(m.generation===2&&m.revision===m.nextSeq+1,'Fence/revision mismatch');const verifiedSeal=await prepareSeal({...m,state:'open',root:prev},m.seal);assert(m.state===m.seal.kind&&JSON.stringify(verifiedSeal.seal)===JSON.stringify(m.seal)&&m.root===m.seal.root,'Corrupt seal')}
 else assert(m.generation===1&&m.revision===m.nextSeq&&m.state==='open'&&m.root===prev,'Corrupt current root');
 const knownGap=m.seal?.gapStart!=null?{contextStart:m.seal.gapStart,contextEnd:m.seal.gapEnd,kind:'unobserved-gap'}:null;
 return {epoch:m.epoch,state:m.state,committedFrames:frame,firstContextFrame:m.firstContextFrame,endContextFrame:ctx,knownGap,ledgerContextWatermark:knownGap?.contextEnd??ctx,unknownTail:m.state!=='complete',sampleRate:m.sampleRate,channels:m.channels,root:m.root,exportAllowed:frame>0&&m.state!=='open',basis:'WebAudio context PCM; committed contiguous prefix; not hardware capture clock',sourceParts:records.map(r=>r.payload)};
}
export async function prepareExplicitRecovery(m,records,{makeCapturedWav,confirmed=false}={}){
 assert(confirmed&&typeof makeCapturedWav==='function','Explicit save required');
 const v=await verifyJournal(m,records);assert(v.exportAllowed,'No sealed verified captured PCM');
 const chunks=await Promise.all(v.sourceParts.map(p=>p.arrayBuffer()));
 const file=makeCapturedWav({sampleRate:v.sampleRate,channels:v.channels,frames:v.committedFrames,chunks,maxBytes:m.maxBytes});
 const {sourceParts,...support}=v;
 // A recovered interrupted capture must NOT masquerade as existing
 // local-capture.v1 stopped/limit metadata. Separate manifest stays with WAV.
 return {file,manifest:{version:VERSION,...support,wavSha256:await digest(await file.arrayBuffer()),exportStatus:'exported-unverified',gapIncludedInWav:false}};
}
