// Import result is independent of the pending File/Blob. Only the durable store
// can attest to a successful write. A timed-out commit is never a rollback.
export const IMPORT_OUTCOMES=Object.freeze({
 NOT_ADDED:'not-added', UNKNOWN:'unknown', SAVED:'saved', SAVED_VIEW_ERROR:'saved-view-error',
 TEMPORARY:'temporary', TEMPORARY_VIEW_ERROR:'temporary-view-error'
});
const O=IMPORT_OUTCOMES;
export function classifyImportOutcome({durable=false,displayed=false,adopting=false,temporary=false,errorCode=null}={}){
 if(durable)return displayed?O.SAVED:O.SAVED_VIEW_ERROR;
 if(errorCode==='write-uncertain')return O.UNKNOWN;
 if(temporary&&(displayed||adopting))return displayed?O.TEMPORARY:O.TEMPORARY_VIEW_ERROR;
 return O.NOT_ADDED;
}
const messages={
 [O.NOT_ADDED]:'世界には追加していません。',
 [O.UNKNOWN]:'端末保存の成否を確認できません。まだ追加・破棄せず、この画面で保存を確かめてね。',
 [O.SAVED]:'元録音と観測を端末に保存しました。',
 [O.SAVED_VIEW_ERROR]:'端末保存は完了しましたが、景色の表示に失敗しました。録音の保存を確認してから世界を開き直せます。',
 [O.TEMPORARY]:'この画面の世界に追加しました。端末には保存されていません。元WAVを手元に保存してね。',
 [O.TEMPORARY_VIEW_ERROR]:'一時表示の更新に失敗しました。画面内の追加状態を断定できません。元WAVを手元に保存してね。'
};
export function importOutcomeNotice(outcome,{held=false}={}){
 const valid=Object.hasOwn(messages,outcome);return (messages[valid?outcome:O.UNKNOWN])+(held?' 元WAVはこの画面で保持しています。':'');
}
export function importPendingActions(outcome,held,{reconciled=false,revisionConflict=false}={}){
 const unknown=outcome===O.UNKNOWN;return Object.freeze({download:!!held,recheck:!!held&&(unknown||outcome===O.SAVED_VIEW_ERROR),add:!!held&&outcome===O.NOT_ADDED&&!revisionConflict,discard:!!held&&!unknown&&!revisionConflict,release:!!held&&(outcome===O.SAVED||reconciled===true&&!revisionConflict)});
}
