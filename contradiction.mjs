// M3.4: observer-specific order reversals. Numeric/read-only; no geometry,
// new graph edges, audio access, persistence or pairwise near/far inference.
import { COMPARISON_VERSION, COMPARISON_LENSES, compareNeighborhood } from './comparison-lenses.mjs';
import { measurementDefinition } from './measurement-contract.mjs';
import { structureVector as defaultStructureVector } from './observer-structure.mjs';

export const CONTRADICTION_VERSION='soundrium.triplet-disagreement.v1';
export const MARGIN_VERSION='soundrium.triplet-engineering-margin.v1';
const F=Number.isFinite, I=Number.isSafeInteger, sum=a=>a.reduce((s,x)=>s+x,0);
const ord=(a,b)=>a<b?-1:a>b?1:0;
const dims={'texture-coarse':8,'texture-detail':32};
const labels=[
 {id:'texture-coarse',label:'粗い音色（8帯域）',metric:'Hellinger',units:'Hellinger',range:'0…1'},
 {id:'texture-detail',label:'細かな音色（32帯域）',metric:'Hellinger',units:'Hellinger',range:'0…1'},
 ...COMPARISON_LENSES];
/** Engineering guard values chosen before any candidate distances are examined.
 * They are intentionally observer-specific and are not perceptual/JND or error
 * calibration. They do NOT create a near/far relation. */
const margins=Object.freeze({
 'texture-coarse':.01,'texture-detail':.01,'level-rms':.005,
 'shape-envelope':.02,'motion-signed':.015,'morphology-hpr':.02,
 'rhythm-acf':.03,'recurrence-rate':.025,'recurrence-rqa3':.025,'prediction-errors':.02
});
export const CONTRADICTION_LENSES=Object.freeze(labels.map(m=>Object.freeze({
 ...m,margin:margins[m.id],marginVersion:MARGIN_VERSION,
 marginKind:'provisional engineering difference guard; not a similarity threshold or calibrated tolerance',
 scaleSeconds:1
})));
const meta=id=>CONTRADICTION_LENSES.find(x=>x.id===id);
const stateNote='Exact same-target triplet distance order reversal, provisional margins. Not a claim of contradiction about reality, pair near/far, perception or acoustic source identity.';

