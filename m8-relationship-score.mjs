// M8 numerical relationship path and measure. The rank ledger is supplied by
// the existing observer compiler. No graph writes, position reads, audio
// playback/synthesis, timing transforms, or inferred pairwise relationships.
export const M8_RELATIONSHIP_SCORE_VERSION='soundrium.m8-relationship-score.v1';
export const M8_SCORE_LENSES=Object.freeze(['texture-detail','shape-envelope','motion-signed']);
const F=Number.isFinite,I=Number.isSafeInteger,S=v=>typeof v==='string'&&v.length>0;
const ord=(a,b)=>a<b?-1:a>b?1:0;
const ordered=(a,b)=>a.distance-b.distance||ord(a.id,b.id);
const copy=v=>v===undefined?undefined:structuredClone(v);
const H=/^[0-9a-f]{64}$/;
const MAX_STEPS=64,TOP=3;
const exact=(a,b)=>F(a)&&F(b)&&Math.abs(a-b)<=1e-8;
const supportFields=['kind','sourceHash','startFrame','endFrame','start','end','rate','scaleSeconds','sourceDomain'];
const supportEqual=(a,b)=>!!a&&!!b&&supportFields.every(k=>a[k]===b[k]);
function supportValid(s,id){
 if(!s||!I(s.startFrame)||!I(s.endFrame)||!I(s.rate)||s.rate<1000||s.rate>192000||
   s.startFrame<0||s.endFrame-s.startFrame!==s.rate||s.startFrame%s.rate||s.scaleSeconds!==1||
   !S(s.sourceDomain)||!exact(s.start,s.startFrame/s.rate)||!exact(s.end,s.endFrame/s.rate)||!S(id))return false;
 return s.kind==='hypothetical numeric'?s.sourceHash===null:
  s.kind==='recorded'&&H.test(s.sourceHash??'')&&id===s.sourceHash+':'+s.startFrame+':'+s.endFrame;
}
const witnessAligned=(w,s)=>w===undefined||w===null||w.targetStartFrame===s.startFrame&&w.targetEndFrame===s.endFrame;
const validRelation=(r,lens,domain)=>r&&r.lens===lens&&F(r.distance)&&r.distance>=0&&I(r.rank)&&r.rank>0&&S(r.domain)&&r.domain===domain&&S(r.metric)&&S(r.units)&&S(r.observerVersion);
const fail=(reason,anchorId,targetId=null,detail=null)=>({reason,anchorId,targetId,detail});
function ledgerAt(rankAt,anchorId){
 if(typeof rankAt!=='function')return null;
 let l;try{l=rankAt(anchorId);}catch{return null;}
 if(!l||l.anchorId!==anchorId||!supportValid(l.anchorSupport,anchorId)||!Array.isArray(l.lenses)||!Array.isArray(l.commonCandidates)||!Array.isArray(l.excluded)||l.threshold!==null||l.calibrated!==false)return null;
 const descriptions=new Map(l.lenses.map(x=>[x.id,x]));
 if(descriptions.size!==M8_SCORE_LENSES.length||M8_SCORE_LENSES.some(id=>!descriptions.has(id)))return null;
 const common=new Map();
 for(const r of l.commonCandidates){
  if(!S(r?.id)||r.id===anchorId||common.has(r.id)||!supportValid(r.support,r.id)||r.support.kind!==l.anchorSupport.kind||r.support.sourceDomain!==l.anchorSupport.sourceDomain||r.support.rate!==l.anchorSupport.rate||typeof r.visible!=='boolean'||r.sourceHash!==r.support.sourceHash||!Array.isArray(r.lenses)||r.lenses.length!==3)return null;
  common.set(r.id,r);
 }
 const excluded=new Set();for(const r of l.excluded){if(!S(r?.id)||r.id===anchorId||common.has(r.id)||excluded.has(r.id))return null;excluded.add(r.id);}
 // A single common candidate set and exact ledger rows across all 3 rulers.
 // Recheck competition ranking without reranking the canonical ledger.
 const all=new Map(),tops=new Map();
 for(const lens of M8_SCORE_LENSES){
  const d=descriptions.get(lens);
  if(!Array.isArray(d.all)||d.all.length!==common.size||typeof d.anchorAvailable!=='boolean')return null;
  if(common.size&&!d.anchorAvailable)return null;
  const rows=d.all.slice().sort(ordered),ids=new Set();let prev,rank;
  for(let i=0;i<rows.length;i++){
   const r=rows[i],c=common.get(r.id),actual=c?.lenses.find(x=>x.lens===lens);
   if(!c||ids.has(r.id)||!actual||!supportEqual(r.support,c.support)||r.visible!==c.visible||r.sourceHash!==c.sourceHash||!validRelation(r,lens,d.domain)||!validRelation(actual,lens,d.domain)||r.distance!==actual.distance||r.rank!==actual.rank||r.metric!==actual.metric||r.units!==actual.units||r.observerVersion!==actual.observerVersion||!witnessAligned(r.anchorWitness,l.anchorSupport)||!witnessAligned(actual.anchorWitness,l.anchorSupport)||!witnessAligned(r.observerSupport,c.support)||!witnessAligned(actual.observerSupport,c.support))return null;
   if(i===0||r.distance!==prev)rank=i+1;prev=r.distance;if(r.rank!==rank)return null;
   ids.add(r.id);
  }
  const visible=rows.filter(r=>r.visible),chosen=visible.slice(0,TOP),cutoff=chosen.at(-1)?.distance;
  const included=cutoff===undefined?[]:visible.filter(r=>r.distance<=cutoff),ties=cutoff===undefined?[]:visible.filter(r=>r.distance===cutoff);
  all.set(lens,rows);tops.set(lens,{chosen,included,ties,cutoffDistance:cutoff??null});
 }
 const expected=common.size?'ranked':M8_SCORE_LENSES.some(id=>!descriptions.get(id).anchorAvailable)?'anchor-observer-unavailable':'no-common-candidates';
 if(l.state!==expected)return null;
 return {ledger:l,common,excluded,descriptions,all,tops};
}
function cueFor(id,support,resolve){
 if(support.kind==='hypothetical numeric')return {kind:'numeric-only',id,support:copy(support),sourceRef:null,playable:false,levelState:'unknown'};
 let r;try{r=typeof resolve==='function'?resolve(id):null;}catch{return null;}
 const n=r?.node;
 if(r?.available!==true||n?.id!==id||n.numericOnly!==false||n.sourceHash!==support.sourceHash||n.startFrame!==support.startFrame||n.endFrame!==support.endFrame||n.comparisonDomain!==support.sourceDomain||!exact(n.start,support.start)||!exact(n.end,support.end)||n.endFrame-n.startFrame!==support.rate)return null;
 const level=n.observers?.level??n.level,explicitSilent=level?.silence===true||F(n.rms)&&n.rms===0;
 const explicitSound=level?.silence===false||F(n.rms)&&n.rms>0;
 // If contradictory level metadata exists, do not label silence. Exact raw
 // support still exists and may be recovered independently.
 const levelState=explicitSilent&&!explicitSound?'observed-silence':explicitSound&&!explicitSilent?'observed-sound':'unknown';
 return {kind:levelState==='observed-silence'?'observed-silence':'recorded',id,support:copy(support),playable:true,levelState,
  sourceRef:{id,sourceHash:support.sourceHash,startFrame:support.startFrame,endFrame:support.endFrame,sourceRate:support.rate,sourceDomain:support.sourceDomain}};
}
function exactRelation(ix,row,lens){
 const c=ix.common.get(row.id);return {lens,anchorId:ix.ledger.anchorId,candidateId:row.id,distance:row.distance,rank:row.rank,domain:row.domain,metric:row.metric,units:row.units,observerVersion:row.observerVersion,
  anchorSupport:copy(ix.ledger.anchorSupport),candidateSupport:copy(c.support),observerEvidence:copy(c.lenses.find(v=>v.lens===lens)),
  relationKind:'observer rank, not threshold edge or physical distance'};
}
function ledgerWitness(ix){
 const l=ix.ledger;
 return {ledgerVersion:l.version,sourceComparisonVersion:l.sourceComparisonVersion??null,sourceContradictionVersion:l.sourceContradictionVersion??null,
  anchorId:l.anchorId,anchorSupport:copy(l.anchorSupport),anchorVisible:l.anchorVisible,state:l.state,
  commonCandidates:[...ix.common.values()].sort((a,b)=>ord(a.id,b.id)).map(copy),
  excluded:l.excluded.slice().sort((a,b)=>ord(a.id,b.id)).map(copy),
  lensDefinitions:M8_SCORE_LENSES.map(id=>{const d=ix.descriptions.get(id);return {id,domain:d.domain,anchorAvailable:d.anchorAvailable,anchorReason:d.anchorReason??null,anchorObserverSupport:copy(d.anchorObserverSupport??null)};}),
  threshold:null,calibrated:false};
}
function topWitness(ix){
 return M8_SCORE_LENSES.map(lens=>{const t=ix.tops.get(lens);return {lens,chosenIds:t.chosen.map(r=>r.id),cutoffMemberIds:t.included.map(r=>r.id),cutoffTieIds:t.ties.map(r=>r.id),cutoffDistance:t.cutoffDistance,
  tiePolicy:'exact unrounded distance ties included in cutoff evidence; three cue slots chosen by stable code-unit ID'};});
}
function classify(ix,id){
 const byLens=M8_SCORE_LENSES.map(lens=>{
  const row=ix.all.get(lens).find(r=>r.id===id);
  if(!row)return {lens,state:'unknown',reason:'not-jointly-supported'};
  if(!row.visible)return {lens,state:'unknown',reason:'hidden'};
  const top=ix.tops.get(lens).included.some(r=>r.id===id);
  return {lens,state:top?'common-cutoff':'outside-cutoff',relation:exactRelation(ix,row,lens)};
 });
 return {kind:byLens.some(r=>r.state==='unknown')?'unknown':byLens.every(r=>r.state==='common-cutoff')?'common':'disagree',byLens};
}
const rest=(slot,reason)=>({slot,kind:'rest',restKind:'unknown',reason,sourceRef:null,playable:false,levelState:'unknown',classification:{kind:'unknown',byLens:[]}});
/** One anchor and up to three ranked raw interval cues. Exact original span
 * duration is not edited. Unknown slots are metadata only; not silence,
 * samples, waveform or PCM padding. Cutoff ties are visible in the witness.
 */
