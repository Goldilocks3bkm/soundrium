// Optional ordinal comparison against owner-declared recording-pair categories.
// No GPS, no geographic distance, no position inference, no new visit or edge.
import {validateVisits, VERSION as VISIT_VERSION} from './real-visit-store.mjs';
import {M8_RELATIONS_VERSION,M8_RELATION_LENSES} from './m8-relations.mjs';
import {CONTRADICTION_LENSES,MARGIN_VERSION} from './contradiction.mjs';
export const M8_PLACE_VERSION='soundrium.m8-declared-place-order.v1';
const H=/^[a-f0-9]{64}$/,I=Number.isSafeInteger,F=Number.isFinite,ord=(a,b)=>a<b?-1:a>b?1:0;
const sameFormat=(a,b)=>['rate','channels','format','bits'].every(k=>a[k]===b[k]);
const margin=id=>CONTRADICTION_LENSES.find(x=>x.id===id).margin;
function validRef(id,s){return s?.kind==='recorded'&&H.test(s.sourceHash)&&I(s.rate)&&s.rate>=1000&&s.rate<=192000&&s.scaleSeconds===1&&I(s.startFrame)&&s.startFrame>=0&&s.startFrame%s.rate===0&&I(s.endFrame)&&s.endFrame-s.startFrame===s.rate&&id===`${s.sourceHash}:${s.startFrame}:${s.endFrame}`&&typeof s.sourceDomain==='string'&&!!s.sourceDomain;}
function matchSpan(s,p){return s.sourceHash===p.sha&&s.rate===p.rate&&s.endFrame<=p.frames;}
const samePair=(p,a,b)=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a);
function witness(row,l){const x=row.lenses?.find(z=>z.lens===l);return x&&F(x.distance)&&x.distance>=0&&x.distance<=1+1e-12&&I(x.rank)&&x.rank>=1&&typeof x.domain==='string'&&x.domain&&typeof x.observerVersion==='string'&&x.observerVersion?{lens:l,distance:x.distance,rank:x.rank,domain:x.domain,observerVersion:x.observerVersion}:null;}
function classify(row,anchor,support,pairs,describe){
 const result={id:row.id,visible:row.visible===true,support:row.support??null,category:null,reason:null};
 const no=reason=>({...result,reason});
 const s=row.support;if(!validRef(anchor,support))return no('anchor-recorded-support-unavailable');if(!validRef(row.id,s))return no('candidate-recorded-support-unavailable');
 if(s.sourceHash===support.sourceHash)return no('same-recording-location-not-inferred');
 if(s.rate!==support.rate||s.sourceDomain!==support.sourceDomain)return no('comparison-domain-or-rate-incompatible');
 const p=pairs.find(p=>samePair(p,s.sourceHash,support.sourceHash));if(!p)return no('direct-place-declaration-missing');
 if(p.kind==='same-outing'||p.kind==='derived')return no('same-outing-or-derived-not-place-declaration');
 if(!p.independentConfirmed)return no('explicit-confirmation-missing');
 const ap=p.a===support.sourceHash?p.proofA:p.proofB,bp=p.a===s.sourceHash?p.proofA:p.proofB;
 if(!matchSpan(support,ap)||!matchSpan(s,bp))return no('declared-proof-and-exact-support-mismatch');
 if(ap.pcm===bp.pcm)return no('same-pcm-not-independent-place-declaration');
 if(p.chain!=='same'||p.processing!=='same')return no('recording-chain-or-processing-not-confirmed-comparable');
 if(!sameFormat(ap,bp))return no('recording-format-incompatible');
 let d;try{d=describe(p);}catch{return no('declaration-current-source-validation-failed');}
 const same=p.kind==='later-same-place';if(d?.state!==(same?'eligible':'different-place'))return no('declaration-current-source-validation-failed');
 const lenses=M8_RELATION_LENSES.map(l=>witness(row,l));if(lenses.some(x=>!x))return no('three-ruler-witness-unavailable');
 return {...result,category:same?'declared-same-place':'declared-different-place',reason:null,lenses,
   declaration:{a:p.a,b:p.b,kind:p.kind,chain:p.chain,processing:p.processing,independentConfirmed:p.independentConfirmed,proofA:p.proofA,proofB:p.proofB,validationState:d.state}};
}
function compare(s,d){
 const byLens=s.lenses.map((x,i)=>{const y=d.lenses[i];if(x.domain!==y.domain||x.observerVersion!==y.observerVersion)return {lens:x.lens,kind:'unknown-incompatible-observer-definition'};
 const delta=x.distance-y.distance,m=margin(x.lens),guard=1e-12*Math.max(1,Math.abs(x.distance),Math.abs(y.distance));return {lens:x.lens,domain:x.domain,observerVersion:x.observerVersion,sameDistance:x.distance,differentDistance:y.distance,sameRank:x.rank,differentRank:y.rank,delta,margin:m,
 kind:delta===0?'equal':Math.abs(delta)<=m+guard?'within-engineering-margin':delta>0?'ordinal-place-reversal-candidate':'declared-same-place-closer'};});
 const unknown=byLens.some(x=>x.kind==='unknown-incompatible-observer-definition'),reversal=!unknown&&byLens.some(x=>x.kind==='ordinal-place-reversal-candidate');return {sameId:s.id,differentId:d.id,byLens,kind:reversal?'ordinal-place-reversal-candidate':unknown?'unknown-observer-definition':'no-margin-exceeding-reversal',
  rulerDisagreement:reversal&&byLens.some(x=>x.kind==='declared-same-place-closer'),priority:Math.max(0,...byLens.filter(x=>x.kind==='ordinal-place-reversal-candidate').map(x=>x.sameRank-x.differentRank))};
}
/** Input is M8 exact common-candidate ledger + validated existing explicit pair
 * declarations, not labels inferred from GPS, name, audio or transitive chains.
 * Caller provides current asset validation (real-visit-store describeVisitPair).
 * Hidden is a presentation filter only. Limit bounded; full compared counts kept.
 */
