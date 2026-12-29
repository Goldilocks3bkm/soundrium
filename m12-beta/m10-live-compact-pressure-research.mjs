// Pure raw-capture load hint. These values are scheduling policy, not evidence
// of durable PCM. Existing capture/worklet credit and safety limits stay fixed.
const I=Number.isSafeInteger,assert=(x,m)=>{if(!x)throw Error(m)};
export const DEFAULT_CAPTURE_PRESSURE=Object.freeze({highPending:2,lowPending:0,highLagSeconds:.40,lowLagSeconds:.125,releaseDwellMs:500,releaseLowSamples:2});
export function createCapturePressureGate({sessionId,epoch,now=()=>performance.now(),thresholds=DEFAULT_CAPTURE_PRESSURE}={}){
 const p={...DEFAULT_CAPTURE_PRESSURE,...thresholds};assert(I(p.highPending)&&p.highPending>=1&&I(p.lowPending)&&p.lowPending>=0&&p.lowPending<p.highPending&&Number.isFinite(p.highLagSeconds)&&p.highLagSeconds>0&&Number.isFinite(p.lowLagSeconds)&&p.lowLagSeconds>=0&&p.lowLagSeconds<p.highLagSeconds&&Number.isFinite(p.releaseDwellMs)&&p.releaseDwellMs>=0&&I(p.releaseLowSamples)&&p.releaseLowSamples>=1,'Invalid pressure hysteresis');
 let held=true,reason='awaiting-capture-state',lastHigh=null,lowSamples=0,lastLow=null,lastAt=null,latest=null,terminal=false,holds=0,releases=0;
 function high(why,t){if(!held)holds++;held=true;reason=why;lastHigh=t;lowSamples=0;lastLow=null;terminal=false}
 function low(t){if(lastLow===null||t>lastLow){lowSamples++;lastLow=t}if(held&&lowSamples>=p.releaseLowSamples&&(lastHigh===null||t-lastHigh>=p.releaseDwellMs)){held=false;reason=null;releases++;lowSamples=0;lastLow=null}}
 function observe(s){if(s?.sessionId!==sessionId||s?.epoch!==epoch)return false;const t=now();assert(Number.isFinite(t)&&(lastAt===null||t>=lastAt),'Pressure clock regressed');lastAt=t;
  const {status,receivedFrames,durableFrames,storagePendingBlocks,sampleRate}=s;
  if(!I(receivedFrames)||!I(durableFrames)||receivedFrames<durableFrames||durableFrames<0||!I(storagePendingBlocks)||storagePendingBlocks<0||!I(sampleRate)||sampleRate<=0){high('capture-state-unknown',t);return true}
  if(latest&&(receivedFrames<latest.receivedFrames||durableFrames<latest.durableFrames||sampleRate!==latest.sampleRate)){high('capture-clock-regression',t);return true}
  const lagSeconds=(receivedFrames-durableFrames)/sampleRate;latest={status,receivedFrames,durableFrames,storagePendingBlocks,sampleRate,lagSeconds};
  // Confirmed terminal *hint* permits explicit analysis drain only; actual
  // journal pin still proves seal/gap/tail. Receipt uncertainty never releases.
  if(['complete','interrupted'].includes(status)&&s.journalState===status&&!s.receiptUncertain&&storagePendingBlocks===0){terminal=true;held=true;reason='terminal-awaiting-explicit-drain';return true}
  if(status!=='recording'){high(['stopping','draining'].includes(status)?'capture-draining':'capture-not-recording',t);return true}
  terminal=false;
  if(storagePendingBlocks>=p.highPending||lagSeconds>=p.highLagSeconds){high('raw-storage-pressure',t);return true}
  if(storagePendingBlocks<=p.lowPending&&lagSeconds<=p.lowLagSeconds)low(t);
  // Medium loads do not clear the hold nor reset the last-high dwell. Two
  // later low samples with no intervening high are required for release.
  return true;
 }
 const allows=finish=>terminal?!!finish:!held;
 const state=()=>({held,reason,terminal,latest:latest?{...latest}:null,holds,releases,thresholds:{...p}});
 return Object.freeze({observe,allows,state})
}
