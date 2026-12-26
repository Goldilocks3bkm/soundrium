// Evidence for the existing recurrence observer, not acoustic graph edges.
// Only complete supported rows; no data writes and no source audio operations.
import {observeRecurrence,observeRecurrenceLong} from './observer-structure.mjs';
export const RECURRENCE_WITNESS_VERSION='soundrium.recurrence-witness.v1';
export function recurrenceWitness(rows,selectedId,scale,macroWindows=[]){
 const no=reason=>({valid:false,version:RECURRENCE_WITNESS_VERSION,reason});
 if(!Array.isArray(rows)||rows.length>360||![1,5,30].includes(scale))return no('対象または尺度が不明です。');
 const byId=new Map(rows.map(r=>[r.id,r])),anchor=byId.get(selectedId);
 if(!anchor||anchor.numericOnly||!anchor.sourceHash||byId.size!==rows.length)return no('実録音の観測点を選んでね。');
 const eligibleRow=r=>r&&!r.numericOnly&&r.sourceHash===anchor.sourceHash&&r.comparisonDomain===anchor.comparisonDomain&&r.id===r.sourceHash+':'+r.startFrame+':'+r.endFrame;
 if(!eligibleRow(anchor))return no('元の観測IDが一致しません。');
 let obs,supports;
 if(scale===1){
  obs=observeRecurrence(anchor,{includeEvidence:true});
  if(!obs.valid)return no('この1秒の反復観測は未定義です：'+obs.reason);
  const m=anchor.observers.motion;
  supports=Array.from({length:obs.evidence.size},(_,i)=>({id:anchor.id,startFrame:anchor.startFrame+i*m.hopFrames,endFrame:anchor.startFrame+i*m.hopFrames+m.windowFrames,rate:anchor.endFrame-anchor.startFrame}));
 }else{
  const windows=macroWindows.filter(w=>w.scaleSeconds===scale&&w.sourceHash===anchor.sourceHash&&!w.numericOnly&&w.support?.memberIds?.includes(anchor.id));
  if(windows.length!==1)return no(scale+'秒の完全な支持窓がありません。');
  const members=windows[0].support.memberIds.map(id=>byId.get(id));
  if(members.length!==scale||!members.every(eligibleRow))return no('元の支持点が一致しません。');
  obs=observeRecurrenceLong(members,{includeEvidence:true});
  if(!obs.valid)return no('この長い時間窓の反復観測は未定義です：'+obs.reason);
  supports=members.map(r=>({id:r.id,startFrame:r.startFrame,endFrame:r.endFrame,rate:r.endFrame-r.startFrame}));
 }
 const {size,eligible,recurrent}=obs.evidence;
 if(size!==supports.length||eligible.length!==size*size||recurrent.length!==size*size||
    eligible.reduce((s,v)=>s+v,0)!==obs.eligibleCells||recurrent.reduce((s,v)=>s+v,0)!==obs.recurrenceCells)
    return no('反復観測と対応証拠が一致しません。');
 return {valid:true,version:RECURRENCE_WITNESS_VERSION,observerVersion:obs.version,scale,metric:obs.distance,threshold:obs.threshold,RR:obs.RR,DET:obs.DET,LAM:obs.LAM,size,supports,eligible,recurrent};
}
export function witnessPair(model,i,j){
 if(!model?.valid||!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>=model.size||j>=model.size)return null;
 const k=i*model.size+j;
 return {a:model.supports[i],b:model.supports[j],state:!model.eligible[k]?'unknown':model.recurrent[k]?'recurrent':'nonrecurrent'};
}
export function recurrencePairAnchors(model,i,j,worldById){
 const pair=witnessPair(model,i,j);
 if(model?.scale<=1||pair?.state!=='recurrent'||pair.a.id===pair.b.id||!(worldById instanceof Map))return null;
 for(const s of [pair.a,pair.b]){
  const n=worldById.get(s.id);
  if(!n?.valid||n.notComparable||n.visualUnsupported||n.numericOnly||n.startFrame!==s.startFrame||n.endFrame!==s.endFrame)return null;
 }
 return {a:pair.a.id,b:pair.b.id,scale:model.scale,threshold:model.threshold,metric:model.metric};
}
