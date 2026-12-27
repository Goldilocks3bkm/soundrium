// E4 visual candidate only. Actual T/L scan is an explicit caller action.
// No geometry, audio or world mutation. Trusted source provider remains external.
import {isVerifiedSpecimenReplay} from './m10-time-specimen-readonly.mjs';
import {deriveL30Ruler,L30_RULER_VERSION} from './m10-live-long-ruler-e4.mjs';
import {canonicalObservationData as canonical} from './m10-live-observation-store.mjs';
import {LIVE_COMPACT_BLOCK_VERSION as BLOCK} from './m10-live-compact-block-aggregate.mjs';
import {LIVE_COMPACT_BLOCK_STORE_VERSION as STORE} from './m10-live-compact-block-store.mjs';
import {checkAbort} from './long-source-io.mjs';
export const VISUAL_VERSION='soundrium.L30-T5-view-research.v1';
export const BOUNDS=Object.freeze([-1.5,1.5]);
const verifiedModels=new WeakSet();
const assert=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>canonical(a)===canonical(b),F=Number.isFinite,I=Number.isSafeInteger;
const sha=async (version,tag,x)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical([version,tag,x])))),b=>b.toString(16).padStart(2,'0')).join('');
function freeze(o){if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);Object.values(o).forEach(freeze);}return o}
const member=x=>({seq:x.seq,occurrenceId:x.occurrenceId,pcmSha256:x.pcmSha256,rowDigest:x.rowDigest,supportDigest:x.supportDigest,recordRoot:x.recordRoot,receipt:x.receipt});
const scope=(s,m)=>s.rawOriginRoot===m.rawOriginRoot&&s.originRoot===m.compactOriginRoot&&s.sessionId===m.sessionId&&s.epoch===m.epoch&&s.sampleRate===m.sampleRate&&s.channels===m.channels;
async function verifyT(r,m,index,prev,cPrev){
 const b=r.block,s=b?.support;
 assert(r.version===STORE&&r.sessionId===m.sessionId&&r.epoch===m.epoch&&r.scaleSeconds===5&&r.index===index&&r.previousRoot===prev&&b?.version===BLOCK&&b.geometryAdmitted===false&&b.independentAnalysisEquivalent===false&&scope(s,m)&&s.scaleSeconds===5&&s.startFrame===index*5*m.sampleRate&&s.endFrame===(index+1)*5*m.sampleRate&&s.contextEnd-s.contextStart===5*m.sampleRate&&s.cBefore.count===index*5&&s.cAfter.count===(index+1)*5&&Array.isArray(s.members)&&s.members.length===5&&r.blockDigest===b.blockDigest,'T5 record scope/chain invalid');
 const {blockDigest,...payload}=b;
 assert(await sha(BLOCK,'aligned-block',payload)===blockDigest,'T5 block digest mismatch');
 const {bins,relativeRms,...shape}=b.shape;
 assert(Array.isArray(bins)&&bins.length===100,'T5 missing shape evidence');
 const packed={...r,block:{...b,shape:{...shape,packing:'native-floor-energy-v1',binSumSquares:bins.map(x=>x.sumSquares)}}};
 const {root,recordBytes,...record}=packed;
 assert(await sha(STORE,'stored-block',record)===root&&new TextEncoder().encode(canonical(packed)).byteLength===recordBytes,'T5 persisted record mismatch');
 assert(cPrev?same(cPrev,s.cBefore):s.cBefore.root===m.compactOriginRoot&&s.cBefore.receipt===null,'T5 C adjacency mismatch');
 assert(s.members[0].previousRoot===s.cBefore.root&&s.members.at(-1).recordRoot===s.cAfter.root&&s.members.every((x,j)=>x.seq===index*5+j&&(j===0||x.previousRoot===s.members[j-1].recordRoot)),'T5 exact C support mismatch');
 const level=b.level,texture=b.texture?.conditional;
 assert(level?.valid===true&&F(level.rms)&&level.rms>=0&&(level.rmsDb===null||F(level.rmsDb))&&texture&&texture.unknownSeconds===0&&texture.nonzeroSeconds+texture.zeroBandSeconds===5,'T5 invalid measured support');
 const status=level.silence?'observed-silence':texture.nonzeroSeconds===0?'measured-zero-band':'measured';
 return {id:b.windowId,index,kind:'T5-native-time',sessionId:s.sessionId,epoch:s.epoch,rawOriginRoot:s.rawOriginRoot,compactOriginRoot:s.originRoot,sampleRate:s.sampleRate,channels:s.channels,startFrame:s.startFrame,endFrame:s.endFrame,contextStart:s.contextStart,contextEnd:s.contextEnd,blockDigest,recordRoot:root,cBefore:s.cBefore,cAfter:s.cAfter,members:s.members.map(member),status,rms:level.rms,rmsDb:level.rmsDb,mask:texture.profileMask,geometryAdmitted:false};
}
// Reads the actual T5 pinned pages; no append/scan inside this function.
export async function readCompanionTimePrefix({blockStore,read,signal}){
 checkAbort(signal);
 const m=structuredClone(read.snapshot),h=m.heads[5],source=read.actualReadOnlyReplayResult;
 assert(source?.locallyVerified===true&&source.numericAuthenticityVerified===false&&same(source.meta,m)&&source.state?.T.count===h.count&&source.state.T.root===h.root&&I(h.count)&&h.count<=1440,'Missing pinned T/L scan source');
 let cursor=0,prev=await sha(STORE,'scale-origin',{originRoot:m.originRoot,scaleSeconds:5}),previousRecord=null,cPrev=null,bytes=0;const cells=[];
 do{
  const p=await blockStore.readPage(m.sessionId,m.epoch,{scaleSeconds:5,cursor,limit:8,snapshot:m,signal});checkAbort(signal);
  assert(p.cursor===cursor&&p.scaleRoot===h.root&&p.scaleCount===h.count&&p.verified==='local block digests and adjacent chain only'&&p.records.length===Math.min(8,h.count-cursor),'T5 pinned page mismatch');
  if(cursor)assert(same(p.anchor,previousRecord),'T5 page anchor mismatch');
  for(const record of p.records){checkAbort(signal);const r=structuredClone(record),cell=await verifyT(r,m,cursor,prev,cPrev);cells.push(cell);cursor++;prev=r.root;cPrev=r.block.support.cAfter;bytes+=r.recordBytes;previousRecord=r;}
  assert(p.lastRoot===prev&&p.nextCursor===(cursor<h.count?cursor:null),'T5 page boundary mismatch');
  if(p.nextCursor===null)break;
 }while(cursor<h.count);
 assert(cursor===h.count&&prev===h.root&&bytes===h.rowBytes&&(!cPrev||same(cPrev,h.cAnchor)),'T5 pinned head mismatch');
 return cells;
}
function link(p,cells){
 const e=p.evidence,span=30*e.sampleRate;
 assert(e.scaleSeconds===30&&e.endFrame-e.startFrame===span&&e.index===e.startFrame/span,'L30 scope invalid');
 const six=cells.slice(e.index*6,e.index*6+6);
 assert(six.length===6&&six.every((t,i)=>t.rawOriginRoot===e.rawOriginRoot&&t.compactOriginRoot===e.compactOriginRoot&&t.sessionId===e.sessionId&&t.epoch===e.epoch&&t.sampleRate===e.sampleRate&&t.channels===e.channels&&t.startFrame===e.startFrame+i*5*e.sampleRate&&t.endFrame===e.startFrame+(i+1)*5*e.sampleRate&&t.contextStart===e.contextStart+i*5*e.sampleRate&&t.contextEnd===e.contextStart+(i+1)*5*e.sampleRate),'Exact six T5/L30 native range mismatch');
 assert(same(six[0].cBefore,e.cBefore)&&same(six.at(-1).cAfter,e.cAfter)&&same(six.flatMap(t=>t.members),e.members),'T5/L30 rooted C member mismatch');
 return six.map(t=>t.id);
}
export const isVerifiedResearchView=m=>verifiedModels.has(m);
export async function buildCompanionResearchViews({blockStore,read,signal}){
 checkAbort(signal);
 // Capture this pinned source exactly before asynchronously reading pages.
 assert(isVerifiedSpecimenReplay(read),'未照合の時間標本です。');
 const pinned=structuredClone(read),m=pinned.snapshot,h=m.heads[30],cells=await readCompanionTimePrefix({blockStore,read:pinned,signal});
 const views={};
 for(const profile of ['conditional','energyWeighted'])for(const lens of ['coarse','detail']){
  const result=await deriveL30Ruler({snapshot:m,records:pinned.records,profile,lens,signal});
  assert(result.version===L30_RULER_VERSION&&!result.geometryAdmitted&&!result.numericAuthenticityVerified&&result.head.root===h.root&&result.head.count===h.count,'L30 research projection not pinned');
  const points=result.points.map(p=>{
   const supported=p.status==='rank-supported-research-coordinate';
   assert(p.coordinates.length===3&&(supported?p.coordinates.every(x=>F(x)&&x>=BOUNDS[0]&&x<=BOUNDS[1]):p.coordinates.every(x=>x===null)),'Held point or coordinate exceeds fixed research bounds');
   return {id:p.windowId,pointDigest:p.pointDigest,profile:p.profile,lens:p.lens,domain:p.domain,mask:p.profileMask,rank:p.rank,status:p.status,coordinates:p.coordinates,screen:supported?[(p.coordinates[0]-BOUNDS[0])/3,1-(p.coordinates[1]-BOUNDS[0])/3]:null,rulerDigest:p.rulerDigest,evidence:p.evidence,TIds:link(p,cells)};
  });
  views[profile+'/'+lens]={rulers:result.rulers,points,electionStatus:result.electionStatus,referenceWindow:result.referenceWindow};
 }
 const st=pinned.actualReadOnlyReplayResult.state;
 assert(st?.T.throughFrame===cells.length*5*m.sampleRate&&st.L.throughFrame===h.count*30*m.sampleRate&&st.verifiedRawFrames>=st.compactThroughFrame&&st.compactThroughFrame>=st.T.throughFrame&&I(st.verifiedRawFrames)&&I(st.compactThroughFrame),'Companion time clocks mismatch');
 const identity={version:VISUAL_VERSION,ledgerOriginRoot:m.originRoot,rawOriginRoot:m.rawOriginRoot,compactOriginRoot:m.compactOriginRoot,sessionId:m.sessionId,epoch:m.epoch,sampleRate:m.sampleRate,channels:m.channels,metadataDigest:m.metadataDigest,revision:m.revision,T:{root:m.heads[5].root,count:cells.length},L:{root:h.root,count:h.count},rawRoot:st.rawRoot,rawVerifiedFrames:st.verifiedRawFrames};
 const view={identity,viewDigest:await sha(VISUAL_VERSION,'candidate-view',identity),cells,views,clocks:{rawVerifiedFrames:st.verifiedRawFrames,compactThroughFrame:st.compactThroughFrame,TThroughFrame:st.T.throughFrame,LThroughFrame:st.L.throughFrame,rawResidualFrames:st.rawResidualFrames,unknownTail:st.unknownTail,rawState:st.rawState,knownGap:st.knownGap},geometryAdmitted:false,numericAuthenticityVerified:false,authority:'actual G2/C verify and read-only T/L exact replay; local record consistency, detached research'};
 freeze(view);verifiedModels.add(view);return view;
}
export function lookupTimeToL(model,viewKey,cellId){
 assert(isVerifiedResearchView(model),'Unknown detached view candidate');
 const t=model.cells.find(x=>x.id===cellId),v=model.views[viewKey];assert(t&&v,'Wrong time/view selection');
 const p=v.points.find(x=>x.TIds.includes(cellId))??null;
 if(p)assert(t.rawOriginRoot===p.evidence.rawOriginRoot&&t.startFrame>=p.evidence.startFrame&&t.endFrame<=p.evidence.endFrame,'Foreign L/T interval');
 return {kind:'same-native-time-range-only',point:p,time:t,acousticDistance:null,coordinateTransform:null};
}
