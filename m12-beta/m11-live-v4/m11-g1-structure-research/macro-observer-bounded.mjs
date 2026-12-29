// M11 isolated compatibility research copy; exact frozen macro arithmetic.
// Soundrium M1.9: derived macro observations, never a raw long-window FFT.
// Complete 1s observations only. No PCM or other audio manipulation.
export const MACRO_VERSION="soundrium.macro-blocks.v1";
export const MACRO_SCALES=Object.freeze([5,30]);
const finite=Number.isFinite,integer=Number.isSafeInteger;
const sum=a=>a.reduce((s,x)=>s+x,0);
const close=(a,b,t=1e-9)=>finite(a)&&finite(b)&&Math.abs(a-b)<=Math.max(1e-12,t*Math.abs(b));
const unit=x=>finite(x)&&x>=0&&x<=1+1e-9;
const sourceOf=f=>f?.sourceHash||(typeof f?.id==="string"&&/^[0-9a-f]{64}:\d+:\d+$/.test(f.id)?f.id.split(":")[0]:null);
const entry=(m,k)=>m instanceof Map?m.get(k):m&&Object.prototype.hasOwnProperty.call(m,k)?m[k]:undefined;
const invalid=(type,reason,support,more={})=>({version:MACRO_VERSION,type,valid:false,reason,support,comparisonDomain:null,...more});
const supported=(type,support,domain,more)=>({version:MACRO_VERSION,type,valid:true,reason:null,support,comparisonDomain:domain,...more});
function distribution(p,n=32){return Array.isArray(p)&&p.length===n&&p.every(x=>finite(x)&&x>=0)&&Math.abs(sum(p)-1)<=1e-6;}
function coarseFrom(p){return Array.from({length:8},(_,i)=>sum(p.slice(i*4,i*4+4)));}
function h(a,b){let x=0;for(let i=0;i<a.length;i++)x+=(Math.sqrt(a[i])-Math.sqrt(b[i]))**2;return Math.sqrt(x/2);}
function normalize(v){let s=sum(v);return s>0&&finite(s)?v.map(x=>x/s):null;}
function rowInfo(f){
 const sourceHash=sourceOf(f),domain=f?.comparisonDomain,a=f?.startFrame,b=f?.endFrame,rate=b-a;
 if(typeof sourceHash!=="string"||!sourceHash||typeof domain!=="string"||!domain||typeof f?.id!=="string"||!f.id||
    !integer(rate)||rate<=0||!integer(a)||!integer(b)||a<0||a%rate!==0||
    !close(f.start,a/rate)||!close(f.end,b/rate)||Math.abs(f.end-f.start-1)>1e-9||
    (f.numericOnly!==true&&(!/^[0-9a-f]{64}$/.test(sourceHash)||f.id!==sourceHash+":"+a+":"+b)))return null;
 return {f,sourceHash,domain,rate,index:a/rate,numericOnly:f.numericOnly===true,unavailable:!!(f.gapWithin||f.partial||f.missing||f.deviceMuted)};
}
const macroId=(source,domain,scale,a,b,numeric)=>source+":macro-block:"+scale+"s:"+a+":"+b+":"+encodeURIComponent(domain)+":"+(numeric?"numeric":"observed");
function spectralSupport(f,rate){
 const s=f?.support,win=Math.round(.064*rate),hop=Math.round(.016*rate);
 return !!s&&s.windowFrames===win&&s.hopFrames===hop&&s.frameCount===Math.floor((rate-win)/hop)+1;
}
function childSpectrum(f,rate){
 // M0 explicitly normalized in-band power. A known zero band has no PDF.
 if(!spectralSupport(f,rate))return {status:"unknown",reason:"missing M0 spectral support"};
 if(f.valid===true&&distribution(f.detail)&&f.rms!==0)return {status:"pdf",p:f.detail};
 if(f.valid===false&&(f.rms===0||f.reason==="zero band energy")&&
    Array.isArray(f.detail)&&f.detail.length===32&&f.detail.every(x=>x===0))
  return {status:"zero-band",silence:f.rms===0};
 return {status:"unknown",reason:"invalid or missing spectral distribution"};
}
function levelOf(rows,support){
 const rate=support.sourceRate,validRms=rows.every(f=>finite(f.rms)&&f.rms>=0);
 const validPeak=rows.every(f=>finite(f.peak)&&f.peak>=0&&(!finite(f.rms)||f.peak+1e-12>=f.rms));
 const validClip=rows.every(f=>unit(f.referenceOverFraction));
 // Constant source/channel geometry; each complete 1s contains rate frames.
 const rms=validRms?Math.sqrt(sum(rows.map(f=>f.rms**2*rate))/(rows.length*rate)):null;
 const peak=validPeak?Math.max(...rows.map(f=>f.peak)):null;
 const clip=validClip?sum(rows.map(f=>f.referenceOverFraction))/rows.length:null;
 return {version:MACRO_VERSION,type:"level",valid:validRms,reason:validRms?null:"missing raw RMS",support,
  comparisonDomain:null,rms,rmsDb:rms!==null&&rms>0?20*Math.log10(rms):null,peak,
  crest:rms!==null&&rms>0&&peak!==null?peak/rms:null,referenceOverFraction:clip,
  silence:validRms?rms===0:null,peakValid:validPeak,clipValid:validClip,
  interpretation:"sample-count weighted raw PCM mean square from exact complete source seconds; dBFS not SPL"};
}
function shapeOf(rows,support){
 const rate=support.sourceRate,versions=new Set(),bins=[];
 for(const f of rows){
  const o=f.observers?.shape;
  let r=null;
  if(f.rms===0){
   // RMS=0 proves every acquired sample was zero; not a missing-value fill.
   if(o&&finite(o.peakRms)&&o.peakRms>0)return invalid("shape","inconsistent zero level and shape",support);
   r=new Array(20).fill(0);
  }else if(o&&o.supportSeconds===1&&o.windowCount===20&&o.windowSeconds===.05&&
    Array.isArray(o.relativeRms)&&o.relativeRms.length===20&&o.relativeRms.every(unit)&&finite(o.peakRms)&&o.peakRms>0&&
    typeof o.version==="string"&&o.version){
   versions.add(o.version);r=o.relativeRms.map(v=>v*o.peakRms);
  }else return invalid("shape","missing or incompatible complete 50ms envelope",support);
  let energy=0;
  for(let j=0;j<20;j++){
   const a=f.startFrame+Math.floor(j*rate/20),b=f.startFrame+Math.floor((j+1)*rate/20);
   if(b<=a)return invalid("shape","insufficient sample support for 50ms bins",support);
   energy+=r[j]**2*(b-a);bins.push({startFrame:a,endFrame:b,rms:r[j]});
  }
  if(!finite(f.rms)||!close(Math.sqrt(energy/rate),f.rms,1e-8))return invalid("shape","envelope energy differs from stored raw RMS",support);
 }
 if(versions.size>1)return invalid("shape","mixed shape versions",support);
 const peakRms=Math.max(...bins.map(b=>b.rms));
 if(!(peakRms>0))return invalid("shape","observed silence",support,{bins,peakRms:0,relativeRms:null});
 const rel=bins.map(b=>b.rms/peakRms),span=support.endFrame-support.startFrame;
 const weights=bins.map((b,i)=>rel[i]**2*(b.endFrame-b.startFrame)),total=sum(weights);
 const centers=bins.map(b=>(b.startFrame+b.endFrame-2*support.startFrame)/(2*span));
 const temporalCentroid=sum(weights.map((e,i)=>e*centers[i]))/total;
 const temporalSpread=Math.sqrt(sum(weights.map((e,i)=>e*(centers[i]-temporalCentroid)**2))/total);
 const contrast=1-sum(bins.map((b,i)=>rel[i]*(b.endFrame-b.startFrame)))/span;
 return supported("shape",support,MACRO_VERSION+"|shape|"+support.domain+"|s="+support.scaleSeconds+"|v="+[...versions][0],
  {bins,relativeRms:rel,peakRms,temporalCentroid,temporalSpread,contrast:Math.max(0,Math.min(1,contrast)),peakIndex:rel.indexOf(1),shapeVersion:[...versions][0],
   interpretation:"actual observed 50ms RMS numeric sequence, not reconstructed waveform"});
}
function profileRow(type,rows,weights,support,domain,extra={}){
 const mass=new Array(32).fill(0);
 for(let i=0;i<rows.length;i++)if(weights[i]>0)for(let k=0;k<32;k++)mass[k]+=rows[i][k]*weights[i];
 const p=normalize(mass);
 if(!p)return invalid(type,"no nonzero spectral mass",support,extra);
 let weightedH=0,weightTotal=0;
 for(let i=0;i<rows.length;i++)if(weights[i]>0){weightedH+=weights[i]*h(rows[i],p);weightTotal+=weights[i];}
 return supported(type,support,domain,{detail:p,coarse:coarseFrom(p),meanHellingerFromProfile:weightedH/weightTotal,...extra});
}
/** Validate direct M1.7 1s observation before using spectral energy.
 * Long raw FFT is still not reconstructed; each stored 1s grid omits frames
 * crossing the one-second boundary. */
