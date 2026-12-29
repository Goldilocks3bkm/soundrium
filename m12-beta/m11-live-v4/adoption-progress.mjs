// Presentation only: progress is scoped to the current phase, not a prediction
// of overall adoption time. Unknown totals remain indeterminate.
const labels=Object.freeze({
 'verify-origin':'録音台帳の記録を照合中',
 'hash-origin':'原音の全バイトを照合中',
 'verify-reference':'原音参照を照合中',
 'verify-reference-chain':'原音台帳の連続性を照合中',
 'verify-reference-bytes':'原音参照の全バイトを照合中',
 'raw-reference-staging':'原音は台帳に保持したまま、世界への追加を準備中',
 'raw-reference-staged':'原音の参照を保全しました。観測を準備中',
 'ruler-reference':'共有する音響の定規を観測中',
 'ruler-registration-preflight':'共有する音響の定規を確認中',
 'ruler-registration-pending':'音響の定規と原音を照合中',
 'ruler-frozen':'共有する音響の定規を確定しました',
 'hash':'原音を照合中',
 'observe':'世界に加える1秒ごとの観測を解析中（暫定）',
 'verify-complete-hash':'確定観測と元の原音を照合中',
 'verify-source':'保存された観測と原音を照合中',
 'publication-reobserve':'確定前の独立した再観測中',
 'publication-reobserve-hash':'独立した再観測のため原音を照合中',
 'published-awaiting-ack':'世界の保存を確定。再読込みを照合中',
 'verify-export':'原音の書出しを照合中',
 'stream-wav':'WAVを書出し中',
 'portable-export':'分割原音を書出し中',
});
export function describeLiveProgress(p){
 const fraction=Number.isFinite(p?.done)&&Number.isFinite(p?.total)&&p.total>0&&p.done>=0&&p.done<=p.total?p.done/p.total:null;
 const label=labels[p?.stage]??'観測・照合中';
 // A phase may restart for another source. Do not call 100% "complete".
 return {fraction,label:label+(fraction===null?'':'（この工程 '+Math.floor(fraction*100)+'%）')};
}
