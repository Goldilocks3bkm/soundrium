// Explicit source reobservation, report only. No project, storage, playback or audio mutation.
import {analyzeWavBlob} from './audio-analysis.mjs';
import {buildShortSource, SHORT_SOURCE_VERSION, SHORT_LEDGER_VERSION, shortRows} from './short-ledger.mjs';
import {readSourceHeader,checkAbort} from './long-source-io.mjs';
import {MULTISCALE_VERSION} from './multiscale-analysis.mjs';
export const REOBSERVE_VERSION='soundrium.reobserve.report.v1';
const M0='m0.source-rate.erb32-nested8.v1', OBS='soundrium.shape-motion-hpr.local.v1';
const HASH=/^[0-9a-f]{64}$/;
const TOL=1e-12, ABS=1e-15, MAX_EXAMPLES=24;
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function fail(message, code='invalid'){const e=Error(message); e.code=code;throw e;}
export async function reobserveAsset(asset,{signal,onProgress}={}){
 checkAbort(signal);
 if(!asset||!HASH.test(asset.hash)||!(asset.file instanceof Blob)||!plain(asset.analysis))fail('元録音・保存観測が必要です。');
 const {hash,file,analysis}=asset,m=analysis.manifest,short=m?.version===SHORT_SOURCE_VERSION;
 if(!short&&(m?.version!==M0||m?.observerVersion!==OBS))fail('未対応の保存観測版です。照合せず保持します。','unsupported');
 const hasShort=Object.hasOwn(analysis,'shortLedger');
 if(short&&!hasShort)fail('短尺観測台帳がありません。');
 if(hasShort&&(analysis.shortLedger?.version!==SHORT_LEDGER_VERSION||analysis.shortLedger?.observerVersion!==MULTISCALE_VERSION))fail('未対応の短尺観測版です。照合せず保持します。','unsupported');
 const w=await readSourceHeader(file,{signal});
 const phases=Number(!short)+Number(hasShort);
 const progress=(stage,index)=>(p,detail)=>{checkAbort(signal); const q=detail?.phase==='hash'?(detail.totalBytes?0.15*detail.hashedBytes/detail.totalBytes:0):0.15+0.85*Math.max(0,Math.min(1,p));onProgress?.(Math.min(.99,(index+q)/phases),{stage,...detail});};
 let fresh=null;
 if(!short){fresh=await analyzeWavBlob(file,{signal,onProgress:progress('parent',0)});if(fresh.hash!==hash)fail('元録音SHA-256が保存値と一致しません。変更しません。','source-mismatch');}
 if(hasShort){fresh=await buildShortSource(file,fresh,{signal,onProgress:progress('short',Number(!short))});}
 checkAbort(signal);
 if(fresh.hash!==hash)fail('元録音SHA-256が保存値と一致しません。変更しません。','source-mismatch');
 const counts={exact:0,withinTolerance:0,different:0},firstDifferences=[],policyDifferences=[];
 // Integer/count/ID/support values and conditions are exact. Numeric tolerances
 // only on explicitly measured value fields, never on support or version fields.
 const numericalField=/^(?:rms|rmsDb|peak|peakRms|crest|referenceOverFraction|coarse|detail|centroid|centroidHz|spectralSpreadHz|spectralFlatness|meanInBandPower|relativeRms|contrast|temporalCentroid|temporalSpread|meanTV|maxTV|netSignedDelta|netCentroidChangeHz|H|P|R)$/;
 const show=v=>typeof v==='object'&&v!==null?(Array.isArray(v)?'[array]':'[object]'):typeof v==='string'?v.slice(0,256):v===undefined?'[missing]':v;
 function visit(a,b,path=[],field=''){
  if(path.length===2&&path[0]==='manifest'&&path[1]==='maximumSeconds'&&a===120&&b===360&&w.frameCount<=120*w.sampleRate){
    policyDifferences.push({path:path.join('.'),saved:a,current:b,reason:'resource-policy-only'});return;
  }
  if(Object.is(a,b)||a===b){counts.exact++;return;}
  if(Array.isArray(a)&&Array.isArray(b)){
    if(a.length!==b.length)different(a.length,b.length,[...path,'length'],'length');
    for(let i=0;i<Math.max(a.length,b.length);i++)visit(a[i],b[i],[...path,String(i)],field);return;
  }
  if(plain(a)&&plain(b)){
    for(const k of [...new Set([...Object.keys(a),...Object.keys(b)])].sort())visit(a[k],b[k],[...path,k],k);return;
  }
  if(typeof a==='number'&&typeof b==='number'&&Number.isFinite(a)&&Number.isFinite(b)&&numericalField.test(field)&&Math.abs(a-b)<=ABS+TOL*Math.max(Math.abs(a),Math.abs(b))){
    counts.withinTolerance++;if(firstDifferences.length<MAX_EXAMPLES)firstDifferences.push({path:path.join('.'),saved:a,current:b,kind:'roundoff'});return;
  }
  different(a,b,path,'value');
 }
 function different(a,b,path,kind){counts.different++;if(firstDifferences.filter(x=>x.kind!=='roundoff').length<MAX_EXAMPLES)firstDifferences.push({path:path.join('.'),saved:show(a),current:show(b),kind});}
 visit(analysis,fresh);checkAbort(signal);
 const status=counts.different?'mismatch':counts.withinTolerance?'within-tolerance':'exact';
 onProgress?.(1,{stage:'complete'});checkAbort(signal);
 return {version:REOBSERVE_VERSION,status,sourceHash:hash,counts,firstDifferences,policyDifferences,scope:{sampleRate:w.sampleRate,frameCount:w.frameCount,parentCount:fresh.fragments.length,shortCount:shortRows(fresh).length,hasShortLedger:hasShort,unobservedTailFrames:hasShort?0:fresh.unobservedTailFrames},tolerance:{relative:TOL,absolute:ABS},readOnly:true};
}