function massInfo(f,child,direct,rate){
 if(!direct||direct.scaleMs!==1000||direct.sourceHash!==sourceOf(f)||direct.startFrame!==f.startFrame||direct.endFrame!==f.endFrame||
    direct.id!==sourceOf(f)+":1000ms:"+f.startFrame+":"+f.endFrame)return null;
 const t=direct.texture,s=t?.support,win=Math.round(.064*rate),hop=Math.round(.016*rate),fft=2**Math.ceil(Math.log2(win)),n=Math.floor((rate-win)/hop)+1;
 const d="soundrium.multiscale.source.v1|fs="+rate+"|scaleMs=1000|supportFrames="+rate+"|band=20:"+Math.min(7000,rate/2)+"|w="+win+"|hop="+hop+"|fft="+fft+"|shapeBinMs=50";
 if(t?.version!=="soundrium.multiscale.source.v1"||direct.comparisonDomain!==d||t.domain!=="texture|"+d||
    s?.sourceHash!==sourceOf(f)||s.sourceRate!==rate||s.startFrame!==f.startFrame||s.endFrame!==f.endFrame||
    s.nominalScaleMs!==1000||s.windowFrames!==win||s.hopFrames!==hop||s.fftSize!==fft||
    s.frameCount!==n||s.expectedFrames!==n||s.analysisStartFrame!==f.startFrame||s.analysisEndFrame!==f.startFrame+(n-1)*hop+win||
    !integer(s.validFrames)||s.validFrames<0||s.validFrames>n||s.invalidFrames!==n-s.validFrames||
    !direct.level?.valid||!close(direct.level.rms,f.rms))return null;
 if(child.status==="zero-band"&&t.valid===false&&t.reason==="zero in-band spectral energy"&&s.validFrames===0)
  return {weight:0,domain:t.domain};
 if(child.status!=="pdf"||t.valid!==true||!distribution(t.detail)||h(t.detail,child.p)>1e-8||
    !finite(t.meanInBandPower)||t.meanInBandPower<=0||s.validFrames===0)return null;
 return {weight:t.meanInBandPower*n,domain:t.domain};
}
function textureOf(rows,support,massById){
 const c=rows.map(f=>childSpectrum(f,support.sourceRate));
 const mask=c.map(x=>x.status==="pdf"?"1":x.status==="zero-band"?"0":"?").join("");
 const nonzero=c.filter(x=>x.status==="pdf").length,zeroBand=c.filter(x=>x.status==="zero-band").length,unknown=c.length-nonzero-zeroBand;
 const silence=c.filter(x=>x.status==="zero-band"&&x.silence).length;
 const extra={nonzeroSeconds:nonzero,zeroBandSeconds:zeroBand,observedSilentSeconds:silence,unknownSeconds:unknown,profileMask:mask};
 if(unknown)return {conditional:invalid("texture-conditional","missing spectral support in complete time block",support,extra),
  energyWeighted:invalid("texture-energy-block","missing spectral support in complete time block",support,extra)};
 if(!nonzero)return {conditional:invalid("texture-conditional","zero in-band mass throughout macro block",support,extra),
  energyWeighted:invalid("texture-energy-block","zero in-band mass throughout macro block",support,extra)};
 const v=c.map(x=>x.p??null),weights=c.map(x=>x.status==="pdf"?1:0);
 const conditional=profileRow("texture-conditional",v,weights,support,
  MACRO_VERSION+"|texture-equal-nonzero|"+support.domain+"|s="+support.scaleSeconds+"|mask="+mask,
  {...extra,interpretation:"equal-duration mean of normalized complete nonzero 1s PDFs, not integrated spectral energy"});
 const masses=rows.map((f,i)=>massInfo(f,c[i],entry(massById,f.id),support.sourceRate));
 if(masses.some(x=>x===null)||new Set(masses.map(x=>x.domain)).size!==1)
  return {conditional,energyWeighted:invalid("texture-energy-block","no matched per-second absolute in-band power (or incompatible direct analysis)",support,extra)};
 const mWeights=masses.map(x=>x.weight);
 const energyWeighted=profileRow("texture-energy-block",v,mWeights,support,
  MACRO_VERSION+"|texture-power-block|"+support.domain+"|direct="+masses[0].domain+"|s="+support.scaleSeconds+"|mask="+mask,
  {...extra,weightSum:sum(mWeights),sourceSpectralDomain:masses[0].domain,
   interpretation:"sum of per-second STFT power masses on their actual support; excludes cross-second frames; not direct long-window FFT"});
 return {conditional,energyWeighted};
}
function motionOf(rows,support){
 let pairs=0,expected=0,weighted=0,knownZero=0,unknown=0;
 const versions=new Set(),rate=support.sourceRate,win=Math.round(.064*rate),hop=Math.round(.016*rate),n=Math.floor((rate-win)/hop)+1;
 for(const f of rows){
  expected+=n-1;
  const q=f.observers?.motion,p=childSpectrum(f,rate);
  if(q&&q.supportSeconds===1&&q.windowFrames===win&&q.hopFrames===hop&&integer(q.validPairs)&&q.validPairs>0&&q.validPairs<n&&
     unit(q.meanTV)&&typeof q.version==="string"&&q.version){
   pairs+=q.validPairs;weighted+=q.validPairs*q.meanTV;versions.add(q.version);
  }else if(p.status==="zero-band")knownZero++;
  else unknown++;
 }
 let prev=null,bCount=0,bSum=0,bMax=0,missingLinks=0;
 for(const f of rows){
  const p=childSpectrum(f,rate);
  if(prev&&prev.status==="pdf"&&p.status==="pdf"){const d=h(prev.p,p.p);bCount++;bSum+=d;bMax=Math.max(bMax,d);}
  else if(prev)missingLinks++;
  prev=p;
 }
 const mixed=versions.size>1,withinValid=pairs>0&&!mixed;
 return {version:MACRO_VERSION,type:"motion",support,valid:withinValid||bCount>0,reason:withinValid||bCount>0?null:"no valid motion pairs",
  within:{valid:withinValid,meanTV:withinValid?weighted/pairs:null,validPairs:pairs,expectedPairs:expected,zeroBandSeconds:knownZero,
   unknownSeconds:unknown,complete:withinValid&&pairs===expected&&!unknown,reason:mixed?"mixed motion versions":withinValid?null:"no within-second pairs",
   motionVersion:versions.size===1?[...versions][0]:null,comparisonDomain:withinValid&&pairs===expected&&!unknown?MACRO_VERSION+"|within-TV|"+support.domain+"|s="+support.scaleSeconds+"|v="+[...versions][0]:null},
  between:{valid:bCount>0,meanHellinger:bCount?bSum/bCount:null,maxHellinger:bCount?bMax:null,validPairs:bCount,expectedPairs:rows.length-1,
   missingLinks,complete:bCount===rows.length-1,reason:bCount?null:"no adjacent complete 1s spectrum pairs",
   comparisonDomain:bCount===rows.length-1?MACRO_VERSION+"|between-H|"+support.domain+"|s="+support.scaleSeconds:null},
  interpretation:"within-second TV and between-second Hellinger are separate quantities; no bridge across undefined states"};
}
function morphologyOf(rows,support){
 const valid=[],versions=new Set();let zero=0,unknown=0;
 for(const f of rows){
  const o=f.observers?.morphology;
  if(o&&[o.H,o.P,o.R].every(unit)&&Math.abs(o.H+o.P+o.R-1)<1e-5&&typeof o.version==="string"&&o.version){
   valid.push(o);versions.add(o.version);
  }else if(childSpectrum(f,support.sourceRate).status==="zero-band")zero++;
  else unknown++;
 }
 const extra={validSeconds:valid.length,zeroBandSeconds:zero,unknownSeconds:unknown,comparisonDomain:null};
 if(!valid.length||versions.size!==1)return invalid("morphology-conditional","no common supported H/P/R observations",support,extra);
 return {version:MACRO_VERSION,type:"morphology-conditional",valid:true,reason:null,support,...extra,
  complete:unknown===0,H:sum(valid.map(x=>x.H))/valid.length,P:sum(valid.map(x=>x.P))/valid.length,R:sum(valid.map(x=>x.R))/valid.length,
  interpretation:"equal seconds of supported per-second diagnostic mask proportions; not energy-weighted long HPSS, not source separation"};
}
function structureOf(rows,support,timeline,windowByMembers){
 const match=windowByMembers.get(JSON.stringify([support.scaleSeconds,support.sourceHash,support.domain,rows.map(f=>f.id)]));
 // Exact aligned window match only; no substitute partial or shifted support.
 function exactStructure(obs,type){
  return obs?.version==="soundrium.structure.v1"&&obs.observer===type&&obs.support?.scaleSeconds===support.scaleSeconds&&
   obs.support.source===support.sourceHash&&obs.support.domain===support.domain&&
   (obs.valid!==true||(obs.support.actualStartFrame===support.startFrame&&obs.support.actualEndFrame===support.endFrame));
 }
 const rhythm=exactStructure(match?.rhythm,"rhythm")?match.rhythm:null;
 const recurrence=exactStructure(match?.recurrence,"recurrence-long")?match.recurrence:null;
 const pred=[];
 for(const f of rows){
  const q=entry(timeline?.byId,f.id)?.predictability;
  if(q?.valid===true&&q.version==="soundrium.structure.v1"&&q.observer==="predictability"&&q.support?.source===support.sourceHash&&q.support?.domain===support.domain&&q.support?.targetSeconds===1&&
     q.support.targetStartFrame===f.startFrame&&integer(q.support.cutoffFrame)&&q.support.cutoffFrame<=f.startFrame&&
     unit(q.previousError)&&unit(q.medianError))pred.push(q);
 }
 return {rhythm:rhythm??invalid("rhythm","no exact matched structure observation",support),
  recurrence:recurrence??invalid("recurrence","no exact matched structure observation",support),
  prediction:{valid:pred.length>0,validSeconds:pred.length,expectedSeconds:rows.length,
   meanPreviousError:pred.length?sum(pred.map(x=>x.previousError))/pred.length:null,
   meanMedianError:pred.length?sum(pred.map(x=>x.medianError))/pred.length:null,
   reason:pred.length?null:"no supported prior predictions",comparisonDomain:null,
   interpretation:"retrospective child prediction evidence; not a macro forecast or independent visit score"},
  archive:{valid:false,reason:"history and visit evidence are not macro acoustic distance",comparisonDomain:null}};
}
/** Pure macro compilation from original completed 1s observation ledger.
 * Physical source order is used only to group exact intervals. History
 * remains in separately supplied structureTimeline (no replayed history). */
