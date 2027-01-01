// M13 editorial motifs, NOT botanical/sound-source classification.
// Exact D witnesses only: no cross-window path, acoustic directions, inferred
// reverberation, synthetic missing values, or mutation of acoustic world data.
import {detailPeaks} from '../m6-visual-affinity.mjs';
import {OBSERVER_VERSION} from '../observer-motion.mjs';
export const SPECIMEN_VERSION='soundrium.m13.specimens.v1';
export const SPECIMEN_KINDS=Object.freeze(['pinnula-tacita','ramus-resonans','campanula-auris']);
export const SPECIMEN_NAMES=Object.freeze({'pinnula-tacita':'余白の羽状葉','ramus-resonans':'枝分かれの響き','campanula-auris':'耳を澄ます小鐘'});
// Engineering candidate thresholds, fixed for calibration, not universal
// acoustic constants or per-corpus quantiles. Preserve unavailable vs zero.
export const SPECIMEN_RULES=Object.freeze({fernEntropyMin:.45,fernEntropyMax:.95,fernSpreadMin:.18,fernContrastMax:.45,
 branchCoverageMin:.80,branchMeanTVMin:.12,branchBlockTVMin:.15,branchBlocksMin:2,branchBlocks:8,
 bellHMin:.55,bellTVMax:.08,bellSpreadMin:.15});
