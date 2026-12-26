import {renderDirectBloom} from './direct-bloom-ui.mjs';
import {PROBE_VERSION,PROBE_TIMEOUT_MS,probeRows} from './observer-probe.mjs';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const fmt=(n,d=3)=>Number.isFinite(n)?n.toFixed(d):'未定義';
function line(card,label,value){card.append(el('div',label+'：'+value));}
function section(root,title){const c=el('div',null,'info-card');c.append(el('b',title));root.append(c);return c;}
function details(root,title,lines){const d=el('details');d.append(el('summary',title));for(const text of lines)d.append(el('p',text));root.append(d);}
const why={
 'stored short Level mismatch':'既存Levelと元PCMの照合差があるため予測を保留',
 'unsupported exact interval':'完全窓ではない・支持不明',
 'insufficient complete filtered samples':'完全フィルタ支持が不足',
 '100Hz exact native lattice unavailable; no approximate grid':'100Hzの厳密格子に対応しない元rate',
 'observedZero':'実測ゼロ',
 'constant filtered envelope':'定数包絡',
 'fewer than three supported candidate periods':'3周期以上の支持なし',
 'insufficient valid lag pairs or paired variance':'有効対数または分散不足',
 'zero observed envelope support':'実測包絡支持に非ゼロなし',
 'insufficient contiguous complete prior windows':'連続する過去の完全窓が5個未満',
 'target support unavailable':'対象の比較域・支持未定義',
 'incompatible target or unsupported issuance':'評価対象または基準が比較不能'
};
const reason=r=>why[r]??r??'未定義';
function renderResult(root,r){
 root.replaceChildren();const t=r.target,base=section(root,'元WAV・支持（別版）');
 line(base,'元WAV SHA-256確認',r.sourceHash);
 line(base,'対象区間',fmt(t.startFrame/t.sourceRate)+'–'+fmt(t.endFrame/t.sourceRate)+'秒 ／ '+t.startFrame+'–'+t.endFrame+' frames @ '+t.sourceRate+'Hz');
 line(base,'観測ID',t.id);
 details(base,(t.shortOrigin?'確定した短窓ID':'確定した原1秒支持ID')+'（'+t.memberIds.length+'件）',t.memberIds);
 if(t.shortOrigin){
  line(base,'元短窓の由来',t.shortOrigin==='stored-tail'?'保存末尾の観測':'照合済み一時観測頁');
  if(t.parentIds?.length)details(base,'対応する原1秒親ID',t.parentIds);else line(base,'親支持','親のない完全な末尾窓');
  if(r.storedLevelComparison)line(base,'既存Levelとの独立照合',r.storedLevelComparison.same?'RMS・Peak・参照以上の割合が一致（丸め許容内）':'数値差あり（既存値は変更しません）');
 }
 const q=r.levelShape,l=section(root,'Level：元サンプル（未校正dBFS）');
 if(!q.valid)line(l,'未定義',reason(q.reason));
 else{
  line(l,'観測版',q.version);line(l,'RMS / dBFS',fmt(q.level.rms,6)+' / '+fmt(q.level.rmsDb,2));
  line(l,'Peak / Crest',fmt(q.level.peak,6)+' / '+fmt(q.level.crest));
  line(l,'フルスケール参照以上',q.level.referenceOverCount+'/'+q.level.sampleCount+' ('+fmt(q.level.referenceOverFraction*100,3)+'%)');
  line(l,'ゼロ',q.level.observedZero?'実測ゼロ':'非ゼロの実測');
 }
 const shape=section(root,'Shape：25ms Hann² / 約10ms hop');
 if(!q.shape?.valid)line(shape,'未定義',reason(q.shape?.reason));
 else {
  const s=q.shape;
  line(shape,'CV / 相対Quiet ≤10%',fmt(s.cv)+' / '+fmt(s.quietFraction*100,1)+'%');
  line(shape,'包絡支持',s.bins.length+'点、'+s.support.analysisStartFrame+'–'+s.support.analysisEndFrame+' frames');
  line(shape,'ピーク群（≥50%）',s.peakGroups.length+'個');
  for(const [k,label] of [['attack','Attack 10–90%'],['decay','Decay 90–10%']]){const v=s[k];
   line(shape,label,v.status==='bracketed'?fmt(v.lowerSeconds)+'–'+fmt(v.upperSeconds)+'秒（標本間の括弧）':'窓端打ち切り・未解決（時間は未定義）');}
  details(shape,'ピーク群の支持',s.peakGroups.map(g=>s.bins[g.first].startFrame+'–'+s.bins[g.last].endFrame+' frames / peak '+s.bins[g.peak].centerFrame+' / '+(g.leftCensored||g.rightCensored?'境界で打ち切り':'窓内群')));
 }
 shape.append(el('p','相対Quietは包絡点数の割合。物理的な無音時間や発音位置ではありません。','note'));
 const rh=section(root,'Rhythm：100Hz AA電力包絡（旧20Hzとは別）'),v=r.rhythm;
 line(rh,'観測版',v.version);line(rh,'状態',v.valid?(v.periods.length?'周期候補あり':'適格支持内で候補なし'):reason(v.reason));
 if(v.support?.observedSamples!=null)line(rh,'フィルタ・支持',v.support.observedSamples+'点 ／ '+v.support.filterFrames+' frames FIR ／ '+(v.support.analysisStartFrame??'—')+'–'+(v.support.analysisEndFrame??'—')+' frames');
 if(v.valid){details(rh,'周期候補（全'+v.periods.length+'件）',v.periods.map(p=>fmt(p.periodSeconds)+'秒 · ACF '+fmt(p.acf)+' · '+p.validPairs+'対 · '+fmt(p.cycles,1)+'周期以上の支持'));}
 if(t.shortOrigin)rh.append(el('p','50/250msではこの周期候補の最短100ms×3周期とフィルタ支持を満たせません。未定義であり、周期がないという意味ではありません。','note'));
 rh.append(el('p','100Hzは内部包絡の標本率。元PCM電力を80ms正値FIRで低域化し、完全支持のみ。候補の上限10Hz、BPMの推定ではありません。','note'));
 const pred=section(root,'予測の基準比較：保存Texture分布'),p=r.prediction,i=p.issue;
 pred.append(el('p','後から再計算した現在の比較です。録音時点の予測発行を再現したとは扱いません。','note'));
 line(pred,'比較の根拠',p.basis);line(pred,'対象ID',t.id);line(pred,'対象開始・過去切断',fmt(i.support?.cutoffFrame/t.sourceRate)+'秒（'+(i.support?.cutoffFrame??'—')+' frames）');
 line(pred,'過去の連続完全支持',String(i.support?.historyCount??0)+'窓（最大20、同源・同尺度・同比較域）');
 if(!i.valid)line(pred,'未定義',reason(i.reason));
 else if(!p.score.valid)line(pred,'未評価',reason(p.score.reason));
 else for(const [k,label] of [['previous','直前値'],['mean','過去平均'],['median','過去中央値']])line(pred,label+' Hellinger誤差',fmt(p.score.errors[k],6));
 if(t.comparisonDomain)details(pred,'比較領域', [t.comparisonDomain]);
 if(i.support?.historyIntervals?.length)details(pred,'過去の窓・全原支持ID（'+i.support.historyIntervals.length+'窓）',
  i.support.historyIntervals.flatMap((row,j)=>[row.id+' ／ '+row.startFrame+'–'+row.endFrame+' frames',...(p.historyMemberIds[j]??[])]));
 pred.append(el('p','予測誤差は独立した観測。希少性・再訪・測定距離・地形には反映しません。','note'));
}
export function mountObserverProbe(root,{asset,selectedId,shortContext=null,onBack,currentAsset,canBloom=()=>false,onBloom=()=>{},allow=()=>true,WorkerCtor=globalThis.Worker,timeoutMs=PROBE_TIMEOUT_MS}){
 let job=null,serial=0,disposed=false;const rows=probeRows(asset.analysis),short=!!shortContext,choices=short?[shortContext.target].filter(Boolean):rows;
 const status=el('p','まだ観測していません。','note');status.setAttribute('role','status');
 const results=el('div'),bar=el('progress');bar.max=1;bar.value=0;bar.setAttribute('aria-label','元音の追加観測進捗');
 const choose=el('select');choose.setAttribute('aria-label',short?'選択済みの原短窓':'元の1秒区間');
 for(const f of choices){const o=el('option',fmt(f.start,short?3:1)+'–'+fmt(f.end,short?3:1)+'秒');o.value=f.id;choose.append(o);}
 if(choices.some(f=>f.id===selectedId))choose.value=selectedId;
 const scale=el('select');scale.setAttribute('aria-label','観測尺度');
 for(const n of short?[shortContext.target.scaleMs/1000]:[1,5,30]){const o=el('option',short?Math.round(n*1000)+'ms':n+'秒'+(n>1?'（同区間を含む完全ブロック）':''));o.value=String(n);scale.append(o);}
 const start=el('button','選んだ窓を元音から追加観測'),stop=el('button','中断'),back=el('button','戻る');for(const b of [start,stop,back])b.type='button';
 function sync(){start.disabled=disposed||!!job||!choices.length||!allow();stop.disabled=!job;choose.disabled=scale.disabled=!!job;}
 function cancel(message='観測を中断しました。元音・保存値は変更していません。'){
  if(!job)return false;const j=job;job=null;clearTimeout(j.timer);j.worker.terminate();bar.value=0;status.textContent=message;sync();return true;
 }
 function active(j){return !disposed&&job===j&&currentAsset()===asset&&allow();}
 start.onclick=()=>{
  if(disposed||job||!allow()||!choices.length||currentAsset()!==asset)return;
  results.replaceChildren();bar.value=0;status.textContent='元音の追加観測を準備しています…';
  let worker;try{worker=new WorkerCtor('./observer-probe-worker.mjs',{type:'module'});}catch{status.textContent='この端末では独立workerを利用できません。';return;}
  const j={id:++serial,worker,parentId:choose.value,scale:Number(scale.value),timer:null};job=j;sync();
  j.timer=setTimeout(()=>{if(job===j)cancel('作業時間の上限に達しました。短い尺度を選んでね。');},timeoutMs);
  function finish(message,result){
   if(!active(j)){if(job===j)cancel('対象が変わったため結果を破棄しました。');return;}
   job=null;clearTimeout(j.timer);worker.terminate();bar.value=result?1:0;status.textContent=message;sync();if(result){renderResult(results,result);try{renderDirectBloom(results,result,{canPlace:p=>!disposed&&allow()&&currentAsset()===asset&&canBloom(p),onPlace:onBloom});}catch{results.append(el('p','観測花を表示できません。この数値観測はそのまま確認できます。','note'));}}
  }
  worker.onmessage=({data:d})=>{
   if(!active(j)){if(job===j)cancel('対象が変わったため結果を破棄しました。');return;}
   if(d.id!==j.id)return;
   if(d.result){const r=d.result;if(r.version!==PROBE_VERSION||r.readOnly!==true||r.sourceHash!==asset.hash||r.parentId!==j.parentId||r.scale!==j.scale||!r.target?.memberIds?.includes(j.parentId)){finish('観測結果の識別子が一致しません。');return;}finish('選んだ窓の追加観測が完了しました。',r);}
   else if(d.error)finish(d.error);else if(Number.isFinite(d.progress)){bar.value=Math.max(bar.value,Math.min(1,d.progress));status.textContent='追加観測中… '+Math.floor(bar.value*100)+'％';}
  };
  worker.onerror=()=>finish('追加観測を完了できませんでした。元音と保存値は変更していません。');
  worker.onmessageerror=worker.onerror;
  try{worker.postMessage({id:j.id,request:{parentId:j.parentId,scale:j.scale,shortContext,asset:{hash:asset.hash,file:asset.file,sampleRate:asset.analysis.sampleRate,frameCount:asset.analysis.frameCount,channels:asset.analysis.channels,rows}}});}
  catch{finish('元録音を観測workerへ渡せませんでした。');}
 };
 stop.onclick=()=>cancel();back.onclick=()=>{cancel();onBack()};
 choose.onchange=scale.onchange=()=>{cancel();results.replaceChildren();status.textContent='まだ観測していません。';bar.value=0;};
 root.append(el('p',short?'選択した完全な50/250ms窓の元PCMだけを追加観測します。既観測の前20窓以内で連続履歴が足りない場合、予測は未定義です。原音・既存の観測・地図・譜面を変更しません。':'元WAVの確定した1秒窓、またはそれを含む5・30秒完全窓を選びます。追加観測はこの画面だけの別版。原音・既存の観測・地図・譜面を変更しません。', 'note'),choose,scale,start,stop,bar,status,results,back);sync();
 if(!choices.length)status.textContent='確定した観測窓がありません。欠測を補いません。';
 return {cancel,destroy(){disposed=true;cancel();},};
}
