// Recording pressure always outranks preview. No action changes capture
// duration or drops raw audio. Time gates govern preview work only.
export const PREVIEW_FIRST_SECONDS=5,PREVIEW_INTERVAL_SECONDS=30;
export function livePreviewDecision({phase,enabled,disabled,job,worldJob,capture,lastAttempt=0}){
 if(phase!=='recording'||!enabled||disabled)return {action:'stop'};
 const c=capture;
 if(!c||typeof c.sessionId!=='string'||typeof c.epoch!=='string'||!Number.isFinite(c.sampleRate)||c.sampleRate<=0||!Number.isFinite(c.durableFrames))return {action:'wait'};
 const seconds=Math.floor(c.durableFrames/c.sampleRate),pressure=(c.storagePendingBlocks??0)>4||(c.pendingSeconds??0)>1||c.receiptUncertain===true;
 if(pressure)return {action:'pressure',seconds};
 if(job||worldJob||seconds<PREVIEW_FIRST_SECONDS||lastAttempt>0&&seconds-lastAttempt<PREVIEW_INTERVAL_SECONDS)return {action:'wait',seconds};
 return {action:'preview',seconds};
}
export function mayDisplayPreview({job,scope,phase,enabled}){
 return !!job&&!job.cancelling&&job.scope===scope&&phase==='recording'&&enabled===true;
}

// Freeze only the last verified preview for a normal stop awaiting automatic
// adoption. This is display-only; never republishes a provisional packet.
export function shouldHoldPreview({phase,autoGrow,hasPreview,enabled=true}){
 return autoGrow===true&&hasPreview===true&&enabled===true&&['stopping','draining','complete'].includes(phase);
}
export function isConfirmedWorldOutcome(kind,outcome){
 return kind==='result'&&['numeric-reconstructed','numeric-partial','unchanged'].includes(outcome);
}