export function compileMacroObservations(fragments,{scales=[5,30],structureTimeline=null,massObservationsById=null,sourceMetadataByHash=null}={}){
 if(!Array.isArray(fragments)||fragments.length>7200||!Array.isArray(scales)||!scales.length||scales.some(s=>!MACRO_SCALES.includes(s)))
  throw TypeError("complete 1s ledger, at most 7200 records, scales 5/30 required");
 const selected=[...new Set(scales)].sort((a,b)=>a-b),groups=new Map(),windows=[],unknownWindows=[],byMemberId=Object.create(null);
 const stats={acceptedRows:0,invalidRows:0,duplicateRows:0,conflictedRows:0,sourceGroups:0,completeWindows:0,unknownWindows:0,unresolvedTrailingSeconds:0,perScale:Object.fromEntries(selected.map(s=>[s,{complete:0,unknown:0,unresolvedTrailingSeconds:0}]))};
 // Source + version/rate form separate domain. Do not merge different
 // analyses of the same source into one metric.
 for(const f of fragments){
  const info=rowInfo(f);if(!info){stats.invalidRows++;continue;}
  const key=JSON.stringify([info.sourceHash,info.domain,info.rate,info.numericOnly]);
  let g=groups.get(key);if(!g){g={...info,rows:new Map(),conflicts:new Set(),unavailable:new Set(),maxEnd:0};groups.set(key,g);}
  g.maxEnd=Math.max(g.maxEnd,info.index+1);
  // Keep a genuine declared source extent without treating a partial or
  // interrupted time slot as measured PCM. Duplicate valid-looking aliases
  // cannot clear the declared unavailable slot.
  if(info.unavailable){g.unavailable.add(info.index);stats.invalidRows++;continue;}
  if(g.rows.has(info.index)){
   stats.duplicateRows++;
   const previous=g.rows.get(info.index);
   if(previous.id!==f.id||JSON.stringify(previous)!==JSON.stringify(f)){g.conflicts.add(info.index);stats.conflictedRows++;}
   continue;
  }
  g.rows.set(info.index,f);stats.acceptedRows++;
 }
 stats.sourceGroups=groups.size;
 // M11 research resource ceiling: total declared/measured source-domain
 // extents, not merely admitted rows. Refuse rather than silently truncate.
 // Same metadata rules as the exact block compiler below.
 let totalExtent=0;
 for(const g of groups.values()){
  const meta=entry(sourceMetadataByHash,g.sourceHash);let extent=g.maxEnd;
  if(meta!==undefined&&meta?.hash===g.sourceHash&&(meta.sourceRate??meta.sampleRate)===g.rate&&integer(meta.frameCount)&&meta.frameCount>=extent*g.rate)extent=Math.floor(meta.frameCount/g.rate);
  totalExtent+=extent;
  if(totalExtent>7200)throw RangeError("M11 macro aggregate source extent held");
 }
 const structureMatches=new Map();
 for(const w of structureTimeline?.windows??[]){
  if(w.nonoverlap!==true||!MACRO_SCALES.includes(w.scaleSeconds)||!Array.isArray(w.memberIds))continue;
  structureMatches.set(JSON.stringify([w.scaleSeconds,w.source,w.domain,w.memberIds]),w);
 }
 for(const g of groups.values()){
  const meta=entry(sourceMetadataByHash,g.sourceHash);
  let extent=g.maxEnd,extentKnown=false,sourceMetadataMismatch=false;
  if(meta!==undefined){
   if(meta?.hash===g.sourceHash&&(meta.sourceRate??meta.sampleRate)===g.rate&&integer(meta.frameCount)&&meta.frameCount>=extent*g.rate){
    extent=Math.floor(meta.frameCount/g.rate);extentKnown=true;
   }else sourceMetadataMismatch=true;
  }
  // Current capture limits make this check an explicit resource boundary.
  if(extent>7200)throw RangeError("macro source extent exceeds research limit");
  for(const scale of selected){
   stats.unresolvedTrailingSeconds+=extent%scale;stats.perScale[scale].unresolvedTrailingSeconds+=extent%scale;
   for(let i=0;i+scale<=extent;i+=scale){
    const a=i*g.rate,b=(i+scale)*g.rate;
    const id=macroId(g.sourceHash,g.domain,scale,a,b,g.numericOnly);
    const rows=Array.from({length:scale},(_,j)=>g.rows.get(i+j)),missing=[],gapAt=[];
    for(let j=0;j<scale;j++){
     if(!rows[j]||g.conflicts.has(i+j)||g.unavailable.has(i+j))missing.push(i+j);
     if(j>0&&(rows[j-1]?.gapAfter||rows[j]?.gapBefore))gapAt.push(i+j);
    }
    const support={sourceHash:g.sourceHash,sourceRate:g.rate,domain:g.domain,numericOnly:g.numericOnly,
     startFrame:a,endFrame:b,scaleSeconds:scale,memberIds:rows.map(f=>f?.id??null),extentKnown,sourceMetadataMismatch,
     coverage:"complete source-aligned original 1s ledger; nonoverlapping macro blocks"};
    if(missing.length||gapAt.length||sourceMetadataMismatch){
     unknownWindows.push({id,support,reason:sourceMetadataMismatch?"source metadata mismatch":missing.length?"missing or conflicted source seconds":"capture gap inside source block",
      missingSeconds:missing,gapAt});stats.unknownWindows++;stats.perScale[scale].unknown++;continue;
    }
    const level=levelOf(rows,support),shape=shapeOf(rows,support),texture=textureOf(rows,support,massObservationsById);
    const w={id,scaleSeconds:scale,sourceHash:g.sourceHash,startFrame:a,endFrame:b,start:a/g.rate,end:b/g.rate,
     numericOnly:g.numericOnly,support,level,shape,texture,motion:motionOf(rows,support),
     morphology:morphologyOf(rows,support),structure:structureOf(rows,support,structureTimeline,structureMatches),
     comparisonDomain:null,interpretation:"independent macro observers; no fused distance, no projected source coordinates"};
    windows.push(w);stats.completeWindows++;stats.perScale[scale].complete++;
    for(const f of rows)(byMemberId[f.id]??(byMemberId[f.id]=[])).push({id,scaleSeconds:scale});
   }
  }
 }
 windows.sort((a,b)=>a.sourceHash.localeCompare(b.sourceHash)||a.scaleSeconds-b.scaleSeconds||a.startFrame-b.startFrame||a.support.domain.localeCompare(b.support.domain));
 return {version:MACRO_VERSION,windows,unknownWindows,byMemberId,stats,
  policy:"complete source-aligned blocks only; extent unknown beyond known records unless verified source metadata; no new PCM observations"};
}
/** Public/restored macro-record consistency. Does not attest feature
 * authenticity without replaying the original numeric ledger. */
