// Explicit recording limit only. All resource, receipt and device gates remain authoritative.
const integer = value => typeof value==='string' && /^\d{1,4}$/.test(value) ? Number(value) : Number.NaN;
export function parseCaptureDuration(minutes,seconds){
 const m=integer(minutes),s=integer(seconds),total=m*60+s;
 if(!Number.isInteger(m)||m<0||m>120||!Number.isInteger(s)||s<0||s>59||total<1||total>7200)throw Error('録音時間は1秒から120分までを、分・秒の範囲で指定してください。');
 return total;
}
export function durationFields(total){
 if(!Number.isInteger(total)||total<1||total>7200)throw Error('録音時間の範囲を確認してください。');
 return {minutes:String(Math.floor(total/60)),seconds:String(total%60),total};
}
