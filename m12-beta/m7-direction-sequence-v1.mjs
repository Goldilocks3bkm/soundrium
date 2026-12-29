// R3 candidate, presentation-neutral. Exact one-second relative ERB32 direction
// support is validated by the frozen X1 validator. No PCM or source attribution.
import {deriveMotionCovariance,M7_MOTION_RULES,MOTION_COVARIANCE_VERSION} from './m7-motion-covariance.mjs';
export const DIRECTION_SEQUENCE_VERSION='soundrium.relative-direction-sequence.v1';
const deadband=M7_MOTION_RULES.directionDeadband;
const rules=Object.freeze({deadband,zeroBreaksRun:true,adjacency:'consecutive-original-steps-both-active',netSignBasis:'sum-of-canonical-relative-centroid-deltas; deadband applied to sum',validatorVersion:MOTION_COVARIANCE_VERSION});
const blank=(reason,support=null)=>({version:DIRECTION_SEQUENCE_VERSION,valid:false,reason,support,supportComplete:false,rules,activeSteps:null,zeroSteps:null,positiveSteps:null,negativeSteps:null,activeAdjacencies:null,sameDirectionAdjacencies:null,sameDirectionRatio:null,reversalCount:null,longestRun:null,runCount:null,netSign:null,netChange:null,signByStep:null,runLengthByStep:null,legacySignedPersistence:null});
export function deriveDirectionSequence(node){
 const old=deriveMotionCovariance(node);
 if(!old.valid)return blank(old.reason,old.support);
 // X1 canonical directions are reconstructed from and checked against stored
 // deltas, not inferred from an average spectrum; this also covers X1's
 // below-active-floor case without inventing signs or bridging missing frames.
 const deltas=node.observers.motion.trajectory.slice(1).map(r=>r.delta.reduce((s,x,k)=>s+x*k/31,0));
 const signByStep=deltas.map(d=>Math.abs(d)>deadband?Math.sign(d):0);
 let netChange=0,positiveSteps=0,negativeSteps=0,activeAdjacencies=0,sameDirectionAdjacencies=0,reversals=0,longestRun=0,runCount=0,run=0,previous=0;
 const runLengthByStep=[];
 for(let i=0;i<signByStep.length;i++){
  const s=signByStep[i];netChange+=deltas[i];
  if(s>0)positiveSteps++;else if(s<0)negativeSteps++;
  if(s&&previous){
   activeAdjacencies++;if(s===previous)sameDirectionAdjacencies++;else reversals++;
  }
  if(s){if(s!==previous)runCount++;run=s===previous?run+1:1;}else run=0;
  longestRun=Math.max(run,longestRun);runLengthByStep.push(run);previous=s;
 }
 const activeSteps=positiveSteps+negativeSteps,zeroSteps=signByStep.length-activeSteps;
 const reason=activeAdjacencies?null:activeSteps?'no-consecutive-active-directions':'no-active-directions';
 return {...blank(reason,old.support),valid:reason===null,supportComplete:true,activeSteps,zeroSteps,positiveSteps,negativeSteps,activeAdjacencies,sameDirectionAdjacencies,
  sameDirectionRatio:activeAdjacencies?sameDirectionAdjacencies/activeAdjacencies:null,reversalCount:activeAdjacencies?reversals:null,longestRun,runCount,
  netSign:Math.abs(netChange)>deadband?Math.sign(netChange):0,netChange,signByStep,runLengthByStep,legacySignedPersistence:old.direction.signedPersistence};
}
