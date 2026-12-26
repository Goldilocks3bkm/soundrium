// Explicit newly-imported original only. Separate sidecar; never updates ProjectStore.
import {analyzeMultiscaleBlob,multiscaleDistance,MULTISCALE_VERSION,SCALE_CONFIG} from './multiscale-analysis.mjs';
import {readSourceHeader,checkAbort} from './long-source-io.mjs';
import {deriveChildParent,storedMeanSquareEnvelope,PHASES} from './m8-short-scales.mjs';
export const CHILD_STORE_VERSION='soundrium.m8.child-source.v1';
export const MAX_CHILD_SECONDS=120,MAX_CHILD_SOURCE_BYTES=6*1024*1024,MAX_CHILD_STORE_BYTES=32*1024*1024;
const DB='soundrium-m8-child-sources-v1',STORE='child-sources',INDEX='index',I=Number.isSafeInteger,F=Number.isFinite,sum=a=>a.reduce((s,x)=>s+x,0),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=s=>{throw Error(s);},assert=(v,s='短尺度台帳が不正です。')=>{if(!v)fail(s);},keys=(x,a)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===a.length&&a.every(k=>Object.hasOwn(x,k));
const canon=x=>Array.isArray(x)?'['+x.map(canon).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}':JSON.stringify(x);
const byteSize=x=>new TextEncoder().encode(canon(x)).byteLength,near=(a,b)=>F(a)&&F(b)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const pdf=p=>Array.isArray(p)&&p.length===32&&p.every(v=>F(v)&&v>=0)&&near(sum(p),1);
const sourceKey=h=>CHILD_STORE_VERSION+':'+h;
async function digest(o){assert(globalThis.crypto?.subtle,'SHA環境がありません。');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canon(o)))),x=>x.toString(16).padStart(2,'0')).join('');}
const scales=[50,250],sourceFields=['hash','sampleRate','frameCount','channels','channelMask','format','bits','sourceByteLength','fmtOffset','fmtLength','dataOffset','blockAlign'];
function descriptor(w,h){return {hash:h,sampleRate:w.sampleRate,frameCount:w.frameCount,channels:w.channels,channelMask:w.channelMask??null,format:w.format,bits:w.bits,sourceByteLength:w.sourceByteLength,fmtOffset:w.fmtOffset,fmtLength:w.fmtLength,dataOffset:w.dataOffset,blockAlign:w.blockAlign};}
function validateSource(s){
 assert(keys(s,sourceFields)&&hex(s.hash)&&I(s.sampleRate)&&s.sampleRate>=1000&&s.sampleRate<=192000&&s.sampleRate%20===0&&I(s.frameCount)&&s.frameCount>=s.sampleRate&&s.frameCount<=s.sampleRate*MAX_CHILD_SECONDS&&I(s.channels)&&s.channels>=1&&s.channels<=8&&(s.channelMask===null||I(s.channelMask)&&s.channelMask>=0&&s.channelMask<=0xffffffff)&&[1,3].includes(s.format)&&[16,24,32].includes(s.bits)&&(s.format!==3||s.bits===32)&&s.blockAlign===s.channels*s.bits/8&&I(s.sourceByteLength)&&s.sourceByteLength<=100*1024*1024&&I(s.fmtOffset)&&I(s.fmtLength)&&s.fmtLength>=16&&I(s.dataOffset)&&s.dataOffset>=12&&s.fmtOffset>=12&&s.dataOffset+s.frameCount*s.blockAlign<=s.sourceByteLength);
 return s;
}
function geometry(s,ms,i){
 const n=s.sampleRate*ms/1000,a=i*n,b=a+n,cfg=SCALE_CONFIG[ms],win=Math.round(s.sampleRate*cfg.frameMs/1000),hop=Math.round(s.sampleRate*cfg.hopMs/1000),fft=2**Math.ceil(Math.log2(win)),frames=Math.floor((n-win)/hop)+1,hi=Math.min(7000,s.sampleRate/2);
 const domain=MULTISCALE_VERSION+'|fs='+s.sampleRate+'|scaleMs='+ms+'|supportFrames='+n+'|band=20:'+hi+'|w='+win+'|hop='+hop+'|fft='+fft+'|shapeBinMs=5';
 const base={sourceHash:s.hash,sourceRate:s.sampleRate,startFrame:a,endFrame:b,durationSeconds:n/s.sampleRate,nominalScaleMs:ms,coverage:'complete nominal nonoverlapping window, no padding/resampling',rateDomain:s.sampleRate};
 const support={...base,windowFrames:win,hopFrames:hop,fftSize:fft,expectedFrames:frames,frameCount:frames,validFrames:frames,invalidFrames:0,analysisStartFrame:a,analysisEndFrame:a+(frames-1)*hop+win,bandHz:[20,hi],bandUpperExclusive:true,frequencyResolutionHz:s.sampleRate/win,fftBinSpacingHz:s.sampleRate/fft};
 const p0=Math.floor(a/s.sampleRate)*s.sampleRate,p1=p0+s.sampleRate,parents=p1<=s.frameCount?[{id:s.hash+':'+p0+':'+p1,relation:'contained-in-parent'}]:[];
 return {n,a,b,domain,base,support,parents};
}
function inflate(s,ms,i,c){
 const g=geometry(s,ms,i),{n,a,b,domain,base,support,parents}=g;
 const texture=c.detail?{valid:true,version:MULTISCALE_VERSION,reason:null,domain:'texture|'+domain,support,detail:[...c.detail],coarse:Array.from({length:8},(_,k)=>sum(c.detail.slice(4*k,4*k+4))),meanInBandPower:c.power,channelPooling:'channel power mean, no waveform mix'}:{valid:false,reason:c.reason};
 const bins=c.envelope?c.envelope.map((r,j)=>({startFrame:a+Math.floor(j*n/c.envelope.length),endFrame:a+Math.floor((j+1)*n/c.envelope.length),rms:r})):null;
 return {id:s.hash+':'+ms+'ms:'+a+':'+b,sourceHash:s.hash,scaleMs:ms,startFrame:a,endFrame:b,start:a/s.sampleRate,end:b/s.sampleRate,numericOnly:false,comparisonDomain:domain,support:base,parents,texture,
 level:c.envelope?{valid:true,rms:c.rms}:null,shape:bins?{bins}:null};
}
function validateChild(s,ms,i,c){
 assert(keys(c,['detail','power','reason','rms','envelope'])&&(c.detail===null?c.power===null&&c.reason==='texture-unavailable':pdf(c.detail)&&F(c.power)&&c.power>0&&c.reason===null));
 assert(c.envelope===null?c.rms===null:Array.isArray(c.envelope)&&c.envelope.length===ms/5&&c.envelope.every(v=>F(v)&&v>=0)&&F(c.rms)&&c.rms>=0);
 const r=inflate(s,ms,i,c);
 if(c.detail)assert(multiscaleDistance(r,r,'texture-detail')===0&&multiscaleDistance(r,r,'texture-coarse')===0);
 if(c.envelope)assert(storedMeanSquareEnvelope(r).valid);
 return c;
}
function validateBody(b){
 assert(keys(b,['version','observerVersion','source','scales'])&&b.version===CHILD_STORE_VERSION&&b.observerVersion===MULTISCALE_VERSION&&keys(b.scales,['50','250']));
 const s=validateSource(b.source);
 for(const ms of scales){const rows=b.scales[ms],n=Math.floor(s.frameCount*1000/(s.sampleRate*ms));assert(Array.isArray(rows)&&rows.length===n);for(let i=0;i<n;i++)validateChild(s,ms,i,rows[i]);}
 assert(byteSize(b)<=MAX_CHILD_SOURCE_BYTES,'短尺度元録音の台帳上限を超えています。');return b;
}
export async function validateM8ChildRecord(record){
 assert(keys(record,['version','observerVersion','source','scales','digest'])&&hex(record.digest));const {digest:d,...b}=record;validateBody(b);assert(await digest(b)===d,'短尺度台帳の指紋が一致しません。');return record;
}
function completeParentAnalysis(a,w){
 return a&&hex(a.hash)&&a.sampleRate===w.sampleRate&&a.frameCount===w.frameCount&&a.channels===w.channels&&Array.isArray(a.fragments)&&a.fragments.length===Math.floor(w.frameCount/w.sampleRate)&&a.fragments.every((r,i)=>r?.id===a.hash+':'+i*w.sampleRate+':'+(i+1)*w.sampleRate&&r.startFrame===i*w.sampleRate&&r.endFrame===(i+1)*w.sampleRate&&!(r.gapWithin||r.gapBefore||r.gapAfter||r.partial||r.missing||r.deviceMuted));
}
export async function prepareM8ChildSource(file,analysis,{signal,onProgress}={}){
 checkAbort(signal);
 try{
  const w=await readSourceHeader(file,{signal});
  if(w.frameCount<w.sampleRate)return {valid:false,reason:'no_complete_parent'};
  if(w.frameCount>w.sampleRate*MAX_CHILD_SECONDS)return {valid:false,reason:'derived_duration_budget'};
  if(w.sampleRate%20!==0)return {valid:false,reason:'exact_child_grid_unavailable'};
  if(!completeParentAnalysis(analysis,w))return {valid:false,reason:'parent_metadata_unavailable'};
  const result=await analyzeMultiscaleBlob(file,{analysis,scales,signal,onProgress});checkAbort(signal);
  assert(result.hash===analysis.hash&&result.manifest?.complete&&result.manifest?.wholeSource&&result.manifest.originalSha256===analysis.hash&&result.sourceRate===w.sampleRate&&result.frameCount===w.frameCount&&result.channels===w.channels);
  const source=descriptor(w,result.hash),packed={};
  for(const ms of scales){
   const rows=result.scales[ms].observations,n=Math.floor(w.frameCount*1000/(w.sampleRate*ms));assert(rows.length===n&&result.scales[ms].notComputedCompleteWindows===0);
   packed[ms]=rows.map((r,i)=>{
    const g=geometry(source,ms,i);
    assert(r.id===source.hash+':'+ms+'ms:'+g.a+':'+g.b&&r.startFrame===g.a&&r.endFrame===g.b&&r.sourceHash===source.hash&&r.comparisonDomain===g.domain&&canon(r.parents)===canon(g.parents));
    const t=r.texture,valid=multiscaleDistance(r,r,'texture-detail')===0&&multiscaleDistance(r,r,'texture-coarse')===0&&F(t.meanInBandPower)&&t.meanInBandPower>0&&t.channelPooling==='channel power mean, no waveform mix';
    const e=storedMeanSquareEnvelope(r);
    const c={detail:valid?[...t.detail]:null,power:valid?t.meanInBandPower:null,reason:valid?null:'texture-unavailable',
     rms:e.valid?r.level.rms:null,envelope:e.valid?r.shape.bins.map(v=>v.rms):null};
    return validateChild(source,ms,i,c);
   });
  }
  const body=validateBody({version:CHILD_STORE_VERSION,observerVersion:MULTISCALE_VERSION,source,scales:packed});checkAbort(signal);
  const record={...body,digest:await digest(body)};checkAbort(signal);return {valid:true,record};
 }catch(e){if(e?.name==='AbortError'||signal?.aborted)throw e;return {valid:false,reason:'derived_observation_failed',detail:e?.message||'unknown'};}
}
// Record must come from validateM8ChildRecord or prepare/verified store retrieval.
export function deriveStoredM8Parent(record,parentId,childScaleMs,phaseMs=0){
 const s=record?.source;if(!s||record.version!==CHILD_STORE_VERSION||!scales.includes(childScaleMs)||!PHASES.includes(phaseMs))return {valid:false,reason:'invalid_record_or_phase'};
 const match=typeof parentId==='string'&&parentId.match(/^([a-f0-9]{64}):(\d+):(\d+)$/);if(!match||match[1]!==s.hash)return {valid:false,reason:'parent_id_mismatch'};
 const base=Number(match[2]),end=Number(match[3]),shift=s.sampleRate*phaseMs/1000,start=base+shift,step=s.sampleRate*childScaleMs/1000;
 if(!I(base)||base<0||end-base!==s.sampleRate||base%s.sampleRate!==0||end>s.frameCount||!I(shift)||start<0||start+s.sampleRate>s.frameCount||start%step!==0)return {valid:false,reason:'phase_support_unavailable'};
 const count=1000/childScaleMs,children=[];
 for(let k=0;k<count;k++){const i=start/step+k,c=record.scales[childScaleMs]?.[i];if(!c)return {valid:false,reason:'child_support_unavailable'};children.push(inflate(s,childScaleMs,i,c));}
 const out=deriveChildParent({sourceHash:s.hash,sourceRate:s.sampleRate,sourceFrameCount:s.frameCount,channels:s.channels,parentId,startFrame:start,endFrame:start+s.sampleRate,childScaleMs,children,phaseMs});
 if(out.valid)out.domain+='|channelMask='+String(s.channelMask);return out;
}
export function storedM8Envelope(record,ms,index){
 if(!record||record.version!==CHILD_STORE_VERSION||!scales.includes(ms)||!I(index)||index<0||!record.scales[ms]?.[index])return {valid:false,reason:'envelope_support_unavailable'};
 return storedMeanSquareEnvelope(inflate(record.source,ms,index,record.scales[ms][index]));
}
export const emptyM8ChildIndex=()=>({version:CHILD_STORE_VERSION,revision:0,entries:[]});
function validateIndex(value){
 assert(keys(value,['version','revision','entries'])&&value.version===CHILD_STORE_VERSION&&I(value.revision)&&value.revision>=0&&Array.isArray(value.entries)&&value.entries.length<=360);
 const ids=new Set();let total=0;for(const e of value.entries){assert(keys(e,['key','hash','digest','bytes'])&&hex(e.hash)&&hex(e.digest)&&e.key===sourceKey(e.hash)&&!ids.has(e.key)&&I(e.bytes)&&e.bytes>0&&e.bytes<=MAX_CHILD_SOURCE_BYTES+128);ids.add(e.key);total+=e.bytes;}
 assert(total<=MAX_CHILD_STORE_BYTES);return value;
}
function open(factory=globalThis.indexedDB){
 return new Promise((resolve,reject)=>{if(!factory){reject(Error('短尺度台帳保存領域がありません。'));return;}
  const q=factory.open(DB,1);let dead=false;q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE);};
  q.onsuccess=()=>dead?q.result.close():resolve(q.result);q.onerror=()=>{dead=true;reject(q.error)};q.onblocked=()=>{dead=true;reject(Error('短尺度台帳の保存領域を開けません。'));};
 });
}
async function readKeys(keys,factory){
 const db=await open(factory);try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),st=tx.objectStore(STORE),out=[];for(const k of keys){const q=st.get(k);q.onsuccess=()=>out.push([k,q.result]);}
  tx.oncomplete=()=>resolve(new Map(out));tx.onerror=tx.onabort=()=>reject(tx.error??Error('短尺度台帳の読込を中断しました。'));
 });}finally{db.close();}
}
export async function loadM8ChildIndex(factory){return validateIndex((await readKeys([INDEX],factory)).get(INDEX)??emptyM8ChildIndex());}
export function matchesM8ChildAnalysis(record,a){
 const s=record?.source,l=a?.layout;
 return !!s&&a?.hash===s.hash&&a.sampleRate===s.sampleRate&&a.frameCount===s.frameCount&&a.channels===s.channels&&l?.fmtOffset===s.fmtOffset&&l?.fmtLength===s.fmtLength&&l?.dataOffset===s.dataOffset&&l?.blockAlign===s.blockAlign&&(a.sourceByteLength===undefined||a.sourceByteLength===s.sourceByteLength);
}
export async function getM8ChildSource(sourceHash,factory,{analysis}={}){
 assert(hex(sourceHash));const key=sourceKey(sourceHash),rows=await readKeys([INDEX,key],factory),index=validateIndex(rows.get(INDEX)??emptyM8ChildIndex()),entry=index.entries.find(e=>e.key===key),record=rows.get(key);
 if(!entry){assert(record===undefined,'孤立した短尺度台帳があります。');return null;}
 assert(record&&record.source.hash===sourceHash&&record.digest===entry.digest&&byteSize(record)===entry.bytes,'短尺度台帳索引不一致。');await validateM8ChildRecord(record);if(analysis!==undefined)assert(matchesM8ChildAnalysis(record,analysis),'元観測と短尺度台帳の支持が一致しません。');return record;
}
export async function appendM8ChildSource(record,expectedRevision,factory){
 record=structuredClone(record);await validateM8ChildRecord(record);assert(I(expectedRevision)&&expectedRevision>=0&&expectedRevision<Number.MAX_SAFE_INTEGER);
 const key=sourceKey(record.source.hash),bytes=byteSize(record),db=await open(factory);
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite'),st=tx.objectStore(STORE),q=st.get(INDEX);let value,error;
  q.onsuccess=()=>{try{const old=validateIndex(q.result??emptyM8ChildIndex());assert(old.revision===expectedRevision,'短尺度台帳の版競合。再読み込みしてね。');
   const prior=old.entries.find(e=>e.key===key),g=st.get(key);g.onsuccess=()=>{try{
    if(prior){assert(g.result&&prior.digest===record.digest&&prior.bytes===bytes&&canon(g.result)===canon(record),'同じ原SHAの別観測または破損。');value=old;return;}
    assert(g.result===undefined,'孤立した短尺度台帳を上書きしません。');
    value=validateIndex({...old,revision:expectedRevision+1,entries:[...old.entries,{key,hash:record.source.hash,digest:record.digest,bytes}]});st.add(record,key);st.put(value,INDEX);
   }catch(e){error=e;tx.abort();}};
  }catch(e){error=e;tx.abort();}};
  tx.oncomplete=()=>resolve(value);tx.onerror=tx.onabort=()=>reject(error??tx.error??Error('短尺度台帳の保存を中止しました。'));
 });}finally{db.close();}
}
