import {buildGrainGarden,grainGardenSvg} from './grain-garden.mjs';
// Read-only, source-aligned subsecond microscope. Each scale owns its own
// spectral distribution and adjacent distances; no world-scale comparison.
let nextTray=0;
const node=(tag,txt)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;return e;},C=v=>Math.max(0,Math.min(1,v));
function paint(canvas,q,chosen,rate){
 const step=4*q.scaleMs/50,left=38,top=16,W=left+Math.max(1,q.rows.length)*step,H=156;canvas.width=W;canvas.height=H;const c=canvas.getContext('2d');c.fillStyle='#fffdf5';c.fillRect(0,0,W,H);c.font='10px system-ui';c.fillStyle='#49665d';c.fillText('高',14,top+6);c.fillText('低',14,top+93);c.fillText('Level',3,125);c.fillText('変化',5,148);
 for(let i=0;i<q.rows.length;i++){
  const r=q.rows[i],x=left+i*step,d=r.texture?.valid?r.texture.detail:null;
  if(d?.length===32){for(let b=0;b<32;b++){const k=C(Math.sqrt(d[b])*2);c.fillStyle=`hsl(${182-55*k} ${25+44*k}% ${95-54*k}%)`;c.fillRect(x,top+(31-b)*3,step,3);}}
  else{c.fillStyle='#d9dbd5';c.fillRect(x,top,step,96);}
  const db=r.level?.rmsDb,level=Number.isFinite(db)?C((db+80)/80):null;
  if(level!==null){c.fillStyle='#7b929f';c.fillRect(x,129-13*level,step,Math.max(1,13*level));}else if(r.level?.valid&&r.level.silence===true){c.fillStyle='#7b929f';c.fillRect(x,128,step,1);}else{c.fillStyle='#ddd9cf';c.fillRect(x,116,step,13);}
  const d0=i?q.adjacent[i-1]?.texture:null;if(Number.isFinite(d0)){c.fillStyle='#b38b5b';c.fillRect(x,152-16*C(d0),step,Math.max(1,16*C(d0)));}else{c.fillStyle='#ddd9cf';c.fillRect(x,136,step,16);}
 }
 for(let i=0;i<q.rows.length;i++){if(i%(1000/q.scaleMs)!==0)continue;const x=left+i*step;c.fillStyle='#49665d';c.fillText(((q.rows[i].startFrame-q.rows[0].startFrame)/rate).toFixed(0)+'s',x+2,10);c.strokeStyle='#49665d40';c.beginPath();c.moveTo(x,top);c.lineTo(x,H);c.stroke();}
 if(q.rows.length){c.strokeStyle='#d58c56';c.lineWidth=2;c.strokeRect(left+chosen*step,top-2,step,138);}
 return {left,step};
}
function renderGrainGarden(host,m,{onGrain=()=>{},onGrainClear=()=>{}}={}){
 const box=node('section');box.className='micro-scale';box.append(node('h3','音の粒の小庭'));box.append(node('p','元の時間順に置く標本です。50msの種、250msのさや、端数のLevelだけの粒を別々に観察できます。世界の地点や距離は増やしません。'));
 const label=node('label','標本の尺度');const select=node('select');for(const [v,t] of [['50','50msの種'],['250','250msのさや'],['residual','端数のLevel粒']]){const o=node('option',t);o.value=v;select.append(o);}label.append(select);box.append(label);
 const prev=node('button','前の標本'),next=node('button','次の標本'),count=node('p'),trayHost=node('div'),detail=node('p');prev.type=next.type='button';trayHost.className='micro-scroll';const play=node('button','粒の原音を開く'),audio=node('audio');play.type='button';audio.controls=true;audio.hidden=true;audio.dataset.grainAudio='true';box.append(prev,next,count,trayHost,detail,play,audio);host.append(box);
 let page=0,chosen=-1;const prefix='grain'+(++nextTray);
 function show(){const scale=select.value==='residual'?null:Number(select.value),tray=buildGrainGarden(m,{scaleMs:scale,page});page=tray.page;prev.disabled=page<=0;next.disabled=page+1>=tray.pages;count.textContent=tray.count+'個の実測支持 ｜ '+(tray.pages?page+1:0)+'/'+tray.pages+'ページ';
  trayHost.innerHTML=tray.count?grainGardenSvg(tray,{selected:chosen,prefix}):'';const g=tray.grains.find((_,i)=>tray.start+i===chosen);play.disabled=!g||!g.levelValid;play.dataset.grainId=g?.id??'';audio.dataset.grainId=g?.id??'';play.onclick=()=>{if(g)onGrain({revisionHash:m.worldRevision,sourceHash:m.sourceHash,ownerId:m.ownerId,id:g.id,scaleMs:g.scaleMs,startFrame:g.startFrame,endFrame:g.endFrame});};detail.textContent=g?`${(g.startFrame/m.range.rate).toFixed(6)}–${(g.endFrame/m.range.rate).toFixed(6)}秒（${g.endFrame-g.startFrame}フレーム）｜ ${g.silence?'実測無音':g.validTexture?'Texture実測あり':g.levelValid?'Levelのみ':'観測なし'} ｜ ID ${g.id}`:'標本を選ぶと元の支持区間を確認できます。';
  for(const e of trayHost.querySelectorAll('[data-grain-index]')){const pick=()=>{onGrainClear();chosen=Number(e.dataset.grainIndex);show();trayHost.querySelector('[data-grain-index="'+chosen+'"]')?.focus();};e.addEventListener('click',pick);e.addEventListener('keydown',a=>{if(a.key==='Enter'||a.key===' '){a.preventDefault();pick();}});}
 }
 select.onchange=()=>{onGrainClear();page=0;chosen=-1;show();};prev.onclick=()=>{onGrainClear();page--;chosen=-1;show();};next.onclick=()=>{onGrainClear();page++;chosen=-1;show();};show();
}
export function renderMicroscope(host,m,options={}){
 host.replaceChildren();const title=node('p',`原音の ${(m.range.startFrame/m.range.rate).toFixed(3)}–${(m.range.endFrame/m.range.rate).toFixed(3)} 秒を再観測。原音と世界版は変更していません。`);host.append(title);
 host.append(node('p','各列は実測ERB32帯域の相対パワー、下段は音量（−80〜0dB表示）と隣り合う窓のTexture距離。灰色は比較できない／未定義。尺度間の距離ではありません。'));
 for(const q of m.measurements){
  const section=node('section');section.className='micro-scale';section.append(node('h3',`${q.scaleMs} ms ｜ ${q.validCount}/${q.count} 窓のTexture観測あり`));
  const pane=node('div');pane.className='micro-scroll';const canvas=node('canvas');canvas.setAttribute('aria-label',q.scaleMs+'msの実測スペクトル・音量・隣接距離');pane.append(canvas);section.append(pane);
  const label=node('label','観測窓を選択');const range=node('input');range.type='range';range.min='0';range.max=String(Math.max(0,q.rows.length-1));range.value='0';range.disabled=!q.rows.length;range.setAttribute('aria-label',q.scaleMs+'ms窓の選択');label.append(range);section.append(label);
  const detail=node('p');detail.className='note';section.append(detail);
  function show(){const i=Number(range.value),r=q.rows[i];const g=paint(canvas,q,i,m.range.rate);canvas.onclick=e=>{const rect=canvas.getBoundingClientRect();range.value=String(Math.max(0,Math.min(q.count-1,Math.floor(((e.clientX-rect.left)*canvas.width/rect.width-g.left)/g.step))));show();};if(!r){detail.textContent='この区間に完全な観測窓はありません。';return;}
   const f=(v,d=3)=>Number.isFinite(v)?v.toFixed(d):'未定義',dist=i?q.adjacent[i-1]:null;
   detail.textContent=`${(r.startFrame/m.range.rate).toFixed(4)}–${(r.endFrame/m.range.rate).toFixed(4)}秒 ｜ RMS ${r.level?.valid&&r.level.silence===true?'無音（0）':f(r.level?.rmsDb,1)+' dB'} ｜ 重心 ${f(r.texture?.centroidHz,1)} Hz ｜ 前窓とのTexture距離 ${f(dist?.texture)}、Shape距離 ${f(dist?.shape)}、Motion距離 ${f(dist?.motion)}${r.texture?.valid?'':' ｜ '+(r.texture?.reason==='zero in-band spectral energy'?'帯域内エネルギーなし':r.texture?.reason??'Texture未観測')}`;
  }
  range.oninput=show;show();host.append(section);
 }
 if(m.residual50Status==='measured'&&m.residual50){const r=m.residual50,l=r.level,section=node('section');section.className='micro-scale';section.append(node('h3','残りの原音 ｜ Levelのみ'));section.append(node('p',`${(r.startFrame/m.range.rate).toFixed(6)}–${(r.endFrame/m.range.rate).toFixed(6)}秒（${r.endFrame-r.startFrame}フレーム） ｜ RMS ${l.silence?'無音（0）':l.rmsDb.toFixed(3)+' dBFS'} ｜ peak ${l.peak.toFixed(6)}`));section.append(node('p','完全な50ms窓ではありません。音量の実測のみ。Texture・Shape・Motionの比較尺度には含めません。'));host.append(section);}
 renderGrainGarden(host,m,options);
 host.append(node('p',m.ownerId===null?'1秒未満の原音を独立して観測しています。世界の1秒地点や距離は生成しません。':'その地点を顕微鏡で見ている状態です。全原音の50/250ms関係を網羅した地図ではありません。'));
}
