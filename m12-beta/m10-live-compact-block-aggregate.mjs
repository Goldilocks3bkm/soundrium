// E2 numeric aggregation over actual C v2 public records. Pure (crypto only),
// no storage or PCM read. Caller supplies independently verified C snapshot and
// anchored contiguous scan; this validates record/head arithmetic but cannot
// authenticate the caller's proof object or independently verify G2 bytes.
import {canonicalObservationData as canonical} from './m10-live-observation-store.mjs';
import {LIVE_COMPACT_STORE_VERSION,MAX_COMPACT_ROW_BYTES,MAX_COMPACT_EPOCH_BYTES} from './m10-live-compact-observation-store.mjs';
import {LIVE_COMPACT_VERSION,validateLiveCompactWindow} from './m10-live-compact-analysis.mjs';
import {LIVE_JOURNAL_VERSION,MAX_EPOCH_SECONDS} from './m10-live-journal.mjs';
import {checkAbort} from './long-source-io.mjs';
export const LIVE_COMPACT_BLOCK_VERSION='soundrium.live-compact-block.v1';
const I=Number.isSafeInteger,F=Number.isFinite,H=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x),nonneg=x=>I(x)&&x>=0,nat=x=>I(x)&&x>0;
const assert=(x,m)=>{if(!x)throw Error(m)},clone=structuredClone,eq=(a,b)=>canonical(a)===canonical(b),enc=new TextEncoder(),sum=a=>a.reduce((s,x)=>s+x,0);
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
const digest=(version,tag,value)=>sha(enc.encode(canonical([version,tag,value])));
const cDigest=(tag,value)=>digest(LIVE_COMPACT_STORE_VERSION,tag,value);
const blockDigest=(tag,value)=>digest(LIVE_COMPACT_BLOCK_VERSION,tag,value);
const close=(a,b,t=1e-9)=>F(a)&&F(b)&&Math.abs(a-b)<=t*Math.max(Math.abs(a),Math.abs(b),Number.MIN_VALUE);
const keys=(obj,ks)=>!!obj&&Object.keys(obj).sort().join('|')===ks.slice().sort().join('|');
const metaKeys=['version','rawOrigin','rowVersion','maxRows','maxBytes','originRoot','root','count','revision','analyzedThroughFrame','rowBytes','receipt','metadataDigest'];
const rawKeys=['sessionId','epoch','ordinal','sampleRate','channels','firstContextFrame','blockFrames','maxFrames','maxBytes','startedAt','originRoot'];
const receiptKeys=['root','revision','verifiedFrames','state','knownGap','unknownTail'];
const recordKeys=['version','sessionId','epoch','seq','row','receipt','supportDigest','previousRoot','previousMetadataDigest','root','recordBytes'];
const omitted=['sessionId','epoch','sampleRate','channels','firstContextFrame','startFrame','endFrame','contextStart','contextEnd','occurrenceId'];
const metaHash=m=>{const {metadataDigest,...value}=m;return cDigest('head',value)};
function config(s){return {version:s.version,rawOrigin:s.rawOrigin,rowVersion:s.rowVersion,maxRows:s.maxRows,maxBytes:s.maxBytes,originRoot:s.originRoot};}
function receiptOK(r,raw){
 assert(keys(r,receiptKeys)&&H(r.root)&&nonneg(r.revision)&&nonneg(r.verifiedFrames)&&r.verifiedFrames<=raw.maxFrames&&['open','complete','interrupted'].includes(r.state)&&r.unknownTail===(r.state!=='complete'),'Invalid compact block raw receipt');
 if(r.knownGap!==null)assert(r.state==='interrupted'&&keys(r.knownGap,['contextStart','contextEnd'])&&r.knownGap.contextStart===raw.firstContextFrame+r.verifiedFrames&&nat(r.knownGap.contextEnd)&&r.knownGap.contextEnd>r.knownGap.contextStart,'Invalid compact block gap');
}
async function validateSnapshot(s){
 const m=clone(s),r=m?.rawOrigin;
 assert(keys(m,metaKeys)&&m.version===LIVE_COMPACT_STORE_VERSION&&m.rowVersion===LIVE_COMPACT_VERSION&&keys(r,rawKeys)&&id(r.sessionId)&&id(r.epoch)&&nonneg(r.ordinal)&&nat(r.sampleRate)&&r.sampleRate>=8000&&r.sampleRate<=192000&&[1,2].includes(r.channels)&&nonneg(r.firstContextFrame)&&nat(r.blockFrames)&&nat(r.maxFrames)&&r.maxFrames<=r.sampleRate*MAX_EPOCH_SECONDS&&nat(r.maxBytes)&&nonneg(r.startedAt)&&H(r.originRoot)&&H(m.originRoot)&&H(m.root)&&H(m.metadataDigest)&&nat(m.maxRows)&&m.maxRows<=MAX_EPOCH_SECONDS&&nat(m.maxBytes)&&m.maxBytes<=MAX_COMPACT_EPOCH_BYTES&&nonneg(m.count)&&m.count<=m.maxRows&&m.revision===m.count&&m.analyzedThroughFrame===m.count*r.sampleRate&&m.analyzedThroughFrame<=r.maxFrames&&nonneg(m.rowBytes)&&m.rowBytes<=m.maxBytes,'Invalid C block snapshot');
 if(m.count){receiptOK(m.receipt,r);assert(m.receipt.verifiedFrames>=m.analyzedThroughFrame&&m.rowBytes>0,'Invalid C block head coverage');}
 else assert(m.receipt===null&&m.rowBytes===0&&m.root===m.originRoot,'Invalid empty C head');
 const raw=await sha(enc.encode(JSON.stringify([LIVE_JOURNAL_VERSION,'origin',r.sessionId,r.epoch,r.ordinal,r.sampleRate,r.channels,r.firstContextFrame,r.blockFrames,r.maxFrames,r.maxBytes,r.startedAt])));
 assert(raw===r.originRoot&&await cDigest('origin',{rawOrigin:r,rowVersion:m.rowVersion,maxRows:m.maxRows,maxBytes:m.maxBytes})===m.originRoot&&await metaHash(m)===m.metadataDigest,'C block origin/head hash mismatch');
 return m;
}
const anchorOf=m=>clone({originRoot:m.originRoot,root:m.root,metadataDigest:m.metadataDigest,count:m.count,rowBytes:m.rowBytes,receipt:m.receipt});
function fromAnchor(snapshot,a){return {...config(snapshot),root:a.root,metadataDigest:a.metadataDigest,count:a.count,revision:a.count,analyzedThroughFrame:a.count*snapshot.rawOrigin.sampleRate,rowBytes:a.rowBytes,receipt:clone(a.receipt)};}
export async function compactBlockOriginAnchor(snapshot){
 const m=await validateSnapshot(snapshot),a={originRoot:m.originRoot,root:m.originRoot,count:0,rowBytes:0,receipt:null,metadataDigest:null};
 const head=fromAnchor(m,a);head.metadataDigest=await metaHash(head);return anchorOf(head);
}
async function validateAnchor(snapshot,anchor){
 const a=clone(anchor);
 assert(keys(a,['originRoot','root','metadataDigest','count','rowBytes','receipt'])&&a.originRoot===snapshot.originRoot&&H(a.root)&&H(a.metadataDigest)&&nonneg(a.count)&&a.count<=snapshot.count&&nonneg(a.rowBytes)&&a.rowBytes<=snapshot.rowBytes,'Invalid C block anchor');
 if(!a.count)assert(a.root===a.originRoot&&a.rowBytes===0&&a.receipt===null,'Invalid C block origin anchor');
 else {receiptOK(a.receipt,snapshot.rawOrigin);assert(a.receipt.verifiedFrames>=a.count*snapshot.rawOrigin.sampleRate&&a.rowBytes>0,'Invalid C prefix anchor coverage');}
 const m=fromAnchor(snapshot,a);assert(await metaHash(m)===a.metadataDigest,'C block anchor metadata digest mismatch');
 if(a.count===snapshot.count)assert(eq(m,snapshot),'C block anchor does not match verified head');
 return m;
}
async function verifyRecord(snapshot,head,record,signal){
 const r=clone(record),raw=snapshot.rawOrigin;
 assert(keys(r,recordKeys)&&r.version===LIVE_COMPACT_STORE_VERSION&&r.sessionId===raw.sessionId&&r.epoch===raw.epoch&&r.seq===head.count&&r.previousRoot===head.root&&r.previousMetadataDigest===head.metadataDigest&&H(r.root)&&H(r.supportDigest)&&nat(r.recordBytes)&&r.recordBytes<=MAX_COMPACT_ROW_BYTES,'C block row scope/order/root mismatch');
 const row=await validateLiveCompactWindow(r.row);checkAbort(signal);
 assert(row.sessionId===raw.sessionId&&row.epoch===raw.epoch&&row.sampleRate===raw.sampleRate&&row.channels===raw.channels&&row.firstContextFrame===raw.firstContextFrame&&row.startFrame===r.seq*raw.sampleRate&&row.endFrame===(r.seq+1)*raw.sampleRate,'C block native time scope mismatch');
 receiptOK(r.receipt,raw);
 assert(r.receipt.verifiedFrames>=row.endFrame&&(!head.receipt||(head.receipt.revision<=r.receipt.revision&&head.receipt.verifiedFrames<=r.receipt.verifiedFrames&&(head.receipt.revision===r.receipt.revision?eq(head.receipt,r.receipt):head.receipt.state==='open'))),'C block raw receipt order/coverage mismatch');
 // Reconstruct exact v2 persisted representation, rather than hash expanded
 // public numeric row with its redundant scope.
 const packedRow={...row};for(const k of omitted)delete packedRow[k];
 const packed={...r,row:packedRow};const {root,recordBytes,...payload}=packed;
 assert(await cDigest('row',payload)===root&&enc.encode(canonical(packed)).byteLength===recordBytes,'C block persisted record hash/size mismatch');
 const next={...head,root:r.root,count:r.seq+1,revision:r.seq+1,analyzedThroughFrame:row.endFrame,rowBytes:head.rowBytes+r.recordBytes,receipt:r.receipt};next.metadataDigest=await metaHash(next);
 assert(next.count<=snapshot.count&&next.rowBytes<=snapshot.rowBytes&&(next.count!==snapshot.count||eq(next,snapshot)),'C block scan differs from independently verified C head');
 const support={seq:r.seq,occurrenceId:row.occurrenceId,pcmSha256:row.pcmSha256,rowDigest:row.rowDigest,supportDigest:r.supportDigest,recordRoot:r.root,previousRoot:r.previousRoot,previousMetadataDigest:r.previousMetadataDigest,recordBytes:r.recordBytes,receipt:r.receipt,
  analysisStartFrame:row.texture.analysisStartFrame,analysisEndFrame:row.texture.analysisEndFrame};
 return {next,row,support};
}
const domain=(s,kind,mask=null)=>JSON.stringify([LIVE_COMPACT_BLOCK_VERSION,s.originRoot,s.measurementDomain,s.scaleSeconds,kind,mask]);
const hold=(type,reason,extra={})=>({type,valid:false,reason,comparisonDomain:null,...extra});
const measured=(type,comparisonDomain,extra)=>({type,valid:true,reason:null,comparisonDomain,...extra});
const h=(a,b)=>Math.sqrt(a.reduce((v,x,i)=>v+(Math.sqrt(x)-Math.sqrt(b[i]))**2,0)/2);
const coarse=p=>Array.from({length:8},(_,i)=>sum(p.slice(i*4,i*4+4)));
function levelOf(rows){
 const numerator=sum(rows.map(r=>r.level.sumSquares)),sampleCount=sum(rows.map(r=>r.level.sampleCount)),rms=Math.sqrt(numerator/sampleCount),peak=Math.max(...rows.map(r=>r.level.peak)),referenceOverCount=sum(rows.map(r=>r.level.referenceOverCount));
 return {type:'level',valid:true,reason:null,comparisonDomain:null,sumSquares:numerator,sampleCount,rms,rmsDb:rms>0?20*Math.log10(rms):null,peak,crest:rms>0?peak/rms:null,referenceOverCount,referenceOverFraction:referenceOverCount/sampleCount,silence:numerator===0};
}
function shapeOf(rows,s,level){
 const {sampleRate:rate,channels,startFrame,endFrame}=s,bins=[];
 for(const r of rows)for(let j=0;j<20;j++){
  const a=r.startFrame+Math.floor(j*rate/20),b=r.startFrame+Math.floor((j+1)*rate/20),energy=r.shape.sumSquares[j],sampleCount=(b-a)*channels;
  bins.push({startFrame:a,endFrame:b,sumSquares:energy,sampleCount,rms:Math.sqrt(energy/sampleCount)});
 }
 const total=sum(bins.map(b=>b.sumSquares));assert(close(total,level.sumSquares),'Compact block shape/raw level energy mismatch');
 const peakRms=Math.max(...bins.map(b=>b.rms)),silent=rows.filter(r=>r.level.sumSquares===0).length,extra={bins,peakRms,measuredSilentSeconds:silent};
 if(!total)return hold('shape','observed silence',{...extra,relativeRms:null,temporalCentroid:null,temporalSpread:null,contrast:null,peakIndex:null});
 const span=endFrame-startFrame,rel=bins.map(b=>b.rms/peakRms),centers=bins.map(b=>(b.startFrame+b.endFrame-2*startFrame)/(2*span));
 const c=sum(bins.map((b,i)=>b.sumSquares/total*centers[i])),spread=Math.sqrt(sum(bins.map((b,i)=>b.sumSquares/total*(centers[i]-c)**2)));
 const contrast=Math.max(0,Math.min(1,1-sum(bins.map((b,i)=>rel[i]*(b.endFrame-b.startFrame)))/span));
 return measured('shape',domain(s,'shape-floor-raw-energy'),{...extra,relativeRms:rel,temporalCentroid:c,temporalSpread:spread,contrast,peakIndex:rel.indexOf(1)});
}
function textureOf(rows,s){
 const spectra=rows.map(r=>r.texture),mask=spectra.map(t=>t.status==='pdf'?'1':'0').join(''),nonzero=spectra.filter(t=>t.status==='pdf').length,zero=spectra.length-nonzero;
 const extra={profileMask:mask,nonzeroSeconds:nonzero,zeroBandSeconds:zero,unknownSeconds:0,observedSilentSeconds:rows.filter(r=>r.level.sumSquares===0).length,expectedSpectralFrames:sum(spectra.map(t=>t.expectedFrames)),validSpectralFrames:sum(spectra.map(t=>t.validFrames)),invalidSpectralFrames:sum(spectra.map(t=>t.invalidFrames))};
 const absoluteMass=Array.from({length:32},(_,k)=>sum(spectra.map(t=>t.absoluteMass[k]))),totalInBandMass=sum(spectra.map(t=>t.totalInBandMass)),frequencyMoment=sum(spectra.map(t=>t.frequencyMoment)),weights=spectra.map(t=>t.meanInBandPower*t.expectedFrames),weightSum=sum(weights),massExtra={...extra,weightSum,absoluteMass,totalInBandMass,frequencyMoment,meanInBandPower:totalInBandMass/extra.expectedSpectralFrames,centroidHz:totalInBandMass>0?frequencyMoment/totalInBandMass:null};
 assert(close(sum(absoluteMass),totalInBandMass)&&close(weightSum,totalInBandMass),'Compact block absolute spectral mass mismatch');
 if(!nonzero)return {conditional:hold('texture-conditional','zero in-band mass throughout block',{...extra,detail:null,coarse:null}),energyWeighted:hold('texture-energy-block','zero in-band mass throughout block',{...massExtra,detail:null,coarse:null})};
 function profile(type,weights,more){
  const weightSum=sum(weights),m=new Array(32).fill(0);
  for(let i=0;i<spectra.length;i++)if(weights[i]>0)for(let k=0;k<32;k++)m[k]+=spectra[i].detail[k]*weights[i];
  const total=sum(m);assert(F(total)&&total>0,'Undefined compact profile mass');
  const p=m.map(x=>x/total);
  let meanH=0;for(let i=0;i<spectra.length;i++)if(weights[i]>0)meanH+=weights[i]*h(spectra[i].detail,p);
  return measured(type,domain(s,type==='texture-conditional'?'texture-equal-nonzero':'texture-power-block',mask),{...more,detail:p,coarse:coarse(p),meanHellingerFromProfile:meanH/weightSum});
 }
 return {conditional:profile('texture-conditional',spectra.map(t=>t.status==='pdf'?1:0),extra),energyWeighted:profile('texture-energy-block',weights,massExtra)};
}
function motionOf(rows,s){
 const expectedPairs=rows.length-1,links=[];
 for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i];links.push(a.texture.status==='pdf'&&b.texture.status==='pdf'?h(a.texture.detail,b.texture.detail):null);}
 const valid=links.filter(x=>x!==null),count=valid.length,complete=count===expectedPairs;
 // C v1 does not store within-second trajectory/pairs. Never compute a TV
 // from the aggregate PDF. Between values with missing links are diagnostic
 // partial statistics, not a comparable complete-block distance.
 return {within:hold('motion-within-TV','within-second motion not stored in compact v1',{meanTV:null,validPairs:null,expectedPairs:sum(rows.map(r=>r.texture.expectedFrames-1)),complete:false}),
  between:{type:'motion-between-H',valid:count>0,reason:count?null:'no adjacent complete positive 1s spectra',comparisonDomain:complete?domain(s,'between-H'):null,validPairs:count,expectedPairs,missingLinks:expectedPairs-count,complete,meanHellinger:count?sum(valid)/count:null,maxHellinger:count?Math.max(...valid):null,links},
  interpretation:'between uses only adjacent 1s PDFs; within is held, no cross-second STFT, no skipped links'};
}
// Exactly one complete block. Snapshot + anchor are verification inputs,
// not a mintable authority; caller must independently verify the C/G2 head
// (or a trusted hot prefix) and complete the scan to its anchored root.
export async function aggregateCompactBlock({snapshot,anchor,records,scaleSeconds,signal}={}){
 checkAbort(signal);assert([5,30].includes(scaleSeconds)&&Array.isArray(records)&&records.length===scaleSeconds,'Complete aligned compact block required');
 const m=await validateSnapshot(snapshot);let head=await validateAnchor(m,anchor);assert(head.count%scaleSeconds===0&&head.count+scaleSeconds<=m.count,'Unaligned or incomplete compact block');
 const start=head.count*m.rawOrigin.sampleRate,raw=m.rawOrigin,rows=[],members=[],initial=anchorOf(head);
 for(const record of records){const checked=await verifyRecord(m,head,record,signal);rows.push(checked.row);members.push(checked.support);head=checked.next;}
 assert(rows.every(r=>r.measurementDomain===rows[0].measurementDomain),'Mixed compact measurement domains');
 const support={originRoot:m.originRoot,rawOriginRoot:raw.originRoot,sessionId:raw.sessionId,epoch:raw.epoch,ordinal:raw.ordinal,sampleRate:raw.sampleRate,channels:raw.channels,firstContextFrame:raw.firstContextFrame,measurementDomain:rows[0].measurementDomain,scaleSeconds,startFrame:start,endFrame:head.analyzedThroughFrame,contextStart:raw.firstContextFrame+start,contextEnd:raw.firstContextFrame+head.analyzedThroughFrame,cBefore:initial,cAfter:anchorOf(head),members};
 const windowId=LIVE_COMPACT_BLOCK_VERSION+':'+m.originRoot+':'+scaleSeconds+':'+support.startFrame+':'+support.endFrame;
 const level=levelOf(rows),shape=shapeOf(rows,support,level),texture=textureOf(rows,support),motion=motionOf(rows,support);
 const block={version:LIVE_COMPACT_BLOCK_VERSION,kind:'native-compact-aggregate-block',windowId,support,level,shape,texture,motion,structure:hold('structure','not measured in compact v1'),morphology:hold('morphology','not measured in compact v1'),comparisonDomain:null,geometryAdmitted:false,independentAnalysisEquivalent:false,proofBasis:'verified C snapshot and ordered rooted member records supplied by caller; raw receipts were checked at C admission, no independent raw proof minted here'};
 checkAbort(signal);const result={...block,blockDigest:await blockDigest('aligned-block',block)};checkAbort(signal);
 return {block:result,nextAnchor:anchorOf(head)};
}
