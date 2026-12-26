// Independent comparison lenses. No geometry, threshold calibration or media I/O.
// Structure vector extraction is supplied by the existing versioned structure observer.
export const COMPARISON_VERSION='soundrium.comparison-lenses.v1';
const OBSERVER='soundrium.shape-motion-hpr.local.v1';
const finite=Number.isFinite, arr=a=>Array.isArray(a)||ArrayBuffer.isView(a),sum=a=>a.reduce((s,x)=>s+x,0);
const ids=new Set(['level-rms','shape-envelope','motion-signed','morphology-hpr','rhythm-acf','recurrence-rate','recurrence-rqa3','prediction-errors']);
export const COMPARISON_LENSES=Object.freeze([
 {id:'level-rms',label:'音量（RMS）',metric:'absolute difference, linear full-scale RMS',units:'linear FS RMS',range:'0…∞'},
 {id:'shape-envelope',label:'時間包絡',metric:'RMS Euclidean, peak-normalized 20×50ms RMS',units:'normalized RMS',range:'0…1'},
 {id:'motion-signed',label:'変化の向きと順序',metric:'mean L1/4 of signed consecutive ERB32 increments',units:'normalized signed change',range:'0…1'},
 {id:'morphology-hpr',label:'横・縦・残差の構造',metric:'Hellinger on H/P/R power fractions',units:'Hellinger',range:'0…1'},
 {id:'rhythm-acf',label:'反復周期候補（ACF）',metric:'fixed dimension RMS Euclidean',units:'normalized correlation',range:'0…1'},
 {id:'recurrence-rate',label:'再帰率',metric:'fixed dimension RMS Euclidean',units:'recurrence fraction',range:'0…1'},
 {id:'recurrence-rqa3',label:'再帰構造（RR/DET/LAM）',metric:'fixed dimension RMS Euclidean',units:'recurrence fractions',range:'0…1'},
 {id:'prediction-errors',label:'過去基準からの誤差',metric:'fixed dimension RMS Euclidean',units:'Hellinger error difference',range:'0…1'}
].map(Object.freeze));
const meta=l=>COMPARISON_LENSES.find(x=>x.id===l);
const invalid=(lens,reason)=>({valid:false,lens,reason,values:null,domain:null,metric:meta(lens)?.metric??null});
const ranged=(x,lo=0,hi=1)=>finite(x)&&x>=lo-1e-12&&x<=hi+1e-12;
function support(f){
 const rate=f?.endFrame-f?.startFrame;
 if(typeof f?.comparisonDomain!=='string'||!f.comparisonDomain||!Number.isSafeInteger(rate)||rate<=0||
 !Number.isSafeInteger(f.startFrame)||!Number.isSafeInteger(f.endFrame)||f.startFrame<0||
 !finite(f.start)||!finite(f.end)||Math.abs(f.start-f.startFrame/rate)>1e-8||Math.abs(f.end-f.endFrame/rate)>1e-8||
 !Number.isInteger(f.startFrame/rate)||f.gapWithin||f.partial||f.missing||f.deviceMuted)return null;
 return {rate,scale:1,kind:f.numericOnly?'numeric-only':'recorded',sourceHash:f.sourceHash??null,startFrame:f.startFrame,endFrame:f.endFrame};
}
function vector(f,lens,{structureVector}={}){
 if(!ids.has(lens))throw new RangeError('Unknown independent comparison lens: '+lens);
 const s=support(f);if(!s)return invalid(lens,'complete one-second source support or comparison definition missing');
 const o=f.observers??{}, version=OBSERVER;
 let values,config,obsVersion,metric=meta(lens).metric,units=meta(lens).units;
 if(lens==='level-rms'){
   if(!finite(f.rms)||f.rms<0)return invalid(lens,'source RMS unavailable');
   values=[f.rms];config=['complete raw PCM mean-square/channel mean','linear-full-scale'];obsVersion='m0.level.raw-rms.v1';
 }else if(lens==='shape-envelope'){
   const v=o.shape;
   if(v?.version!==version||v.supportSeconds!==1||v.windowCount!==20||v.windowSeconds!==.05||!finite(v.peakRms)||v.peakRms<=0||!arr(v.relativeRms)||v.relativeRms.length!==20||!Array.from(v.relativeRms).every(x=>ranged(x))||Math.abs(Math.max(...v.relativeRms)-1)>1e-8)return invalid(lens,'versioned complete nonzero envelope unavailable');
   values=Array.from(v.relativeRms);config=[20,.05,'peak-normalized RMS'];obsVersion=v.version;
 }else if(lens==='motion-signed'){
   const v=o.motion,w=v?.windowFrames,h=v?.hopFrames,t=v?.trajectory;
   if(v?.version!==version||v.supportSeconds!==1||!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>s.rate||!Array.isArray(t)||t.length<2||t.length!==Math.floor((s.rate-w)/h)+1||v.validPairs!==t.length-1)return invalid(lens,'complete motion transition support unavailable');
   if(t.some((r,i)=>!finite(r?.t)||Math.abs(r.t-(i*h+w/2)/s.rate)>1e-8||!ranged(r.centroid)))return invalid(lens,'missing or inconsistent motion frame');
   if(t[0].delta!=null||t[0].tv!=null)return invalid(lens,'initial motion frame has no predecessor');
   values=[];
   for(let i=1;i<t.length;i++){
    const r=t[i],d=r.delta;
    if(!arr(d)||d.length!==32||!Array.from(d).every(x=>ranged(x,-1,1))||Math.abs(sum(Array.from(d)))>1e-7||!ranged(r.tv)||Math.abs(sum(Array.from(d,Math.abs))/2-r.tv)>1e-7)return invalid(lens,'undefined or inconsistent signed transition');
    const direction=sum(Array.from(d,(x,k)=>x*k/31));
    if(!finite(r.direction)||Math.abs(direction-r.direction)>1e-7||Math.abs(direction-(r.centroid-t[i-1].centroid))>1e-7)return invalid(lens,'inconsistent centroid direction');
    values.push(...d);
   }
   config=[w,h,t.length,32,'time-aligned signed probability increments'];obsVersion=v.version;
 }else if(lens==='morphology-hpr'){
   const v=o.morphology;
   if(v?.version!==version||!(Number.isInteger(v.windowFrames)&&v.windowFrames>0&&v.windowFrames<=s.rate&&Number.isInteger(v.hopFrames)&&v.hopFrames>0&&Number.isInteger(v.fftSize)&&v.fftSize>=v.windowFrames&&Number.isInteger(v.cells)&&v.cells>0)||!finite(v.binSpacingHz)||Math.abs(v.binSpacingHz-s.rate/v.fftSize)>1e-8||v.medianTimeFrames!==9||v.medianFrequencyBins!==9||v.margin!==2||v.centerCropFrames!==4||v.centerCropBins!==4||v.maskWeight!=='linear power'||v.scope!=='complete centered supports only')return invalid(lens,'complete versioned HPR support unavailable');
   values=[v.H,v.P,v.R];if(!values.every(x=>ranged(x))||Math.abs(sum(values)-1)>1e-7)return invalid(lens,'invalid HPR composition');
   config=[v.windowFrames,v.hopFrames,v.fftSize,v.binSpacingHz,9,9,2,4,4,v.scope,v.maskWeight];obsVersion=v.version;
 }else{
   if(typeof structureVector!=='function')return invalid(lens,'structure-vector adapter unavailable');
   const key=lens==='rhythm-acf'?'rhythm':lens==='prediction-errors'?'predictability':'recurrence';
   const obs=f.structure?.[key];const normalized=structureVector(obs,lens);
   if(!normalized||obs.support?.domain!==f.comparisonDomain||(obs.support.scaleSeconds??obs.support.targetSeconds)!==1||
   !arr(normalized.values)||!Array.from(normalized.values).every(x=>ranged(x)))return invalid(lens,obs?.reason??'complete compatible structure vector unavailable');
   values=Array.from(normalized.values);config=[normalized.domain,normalized.metric];obsVersion=obs.version;
 }
 return {valid:true,lens,values,metric,units,domain:JSON.stringify([COMPARISON_VERSION,lens,s.kind,f.comparisonDomain,s.rate,s.scale,obsVersion,config]),observerVersion:obsVersion,config,support:s,reason:null};
}
export function comparisonVector(fragment,lens,options){return vector(fragment,lens,options)}
function distance(x,y){
 if(!x.valid||!y.valid||x.domain!==y.domain||x.values.length!==y.values.length)return null;
 if(x.lens==='level-rms')return Math.abs(x.values[0]-y.values[0]);
 if(x.lens==='motion-signed')return sum(x.values.map((v,i)=>Math.abs(v-y.values[i])))/(4*(x.values.length/32));
 if(x.lens==='morphology-hpr')return Math.sqrt(sum(x.values.map((v,i)=>(Math.sqrt(Math.max(0,v))-Math.sqrt(Math.max(0,y.values[i])))**2))/2);
 return Math.sqrt(sum(x.values.map((v,i)=>(v-y.values[i])**2))/x.values.length);
}
export function comparisonDistance(a,b,lens,options={}){
 const x=vector(a,lens,options),y=vector(b,lens,options),d=distance(x,y);
 return {lens,distance:d,valid:d!==null,threshold:null,calibrated:false,domain:d!==null?x.domain:null,metric:x.metric,
  reason:!x.valid?'anchor: '+x.reason:!y.valid?'candidate: '+y.reason:x.domain!==y.domain?'incompatible comparison definitions':d===null?'incompatible feature dimensions':null,
  evidence:d===null?null:{anchor:{id:a.id,support:x.support,observerVersion:x.observerVersion},candidate:{id:b.id,support:y.support,observerVersion:y.observerVersion}}};
}
// Rank all comparable candidates before visibility filtering. A missing or hidden
// candidate never alters any evaluated distance or the rank in the full ledger.
export function compareNeighborhood(fragments,anchorId,lens,{hiddenSourceHashes=[],limit=8,structureVector}={}){
 if(!Array.isArray(fragments)||!Number.isSafeInteger(limit)||limit<0)throw new TypeError('Invalid neighborhood arguments');
 if(!ids.has(lens))throw new RangeError('Unknown comparison lens');
 const map=new Map();for(const f of fragments){if(!f||typeof f.id!=='string'||map.has(f.id))throw new TypeError('Nonunique or missing fragment ID');map.set(f.id,f)}
 const anchor=map.get(anchorId),x=vector(anchor,lens,{structureVector}),hidden=new Set(hiddenSourceHashes);
 const rankable=[],excluded=[];
 for(const f of fragments){
   if(f.id===anchorId)continue;
   const y=vector(f,lens,{structureVector}),d=distance(x,y),visible=!hidden.has(f.sourceHash);
   if(d===null){excluded.push({id:f.id,visible,reason:!x.valid?'anchor unavailable':!y.valid?y.reason:'incompatible comparison definition'});continue;}
   rankable.push({id:f.id,distance:d,visible,sourceHash:f.sourceHash??null,evidence:{anchor:x.support,candidate:y.support,observerVersion:y.observerVersion}});
 }
 rankable.sort((a,b)=>a.distance-b.distance||(a.id<b.id?-1:a.id>b.id?1:0));
 let last,rank=0;rankable.forEach((p,i)=>{if(i===0||p.distance!==last)rank=i+1;last=p.distance;p.rank=rank;});
 const visible=rankable.filter(p=>p.visible);
 return {version:COMPARISON_VERSION,lens,anchorId,anchorAvailable:!!anchor&&x.valid,anchorVisible:!!anchor&&!hidden.has(anchor.sourceHash),
   reason:!anchor?'anchor missing':x.reason,domain:x.domain,metric:x.metric,units:meta(lens).units,
   threshold:null,calibrated:false,relationKind:'exact measured distance ranking; not a threshold edge or physical position',
   comparableCount:rankable.length,visibleComparableCount:visible.length,excludedCount:excluded.length,
   all:rankable,visible:visible.slice(0,limit),excluded};
}