export function buildM8RelationshipMeasure(anchorId,lens,{rankAt,resolve}={}){
 if(!S(anchorId)||!M8_SCORE_LENSES.includes(lens))throw TypeError('Invalid M8 measure input');
 const base={version:M8_RELATIONSHIP_SCORE_VERSION,kind:'measure',anchorId,lens,anchor:null,slots:[],topByLens:[],witness:null,status:'ok',stop:null};
 const end=(reason,targetId=null,detail=null)=>({...base,status:'stopped',stop:fail(reason,anchorId,targetId,detail)});
 const ix=ledgerAt(rankAt,anchorId);if(!ix)return end('rank-ledger-unavailable');
 base.witness=ledgerWitness(ix);base.topByLens=topWitness(ix);
 if(ix.ledger.anchorVisible!==true)return end('anchor-hidden-or-unavailable');
 base.anchor=cueFor(anchorId,ix.ledger.anchorSupport,resolve);if(!base.anchor)return end('source-unavailable',anchorId);
 if(!ix.descriptions.get(lens).anchorAvailable){base.slots=Array.from({length:TOP},(_,i)=>rest(i+1,'anchor-ruler-unavailable'));return end('anchor-ruler-unavailable',null,ix.ledger.state);}
 for(const [i,row] of ix.tops.get(lens).chosen.entries()){
  const cue=cueFor(row.id,ix.common.get(row.id).support,resolve);
  if(!cue)return end('source-unavailable',row.id,{slot:i+1,relation:exactRelation(ix,row,lens)});
  base.slots.push({slot:i+1,...cue,relation:exactRelation(ix,row,lens),classification:classify(ix,row.id)});
 }
 while(base.slots.length<TOP)base.slots.push(rest(base.slots.length+1,'no-supported-visible-rank'));
 return base;
}
/** Explicit manual path (including revisits) plus optional bounded unvisited
 * walk through the actual rank ledger. A step is an authored sequence cue,
 * not a graph edit, geometric movement, play command or proxy endpoint
 * distance. A missing expected source stops; no lower rank is substituted.
 */
