// Read-only microscope. Inspect a verified selected support, not a new world
// or a full-corpus subsecond graph. All original source offsets remain exact.
import {analyzeLongMultiscaleRange,multiscaleDistance} from '../multiscale-analysis.mjs';
import {verifyWorldRevisionPacket} from './world-revision-contract.mjs';
import {pageDigest} from '../m11-live-v4/m11-g2-long-research/paged-source.mjs';
import {checkAbort} from '../long-source-io.mjs';
export const MICROSCOPE_VERSION='soundrium.m12.microscope.v1';
const need=(v,m)=>{if(!v)throw Error(m)};
export async function inspectObservedSupport(api,{revisionHash,id,signal,onProgress}={}){
 const packet=await api.readCurrentWorld();need(packet?.revisionHash===revisionHash&&await verifyWorldRevisionPacket(packet),'世界版が変わりました。');
 const s=packet.support.find(x=>x.id===id&&x.state==='observed');need(s&&[1,5,30].includes(s.scaleSeconds),'確定済み観測地点を選んでください。');
 const proof=packet.sourceEvidence.find(x=>x.sourceHash===s.sourceHash),{raw,source}=await api.verifiedOriginalForSupplement(s.sourceHash,{signal});need(proof&&source.evidenceRoot===proof.evidenceRoot&&source.header.sampleRate===s.rate&&source.header.frameCount===proof.frames,'原音観測根拠が変わりました。');
 const r=await analyzeLongMultiscaleRange(raw,{range:{startFrame:s.startFrame,endFrame:s.endFrame},expectedHash:s.sourceHash,signal,onProgress});
 const body={version:MICROSCOPE_VERSION,worldRevision:revisionHash,ownerId:id,sourceHash:s.sourceHash,dEvidenceRoot:proof.evidenceRoot,range:{startFrame:s.startFrame,endFrame:s.endFrame,rate:s.rate,selectedScaleSeconds:s.scaleSeconds},measurements:[50,250].map(ms=>{
  const q=r.scales[ms],rows=q.observations;need(rows.every(x=>x.sourceHash===s.sourceHash&&x.startFrame>=s.startFrame&&x.endFrame<=s.endFrame),'顕微観測の支持範囲不一致');
  return {scaleMs:ms,count:rows.length,validCount:rows.filter(x=>x.valid).length,rows,adjacent:rows.slice(1).map((x,i)=>({a:rows[i].id,b:x.id,texture:multiscaleDistance(rows[i],x,'texture-detail'),shape:multiscaleDistance(rows[i],x,'shape-envelope'),motion:multiscaleDistance(rows[i],x,'motion-tv')}))};
 }),canonicalDUnchanged:true,globalSubsecondGraph:false,notComputedOutsideSelectedSpan:true};
 checkAbort(signal);need((await api.readCurrentWorld())?.revisionHash===revisionHash,'世界版が変わりました。');
 return {...body,receipt:await pageDigest(body)};
}

// Independent, source-aligned fringe microscope: a known nonempty subsecond
// source or the actual final fractional second, never a D/world owner.
export async function inspectFringeSupport(api,{revisionHash,sourceHash,signal,onProgress}={}){
 const packet=await api.readCurrentWorld();need(packet?.revisionHash===revisionHash&&await verifyWorldRevisionPacket(packet),'世界版が変わりました。');
 const proof=packet.sourceEvidence.find(x=>x.sourceHash===sourceHash),c=packet.coverage.find(x=>x.sourceHash===sourceHash);
 need(proof&&c,'短時間原音がありません。');const rate=proof.rate,endFrame=proof.frames,startFrame=Math.floor(endFrame/rate)*rate;
 need(endFrame>startFrame&&c.knownFringeFrames===endFrame-startFrame&&c.knownSpans.length===1&&c.knownSpans[0].start===0&&c.knownSpans[0].end===endFrame,'確認できる短い末尾がありません。');
 const {raw,source}=await api.verifiedOriginalForSupplement(sourceHash,{signal});need(source.evidenceRoot===proof.evidenceRoot&&source.header.sampleRate===rate&&source.header.frameCount===endFrame,'原音観測根拠が変わりました。');
 const r=await analyzeLongMultiscaleRange(raw,{range:{startFrame,endFrame},expectedHash:sourceHash,signal,onProgress});
 const measurements=[50,250].map(ms=>{
  const rows=r.scales[ms].observations;need(rows.every(x=>x.sourceHash===sourceHash&&x.startFrame>=startFrame&&x.endFrame<=endFrame),'顕微観測の支持範囲不一致');
  return {scaleMs:ms,count:rows.length,validCount:rows.filter(x=>x.valid).length,rows,adjacent:rows.slice(1).map((x,i)=>({a:rows[i].id,b:x.id,texture:multiscaleDistance(rows[i],x,'texture-detail'),shape:multiscaleDistance(rows[i],x,'shape-envelope'),motion:multiscaleDistance(rows[i],x,'motion-tv')}))};
 });
 const residual=r.residual50;need(!residual||(residual.levelOnly&&residual.comparisonDomain===null&&residual.texture===null&&residual.shape===null&&residual.motion===null&&residual.sourceHash===sourceHash&&residual.startFrame>=startFrame&&residual.endFrame===endFrame),'短時間Level支持不一致');
 const body={version:'soundrium.m12.fringe-microscope.v1',worldRevision:revisionHash,ownerId:null,sourceHash,dEvidenceRoot:proof.evidenceRoot,range:{startFrame,endFrame,rate,selectedScaleSeconds:null},measurements,residual50:residual,residual50Status:r.residual50Status,canonicalDUnchanged:true,globalSubsecondGraph:false,notComputedOutsideSelectedSpan:true};
 checkAbort(signal);need((await api.catalog()).head===revisionHash,'世界版が変わりました。');return {...body,receipt:await pageDigest(body)};
}

