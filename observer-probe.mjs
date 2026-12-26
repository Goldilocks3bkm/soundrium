// Read-only M3.8 source observer diagnostic; no storage or playback.
import {readSourceHeader,hashSourceBlob,readPcmSpan,checkAbort} from './long-source-io.mjs';
import {selectShortProbeWindow} from './observer-short-probe.mjs';
import {compileMacroObservations} from './macro-observer.mjs';
import {observeLevelShape,observeRhythmAA,issuePrediction,scorePrediction} from './observer-supplement.mjs';
export const PROBE_VERSION='soundrium.observer-probe.v1';
export const PROBE_TIMEOUT_MS=90000;
export function probeRows(analysis){
 return (analysis?.fragments??[]).map(f=>Object.fromEntries(['id','sourceHash','start','end','startFrame','endFrame','comparisonDomain','support','valid','rms','reason','detail','numericOnly','gapWithin','gapBefore','gapAfter','partial','missing','deviceMuted'].map(k=>[k,f[k]])));
}
function makeRow(f,meta,scale,domain,distribution,valid,memberIds,gapBefore,gapAfter){
 return {id:f.id,...meta,scaleMs:scale*1000,startFrame:f.startFrame,endFrame:f.endFrame,
  domain,distribution,valid,numericOnly:false,memberIds,gapBefore:!!gapBefore,gapAfter:!!gapAfter};
}
function canonical(f,m){
 return f&&!f.numericOnly&&!f.gapWithin&&!f.partial&&!f.missing&&!f.deviceMuted&&(!f.sourceHash||f.sourceHash===m.sourceHash)&&
 Number.isSafeInteger(f.startFrame)&&f.startFrame>=0&&f.startFrame%m.sourceRate===0&&f.endFrame===f.startFrame+m.sourceRate&&
 f.endFrame<=m.sourceFrameCount&&f.id===m.sourceHash+':'+f.startFrame+':'+f.endFrame&&
 f.start===f.startFrame/m.sourceRate&&f.end===f.endFrame/m.sourceRate;
}
export function selectProbeWindow(rows,meta,parentId,scale){
 if(![1,5,30].includes(scale)||!Array.isArray(rows)||rows.length>360)throw Error('未対応の観測尺度・台帳です。');
 const parent=rows.find(f=>f?.id===parentId);
 if(!canonical(parent,meta)||rows.filter(f=>f?.id===parentId).length!==1)throw Error('選択した原支持を確定できません。');
 if(scale===1){
  const r=rows.map(f=>canonical(f,meta)?makeRow(f,meta,1,f.comparisonDomain,f.detail,f.valid===true,[f.id],f.gapBefore,f.gapAfter):null);
  // retain explicit unavailable/gap entries and original chronological order
  const i=rows.indexOf(parent);return {target:r[i],past:r.slice(0,i)};
 }
 const a= Math.floor(parent.startFrame/(scale*meta.sourceRate))*scale*meta.sourceRate;
 const ledger=compileMacroObservations(rows,{scales:[scale],sourceMetadataByHash:new Map([[meta.sourceHash,{hash:meta.sourceHash,sourceRate:meta.sourceRate,frameCount:meta.sourceFrameCount}]])});
 const windows=ledger.windows.filter(w=>w.sourceHash===meta.sourceHash&&!w.numericOnly&&w.support.domain===parent.comparisonDomain);
 const w=windows.find(w=>w.startFrame===a&&w.support.memberIds.includes(parentId));
 if(!w)throw Error(scale+'秒の完全な確定1秒区間が揃っていません。末尾・欠測・取得ギャップは補いません。');
 const byId=new Map(rows.filter(f=>canonical(f,meta)).map(f=>[f.id,f]));
 const descriptors=windows.map(w=>{
  const t=w.texture.conditional,ids=w.support.memberIds;
  if(ids.length!==scale||ids.some(id=>!byId.has(id)))return null;
  return makeRow(w,meta,scale,t.comparisonDomain,t.detail,t.valid===true,ids,byId.get(ids[0]).gapBefore,byId.get(ids.at(-1)).gapAfter);
 });
 const i=windows.indexOf(w);
 return {target:descriptors[i],past:descriptors.slice(0,i)};
}
export async function runObserverProbe({asset,parentId,scale,shortContext},{signal,onProgress}={}){
 checkAbort(signal);
 if(!asset||!(asset.file instanceof Blob)||! /^[0-9a-f]{64}$/.test(asset.hash))throw Error('元録音がありません。');
 const w=await readSourceHeader(asset.file,{signal}),meta={sourceHash:asset.hash,sourceRate:w.sampleRate,sourceFrameCount:w.frameCount,channels:w.channels};
 if(w.sampleRate!==asset.sampleRate||w.frameCount!==asset.frameCount||w.channels!==asset.channels)throw Error('元録音のgeometryが一致しません。');
 const actualHash=await hashSourceBlob(asset.file,{signal,onProgress:(n,total)=>onProgress?.(0.4*n/total)});
 if(actualHash!==asset.hash)throw Error('元録音SHA-256が一致しません。');
 const isShort=scale===.05||scale===.25;
 const p=isShort?selectShortProbeWindow(shortContext,asset.rows,meta,parentId,Math.round(scale*1000)):selectProbeWindow(asset.rows,meta,parentId,scale);
 if(!p.target)throw Error('原支持が確認できません。');
 const {startFrame,endFrame}=p.target;
 // Resource policy for a one-window diagnostic; worker terminated by caller after 90s.
 if((endFrame-startFrame)*w.channels>8_000_000||(endFrame-startFrame)*w.blockAlign>16*1024*1024)
   throw Error('この窓は観測の作業予算を超えます。より短い尺度を選んでね。');
 const support={...meta,startFrame,endFrame,scaleMs:Math.round(scale*1000)};
 const sample=await readPcmSpan(asset.file,w,startFrame,endFrame,{signal});
 checkAbort(signal);onProgress?.(.45);
 const levelShape=observeLevelShape(support,sample);checkAbort(signal);onProgress?.(.7);
 const rhythm=observeRhythmAA(support,sample);checkAbort(signal);
 // Historical saved PDF comparisons ONLY, not raw spectral re-analysis.
 const shortLevelSame=!isShort||(levelShape.valid===true&&['rms','peak','referenceOverFraction'].every(k=>Math.abs(levelShape.level[k]-p.target.storedLevel[k])<=1e-9*Math.max(1,Math.abs(p.target.storedLevel[k]))));
 const issue=shortLevelSame?issuePrediction(p.target,p.past):{...issuePrediction({...p.target,domain:null},[]),reason:'stored short Level mismatch'};
 const score=scorePrediction(issue,p.target);
 onProgress?.(1);
 return {version:PROBE_VERSION,readOnly:true,sourceHash:asset.hash,parentId,scale,
  target:{...support,id:p.target.id,memberIds:p.target.memberIds,comparisonDomain:p.target.domain,...(isShort?{parentIds:p.target.parentIds,shortOrigin:p.origin}:{})},
  levelShape,rhythm,...(isShort?{storedLevelComparison:{
   same:shortLevelSame,
   stored:p.target.storedLevel}}:{}),prediction:{issue,score,historyMemberIds:issue.support?.historyIntervals?.map(i=>p.past.find(r=>r?.id===i.id)?.memberIds??[])??[],
    status:'reconstructed-current; not historical issuance',basis:isShort?'既に観測した同じ短尺度Texture PDF（欠測の履歴を補わない）':scale===1?'保存1秒Texture PDF':'保存macro conditional等時間非ゼロ1秒PDF（生の長窓FFTではない）'}};
}
