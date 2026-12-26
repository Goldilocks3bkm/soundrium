// Derived measurements from already verified short ledger rows, not direct 1s FFT.
import {multiscaleDistance,MULTISCALE_VERSION} from './multiscale-analysis.mjs';
export const VERSION='soundrium.m8.child-derived.v1', E1_VERSION='soundrium.m8.phase-e1.v1';
export const PHASES=Object.freeze([-250,0,250]);
const sum=a=>a.reduce((s,v)=>s+v,0),f=Number.isFinite,I=Number.isSafeInteger,near=(a,b)=>f(a)&&f(b)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const invalid=(reason,extra={})=>({valid:false,reason,...extra});
const pdf=p=>Array.isArray(p)&&p.length>1&&p.every(x=>f(x)&&x>=0)&&near(sum(p),1);
const H=(a,b)=>Math.sqrt(sum(a.map((v,i)=>(Math.sqrt(v)-Math.sqrt(b[i]))**2))/2);
function weighted(rows,weights){
 const total=sum(weights);if(!(total>0)||!f(total))return null;
 return rows[0].map((_,i)=>sum(rows.map((p,k)=>p[i]*weights[k]))/total);
}
// Numeric kernel is independently testable. Call deriveChildParent before using real rows.
export function compareDistributions(a,b,{weightsA,weightsB}={}){
 if(!Array.isArray(a)||!Array.isArray(b)||!a.length||a.length!==b.length||a.length>20||!a.every(pdf)||!b.every(pdf)||[...a,...b].some(p=>p.length!==a[0].length))return invalid('missing_or_incompatible_distribution');
 const n=a.length,ones=new Array(n).fill(1),check=w=>Array.isArray(w)&&w.length===n&&w.every(x=>f(x)&&x>0);
 const eq=H(weighted(a,ones),weighted(b,ones)),aligned=sum(a.map((p,i)=>H(p,b[i])))/n;
 const nearest=(x,y)=>sum(x.map(p=>Math.min(...y.map(q=>H(p,q)))))/n;
 const ab=nearest(a,b),ba=nearest(b,a);
 return {valid:true,version:VERSION,childCount:n,equalMixture:eq,energyMixture:check(weightsA)&&check(weightsB)?H(weighted(a,weightsA),weighted(b,weightsB)):null,
 alignedMean:aligned,grain:{distance:Math.max(ab,ba),aToB:ab,bToA:ba,rankOnly:true,metric:false}};
}
const gap=r=>!!(r?.gapWithin||r?.partial||r?.missing||r?.deviceMuted);
export function deriveChildParent({sourceHash,sourceRate,sourceFrameCount,channels,parentId,startFrame,endFrame,childScaleMs,children,phaseMs=0}={}){
 if(!/^[a-f0-9]{64}$/.test(sourceHash||'')||!I(sourceRate)||sourceRate<1000||sourceRate>192000||!I(sourceFrameCount)||sourceFrameCount<1||sourceFrameCount>sourceRate*360||!I(channels)||channels<1||channels>8||
 !I(startFrame)||!I(endFrame)||startFrame<0||endFrame>sourceFrameCount||endFrame-startFrame!==sourceRate||![50,250].includes(childScaleMs)||!PHASES.includes(phaseMs))return invalid('invalid_parent_support');
 const shift=sourceRate*phaseMs/1000,base=startFrame-shift;
 if(!I(shift)||!I(base)||base<0||base+sourceRate>sourceFrameCount||base%sourceRate!==0||parentId!==sourceHash+':'+base+':'+(base+sourceRate))return invalid('invalid_parent_phase');
 const count=1000/childScaleMs,step=sourceRate/count;
 if(!I(step)||!Array.isArray(children)||children.length!==count)return invalid('missing_or_unequal_child_support');
 const detail=[],weights=[],evidence=[],envelope=[];
 let domain=null;
 for(let i=0;i<count;i++){
  const r=children[i],a=startFrame+i*step,b=a+step,t=r?.texture;
  if(!r||gap(r)||(i>0&&r.gapBefore)||(i<count-1&&r.gapAfter)||r.sourceHash!==sourceHash||r.scaleMs!==childScaleMs||r.startFrame!==a||r.endFrame!==b||r.support?.sourceRate!==sourceRate||
    r.id!==sourceHash+':'+childScaleMs+'ms:'+a+':'+b||multiscaleDistance(r,r,'texture-detail')!==0||
    multiscaleDistance(r,r,'texture-coarse')!==0||!f(t.meanInBandPower)||t.meanInBandPower<=0)return invalid('missing_or_invalid_child',{childIndex:i});
  const p0=Math.floor(a/sourceRate)*sourceRate,p1=p0+sourceRate;
  const parentSupport=p1<=sourceFrameCount?[{id:sourceHash+':'+p0+':'+p1,relation:'contained-in-parent'}]:[];
  if(!Array.isArray(r.parents)||r.parents.length!==parentSupport.length||r.parents.some((p,j)=>p.id!==parentSupport[j].id||p.relation!==parentSupport[j].relation)||t.channelPooling!=='channel power mean, no waveform mix')return invalid('child_parent_or_pooling_mismatch',{childIndex:i});
  if(domain!==null&&domain!==t.domain)return invalid('child_domain_mismatch',{childIndex:i});domain=t.domain;
  detail.push([...t.detail]);weights.push(t.meanInBandPower*t.support.frameCount);evidence.push({id:r.id,startFrame:a,endFrame:b,analysisStartFrame:t.support.analysisStartFrame,analysisEndFrame:t.support.analysisEndFrame,frameCount:t.support.frameCount});
  // Stored 5ms box RMS is exact energy evidence, not anti-aliased modulation signal.
  const bins=r.shape?.bins;
  if(!Array.isArray(bins)||bins.length!==childScaleMs/5||!r.level?.valid||!f(r.level.rms)||!bins.every((v,j)=>v.startFrame===a+Math.floor(j*step/bins.length)&&v.endFrame===a+Math.floor((j+1)*step/bins.length)&&f(v.rms)&&v.rms>=0)||
   !near(sum(bins.map(v=>v.rms*v.rms*(v.endFrame-v.startFrame)))/step,r.level.rms*r.level.rms))return invalid('level_envelope_mismatch',{childIndex:i});
  envelope.push(...bins.map(v=>({startFrame:v.startFrame,endFrame:v.endFrame,meanSquare:v.rms*v.rms})));
 }
 return {valid:true,version:VERSION,id:[VERSION,sourceHash,startFrame,endFrame,childScaleMs,phaseMs].join(':'),parentId,sourceHash,sourceRate,sourceFrameCount,channels,phaseMs,startFrame,endFrame,childScaleMs,childCount:count,
 domain:[VERSION,domain,channels,count].join('|'),childDomain:domain,evidence,detail,weights,equalMixture:weighted(detail,new Array(count).fill(1)),energyMixture:weighted(detail,weights),
 envelope:{version:'mean-square.box.5ms.v1',bins:envelope,antiAlias:'not-proven',modulationCandidate:null}};
}
export function compareDerivedParents(a,b){
 if(!a?.valid||!b?.valid||a.version!==VERSION||b.version!==VERSION||a.domain!==b.domain||a.childCount!==b.childCount||a.phaseMs!==b.phaseMs)return invalid('incompatible_derived_parent');
 return {...compareDistributions(a.detail,b.detail,{weightsA:a.weights,weightsB:b.weights}),a:a.id,b:b.id,domain:a.domain,phaseMs:a.phaseMs};
}
// E1 sensitivity: compare anchor's same phase to each candidate's same phase.
// Every candidate ID remains in result; one shared mask across the whole candidate set.
export function compareCommonPhases(anchor,candidates){
 if(!anchor||typeof anchor.id!=='string'||!Array.isArray(anchor.phases)||!Array.isArray(candidates)||!candidates.length||candidates.length>360||new Set(candidates.map(x=>x?.id)).size!==candidates.length||candidates.some(x=>!x||x.id===anchor.id||!Array.isArray(x.phases)))return invalid('invalid_candidate_set');
 const phase=(x,p)=>{const r=x.phases.filter(r=>r?.phaseMs===p);return r.length===1&&r[0].valid&&r[0].parentId===x.id?r[0]:null;};
 const rows=candidates.map(c=>({id:c.id,phases:PHASES.map(p=>({phaseMs:p,result:compareDerivedParents(phase(anchor,p),phase(c,p))}))}));
 const commonMask=PHASES.filter(p=>rows.every(r=>r.phases.find(q=>q.phaseMs===p)?.result.valid));
 return {valid:commonMask.length>0,version:E1_VERSION,anchorId:anchor.id,commonMask,coverage:commonMask.length===3?'3/3':commonMask.length?'partial':'none',rankOnly:true,
 rows:rows.map(r=>({...r,commonMeans:commonMask.length?Object.fromEntries(['equalMixture','alignedMean','energyMixture','grain'].map(k=>{const x=r.phases.filter(q=>commonMask.includes(q.phaseMs)).map(q=>k==='grain'?q.result.grain.distance:q.result[k]);return [k,x.every(f)?sum(x)/x.length:null];})):null}))};
}
// Independent envelope version. Silence is a measured value, but never a
// normalized zero spectrum. A box average is not an adequate anti-alias claim.
export function storedMeanSquareEnvelope(row){
 const s=row?.support,bins=row?.shape?.bins;
 if(!s||!/^[a-f0-9]{64}$/.test(row.sourceHash||'')||row.numericOnly!==false||gap(row)||![50,250].includes(row.scaleMs)||!I(s.sourceRate)||!I(row.startFrame)||!I(row.endFrame)||
 row.id!==row.sourceHash+':'+row.scaleMs+'ms:'+row.startFrame+':'+row.endFrame||s.sourceHash!==row.sourceHash||
 s.startFrame!==row.startFrame||s.endFrame!==row.endFrame||s.nominalScaleMs!==row.scaleMs||s.coverage!=='complete nominal nonoverlapping window, no padding/resampling'||
 !Array.isArray(bins)||bins.length!==row.scaleMs/5||!row.level?.valid||!f(row.level.rms)||row.level.rms<0)return invalid('envelope_support_unavailable');
 const n=row.endFrame-row.startFrame;
 if(n!==s.sourceRate*row.scaleMs/1000||!bins.every((v,i)=>v.startFrame===row.startFrame+Math.floor(i*n/bins.length)&&v.endFrame===row.startFrame+Math.floor((i+1)*n/bins.length)&&f(v.rms)&&v.rms>=0)||
 !near(sum(bins.map(v=>v.rms*v.rms*(v.endFrame-v.startFrame)))/n,row.level.rms**2))return invalid('envelope_level_mismatch');
 return {valid:true,version:'mean-square.box.5ms.v1',sourceId:row.id,bins:bins.map(v=>({startFrame:v.startFrame,endFrame:v.endFrame,meanSquare:v.rms*v.rms})),observedZero:row.level.rms===0,antiAlias:'not-proven',modulationCandidate:null};
}
