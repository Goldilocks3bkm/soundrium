// Soundrium M1.5 independent numeric observers.
// No PCM synthesis, playback, classification or geographic inference.
// A null/unsupported observer never becomes a measured zero.
export const STRUCTURE_VERSION="soundrium.structure.v1";
export const STRUCTURE_CONFIG=Object.freeze({
 envelopeHz:20,minLag:3,minPairs:12,minPairFraction:.8,minCycles:3,
 acfPeakThreshold:.55,constantVarianceTolerance:1e-12,
 localTVThreshold:.15,longHellingerThreshold:.15,minRqaCells:12,minRun:2,
 historyMin:5,historyMax:20,visitExposure:4,archiveThreshold:.15
});
const C=STRUCTURE_CONFIG;
const finite=Number.isFinite;
const sum=a=>a.reduce((s,x)=>s+x,0);
const invalid=(observer,reason,support={})=>({version:STRUCTURE_VERSION,observer,valid:false,reason,support});
const vec=v=>Array.isArray(v)||ArrayBuffer.isView(v);
const sourceOf=f=>f?.sourceHash||(typeof f?.id==="string"&&/^[0-9a-f]{64}:\d+:\d+$/.test(f.id)?f.id.split(":")[0]:null);
const domainOf=f=>typeof f?.comparisonDomain==="string"&&f.comparisonDomain?f.comparisonDomain:null;
const startOf=f=>f?.startFrame;
const endOf=f=>f?.endFrame;
const rateOf=f=>{const n=endOf(f)-startOf(f);return Number.isSafeInteger(n)&&n>0&&Math.abs(f?.end-f?.start-1)<1e-8?n:null};
const singleSecond=f=>{
 const r=rateOf(f),a=startOf(f),b=endOf(f);
 return r!==null&&!f.gapWithin&&!f.partial&&!f.missing&&!f.deviceMuted&&Number.isSafeInteger(a)&&a>=0&&Number.isSafeInteger(b)&&a%r===0&&
   finite(f.start)&&finite(f.end)&&Math.abs(f.start*r-a)<1e-7&&Math.abs(f.end*r-b)<1e-7;
};
const spanKey=f=>singleSecond(f)&&sourceOf(f)?JSON.stringify([sourceOf(f),startOf(f),endOf(f)]):null;
const sameSource=(a,b)=>!!sourceOf(a)&&sourceOf(a)===sourceOf(b)&&!!domainOf(a)&&domainOf(a)===domainOf(b)&&rateOf(a)===rateOf(b)&&!!a.numericOnly===!!b.numericOnly;
const adjacent=(a,b)=>singleSecond(a)&&singleSecond(b)&&sameSource(a,b)&&endOf(a)===startOf(b)&&!a.gapAfter&&!b.gapBefore;
function validDistribution(x){
 return vec(x)&&x.length===32&&Array.from(x).every(v=>finite(v)&&v>=0)&&Math.abs(sum(Array.from(x))-1)<=1e-6;
}
function detailOf(f){return f?.valid===true&&validDistribution(f.detail)?Array.from(f.detail):null;}
function hUnchecked(a,b){
 let d=0;for(let i=0;i<32;i++){const q=Math.sqrt(a[i])-Math.sqrt(b[i]);d+=q*q;}
 return Math.min(1,Math.sqrt(d/2));
}
export function detailHellinger(a,b){
 if(!validDistribution(a)||!validDistribution(b))return null;
 return hUnchecked(a,b);
}
function envelope(f){
 const s=f?.observers?.shape;
 // Exact acquired silence is known even if existing Shape intentionally null.
 if(f?.rms===0&&singleSecond(f))return new Array(20).fill(0);
 if(!singleSecond(f)||!s||s.supportSeconds!==1||s.windowCount!==20||s.windowSeconds!==.05||
    !vec(s.relativeRms)||s.relativeRms.length!==20||!finite(s.peakRms)||s.peakRms<=0||
    !Array.from(s.relativeRms).every(v=>finite(v)&&v>=0&&v<=1+1e-8))return null;
 return Array.from(s.relativeRms,v=>s.peakRms*v);
}
function correlationAt(x,lag){
 let n=0,aa=0,bb=0;
 for(let i=0;i+lag<x.length;i++)if(x[i]!==null&&x[i+lag]!==null){aa+=x[i];bb+=x[i+lag];n++;}
 if(n<Math.max(C.minPairs,Math.ceil(C.minPairFraction*(x.length-lag))))return {lag,validPairs:n,correlation:null};
 const a=aa/n,b=bb/n;
 let xx=0,yy=0,xy=0;
 for(let i=0;i+lag<x.length;i++)if(x[i]!==null&&x[i+lag]!==null){const u=x[i],v=x[i+lag];xx+=(u-a)**2;yy+=(v-b)**2;xy+=(u-a)*(v-b);}
 const denominator=Math.sqrt(xx*yy);
 return {lag,validPairs:n,correlation:xx/n>C.constantVarianceTolerance&&yy/n>C.constantVarianceTolerance?
 Math.max(-1,Math.min(1,xy/denominator)):null};
}
/** Rhythm of the already measured 50 ms block-RMS envelopes.
 * This is not the full audio modulation spectrum, BPM, or a source label.
 * Parts may not cross gaps, files, or undefined non-silent shape.
 */