export function compareM8PlaceFold(ledger,{pairs,describeVisitPair,limit=12}={}){
 if(!I(limit)||limit<0||limit>100||ledger?.version!==M8_RELATIONS_VERSION||!Array.isArray(ledger.commonCandidates)||ledger.commonCandidates.length>360||typeof describeVisitPair!=='function')throw TypeError('Invalid declared place comparison request');
 let valid;try{valid=validateVisits({version:VISIT_VERSION,revision:0,pairs}).pairs;}catch{return {version:M8_PLACE_VERSION,state:'visit-ledger-invalid',anchorId:ledger.anchorId,comparisons:[],excluded:[],counts:null,physicalDistance:null,threshold:null,calibrated:false};}
 const rows=ledger.commonCandidates.map(r=>classify(r,ledger.anchorId,ledger.anchorSupport,valid,describeVisitPair)).sort((a,b)=>ord(a.id,b.id));
 const excluded=[...rows.filter(r=>!r.category),...(ledger.excluded??[]).map(r=>({id:r.id,visible:r.visible,support:r.support??null,category:null,reason:'three-ruler-common-support-excluded',byLens:r.byLens}))].sort((a,b)=>ord(a.id,b.id));
 const same=rows.filter(r=>r.category==='declared-same-place'),different=rows.filter(r=>r.category==='declared-different-place');
 const counts={same:same.length,different:different.length,excluded:excluded.length,tested:0,reversals:0,visibleReversals:0,rulerDisagreements:0,noReversal:0,unknown:0,equalOrWithinMargin:0};
 const byLensCounts=Object.fromEntries(M8_RELATION_LENSES.map(l=>[l,{}]));
 const comparisons=[],order=(a,b)=>b.priority-a.priority||ord(a.sameId,b.sameId)||ord(a.differentId,b.differentId);
 for(const s of same)for(const d of different){if(s.support.sourceHash===d.support.sourceHash)continue;
  const x=compare(s,d);counts.tested++;for(const v of x.byLens){const c=byLensCounts[v.lens];c[v.kind]=(c[v.kind]??0)+1;}if(x.kind==='ordinal-place-reversal-candidate'){counts.reversals++;if(x.rulerDisagreement)counts.rulerDisagreements++;if(ledger.anchorVisible&&s.visible&&d.visible){counts.visibleReversals++;if(limit){comparisons.push(x);comparisons.sort(order);if(comparisons.length>limit)comparisons.pop();}}}
  else if(x.kind==='unknown-observer-definition')counts.unknown++;else{counts.noReversal++;if(x.byLens.every(v=>v.kind==='equal'||v.kind==='within-engineering-margin'))counts.equalOrWithinMargin++;}
 }
 return {version:M8_PLACE_VERSION,marginVersion:MARGIN_VERSION,state:!validRef(ledger.anchorId,ledger.anchorSupport)?'anchor-unavailable':!same.length||!different.length?'direct-declarations-insufficient':counts.reversals?'ordinal-reversal-candidates':'no-margin-exceeding-reversal',anchorId:ledger.anchorId,anchorSupport:ledger.anchorSupport,
  anchorVisible:ledger.anchorVisible,counts,byLensCounts,comparisons,limit,omittedVisibleReversals:counts.visibleReversals-comparisons.length,eligible:rows.filter(r=>r.category),excluded,
  relationKind:'direct owner-declared recording-pair place categories versus exact audio distance ranks; counts are interval triplets, not independent visits; no physical location truth, threshold edge or geographic distance',physicalDistance:null,threshold:null,calibrated:false};
}
