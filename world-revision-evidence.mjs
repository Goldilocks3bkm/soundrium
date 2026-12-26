// Build evidence from durable, full-ledger observations, never camera or view state.
import {revisionHash} from './world-revision.mjs';
const plain=x=>JSON.parse(JSON.stringify(x));
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
const span=r=>({id:r.id,sourceHash:r.sourceHash,startFrame:r.startFrame,endFrame:r.endFrame});
const validSpan=r=>typeof r?.id==='string'&&typeof r?.sourceHash==='string'&&Number.isSafeInteger(r?.startFrame)&&Number.isSafeInteger(r?.endFrame)&&r.endFrame>r.startFrame;
const distinct=a=>[...new Set(a)].sort();
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const observationRows=rows=>rows.map(({sourceName,...r})=>r).sort(byId);
export async function worldObservationToken({rows,grains,calibration}){return revisionHash(plain({rows:observationRows(rows),grains:observationRows(grains),calibration}));}
export async function worldRevisionTokens({world,rows,grains,calibration,implementationToken,appearance}){
 const observationToken=await worldObservationToken({rows,grains,calibration});
 const nodes=world.nodes.map(n=>({id:n.id,sourceHash:n.sourceHash,startFrame:n.startFrame,endFrame:n.endFrame,x:n.x??null,y:n.y??null,z:n.z??null,zone:n.zone??null,sceneIntent:n.sceneIntent??null})).sort(byId);
 const edges=(world.allEdges??world.edges).map(e=>({a:[e.a,e.b].sort()[0],b:[e.a,e.b].sort()[1],d:e.d})).sort((a,b)=>cmp(a.a,b.a)||cmp(a.b,b.b));
 return {observationToken,intentToken:await revisionHash(plain({implementationToken,appearance,nodes,edges}))};
}
function components(old){
 const roots=new Map(old.nodes.filter(n=>n.valid&&!n.notComparable).map(n=>[n.id,n.id]));
 function find(x){while(roots.has(x)&&roots.get(x)!==x)x=roots.get(x);return roots.get(x)}
 for(const e of old.allEdges??old.edges){const a=find(e.a),b=find(e.b);if(a&&b&&a!==b)roots.set(a,b)}
 return find;
}
export async function deriveAppendEvidence({beforeWorld,afterWorld,newRows,newGrains,macroLedger,beforeCalibration,afterCalibration}){
 const evidence=[],spans=[...newRows,...newGrains].filter(validSpan).map(span).sort(byId);
 if(spans.length){const ids=spans.map(x=>x.id);evidence.push({kind:'A',affectedIds:ids,witnessIds:ids,evidence:{spans}});}
 const older=new Map(beforeWorld.nodes.map(n=>[n.id,n])),newIds=new Set(newRows.map(n=>n.id)),find=components(beforeWorld);
 const next=new Map(afterWorld.nodes.map(n=>[n.id,n])),links=new Map();
 for(const e of afterWorld.allEdges??afterWorld.edges){
  const a=newIds.has(e.a)?e.a:newIds.has(e.b)?e.b:null,b=a===e.a?e.b:e.a;
  if(!a||!older.has(b)||!validSpan(next.get(a))||!validSpan(older.get(b))||!find(b))continue;
  const domain=next.get(a).comparisonDomain;
  if(!domain||domain!==older.get(b).comparisonDomain)continue;
  const c=afterCalibration[domain]?.detail,p=beforeCalibration[domain]?.detail;
  // A changing ruler is not evidence of a newly discovered bridge.
  if(!c||!p||!Number.isFinite(c.threshold)||!Number.isFinite(e.d)||e.d>c.threshold||await revisionHash(plain(c))!==await revisionHash(plain(p)))continue;
  const key=a,root=find(b),entries=links.get(key)??new Map();
  const thresholdVersion=c.version+':'+await revisionHash(plain(c));
  const edge={id:await revisionHash({a:[a,b].sort(),domain,thresholdVersion}),a,b,state:'confirmed-near',comparisonDomain:domain,scale:1000,thresholdVersion};
  const prior=entries.get(root);if(!prior||edge.id<prior.id)entries.set(root,edge);
  links.set(key,entries);
 }
 for(const [id,group] of links){if(group.size<2)continue;const edges=[...group.values()],ids=distinct(edges.flatMap(e=>[e.a,e.b]));evidence.push({kind:'B',affectedIds:ids,witnessIds:edges.map(e=>e.id),evidence:{spans:ids.map(i=>span(next.get(i))),edges}});}
 // Explicit changes to an existing ruler (not first calibration).
 for(const domain of Object.keys(beforeCalibration).sort())for(const lens of ['coarse','detail']){
  const old=beforeCalibration[domain]?.[lens],current=afterCalibration[domain]?.[lens];
  if(!old||!current)continue;
  const fromToken=await revisionHash(plain(old)),toToken=await revisionHash(plain(current));
  if(fromToken!==toToken)evidence.push({kind:'G',affectedIds:[],witnessIds:[fromToken,toToken],evidence:{scope:'calibration',comparisonDomain:domain,lens,fromToken,toToken}});
 }
 // Confirmed-far is deliberately not manufactured from absent graph edges.
 for(const w of macroLedger.windows){
  if(w.scaleSeconds!==30||w.numericOnly||!w.support.memberIds.some(id=>newIds.has(id))||!w.support.extentKnown)continue;
  const members=w.support.memberIds.map(id=>next.get(id));if(members.length!==30||members.some((r,i)=>!validSpan(r)||r.sourceHash!==w.sourceHash||(i>0&&members[i-1].endFrame!==r.startFrame)))continue;
  if(members[0].startFrame!==w.startFrame||members.at(-1).endFrame!==w.endFrame)continue;
  const ids=members.map(n=>n.id),supportMaskToken=await revisionHash(plain(w.support));
  for(const [metric,value,obs] of [['DET',w.structure.recurrence.DET,w.structure.recurrence],['LAM',w.structure.recurrence.LAM,w.structure.recurrence],['contrast',w.shape.contrast,w.shape],['temporalSpread',w.shape.temporalSpread,w.shape]]){
   if(obs?.valid!==true||!Number.isFinite(value)||value<0||value>1)continue;
   // Each metric has a distinct witness ID while retaining the original window.
   evidence.push({kind:'D',affectedIds:ids,witnessIds:[w.id,w.id+':'+metric],evidence:{spans:members.map(span),windowId:w.id,durationMs:30000,complete:true,metric,value,supportMaskVersion:macroLedger.version,supportMaskToken}});
  }
 }
 return evidence;
}
