// R3 numerical candidate ONLY. Not registered, rendered or adopted.
// Local x/y/z in an existing 1s layer slot's own frame. The R2b placement,
// owner, activation, dimensions and existing transform remain authoritative.
import {DIRECTION_SEQUENCE_VERSION} from './m7-direction-sequence-v1.mjs';
export const WALL_CANDIDATE_VERSION='soundrium.r3-local-fold-wall.candidate-v0';
const rule=Object.freeze({thinFraction:.08,stations:6}); // design choices, not measured thresholds
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const no=reason=>({version:WALL_CANDIDATE_VERSION,valid:false,reason,mesh:null});
export function proposeLocalFoldWall(slot,obs){
 if(!slot||typeof slot.sourceId!=='string'||!slot.sourceId||!['halfWidth','halfHeight','halfDepth'].every(k=>Number.isFinite(slot[k])&&slot[k]>0)||!Number.isSafeInteger(slot.ordinal)||slot.ordinal<0||!unit(slot.activation)||slot.activation===0)return no('invalid-existing-slot');
 if(obs?.support?.sourceId!==slot.sourceId)return no('owner-source-mismatch');
 if(obs?.version!==DIRECTION_SEQUENCE_VERSION||!obs.valid||obs.supportComplete!==true||obs.support?.scaleSeconds!==1||!unit(obs.sameDirectionRatio)||!Number.isSafeInteger(obs.activeAdjacencies)||obs.activeAdjacencies<=0||!Number.isSafeInteger(obs.support?.expectedPairs)||obs.support.expectedPairs<2||!Number.isSafeInteger(obs.activeSteps)||obs.activeSteps<2||!Number.isSafeInteger(obs.longestRun)||obs.longestRun<2&&obs.sameDirectionRatio>0)return no('unsupported-direction-sequence');
 const coverage=obs.activeAdjacencies/(obs.support.expectedPairs-1),runFraction=obs.longestRun/obs.activeSteps;
 if(!unit(coverage)||!unit(runFraction)||obs.activeAdjacencies>=obs.activeSteps||obs.activeSteps>obs.support.expectedPairs||obs.longestRun<1)return no('inconsistent-direction-sequence');
 const {halfWidth:w,halfHeight:h,halfDepth:d}=slot;
 // Continuous floor-to-wall transformation: incomplete active adjacency retains
 // more of the old cross section; full coverage makes a thin vertical solid.
 // No sign is used here (old signed bend remains an independent writer).
 const fold=1-(obs.sameDirectionRatio+runFraction)/2;
 const thicknessFraction=1-coverage*(1-rule.thinFraction),t=d*thicknessFraction,amp=d-t;
 const zig=[-1,.8,-.8,.8,-.8,1],vertices=[],indices=[],centers=[];
 for(let i=0;i<rule.stations;i++){
  const u=i/(rule.stations-1),x=w*(2*u-1),z=amp*((1-fold)*(2*u-1)+fold*zig[i]);centers.push([x,z]);
  vertices.push([x,-h,z-t],[x,-h,z+t],[x,h,z+t],[x,h,z-t]);
 }
 // Closed indexed mesh, each section joins the same four vertices.
 const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
 for(let i=0;i<rule.stations-1;i++)for(let k=0;k<4;k++){
  const a=i*4+k,b=i*4+(k+1)%4,c=b+4,d=a+4;quad(a,d,c,b);
 }
 quad(0,1,2,3);const end=(rule.stations-1)*4;quad(end,end+3,end+2,end+1);
 return {version:WALL_CANDIDATE_VERSION,valid:true,reason:null,rule,slotOrdinal:slot.ordinal,activation:slot.activation,sourceId:obs.support.sourceId,fold,coverage,runFraction,thicknessFraction,mesh:{vertices,indices,centers}};
}
