// Optional, source-bound provenance. Not signature, location or author evidence.
export const SOURCE_PROVENANCE_VERSION='soundrium.source-provenance.v1';
export const CAPTURE_CONSTRAINTS=Object.freeze({echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:Object.freeze({ideal:2,max:2})});
const HASH=/^[a-f0-9]{64}$/;
const int=Number.isSafeInteger, bool=x=>typeof x==='boolean', obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function assert(x){if(!x)throw Error('元録音の由来情報が不正です。録音は変更しません。');}
const keys=(o,list)=>obj(o)&&Object.keys(o).length===list.length&&list.every(k=>Object.hasOwn(o,k));
const time=x=>int(x)&&x>=0&&x<=8640000000000000;
const allowed=['sampleRate','channelCount','echoCancellation','noiseSuppression','autoGainControl'];
const settingOK=(k,v)=>k==='sampleRate'?int(v)&&v>=1&&v<=1000000:k==='channelCount'?int(v)&&v>=1&&v<=64:bool(v);
export function captureTrackSettings(raw){const o={};for(const k of allowed)if(settingOK(k,raw?.[k]))o[k]=raw[k];return o;}
export function validateSourceProvenance(p,source){
 if(p===undefined)return undefined; // legacy: no evidence, not a new import
 assert(keys(p,['version','sourceHash','kind','ingestedAt','sampleRate','channels','frames','acquisition']));
 assert(p.version===SOURCE_PROVENANCE_VERSION&&typeof p.sourceHash==='string'&&HASH.test(p.sourceHash)&&p.sourceHash===source.hash&&time(p.ingestedAt));
 assert(int(p.sampleRate)&&p.sampleRate>0&&p.sampleRate===source.sampleRate&&int(p.channels)&&p.channels>0&&p.channels===source.channels&&int(p.frames)&&p.frames>0&&p.frames===source.frameCount);
 if(p.kind==='wav-import'){assert(p.acquisition===null);return structuredClone(p);}
 assert(p.kind==='local-capture'&&[1,2].includes(p.channels));const c=p.acquisition;
 assert(keys(c,['basis','firstContextFrame','endContextFrame','firstChunkReceivedAt','doneReceivedAt','requestedConstraints','actualTrackSettings','endReason']));
 assert(c.basis==='web-audio-context-pcm'&&int(c.firstContextFrame)&&c.firstContextFrame>=0&&int(c.endContextFrame)&&c.endContextFrame-c.firstContextFrame===p.frames&&time(c.firstChunkReceivedAt)&&time(c.doneReceivedAt)&&['stopped','limit','interrupted'].includes(c.endReason));
 // Wall-clock can be adjusted. Never infer chronology/duration from receipt times;
 // exact duration and continuity are given only by context frame count.
 const q=c.requestedConstraints;
 assert(keys(q,['echoCancellation','noiseSuppression','autoGainControl','channelCount'])&&q.echoCancellation===false&&q.noiseSuppression===false&&q.autoGainControl===false&&keys(q.channelCount,['ideal','max'])&&q.channelCount.ideal===2&&q.channelCount.max===2);
 assert(obj(c.actualTrackSettings)&&Object.entries(c.actualTrackSettings).every(([k,v])=>allowed.includes(k)&&settingOK(k,v)));
 return structuredClone(p);
}
export function makeSourceProvenance(analysis,{ingestedAt,captureMetadata=null}={}){
 const p={version:SOURCE_PROVENANCE_VERSION,sourceHash:analysis.hash,kind:captureMetadata?'local-capture':'wav-import',ingestedAt,sampleRate:analysis.sampleRate,channels:analysis.channels,frames:analysis.frameCount,acquisition:null};
 if(captureMetadata){
  assert(captureMetadata.sampleRate===p.sampleRate&&captureMetadata.channels===p.channels&&captureMetadata.frames===p.frames);
  p.acquisition={basis:'web-audio-context-pcm',firstContextFrame:captureMetadata.firstContextFrame,endContextFrame:captureMetadata.endContextFrame,firstChunkReceivedAt:captureMetadata.firstChunkReceivedAt,doneReceivedAt:captureMetadata.doneReceivedAt,requestedConstraints:structuredClone(CAPTURE_CONSTRAINTS),actualTrackSettings:captureTrackSettings(captureMetadata.settings),endReason:captureMetadata.reason};
 }
 return validateSourceProvenance(p,analysis);
}
export function provenanceField(p){return p===undefined?{}:{provenance:p};}