export function observeRhythm(fragments){
 const rows=Array.isArray(fragments)?fragments:[fragments];
 const support={scaleSeconds:rows.length,source:rows[0]?sourceOf(rows[0]):null,domain:domainOf(rows[0]),
  envelopeHz:C.envelopeHz,windowSeconds:.05,kind:"complete 50 ms block RMS observations"};
 if(!rows.length||rows.length>30)return invalid("rhythm","support size outside 1–30 seconds",support);
 if(rows.some((f,i)=>!singleSecond(f)||(i>0&&!adjacent(rows[i-1],f))))return invalid("rhythm","noncontiguous source or incompatible observation",support);
 const all=rows.map(envelope);
 if(all.some(a=>a===null))return invalid("rhythm","missing non-silent envelope",support);
 const shapeVersions=new Set(rows.filter(f=>f.rms!==0).map(f=>f.observers?.shape?.version??(f.numericOnly?"numeric-only-unversioned":null)));
 if(shapeVersions.has(null)||shapeVersions.size>1)return invalid("rhythm","incompatible or missing envelope observer version",support);
 support.shapeVersion=shapeVersions.values().next().value??"observed-zero";
 const raw=all.flat(),max=Math.max(...raw);
 if(!(max>0))return invalid("rhythm","observed silence",support);
 const x=raw.map(v=>v/max),m=sum(x)/x.length,variance=sum(x.map(v=>(v-m)**2))/x.length;
 if(!(variance>C.constantVarianceTolerance))return invalid("rhythm","constant envelope",support);
 const maxLag=Math.floor(x.length/C.minCycles);
 if(maxLag<C.minLag)return invalid("rhythm","less than three candidate periods",support);
 // Adjacent lags only for determining local maxima; displayed candidates
 // must satisfy support and minLag. No interpolation to higher-rate values.
 const curve=[];
 for(let l=1;l<=maxLag+1;l++)curve.push(correlationAt(x,l));
 const candidates=[];
 for(let l=C.minLag;l<=maxLag;l++){
  const v=curve[l-1],prev=curve[l-2]?.correlation,next=curve[l]?.correlation,k=v.correlation;
  if(k===null||prev==null||next==null||!(k>=C.acfPeakThreshold&&k>prev&&k>=next))continue;
  candidates.push({lagFrames:l,periodSeconds:l/C.envelopeHz,rateHz:C.envelopeHz/l,acf:k,validPairs:v.validPairs,cycles:x.length/l});
 }
 candidates.sort((a,b)=>b.acf-a.acf||a.lagFrames-b.lagFrames);
 const eligible=curve.filter(x=>x.lag>=C.minLag&&x.lag<=maxLag&&x.correlation!==null).length;
 if(!eligible)return invalid("rhythm","insufficient valid lag pairs",support);
 return {version:STRUCTURE_VERSION,observer:"rhythm",valid:true,reason:null,support:{...support,
  samples:x.length,maxLagFrames:maxLag,minLagFrames:C.minLag,actualStartFrame:startOf(rows[0]),actualEndFrame:endOf(rows.at(-1)),
  frameBoundary:"each second floor(j*sourceRate/20), nominal 50ms"},
  candidateThreshold:C.acfPeakThreshold,periods:candidates,curve:curve.filter(x=>x.lag<=maxLag),
  strongest:candidates[0]??null,variance,interpretation:"ACF候補（周期が確定した意味ではない）"};
}
function rqa(points,distance,{theiler=0,threshold,runMetrics=true,minRun=C.minRun,includeEvidence=false}={}){
 const n=points.length,eligible=new Uint8Array(n*n),r=new Uint8Array(n*n);
 let ec=0,rc=0;
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  if(j-i<=theiler||!points[i]||!points[j]||points[i].segment!==points[j].segment)continue;
  const d=distance(points[i],points[j]);
  if(!finite(d)||d< -1e-10||d>1+1e-7)return null;
  eligible[i*n+j]=eligible[j*n+i]=1;ec+=2;
  if(d<=threshold){r[i*n+j]=r[j*n+i]=1;rc+=2;}
 }
 function lineCounts(di,dj){
  let cells=0,longest=0,lines=0;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   if(!r[i*n+j])continue;
   const a=i-di,b=j-dj;
   if(a>=0&&b>=0&&a<n&&b<n&&r[a*n+b])continue;
   let k=0,x=i,y=j;
   while(x>=0&&x<n&&y>=0&&y<n&&r[x*n+y]){k++;x+=di;y+=dj;}
   if(k>=minRun){cells+=k;lines++;longest=Math.max(longest,k);}
  }
  return {cells,longest,lines};
 }
 const ok=ec>=C.minRqaCells;
 const lines=ok&&rc>0&&runMetrics?lineCounts(1,1):null,vertical=ok&&rc>0&&runMetrics?lineCounts(1,0):null;
 return {eligibleCells:ec,recurrenceCells:rc,RR:ok?rc/ec:null,
  ...(includeEvidence?{evidence:{size:n,eligible:Array.from(eligible),recurrent:Array.from(r)}}:{}),
  DET:lines?lines.cells/rc:null,LAM:vertical?vertical.cells/rc:null,
  longestDiagonal:lines?.longest??null,longestVertical:vertical?.longest??null,
  diagonalLines:lines?.lines??null,verticalLines:vertical?.lines??null,
  reasons:{RR:ok?null:"too few eligible cells",DET:!ok?"too few eligible cells":rc===0?"no recurrence cells":!runMetrics?"short series":null,
   LAM:!ok?"too few eligible cells":rc===0?"no recurrence cells":!runMetrics?"short series":null}};
}
/** Exact within-chain total-variation distance from stored signed increments.
 * Integration is of numeric feature differences, NOT reconstruction of PCM.
 * The unknown first distribution cancels from pairwise L1 differences.
 */
