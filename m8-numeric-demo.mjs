// Explicitly invented numeric observations. No waveform, file, raw source,
// real location, user recording or measurement claim. Kept separate from
// the earlier visual numeric demo (numeric-demo.mjs).
export const M8_NUMERIC_DEMO_VERSION='soundrium.m8-hypothetical-demo.v1';
export const M8_NUMERIC_DEMO_LABEL='関係の道・仮想数値見本（音声なし）';
export const M8_NUMERIC_DEMO_ANCHOR='m8-numeric-X';
const RATE=16000,OBSERVER='soundrium.shape-motion-hpr.local.v1';
const domain='m8-hypothetical-numeric-v1';
const PROFILE=Object.freeze([
 ['X',.20,.40,0,'出発点'],
 ['A',.21,.90,.40,'音色の候補'],
 ['B',.60,.41,-.40,'かたちの候補'],
 ['C',.40,.60,.02,'動きの候補'],
 ['D',.40,.60,.02,'同率の候補'],
 ['E',.80,.80,.20,'道の先の候補']
]);
// A synthetic spectrum with mass at the lowest/highest detail bands. Two
// consecutive half-second probability rows give exact signed increments;
// the weighted mean matches the whole-second hypothetical detail.
function spectrum(p){const d=Array(32).fill(0);d[0]=1-p;d[31]=p;return d;}
function coarseOf(detail){return Array.from({length:8},(_,i)=>detail.slice(i*4,i*4+4).reduce((a,b)=>a+b,0));}
function sample([tag,p,e,step,label],i){
 const relativeRms=[1,...Array(19).fill(e)],energy=relativeRms.map(v=>v*v),sum=energy.reduce((a,b)=>a+b,0);
 const w=energy.slice(10).reduce((a,b)=>a+b,0)/sum;
 const first=spectrum(p-w*step),last=spectrum(p+(1-w)*step);
 if([...first,...last].some(v=>v<0||v>1))throw Error('Invalid hypothetical profile');
 const detail=first.map((v,k)=>(1-w)*v+w*last[k]),delta=last.map((v,k)=>v-first[k]);
 const centroid=d=>d.reduce((s,v,k)=>s+v*k/31,0),tv=delta.reduce((s,v)=>s+Math.abs(v),0)/2;
 const contrast=1-relativeRms.reduce((s,v)=>s+v,0)/20;
 const meanT=energy.reduce((s,v,k)=>s+v*(k+.5)/20,0)/sum;
 const temporalSpread=Math.sqrt(energy.reduce((s,v,k)=>s+v*((k+.5)/20-meanT)**2,0)/sum);
 return {id:'m8-numeric-'+tag,numericOnly:true,numericDemoVersion:M8_NUMERIC_DEMO_VERSION,
  numericDemoLabel:label,sourceHash:'m8-hypothetical-demo',sourceName:M8_NUMERIC_DEMO_LABEL,comparisonDomain:domain,
  start:i,end:i+1,startFrame:i*RATE,endFrame:(i+1)*RATE,valid:true,detail,coarse:coarseOf(detail),
  // Imagined numbers for display, never measured levels or a playable source.
  rmsDb:-30+8*e,
  observers:{shape:{version:OBSERVER,supportSeconds:1,windowCount:20,windowSeconds:.05,peakRms:1,relativeRms,contrast,temporalSpread,
    temporalCentroid:meanT,earlyLate:relativeRms.slice(10).reduce((a,b)=>a+b,0)/10-relativeRms.slice(0,10).reduce((a,b)=>a+b,0)/10},
   motion:{version:OBSERVER,supportSeconds:1,windowFrames:RATE/2,hopFrames:RATE/2,validPairs:1,meanTV:tv,
    trajectory:[{t:.25,centroid:centroid(first),delta:null,tv:null},{t:.75,centroid:centroid(last),delta,tv,direction:centroid(last)-centroid(first)}]}},
  // Numeric-only explanatory witness; not a spectrum of any real waveform.
  hypotheticalWitness:{first,last,lateEnergyWeight:w}
 };
}
/** New objects on every call. Do not merge into a real stored project. */
export function makeM8NumericDemo(){return PROFILE.map(sample);}
