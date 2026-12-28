import {provenanceField} from './source-provenance.mjs';
// Header-only capacity gate. It never reads/decodes the entire PCM source.
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_PROJECT_AUDIO_BYTES,MAX_PROJECT_METADATA_BYTES,MAX_PROJECT_ASSETS,MAX_PROJECT_FRAGMENTS} from './source-limits.mjs';
import {readSourceHeader} from './long-source-io.mjs';
import {MAX_SHORT_PER_SCALE,MAX_RESIDUAL_ROWS,countShortRows} from './short-ledger.mjs';
const enc=new TextEncoder(),size=v=>enc.encode(JSON.stringify(v)).byteLength;
// The original error text and decision order remain authoritative. Optional
// numeric context is presentation-only and never admits/denies an import.
const fail=(s,checks=[])=>{const e=Error(s+' 現在の世界は保持します。');if(checks.length)e.capacityDetails=checks;throw e;};
const usedCheck=(kind,used,added,limit)=>({kind,used,added,limit});

const wrapper={kind:"soundrium-world-backup",version:2,assets:[]};
/** Matches current project-store's exact serialized metadata budget formula. */
export function projectMetadataBytes(meta,assets){
 let bytes=size({...wrapper,meta})+Math.max(0,assets.length-1);
 for(const a of assets){
  if(!a?.analysis||!(a?.file instanceof Blob))throw Error('保存台帳が不完全です。');
  bytes+=size({hash:a.hash,name:a.name,byteLength:a.file.size,analysis:a.analysis,...provenanceField(a.provenance)});
 }
 return bytes;
}
export function assertMetadataBudget(meta,assets){
 const bytes=projectMetadataBytes(meta,assets);
 if(bytes>MAX_PROJECT_METADATA_BYTES)fail('世界の観測台帳が20MiBの保存上限を超えています。',[usedCheck('metadata',bytes,0,MAX_PROJECT_METADATA_BYTES)]);
 return bytes;
}
/** Preflight before SHA or FFT. Existing committed assets are supplied by
 * the caller, never copied or altered. The exact cap is still checked at
 * atomic commit; reserved bytes are work budget, not a disk reservation. */
export async function preflightImport(file,{assets=[],meta={},signal}={}){
 if(!(file instanceof Blob)||file.size>MAX_SOURCE_BYTES)fail('元録音は100MiB以下です。',file instanceof Blob?[usedCheck('source-bytes',0,file.size,MAX_SOURCE_BYTES)]:[]);
 if(!Array.isArray(assets)||assets.length>=MAX_PROJECT_ASSETS)fail('録音件数の上限に達しています。',Array.isArray(assets)?[usedCheck('assets',assets.length,1,MAX_PROJECT_ASSETS)]:[]);
 const existingAudio=assets.reduce((n,a)=>n+a.file.size,0);
 if(existingAudio+file.size>MAX_PROJECT_AUDIO_BYTES)fail('録音データ合計300MiBを超えています。',[usedCheck('audio',existingAudio,file.size,MAX_PROJECT_AUDIO_BYTES)]);
 const w=await readSourceHeader(file,{signal}),seconds=w.frameCount/w.sampleRate;
 const complete=Math.floor(seconds),previous=assets.reduce((n,a)=>n+a.analysis.fragments.length,0);
 if(previous+complete>MAX_PROJECT_FRAGMENTS)fail('完全1秒のかけら合計360個を超えています。',[usedCheck('fragments',previous,complete,MAX_PROJECT_FRAGMENTS)]);
 const q=ms=>Math.floor(w.frameCount*1000/(w.sampleRate*ms));
 const end50=Math.floor(q(50)*w.sampleRate*50/1000);
 const added={50:q(50)-complete*20,250:q(250)-complete*4,residual:end50<w.frameCount?1:0};
 const old=countShortRows(assets);
 if(old[50]+added[50]>MAX_SHORT_PER_SCALE||old[250]+added[250]>MAX_SHORT_PER_SCALE||old.residual+added.residual>MAX_RESIDUAL_ROWS)
  fail('短い粒または残余の観測上限を超えています。',[
   usedCheck('short-50',old[50],added[50],MAX_SHORT_PER_SCALE),
   usedCheck('short-250',old[250],added[250],MAX_SHORT_PER_SCALE),
   usedCheck('residual',old.residual,added.residual,MAX_RESIDUAL_ROWS)
  ].filter(c=>c.used+c.added>c.limit));
 const existingMetadataBytes=assertMetadataBudget(meta,assets);
 const assetWrapperBytes=size({hash:'0'.repeat(64),name:typeof file.name==='string'?file.name:'source.wav',byteLength:file.size,analysis:null})-4+(assets.length?1:0)+2048; // bounded new provenance reserve
 const available=MAX_PROJECT_METADATA_BYTES-existingMetadataBytes-assetWrapperBytes;
 // 32+8 distribution entries alone require >=79 JSON bytes per fragment,
 // even for true silence. Conservative lower bound: never assert final
 // fit just because a representative row-size estimate is small.
 const provenMinimum=complete*79+2;
 if(available<provenMinimum)fail('観測台帳の残容量では完全1秒の記録を保持できません。',[usedCheck('metadata-minimum',existingMetadataBytes+assetWrapperBytes,provenMinimum,MAX_PROJECT_METADATA_BYTES)]);
 const desiredReserve=96*1024+(added[50]+added[250]+added.residual>0?192*1024:0);
 const reserve=Math.min(desiredReserve,Math.max(0,available-provenMinimum));
 const metadataBudgetBytes=available-reserve;
 // Representative expected row size (not a guarantee); actual JSON bytes
 // are counted progressively in M0 and again just before commit.
 const estimatedAnalysisBytes=complete*52*1024+1024;
 const win=Math.round(w.sampleRate*.064),hop=Math.round(w.sampleRate*.016),fft=2**Math.ceil(Math.log2(win));
 const frameCount=Math.floor((w.sampleRate-win)/hop)+1;
 const binCount=Math.max(0,Math.ceil(Math.min(7000,w.sampleRate/2)*fft/w.sampleRate)-Math.ceil(20*fft/w.sampleRate));
 return {sourceBytes:file.size,sourceRate:w.sampleRate,channels:w.channels,sourceFrames:w.frameCount,
  durationSeconds:seconds,completeFragments:complete,addedShort:added,
  existingAudioBytes:existingAudio,existingFragments:previous,existingMetadataBytes,
  availableMetadataBytes:available,metadataBudgetBytes,metadataReserveBytes:reserve,
  estimatedAnalysisBytes,metadataRisk:estimatedAnalysisBytes>metadataBudgetBytes,
  work:{fftFrames:complete*frameCount*w.channels,morphologyCells:complete*Math.max(0,frameCount-8)*Math.max(0,binCount-8)},
  knownHashes:assets.map(a=>a.hash)};
}
