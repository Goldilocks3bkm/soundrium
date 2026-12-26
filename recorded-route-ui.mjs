import {buildRecordedRoute} from './recorded-route.mjs';
const el=(t,v,c)=>{const e=document.createElement(t);if(v!=null)e.textContent=v;if(c)e.className=c;return e;};
function paint(canvas,plan){
 const c=canvas.getContext('2d');if(!c)return;
 c.clearRect(0,0,canvas.width,canvas.height);c.fillStyle='#f6f1e4';c.fillRect(0,0,canvas.width,canvas.height);
 if(!plan?.valid)return;
 const project=([x,y,z])=>[canvas.width/2+x*5+y,canvas.height/2+z*3-y*3];
 const points=new Map(plan.segments.flat().map(n=>[n.id,project(n.position)]));
 c.strokeStyle='#b7754d';c.fillStyle='#b7754d';c.lineWidth=1.2;
 for(const e of plan.links){const a=points.get(e.a),b=points.get(e.b),dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
  if(d<.4)continue;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
  if(d>7){const u=dx/d,v=dy/d,x=b[0]-u*3,y=b[1]-v*3;c.beginPath();c.moveTo(x,y);c.lineTo(x-u*5+v*2,y-v*5-u*2);c.lineTo(x-u*5-v*2,y-v*5+u*2);c.closePath();c.fill();}
 }
 for(const run of plan.segments){for(const p of run){c.fillStyle='#be936f';c.beginPath();c.arc(...points.get(p.id),2.8,0,Math.PI*2);c.fill();}
  const s=points.get(run[0].id);c.fillStyle='#5f513e';c.font='10px sans-serif';c.fillText((run[0].startFrame/plan.rate).toFixed(0)+'s',s[0]+4,s[1]-4);}
}
export function renderRecordedRoute(root,{assets,world,hiddenSources=[],selectedSource=null}={}){
 const details=el('details');details.append(el('summary','録音された時間の道（音色の関係とは別）'));
 details.append(el('p','元の録音の連続した1秒窓を、今の音色座標へ順番に結びます。現実の歩行経路でも音響近傍でもありません。欠測・不明支持・非配置点で線を切り、再生・譜面は変更しません。','note'));
 const choose=el('select');choose.setAttribute('aria-label','時間の道にする元録音');
 const available=[...assets].filter(([h,a])=>!hiddenSources.includes(h)&&a.analysis?.fragments?.length>0);
 for(const [h,a] of available){const o=el('option',a.name??'元録音');o.value=h;choose.append(o);}
 if(available.some(([h])=>h===selectedSource))choose.value=selectedSource;
 const canvas=el('canvas');canvas.width=520;canvas.height=300;canvas.style.width='100%';canvas.setAttribute('aria-label','録音された時間順の橙色矢印');
 const info=el('div',null,'info-card');function draw(){const asset=assets.get(choose.value),plan=buildRecordedRoute({asset,world,hiddenSources});paint(canvas,plan);info.replaceChildren();
 if(!plan.valid){info.append(el('p','この録音には対応する原支持がありません。'));return;}
 info.append(el('b','録音時間順（橙）'),el('div',plan.segments.length+'連続列 ／ '+plan.links.length+'隣接線 ／ '+plan.gaps.length+'中断・残余 ／ '+plan.unplaced.length+'配置なし'));
 const report=el('details');report.append(el('summary','中断・配置なしの原支持'));for(const x of [...plan.gaps,...plan.unplaced])report.append(el('p',(x.startFrame/plan.rate).toFixed(3)+'–'+(x.endFrame/plan.rate).toFixed(3)+'秒 ／ '+({ 'not in complete 1s ledger':'完全1秒台帳なし','source support unavailable':'取得支持なし','observed interval lacks visible placement':'表示配置なし','explicit acquisition discontinuity':'取得の不連続','tail without complete 1s placement':'残余（完全1秒支持なし）'}[x.reason]??x.reason)));info.append(report);
 }
 if(available.length){choose.onchange=draw;details.append(choose,canvas,info);draw();}else details.append(el('p','表示中の確定1秒録音がありません。'));
 root.append(details);
}
