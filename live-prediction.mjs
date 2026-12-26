// Prospective, ephemeral native-rate capture-context prediction.
// It uses completed numeric PDFs, not audio synthesis or inferred source events.
// Target is the first full one-second window at least one second beyond the
// observed AudioContext clock at issue. This delayed horizon is not the old
// retrospective consecutive-next-window observer.
export const LIVE_PREDICTION_VERSION='soundrium.live-delayed-prediction.v1';
const pdf=a=>Array.isArray(a)&&a.length===32&&a.every(x=>Number.isFinite(x)&&x>=0)&&Math.abs(a.reduce((s,x)=>s+x,0)-1)<1e-6;
const integer=Number.isSafeInteger;
export function validLiveClock(clock){
 return !!clock&&integer(clock.rate)&&clock.rate>=8000&&clock.rate<=192000&&integer(clock.firstContextFrame)&&clock.firstContextFrame>=0&&
 integer(clock.currentContextFrame)&&integer(clock.receivedFrames)&&clock.receivedFrames>=0&&clock.currentContextFrame>=clock.firstContextFrame+clock.receivedFrames;
}
export function unknownPrediction(issue,reason='unconfirmed-target'){
 return {...issue,status:'unknown',reason,errors:null};
}
export function issueLivePrediction(rows,clock,{limit=30}={}){
 if(!Array.isArray(rows)||rows.length<5||!validLiveClock(clock)||clock.receivedFrames<rows.length*clock.rate||
    !Number.isInteger(limit)||limit<1||limit>30)return null;
 const history=[];
 for(let i=rows.length-1;i>=0&&history.length<20;i--){
  const r=rows[i];if(!r?.valid||!pdf(r.detail))break;history.unshift(r.detail.slice());
 }
 if(history.length<5)return null;
 const targetIndex=Math.ceil((clock.currentContextFrame-clock.firstContextFrame)/clock.rate)+1;
 if(targetIndex>=limit||targetIndex<rows.length+1)return null;
 const start=clock.firstContextFrame+targetIndex*clock.rate;
 if(start-clock.currentContextFrame<clock.rate)return null;
 const previous=history.at(-1),mean=previous.map((_,k)=>history.reduce((s,r)=>s+r[k],0)/history.length);
 const median=previous.map((_,k)=>{const a=history.map(r=>r[k]).sort((x,y)=>x-y),i=a.length>>1;return a.length%2?a[i]:(a[i-1]+a[i])/2});
 const mass=median.reduce((s,x)=>s+x,0);
 return {version:LIVE_PREDICTION_VERSION,status:'pending',targetIndex,targetContextStart:start,targetContextEnd:start+clock.rate,issuedContextFrame:clock.currentContextFrame,
   rate:clock.rate,firstContextFrame:clock.firstContextFrame,historyStart:rows.length-history.length,historyEnd:rows.length,
   baselines:{previous,mean,median:mass>0?median.map(x=>x/mass):null}};
}
export function scoreLivePrediction(issue,index,summary,{clock}={}){
 if(issue?.version!==LIVE_PREDICTION_VERSION||issue.status!=='pending')return issue;
 if(index>issue.targetIndex)return unknownPrediction(issue,'target-passed');
 if(index!==issue.targetIndex)return issue;
 // Score only the exact fully acquired target while the capture clock is
 // still trusted. No retrospective scoring after stop, clock loss or gaps.
 if(!validLiveClock(clock)||clock.rate!==issue.rate||clock.firstContextFrame!==issue.firstContextFrame||
   !integer(issue.issuedContextFrame)||!integer(issue.targetContextStart)||!integer(issue.targetContextEnd)||
   issue.targetContextStart!==issue.firstContextFrame+index*issue.rate||issue.targetContextEnd!==issue.targetContextStart+issue.rate||
   issue.targetContextStart-issue.issuedContextFrame<issue.rate||
   clock.receivedFrames<(index+1)*issue.rate||clock.currentContextFrame<issue.targetContextEnd)
  return unknownPrediction(issue,'clock-or-support-unconfirmed');
 if(!summary?.valid||!pdf(summary.detail))return unknownPrediction(issue,'target-observer-unavailable');
 const h=(a,b)=>Math.sqrt(a.reduce((s,x,i)=>s+(Math.sqrt(x)-Math.sqrt(b[i]))**2,0)/2);
 return {...issue,status:'scored',errors:Object.fromEntries(Object.entries(issue.baselines).map(([name,p])=>[name,pdf(p)?h(summary.detail,p):null]))};
}