// Audition a selected specimen, not synthesized sound. Derive complete
// physical support/Level residual from confirmed source frame counts, verify
// current parent/fringe and exact row ID, then copy only original PCM bytes.
export async function selectedGrainOriginal(api,{revisionHash,sourceHash,ownerId=null,id,scaleMs,startFrame,endFrame,signal}={}){
 const packet=await api.readCurrentWorld();need(packet?.revisionHash===revisionHash&&await verifyWorldRevisionPacket(packet),'世界版が変わりました。');
 const proof=packet.sourceEvidence.find(x=>x.sourceHash===sourceHash);need(proof,'原音根拠がありません。');const rate=proof.rate;
 let a,b;if(ownerId!==null){const s=packet.support.find(x=>x.id===ownerId&&x.sourceHash===sourceHash&&x.state==='observed');need(s,'観測地点が変わりました。');a=s.startFrame;b=s.endFrame;}
 else{const c=packet.coverage.find(x=>x.sourceHash===sourceHash);a=Math.floor(proof.frames/rate)*rate;b=proof.frames;need(c?.knownFringeFrames===b-a&&b>a&&c.knownSpans.length===1&&c.knownSpans[0].start===0&&c.knownSpans[0].end===b,'短時間原音の範囲が変わりました。');}
 need(Number.isSafeInteger(startFrame)&&Number.isSafeInteger(endFrame)&&startFrame>=a&&endFrame<=b&&endFrame>startFrame,'粒の原音範囲が変わりました。');
 if(scaleMs===null){const n=Math.floor(proof.frames*1000/(rate*50)),tail=Math.floor(n*rate*50/1000);need(startFrame===tail&&endFrame===proof.frames&&id===sourceHash+':level-span:'+startFrame+':'+endFrame,'Level端数支持が一致しません。');}
 else{need([50,250].includes(scaleMs),'粒の尺度がありません。');const k=Math.ceil(startFrame*1000/(rate*scaleMs)),n=Math.floor(proof.frames*1000/(rate*scaleMs));need(k<n&&startFrame===Math.floor(k*rate*scaleMs/1000)&&endFrame===Math.floor((k+1)*rate*scaleMs/1000)&&id===sourceHash+':'+scaleMs+'ms:'+startFrame+':'+endFrame,'完全な短時間窓と一致しません。');}
 const {raw,source}=await api.verifiedOriginalForSupplement(sourceHash,{signal});need(source.evidenceRoot===proof.evidenceRoot&&source.header.frameCount===proof.frames&&source.header.sampleRate===rate,'原音根拠が変わりました。');
 const {exactKnownSpanWav}=await import('./original-span.mjs'),{assertSourceCurrent}=await import('../m11-live-v4/raw-reader.mjs');
 const blob=await exactKnownSpanWav(raw,source.header,{startFrame,endFrame,rate},{signal});await assertSourceCurrent(raw);checkAbort(signal);need((await api.catalog()).head===revisionHash,'世界版が変わりました。');
 return {worldRevision:revisionHash,sourceHash,ownerId,grainId:id,scaleMs,startFrame,endFrame,rate,blob};
}
