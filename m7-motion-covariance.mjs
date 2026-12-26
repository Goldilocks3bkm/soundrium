// M7 candidate A: presentation-neutral derived observations, no PCM, no audio I/O.
// Relative unit-power band states are not absolute band energies or source counts.
import {OBSERVER_VERSION} from './observer-motion.mjs';
export const MOTION_COVARIANCE_VERSION='soundrium.motion-covariance.v0';
export const ADJACENT_DETAIL_VERSION='soundrium.adjacent-detail-5s.v0';
// Engineering preregistration, not calibrated physical or statistical thresholds.
export const M7_MOTION_RULES=Object.freeze({dimension:32,vectorRmsFloor:1e-7,bandSdFloor:1e-7,directionDeadband:1e-6,minActiveSteps:2,pairLag:2,probabilityTolerance:1e-6,deltaTolerance:1e-9,eigenTolerance:1e-12,maxEigenSweeps:64});
const R=M7_MOTION_RULES,K=R.dimension,finite=Number.isFinite,int=Number.isSafeInteger;
const sum=a=>a.reduce((s,v)=>s+v,0),close=(a,b,t=R.deltaTolerance)=>finite(a)&&finite(b)&&Math.abs(a-b)<=t;
const unit=x=>finite(x)&&x>=-R.deltaTolerance&&x<=1+R.deltaTolerance;
const axis=row=>sum(row.map((x,k)=>x*k/(K-1)));
const unavail=f=>!!(f?.gapWithin||f?.partial||f?.missing||f?.deviceMuted);
const validPdf=p=>Array.isArray(p)&&p.length===K&&p.every(v=>finite(v)&&v>=0)&&Math.abs(sum(p)-1)<=R.probabilityTolerance;
const sourceOf=f=>typeof f?.sourceHash==='string'&&f.sourceHash?f.sourceHash:(typeof f?.id==='string'&&/^[0-9a-f]{64}:\d+:\d+$/.test(f.id)?f.id.split(':')[0]:null);
const exactDomain=rate=>{const w=Math.round(rate*.064),h=Math.round(rate*.016);return `m0.source-rate.erb32-nested8.v1|fs=${rate}|band=20:${Math.min(7000,rate/2)}|w=${w}|hop=${h}|fft=${2**Math.ceil(Math.log2(w))}`};
export function validateSupportedSecond(f){
 if(!f||typeof f!=='object')return {reason:'missing-second',support:null};
 const sourceHash=sourceOf(f),comparisonDomain=f.comparisonDomain,a=f.startFrame,b=f.endFrame,rate=b-a,numericOnly=f.numericOnly===true;
 if(!sourceHash||typeof comparisonDomain!=='string'||!comparisonDomain||typeof f.id!=='string'||!f.id||!int(a)||!int(b)||a<0||!int(rate)||rate<1000||rate>192000||a%rate||!close(f.start,a/rate)||!close(f.end,b/rate))return {reason:'unsupported-alignment-or-source',support:null};
 const win=Math.round(.064*rate),hop=Math.round(.016*rate),expectedFrames=Math.floor((rate-win)/hop)+1;
 const support={sourceHash,comparisonDomain,sourceRate:rate,startFrame:a,endFrame:b,sourceId:f.id,numericOnly,scaleSeconds:1,windowFrames:win,hopFrames:hop,expectedFrames,expectedPairs:expectedFrames-1,axis:'normalized ERB32 index k/31'};
 if(!numericOnly&&(!/^[0-9a-f]{64}$/.test(sourceHash)||f.id!==sourceHash+':'+a+':'+b||comparisonDomain!==exactDomain(rate)))return {reason:'incompatible-source-domain',support};
 if(unavail(f))return {reason:'unavailable-second',support};
 if((f.sampleRate!=null&&f.sampleRate!==rate)||(f.sourceRate!=null&&f.sourceRate!==rate))return {reason:'inconsistent-source-rate',support};
 if(f.valid!==true||!validPdf(f.detail)||f.rms===0||(!numericOnly&&(!finite(f.rms)||f.rms<0)))return {reason:'undefined-spectrum',support};
 const s=f.support;
 if(s?.windowFrames!==win||s?.hopFrames!==hop||s?.frameCount!==expectedFrames)return {reason:'unsupported-spectral-frame-grid',support};
 return {reason:null,support};
}
const invalidCov=reason=>({valid:false,reason,effectiveRank:null,totalVariance:null,rmsVariation:null,bandVariance:null,eigenvalues:null,correlations:null});
const invalidPair=reason=>({valid:false,reason,bands:null,correlation:null,relativeCovarianceWeight:null,covariance:null,aggregateCorrelation:null,aggregateReason:reason,selectionMargin:null,supportedPairs:0});
const invalidDirection=(reason,expectedSteps=null)=>({valid:false,reason,signedPersistence:null,persistence:null,sign:null,activeSteps:null,expectedSteps,totalVariation:null,activeVariation:null,netChange:null,runLengthByStep:null,signByStep:null,signedDeltas:null});
function invalidMotion(reason,support=null){return {version:MOTION_COVARIANCE_VERSION,type:'relative-motion-covariance',valid:false,reason,support,rules:R,cumulative:invalidCov(reason),delta:invalidCov(reason),direction:invalidDirection(reason,support?.expectedPairs??null),pair:invalidPair(reason)}}
// Fixed ordered cycles, normalize matrix by its trace before diagonalizing so
// low-but-supported variation cannot be lost to an absolute epsilon. Eigenvectors
// deliberately omitted; only invariant eigenvalue entropy is required.
function eigenvaluesOf(cov,trace){
 const a=cov.map(row=>row.map(x=>x/trace));
 for(let sweep=0;sweep<R.maxEigenSweeps;sweep++){
  for(let p=0;p<K-1;p++)for(let q=p+1;q<K;q++){
   const c=a[p][q];if(Math.abs(c)<R.eigenTolerance/K)continue;
   // Jacobi plane rotation, symmetric PSD. Stable small-angle expression.
   const ap=a[p][p],aq=a[q][q],theta=(aq-ap)/(2*c),t=(theta>=0?1:-1)/(Math.abs(theta)+Math.hypot(1,theta));
   const cs=1/Math.hypot(1,t),sn=t*cs;
   for(let k=0;k<K;k++)if(k!==p&&k!==q){const x=a[k][p],y=a[k][q];a[k][p]=a[p][k]=cs*x-sn*y;a[k][q]=a[q][k]=sn*x+cs*y;}
   a[p][p]=ap-t*c;a[q][q]=aq+t*c;a[p][q]=a[q][p]=0;
  }
  let off=0;for(let p=0;p<K-1;p++)for(let q=p+1;q<K;q++)off+=2*a[p][q]*a[p][q];
  if(Math.sqrt(off)<=R.eigenTolerance){
   const values=a.map((r,i)=>r[i]).sort((x,y)=>y-x);
   if(values.some(x=>!finite(x)||x< -R.eigenTolerance*4)||Math.abs(sum(values)-1)>R.eigenTolerance*8)return null;
   const vals=values.map(x=>x<R.eigenTolerance?0:x),mass=sum(vals);
   return {eigenvalues:vals.map(x=>x*trace),effectiveRank:Math.exp(-sum(vals.filter(x=>x>0).map(x=>(x/mass)*Math.log(x/mass))))};
  }
 }
 return null;
}
function covarianceOf(rows){
 const n=rows.length,mean=Array(K).fill(0);
 for(const row of rows)for(let k=0;k<K;k++)mean[k]+=row[k]/n;
 const cov=Array.from({length:K},()=>Array(K).fill(0));
 // Population covariance of the exact supported frame list, not a model of a population of recordings.
 for(const row of rows){const centered=row.map((v,i)=>v-mean[i]);for(let i=0;i<K;i++)for(let j=i;j<K;j++)cov[i][j]+=centered[i]*centered[j]/n;}
 for(let i=0;i<K;i++)for(let j=i+1;j<K;j++)cov[j][i]=cov[i][j];
 const bandVariance=cov.map((r,i)=>Math.max(0,r[i])),totalVariance=sum(bandVariance),rmsVariation=Math.sqrt(totalVariance);
 if(!finite(totalVariance))return {summary:invalidCov('nonfinite-variance'),cov:null};
 const base={totalVariance,rmsVariation,bandVariance};
 // A complete, motionless path is valid support but has no rank or correlation.
 if(totalVariance===0||rmsVariation<R.vectorRmsFloor)return {summary:{...invalidCov(totalVariance===0?'zero-variance':'below-relative-variation-floor'),...base},cov:null};
 const eig=eigenvaluesOf(cov,totalVariance);
 if(!eig)return {summary:{...invalidCov('eigen-solver-not-converged'),...base},cov:null};
 const correlations=Array.from({length:K},(_,i)=>Array.from({length:K},(_,j)=>{
   if(Math.sqrt(bandVariance[i])<R.bandSdFloor||Math.sqrt(bandVariance[j])<R.bandSdFloor)return null;
   return Math.max(-1,Math.min(1,cov[i][j]/Math.sqrt(bandVariance[i]*bandVariance[j])));
 }));
 return {summary:{valid:true,reason:null,...base,...eig,correlations},cov};
}
// The selected pair is a declared geometry candidate: only lag-two pairs in fixed
// band order (different from immediate overlapping soft-bin neighbors). Rank and
// pair are independent diagnostics of a closed relative distribution, not p-values.
// Selection uses covariance magnitude, not maximal Pearson coefficient.
function pickPair({summary:s,cov}){
 if(!s.valid||!cov)return invalidPair(s.reason);
 let best=null,bestMagnitude=-1,runnerUp=0,totalWeight=0,weighted=0,supportedPairs=0;
 for(let i=0;i<K-R.pairLag;i++){
  const j=i+R.pairLag,c=s.correlations[i][j];if(c===null)continue;
  const a=Math.abs(cov[i][j]);supportedPairs++;totalWeight+=a;weighted+=a*c;
  if(a>bestMagnitude){runnerUp=Math.max(runnerUp,bestMagnitude);bestMagnitude=a;best={valid:true,reason:null,bands:[i,j],correlation:c,covariance:cov[i][j],relativeCovarianceWeight:a/s.totalVariance};}
  else runnerUp=Math.max(runnerUp,a);
 }
 return best?{...best,aggregateCorrelation:totalWeight>0?Math.max(-1,Math.min(1,weighted/totalWeight)):null,aggregateReason:totalWeight>0?null:'zero-fixed-lag-covariance-weight',selectionMargin:(bestMagnitude-runnerUp)/s.totalVariance,supportedPairs}:invalidPair('no-supported-fixed-lag-pair');
}
function directionOf(deltas){
 let positive=0,negative=0,lastSign=0,lastRun=0,totalVariation=0,activeVariation=0,netChange=0;
 const runLengthByStep=[],signByStep=[];
 for(const d of deltas){
  if(!finite(d))return invalidDirection('missing-direction',deltas.length);
  netChange+=d;totalVariation+=Math.abs(d);
  const sign=Math.abs(d)>R.directionDeadband?Math.sign(d):0;
  if(sign===1)positive++;if(sign===-1)negative++;
  if(sign)activeVariation+=Math.abs(d);
  lastRun=sign?(sign===lastSign?lastRun+1:1):0;lastSign=sign;
  runLengthByStep.push(lastRun);signByStep.push(sign);
 }
 const activeSteps=positive+negative,base={activeSteps,expectedSteps:deltas.length,totalVariation,activeVariation,netChange};
 if(activeSteps<R.minActiveSteps)return {...invalidDirection('below-active-step-floor',deltas.length),...base};
 const signedPersistence=(positive-negative)/activeSteps;
 return {valid:true,reason:null,signedPersistence,persistence:Math.abs(signedPersistence),sign:Math.sign(signedPersistence),...base,runLengthByStep,signByStep,signedDeltas:deltas.slice()};
}
export function deriveMotionCovariance(node){
 const check=validateSupportedSecond(node),s=check.support;if(check.reason)return invalidMotion(check.reason,s);
 const m=node.observers?.motion;
 if(m?.version!==OBSERVER_VERSION||m.supportSeconds!==1||m.windowFrames!==s.windowFrames||m.hopFrames!==s.hopFrames||m.validPairs!==s.expectedPairs||!Array.isArray(m.trajectory)||m.trajectory.length!==s.expectedFrames)return invalidMotion('incomplete-or-incompatible-motion',s);
 const path=[Array(K).fill(0)],steps=[],directions=[];let tvTotal=0,net=0;
 for(let i=0;i<m.trajectory.length;i++){
  const r=m.trajectory[i],t=(i*s.hopFrames+s.windowFrames/2)/s.sourceRate;
  if(!r||!close(r.t,t)||!unit(r.centroid))return invalidMotion('incomplete-or-inconsistent-motion-grid',s);
  if(i===0){if(r.tv!==null||r.direction!==null||r.delta!=null)return invalidMotion('invalid-first-frame',s);continue;}
  const d=r.delta;
  if(!Array.isArray(d)||d.length!==K||d.some(x=>!finite(x)||Math.abs(x)>1+R.deltaTolerance)||Math.abs(sum(d))>R.deltaTolerance)return invalidMotion('invalid-relative-delta',s);
  const tv=sum(d.map(Math.abs))/2,direction=axis(d),prior=m.trajectory[i-1];
  if(!unit(tv)||!close(r.tv,tv)||!close(r.direction,direction)||!close(r.centroid-prior.centroid,direction))return invalidMotion('inconsistent-motion-summary',s);
  tvTotal+=tv;net+=direction;steps.push(d.slice());directions.push(direction);path.push(path.at(-1).map((x,k)=>x+d[k]));
 }
 if(!close(m.meanTV,tvTotal/steps.length)||!close(m.netCentroidChange,net))return invalidMotion('inconsistent-motion-summary',s);
 // Existence check only: per-band lower bounds of any possible nonnegative
 // starting distribution. No anchor is reconstructed, and observed 1s detail
 // cannot be substituted for the unweighted frame mean. Check centroid range
 // against the remaining free mass to catch impossible (though closed) paths.
 const mins=Array(K).fill(0);for(const p of path)for(let k=0;k<K;k++)mins[k]=Math.min(mins[k],p[k]);
 const need=mins.map(x=>-x),free=1-sum(need),first=m.trajectory[0].centroid,lower=axis(need);
 if(free < -R.probabilityTolerance||first < lower-R.probabilityTolerance||first > lower+free+R.probabilityTolerance)return invalidMotion('impossible-relative-path',s);
 const cumulative=covarianceOf(path),delta=covarianceOf(steps),direction=directionOf(directions),pair=pickPair(cumulative);
 return {version:MOTION_COVARIANCE_VERSION,type:'relative-motion-covariance',valid:true,reason:null,support:s,rules:R,cumulative:cumulative.summary,delta:delta.summary,direction,pair};
}
const invalidFive=(reason,support=null)=>({version:ADJACENT_DETAIL_VERSION,type:'adjacent-detail-5s',valid:false,reason,support,rules:R,members:support?.memberIds??null,distances:null,centroids:null,direction:invalidDirection(reason,4)});
/** Exact non-overlap five-second support; no skipping or shifting around a gap.
 * Sorting the ledger by frame position does not permute the observed time axis.
 */