function macroContext(r){
 const s=r?.support,rate=s?.sourceRate,scale=r?.scaleSeconds;
 if(!r||!MACRO_SCALES.includes(scale)||!integer(rate)||rate<=0||typeof r.sourceHash!=="string"||!r.sourceHash||
    typeof s?.domain!=="string"||!s.domain||typeof r.numericOnly!=="boolean"||s.numericOnly!==r.numericOnly||
    s.sourceHash!==r.sourceHash||s.scaleSeconds!==scale||s.sourceMetadataMismatch===true||
    !integer(r.startFrame)||r.startFrame<0||r.startFrame%(scale*rate)!==0||
    r.endFrame!==r.startFrame+scale*rate||s.startFrame!==r.startFrame||s.endFrame!==r.endFrame||
    !close(r.start,r.startFrame/rate)||!close(r.end,r.endFrame/rate)||
    !Array.isArray(s.memberIds)||s.memberIds.length!==scale||!s.memberIds.every(id=>typeof id==="string"&&id)||
    new Set(s.memberIds).size!==scale||
    r.id!==macroId(r.sourceHash,s.domain,scale,r.startFrame,r.endFrame,r.numericOnly))return null;
 if(!r.numericOnly){
  if(!/^[0-9a-f]{64}$/.test(r.sourceHash))return null;
  for(let j=0;j<scale;j++)if(s.memberIds[j]!==r.sourceHash+":"+(r.startFrame+j*rate)+":"+(r.startFrame+(j+1)*rate))return null;
 }
 function sameSupport(q){return q&&q.sourceHash===s.sourceHash&&q.sourceRate===rate&&q.domain===s.domain&&
  q.scaleSeconds===scale&&q.startFrame===s.startFrame&&q.endFrame===s.endFrame&&q.numericOnly===r.numericOnly&&
  Array.isArray(q.memberIds)&&q.memberIds.length===scale&&q.memberIds.every((id,i)=>id===s.memberIds[i]);}
 return {s,rate,scale,sameSupport};
}
function macroVector(r,lens){
 const c=macroContext(r);if(!c)return null;
 const {s,rate,scale,sameSupport}=c;
 let o,key,expected,values;
 if(lens==="texture-conditional-detail"||lens==="texture-conditional-coarse"||
    lens==="texture-energy-detail"||lens==="texture-energy-coarse"){
  const energy=lens.startsWith("texture-energy");o=energy?r.texture?.energyWeighted:r.texture?.conditional;
  const mask=o?.profileMask;
  if(typeof mask!=="string"||mask.length!==scale||!/^[01]+$/.test(mask)||o.unknownSeconds!==0||
    o.nonzeroSeconds!==mask.split("1").length-1||o.zeroBandSeconds!==scale-o.nonzeroSeconds||o.nonzeroSeconds===0)return null;
  if(energy){
   if(o.type!=="texture-energy-block"||typeof o.sourceSpectralDomain!=="string"||!o.sourceSpectralDomain||
     !finite(o.weightSum)||o.weightSum<=0)return null;
   expected=MACRO_VERSION+"|texture-power-block|"+s.domain+"|direct="+o.sourceSpectralDomain+"|s="+scale+"|mask="+mask;
  }else{
   if(o.type!=="texture-conditional")return null;
   expected=MACRO_VERSION+"|texture-equal-nonzero|"+s.domain+"|s="+scale+"|mask="+mask;
  }
  const n=lens.endsWith("detail")?32:8;key=n===32?"detail":"coarse";
  if(!distribution(o[key],n))return null;
  if(n===8&&(!distribution(o.detail)||coarseFrom(o.detail).some((v,i)=>Math.abs(v-o.coarse[i])>1e-6)))return null;
  values=o[key];
 }else if(lens==="shape-envelope"){
  o=r.shape;if(o?.type!=="shape"||typeof o.shapeVersion!=="string"||!o.shapeVersion||
   !Array.isArray(o.relativeRms)||o.relativeRms.length!==20*scale||!o.relativeRms.every(unit)||
   !Array.isArray(o.bins)||o.bins.length!==20*scale||!finite(o.peakRms)||o.peakRms<=0)return null;
  for(let i=0;i<o.bins.length;i++){
   const z=o.bins[i],a=r.startFrame+Math.floor(i/20)*rate+Math.floor((i%20)*rate/20);
   const b=r.startFrame+Math.floor(i/20)*rate+Math.floor((i%20+1)*rate/20);
   if(z?.startFrame!==a||z.endFrame!==b||!finite(z.rms)||z.rms<0||!close(o.relativeRms[i],z.rms/o.peakRms))return null;
  }
  expected=MACRO_VERSION+"|shape|"+s.domain+"|s="+scale+"|v="+o.shapeVersion;
  values=o.relativeRms;
 }else if(lens==="motion-within-TV"||lens==="motion-between-H"){
  const m=r.motion;
  if(m?.version!==MACRO_VERSION||!sameSupport(m.support))return null;
  if(lens==="motion-within-TV"){
   o=m.within;
   const n=Math.floor((rate-Math.round(.064*rate))/Math.round(.016*rate));
   if(o?.valid!==true||o.complete!==true||o.expectedPairs!==n*scale||o.validPairs!==o.expectedPairs||
      typeof o.motionVersion!=="string"||!o.motionVersion||!unit(o.meanTV))return null;
   expected=MACRO_VERSION+"|within-TV|"+s.domain+"|s="+scale+"|v="+o.motionVersion;values=[o.meanTV];
  }else{
   o=m.between;if(o?.valid!==true||o.complete!==true||o.expectedPairs!==scale-1||o.validPairs!==o.expectedPairs||
    !unit(o.meanHellinger))return null;
   expected=MACRO_VERSION+"|between-H|"+s.domain+"|s="+scale;values=[o.meanHellinger];
  }
  return o.comparisonDomain===expected?{values,domain:expected}:null;
 }else return null;
 if(o?.valid!==true||o.version!==MACRO_VERSION||o.reason!==null||!sameSupport(o.support)||o.comparisonDomain!==expected)return null;
 return {values,domain:expected};
}
/** Optional macro distance, exact same observer/domain only. */
export function macroDistance(a,b,lens){
 const x=macroVector(a,lens),y=macroVector(b,lens);
 if(!x||!y||x.domain!==y.domain||x.values.length!==y.values.length||a.numericOnly!==b.numericOnly)return null;
 if(lens.startsWith("texture-"))return h(x.values,y.values);
 return Math.sqrt(sum(x.values.map((p,i)=>(p-y.values[i])**2))/x.values.length);
}
