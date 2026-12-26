import {validateTextureMoments} from './common-texture-moments.mjs';
// Read-only independent garden from M3.9 observations. No raw PCM, audio or project writes.
import {VERSION,commonDistance} from './common-observer.mjs';
export const GARDEN_VERSION='soundrium.common16.explicit-preview-garden.v1';
export const FIXED_CALIBRATION=Object.freeze({id:'common16.sqrt64-orthogonal-contrast.v1',projection:'fixed 3 orthonormal Walsh contrasts of sqrt(p64)',basisBlocks:Object.freeze([32,4,1]),threshold:.15,thresholdMeaning:'research display only, uncalibrated perceptually',coordinateScale:20});
export const MAX_POINTS=24;
const T=16000,G=193,HALF=.012,finite=Number.isFinite,I=Number.isSafeInteger,S=x=>x.reduce((a,b)=>a+b,0),close=(a,b,t=1e-9)=>finite(a)&&finite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b));
const scales=[50,250,1000,5000,30000],gcd=(a,b)=>b?gcd(b,a%b):a;
const vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(x=>finite(x)&&x>=0);
const prob=(v,n)=>vec(v,n)&&close(S(v),1,1e-9);
const reject=message=>{throw Error(message);};
const exact=(a,b)=>a===b;
function validateDomain(r,asset,scaleMs){
 const condition='source-only:'+asset.hash,d=[VERSION,scaleMs,condition,asset.channels,null];
 if(r.conditionId!==condition||typeof r.commonDomainCandidate!=='string')reject('観測の取得条件が一致しません。');
 let p;try{p=JSON.parse(r.commonDomainCandidate);}catch{reject('比較定義が不正です。');}
 if(!Array.isArray(p)||p.length!==5||p.slice(0,4).some((v,i)=>v!==d[i])||p[4]!==null&&(!I(p[4])||p[4]<0||p[4]>0xffffffff))reject('比較領域が不正です。');
 // The exact string and channel-mask declaration are retained as part of domain identity.
 if(JSON.stringify(p)!==r.commonDomainCandidate||JSON.stringify([r.commonDomainCandidate,'same-source-rate-only-until-validated',asset.sampleRate])!==r.domain)reject('共通定規が一致しません。');
 return r.domain;
}
function validateSupport(r,asset){
 const s=r.support;if(!s)reject('観測支持がありません。');
 const rate=asset.sampleRate,start=s.nominalStartTargetFrame,end=s.nominalEndTargetFrame,scaleMs=(end-start)*1000/T;
 if(!I(rate)||rate<T||rate>96000||T/gcd(rate,T)>320||!I(asset.frameCount)||asset.frameCount<1||!I(asset.channels)||asset.channels<1||asset.channels>8||
 !scales.includes(scaleMs)||!I(start)||start<0||start%(end-start)!==0||!I(end)||end>Math.floor(asset.frameCount*T/rate)||
 s.rate!==rate||s.sourceFrameCount!==asset.frameCount||s.sourceChannels!==asset.channels)reject('元録音または完全窓が一致しません。');
 const len=end-start,win=scaleMs<1000?400:1024,hop=scaleMs<1000?160:256,n=win===400?512:1024;
 const count=Math.floor((len-2*G-win)/hop)+1,first=start+G,last=first+(count-1)*hop+win-1,rad=Math.ceil(HALF*rate);
 const sa=Math.floor(first*rate/T)-rad,sb=Math.floor(last*rate/T)+rad+1,ops=(last-first+1)*(2*rad+1)*asset.channels;
 const firstBin=Math.ceil(20*n/T),lastBin=Math.ceil(7000*n/T)-1;
 const expected={sourceStartFrame:sa,sourceEndFrame:sb,startTargetFrame:first,endTargetFrame:last+1,guardTargetFrames:G,phaseCount:T/gcd(rate,T),firHalfSeconds:HALF,firRadiusNativeFrames:rad,firCutoffHz:7500,windowTargetFrames:win,hopTargetFrames:hop,fftSize:n,stftCount:count,medianFullTimeSupportTargetFrames:win+8*hop,firstBandBin:firstBin,lastBandBin:lastBin,operations:ops};
 if(count<1||sa<Math.ceil(start*rate/T)||sb>Math.ceil(end*rate/T)||sb>asset.frameCount||ops>5e8||Object.entries(expected).some(([k,v])=>!exact(s[k],v))||
 !close(s.medianFullTimeSupportUpperSeconds,(win+8*hop)/T+2*HALF+2/rate)||s.channelPowerMean!==true||
 s.groupDelay!=='centered zero nominal delay; no exterior or missing samples'||s.dcRemoval!=='frame-local arithmetic mean before Hann'||
 !Array.isArray(s.bandHz)||s.bandHz.length!==2||s.bandHz[0]!==20||s.bandHz[1]!==7000)reject('FIR・STFTの完全実支持または定義が一致しません。');
 return {scaleMs,start,end};
}
function validateTexture(r){
 const t=r.texture;if(!t?.valid)reject('未計測の音色は庭へ置けません。');
 if(!prob(t.p64,64)||!prob(t.p32,32)||!prob(t.p8,8)||!vec(t.power64,64)||
 !finite(t.frameMassSum)||t.frameMassSum<=0||!finite(t.meanInBandPower)||t.meanInBandPower<=0||
 !finite(t.meanAllPower)||t.meanAllPower+1e-15<t.meanInBandPower||!finite(t.assignmentRelativeError)||t.assignmentRelativeError<0||t.assignmentRelativeError>1e-9||
 !finite(t.fftParsevalMaxRelativeError)||t.fftParsevalMaxRelativeError<0||t.fftParsevalMaxRelativeError>1e-8)reject('音色の質量または数値支持が不正です。');
 const mass=S(t.power64);if(!(mass>0)||Math.abs(mass-t.frameMassSum)/mass>1e-9||Math.abs(t.meanInBandPower*r.support.stftCount-t.frameMassSum)/mass>1e-9||
 t.p64.some((v,i)=>!close(v,t.power64[i]/mass))||t.p32.some((v,i)=>!close(v,t.p64[2*i]+t.p64[2*i+1]))||t.p8.some((v,i)=>!close(v,S(t.p32.slice(i*4,i*4+4)))))reject('64→32→8の厳密入れ子が一致しません。');
}
function validateHpr(r){
 const h=r.hpr,s=r.support;
 const cells=(s.stftCount-8)*(s.lastBandBin-s.firstBandBin+1-8);
 if(h?.valid===false){
  if(h.reason==='median_support_unavailable'&&s.stftCount<9||h.reason==='no_positive_mass'&&s.stftCount>=9)return;
  reject('H/P/Rの未定義理由が支持と一致しません。');
 }
 if(!h?.valid||!prob([h.H,h.P,h.R],3)||!finite(h.mass)||h.mass<=0||h.mass>r.texture.frameMassSum*(1+1e-9)||!I(h.cells)||h.cells<1||h.cells>cells||
 h.centerCropFrames!==4||h.centerCropBins!==4||h.margin!==2||!close(h.medianTimeSeconds,9*s.hopTargetFrames/T)||!close(h.medianFrequencyHz,9*T/s.fftSize)||
 h.scope!=='direct linear-power STFT, full 9x9 centered support; across child boundaries')reject('長窓直接H/P/Rの定義・質量・支持が不正です。');
}
export function validateCommonGardenRow(r,asset){
 if(!asset||typeof asset.hash!=='string'||!/^[a-f0-9]{64}$/.test(asset.hash)||r?.version!==VERSION||r.valid!==true||r.sourceHash!==asset.hash)reject('元WAV SHAまたは観測版が一致しません。');
 const {scaleMs,start,end}=validateSupport(r,asset),domain=validateDomain(r,asset,scaleMs);
 validateTexture(r);validateHpr(r);
 return {id:[asset.hash,VERSION,start,end].join(':'),scaleMs,start,end,domain};
}
export function makeCommonGarden(asset){
 // Ephemeral ledger: trust only explicit results from same currently mounted SHA-verified worker.
 const source=Object.freeze({...asset});let ledger=new Map();
 return Object.freeze({get size(){return ledger.size;},add(r,supplement=null){
  const meta=validateCommonGardenRow(r,source);
  const moments=supplement===null?null:validateTextureMoments(supplement,r);
  const prior=ledger.get(meta.id);
  if(prior){if(JSON.stringify(prior.r)!==JSON.stringify(r))reject('同じ観測IDの異なる結果は混ぜられません。');
   if(moments&&prior.moments&&JSON.stringify(prior.moments)!==JSON.stringify(moments))reject('同じ元観測の補足測定が一致しません。');
   if(moments&&!prior.moments)prior.moments=moments;return meta.id;
  }
  if([...ledger.values()].some(x=>x.scaleMs===meta.scaleMs&&x.domain!==meta.domain))reject('同じ尺度の異なる比較領域は混ぜられません。');
  if(ledger.size>=MAX_POINTS)reject('試験庭の上限24区間に達しました。先に区間を外してね。');
  const copy=structuredClone(r);ledger.set(meta.id,{...meta,r:copy,moments});return meta.id;
 },remove(id){return ledger.delete(id);},clear(){ledger.clear();},scales(){return [...new Set([...ledger.values()].map(x=>x.scaleMs))].sort((a,b)=>a-b);},plan(scaleMs){
  const rows=[...ledger.values()].filter(r=>r.scaleMs===scaleMs).sort((a,b)=>a.start-b.start);
  if(rows.some(x=>x.domain!==rows[0].domain))reject('異なる比較領域を同じ庭に混ぜられません。');
  return compileCommonGarden(rows);
 }});
}
export function coordinate(p64){
 if(!prob(p64,64))reject('64帯域分布が不正です。');
 // Three fixed, orthonormal rows; sqrt-distribution projection preserves a lower bound.
 return FIXED_CALIBRATION.basisBlocks.map(block=>p64.reduce((a,x,i)=>a+Math.sqrt(x)*((Math.floor(i/block)%2)?-1:1)/8,0)*FIXED_CALIBRATION.coordinateScale);
}
function geom(row){
 const {r}=row,t=r.texture,anchor=coordinate(t.p64),h=r.hpr;
 // 64 measured band ridges, fixed low-to-high colors; lengths are visual encodings, not metres.
 const ridges=t.p64.map((mass,i)=>({mass,i,angle:2*Math.PI*i/64,extent:3.8*Math.sqrt(mass),color:'hsl('+Math.round(35+i*230/63)+' 48% 49%)'}));
 return {id:row.id,start:row.start,end:row.end,sourceHash:r.sourceHash,scaleMs:row.scaleMs,rate:r.support.rate,sourceSupport:[r.support.sourceStartFrame,r.support.sourceEndFrame],anchor,ridges,p64:[...t.p64],p32:[...t.p32],p8:[...t.p8],hpr:h.valid?{H:h.H,P:h.P,R:h.R}:null,hprReason:h.valid?null:h.reason,meanInBandPower:t.meanInBandPower,moments:row.moments?{...row.moments}:null};
}
function compileCommonGarden(rows){
 const nodes=rows.map(geom),pairs=[];
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j],d=commonDistance(a.r,b.r);
  if(!d||!Object.values(d).every(x=>finite(x)&&x>=0&&x<=1+1e-9)||d.h8>d.h32+1e-8||d.h32>d.h64+1e-8)reject('比較不能または入れ子距離が不正です。');
  const xyz=Math.hypot(...nodes[i].anchor.map((v,k)=>v-nodes[j].anchor[k]))/(Math.sqrt(2)*FIXED_CALIBRATION.coordinateScale);
  if(xyz>d.h64+1e-8)reject('投影下限を超えています。');
  pairs.push({a:a.id,b:b.id,...d,projectionLowerBound:xyz,near:d.h64<=FIXED_CALIBRATION.threshold});
 }
 return {version:GARDEN_VERSION,calibration:FIXED_CALIBRATION,nodes,pairs,domain:rows[0]?.domain??null};
}
