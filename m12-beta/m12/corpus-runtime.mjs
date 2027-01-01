// Worker-side M12 integration. The user-selected inputs are archived before
// analysis; every successful source registration is durable independent of
// the current numeric world. No microphone or user-tab access.
import {createSourceCorpus} from './source-corpus-store.mjs';
import {readLegacyCopySnapshot,readLegacyCopyRevision} from './legacy-project-reader.mjs';
import {planLegacySourceCopy,copyLegacySources} from './legacy-corpus-bridge.mjs';
import {createStereoSidecarStore} from './stereo-sidecar-store.mjs';
import {existingResolver,withLiveLease} from '../m11-live-v4/live-service.mjs';
import {readRecordingHistory} from './recording-history.mjs';
import {createLiveActions} from '../m11-live-v4/live-actions.mjs';
import {createSealedReference} from '../m11-live-v4/sealed-reference.mjs';
import {openEpochReader} from '../m11-live-v4/raw-reader.mjs';
import {checkAbort} from '../long-source-io.mjs';
import {pageDigest} from '../m11-live-v4/m11-g2-long-research/paged-source.mjs';
const demand=(v,m)=>{if(!v)throw Error(m)};
export function createCorpusRuntime({factory,keyRange,locks,post,openResolver=()=>existingResolver(factory,keyRange)}={}){
 demand(factory&&typeof post==='function','corpus worker authority required');let active=null;
 const send=(id,kind,detail={})=>post({id,kind,...detail});
 async function dispatch(m){
  if(m?.kind==='cancel'){if(active?.id===m.id)active.controller.abort();return;}
  if(!Number.isSafeInteger(m?.id)||m.id<1)return;if(active){send(m.id,'error',{message:'前の処理が進行中です。'});return;}
  const id=m.id,controller=new AbortController(),signal=controller.signal;active={id,controller};let api,ro,stereo,reply=null;const done=(kind,detail)=>{reply={kind,detail};};
  const progress=(stage,detail={})=>send(id,'progress',{stage,...detail});
  const status=async({generate=false,preferred=null}={})=>{const catalog=await api.catalog(),packet=await api.readCurrentWorld();let terrain=null,terrainIssue=null;try{if(packet)terrain=preferred?.worldRevision===packet.revisionHash?preferred:await api.readTerrain(packet,{generate,signal,onProgress:detail=>progress('terrain-presentation',{detail})});}catch(e){terrainIssue=String(e.message??e);}return {catalog,packet,terrain,terrainIssue};};
  try{ro=await openResolver();api=createSourceCorpus({factory,referenceJournal:ro});
   const build=async()=>{const catalog=await api.catalog(),pending=catalog.sources.filter(s=>s.state!=='observed');
    for(let i=0;i<pending.length;i++){checkAbort(signal);const s=pending[i];progress('observe-source',{index:i+1,total:pending.length,sourceHash:s.sourceHash});await api.observeSource(s.sourceHash,{signal,onProgress:p=>progress('observation',{detail:p,index:i+1,total:pending.length})});}
    progress('world-reconstruction');return api.reconstruct({budgets:m.budgets,signal});
   };
   let outcome=null,failed=[],adopted=null;
   if(m.kind==='load'){done('result',{...await status({generate:true}),recordingHistory:await readRecordingHistory(factory,keyRange)});}
   else if(m.kind==='legacy-plan'){
    const legacy=await readLegacyCopySnapshot(factory);done('legacy-plan',{plan:legacy?planLegacySourceCopy(legacy,await api.catalog()):null});
   }else if(m.kind==='legacy-copy'){
    demand(m.confirmed===true&&Number.isSafeInteger(m.expectedRevision),'従来の原音を追加する明示的な確認が必要です。');
    let copied;await withLiveLease(locks,async()=>{
     const legacy=await readLegacyCopySnapshot(factory);demand(legacy,'従来の保存済み世界がありません。');
     copied=await copyLegacySources({snapshot:legacy,confirmed:true,expectedRevision:m.expectedRevision,readLegacyRevision:()=>readLegacyCopyRevision(factory),corpus:api,signal,onProgress:p=>progress('legacy-source',{detail:p})});
     if((await api.catalog()).sources.length)outcome=await build();
    });done('result',{...await status({preferred:outcome?.terrain}),legacyCopy:copied,outcome:outcome?.state??'empty',plan:outcome?.plan??null,failed});
   }
   else if(m.kind==='import'){
    demand(Array.isArray(m.files)&&m.files.length>0&&m.files.every(f=>f instanceof Blob),'WAVを選んでください。');
    await withLiveLease(locks,async()=>{for(let i=0;i<m.files.length;i++){const f=m.files[i];checkAbort(signal);progress('archive',{index:i+1,total:m.files.length});try{await api.registerRaw(f,{label:f.name??('WAV '+(i+1)),signal});}catch(e){if(signal.aborted)throw e;failed.push({label:f.name??('WAV '+(i+1)),reason:e.message});}}
     if((await api.catalog()).sources.length)outcome=await build();});
    done('result',{...await status({preferred:outcome?.terrain}),outcome:outcome?.state??'empty',plan:outcome?.plan??null,failed});
   }else if(m.kind==='recording'){
    const a=m.recording;demand(a&&typeof a.sessionId==='string'&&typeof a.epoch==='string'&&typeof a.root==='string','録音履歴を選んでください。');demand(ro,'録音台帳がありません。');
    let meta=await ro.metadata(a.sessionId,a.epoch);demand(meta?.root===a.root,'録音状態が変わりました。履歴を更新してください。');
    if(meta.state==='open'){const recovery=createLiveActions({factory,keyRange,locks});await recovery.recoverOpen({sessionId:a.sessionId,epoch:a.epoch,expectedRoot:a.root});meta=await ro.metadata(a.sessionId,a.epoch);}
    await withLiveLease(locks,async()=>{meta=await ro.metadata(a.sessionId,a.epoch);demand(meta&&['complete','interrupted'].includes(meta.state),'録音が確定していません。');progress('archive-recording');const occurrenceId='capture-'+(await pageDigest([a.sessionId,a.epoch])).sha,prior=(await api.catalog()).occurrences.find(o=>o.key===occurrenceId);
     // New M12 adoptions keep *all* confirmed frames, including fractional
     // seconds. Replaying an earlier M11-prefix-derived M12 occurrence must
     // keep its original identity; never add a second overlapping source.
     const mode=meta.state==='complete'?'complete':prior&&prior.captureBinding?.reference?.version!=='soundrium.g4.interrupted-preserved-reference.v1'?'prefix':'preserved';
     const ref=await createSealedReference(ro,a.sessionId,a.epoch,{mode,signal}),raw=await openEpochReader(ro,ref,{signal});const archived=await api.registerRaw(raw,{occurrenceId,replayOccurrence:true,label:prior?.label??('録音 '+Number((ref.nativeFrames/meta.sampleRate).toFixed(6))+'秒'),signal});adopted={sourceHash:archived.sourceHash,rate:meta.sampleRate,knownFrames:ref.nativeFrames,journalConfirmedFrames:meta.committedFrames,knownExcludedFrames:meta.committedFrames-ref.nativeFrames,unknownTail:meta.state!=='complete'};outcome=await build();});
    done('result',{...await status({preferred:outcome?.terrain}),outcome:outcome?.state,plan:outcome?.plan??null,adopted,recordingHistory:await readRecordingHistory(factory,keyRange)});
   }else if(m.kind==='rebuild'){
    await withLiveLease(locks,async()=>{outcome=await build();});done('result',{...await status({preferred:outcome?.terrain}),outcome:outcome?.state,plan:outcome?.plan??null});
   }else if(m.kind==='synth-input'){progress('synth-input');const {prepareSynthesisInput}=await import('./synthesis-input.mjs');done('synth-input',{input:await prepareSynthesisInput(api,{revisionHash:m.revisionHash,scaleSeconds:m.scaleSeconds,signal,onProgress:detail=>progress('synth-input',{detail})})});
   }else if(m.kind==='score-load'){done('score',{score:await api.readOriginalScore()});
   }else if(m.kind==='score-add'){let score;await withLiveLease(locks,async()=>{score=await api.appendOriginalCue({...m.selection,signal});});done('score',{score});
   }else if(m.kind==='score-edit'){let score;await withLiveLease(locks,async()=>{score=await api.reorderOriginalScore(m.selection);});done('score',{score});
   }else if(m.kind==='score-original'){done('score-original',await api.originalScoreCue({...m.selection,signal}));
   }else if(m.kind==='stereo-analyze'||m.kind==='stereo-overlay'){
    stereo=createStereoSidecarStore({factory});
    if(m.kind==='stereo-analyze')await withLiveLease(locks,async()=>{const cat=await api.catalog(),sources=cat.sources.filter(s=>s.state==='observed'&&s.header.frameCount>=s.header.sampleRate);for(let i=0;i<sources.length;i++){checkAbort(signal);progress('stereo',{index:i+1,total:sources.length});await stereo.derive(api,sources[i].sourceHash,{signal,onProgress:p=>progress('stereo',{detail:p,index:i+1,total:sources.length})});}});
    const current=await api.readCurrentWorld();if(!current){done('result',{...await status(),outcome:'empty'});}else{
     const overlays=[];for(const l of current.layers)overlays.push(await stereo.overlay(current,l.scaleSeconds,{signal}));checkAbort(signal);demand((await api.readCurrentWorld())?.revisionHash===current.revisionHash,'世界版が変わりました。');
     done('stereo',{revisionHash:current.revisionHash,overlays,analyzed:m.kind==='stereo-analyze'});
    }
   }else if(m.kind==='export-world'){
    progress('export-world');const {makeWorldExport}=await import('./world-export.mjs');const saved=await api.exportCurrentWorld(m.revisionHash,{signal});
    let spectral=null;if(m.includeSpectral===true){progress('spectral-evidence');const {buildSpectralEvidenceSidecar}=await import('./spectral-evidence.mjs');spectral=await buildSpectralEvidenceSidecar(api,{revisionHash:m.revisionHash,signal,onProgress:detail=>progress('spectral-evidence',{detail})});}
    let chronology=null;if(m.includeChronology===true){progress('capture-chronology');const {buildCaptureChronology}=await import('./capture-chronology.mjs');chronology=await buildCaptureChronology(api,{revisionHash:m.revisionHash,signal,onProgress:detail=>progress('capture-chronology',{detail})});}
    let terrain=null;try{terrain=await api.readTerrain(await api.readCurrentWorld(),{generate:true,signal});}catch(e){if(signal.aborted)throw e;}const exported=await makeWorldExport(saved,{signal,spectral,chronology,terrain});checkAbort(signal);demand((await api.catalog()).head===m.revisionHash,'世界版が変わりました。');done('world-export',{exported});
   }else if(m.kind==='grain-original'){
    progress('microscope');const {selectedGrainOriginal}=await import('./microscope.mjs');done('grain-original',await selectedGrainOriginal(api,{...m.selection,signal}));
   }else if(m.kind==='fringe-microscope'){
    progress('microscope');const {inspectFringeSupport}=await import('./microscope.mjs');const microscope=await inspectFringeSupport(api,{...m.selection,signal,onProgress:(_,detail)=>progress('microscope',{detail})});done('fringe-microscope',{microscope});
   }else if(m.kind==='microscope'){
    progress('microscope');const {inspectObservedSupport}=await import('./microscope.mjs');
    const microscope=await inspectObservedSupport(api,{...m.selection,signal,onProgress:(_,detail)=>progress('microscope',{detail})});
    done('microscope',{microscope});
   }else if(m.kind==='legacy-art'){
    const current=await api.readCurrentWorld();demand(current?.revisionHash===m.revisionHash,'世界版が変わりました。');
    progress('legacy-art');const {rehydrateLegacyD,buildLegacyDetailedArt,packLegacyDetailedArt}=await import('./legacy-detailed-art.mjs');
    const layer=await rehydrateLegacyD(current,{signal,readSourcePages:(hash,root)=>api.verifiedPages(hash,root,{signal})});checkAbort(signal);
    let built;try{built=buildLegacyDetailedArt(layer);const art=packLegacyDetailedArt(built,current.revisionHash);checkAbort(signal);demand((await api.readCurrentWorld())?.revisionHash===current.revisionHash,'世界版が変わりました。');done('legacy-art',{revisionHash:current.revisionHash,art});}
    finally{for(const g of [built?.terrain,built?.objects])g?.traverse(c=>{c.geometry?.dispose();c.material?.dispose?.();c.isInstancedMesh&&c.dispose?.();});}
   }else if(m.kind==='fringe-original'){const r=await api.selectedFringeOriginal({...m.selection,signal});done('fringe-original',r);
   }else if(m.kind==='original'){const r=await api.selectedOriginal({...m.selection,signal});const {id:observationId,...rest}=r;done('original',{...rest,observationId});}
   else throw Error('未知の操作');
  }catch(e){let snapshot=null;try{if(api)snapshot=await status()}catch{}done('error',{message:signal.aborted?'中断しました。保全済みの原音と前の世界は保持します。':String(e.message??e),snapshot});}
  finally{try{await stereo?.close()}catch{}try{await api?.close()}catch{}try{await ro?.close?.()}catch{}active=null;if(reply)send(id,reply.kind,reply.detail);}
 }
 return {dispatch};
}