export function observeRecurrence(fragment,{includeEvidence=false}={}){
 const m=fragment?.observers?.motion;
 const support={scaleSeconds:1,source:sourceOf(fragment),domain:domainOf(fragment),kind:"within-fragment signed ERB32 mass increments"};
 if(!singleSecond(fragment)||!m||m.supportSeconds!==1||!Array.isArray(m.trajectory)||
    !Number.isSafeInteger(m.windowFrames)||!Number.isSafeInteger(m.hopFrames)||m.windowFrames<1||m.hopFrames<1)
  return invalid("recurrence-local","missing motion trajectory",support);
 const version=m.version,fs=rateOf(fragment);
 const expected=Math.floor((fs-m.windowFrames)/m.hopFrames)+1;
 if(m.trajectory.length!==expected||expected<2||expected>250)
  return invalid("recurrence-local","inconsistent frame support",support);
 const points=[];let segment=-1,prev=null,valid=0,maxSize=0,size=0;
 for(let i=0;i<expected;i++){
  const t=m.trajectory[i];
  const expectedTime=(i*m.hopFrames+m.windowFrames/2)/fs;
  if(!finite(t?.t)||Math.abs(t.t-expectedTime)>1e-8)
   return invalid("recurrence-local","trajectory timestamp mismatch",support);
  if(!finite(t.centroid)){points.push(null);prev=null;size=0;continue;}
  if(!prev){
   if(t.delta!=null||t.tv!=null)return invalid("recurrence-local","gap linked by unexpected motion delta",support);
   prev={segment:++segment,v:new Float64Array(32)};size=1;
  }else{
   if(!vec(t.delta)||t.delta.length!==32||!Array.from(t.delta).every(finite)||
     Math.abs(sum(Array.from(t.delta)))>1e-6||!finite(t.tv)||
     Math.abs(sum(Array.from(t.delta,Math.abs))/2-t.tv)>1e-7)
    return invalid("recurrence-local","invalid signed motion increments",support);
   const v=Float64Array.from(prev.v,(x,k)=>x+t.delta[k]);prev={segment,v};size++;
  }
  valid++;maxSize=Math.max(maxSize,size);points.push(prev);
 }
 const theiler=Math.ceil(m.windowFrames/m.hopFrames)-1;
 const result=rqa(points,(a,b)=>{let d=0;for(let k=0;k<32;k++)d+=Math.abs(a.v[k]-b.v[k]);return d/2;},
   {theiler,threshold:C.localTVThreshold,runMetrics:valid>=8&&maxSize>=8,includeEvidence});
 if(!result||result.RR===null)return invalid("recurrence-local",result?.reasons.RR??"inconsistent cumulative TV geometry",{...support,validFrames:valid});
 return {version:STRUCTURE_VERSION,observer:"recurrence-local",valid:true,reason:null,
  support:{...support,motionVersion:version,frameCount:expected,validFrames:valid,segments:segment+1,
   theilerFrames:theiler,hopSeconds:m.hopFrames/fs,windowSeconds:m.windowFrames/fs,
   actualStartFrame:startOf(fragment),actualEndFrame:startOf(fragment)+(expected-1)*m.hopFrames+m.windowFrames},
  threshold:C.localTVThreshold,thresholdKind:"engineering candidate",distance:"TV of same normalized ERB32 profile",minRun:C.minRun,
  countConvention:"ordered symmetric cells; excludes diagonal, Theiler band and missing chains",...result};
}
export function observeRecurrenceLong(fragments,{includeEvidence=false}={}){
 const rows=fragments,support={scaleSeconds:rows?.length??0,source:sourceOf(rows?.[0]),domain:domainOf(rows?.[0]),kind:"ordered complete 1 second detail distributions"};
 if(!Array.isArray(rows)||![5,30].includes(rows.length)||rows.some((f,i)=>!singleSecond(f)||(i>0&&!adjacent(rows[i-1],f))))
  return invalid("recurrence-long","5/30 contiguous seconds required",support);
 let segment=-1,active=false;
 const points=rows.map(f=>{const v=detailOf(f);if(!v){active=false;return null;}if(!active){segment++;active=true;}return {segment,v};});
 const valid=points.filter(Boolean).length;
 const result=rqa(points,(a,b)=>hUnchecked(a.v,b.v),
   {theiler:0,threshold:C.longHellingerThreshold,runMetrics:rows.length>=30&&valid>=10,includeEvidence});
 if(!result||result.RR===null)return invalid("recurrence-long",result?.reasons.RR??"invalid distance",{...support,validFrames:valid});
 return {version:STRUCTURE_VERSION,observer:"recurrence-long",valid:true,reason:null,
  support:{...support,validFrames:valid,segments:segment+1,theilerFrames:0,hopSeconds:1,
   actualStartFrame:startOf(rows[0]),actualEndFrame:endOf(rows.at(-1))},threshold:C.longHellingerThreshold,
   thresholdKind:"engineering candidate",distance:"Hellinger of 1s detail32",minRun:C.minRun,
   countConvention:"ordered symmetric cells; excludes diagonal and missing chains",...result};
}
/** One fragment; local observers only. */
export function observeStructure(fragment){
 return {rhythm:observeRhythm(fragment),recurrence:observeRecurrence(fragment)};
}
function median(rows){
 const m=Array.from({length:32},(_,k)=>{
  const v=rows.map(x=>x[k]).sort((a,b)=>a-b),j=Math.floor(v.length/2);
  return v.length%2?v[j]:(v[j-1]+v[j])/2;
 });
 const n=sum(m);return n>0?m.map(v=>v/n):null;
}
function predict(f,past){
 const v=detailOf(f),support={source:sourceOf(f),domain:domainOf(f),targetSeconds:1,
  targetStartFrame:startOf(f),cutoffFrame:past.at(-1)?.endFrame??null,historyCount:past.length};
 if(!singleSecond(f)||!sourceOf(f)||!domainOf(f))return invalid("predictability","target complete support unavailable",support);
 if(!v)return invalid("predictability","target distribution unavailable",support);
 if(past.length<C.historyMin)return invalid("predictability","insufficient contiguous prior complete windows",support);
 const prior=detailOf(past.at(-1)),med=median(past.map(detailOf));
 if(!prior||!med)return invalid("predictability","baseline distribution undefined",support);
 return {version:STRUCTURE_VERSION,observer:"predictability",valid:true,reason:null,support,
  previousError:detailHellinger(v,prior),medianError:detailHellinger(v,med),
  metric:"Hellinger prediction error",baselines:"previous and normalized coordinatewise median; no future data"};
}
/** Exact existence search over previously supplied records. No class or
 * geographic claim. Explicit visit evidence only; no statistical independence.
 */
