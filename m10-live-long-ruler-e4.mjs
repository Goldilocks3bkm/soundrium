// Private E4 research: immutable first-10 L30 acoustic ruler, NO geometry,
// audio, persistence, or official D/T changes. Pure over ledger read results.
// Hash consistency here is not authority: actual C/TL verification must be
// supplied by the caller. See companion read adapter for explicit real scan.
import {canonicalObservationData as canonical} from './m10-live-observation-store.mjs';
import {LIVE_COMPACT_BLOCK_VERSION as BLOCK} from './m10-live-compact-block-aggregate.mjs';
import {LIVE_COMPACT_BLOCK_STORE_VERSION as STORE,MAX_BLOCK_RECORD_BYTES,MAX_BLOCK_EPOCH_BYTES} from './m10-live-compact-block-store.mjs';
import {LIVE_COMPACT_VERSION as ROW} from './m10-live-compact-analysis.mjs';
import {checkAbort} from './long-source-io.mjs';
export const L30_RULER_VERSION='soundrium.live-long-ruler-e4.v1';
export const RULES=Object.freeze({bootstrapBlocks:10,scaleSeconds:30,maxBlocks:240,rankFloor:1e-12,jacobiFloor:1e-14,seed:0,numericVersion:'sqrt-pdf-centered-covariance-jacobi-native-js-v1'});
const F=Number.isFinite,I=Number.isSafeInteger,H=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),assert=(x,m)=>{if(!x)throw Error(m)};
const eq=(a,b)=>canonical(a)===canonical(b),bytes=x=>new TextEncoder().encode(canonical(x)),sum=a=>a.reduce((s,x)=>s+x,0),dot=(a,b)=>sum(a.map((x,i)=>x*b[i]));
const digest=async(v,t,x)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes([v,t,x]))),b=>b.toString(16).padStart(2,'0')).join('');
const exact=(o,ks)=>o&&Object.keys(o).sort().join('|')===ks.slice().sort().join('|');
const profiles=['conditional','energyWeighted'],lenses=['coarse','detail'];
function select(profile,lens){assert(profiles.includes(profile)&&lenses.includes(lens),'Unsupported L30 profile or lens');}
function compactAnchor(c,count,origin){assert(c?.count===count&&c.originRoot===origin&&H(c.root)&&H(c.metadataDigest)&&I(c.rowBytes)&&c.rowBytes>=0,'Invalid L30 C anchor');}
function scope(m){return {sessionId:m.sessionId,epoch:m.epoch,rawOriginRoot:m.rawOriginRoot,compactOriginRoot:m.compactOriginRoot,compactRowVersion:m.compactRowVersion,blockVersion:m.blockVersion,sampleRate:m.sampleRate,channels:m.channels,maxBytes:m.maxBytes};}
async function validateMeta(m){
 assert(exact(m,['version','sessionId','epoch','rawOriginRoot','compactOriginRoot','compactRowVersion','blockVersion','sampleRate','channels','maxBytes','originRoot','revision','rowBytes','heads','metadataDigest'])&&m.version===STORE&&m.blockVersion===BLOCK&&m.compactRowVersion===ROW&&typeof m.sessionId==='string'&&typeof m.epoch==='string'&&H(m.rawOriginRoot)&&H(m.compactOriginRoot)&&H(m.originRoot)&&H(m.metadataDigest)&&I(m.sampleRate)&&m.sampleRate>=8000&&m.sampleRate<=192000&&[1,2].includes(m.channels)&&I(m.maxBytes)&&m.maxBytes>0&&m.maxBytes<=MAX_BLOCK_EPOCH_BYTES&&I(m.rowBytes)&&m.rowBytes>=0&&m.rowBytes<=m.maxBytes&&exact(m.heads,['5','30']),'Invalid L30 ledger snapshot');
 const {metadataDigest,...payload}=m;
 assert(await digest(STORE,'origin',scope(m))===m.originRoot&&await digest(STORE,'head',payload)===metadataDigest,'L30 ledger metadata digest mismatch');
 for(const scale of [5,30]){
  const h=m.heads[scale];
  assert(exact(h,['scaleSeconds','count','root','rowBytes','cAnchor'])&&h.scaleSeconds===scale&&I(h.count)&&h.count>=0&&h.count<=7200/scale&&I(h.rowBytes)&&h.rowBytes>=0&&H(h.root),'Invalid L30 scale head');
  compactAnchor(h.cAnchor,h.count*scale,m.compactOriginRoot);
  if(!h.count)assert(h.rowBytes===0&&h.cAnchor.receipt===null&&h.root===await digest(STORE,'scale-origin',{originRoot:m.originRoot,scaleSeconds:scale}),'Invalid L30 empty head');
  else assert(h.rowBytes>0&&h.cAnchor.receipt?.verifiedFrames>=h.count*scale*m.sampleRate,'Invalid L30 head support');
 }
 assert(m.revision===m.heads[5].count+m.heads[30].count&&m.rowBytes===m.heads[5].rowBytes+m.heads[30].rowBytes,'Invalid L30 aggregate head totals');
 return m.heads[30];
}
function packBlock(b){const {bins,relativeRms,...shape}=b.shape;assert(Array.isArray(bins)&&bins.length===600,'Missing exact L30 shape support');return {...b,shape:{...shape,packing:'native-floor-energy-v1',binSumSquares:bins.map(x=>x.sumSquares)}};}
function profileOf(b,profile,lens){
 const t=b.texture?.[profile],s=b.support,n=lens==='coarse'?8:32;
 assert(t&&typeof t.profileMask==='string'&&/^[01]{30}$/.test(t.profileMask)&&t.unknownSeconds===0&&t.nonzeroSeconds===Array.from(t.profileMask).filter(x=>x==='1').length&&t.zeroBandSeconds===30-t.nonzeroSeconds,'Unknown or invalid L30 support mask');
 const type=profile==='conditional'?'texture-conditional':'texture-energy-block',kind=profile==='conditional'?'texture-equal-nonzero':'texture-power-block';
 assert(t.type===type,'L30 profile type mismatch');
 if(!t.nonzeroSeconds){assert(t.valid===false&&t.comparisonDomain===null&&t.detail===null&&t.coarse===null,'Zero L30 profile not held');return {valid:false,reason:'held-zero-in-band-mass',profileMask:t.profileMask,domain:null,values:null};}
 const blockDomain=JSON.stringify([BLOCK,s.originRoot,s.measurementDomain,30,kind,t.profileMask]);
 assert(t.valid===true&&t.comparisonDomain===blockDomain,'Wrong L30 profile comparison domain');
 assert(Array.isArray(t.detail)&&t.detail.length===32&&t.detail.every(x=>F(x)&&x>=0)&&Math.abs(sum(t.detail)-1)<=1e-9&&Array.isArray(t.coarse)&&t.coarse.length===8&&t.coarse.every((x,i)=>F(x)&&x>=0&&x===sum(t.detail.slice(4*i,4*i+4))),'Invalid L30 probability profile');
 if(profile==='energyWeighted')assert(F(t.weightSum)&&t.weightSum>0&&F(t.totalInBandMass)&&t.totalInBandMass>0,'Missing measured L30 energy mass');
 const p=t[lens].slice();assert(p.length===n,'Wrong L30 lens dimensions');
 return {valid:true,reason:null,profileMask:t.profileMask,domain:JSON.stringify([L30_RULER_VERSION,'independent-L30-native-epoch',s.sessionId,s.epoch,s.rawOriginRoot,s.originRoot,s.measurementDomain,s.sampleRate,s.channels,30,profile,lens,t.profileMask]),values:p};
}
async function verifyRecord(m,r,index,prev,cPrev){
 assert(exact(r,['version','sessionId','epoch','scaleSeconds','index','previousRoot','blockDigest','block','root','recordBytes'])&&r.version===STORE&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&r.scaleSeconds===30&&r.index===index&&r.previousRoot===prev&&H(r.root)&&H(r.blockDigest)&&I(r.recordBytes)&&r.recordBytes>0&&r.recordBytes<=MAX_BLOCK_RECORD_BYTES,'Wrong or noncontiguous L30 record');
 const b=r.block,s=b?.support;
 assert(b?.version===BLOCK&&b.kind==='native-compact-aggregate-block'&&b.geometryAdmitted===false&&b.independentAnalysisEquivalent===false&&b.comparisonDomain===null&&b.blockDigest===r.blockDigest&&s?.originRoot===m.compactOriginRoot&&s.rawOriginRoot===m.rawOriginRoot&&s.sessionId===m.sessionId&&s.epoch===m.epoch&&s.sampleRate===m.sampleRate&&s.channels===m.channels&&s.scaleSeconds===30&&s.startFrame===index*30*m.sampleRate&&s.endFrame===(index+1)*30*m.sampleRate&&I(s.firstContextFrame)&&s.contextStart===s.firstContextFrame+s.startFrame&&s.contextEnd===s.firstContextFrame+s.endFrame&&typeof s.measurementDomain==='string'&&b.windowId===BLOCK+':'+s.originRoot+':30:'+s.startFrame+':'+s.endFrame,'L30 block scope mismatch');
 const {blockDigest,...bPayload}=b;assert(await digest(BLOCK,'aligned-block',bPayload)===blockDigest,'L30 block digest mismatch');
 const packed={...r,block:packBlock(b)},{root,recordBytes,...rPayload}=packed;
 assert(await digest(STORE,'stored-block',rPayload)===root&&bytes(packed).byteLength===recordBytes,'L30 stored record hash/size mismatch');
 compactAnchor(s.cBefore,index*30,m.compactOriginRoot);compactAnchor(s.cAfter,(index+1)*30,m.compactOriginRoot);
 if(cPrev)assert(eq(cPrev,s.cBefore),'L30 C block adjacency mismatch');
 else assert(s.cBefore.count===0&&s.cBefore.root===m.compactOriginRoot&&s.cBefore.receipt===null,'L30 C first block origin mismatch');
 assert(Array.isArray(s.members)&&s.members.length===30,'Missing L30 exact C members');
 let memberPrev=s.cBefore.root;
 for(let j=0;j<30;j++){
  const member=s.members[j];
  assert(member.seq===index*30+j&&member.previousRoot===memberPrev&&H(member.recordRoot)&&H(member.rowDigest)&&H(member.pcmSha256)&&H(member.supportDigest)&&typeof member.occurrenceId==='string'&&member.receipt?.verifiedFrames>=(member.seq+1)*m.sampleRate,'L30 member evidence mismatch');
  memberPrev=member.recordRoot;
 }
 assert(memberPrev===s.cAfter.root&&eq(s.members.at(-1).receipt,s.cAfter.receipt),'L30 end member/anchor mismatch');
 return {windowId:b.windowId,index,sessionId:m.sessionId,epoch:m.epoch,rawOriginRoot:m.rawOriginRoot,compactOriginRoot:m.compactOriginRoot,ledgerOriginRoot:m.originRoot,measurementDomain:s.measurementDomain,sampleRate:m.sampleRate,channels:m.channels,scaleSeconds:30,startFrame:s.startFrame,endFrame:s.endFrame,contextStart:s.contextStart,contextEnd:s.contextEnd,blockDigest,recordRoot:root,cBefore:s.cBefore,cAfter:s.cAfter,members:s.members.map(x=>({seq:x.seq,occurrenceId:x.occurrenceId,pcmSha256:x.pcmSha256,rowDigest:x.rowDigest,supportDigest:x.supportDigest,recordRoot:x.recordRoot,receipt:x.receipt}))};
}
// Deterministic finite Jacobi (pivot max abs, index order ties, sign from
// maximum-magnitude coordinate). No post hoc rank rescue or jitter.
function eigen(M){
 const n=M.length,A=M.map(r=>r.slice()),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));let converged=false;
 for(let it=0;it<64*n*n;it++){
  let p=0,q=0,best=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(A[i][j])>best){p=i;q=j;best=Math.abs(A[i][j]);}
  if(best<RULES.jacobiFloor){converged=true;break;}
  const a=A[p][p],b=A[q][q],c=A[p][q],ang=.5*Math.atan2(2*c,b-a),cs=Math.cos(ang),sn=Math.sin(ang);
  for(let k=0;k<n;k++)if(k!==p&&k!==q){const x=A[k][p],y=A[k][q];A[k][p]=A[p][k]=cs*x-sn*y;A[k][q]=A[q][k]=sn*x+cs*y;}
  A[p][p]=cs*cs*a-2*cs*sn*c+sn*sn*b;A[q][q]=sn*sn*a+2*cs*sn*c+cs*cs*b;A[p][q]=A[q][p]=0;
  for(let k=0;k<n;k++){const x=V[k][p],y=V[k][q];V[k][p]=cs*x-sn*y;V[k][q]=sn*x+cs*y;}
 }
 assert(converged&&A.every(r=>r.every(F))&&V.every(r=>r.every(F)),'L30 eigen solver did not converge');
 return Array.from({length:n},(_,i)=>{let v=V.map(r=>r[i]),j=0;for(let k=1;k<n;k++)if(Math.abs(v[k])>Math.abs(v[j])+RULES.rankFloor)j=k;if(v[j]<0)v=v.map(x=>-x);return {v,value:Math.max(0,A[i][i]),i}}).sort((a,b)=>b.value-a.value||a.i-b.i);
}
function fitVectors(vectors,n){
 const m=vectors.length;assert(vectors.every(v=>v.length===n&&v.every(x=>F(x)&&x>=0)&&Math.abs(sum(v)-1)<=1e-9),'Invalid PCA fixture PDF');
 const rows=vectors.map(p=>p.map(Math.sqrt)),center=Array.from({length:n},(_,i)=>m?sum(rows.map(x=>x[i]))/m:0),cov=Array.from({length:n},()=>Array(n).fill(0));
 for(const r of rows){const x=r.map((v,i)=>v-center[i]);for(let i=0;i<n;i++)for(let j=i;j<n;j++)cov[i][j]+=x[i]*x[j]/Math.max(1,m-1);}
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)cov[j][i]=cov[i][j];
 const e=eigen(cov),rank=e.filter(x=>x.value>RULES.rankFloor).length,basis=e.slice(0,Math.min(3,rank)).map(x=>x.v);
 assert(rank<=Math.max(0,m-1)&&basis.every((a,i)=>a.every(F)&&basis.every((b,j)=>Math.abs(dot(a,b)-+(i===j))<1e-8)),'L30 rank/basis invariant');
 return {center,basis,rank,eigenvalues:e.map(x=>x.value),dimension:n};
}
// Separate numerical fixture API (NOT ledger evidence, no source identity).
export function diagnosticL30Pca(vectors,{lens='coarse'}={}){select('conditional',lens);return {...fitVectors(vectors,lens==='coarse'?8:32),diagnosticOnly:true,geometryAdmitted:false};}
const referenceEvidence=e=>({windowId:e.windowId,index:e.index,blockDigest:e.blockDigest,recordRoot:e.recordRoot,cBeforeRoot:e.cBefore.root,cAfterRoot:e.cAfter.root,memberDigests:e.members.map(x=>({seq:x.seq,rowDigest:x.rowDigest,recordRoot:x.recordRoot,supportDigest:x.supportDigest}))});
export async function deriveL30Ruler({snapshot,records,profile='conditional',lens='coarse',signal}={}){
 select(profile,lens);checkAbort(signal);
 const m=structuredClone(snapshot),h=await validateMeta(m);assert(Array.isArray(records)&&records.length===h.count&&records.length<=RULES.maxBlocks,'L30 requires complete pinned prefix');
 let prev=await digest(STORE,'scale-origin',{originRoot:m.originRoot,scaleSeconds:30}),cPrev=null,nbytes=0;const rows=[];
 for(let index=0;index<records.length;index++){
  checkAbort(signal);const r=structuredClone(records[index]),e=await verifyRecord(m,r,index,prev,cPrev),v=profileOf(r.block,profile,lens);
  if(rows.length)assert(e.measurementDomain===rows[0].evidence.measurementDomain,'Mixed L30 measurement definitions in one epoch');
  rows.push({evidence:e,...v});prev=r.root;cPrev=r.block.support.cAfter;nbytes+=r.recordBytes;
 }
 assert(prev===h.root&&nbytes===h.rowBytes&&(!cPrev||eq(cPrev,h.cAnchor)),'L30 prefix head mismatch');
 const ready=rows.length>=RULES.bootstrapBlocks,first=rows.slice(0,RULES.bootstrapBlocks);
 const window=ready?first.map(r=>({...referenceEvidence(r.evidence),profileMask:r.profileMask,domain:r.domain,eligible:r.valid})):null;
 const groups=new Map();
 if(ready)for(const r of first)if(r.valid){const a=groups.get(r.domain)??[];a.push(r);groups.set(r.domain,a);}
 const rulers=[];
 for(const [domain,g] of groups){
  const fit=fitVectors(g.map(x=>x.values),lens==='coarse'?8:32),payload={version:L30_RULER_VERSION,rules:RULES,profile,lens,domain,profileMask:g[0].profileMask,referenceWindow:window,eligibleReferenceIndices:g.map(x=>x.evidence.index),referenceEvidence:g.map(x=>referenceEvidence(x.evidence)),status:fit.rank>=3?'frozen':'held-rank',...fit,unsupportedAxes:3-Math.min(3,fit.rank),geometryAdmitted:false};
  rulers.push({...payload,rulerDigest:await digest(L30_RULER_VERSION,'fixed-ruler',payload)});
 }
 const lookup=new Map(rulers.map(r=>[r.domain,r])),points=[];
 for(const r of rows){
  const ruler=lookup.get(r.domain),status=!ready?'waiting-first-10':!r.valid?r.reason:!ruler?'held-domain-not-in-first-10':ruler.status==='held-rank'?'held-rank':'rank-supported-research-coordinate';
  const supported=status==='rank-supported-research-coordinate',coordinates=supported?ruler.basis.map(v=>dot(r.values.map((x,i)=>Math.sqrt(x)-ruler.center[i]),v)):[null,null,null];
  assert(coordinates.every(x=>x===null||F(x)),'Invalid L30 coordinate');
  const p={version:L30_RULER_VERSION,lane:'L30',profile,lens,domain:r.domain,profileMask:r.profileMask,windowId:r.evidence.windowId,evidence:r.evidence,rulerDigest:ruler?.rulerDigest??null,rank:ruler?.rank??null,status,coordinates,vector:r.valid?r.values:null,geometryAdmitted:false};
  points.push({...p,pointDigest:await digest(L30_RULER_VERSION,'research-point',p)});
 }
 checkAbort(signal);
 return {version:L30_RULER_VERSION,kind:'L30-pca-research-only',profile,lens,geometryAdmitted:false,numericAuthenticityVerified:false,independentRawVerification:false,sourceAuthority:'local TL hash consistency only; requires actual verified C/TL scan/read externally',rules:RULES,head:{originRoot:m.originRoot,metadataDigest:m.metadataDigest,root:h.root,count:h.count,compactAnchor:h.cAnchor},electionStatus:ready?'fixed-first-10':'waiting-first-10',referenceWindow:window,rulers,points};
}
// Distances never infer links from world coordinates; full PDF Hellinger
// only within exact same fixed L30 comparison domain/ruler/profile/lens.
export function L30ResearchDistance(a,b){
 assert(a?.version===L30_RULER_VERSION&&b?.version===L30_RULER_VERSION&&a.lane==='L30'&&b.lane==='L30'&&a.domain===b.domain&&a.domain&&a.profile===b.profile&&a.lens===b.lens&&a.rulerDigest===b.rulerDigest&&a.rulerDigest&&a.status==='rank-supported-research-coordinate'&&b.status===a.status&&Array.isArray(a.vector)&&Array.isArray(b.vector)&&a.vector.length===b.vector.length,'D/T/L, lens, profile, mask or held distance forbidden');
 return Math.sqrt(sum(a.vector.map((x,i)=>(Math.sqrt(x)-Math.sqrt(b.vector[i]))**2))/2);
}
// Only range reference, never a distance or coordinate transformation.
export function L30TimeReference(point,detail){
 const e=point?.evidence;
 assert(point?.lane==='L30'&&e&&detail?.rawOriginRoot===e.rawOriginRoot&&detail.sessionId===e.sessionId&&detail.epoch===e.epoch&&detail.sampleRate===e.sampleRate&&I(detail.startFrame)&&I(detail.endFrame)&&detail.endFrame-detail.startFrame===e.sampleRate&&detail.startFrame>=e.startFrame&&detail.endFrame<=e.endFrame&&detail.startFrame%e.sampleRate===0,'Foreign or noncontained D time reference');
 return {kind:'same-native-time-reference-only',rawOriginRoot:e.rawOriginRoot,sessionId:e.sessionId,epoch:e.epoch,LWindowId:e.windowId,LStartFrame:e.startFrame,LEndFrame:e.endFrame,DStartFrame:detail.startFrame,DEndFrame:detail.endFrame,acousticDistance:null,coordinateTransform:null};
}
