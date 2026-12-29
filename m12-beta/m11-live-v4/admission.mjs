import {MAX_EPOCH_BYTES,MAX_EPOCH_SECONDS,MAX_BLOCK_BYTES} from '../m10-live-journal.mjs';
export const CAPTURE_CREDITS=32;
export const G4_RAW_LIMIT=3*1024**3,HEADER_BYTES=56,HEADER_VERSION='capture-f32le-riff-fact-v1',LONG_SECONDS=[3600,7200],READ_LIMIT=4*1024**2;
const demand=(c,s)=>{if(!c)throw Error(s)};
export function admitLongDuration({seconds,sampleRate,channels,availableBytes=null,analysisReserveBytes=0}){
 demand(Number.isSafeInteger(seconds)&&seconds>=1&&seconds<=MAX_EPOCH_SECONDS,'explicit whole-second selection from 1 to 7200 seconds required');
 demand(Number.isSafeInteger(sampleRate)&&sampleRate>=8000&&sampleRate<=192000&&[1,2].includes(channels),'unsupported actual format');
 demand(Number.isSafeInteger(analysisReserveBytes)&&analysisReserveBytes>=0&&(availableBytes===null||Number.isFinite(availableBytes)&&availableBytes>=0),'invalid estimate');
 const frames=seconds*sampleRate,rawBytes=frames*4*channels,wavBytes=rawBytes+HEADER_BYTES,blockFrames=Math.floor(sampleRate/4);
 demand(seconds<=MAX_EPOCH_SECONDS&&rawBytes<=MAX_EPOCH_BYTES&&wavBytes<=G4_RAW_LIMIT&&rawBytes<=0xffffffff-48&&frames<=0xffffffff&&blockFrames*channels*4<=MAX_BLOCK_BYTES,'selected full duration exceeds resource or canonical RIFF limit; choose a supported explicit duration');
 demand(availableBytes===null||availableBytes>=rawBytes+analysisReserveBytes,'advisory free capacity below requested duration; hold rather than shorten');
 return Object.freeze({seconds,sampleRate,channels,frames,rawBytes,wavBytes,blockFrames,leafCount:Math.ceil(frames/blockFrames),credits:CAPTURE_CREDITS,estimateState:availableBytes===null?'unknown':'advisory-fit',storageGuaranteed:false});
}
export function verifyLongBegin(plan,begin){
 demand(begin.sampleRate===plan.sampleRate&&begin.channels===plan.channels&&begin.maxFrames===plan.frames&&begin.blockFrames===plan.blockFrames&&begin.credits===plan.credits&&Number.isSafeInteger(begin.firstContextFrame)&&begin.firstContextFrame>=0&&Number.isSafeInteger(begin.firstContextFrame+plan.frames),'actual worklet format or full-duration cap mismatch: hold, no epoch');
 return true;
}
export function canRequestLong({secure,foreground,gesture,lockOwned,storageReady,oldMutationPending,closing,receiptUnknown}){
 return secure===true&&foreground===true&&gesture===true&&lockOwned===true&&storageReady===true&&oldMutationPending===false&&closing===false&&receiptUnknown===false;
}
export function makeCanonicalHeader({sampleRate,channels,frames}){
 demand(Number.isSafeInteger(sampleRate)&&sampleRate>=8000&&sampleRate<=192000&&[1,2].includes(channels)&&Number.isSafeInteger(frames)&&frames>0&&frames<=sampleRate*MAX_EPOCH_SECONDS,'invalid frame format');
 const align=4*channels,n=frames*align;demand(n<=0xffffffff-48&&n+56<=G4_RAW_LIMIT&&frames<=0xffffffff,'canonical RIFF size beyond gate');
 const b=new Uint8Array(56),d=new DataView(b.buffer),tag=(o,s)=>{for(let i=0;i<s.length;i++)d.setUint8(o+i,s.charCodeAt(i))};
 tag(0,'RIFF');d.setUint32(4,48+n,true);tag(8,'WAVE');tag(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,3,true);d.setUint16(22,channels,true);d.setUint32(24,sampleRate,true);d.setUint32(28,sampleRate*align,true);d.setUint16(32,align,true);d.setUint16(34,32,true);tag(36,'fact');d.setUint32(40,4,true);d.setUint32(44,frames,true);tag(48,'data');d.setUint32(52,n,true);return b;
}

/** Independent expected ACK binding for long capture. Called before transfer
 * so storage cannot return a credit for another occurrence or another PCM. */
export async function expectedLongLeaf(meta,chunk){
 const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
 const pcmSha256=await hash(chunk.bytes),endFrame=chunk.startFrame+chunk.frames;
 const tuple=[meta.version,'leaf',meta.sessionId,meta.epoch,chunk.seq,chunk.startFrame,endFrame,chunk.contextStart,chunk.contextEnd,chunk.sampleRate,chunk.channels,pcmSha256,meta.root,chunk.terminal];
 const root=await hash(new TextEncoder().encode(JSON.stringify(tuple)));
 return {pcmSha256,root};
}
export function verifyLongLeaf(expected,receipt){
 demand(expected.pcmSha256===receipt.pcmSha256&&expected.root===receipt.root,'Long capture PCM/root receipt mismatch');return true;
}
