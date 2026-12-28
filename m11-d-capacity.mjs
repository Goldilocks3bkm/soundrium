// Read-only projection of the current ordinary (D) world's original R10
// resource policy. Counts every real asset, even hidden/comparison-invalid
// points. Demo shapes, displayed LOD and separate G2/C/T/L journals are not
// counted. No allocation, device probe, record/write or admission decision.
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_PROJECT_AUDIO_BYTES,MAX_PROJECT_METADATA_BYTES,MAX_PROJECT_ASSETS,MAX_PROJECT_FRAGMENTS} from './source-limits.mjs';
import {CAPTURE_MAX_SECONDS,CAPTURE_MAX_BYTES} from './capture-wav.mjs';
import {MAX_SHORT_PER_SCALE,MAX_RESIDUAL_ROWS,countShortRows} from './short-ledger.mjs';
import {projectMetadataBytes} from './import-preflight.mjs';

const MiB=1048576;
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const metric=(used,limit)=>Object.freeze({used,limit,remaining:Math.max(0,limit-used)});
const formatBytes=n=>n===0?'0 MiB':n>0&&n<MiB*.01?'0.01 MiB 未満':(n/MiB).toFixed(2)+' MiB';
const labels=Object.freeze({
 fragments:'完全1秒のかけら',assets:'録音の件数',audio:'元WAVの合計',
 metadata:'観測台帳（追加判定用）','metadata-minimum':'観測台帳（追加に必要な最小量）',
 'short-50':'親のない50msの粒','short-250':'親のない250msの粒',residual:'残余の観測',
 'source-bytes':'1録音のファイル容量',
});
const byteKinds=new Set(['audio','metadata','metadata-minimum','source-bytes']);
const formatValue=(kind,v)=>byteKinds.has(kind)?formatBytes(v):String(v)+(kind==='assets'||kind==='residual'?'件':'個');

function readCapacity({assets,meta,storageMode='unknown'}={},includeMetadata){
 const state=storageMode==='ready'?'ready':storageMode==='ephemeral'?'ephemeral':'unavailable';
 if(state==='unavailable')return {state};
 try{
  if(!Array.isArray(assets)||!meta||!Array.isArray(meta.hiddenSourceHashes)||!assets.every(a=>a?.file instanceof Blob&&natural(a.file.size)&&Array.isArray(a.analysis?.fragments)&&typeof a.hash==='string'))throw Error();
  // Never omit a hidden layer or derive the count from a selected scale.
  const hidden=new Set(meta.hiddenSourceHashes);
  let points=0,raw=0,hiddenAssets=0,hiddenFragments=0;
  for(const a of assets){
   points+=a.analysis.fragments.length;raw+=a.file.size;
   if(hidden.has(a.hash)){hiddenAssets++;hiddenFragments+=a.analysis.fragments.length;}
  }
  const short=countShortRows(assets),metadata=includeMetadata?projectMetadataBytes(meta,assets):null;
  if(![points,raw,short[50],short[250],short.residual].every(natural)||(includeMetadata&&!natural(metadata)))throw Error();
  return {state,hiddenAssets,hiddenFragments,metrics:Object.freeze({
   fragments:metric(points,MAX_PROJECT_FRAGMENTS),assets:metric(assets.length,MAX_PROJECT_ASSETS),
   audio:metric(raw,MAX_PROJECT_AUDIO_BYTES),metadata:includeMetadata?metric(metadata,MAX_PROJECT_METADATA_BYTES):null,
   'short-50':metric(short[50],MAX_SHORT_PER_SCALE),'short-250':metric(short[250],MAX_SHORT_PER_SCALE),residual:metric(short.residual,MAX_RESIDUAL_ROWS),
  }),sourceLimits:{seconds:MAX_SOURCE_SECONDS,bytes:MAX_SOURCE_BYTES},
   directCaptureLimits:{seconds:CAPTURE_MAX_SECONDS,bytes:CAPTURE_MAX_BYTES}};
 }catch{return {state:'unavailable'};}
}
// Exact API kept for explicit inspection/tests. The ordinary menu path never
// serializes observation rows; it discloses a not-yet-measured metadata value.
export function readDWorldCapacity(options){return readCapacity(options,true);}
export function readDWorldCapacityLight(options){return readCapacity(options,false);}

