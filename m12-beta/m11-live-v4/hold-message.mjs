// Presentation only: preserve the actual named error instead of an empty status.
export function holdMessage(e){
 const name=typeof e?.name==='string'?e.name:'',message=typeof e?.message==='string'?e.message.trim():'';
 if(name==='QuotaExceededError')return '保存領域の容量制限に達しました。保存状態を再照合してください。';
 if(message)return message;
 if(name==='AbortError')return '保存または観測処理が中断されました（AbortError）。現在の世界を保持し、保存状態を再照合してください。';
 return name&&name!=='Error'?'処理を保留しました（'+name+'）。保存状態を再照合してください。':'処理を完了できませんでした。保存状態を再照合してください。';
}
