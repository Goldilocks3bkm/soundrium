// A history view is not a running stopwatch and never starts the microphone.
// The original journal remains the only authority; no deletions or byte edits.
import {existingResolver,scanEpochs,displayEpoch} from '../m11-live-v4/live-service.mjs';
export function sortRecordingHistory(epochs){
 if(!Array.isArray(epochs))throw TypeError('recording list required');
 return [...epochs].sort((a,b)=>(b.startedAt??0)-(a.startedAt??0)||String(a.sessionId).localeCompare(String(b.sessionId))||String(a.epoch).localeCompare(String(b.epoch)));
}
export function recordingLabel(e){
 if(!e)return '録音なし';const n=Math.floor(e.seconds),minutes=Math.floor(n/60),seconds=n%60,fraction=e.seconds-n;
 const state={complete:'保存済み',interrupted:'中断・末尾不明',open:'途中まで保存・確認待ち'}[e.state]??'確認待ち';
 const suffix=fraction>0?'.'+String(Math.floor(fraction*1000000+1e-7)).padStart(6,'0').replace(/0+$/,''):'';return `${minutes}分${String(seconds).padStart(2,'0')}${suffix}秒・${state}`;
}
export async function readRecordingHistory(factory,keyRange){
 const ro=await existingResolver(factory,keyRange);try{const s=await scanEpochs(ro),epochs=sortRecordingHistory(s.epochs.map(m=>({...displayEpoch(m),startedAt:m.startedAt})));return {epochs,open:epochs.filter(x=>x.state==='open')};}finally{await ro?.close?.();}
}