/** Capture the actual rejection only (not a guess from current usage). The
 * UI is not an authority over import, and a stale/other failure cannot be
 * reclassified as a capacity rejection using mere estimates. */
export function summarizeDImportIssue(error){
 if(!error||error.name==='AbortError')return null;
 const message=typeof error.message==='string'&&error.message?error.message:'WAVを読み込めませんでした。';
 const checks=Array.isArray(error.capacityDetails)?error.capacityDetails.filter(c=>
  c&&Object.hasOwn(labels,c.kind)&&[c.used,c.added,c.limit].every(natural)&&c.used+c.added>c.limit).map(c=>({kind:c.kind,used:c.used,added:c.added,limit:c.limit})):[];
 return {message,checks};
}
export function capacityCheckLines(issue){
 return (issue?.checks??[]).map(c=>{
  const v=n=>formatValue(c.kind,n),limit=v(c.limit);
  return labels[c.kind]+'：'+(c.kind==='source-bytes'?'選択 '+v(c.added):c.kind==='metadata-minimum'?'既存台帳と追加枠 '+v(c.used)+' ＋ 必要最小 '+v(c.added):c.kind==='metadata'?'判定対象 '+v(c.used):'その時点 '+v(c.used)+(c.added?' ＋ 追加 '+v(c.added):''))+' → '+v(c.used+c.added)+' / 上限 '+limit;
 });
}
const el=(doc,tag,t,cls)=>{const e=doc.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
function detailText(kind,m){
 const v=n=>formatValue(kind,n);
 return labels[kind]+'：'+v(m.used)+' / '+v(m.limit)+'（残り '+v(m.remaining)+'）';
}
const detailLine=(doc,kind,m)=>el(doc,'div',detailText(kind,m));
function afterPaint(doc,work){
 // One animation-frame callback is before paint. The second leaves a full
 // rendering opportunity for the opened details and its "measuring" label.
 const win=doc.defaultView;
 if(typeof win?.requestAnimationFrame==='function')win.requestAnimationFrame(()=>win.requestAnimationFrame(work));
 else setTimeout(work,0);
}
export function mountDWorldCapacity(container,data,{issue=null,getMetadataBytes,isCurrent=()=>true,canMeasure=()=>true,scheduleAfterPaint=work=>afterPaint(container.ownerDocument,work)}={}){
 const doc=container.ownerDocument,card=el(doc,'div',undefined,'info-card m11-d-capacity');
 card.setAttribute('aria-label','今の世界の保存枠');
 card.append(el(doc,'b','今の世界の保存枠（通常の世界）'));
 const appendIssue=()=>{
  if(!issue)return;
  const reason=el(doc,'div',undefined,'m11-d-import-issue');
  reason.append(el(doc,'b','この画面で最後に拒否された追加の理由'),el(doc,'p',issue.message));
  for(const t of capacityCheckLines(issue))reason.append(el(doc,'div',t));
  reason.append(el(doc,'p','そのときの判定です。別の音や今の世界への追加結果を保証するものではありません。','note'));card.append(reason);
 };
 const metrics=data?.metrics;
 if(!metrics){card.append(el(doc,'p','端末の世界を照合できていないため、使用量はまだ確認できません。','note'));appendIssue();container.append(card);return card;}
 const f=metrics.fragments;
 card.append(el(doc,'div','音のかけら '+f.used+' / '+f.limit+' 個　残り '+f.remaining+' 個（完全1秒窓）'));
 const bar=el(doc,'progress');bar.max=f.limit;bar.value=Math.min(f.limit,f.used);bar.setAttribute('aria-label','完全1秒のかけらの使用量');
 bar.style.width='100%';card.append(bar);
 card.append(el(doc,'p',(data.state==='ephemeral'?'一時表示中の実データ（端末に未保存）。':'照合済みの世界にある実データ。')+'非表示の録音 '+data.hiddenAssets+' 件・'+data.hiddenFragments+' 個も含みます。','note'));
 card.append(detailLine(doc,'audio',metrics.audio));
 const fullNote=el(doc,'p',undefined,'note');
 const full=Object.keys(metrics).filter(k=>metrics[k]?.remaining===0);
 function refreshFull(){
  fullNote.hidden=!full.length;
  fullNote.textContent=full.length?'上限に達した項目：'+full.map(k=>labels[k]).join('、')+'。非表示にしても保存枠は増えません。':'';
 }
 refreshFull();card.append(fullNote);
 const detail=el(doc,'details');detail.append(el(doc,'summary','原音・台帳・短い粒の保存枠を見る'));
 detail.append(detailLine(doc,'assets',metrics.assets),detailLine(doc,'audio',metrics.audio));
 const unmeasured=labels.metadata+'：未計測（上限 '+formatBytes(MAX_PROJECT_METADATA_BYTES)+'）';
 const metadataLine=metrics.metadata?detailLine(doc,'metadata',metrics.metadata):el(doc,'div',unmeasured);
 metadataLine.setAttribute('role','status');detail.append(metadataLine);
 for(const k of ['short-50','short-250','residual'])detail.append(detailLine(doc,k,metrics[k]));
 if(!metrics.metadata&&typeof getMetadataBytes==='function'){
  let generation=0,done=false;
  const active=()=>detail.open&&card.parentNode===container&&isCurrent()&&card.isConnected!==false;
  detail.addEventListener('toggle',()=>{
   const mine=++generation;
   if(done)return;
   if(!detail.open){metadataLine.textContent=unmeasured;return;}
   if(!active())return;
   if(!canMeasure()){metadataLine.textContent=unmeasured+'。録音・保存の終了後に詳細を開き直してください。';return;}
   metadataLine.textContent=labels.metadata+'：計測中…';
   scheduleAfterPaint(()=>{
    if(mine!==generation||!active())return;
    if(!canMeasure()){metadataLine.textContent=unmeasured+'。録音・保存の終了後に詳細を開き直してください。';return;}
    let bytes=null;try{const n=getMetadataBytes();if(natural(n))bytes=n;}catch{}
    // Never publish into a closed/replaced panel or after a world change.
    if(mine!==generation||!active())return;
    if(bytes===null){metadataLine.textContent=labels.metadata+'：計測できません（上限 '+formatBytes(MAX_PROJECT_METADATA_BYTES)+'）';return;}
    const result=metric(bytes,MAX_PROJECT_METADATA_BYTES);done=true;
    metadataLine.textContent=detailText('metadata',result);
    if(result.remaining===0&&!full.includes('metadata')){full.push('metadata');refreshFull();}
   });
  });
 }
 detail.append(el(doc,'p','1録音のWAV：最大 '+data.sourceLimits.seconds+'秒・'+formatBytes(data.sourceLimits.bytes)+'。通常のマイク録音：最大 '+data.directCaptureLimits.seconds+'秒・'+formatBytes(data.directCaptureLimits.bytes)+'（世界の残り容量でも制限）。','note'));
 detail.append(el(doc,'p','完全1秒の残りが0でも、1秒未満の録音は短い粒・残余や他の保存枠次第です。親のある短い区間はここで重複計上しません。台帳量は追加判定用のJSONバイト数で、端末の実空き容量ではありません。','note'));
 card.append(detail);
 appendIssue();
 card.append(el(doc,'p','この枠は通常の世界への追加の制限。散歩録音・時間標本の独立台帳とは別です。残りがあっても実際の追加・保存を保証しません。','note'));
 container.append(card);return card;
}
