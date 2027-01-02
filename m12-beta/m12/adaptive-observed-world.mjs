// M12 first numeric reconstruction, not production geometry or durable state.
// Uses existing exact D numeric observations and existing conditional macro
// definition. No C/T/L masquerade, no cross-scale distances, no dropped source.
import {skySpanWitness} from './sky-intent.mjs';
import {planWorldResolution} from './world-resolution-plan.mjs';
import {compileMacroObservations,macroDistance} from '../m11-live-v4/m11-g1-structure-research/macro-observer-bounded.mjs';
import {compileMacroWorld} from '../macro-world.mjs';
import {compileLayeredWorld} from '../layered-world.mjs';
import {observeTimeline,STRUCTURE_CONFIG} from '../observer-structure.mjs';
export const VERSION='soundrium.m12.adaptive-observed-world.research.v1';
const check=(v,m)=>{if(!v)throw Error(m)},hex=/^[0-9a-f]{64}$/;
const key=(scale,start,end)=>`${scale}:${start}:${end}`;
/** readSourceRows must read independently verified D ledger; caller owns cryptographic
 * proof. The compiler accepts one source at a time and returns only selected
 * supports, not all of the detailed rows, preserving source references. */
export async function reconstructObservedWorld({sources,readSourceRows,readSourcePages,budgets,calibrationByScale={},previousRoot=null,lens='detail',signal,provisionalSourceIds=[]}){
 check((typeof readSourceRows==='function'||typeof readSourcePages==='function')&&['detail','coarse'].includes(lens),'verified D source provider and lens required');
 check(sources.every(s=>hex.test(s.id)), 'source hash or explicit provisional origin identity required');
 check(Array.isArray(provisionalSourceIds)&&provisionalSourceIds.every(id=>sources.some(s=>s.id===id&&s.unknownTail===true)),'provisional source scope mismatch');
 const plan=planWorldResolution({sources,verifiedScales:[1,5,30],budgets,bytesByScale:{1:1024,5:4096,30:24576}});
 if(!plan.chosen.fits)return {version:VERSION,state:'queued',reason:'current computation budget: no verified full-corpus profile fits',plan,previousRoot,world:null,fullGeometry:false};
 const one=[],windows=[],unknown=[],supportLedger=[],skyWitnessById=Object.create(null),checkAbort=()=>{if(signal?.aborted)throw Error('aborted')};let expected=0,maxSourcePageRows=0,maxStructureInputRows=0,pagesRead=0;
 // Use source-aligned 30-second pages. Every 1/5/30s planned block lies
 // entirely within one page; no boundary changes the measurement definition.
 // Legacy callback is supported for small fixtures, not a bounded-I/O claim.
 const paged=typeof readSourcePages==='function';
 async function* pages(s){if(paged){yield* readSourcePages(s.sourceId);return;}
  const rows=await readSourceRows(s.sourceId);check(Array.isArray(rows)&&rows.length<=7200,'existing per-source observation transport not verified');
  const buckets=new Map();for(const r of rows){const t=Math.floor(r.startFrame/s.rate/30)*30,list=buckets.get(t)??[];list.push(r);buckets.set(t,list);}
  const count=Math.floor(s.sourceFrames/s.rate);for(let i=0;i<count;i+=30)yield {startSecond:i,endSecond:Math.min(count,i+30),fragments:buckets.get(i)??[]};
  check([...buckets.keys()].every(i=>i>=0&&i<count),'source contains foreign page');
 }
 for(const s of plan.chosen.sources){checkAbort();const desired=[];
  for(const run of s.scaleRuns)for(let a=run.startFrame;a<run.endFrame;a+=run.scale*s.rate)desired.push({scale:run.scale,a,b:a+run.scale*s.rate});
  let cursor=0,index=0,prior=[];const count=Math.floor(s.sourceFrames/s.rate);
  for await(const page of pages(s)){checkAbort();check(page?.startSecond===cursor&&page.endSecond===Math.min(count,cursor+30)&&page.endSecond>cursor&&Array.isArray(page.fragments)&&page.fragments.length<=30,'source page sequence or bounds');
   const from=cursor*s.rate,end=page.endSecond*s.rate,rows=page.fragments,byIndex=new Map(),wanted=[];maxSourcePageRows=Math.max(maxSourcePageRows,rows.length);pagesRead++;
   for(const r of rows){check(!r.previewCompact||provisionalSourceIds.length>0,'compact preview row may not be published');check(r.sourceHash===s.sourceId&&r.comparisonDomain===s.domain&&Number.isSafeInteger(r.startFrame)&&r.startFrame>=from&&r.startFrame%s.rate===0&&r.endFrame===r.startFrame+s.rate&&r.endFrame<=end&&r.id===s.sourceId+':'+r.startFrame+':'+r.endFrame&&!byIndex.has(r.startFrame),'noncanonical D evidence');byIndex.set(r.startFrame,r);}
   while(index<desired.length&&desired[index].a<end){const run=desired[index++];check(run.a>=from&&run.b<=end,'planned support crossed storage page');wanted.push(run);}
   // Exact causal history: 20 prior complete seconds, not a storage-page reset.
   // The legacy observer is bounded to 50 rows; its archive output is discarded
   // because it does not describe the full corpus history. Global graph below
   // is still compiled independently over every selected compatible support.
   const ordered=[...rows].sort((a,b)=>a.startFrame-b.startFrame);
   maxStructureInputRows=Math.max(maxStructureInputRows,prior.length+ordered.length);
   const timeline=observeTimeline([...prior,...ordered]);
   prior=[...prior,...ordered].slice(-STRUCTURE_CONFIG.historyMax);
   const scales=[...new Set(wanted.map(r=>r.scale))].filter(x=>x>1),map=new Map();
   if(scales.length&&rows.length){
    // Existing macro arithmetic retains original absolute IDs and extent.
    // Its absent-other-page placeholders are discarded, not counted as
    // actual unknowns; only selected supports inside this verified page matter.
    const macro=compileMacroObservations(ordered,{scales,structureTimeline:timeline,sourceMetadataByHash:{[s.sourceId]:{hash:s.sourceId,sourceRate:s.rate,frameCount:s.sourceFrames}}});
    for(const w of [...macro.windows,...macro.unknownWindows]){const v=w.support;if(v.startFrame>=from&&v.endFrame<=end)map.set(key(v.scaleSeconds,v.startFrame,v.endFrame),{w,available:!!w.texture});}
   }
   for(const {scale,a,b} of wanted){expected++;let id=null,state='unobserved';
    if(scale===1){const r=byIndex.get(a);if(r){const t=timeline.byId[r.id];one.push({...r,localStructure:t?{rhythm:r.previewLocalStructure?.rhythm??t.rhythm,recurrence:r.previewLocalStructure?.recurrence??t.recurrence,predictability:t.predictability}:null});id=r.id;state='observed';}}
    else{const v=map.get(key(scale,a,b));if(v?.available){windows.push(v.w);id=v.w.id;state='observed';}else if(v){unknown.push(v.w);id=v.w.id;}}
    if(id&&state==='observed'){
     const children=[];for(let f=a;f<b;f+=s.rate){const r=byIndex.get(f);if(r)children.push(r);}
     const witness=skySpanWitness(children,{sourceHash:s.sourceId,domain:s.domain,rate:s.rate,startFrame:a,endFrame:b,scaleSeconds:scale});
     if(witness)skyWitnessById[id]=witness;
    }
    supportLedger.push({sourceHash:s.sourceId,domain:s.domain,rate:s.rate,startFrame:a,endFrame:b,scaleSeconds:scale,id,state});
   }
   cursor=page.endSecond;
  }
  check(cursor===count&&index===desired.length,'source provider ended before full planned coverage');
 }
 check(supportLedger.length===expected&&expected===plan.chosen.rows,'planned support count mismatch');checkAbort();
 const layers=[],cal={...calibrationByScale};
 if(one.length){const r=compileLayeredWorld(one,{lens,calibrationByDomain:cal[1]??{}});cal[1]=r.calibrationByDomain;layers.push({scaleSeconds:1,kind:'D',observer:'exact native D texture lens',world:r.world});}
 for(const scale of [5,30]){
  const w=windows.filter(x=>x.scaleSeconds===scale),u=unknown.filter(x=>x.support.scaleSeconds===scale);if(!w.length&&!u.length)continue;
  const r=compileMacroWorld({windows:w,unknownWindows:u},{scaleSeconds:scale,profile:'conditional',lens,calibrationByView:cal[scale]??{},compileLayeredWorld,macroDistance});cal[scale]=r.calibrationByView;
  const byId=new Map(w.map(x=>[x.id,x]));
  for(const n of r.world.nodes){const o=byId.get(n.id);n.macroStructure=o?o.structure:null;n.macroMorphology=o?o.morphology:null;n.macroMotion=o?o.motion:null;}
  layers.push({scaleSeconds:scale,kind:'D-derived-macro',observer:'equal conditional D texture; no mass reconstruction or continuous FFT',world:r.world,ledger:r.ledger});
 }
 const observed=supportLedger.filter(x=>x.state==='observed').length;
 return {version:VERSION,state:provisionalSourceIds.length?'numeric-preview':observed===expected&&!plan.chosen.sources.some(s=>Number(s.knownFringeFrames)>0||Number(s.unobservedFrames)>0)?'numeric-reconstructed':'numeric-partial',plan,previousRoot,calibrationByScale:cal,supportLedger,skyWitnessById,observed,unobserved:expected-observed,layers,fullGeometry:false,measurementAuthority:'caller supplied independently verified D rows; conditional macro arithmetic',crossScaleMetric:false,provisionalSourceIds:[...provisionalSourceIds],sourcePolicy:'all known spans considered; incomplete evidence retained as unknown',processing:{pagedInput:paged,maxSourcePageRows,maxStructureInputRows,pagesRead,retainedDetailedRows:one.length,selectedMacroRows:windows.length}};
}