export function buildM8RelationshipPath({startId,lens,manualIds=[],autoSteps=0,maxSteps=MAX_STEPS}={}, {rankAt,resolve}={}){
 if(!S(startId)||!M8_SCORE_LENSES.includes(lens)||!Array.isArray(manualIds)||manualIds.some(x=>!S(x))||
   !I(autoSteps)||autoSteps<0||autoSteps>MAX_STEPS||!I(maxSteps)||maxSteps<0||maxSteps>MAX_STEPS||manualIds.length+autoSteps>MAX_STEPS)throw TypeError('Invalid M8 path input');
 const out={version:M8_RELATIONSHIP_SCORE_VERSION,kind:'path',lens,startId,path:[],cues:[],segments:[],status:'ok',stop:null,
  selectionMeaning:'direct ranks in chosen ruler; manual revisits allowed; automatic unvisited only; no navigation or playback'};
 const stop=(reason,id,targetId=null,detail=null)=>{out.status='stopped';out.stop=fail(reason,id,targetId,detail);return out;};
 let anchor=startId,ix=ledgerAt(rankAt,anchor);
 if(!ix)return stop('rank-ledger-unavailable',anchor);
 if(ix.ledger.anchorVisible!==true)return stop('anchor-hidden-or-unavailable',anchor);
 const first=cueFor(anchor,ix.ledger.anchorSupport,resolve);if(!first)return stop('source-unavailable',anchor,anchor);
 out.path.push(anchor);out.cues.push(first);
 const visited=new Set(out.path),total=manualIds.length+autoSteps;
 // An empty explicit route remains valid even when a ruler is unavailable.
 for(let i=0;i<total;i++){
  if(i>=maxSteps)return stop('path-step-limit',anchor);
  if(i>0)ix=ledgerAt(rankAt,anchor);
  if(!ix)return stop('rank-ledger-unavailable',anchor);
  if(ix.ledger.anchorVisible!==true||!ix.descriptions.get(lens).anchorAvailable)return stop('anchor-ruler-unavailable',anchor,null,ix.ledger.state);
  // A subsequent ledger anchor must be precisely the accepted cue already
  // recorded, not a different window under a reused ID.
  if(!supportEqual(out.cues.at(-1).support,ix.ledger.anchorSupport))return stop('anchor-support-changed',anchor);
  const mode=i<manualIds.length?'manual':'auto',visible=ix.all.get(lens).filter(r=>r.visible);
  let row,decision;
  if(mode==='manual'){
   const target=manualIds[i];row=visible.find(r=>r.id===target);
   if(!row)return stop('manual-target-not-supported-visible',anchor,target,{excluded:ix.ledger.excluded.find(x=>x.id===target)?copy(ix.ledger.excluded.find(x=>x.id===target)):null});
   decision={selection:mode,requestedId:target,tiePolicy:'explicit manual selection; revisits allowed'};
  }else{
   const candidates=visible.filter(r=>!visited.has(r.id));
   if(!candidates.length)return stop('no-unvisited-supported-visible-candidate',anchor,null,{visited:[...visited],witness:ledgerWitness(ix)});
   row=candidates[0];decision={selection:mode,visited:[...visited],eligibleIds:candidates.map(r=>r.id),equalDistanceIds:candidates.filter(r=>r.distance===row.distance).map(r=>r.id),
    tiePolicy:'minimum unrounded distance among visible unvisited candidates; exact equality resolved by stable code-unit ID'};
  }
  const relation=exactRelation(ix,row,lens),cue=cueFor(row.id,ix.common.get(row.id).support,resolve);
  if(!cue)return stop('source-unavailable',anchor,row.id,{relation,decision,witness:ledgerWitness(ix)});
  out.segments.push({fromId:anchor,toId:row.id,selection:mode,relation,decision,witness:ledgerWitness(ix)});
  out.path.push(row.id);out.cues.push(cue);visited.add(row.id);anchor=row.id;
 }
 // Distinguish an explicitly completed path from a search that found no
 // successor. No background continuation or automatic teleport.
 out.stop=fail(autoSteps>0?'auto-step-limit-reached':'manual-path-complete',anchor);
 return out;
}
function sameValue(a,b){
 if(a===b)return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const ka=Object.keys(a).sort(ord),kb=Object.keys(b).sort(ord);
 return ka.length===kb.length&&ka.every((k,i)=>k===kb[i]&&sameValue(a[k],b[k]));
}
function rehydrate(w){
 if(!w||!Array.isArray(w.commonCandidates)||!Array.isArray(w.lensDefinitions)||!Array.isArray(w.excluded))return null;
 const lenses=w.lensDefinitions.map(d=>({...d,all:w.commonCandidates.map(c=>({id:c.id,support:c.support,visible:c.visible,sourceHash:c.sourceHash,...c.lenses.find(v=>v.lens===d.id)}))}));
 return {version:w.ledgerVersion,sourceComparisonVersion:w.sourceComparisonVersion,sourceContradictionVersion:w.sourceContradictionVersion,
  anchorId:w.anchorId,anchorSupport:w.anchorSupport,anchorVisible:w.anchorVisible,state:w.state,lenses,commonCandidates:w.commonCandidates,excluded:w.excluded,threshold:w.threshold,calibrated:w.calibrated};
}
function storedCueValid(cue){
 if(!cue||!supportValid(cue.support,cue.id))return false;
 const s=cue.support;
 if(s.kind==='hypothetical numeric')return cue.kind==='numeric-only'&&cue.sourceRef===null&&cue.playable===false;
 const expected={id:cue.id,sourceHash:s.sourceHash,startFrame:s.startFrame,endFrame:s.endFrame,sourceRate:s.rate,sourceDomain:s.sourceDomain};
 return ['recorded','observed-silence'].includes(cue.kind)&&cue.playable===true&&sameValue(cue.sourceRef,expected)&&
  (cue.kind==='observed-silence'?cue.levelState==='observed-silence':['observed-sound','unknown'].includes(cue.levelState));
}
/** Verify/recover an existing numeric path from its saved per-step ledger
 * witnesses, without asking rankAt or resolving any audio. Availability at
 * a prior source decision is historical metadata, not a fresh byte check. */