export function deriveFiveSecondMotion(rows){
 if(!Array.isArray(rows)||rows.length!==5)return invalidFive('exact-five-second-support-required');
 const checks=rows.map(validateSupportedSecond);
 if(checks.some(c=>c.reason))return invalidFive(checks.find(c=>c.reason).reason);
 const p=rows.map((f,i)=>({f,s:checks[i].support})).sort((a,b)=>a.s.startFrame-b.s.startFrame),first=p[0].s,rate=first.sourceRate,start=first.startFrame;
 const support={sourceHash:first.sourceHash,comparisonDomain:first.comparisonDomain,sourceRate:rate,startFrame:start,endFrame:start+5*rate,scaleSeconds:5,numericOnly:first.numericOnly,memberIds:p.map(a=>a.s.sourceId),expectedPairs:4,axis:first.axis};
 if(start%(5*rate)!==0)return invalidFive('unaligned-five-second-support',support);
 if(p.some(({s},i)=>s.sourceHash!==first.sourceHash||s.comparisonDomain!==first.comparisonDomain||s.numericOnly!==first.numericOnly||s.sourceRate!==rate||s.startFrame!==start+i*rate||s.endFrame!==start+(i+1)*rate)||new Set(support.memberIds).size!==5)return invalidFive('mixed-gapped-or-duplicate-support',support);
 const members=p.map(x=>x.f),centroids=members.map(f=>axis(f.detail)),distances=[],deltas=[];
 for(let i=1;i<5;i++){
  const a=members[i-1].detail,b=members[i].detail;
  distances.push(Math.sqrt(sum(a.map((v,k)=>(Math.sqrt(v)-Math.sqrt(b[k]))**2))/2));
  deltas.push(centroids[i]-centroids[i-1]);
 }
 return {version:ADJACENT_DETAIL_VERSION,type:'adjacent-detail-5s',valid:true,reason:null,support,rules:R,members:support.memberIds.slice(),distances,centroids,direction:directionOf(deltas)};
}