export function observeArchive(query,previous=[],{visitOf=f=>f?.visitGroupConfirmed===true&&typeof f.visitGroup==="string"?f.visitGroup:null,
 threshold=C.archiveThreshold,K=C.visitExposure}={}){
 const q=detailOf(query),domain=domainOf(query);
 const support={source:sourceOf(query),domain,scope:"caller-supplied previously known records",exposureK:K};
 if(!q||!singleSecond(query)||!domain||typeof query?.id!=="string"||!finite(threshold)||threshold<0||threshold>1||!Number.isSafeInteger(K)||K<1||K>100)
  return invalid("archive","query or configuration unavailable",support);
 const seen=new Set([query.id]),spans=new Set(),rows=[],unresolved=[];
 const qSpan=spanKey(query);if(qSpan)spans.add(qSpan);
 let duplicates=0,incompatible=0;
 const groupBySource=new Map(),conflicts=new Set();
 for(const f of [query,...previous]){
  const s=sourceOf(f),v=visitOf(f);
  if(s&&typeof v==="string"&&v){
   if(groupBySource.has(s)&&groupBySource.get(s)!==v)conflicts.add(s);
   else groupBySource.set(s,v);
  }
 }
 const qVisit=!sourceOf(query)||conflicts.has(sourceOf(query))?null:visitOf(query);
 for(const f of previous){
  if(typeof f?.id!=="string"||seen.has(f.id)){duplicates++;continue;}
  if(!singleSecond(f)||rateOf(f)!==rateOf(query)||domainOf(f)!==domain||!!f.numericOnly!==!!query.numericOnly){incompatible++;continue;}
  const v=detailOf(f);if(!v){incompatible++;continue;}
  const key=spanKey(f);if(key&&spans.has(key)){duplicates++;continue;}
  seen.add(f.id);if(key)spans.add(key);
  const d=hUnchecked(q,v),rawVisit=visitOf(f);
  const visit=conflicts.has(sourceOf(f))||!sourceOf(f)||typeof rawVisit!=="string"||!rawVisit?null:rawVisit;
  if(!visit)unresolved.push(f.id);
  rows.push({id:f.id,source:sourceOf(f),visit,d});
 }
 const near=rows.filter(r=>r.d<=threshold),nearest=rows.reduce((a,b)=>!a||b.d<a.d||(b.d===a.d&&b.id<a.id)?b:a,null);
 const byVisit=new Map();
 for(const r of rows)if(r.visit&&r.visit!==qVisit){if(!byVisit.has(r.visit))byVisit.set(r.visit,[]);byVisit.get(r.visit).push(r);}
 const comparableVisits=[],insufficientVisits=[];
 if(qVisit&&typeof qVisit==="string")for(const [visit,r] of byVisit){
  // Equal-exposure prefix in caller's recorded admission order. No selection
  // based on distance. Unknown/colliding visit evidence is excluded.
  if(r.length<K){insufficientVisits.push({visit,available:r.length});continue;}
  const tested=r.slice(0,K);
  comparableVisits.push({visit,testedIds:tested.map(x=>x.id),supported:tested.some(x=>x.d<=threshold)});
 }
 const visitSupport=qVisit&&comparableVisits.length?{
  valid:true,confirmedQueryVisit:qVisit,exposureK:K,comparableVisits:comparableVisits.length,
  supportingVisits:comparableVisits.filter(x=>x.supported).length,evidence:comparableVisits,insufficientVisits,
  unresolvedGroupingRecords:unresolved.length,conflictingSources:conflicts.size,
  interpretation:"confirmed visit evidence, not independent trials or a calibrated rarity score"
 }:{valid:false,reason:qVisit?"no equally exposed comparable visits":"query visit not explicitly confirmed",
  exposureK:K,insufficientVisits,unresolvedGroupingRecords:unresolved.length,conflictingSources:conflicts.size};
 return {version:STRUCTURE_VERSION,observer:"archive",valid:rows.length>0,reason:rows.length?null:"no comparable prior records",
  support,threshold,thresholdKind:"engineering candidate",state:near.length?"exists-in-comparable-prefix":rows.length?"absent-in-comparable-prefix":"unknown",
  comparableCount:rows.length,nearCount:near.length,nearEvidence:near.map(r=>({id:r.id,distance:r.d,source:r.source})),nearest,duplicates,incompatible,visitSupport};
}
/** Input order is commitment/ingest order. Never sort to infer capture history.
 * Local predictions/long windows use only contiguous same-file observations.
 * Longer windows are aligned, nonoverlapping blocks: old results immutable.
 */
