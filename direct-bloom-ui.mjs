import {makeDirectBloom} from './direct-bloom.mjs';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const f=(v,n=3)=>Number.isFinite(v)?v.toFixed(n):'未定義';
const colors={previous:'#7babc2',mean:'#d4a05f',median:'#b98eb4'};
export function paintDirectBloom(ctx,p,{x,y,radius=44}){
 if(!ctx||!p)return;
 ctx.save();ctx.translate(x,y);
 const center=radius*(.09+.08*p.level.brightness);
 // Actual observed zero is a hollow central seed, not a made-up flower.
 ctx.strokeStyle='#e6cd9b';ctx.lineWidth=1.4;
 ctx.beginPath();ctx.arc(0,0,center,0,2*Math.PI);ctx.fillStyle=p.level.observedZero?'rgba(0,0,0,0)':'hsl(47 78% '+(55+25*p.level.brightness)+'%)';ctx.fill();ctx.stroke();
 if(p.shape){
  for(const q of p.shape.petals){
   const a=q.angle,w=q.halfWidth,extent=radius*(.22+.68*q.relativeMean);
   const at=(angle,r)=>[Math.cos(angle)*r,Math.sin(angle)*r];
   const [ax,ay]=at(a-w,center*.9),[bx,by]=at(a-w,extent*.66),[cx,cy]=at(a,extent),[dx,dy]=at(a+w,extent*.66),[ex,ey]=at(a+w,center*.9);
   ctx.beginPath();ctx.moveTo(ax,ay);ctx.quadraticCurveTo(bx,by,cx,cy);ctx.quadraticCurveTo(dx,dy,ex,ey);ctx.closePath();
   ctx.fillStyle='hsl('+(132+31*q.relativeMean)+' 36% '+(60+15*q.relativeMean)+'% / .88)';ctx.strokeStyle='#f7f0db';ctx.lineWidth=.65;ctx.fill();ctx.stroke();
  }
 }
 // Separate circular arc marks for at most three supported periodicity candidates.
 // Arc length proportional to period / nominal elapsed window, not playback phase.
 const span=(p.endFrame-p.startFrame)/p.sourceRate;
 if(p.rhythm)for(const [i,q] of p.rhythm.candidates.entries()){
  const arc=2*Math.PI*q.seconds/span;
  ctx.beginPath();ctx.arc(0,0,radius*(1.02+.1*i),-Math.PI/2,-Math.PI/2+arc);
  ctx.strokeStyle='hsl(43 78% '+(49+18*q.acf)+'%)';ctx.lineWidth=2;ctx.stroke();
 }
 // Three independent prediction baselines are shown beneath, with no combined score.
 if(p.prediction){
  for(const q of p.prediction.errors){
   const i=['previous','mean','median'].indexOf(q.key),xx=(i-1)*radius*.35,yy=radius*1.29,rr=radius*(.035+.075*q.error);
   ctx.strokeStyle=colors[q.key];ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(xx,yy,rr,0,Math.PI*2);if(q.error>0){ctx.fillStyle=colors[q.key];ctx.fill();}ctx.stroke();
  }
 }
 ctx.restore();
}
export function drawDirectBloomOverlay(canvas,p,anchor,width,height,dpr=1){
 if(!canvas||!(width>0&&height>0))return false;
 const ratio=Math.max(1,Math.min(2,dpr||1)),w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 const ctx=canvas.getContext('2d');if(!ctx)return false;
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
 if(!anchor||anchor.visible!==true||anchor.id!==p?.id||![anchor.x,anchor.y].every(Number.isFinite))return true;
 // The original selected point is the only anchor. No screen-space reassignment.
 paintDirectBloom(ctx,p,{x:anchor.x,y:anchor.y,radius:Math.min(43,width*.115)});return true;
}
export function renderDirectBloom(root,r,{canPlace=()=>false,onPlace=()=>{}}={}){
 const p=makeDirectBloom(r);if(!p)return;
 const c=el('div',null,'info-card');c.append(el('b','独立観測の花'));
 const canvas=el('canvas');canvas.width=300;canvas.height=180;if(canvas.style)canvas.style.cssText='width:100%;max-width:320px;height:auto;display:block;margin:auto;background:#f1f3e7;border-radius:14px;';canvas.setAttribute('role','img');
 canvas.setAttribute('aria-label','直接観測の表示花。支持済み包絡 '+(p.shape?.count??0)+'点、周期候補 '+(p.rhythm?String(p.rhythm.count):'未定義')+'、予測 '+(p.prediction?'比較成立':'未定義'));
 const ctx=canvas.getContext?.('2d');if(ctx){paintDirectBloom(ctx,p,{x:150,y:75,radius:53});c.append(canvas);}
 c.append(el('p','中心：実測Level（0は中空）。花びら：完全支持の25ms包絡の時系列を時計回りに配置。最大24枚、隣接する実測点の平均だけ。窓外・未定義を描かない。金の弧：周期候補（最大3、周期/区間長）。青・橙・紫：直前・平均・中央値予測の別々の誤差（現在の再比較）。','note'));
 c.append(el('div','Shape：'+(p.shape?p.shape.count+'実測点 → '+p.shape.petals.length+'枚、attack '+(p.shape.attack==='bracketed'?'区間内の括弧':'打ち切り/未解決')+' ／ decay '+(p.shape.decay==='bracketed'?'区間内の括弧':'打ち切り/未解決'):'支持不足・未定義（花弁を描かない）')),
 el('div','Rhythm：'+(p.rhythm?String(p.rhythm.count)+'候補、表示'+p.rhythm.candidates.length+'（候補なしも有効支持内の場合のみ）':'未定義（弧を描かない）')),
 el('div','予測：'+(p.prediction?p.prediction.historyCount+'過去窓、'+p.prediction.errors.map(q=>({previous:'直前',mean:'平均',median:'中央値'}[q.key])+f(q.error,4)).join(' ／ '):'未定義（小片を描かない）')));
 if(p.shape){const d=el('details');d.append(el('summary','花びらの実支持と集約'));for(const [j,q] of p.shape.petals.entries())d.append(el('div',(j+1)+'：['+q.startFrame+', '+q.endFrame+') frames ／ '+(q.endBin-q.firstBin)+'点 ／ 相対RMS平均 '+f(q.relativeMean,5)));c.append(d);}
 if(p.rhythm?.candidates.length){const d=el('details');d.append(el('summary','金の弧の根拠'));for(const q of p.rhythm.candidates)d.append(el('div',f(q.seconds)+'s ／ ACF '+f(q.acf)+' ／ '+q.validPairs+'対 ／ '+f(q.cycles,1)+'周期'));c.append(d);}
 c.append(el('p','H/P/Rは共通帯域の独立観測庭、Motionは既存の観測に残します。この花には別支持の数値を混ぜません。地形・音響距離・源音の内容は変えません。','note'));
 if(canPlace(p)){
  const b=el('button','同じ音の場所に仮の観測花を飾る');b.type='button';b.onclick=()=>{if(canPlace(p))onPlace(p);};c.append(b);
 }else c.append(el('p','この区間に一致する可視な保存観測点が現在の主世界にないため、ここだけの花です。長窓や一時短窓を1秒の座標へ押し込みません。','note'));
 root.append(c);
}
