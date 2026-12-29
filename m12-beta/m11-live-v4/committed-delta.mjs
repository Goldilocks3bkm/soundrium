import {completedM7X5RigidPartMatrix} from '../m7-x5-render-plan.mjs';
import {shaStream} from './m11-g1-single-world-research/streaming-fingerprint.mjs';
// Read-only numerical comparison. No art generation, PCM, or storage mutation.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function committedDelta(before,after){
 if(!before||!after||before.root===after.root)return null;
 if(before.lens!==after.lens||before.style!==after.style)return null;
 const rows=[],added=[],removed=[],unchanged=[];
 for(const [id,b] of before.owners){
  const a=after.owners.get(id);
  if(!a){removed.push(id);continue;}
  const changes=[];
  for(const key of ['position','degree','shape','color','height','detailShape','detailColor'])if(key.startsWith('detail')&&(b[key]==null||a[key]==null))continue;else if(!same(b[key],a[key]))changes.push(key);
  if(changes.length)rows.push({id,changes,before:b,after:a});else unchanged.push(id);
 }
 for(const id of after.owners.keys())if(!before.owners.has(id))added.push(id);
 return {detailCompared:[...before.owners].filter(([id,b])=>b.detailShape!=null&&after.owners.get(id)?.detailShape!=null).length,previousRoot:before.root,newRoot:after.root,rows,added,removed,unchanged,counts:Object.fromEntries(['position','degree','shape','color','height','detailShape','detailColor'].map(k=>[k,rows.filter(r=>r.changes.includes(k)).length]))};
}
export function createFrameEvidence(max=40){
 const commands=[],intervals=[];let last=null;
 const push=(a,v)=>{if(Number.isFinite(v)&&v>=0){a.push(v);if(a.length>max)a.shift();}};
 const p95=a=>a.length?[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:null;
 return {command:v=>push(commands,v),beginBurst:()=>{last=null;},frame:t=>{if(!Number.isFinite(t))return;if(last!==null)push(intervals,t-last);last=t;},reset:()=>{last=null;commands.length=intervals.length=0;},stats:()=>({commandP95:p95(commands),rafP95:p95(intervals),commands:commands.length,intervals:intervals.length})};
}
export const trialCapacity=mobile=>mobile?360:600;
export function trialLimit(n,mobile){return n<=trialCapacity(mobile);}

// The exact local rendering plan is fingerprinted independently of terrain
// height and world placement. Do not use diagnostic topology witnesses.
export function detailedPlanFingerprint(plan,node=null,recipe=null){
 if(!plan||!Array.isArray(plan.parts))return null;
 const shapeKeys=['type','x','y','z','sx','sy','sz','rx','ry','rz','points','vertices','indices','radius','segments','bloom','light','flat','band','q','rain','groundRing'];
 const num=v=>ArrayBuffer.isView(v)?Array.from(v):v?.isQuaternion?v.toArray():v;
 const shapeParts=plan.parts.map(p=>Object.fromEntries(shapeKeys.filter(k=>p[k]!==undefined).map(k=>[k,num(p[k])])));
 const meshes=plan.indexedMeshes??[];
 const shape=shaStream([JSON.stringify([plan.anchorY,shapeParts,node&&recipe?plan.parts.map(p=>completedM7X5RigidPartMatrix(node,recipe,0,p).elements):null,meshes.map(m=>[num(m.vertices),num(m.indices),num(m.solidEnds)])])]);
 const pigment=p=>p?.isColor?[p.r,p.g,p.b]:num(p);
 const color=shaStream([JSON.stringify([plan.parts.map(p=>pigment(p.c)),meshes.map(m=>pigment(m.colors))])]);
 return {detailShape:shape,detailColor:color};
}
// Native Chrome disposable fixture, 48k stereo f32; 30s input, worker
// import through candidate packets only. Full adoption separately verified.
export const REFERENCE_ETA=Object.freeze({inputSeconds:30,elapsedSeconds:10.44,format:'48kHz stereo f32',scope:'import to render candidate',longFloat32Held:true});
export function referenceETA(seconds){
 if(!Number.isFinite(seconds)||seconds<=0)throw RangeError('invalid duration');
 return Math.round(seconds*REFERENCE_ETA.elapsedSeconds/REFERENCE_ETA.inputSeconds);
}
