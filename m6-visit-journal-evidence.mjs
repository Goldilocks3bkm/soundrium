// The caller must supply a freshly rehashed, verified Echo result.
// Never derive a new visit from a marker, hidden-state change, or playback.
import {revisionHash,canonical} from './world-revision.mjs';
const uniq=a=>[...new Set(a)].sort();
const matching=(p,q)=>p.a===q.a&&p.b===q.b||p.a===q.b&&p.b===q.a;
function spansFor(ids,rows,sourceFrames){
 const byId=new Map(rows.map(x=>[x.id,x]));
 const spans=ids.map(id=>{const r=byId.get(id);if(!r||!Number.isSafeInteger(r.startFrame)||!Number.isSafeInteger(r.endFrame)||r.endFrame<=r.startFrame||!Number.isSafeInteger(sourceFrames?.get(r.sourceHash))||r.endFrame>sourceFrames.get(r.sourceHash)||r.id!==r.sourceHash+':'+r.startFrame+':'+r.endFrame)return null;return {id:r.id,sourceHash:r.sourceHash,startFrame:r.startFrame,endFrame:r.endFrame}});
 return spans.some(x=>!x)?null:spans;
}
export async function verifiedVisitEvidence(plan,pair,rows,visitRevision,journal,sourceFrames){
 if(!plan?.ok||plan.exposureK!==4||!plan.supported?.length||!Number.isSafeInteger(visitRevision)||visitRevision<1||plan.pair?.a!==pair.a||plan.pair?.b!==pair.b||plan.pair?.kind!==pair.kind||!pair.independentConfirmed)return [];
 const pairId=await revisionHash([pair.a,pair.b].sort()),proofId=await revisionHash(pair);
 // Never count repeated inspection as a new visit. Omitted past evidence
 // cannot be claimed to be absent; a new E is safe only prior to eviction.
 if(journal?.omitted?.count||journal?.records.some(r=>r.bundle.events.some(e=>e.kind==='E'&&e.evidence.pairId===pairId)))return [];
 const tested=plan.supported.flatMap(q=>q.testedIds),later=uniq(plan.supported.map(q=>q.id));
 if(plan.supported.some(q=>!Array.isArray(q.testedIds)||q.testedIds.length!==4||new Set(q.testedIds).size!==4||!Number.isFinite(q.threshold)||q.threshold<0||q.threshold>1||!q.matched?.length||!q.matched.every(h=>q.testedIds.includes(h.id)&&Number.isFinite(h.distance)&&h.distance>=0&&h.distance<=q.threshold)))return [];
 const ids=uniq([...later,...tested]),spans=spansFor(ids,rows,sourceFrames);if(!spans||spans.some(s=>later.includes(s.id)?s.sourceHash!==pair.b:s.sourceHash!==pair.a))return [];
 const supportToken=await revisionHash(plan.supported.map(q=>({id:q.id,testedIds:q.testedIds.slice().sort(),threshold:q.threshold,matched:q.matched.map(h=>({id:h.id,distance:h.distance})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0));
 return [{kind:'E',affectedIds:later,witnessIds:uniq([pairId,proofId,supportToken,...tested]),evidence:{spans,pairId,proofToken:proofId,supportToken,visitRevision,state:'supported',K:4}}];
}
export async function visitCorrectionEvidence(before,after,rows){
 const out=[];
 for(const pair of before.pairs){
  const next=after.pairs.find(q=>matching(q,pair))??null;
  if(next&&canonical(pair)===canonical(next))continue;
  const ids=uniq(rows.filter(r=>r.sourceHash===pair.a||r.sourceHash===pair.b).map(r=>r.id));if(!ids.length)continue;
  const beforeToken=await revisionHash(pair),afterToken=await revisionHash(next);
  out.push({kind:'F',affectedIds:ids,witnessIds:[beforeToken,afterToken],evidence:{beforeToken,afterToken,reason:next?'本人の宣言訂正':'本人の宣言取消'}});
 }
 return out;
}
