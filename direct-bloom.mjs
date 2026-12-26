// A transient ornament from independent raw-source probe observations.
// It cannot change coordinates, links, score, calibration, media or storage.
import {LEVEL_SHAPE_VERSION,RHYTHM_VERSION,PREDICTION_VERSION} from './observer-supplement.mjs';
import {PROBE_VERSION} from './observer-probe.mjs';
export const DIRECT_BLOOM_VERSION='soundrium.direct-bloom.v1';
const F=Number.isFinite,I=Number.isSafeInteger,H=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const eq=(a,b,tol=1e-8)=>F(a)&&F(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),unit=x=>F(x)&&x>=0&&x<=1+1e-8;
const bases=['previous','mean','median'];
const cap=24;
function supportMatch(s,t){
 return s&&['sourceHash','sourceRate','sourceFrameCount','channels','scaleMs','startFrame','endFrame'].every(k=>s[k]===t[k]);
}
function targetOK(t,r){
 if(!t||!H(t.sourceHash)||t.sourceHash!==r.sourceHash||!I(t.sourceRate)||t.sourceRate<1000||t.sourceRate>384000||
 !I(t.sourceFrameCount)||!I(t.channels)||t.channels<1||t.channels>32||![50,250,1000,5000,30000].includes(t.scaleMs)||
 !I(t.startFrame)||!I(t.endFrame)||t.startFrame<0||t.endFrame<=t.startFrame||t.endFrame>t.sourceFrameCount||r.scale*1000!==t.scaleMs)return false;
 const i=Math.round(t.startFrame*1000/(t.sourceRate*t.scaleMs));
 if(t.startFrame!==Math.floor(i*t.sourceRate*t.scaleMs/1000)||t.endFrame!==Math.floor((i+1)*t.sourceRate*t.scaleMs/1000)||(i+1)*t.sourceRate*t.scaleMs>t.sourceFrameCount*1000)return false;
 if(t.scaleMs<=1000){
  const id=t.sourceHash+':'+(t.scaleMs<1000?t.scaleMs+'ms:':'')+t.startFrame+':'+t.endFrame;
  return t.id===id&&Array.isArray(t.memberIds)&&t.memberIds.length===1&&t.memberIds[0]===id;
 }
 const count=t.scaleMs/1000;
 return typeof t.id==='string'&&t.id.startsWith(t.sourceHash+':macro-block:'+count+'s:'+t.startFrame+':'+t.endFrame+':')&&Array.isArray(t.memberIds)&&t.memberIds.length===count&&
 t.memberIds.every((id,j)=>id===t.sourceHash+':'+(t.startFrame+j*t.sourceRate)+':'+(t.startFrame+(j+1)*t.sourceRate));
}
function levelPlan(q,t){
 const l=q?.level;
 if(q?.version!==LEVEL_SHAPE_VERSION||q.valid!==true||l?.version!==LEVEL_SHAPE_VERSION||l.valid!==true||!supportMatch(l.support,t)||
 !F(l.rms)||l.rms<0||!F(l.peak)||l.peak<l.rms-1e-9||!I(l.sampleCount)||l.sampleCount!==(t.endFrame-t.startFrame)*t.channels||
 !I(l.referenceOverCount)||l.referenceOverCount<0||l.referenceOverCount>l.sampleCount||!eq(l.referenceOverFraction,l.referenceOverCount/l.sampleCount)||
 l.observedZero!==(l.rms===0)||(l.rms===0?l.peak!==0||l.referenceOverCount!==0||l.rmsDb!==null||l.crest!==null:!eq(l.rmsDb,20*Math.log10(l.rms))||!eq(l.crest,l.peak/l.rms)))return null;
 return {rms:l.rms,db:l.rmsDb,observedZero:l.observedZero,brightness:l.rms===0?0:clamp((l.rmsDb+84)/84,0,1)};
}
function shapePlan(s,t){
 if(s?.valid!==true||s.version!==LEVEL_SHAPE_VERSION||!supportMatch(s.support,t))return null;
 const bins=s.bins,rs=s.relativeRms,win=Math.round(t.sourceRate*.025);
 if(!Array.isArray(bins)||!Array.isArray(rs)||bins.length!==rs.length||bins.length<2||bins.length>3000||
 s.support.windowFrames!==win||s.support.nominalHopMs!==10||!F(s.peakRms)||s.peakRms<=0)return null;
 let count=0;
 while(Math.round(count*t.sourceRate*.01)+win<=t.endFrame-t.startFrame)count++;
 if(bins.length!==count||s.support.analysisStartFrame!==t.startFrame||s.support.analysisEndFrame!==bins.at(-1)?.endFrame)return null;
 for(let j=0;j<bins.length;j++){
  const b=bins[j],a=t.startFrame+Math.round(j*t.sourceRate*.01);
  if(!b||b.startFrame!==a||b.endFrame!==a+win||b.centerFrame!==a+win/2||b.endFrame>t.endFrame||
     !F(b.rms)||b.rms<0||!unit(rs[j])||!eq(rs[j],b.rms/s.peakRms))return null;
 }
 if(!eq(Math.max(...bins.map(x=>x.rms)),s.peakRms))return null;
 // At most 24 petals. Each is an explicit aggregate of complete envelope
 // centres, with exact index/source interval and mean relative RMS.
 // No interpolation, no extra flowers for unobserved time.
 const petals=[],groups=Math.min(cap,bins.length),span=t.endFrame-t.startFrame;
 for(let j=0;j<groups;j++){
  const a=Math.floor(j*bins.length/groups),b=Math.floor((j+1)*bins.length/groups),seg=bins.slice(a,b),mean=rs.slice(a,b).reduce((x,y)=>x+y,0)/(b-a);
  const center=(seg[0].centerFrame+seg.at(-1).centerFrame)/2;
  petals.push({firstBin:a,endBin:b,startFrame:seg[0].startFrame,endFrame:seg.at(-1).endFrame,relativeMean:mean,
   angle:(center-t.startFrame)/span*2*Math.PI-Math.PI/2,
   // Only a positive-width visual mark; not a physical angle or time precision.
   halfWidth:Math.min(.24,Math.PI*.75/groups)});
 }
 return {count:bins.length,petals,analysisStartFrame:bins[0].startFrame,analysisEndFrame:bins.at(-1).endFrame,
  attack:s.attack?.status==='bracketed'?'bracketed':'censored-or-unresolved',decay:s.decay?.status==='bracketed'?'bracketed':'censored-or-unresolved'};
}
function rhythmPlan(r,t){
 if(r?.valid!==true||r.version!==RHYTHM_VERSION||!supportMatch(r.support,t)||t.scaleMs<300)return null;
 const s=r.support,hop=t.sourceRate/100,N=s.observedSamples,win=Math.round(t.sourceRate*.08)|1,m=(win-1)/2;
 if(!I(hop)||s.nominalEnvelopeHz!==100||s.hopFrames!==hop||s.filterFrames!==win||!I(N)||N<23||
 !I(s.firstCenterFrame)||!I(s.lastCenterFrame)||s.firstCenterFrame%hop||s.firstCenterFrame!==Math.ceil((t.startFrame+m)/hop)*hop||s.lastCenterFrame!==Math.floor((t.endFrame-1-m)/hop)*hop||s.lastCenterFrame-s.firstCenterFrame!==(N-1)*hop||
 s.analysisStartFrame!==s.firstCenterFrame-m||s.analysisEndFrame!==s.lastCenterFrame+m+1||
 s.analysisStartFrame<t.startFrame||s.analysisEndFrame>t.endFrame||!Array.isArray(r.periods)||r.periods.length>1000||!Array.isArray(r.curve))return null;
 if(r.curve.some(q=>!q||!I(q.lag)))return null;
 const cur=new Map(r.curve.map(q=>[q.lag,q])),seen=new Set(),valid=[];
 if(cur.size!==r.curve.length)return null;
 for(const p of r.periods){
  const q=p&&cur.get(p.lag);
  if(!p||!I(p.lag)||p.lag<10||p.lag>Math.floor((N-1)/3)||seen.has(p.lag)||!eq(p.periodSeconds,p.lag/100)||
   !eq(p.rateHz,100/p.lag)||!F(p.acf)||p.acf<.55||p.acf>1+1e-9||p.validPairs!==N-p.lag||p.validPairs<20||
   !eq(p.cycles,(N-1)/p.lag)||!q||q.validPairs!==p.validPairs||!eq(q.correlation,p.acf))return null;
  seen.add(p.lag);valid.push({lag:p.lag,seconds:p.periodSeconds,acf:p.acf,validPairs:p.validPairs,cycles:p.cycles});
 }
 valid.sort((a,b)=>b.acf-a.acf||a.lag-b.lag);
 return {count:valid.length,candidates:valid.slice(0,3)};
}
function predPlan(p,t){
 const i=p?.issue,s=p?.score,sup=i?.support,target=sup?.target;
 if(i?.valid!==true||s?.valid!==true||i.version!==PREDICTION_VERSION||s.version!==PREDICTION_VERSION||
 p.status!=='reconstructed-current; not historical issuance'||!target||target.id!==t.id||target.sourceHash!==t.sourceHash||
 ['sourceRate','sourceFrameCount','scaleMs','startFrame','endFrame'].some(k=>target[k]!==t[k])||
 target.domain!==t.comparisonDomain||!target.domain||sup.cutoffFrame!==t.startFrame||sup.issuedAtPrefix!==null||
 !I(sup.historyCount)||sup.historyCount<5||sup.historyCount>20||!Array.isArray(sup.historyIntervals)||sup.historyIntervals.length!==sup.historyCount||
 JSON.stringify(s.support?.target)!==JSON.stringify(target)||JSON.stringify(s.support?.historyIntervals)!==JSON.stringify(sup.historyIntervals)||s.support?.cutoffFrame!==sup.cutoffFrame||s.support?.scoredAtPrefix!==null)return null;
 let next=t.startFrame;
 for(const h of sup.historyIntervals.slice().reverse()){
  if(!h||h.sourceHash!==t.sourceHash||h.domain!==target.domain||h.scaleMs!==t.scaleMs||h.sourceRate!==t.sourceRate||h.sourceFrameCount!==t.sourceFrameCount||
  !I(h.startFrame)||!I(h.endFrame)||h.startFrame<0||h.endFrame!==next||h.endFrame<=h.startFrame||h.numericOnly!==false)return null;
  next=h.startFrame;
 }
 const vals=bases.map(key=>({key,error:s.errors?.[key]}));
 if(vals.some((v,i)=>v.error===null&&i===2?false:!unit(v.error)))return null;
 return {historyCount:sup.historyCount,errors:vals.filter(v=>unit(v.error)),reconstructed:true};
}
export function makeDirectBloom(r){
 if(!r||r.version!==PROBE_VERSION||r.readOnly!==true||!targetOK(r.target,r))return null;
 const t=r.target,level=levelPlan(r.levelShape,t);
 if(!level)return null;
 return {version:DIRECT_BLOOM_VERSION,sourceHash:t.sourceHash,id:t.id,scaleMs:t.scaleMs,startFrame:t.startFrame,endFrame:t.endFrame,
  sourceRate:t.sourceRate,sourceFrameCount:t.sourceFrameCount,channels:t.channels,shortOrigin:t.shortOrigin??null,
  level,shape:level.observedZero?null:shapePlan(r.levelShape?.shape,t),rhythm:level.observedZero?null:rhythmPlan(r.rhythm,t),
  prediction:level.observedZero||r.storedLevelComparison?.same===false?null:predPlan(r.prediction,t),
  note:'independent numeric observation ornament; display only'};
}
export function canAnchorBloom(plan,{node,asset,scaleMs,alternate=false}={}){
 if(!plan||plan.version!==DIRECT_BLOOM_VERSION||![50,250,1000].includes(plan.scaleMs)||scaleMs!==plan.scaleMs||alternate||
 plan.scaleMs<1000&&plan.shortOrigin!=='stored-tail'||!node||node.id!==plan.id||node.numericOnly!==false||node.valid!==true||node.notComparable||
 node.sourceHash!==plan.sourceHash||node.startFrame!==plan.startFrame||node.endFrame!==plan.endFrame||
 ![node.x,node.y,node.z].every(F)||!asset||asset.hash!==plan.sourceHash||asset.analysis?.hash!==plan.sourceHash||
 asset.analysis?.sampleRate!==plan.sourceRate||asset.analysis?.frameCount!==plan.sourceFrameCount||asset.analysis?.channels!==plan.channels)return false;
 const rows=plan.scaleMs===1000?asset.analysis.fragments:asset.analysis.shortLedger?.scales?.[plan.scaleMs]?.observations;
 return Array.isArray(rows)&&rows.filter(r=>r.id===plan.id&&r.startFrame===plan.startFrame&&r.endFrame===plan.endFrame).length===1;
}
