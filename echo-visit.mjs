// Read-only visit witness display. An Echo ring is evidence for one explicitly
// declared pair, not a count, duration, GPS position or estimate of maturity.
export const VERSION='soundrium.echo-visit-witness.v1';
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const nint=x=>Number.isSafeInteger(x)&&x>=0;
const proofKeys=['sha','pcm','format','bits','rate','channels','frames'];
export const sameVisitProof=(a,b)=>!!a&&!!b&&proofKeys.every(k=>a[k]===b[k])&&Object.keys(a).length===proofKeys.length&&Object.keys(b).length===proofKeys.length;
function unavailable(reason){return {version:VERSION,ok:false,reason,supported:[],unsupported:[],unresolved:[],markers:[],witnesses:[],maturity:null};}
function identity(row){return row&&sha(row.sourceHash)&&nint(row.startFrame)&&nint(row.endFrame)&&row.endFrame>row.startFrame&&row.id===row.sourceHash+':'+row.startFrame+':'+row.endFrame;}
function nodeMatch(row,node){return identity(row)&&node?.id===row.id&&node.sourceHash===row.sourceHash&&node.startFrame===row.startFrame&&node.endFrame===row.endFrame;}
function anchor(row,node){return nodeMatch(row,node)&&node.valid===true&&!node.notComparable&&!node.visualUnsupported&&[node.x,node.y,node.z].every(Number.isFinite)?{id:row.id,sourceHash:row.sourceHash,startFrame:row.startFrame,endFrame:row.endFrame,x:node.x,y:node.y,z:node.z,zone:node.zone??null}:null;}
// Compile the pair directly from verified source metadata in admission order.
// Never use nearest world position, semantic categories, hidden data guessing,
// or scores outside the fixed equal-exposure experiment.
export function deriveEchoWitness({pair,assets,assetOrder,worldNodes,describeVisitPair,observeArchive,proofVerified=false}){
 if(!proofVerified||typeof describeVisitPair!=='function'||typeof observeArchive!=='function')return unavailable('source-proof-unverified');
 if(!(assets instanceof Map)||!Array.isArray(assetOrder)||new Set(assetOrder).size!==assetOrder.length||assetOrder.some(h=>!sha(h))||!same([...assets.keys()],assetOrder))return unavailable('source-order-unverified');
 const eligible=describeVisitPair(pair,assets);if(eligible.state!=='eligible')return unavailable(eligible.reason);
 const earlierIndex=assetOrder.indexOf(pair.a),laterIndex=assetOrder.indexOf(pair.b);
 if(earlierIndex<0||laterIndex<0||earlierIndex>=laterIndex)return unavailable('取り込み順の比較支持が揃いません。本人確認の訪問順は変更しません。');
 const a=assets.get(pair.a),b=assets.get(pair.b);
 if(!Array.isArray(a.analysis?.fragments)||!Array.isArray(b.analysis?.fragments))return unavailable('source-observation-missing');
 const rows=(asset)=>asset.analysis.fragments.map(r=>({...r,sourceHash:asset.hash,numericOnly:false}));
 const earlier=rows(a),later=rows(b),all=[...earlier,...later];
 if(!all.every(identity)||new Set(all.map(q=>q.id)).size!==all.length||all.length>720)return unavailable('source-observation-identity');
 const byId=new Map(all.map(r=>[r.id,r])),nodeBy=new Map((worldNodes??[]).map(n=>[n.id,n]));
 if(nodeBy.size!==(worldNodes??[]).length)return unavailable('display-anchor-identity');
 const supported=[],unsupported=[],unresolved=[],witnesses=[],markers=new Map();
 for(const q of later){
  const result=observeArchive(q,earlier,{visitOf:r=>r.sourceHash===pair.a?'earlier':r.sourceHash===pair.b?'later':null}),support=result.visitSupport;
  if(!support?.valid||support.exposureK!==4||support.comparableVisits!==1||support.evidence?.length!==1){unresolved.push({id:q.id,reason:'固定K=4の比較可能支持が揃わない'});continue;}
  const tested=support.evidence[0].testedIds;
  if(!Array.isArray(tested)||tested.length!==4||new Set(tested).size!==4||tested.some(id=>byId.get(id)?.sourceHash!==pair.a))return unavailable('witness-identity');
  const hits=result.nearEvidence.filter(e=>tested.includes(e.id)&&e.source===pair.a&&Number.isFinite(e.distance)&&e.distance>=0&&e.distance<=result.threshold);
  if(Boolean(hits.length)!==Boolean(support.evidence[0].supported))return unavailable('witness-mismatch');
  const record={id:q.id,testedIds:tested.slice(),threshold:result.threshold,matched:hits.map(h=>({id:h.id,distance:h.distance})),visible:false};
  if(!hits.length){unsupported.push(record);continue;}
  const qAnchor=anchor(q,nodeBy.get(q.id));record.visible=!!qAnchor;
  if(qAnchor)markers.set('later:'+q.id,{...qAnchor,role:'later'});
  for(const h of hits){
   const prior=byId.get(h.id),priorAnchor=anchor(prior,nodeBy.get(h.id));
   if(priorAnchor)markers.set('earlier:'+h.id,{...priorAnchor,role:'earlier'});
   witnesses.push({earlierId:h.id,laterId:q.id,distance:h.distance,earlierVisible:!!priorAnchor,laterVisible:!!qAnchor});
  }
  supported.push(record);
 }
 return {version:VERSION,ok:true,reason:eligible.reason,pair:{a:pair.a,b:pair.b,kind:pair.kind},thresholdKind:'engineering candidate / Texture detail, Hellinger',exposureK:4,supported,unsupported,unresolved,markers:[...markers.values()],witnesses,maturity:null,independence:'not statistically verified',interpretation:'one declared pair; matching intervals are not visit counts; no chronology/location/GPS or persistent age inferred'};
}
export async function rehashVisitPair(pair,assets,inspect,{signal}={}){
 if(typeof inspect!=='function')return false;
 try{if(signal?.aborted)return false;const a=await inspect(assets.get(pair.a),{signal});if(signal?.aborted)return false;const b=await inspect(assets.get(pair.b),{signal});return !signal?.aborted&&sameVisitProof(a,pair.proofA)&&sameVisitProof(b,pair.proofB);}catch{return false;}
}
export const stillSameEchoContext=(before,after)=>before?.projectRevision===after?.projectRevision&&before?.visitRevision===after?.visitRevision&&same(before?.assetOrder,after?.assetOrder)&&before?.worldToken===after?.worldToken&&before?.displayToken===after?.displayToken&&before?.terrainToken===after?.terrainToken&&before?.appearanceVersion===after?.appearanceVersion&&before?.style===after?.style&&before?.lens===after?.lens;
// Pair evidence remains sourced from the stored rows. A separate display map
// may clip/omit hidden anchors; omission is not absence of acoustic support.