export function recoverM8RelationshipPath(plan){
 const invalid=reason=>({valid:false,reason,path:[],decisions:[]});
 if(plan?.version!==M8_RELATIONSHIP_SCORE_VERSION||plan.kind!=='path'||!M8_SCORE_LENSES.includes(plan.lens)||!Array.isArray(plan.path)||!Array.isArray(plan.cues)||!Array.isArray(plan.segments)||plan.path.length!==plan.cues.length||plan.segments.length!==Math.max(0,plan.path.length-1)||plan.segments.length>MAX_STEPS)return invalid('invalid-path-layout');
 if(!plan.path.length)return {valid:plan.segments.length===0&&plan.status==='stopped',reason:'no-confirmed-cue',path:[],decisions:[],stop:copy(plan.stop)};
 if(plan.path[0]!==plan.startId||plan.cues.some((c,i)=>!storedCueValid(c)||c.id!==plan.path[i]))return invalid('invalid-cue-support');
 const path=[plan.startId],visited=new Set(path),decisions=[];
 for(const [i,s] of plan.segments.entries()){
  const anchor=path.at(-1),id=s.toId;
  if(s.fromId!==anchor||plan.path[i+1]!==id)return invalid('broken-path-order');
  let ix;try{ix=ledgerAt(()=>rehydrate(s.witness),anchor);}catch{return invalid('invalid-step-witness');}
  if(!ix||!supportEqual(ix.ledger.anchorSupport,plan.cues[i].support)||!supportEqual(ix.common.get(id)?.support,plan.cues[i+1].support))return invalid('step-support-mismatch');
  const visible=ix.all.get(plan.lens).filter(r=>r.visible),row=visible.find(r=>r.id===id);
  if(!row||!sameValue(s.relation,exactRelation(ix,row,plan.lens)))return invalid('step-relation-mismatch');
  let decision;
  if(s.selection==='manual')decision={selection:'manual',requestedId:id,tiePolicy:'explicit manual selection; revisits allowed'};
  else if(s.selection==='auto'){
   const candidates=visible.filter(r=>!visited.has(r.id));if(candidates[0]?.id!==id)return invalid('automatic-choice-mismatch');
   decision={selection:'auto',visited:[...visited],eligibleIds:candidates.map(r=>r.id),equalDistanceIds:candidates.filter(r=>r.distance===row.distance).map(r=>r.id),
    tiePolicy:'minimum unrounded distance among visible unvisited candidates; exact equality resolved by stable code-unit ID'};
  }else return invalid('unknown-step-selection');
  if(!sameValue(s.decision,decision))return invalid('decision-witness-mismatch');
  decisions.push(decision);path.push(id);visited.add(id);
 }
 if(plan.stop?.anchorId!==path.at(-1)||!S(plan.stop?.reason))return invalid('invalid-stop-record');
 if(plan.stop.reason==='no-unvisited-supported-visible-candidate'){
  let ix;try{ix=ledgerAt(()=>rehydrate(plan.stop.detail?.witness),path.at(-1));}catch{return invalid('invalid-stop-witness');}
  if(!ix||ix.all.get(plan.lens).some(r=>r.visible&&!visited.has(r.id)))return invalid('stopping-witness-mismatch');
 }
 return {valid:true,reason:null,path,decisions,stop:copy(plan.stop),sourceAvailability:'historical metadata only; resolve raw source again before any playback'};
}