export function observeTimeline(fragments,options={}){
 if(!Array.isArray(fragments)||fragments.length>2000)throw Error("M1.5 structure preview supports at most 2000 numeric fragments");
 const byId=Object.create(null),windows=[],prefix=[],seen=new Set();
 let history=[],block5=[],block30=[],last=null;
 for(const f of fragments){
  if(typeof f?.id!=="string"||!f.id||seen.has(f.id))continue;
  seen.add(f.id);
  if(!last||!adjacent(last,f)){history=[];block5=[];block30=[];}
  const local=observeStructure(f),prediction=predict(f,history),archive=observeArchive(f,prefix,options);
  byId[f.id]={...local,predictability:prediction,archive};
  if(detailOf(f)&&singleSecond(f)&&sourceOf(f)&&domainOf(f)){history.push(f);if(history.length>C.historyMax)history.shift();}
  else history=[];
  if(singleSecond(f)&&sourceOf(f)&&domainOf(f)){
   for(const [scale,block] of [[5,block5],[30,block30]]){
    // A complete long block is aligned to the original source origin, even
    // when a prior observation was missing or the archive begins mid-file.
    // Never shift the scale grid to a discontinuity.
    const index=startOf(f)/rateOf(f);
    if(index%scale===0)block.length=0;
    else if(!block.length)continue;
    block.push(f);
    if(block.length===scale){
     windows.push({id:STRUCTURE_VERSION+":"+scale+":"+block[0].id+":"+block.at(-1).id,
      scaleSeconds:scale,memberIds:block.map(x=>x.id),source:sourceOf(f),domain:domainOf(f),
      rhythm:observeRhythm(block),recurrence:observeRecurrenceLong(block),nonoverlap:true});
     block.length=0;
    }
   }
  }else{block5=[];block30=[];}
  prefix.push(f);last=f;
 }
 return {version:STRUCTURE_VERSION,byId,windows,config:STRUCTURE_CONFIG,
  comparisonNote:"local TV, long Hellinger, envelope ACF, prediction error and archive counts are separate; thresholds uncalibrated"};
}

