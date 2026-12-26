import {MOMENT_VERSION,validateTextureMoments} from './common-texture-moments.mjs';
import {VERSION} from './common-observer.mjs';
import {mountCommonGarden} from './common-garden-ui.mjs';
import {mountCommonReceipts} from './common-receipt-ui.mjs';
const scales=[50,250,1000,5000,30000],T=16000,svgNS='http://www.w3.org/2000/svg';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
const fmt=(v,d=4)=>Number.isFinite(v)?v.toFixed(d):'未定義';
const why={incomplete_nominal_source_support:'完全な元区間がありません。',common_band_resampling_unsupported:'この元レートは共通帯域研究版の対応範囲外です。',insufficient_complete_filtered_stft_support:'フィルタ後の完全な観測支持が不足しています。',filter_support_outside_nominal_window:'前後のフィルタ支持が元区間を越えるため未計測です。',research_compute_budget:'計算量上限を超えています。短い尺度を選んでね。',research_source_span_budget:'原音の読み取りメモリ上限を超えています。短い尺度を選んでね。',no_positive_mass:'帯域内の実測パワーがありません。分布は未定義です。',median_support_unavailable:'中央値の前後9点・周波数9点の支持が足りません。'};
const reason=s=>why[s]||s||'未定義';
function section(root,title){const c=el('div',null,'info-card');c.append(el('b',title));root.append(c);return c;}
const line=(c,k,v)=>c.append(el('div',k+'：'+v));
function svgEl(tag,attrs){let x=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));return x;}
function histogram(values,title){
 const wrap=el('div'),svg=svgEl('svg',{viewBox:'0 0 320 116',width:'100%',role:'img','aria-label':title+'、正規化帯域質量分布、縦軸0〜100%、左が低域'});
 svg.append(svgEl('path',{d:'M 4 6 V 106 H 316 M 4 56 H 316',fill:'none',stroke:'#868778','stroke-width':.7,'stroke-opacity':.5}));
 const dx=312/values.length;
 for(let i=0;i<values.length;i++){const x=values[i];const b=svgEl('rect',{x:4+i*dx+.3,y:106-x*100,width:Math.max(.4,dx-.6),height:x*100,rx:.4,fill:values.length===64?'#6b967f':values.length===32?'#648ba2':'#ad8a59'});
 const t=svgEl('title',{});t.textContent=(i+1)+'帯域: '+fmt(100*x,2)+'%';b.append(t);svg.append(b);}
 wrap.append(el('b',title),svg,el('div','低域 → 高域 / 共通縦軸 0〜100%','note'));return wrap;
}
function segmented(h){
 const svg=svgEl('svg',{viewBox:'0 0 320 30',width:'100%',role:'img','aria-label':'H '+fmt(h.H*100,2)+'%, P '+fmt(h.P*100,2)+'%, 残差 '+fmt(h.R*100,2)+'%'});
 let x=0;for(const [k,col] of [['H','#759c8e'],['P','#cc9a6c'],['R','#9992be']]){let w=320*h[k];svg.append(svgEl('rect',{x,y:2,width:w,height:26,fill:col}));x+=w;}
 return svg;
}
function renderResult(root,r,supplement=null){
 root.replaceChildren();const base=section(root,'共通帯域の観測（独立研究版）');
 line(base,'測定版',VERSION);if(!r.valid){line(base,'未計測',reason(r.reason));return;}
 const s=r.support;
 line(base,'元WAV SHA-256照合済み',r.sourceHash);
 line(base,'元レート',s.rate+' Hz → 計測用16 kHz（原音は変更なし）');
 line(base,'名目区間',fmt(s.nominalStartTargetFrame/T,4)+'–'+fmt(s.nominalEndTargetFrame/T,4)+'秒');
 line(base,'使用したフィルタ込み元PCM支持','['+s.sourceStartFrame+', '+s.sourceEndFrame+') samples @ '+s.rate+'Hz');
 line(base,'STFT支持','['+s.startTargetFrame+', '+s.endTargetFrame+') @16kHz / '+s.stftCount+'枚 / '+s.windowTargetFrames+' sample / hop '+s.hopTargetFrames);
 base.append(el('p','両端193 target sampleを保護。支持の無いところを埋めず、前後の元PCM範囲を検証しました。他の録音・レートとの距離は未検証のため計算しません。','note'));
 const texture=section(root,'音色の形：同じ観測を3段で読む');
 if(!r.texture?.valid)line(texture,'未定義',reason(r.texture?.reason));
 else{
  const q=r.texture;for(const [k,title] of [['p64','64帯域・細部'],['p32','32帯域・隣接2個の和'],['p8','8帯域・隣接4個の和']])texture.append(histogram(q[k],title));
  line(texture,'平均帯域パワー（20〜7000Hz）',q.meanInBandPower.toExponential(6));line(texture,'窓付き全帯域パワー',q.meanAllPower.toExponential(6));
  line(texture,'配分の質量誤差',q.assignmentRelativeError.toExponential(3));line(texture,'FFTのParseval相対誤差',q.fftParsevalMaxRelativeError.toExponential(3));
  texture.append(el('p','各分布の総和は1。幅の違う帯域を同じ縦軸で表示。粗い帯域に寄せるほど中の違いが見えなくなります。音量やSPLとは別の量です。','note'));
 }
 const moments=section(root,'補足音色：線形周波数の実質量');
 line(moments,'補足観測版',MOMENT_VERSION);
 if(supplement?.valid){line(moments,'重心',fmt(supplement.centroidHz,2)+' Hz');line(moments,'スペクトル幅',fmt(supplement.spreadHz,2)+' Hz');line(moments,'平坦度',supplement.flatness>0&&supplement.flatness<1e-5?supplement.flatness.toExponential(3):fmt(supplement.flatness,6));}
 else line(moments,'未定義','有効な補足計測なし');
 moments.append(el('p','同じ完全支持STFTの線形周波数パワー（20≤f<7000Hz）を集約した統計。平坦度は正規化bin質量の幾何平均÷算術平均（数値floor 10⁻¹⁵/binCount）。既存の64帯域距離・地形座標・証書指紋には加えません。','note'));
 const mor=section(root,'形態 H / P / 残差：窓全体の直接STFT');
 if(!r.hpr?.valid)line(mor,'未定義',reason(r.hpr?.reason));
 else{
  const h=r.hpr;mor.append(segmented(h));line(mor,'H（時間方向の連続）',fmt(h.H*100,2)+'%');line(mor,'P（周波数方向の連続）',fmt(h.P*100,2)+'%');line(mor,'R（残差）',fmt(h.R*100,2)+'%');line(mor,'適格非ゼロセル',h.cells);
  line(mor,'中心部パワー質量',h.mass.toExponential(6));
  line(mor,'9×9 中央値・margin2 の実時間支持上限',fmt(s.medianFullTimeSupportUpperSeconds,5)+'秒');
 }
 mor.append(el('p','短窓の平均ではなく選んだ元区間から直接計算する、音響形態の診断値です。音源・楽器・場所の分類ではありません。','note'));
}
export function mountCommonObserver(root,{asset,currentAsset,getAssets,readCore,allow=()=>true,onBack,WorkerCtor=globalThis.Worker,timeoutMs=60000,receiptFactory=globalThis.indexedDB,receiptStore}){
 let job=null,serial=0,disposed=false;
 const rate=asset.analysis?.sampleRate,frameCount=asset.analysis?.frameCount,channels=asset.analysis?.channels,hash=asset.hash,blob=asset.file;
 const trusted=typeof hash==='string'&&/^[0-9a-f]{64}$/.test(hash)&&Number.isSafeInteger(rate)&&rate>0&&Number.isSafeInteger(frameCount)&&frameCount>0&&Number.isSafeInteger(channels)&&channels>=1&&channels<=8&&blob instanceof Blob;
 const choose=el('select');choose.id='commonScale';choose.setAttribute('aria-label','共通帯域の観測尺度');
 for(const scale of scales){const o=el('option',scale<1000?scale+'ミリ秒':scale/1000+'秒');o.value=String(scale);choose.append(o);}
 choose.value='1000';
 const index=el('input');index.id='commonWindow';index.type='number';index.min='1';index.step='1';index.value='1';index.setAttribute('aria-label','元区間の番号');
 const description=el('p',null,'note'),status=el('p','まだ観測していません。','note');status.id='commonStatus';status.setAttribute('role','status');
 const result=el('div');result.id='commonResult';const run=btn('この元音区間を観測する',()=>start());run.id='commonRun';const cancelButton=btn('観測を中断',()=>cancel('観測を中断しました。'));cancelButton.id='commonCancel';
 const nav=btn('録音の層へ戻る',()=>{cancel();onBack?.()});
 const card=section(root,'元音の共通帯域・直接観測');
 const scaleLabel=el('label','尺度 ');scaleLabel.append(choose);const indexLabel=el('label','区間番号 ');indexLabel.append(index);
 card.append(el('p','元WAVをそのまま読み、別の定規で測る試験機能です。結果はこの画面だけ。保存地図・観測台帳・譜面・元音は変更しません。','note'),scaleLabel,indexLabel,description,run,cancelButton,status);root.append(result);
 const descriptor={hash,sampleRate:rate,frameCount,channels};
 const garden=mountCommonGarden(root,{asset:descriptor,sameAsset,allow});
 const receiptPanel=mountCommonReceipts(root,{asset:descriptor,sameAsset,allow,canObserve:()=>!job&&allow()&&sameAsset(),replay:startReceipt,getAssets,readCore,factory:receiptFactory,store:receiptStore});
 root.append(nav);
 function windows(){return trusted?Math.floor(frameCount*1000/(rate*Number(choose.value))):0;}
 function selected(){const i=Number(index.value),n=windows(),ms=Number(choose.value);return scales.includes(ms)&&Number.isSafeInteger(i)&&i>=1&&i<=n?{scaleMs:ms,startTargetFrame:(i-1)*ms*T/1000}:null;}
 function sameAsset(){const a=currentAsset();return a?.hash===hash&&a?.file===blob&&a.analysis?.sampleRate===rate&&a.analysis?.frameCount===frameCount&&a.analysis?.channels===channels;}
 function update(){
  let n=windows(),s=selected();index.max=String(Math.max(1,n));description.textContent=n===0?'完全な区間がありません。':s?fmt(s.startTargetFrame/T,3)+'–'+fmt(s.startTargetFrame/T+s.scaleMs/1000,3)+'秒 / '+n+'区間（末尾不足は除外）':'1〜'+n+'の完全区間を選んでね。';
  choose.disabled=!!job;index.disabled=!!job;run.disabled=!trusted||!s||!!job||!allow()||!sameAsset()||typeof WorkerCtor!=='function';cancelButton.disabled=!job;receiptPanel.update();
 }
 function finish(message){if(job){clearTimeout(job.timer);job.worker.terminate();job=null;}status.textContent=message||'';if(!disposed)update();}
 function cancel(message='観測を終了しました。元のデータは変更していません。'){if(job)finish(message);}
 choose.onchange=()=>{index.value='1';result.replaceChildren();status.textContent='まだ観測していません。';garden.setScale(Number(choose.value));update();};
 index.oninput=()=>{result.replaceChildren();status.textContent='まだ観測していません。';update();};
 function startReceipt(receipt){
  if(disposed||job||!trusted||!allow()||!sameAsset())return;
  if(receipt.sourceHash!==hash||receipt.sampleRate!==rate||receipt.frameCount!==frameCount||receipt.channels!==channels)return;
  choose.value=String(receipt.scaleMs);choose.onchange();index.value=String(receipt.startTargetFrame/(16*receipt.scaleMs)+1);update();
  start(receipt);
 }
 function start(receipt=null){
  let s=selected();if(disposed||job||!s||!trusted||!allow()||!sameAsset())return;
  result.replaceChildren();let worker;
  try{worker=new WorkerCtor('./common-observer-worker.mjs',{type:'module'});}catch(e){status.textContent='専用Workerを開始できません。主画面での代替計算は行いません。';return;}
  const id=++serial;job={worker,id,timer:setTimeout(()=>finish('観測時間の上限です。短い尺度を試してね。'),timeoutMs)};
  status.textContent=receipt?'保存済み証書を原WAVから再観測して照合中…':'元WAVの照合と観測を実行中…';update();
  worker.onmessage=({data:d})=>{
   if(disposed||job?.id!==id||d.id!==id)return;
   if(!sameAsset()||!allow()){finish('元録音または作業状態が変わったため結果を破棄しました。');return;}
   if(d.version!==VERSION||d.error){finish(d.error?'観測できませんでした：'+d.error:'観測版が一致しません。');return;}
   if(receipt&&(d.verificationStatus!=='matched-fresh-observation'||d.receiptId!==receipt.id)){
    finish('保存済み観測証書と一致しないため、庭へ戻しませんでした。');receiptPanel.notify('観測証書の照合結果：'+({'different-result':'指紋の不一致','unavailable':'元音の計測不能','source-metadata-mismatch':'元音情報の不一致'}[d.verificationStatus]||'照合失敗'));return;
   }
   const r=d.result;if(!r||r.version!==VERSION||(r.valid&&(r.sourceHash!==hash||r.support?.rate!==rate||r.support?.sourceFrameCount!==frameCount||r.support?.sourceChannels!==channels||r.support?.nominalStartTargetFrame!==s.startTargetFrame||r.support?.nominalEndTargetFrame!==s.startTargetFrame+s.scaleMs*T/1000))){finish('観測範囲または元WAVが一致しません。');return;}
   let supplement=null;
   if(r.valid&&d.supplement){try{validateTextureMoments(d.supplement,r);supplement=d.supplement;}catch{supplement=null;}}
   finish(r.valid?'観測完了。保存された世界は変更していません。':'この元区間は未計測です。');renderResult(result,r,supplement);
   if(r.valid&&r.texture?.valid){
    let added=false;const save=btn('観測証書を保存',async()=>{if(!added||save.disabled||disposed||!sameAsset()||!allow())return;save.disabled=true;const ok=await receiptPanel.saveObservation(r);if(!disposed&&!ok)save.disabled=false;});save.id='commonReceiptSave';save.disabled=true;
    const keep=btn('この観測を仮の観測庭へ残す',()=>{added=garden.add(r,supplement);save.disabled=!added;});keep.id='commonGardenKeep';
    result.append(keep,save);
    if(receipt){added=garden.add(r,supplement);save.disabled=!added;receiptPanel.notify(added?'証書と一致した新しい実測値だけを庭へ戻しました。':'一致した観測値を庭へ追加できませんでした。');}
   }
  };
  worker.onerror=()=>{if(job?.id===id)finish('観測Workerでエラーが発生しました。');};
  worker.onmessageerror=()=>{if(job?.id===id)finish('観測結果を受信できません。');};
  try{worker.postMessage({id,request:{blob,sourceHash:hash,...s,receipt,expectedMetadata:{sampleRate:rate,frameCount,channels,layout:asset.analysis.layout,sourceByteLength:asset.analysis.sourceByteLength}}});}catch(e){finish('元WAVをWorkerに渡せませんでした。');}
 }
 if(typeof WorkerCtor!=='function')status.textContent='この端末では専用Workerが使えません。';
 update();return {cancel,destroy(){disposed=true;cancel();garden.destroy();receiptPanel.destroy();}};
}