const F=Number.isFinite,U=x=>F(x)&&x>=0&&x<=1,S=a=>a.reduce((x,y)=>x+y,0),C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),near=(a,b,t=1e-6)=>F(a)&&F(b)&&Math.abs(a-b)<=t;
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(U);
const pdf=(v,n)=>vec(v,n)&&near(S(v),1);
const entropy=d=>-S(d.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(d.length);
function validSource(n,scale){
 if(scale!==1||n?.valid!==true||n.numericOnly||n.previewCompact||n.missing||n.partial||n.gapWithin||n.deviceMuted||typeof n.comparisonDomain!=='string'||!n.comparisonDomain||
 !/^[0-9a-f]{64}$/.test(n.sourceHash??'')||!Number.isSafeInteger(n.startFrame)||n.startFrame<0||!Number.isSafeInteger(n.endFrame))return null;
 const rate=n.endFrame-n.startFrame;
 if(rate<1||n.startFrame%rate||n.id!==n.sourceHash+':'+n.startFrame+':'+n.endFrame||!near(n.start,n.startFrame/rate)||!near(n.end,n.endFrame/rate))return null;
 return {sourceHash:n.sourceHash,startFrame:n.startFrame,endFrame:n.endFrame,sourceRate:rate,comparisonDomain:n.comparisonDomain};
}
function texture(n){
 const p=n.coarse,d=n.detail;if(!pdf(p,8)||!pdf(d,32)||p.some((m,i)=>!near(m,S(d.slice(i*4,i*4+4)))))return null;
 return {detail32:[...d],coarse8:[...p],entropy32:C(entropy(d)),peakBandMass:Math.max(...p),peaks:detailPeaks(d)};
}
function shape(n){
 const o=n.observers?.shape,a=o?.relativeRms;
 if(o?.version!==OBSERVER_VERSION||o.supportSeconds!==1||o.windowCount!==20||o.windowSeconds!==.05||!vec(a,20)||!near(Math.max(...a),1)||!F(o.peakRms)||o.peakRms<=0)return null;
 const pw=a.map(x=>x*x),t=S(pw),cen=S(pw.map((x,i)=>x*(i+.5)/20))/t,spread=Math.sqrt(S(pw.map((x,i)=>x*((i+.5)/20-cen)**2))/t),contrast=1-S(a)/20;
 if(!near(o.temporalCentroid,cen)||!near(o.temporalSpread,spread)||!near(o.contrast,contrast))return null;
 return {spread,contrast};
}
function motion(n,rate){
 const m=n.observers?.motion;if(m?.version!==OBSERVER_VERSION||m.supportSeconds!==1||!Number.isSafeInteger(m.windowFrames)||!Number.isSafeInteger(m.hopFrames)||m.windowFrames<1||m.hopFrames<1||m.windowFrames>rate||!Array.isArray(m.trajectory))return null;
 const count=Math.floor((rate-m.windowFrames)/m.hopFrames)+1;
 if(count<2||count>250||m.trajectory.length!==count)return null;
 const blocks=Array.from({length:SPECIMEN_RULES.branchBlocks},()=>({pairCount:0,positive:[0,0,0,0],negative:[0,0,0,0],totalTV:0,direction:0}));
 let pairs=0,allTV=0,previous=null,allDirection=0,segments=0;
 for(let i=0;i<count;i++){
  const q=m.trajectory[i];if(!near(q?.t,(i*m.hopFrames+m.windowFrames/2)/rate,1e-8))return null;
  if(q.centroid===null){if(q.tv!==null||q.direction!==null||q.delta!=null)return null;previous=null;continue;}
  if(!U(q.centroid))return null;
  if(previous===null){if(q.tv!==null||q.direction!==null||q.delta!=null)return null;segments++;previous=q;continue;}
  if(!Array.isArray(q.delta)||q.delta.length!==32||!q.delta.every(F)||!near(S(q.delta),0)||!U(q.tv)||!near(S(q.delta.map(Math.abs))/2,q.tv)||!near(q.direction,S(q.delta.map((x,k)=>x*k/31)))||!near(q.direction,q.centroid-previous.centroid))return null;
  const b=blocks[Math.min(blocks.length-1,Math.floor(q.t*blocks.length))];b.pairCount++;b.totalTV+=q.tv;b.direction+=q.direction;
  for(let k=0;k<32;k++){const d=q.delta[k];if(d>0)b.positive[k>>3]+=d;else b.negative[k>>3]-=d;}
  pairs++;allTV+=q.tv;allDirection+=q.direction;previous=q;
 }
 if(!pairs||pairs!==m.validPairs||!near(m.meanTV,allTV/pairs)||!near(m.netCentroidChange,allDirection))return null;
 return {coverage:pairs/(count-1),validPairs:pairs,expectedPairs:count-1,segments,meanTV:allTV/pairs,blocks:blocks.map(b=>b.pairCount?{pairCount:b.pairCount,meanTV:b.totalTV/b.pairCount,direction:b.direction/b.pairCount,
 positive:b.positive.map(x=>x/b.pairCount),negative:b.negative.map(x=>x/b.pairCount)}:null)};
}
function morphology(n,m){
 const o=n.observers?.morphology;if(o?.version!==OBSERVER_VERSION||!m||![o.H,o.P,o.R].every(U)||!near(o.H+o.P+o.R,1)||
 !Number.isSafeInteger(o.cells)||o.cells<=0||o.medianTimeFrames!==9||o.medianFrequencyBins!==9||o.centerCropFrames!==4||o.centerCropBins!==4||
 o.windowFrames!==n.observers.motion.windowFrames||o.hopFrames!==n.observers.motion.hopFrames||!Number.isSafeInteger(o.fftSize)||o.fftSize<o.windowFrames||!near(o.binSpacingHz,(n.endFrame-n.startFrame)/o.fftSize))return null;
 return {H:o.H,P:o.P,R:o.R,cells:o.cells};
}
export function compileSpecimenIntents(n,sceneNode,scale){
 const src=validSource(n,scale);
 const common={version:SPECIMEN_VERSION,ownerId:n?.id??null,sourceHash:n?.sourceHash??null,scaleSeconds:scale};
 const result=(kind,status,reason,evidence=null,parameters=null)=>({...common,kind,status,reason,evidence,parameters});
 if(!src||n.id!==sceneNode?.id)return SPECIMEN_KINDS.map(kind=>result(kind,'unavailable','exact one-second native D support required'));
 const t=texture(n),sh=shape(n),m=motion(n,src.sourceRate),h=morphology(n,m),r=SPECIMEN_RULES;
 const accept=(kind,evidence,parameters)=>!sceneNode.form||n.notComparable!==false||![n.x,n.y,n.z].every(F)?result(kind,'no-anchor','no supported comparison anchor',evidence,parameters):n.zone==='sky'?result(kind,'sky-owner','ground specimen not drawn for sky owner',evidence,parameters):result(kind,'eligible',null,evidence,parameters);
 const rows=[],fern=SPECIMEN_KINDS[0],branch=SPECIMEN_KINDS[1],bell=SPECIMEN_KINDS[2];
 if(!t||!sh)rows.push(result(fern,'unavailable','supported ERB32 and relative envelope required'));
 else{
  const e={support:src,entropy32:t.entropy32,spread:sh.spread,contrast:sh.contrast,detail32:t.detail32,coarse8:t.coarse8};
  const ok=t.entropy32>=r.fernEntropyMin&&t.entropy32<=r.fernEntropyMax&&sh.spread>=r.fernSpreadMin&&sh.contrast<=r.fernContrastMax;
  rows.push(ok?accept(fern,e,{height:1.45+.95*sh.spread/.29,width:1.10+.70*t.entropy32,tiers:t.detail32,strength:t.entropy32*(1-sh.contrast)}):result(fern,'below-threshold','editorial feather-leaf gate',e));
 }
 if(!m)rows.push(result(branch,'unavailable','validated signed spectral trajectory required'));
 else {
  const activeBlocks=m.blocks.filter(b=>b&&b.meanTV>=r.branchBlockTVMin).length,e={support:src,...m,activeBlocks,physicalEcho:false,physicalDirection:false};
  const ok=m.coverage>=r.branchCoverageMin&&m.segments===1&&m.meanTV>=r.branchMeanTVMin&&activeBlocks>=r.branchBlocksMin;
  rows.push(ok?accept(branch,e,{height:1.45+.85*C(m.meanTV*2),width:1.20+.75*C(m.meanTV*2),blocks:m.blocks,strength:C(m.meanTV*2)}):result(branch,'below-threshold','editorial branching gate; no cross-gap branch',e));
 }
 if(!t||!sh||!m||!h)rows.push(result(bell,'unavailable','supported spectral peaks, envelope, motion and H/P/R required'));
 else {
  const e={support:src,H:h.H,P:h.P,R:h.R,morphologyCells:h.cells,meanTV:m.meanTV,coverage:m.coverage,spread:sh.spread,peaks:t.peaks,periodicityInferred:false,pitchInferred:false};
  const ok=h.H>=r.bellHMin&&m.coverage>=r.branchCoverageMin&&m.segments===1&&m.meanTV<=r.bellTVMax&&sh.spread>=r.bellSpreadMin&&t.peaks.length>0;
  const peaks=t.peaks.slice().sort((a,b)=>a.band-b.band);
  rows.push(ok?accept(bell,e,{height:1.60+.70*h.H,width:1.10+.13*peaks.length,peaks,strength:h.H*(1-m.meanTV)}):result(bell,'below-threshold','editorial sustained cup gate',e));
 }
 return rows;
}