/** Fixed-feature comparisons only. No pair-specific missing-value weights.
 * Geometry can opt into a named lens; archive evidence is not a metric.
 * Return null when support/definitions differ, or feature vectors are missing.
 */
export function structureVector(obs,lens){
 if(!obs?.valid||obs.version!==STRUCTURE_VERSION||!obs.support?.domain)return null;
 const s=obs.support;let values,definition;
 if(lens==="rhythm-acf"&&obs.observer==="rhythm"){
  const lo=s.minLagFrames,hi=s.maxLagFrames;
  if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||hi<lo)return null;
  const rows=obs.curve?.filter(x=>x.lag>=lo&&x.lag<=hi);
  if(!rows||rows.length!==hi-lo+1||!rows.every((x,i)=>x.lag===lo+i&&finite(x.correlation)))return null;
  values=rows.map(x=>(x.correlation+1)/2);definition="rhythm-acf:"+s.scaleSeconds+":"+lo+":"+hi+":"+s.envelopeHz+":"+String(s.shapeVersion);
 }else if((lens==="recurrence-rate"||lens==="recurrence-rqa3")&&typeof obs.observer==="string"&&obs.observer.startsWith("recurrence-")){
  if(s.segments!==1||s.validFrames!==(s.frameCount??s.scaleSeconds))return null;
  values=lens==="recurrence-rate"?[obs.RR]:[obs.RR,obs.DET,obs.LAM];
  definition=obs.observer+":"+lens+":"+s.scaleSeconds+":"+s.theilerFrames+":"+obs.minRun+":"+obs.threshold+":"+String(s.motionVersion??"detail32")+":"+String(s.hopSeconds)+":"+String(s.windowSeconds??1);
 }else if(lens==="prediction-errors"&&obs.observer==="predictability"){
  values=[obs.previousError,obs.medianError];definition="prediction-errors:1:"+s.historyCount;
 }else return null;
 if(!values.length||!values.every(x=>finite(x)&&x>=0&&x<=1))return null;
 return {values,domain:STRUCTURE_VERSION+"|"+s.domain+"|"+definition,metric:"fixed dimension RMS Euclidean",lens};
}
export function structureDistance(a,b,lens){
 const x=structureVector(a,lens),y=structureVector(b,lens);
 if(!x||!y||x.domain!==y.domain||x.values.length!==y.values.length)return null;
 let d=0;for(let i=0;i<x.values.length;i++)d+=(x.values[i]-y.values[i])**2;
 return Math.sqrt(d/x.values.length);
}