function canonicalSupport(f){
 const n=f?.endFrame-f?.startFrame;
 if(!f||typeof f.id!=='string'||!f.id||typeof f.comparisonDomain!=='string'||!f.comparisonDomain||
 !I(n)||n<1000||n>192000||!I(f.startFrame)||f.startFrame<0||!I(f.endFrame)||f.startFrame%n!==0||
 !F(f.start)||!F(f.end)||Math.abs(f.start-f.startFrame/n)>1e-8||Math.abs(f.end-f.endFrame/n)>1e-8||
 f.gapWithin||f.partial||f.missing||f.deviceMuted||f.shortOnly||f.scaleMs!=null)return null;
 const hypothetical=f.numericOnly===true;
 if(!hypothetical){
  if(typeof f.sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(f.sourceHash)||f.id!==f.sourceHash+':'+f.startFrame+':'+f.endFrame)return null;
  if(f.comparisonDomain!==measurementDefinition(n).comparisonDomain)return null;
 }
 return {kind:hypothetical?'hypothetical numeric':'recorded',sourceHash:hypothetical?null:f.sourceHash,
  startFrame:f.startFrame,endFrame:f.endFrame,start:f.start,end:f.end,rate:n,scaleSeconds:1,sourceDomain:f.comparisonDomain};
}
function supportReason(f,s){
 return !f?'missing target':!s?'complete canonical one-second target, original identity or measurement definition unavailable':null;
}
function textureVector(f,s,lens){
 const k=lens==='texture-coarse'?'coarse':'detail';
 const bad=reason=>({valid:false,reason});
 if(!s)return bad('canonical one-second target unavailable');
 if(f.valid!==true)return bad('observed texture unavailable');
 // The current texture engine uses nested coarse/detail. Require both and
 // reject inconsistent nesting instead of silently normalizing arbitrary data.
 const probability=(v,n)=>{
  if(!(Array.isArray(v)||ArrayBuffer.isView(v))||v.length!==n)return null;
  const a=Array.from(v);
  if(!a.every(x=>F(x)&&x>=0)||Math.abs(sum(a)-1)>1e-6)return null;return a;
 };
 const coarse=probability(f.coarse,8),detail=probability(f.detail,32);
 if(!coarse||!detail||coarse.some((x,i)=>Math.abs(x-sum(detail.slice(i*4,i*4+4)))>1e-6))return bad('invalid nested texture distribution');
 if(s.kind==='recorded'){
  const d=measurementDefinition(s.rate),q=f.support;
  if(q?.frameCount!==d.frameCount||q.windowFrames!==d.windowFrames||q.hopFrames!==d.hopFrames)return bad('texture frame support does not match measurement definition');
 }
 // Exact same max-scaled normalization as world-field.mjs before Hellinger.
 const p=k==='coarse'?coarse:detail,m=Math.max(...p),v=p.map(x=>x/m),total=sum(v);
 return {valid:true,reason:null,values:v.map(x=>Math.sqrt(x/total)),
  observerVersion:'m0.source-rate.erb32-nested8.v1',domain:JSON.stringify([CONTRADICTION_VERSION,lens,s.kind,s.sourceDomain,s.rate,1,dims[lens]])};
}
function evalTexture(records,anchorId,supports,lens){
 const a=records.find(r=>r.id===anchorId),av=textureVector(a,supports.get(anchorId),lens);
 const all=new Map(),excluded=new Map();
 for(const b of records){
  if(b.id===anchorId)continue;
  const bv=textureVector(b,supports.get(b.id),lens);
  if(!av.valid||!bv.valid||av.domain!==bv.domain){
   excluded.set(b.id,!av.valid?'anchor: '+av.reason:!bv.valid?bv.reason:'incompatible comparison definitions');continue;
  }
  const distance=Math.sqrt(av.values.reduce((s,x,i)=>s+(x-bv.values[i])**2,0)/2);
  if(!F(distance)){excluded.set(b.id,'nonfinite distance');continue;}
  all.set(b.id,{distance,domain:av.domain,metric:'Hellinger',units:'Hellinger',observerVersion:av.observerVersion});
 }
 return {anchorAvailable:av.valid,reason:av.reason,domain:av.domain??null,all,excluded};
}
function structuralWitness(f,s,lens,ledger){
 const key=lens==='rhythm-acf'?'rhythm':lens==='prediction-errors'?'predictability':lens.startsWith('recurrence-')?'recurrence':null;
 if(!key)return {targetStartFrame:s.startFrame,targetEndFrame:s.endFrame};
 const o=f.structure?.[key],supp=o?.support;
 if(!o?.valid||!supp||supp.domain!==s.sourceDomain||(s.sourceHash!==null&&supp.source!==s.sourceHash))return null;
 if(key==='predictability'){
  const n=supp.historyCount;
  if(supp.targetSeconds!==1||supp.targetStartFrame!==s.startFrame||supp.cutoffFrame!==s.startFrame||!I(n)||n<5||n>20||
   s.startFrame<n*s.rate||s.sourceHash===null)return null;
  // The compared target is the same one second; the previous contiguous
  // history is an additional measurement support, not extra candidate spans.
  const historyIds=[];
  for(let i=n;i>=1;i--){
   const st=s.startFrame-i*s.rate,id=s.sourceHash+':'+st+':'+(st+s.rate);
   const prior=ledger.get(id),ps=canonicalSupport(prior),next=i===1?f:ledger.get(s.sourceHash+':'+(st+s.rate)+':'+(st+2*s.rate));
   if(!ps||ps.sourceDomain!==s.sourceDomain||!textureVector(prior,ps,'texture-detail').valid||prior.gapAfter||next?.gapBefore)return null;
   historyIds.push(id);
  }
  return {targetStartFrame:s.startFrame,targetEndFrame:s.endFrame,historyStartFrame:s.startFrame-n*s.rate,historyEndFrame:s.startFrame,historyIds};
 }
 if(supp.scaleSeconds!==1||supp.actualStartFrame!==s.startFrame||!I(supp.actualEndFrame)||supp.actualEndFrame<=s.startFrame||supp.actualEndFrame>s.endFrame)return null;
 if(key==='rhythm'&&supp.actualEndFrame!==s.endFrame)return null;
 if(key==='recurrence'&&o.observer!=='recurrence-local')return null;
 return {targetStartFrame:s.startFrame,targetEndFrame:s.endFrame,actualStartFrame:supp.actualStartFrame,actualEndFrame:supp.actualEndFrame};
}
function evalIndependent(records,anchorId,supports,lens,structureVector,ledger){
 const r=compareNeighborhood(records,anchorId,lens,{limit:0,structureVector});
 const all=new Map(),excluded=new Map(r.excluded.map(x=>[x.id,x.reason]));
 const same=(e,s)=>e?.startFrame===s.startFrame&&e?.endFrame===s.endFrame&&e?.rate===s.rate&&
  (s.sourceHash===null||e?.sourceHash===s.sourceHash);
 const anchorWitness=structuralWitness(ledger.get(anchorId),supports.get(anchorId),lens,ledger);
 for(const x of r.all){
  const witness=structuralWitness(ledger.get(x.id),supports.get(x.id),lens,ledger);
  if(!anchorWitness||!witness){excluded.set(x.id,'observer support differs from target or its causal history is unavailable');continue;}
  if(!F(x.distance)||x.distance<0||!same(x.evidence?.anchor,supports.get(anchorId))||!same(x.evidence?.candidate,supports.get(x.id))){
   excluded.set(x.id,'distance witness not aligned to canonical target support');continue;
  }
  all.set(x.id,{distance:x.distance,domain:r.domain,metric:r.metric,units:r.units,observerVersion:x.evidence?.observerVersion,anchorWitness,observerSupport:witness});
 }
 return {anchorAvailable:r.anchorAvailable&&!!anchorWitness,reason:r.reason??(anchorWitness?null:'observer support differs from target or its causal history is unavailable'),domain:r.domain,anchorWitness,all,excluded};
}
function rankCommon(rows,j){
 const order=rows.slice().sort((a,b)=>a.lenses[j].distance-b.lenses[j].distance||ord(a.id,b.id));
 let last,rank=0;
 for(let i=0;i<order.length;i++){const x=order[i].lenses[j];if(i===0||x.distance!==last)rank=i+1;last=x.distance;x.rank=rank;}
}
function robustMargin(a,b,margin){
 const numericGuard=1e-12*Math.max(1,Math.abs(a),Math.abs(b));
 return {delta:a-b,margin,numericGuard,qualifies:Math.abs(a-b)>margin+numericGuard};
}
function compareTriplet(a,b,lenses){
 const c=lenses.map((m,j)=>({...robustMargin(a.lenses[j].distance,b.lenses[j].distance,m.margin),
   lens:m.id,units:m.units,metric:m.metric,domain:a.lenses[j].domain,observerVersion:a.lenses[j].observerVersion,
   anchorToA:a.lenses[j].distance,anchorToB:b.lenses[j].distance,rankA:a.lenses[j].rank,rankB:b.lenses[j].rank}));
 if(c.some(x=>x.delta===0))return {kind:'tie'};
 if(c.some(x=>!x.qualifies))return {kind:'within-margin'};
 if(Math.sign(c[0].delta)===Math.sign(c[1].delta))return {kind:'same-order'};
 for(const x of c)x.preferredId=x.delta<0?a.id:b.id;
 return {kind:'provisional-order-reversal',comparisons:c,priority:Math.min(...c.map(x=>Math.abs(x.rankA-x.rankB)))};
}
const pairOrder=(a,b)=>b.priority-a.priority||ord(a.aId,b.aId)||ord(a.bId,b.bId);
function insertBest(best,x,limit){
 if(!limit)return;
 // Bounded list; compare priorities using ordinal ranks only, not cross-observer
 // distance magnitudes. Counts below are still exact over the entire set.
 if(best.length===limit&&pairOrder(best.at(-1),x)<=0)return;
 let i=0;while(i<best.length&&pairOrder(best[i],x)<=0)i++;best.splice(i,0,x);if(best.length>limit)best.pop();
}
/** Compare selected anchor X and all unordered A/B in the *same* set of
 * canonical 1s targets jointly measurable under both named lenses.
 * `hiddenSourceHashes` affects presentation only, never the candidate set,
 * distances, ranks or full counts. It does not treat "hidden" as "far".
 * Candidate order and visible triplet limit do not change full pair counts.
 * Caller may supply precomputed structureComparisonRecords; no media I/O.
 */
