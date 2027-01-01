// No mutation to the corpus or raw journal. Open-prefix geometry is ephemeral,
// cannot be adopted as a v3 receipt, and uses same-scale D numeric comparisons
// with ALL previously verified corpus sources when execution budget permits.
import {pinOpenPrefix,observePinnedOpenPrefix} from './provisional-prefix-observer.mjs';
import {reconstructObservedWorld} from './adaptive-observed-world.mjs';
import {compileObservedScene} from './observed-scene-intent.mjs';
import {terrainFromResult} from './terrain-sidecar.mjs';
import {checkAbort} from '../long-source-io.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
export async function previewObservedWorld({api,journal,sessionId,epoch,budgets,signal,onProgress,cache=null}){
 const catalog=await api.catalog();if(catalog.sources.some(s=>s.state!=='observed'))return {state:'waiting-prior-observations'};
 const previous=await api.readCurrentWorld();need((previous?.revisionHash??null)===catalog.head,'prior world changed');
 const origin=cache?(await journal.metadata(sessionId,epoch))?.originRoot:null;
 const pin=await pinOpenPrefix(journal,sessionId,epoch,{signal,priorPin:cache?.priorPin(origin)??null,onProgress:p=>onProgress?.({stage:'verify-prefix',...p})});if(!pin.source.frames)return {state:'waiting-complete-second'};
 const archived=catalog.sources.map(s=>({id:s.sourceHash,domain:s.domain,rate:s.header.sampleRate,frames:s.header.frameCount,knownSpans:[{start:0,end:s.header.frameCount}],unknownTail:s.unknownTail}));
 need(!archived.some(s=>s.id===pin.source.id),'provisional identity collides with original');
 const result=await reconstructObservedWorld({sources:[...archived,pin.source],budgets,calibrationByScale:structuredClone(previous?.calibrationByScale??{}),previousRoot:catalog.head,provisionalSourceIds:[pin.source.id],signal,readSourcePages:id=>{
   if(id===pin.source.id){const opts={signal,onProgress:p=>onProgress?.({stage:'observe-prefix',...p})};return cache?cache.livePages(journal,pin,opts):observePinnedOpenPrefix(journal,pin,opts);}
   const root=catalog.sources.find(s=>s.sourceHash===id).evidenceRoot,provider=()=>api.verifiedPages(id,root,{signal});return cache?cache.archivePages(id,root,provider):provider();
  }});
 if(result.state!=='numeric-preview')return {state:result.state,plan:result.plan};
 checkAbort(signal);const final=await api.catalog();need(final.revision===catalog.revision&&final.head===catalog.head,'prior corpus changed while previewing');
 const current=await journal.metadata(sessionId,epoch);need(current?.state==='open'&&current.originRoot===pin.snapshot.originRoot&&current.revision>=pin.snapshot.revision,'live prefix no longer current');
 // Compact last measured support for a read-only instrument. No PCM or
 // visual-derived spectrum; actual selected-scale D conditional distribution.
 const latest=result.layers.flatMap(l=>l.world.nodes.filter(n=>n.sourceHash===pin.source.id&&n.notComparable===false).map(n=>({n,scale:l.scaleSeconds}))).sort((a,b)=>b.n.endFrame-a.n.endFrame||b.n.startFrame-a.n.startFrame)[0];
 const layers=result.layers.map(l=>({scaleSeconds:l.scaleSeconds,kind:l.kind,observer:l.observer,scene:compileObservedScene(l),nodes:l.world.nodes.map(n=>({id:n.id,sourceHash:n.sourceHash===pin.source.id?null:n.sourceHash,provisional:n.sourceHash===pin.source.id,position:[n.x??null,n.y??null,n.z??null],zone:n.zone??null,comparable:n.notComparable===false,startFrame:n.startFrame,endFrame:n.endFrame,scaleSeconds:l.scaleSeconds,comparisonDomain:n.comparisonDomain,textureGeometry:n.geometry??null})),edges:l.world.allEdges.map(e=>({a:e.a,b:e.b,d:e.d}))}));
 const local=latest?layers.find(l=>l.scaleSeconds===latest.scale)?.scene.nodes.find(x=>x.id===latest.n.id)?.evidence:null;
 const telemetry=latest&&local?{startSeconds:latest.n.startFrame/pin.source.rate,endSeconds:latest.n.endFrame/pin.source.rate,scaleSeconds:latest.scale,
  spectrum:Array.isArray(latest.n.detail)?latest.n.detail:null,envelope:local.shape?.bins??null,rmsDb:local.level?.rmsDb??null,centroid:latest.n.geometry?.spectralCentroid??null,
  recurrence:local.structure?.recurrence?.RR??null,rhythmPeriod:local.structure?.rhythm?.periodSeconds??null,kind:latest.scale===1?'native-D':'conditional-D-macro'}:null;
 const packet={version:'soundrium.m12.provisional-open-prefix-scene.v1',provisional:true,previousRevision:catalog.head,prefix:{sessionId,epoch,originRoot:pin.snapshot.originRoot,root:pin.snapshot.root,analyzedFrames:pin.source.frames,rate:pin.source.rate,verifiedFrames:pin.proof.verifiedFrames,unknownTail:true},telemetry,policy:{chosenScale:result.plan.chosen.scale,crossScaleMetric:false,canonicalGeometry:false,sceneIntentOnly:true,notDurable:true},layers};let terrain=null;try{terrain=await terrainFromResult(packet,result);}catch{}checkAbort(signal);return {state:'preview',packet,terrain,plan:result.plan,cache:cache?.stats()??null};
}
