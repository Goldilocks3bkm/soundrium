// G3b research only. Frozen world-field/1 local numeric attributes without
// acoustic graph. Call inside the verified plan with canonical row references,
// never publish these diagnostic nodes as a complete numeric world.
import {projectLivePreviewCoordinates} from './m10-live-preview-projection.mjs';
const assert=(v,m)=>{if(!v)throw Error(m)};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function hash32(s,seed){let h=(2166136261^(Number(seed)>>>0))>>>0;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h;}
function geometryFor(o,id,lens,seed){
 const a=Array.from(o[lens]??o.texture?.[lens]??[]),max=Math.max(...a);
 assert(a.length===(lens==='coarse'?8:32)&&Number.isFinite(max)&&max>0&&a.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0),'Invalid comparable probability');
 const b=a.map(v=>v/max),sum=b.reduce((x,y)=>x+y,0),p=b.map(v=>v/sum);
 const centroid=p.reduce((s,v,i)=>s+v*i/(p.length-1),0);
 const entropy=clamp(-p.reduce((s,v)=>s+(v>0?v*Math.log(v):0),0)/Math.log(p.length),0,1);
 return {palette:clamp(centroid,0,1),geometry:{spectralEntropy:entropy,spectralSpread:Math.sqrt(p.reduce((s,v,i)=>s+v*(i/(p.length-1)-centroid)**2,0)),spectralCentroid:centroid,seed:hash32(id,seed)},p};
}
function clipped(p,c){
 const q=p.map(Math.sqrt),raw=c.basis.map(v=>v.reduce((s,x,i)=>s+x*(q[i]-c.center[i]),0));
 const scaled=raw.map((v,i)=>v/c.bounds[i]*[35,12,35][i]);
 const pos=scaled.map((v,i)=>clamp(v,-[35,12,35][i],[35,12,35][i]));
 return scaled.some((v,i)=>Math.abs(v-pos[i])>1e-9);
}
/** Internal verified snapshot + canonical rows by reference, single epoch.
 * Returns reference-sharing payload for synchronous immediate structured-clone
 * transport. No caller mutation or external unverified rows are permitted.
 * Graph degree is deliberately ABSENT, not zero; consumers requiring degree
 * must use full project(). Art/compiler/painter audit uses local geometry only.
 * Rank<3 never gets numeric diagnostic nodes or invented third-axis positions.
 */
export function projectLiveArtSlim({snapshot,observations,lens='detail'}={}){
 assert(snapshot?.version==='soundrium.live-observation-plan.v1'&&Array.isArray(snapshot.epochs)&&snapshot.epochs.length===1&&Array.isArray(observations)&&['coarse','detail'].includes(lens)&&Number.isSafeInteger(snapshot.seed)&&snapshot.seed>=0&&snapshot.seed<=0xffffffff,'Invalid slim art input');
 const s=snapshot.epochs[0],d=s.descriptor;
 assert(s.canonicalObservations===observations.length&&s.canonicalThroughFrame===observations.length*d.sampleRate&&s.canonicalOccurrenceIds.length===observations.length&&observations.every((r,i)=>r.occurrenceId===s.canonicalOccurrenceIds[i]&&/^[0-9a-f]{64}$/.test(r.pcmSha256)),'Missing canonical support');
 const compact=projectLivePreviewCoordinates({epochs:[{descriptor:d,receipt:s.receipt,rows:observations,ruler:s.ruler?{pair:s.ruler.calibration,rankByLens:s.ruler.rankByLens,status:s.ruler.status}:null}],lens});
 const domain=compact.domains[0];
 const numericWorld=compact.geometryEligible&&s.ruler?.status==='frozen'?{nodes:observations.map((row,i)=>{
  const coord=compact.supportedCoordinates[i],o=row.observation,id=row.occurrenceId;
  assert(coord.occurrenceId===id,'Compact coordinate membership mismatch');
  const {comparisonDomain:measurementDomain,...measure}=o;
  const base={...measure,id,liveOccurrenceId:id,liveSourceKey:d.sourceKey,comparisonDomain:d.projectionDomain,measurementDomain,startFrame:row.startFrame,endFrame:row.endFrame,livePcmSha256:row.pcmSha256,x:coord.x,y:coord.y,z:coord.z,notComparable:coord.notComparable,zone:null,palette:null,geometry:null,displayClamped:false};
  if(coord.notComparable)return base;
  assert(coord.rank===3&&[coord.x,coord.y,coord.z].every(Number.isFinite),'Unsupported art position');
  const {palette,geometry,p}=geometryFor(o,id,lens,snapshot.seed);
  return {...base,zone:coord.y>3?'sky':coord.y< -3?'ground':'horizon',palette,geometry,displayClamped:clipped(p,s.ruler.calibration[lens])};
 }),stats:{calibrationEvents:[]}}:null;
 return {snapshot,observations,lens,projection:{...compact,numericWorld}};
}
/** Compatibility experiment uses a single public canonical clone. Future plan
 * integration should call projectLiveArtSlim with internal canonicalRows(s)
 * and snapshot(), then postMessage in the same turn. */
export function makeLiveArtSlimWorkerInput(plan,{lens='detail'}={}){
 assert(typeof plan?.snapshot==='function'&&typeof plan.canonicalObservations==='function','Invalid live plan');
 return projectLiveArtSlim({snapshot:plan.snapshot(),observations:plan.canonicalObservations(),lens});
}