export function compareObserverContradictions(fragments,anchorId,{lensA='texture-detail',lensB='shape-envelope',
  candidateIds=null,hiddenSourceHashes=[],limit=12,structureVector=defaultStructureVector,includeTriplets=true}={}){
 if(!Array.isArray(fragments)||!I(limit)||limit<0||limit>100||typeof anchorId!=='string'||typeof includeTriplets!=='boolean')throw TypeError('Invalid disagreement request');
 const lenses=[meta(lensA),meta(lensB)];
 if(!lenses.every(Boolean)||lensA===lensB)throw RangeError('Choose two distinct known comparison rulers');
 const map=new Map();for(const x of fragments){
  if(!x||typeof x.id!=='string'||!x.id||map.has(x.id))throw TypeError('Nonunique or missing observation identity');map.set(x.id,x);
 }
 const hidden=new Set(hiddenSourceHashes),a=map.get(anchorId),anchorSupport=canonicalSupport(a);
 const requested=candidateIds===null?[...map.keys()].filter(id=>id!==anchorId):candidateIds;
 if(!Array.isArray(requested)||requested.some(id=>typeof id!=='string'||id===anchorId)||new Set(requested).size!==requested.length)throw TypeError('Invalid common candidate identity set');
 const requestedIds=requested.slice().sort(ord);
 const supports=new Map([[anchorId,anchorSupport]]);
 for(const id of requestedIds)supports.set(id,canonicalSupport(map.get(id)));
 const records=[a,...requestedIds.map(id=>map.get(id))].filter(x=>x&&supports.get(x.id));
 const evaluated=lenses.map(m=>anchorSupport?(dims[m.id]?evalTexture(records,anchorId,supports,m.id):evalIndependent(records,anchorId,supports,m.id,structureVector,map)):
 {anchorAvailable:false,reason:supportReason(a,anchorSupport),domain:null,all:new Map(),excluded:new Map()});
 const common=[],excluded=[],anchorVisible=!!a&&!hidden.has(anchorSupport?.sourceHash??a.sourceHash);
 const witnesses=evaluated.map((e,j)=>({...lenses[j],anchorAvailable:e.anchorAvailable,anchorReason:e.reason??null,domain:e.domain,anchorObserverSupport:e.anchorWitness??null}));
 for(const id of requestedIds){
  const row=map.get(id),sup=supports.get(id),visible=!!row&&!hidden.has(sup?.sourceHash??row.sourceHash),supportError=supportReason(row,sup);
  const values=evaluated.map((e,j)=>{
   const x=e.all.get(id);
   return x?{lens:lenses[j].id,...x}:{lens:lenses[j].id,distance:null,reason:supportError??e.excluded.get(id)??e.reason??'unsupported or incomparable'};
  });
  if(supportError||values.some(x=>x.distance===null)){excluded.push({id,visible,support:sup,reason:supportError,byLens:values});continue;}
  common.push({id,visible,support:sup,sourceHash:sup.sourceHash,lenses:values});
 }
 rankCommon(common,0);rankCommon(common,1);
 const counts={tested:0,reversals:0,visibleReversals:0,ties:0,withinMargin:0,sameOrder:0};
 const triplets=[];
 if(includeTriplets)for(let i=0;i<common.length;i++)for(let j=i+1;j<common.length;j++){
  const aa=common[i],bb=common[j],r=compareTriplet(aa,bb,lenses);counts.tested++;
  if(r.kind==='tie')counts.ties++;
  else if(r.kind==='within-margin')counts.withinMargin++;
  else if(r.kind==='same-order')counts.sameOrder++;
  else{
   counts.reversals++;
   if(anchorVisible&&aa.visible&&bb.visible){counts.visibleReversals++;insertBest(triplets,{anchorId,aId:aa.id,bId:bb.id,a:aa,b:bb,comparisons:r.comparisons,
     priority:r.priority,kind:r.kind,pairNearFar:'not-inferred'},limit);}
  }
 }
 const state=!a?'anchor-missing':!anchorSupport?'anchor-support-unavailable':witnesses.some(x=>!x.anchorAvailable)?'anchor-observer-unavailable':
  !includeTriplets?'rankings-only':common.length<2?'insufficient-common-candidates':counts.reversals?'reversal-candidates':'no-margin-exceeding-reversal';
 return {version:CONTRADICTION_VERSION,marginVersion:MARGIN_VERSION,sourceComparisonVersion:COMPARISON_VERSION,
  anchorId,anchorSupport,anchorVisible,state,lenses:witnesses,candidateCounts:{requested:requestedIds.length,jointlySupported:common.length,
   visibleJointlySupported:common.filter(x=>x.visible).length,excluded:excluded.length},
  counts:includeTriplets?counts:null,commonCandidates:common,excluded,triplets,limit,calibrated:false,threshold:null,
  pairNearFar:'not-tested; requires separately calibrated pair boundaries',relationKind:stateNote};
}
