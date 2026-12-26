import {renderCommonWitness} from './common-garden-witness-ui.mjs';
import {makeCommonGarden,MAX_POINTS,FIXED_CALIBRATION} from './common-garden.mjs';
const T=16000,ns='http://www.w3.org/2000/svg',fmt=(x,n=4)=>Number.isFinite(x)?x.toFixed(n):'未定義';
const el=(t,txt,cls)=>{const x=document.createElement(t);if(txt!=null)x.textContent=txt;if(cls)x.className=cls;return x;};
const btn=(l,f)=>{const x=el('button',l);x.type='button';x.style.cssText='min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;';x.onclick=f;return x;};
const svg=(t,attrs)=>{const x=document.createElementNS(ns,t);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));return x;};
const time=n=>fmt(n.start/T,3)+'–'+fmt(n.end/T,3)+'秒';
const at=(a,x,y,z)=>[a[0]+x,a[1]+y,a[2]+z];
const line=(p,q,color,width=1,opacity=1)=>svg('line',{x1:p[0],y1:p[1],x2:q[0],y2:q[1],stroke:color,'stroke-width':width,opacity});
const polygon=(points,col,stroke='none',width=.5,opacity=1)=>svg('polygon',{points:points.map(p=>p.slice(0,2).join(',')).join(' '),fill:col,stroke,'stroke-width':width,opacity});
export function gardenSvg(plan,{yaw,pitch,zoom,selected,focus,display,comparison,onSelect}){
 const w=640,h=400,root=svg('svg',{viewBox:'0 0 640 400',width:'100%',height:'auto',style:'display:block;max-width:100%',role:'img','aria-label':'共通帯域の立体観測庭。画面位置は固定投影。正確な距離は表に表示。'});
 const ca=Math.cos(yaw),sa=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),scale=8*zoom;
 const center=plan.nodes.find(n=>n.id===focus)?.anchor??[0,0,0];
 const project=p=>{const x=p[0]-center[0],y=p[1]-center[1],z=p[2]-center[2],u=ca*x-sa*z,v=sa*x+ca*z;return [w/2+scale*u,h*.52+scale*(sp*v-cp*y),cp*v+sp*y];};
 root.append(svg('rect',{x:0,y:0,width:w,height:h,rx:12,fill:'#edf3eb'}));
 const floor=[[-23,-22,-23],[23,-22,-23],[23,-22,23],[-23,-22,23]].map(project);root.append(polygon(floor,'#e2e8d4','#b6c3ad'));
 for(let i=-20;i<=20;i+=10){root.append(line(project([i,-22,-23]),project([i,-22,23]),'#c5cdbb',.6),line(project([-23,-22,i]),project([23,-22,i]),'#c5cdbb',.6));}
 const positions=new Map(plan.nodes.map(n=>[n.id,project(n.anchor)]));
 if(display!=='hpr')for(const p of plan.pairs){if(!p.near||p.a!==selected&&p.b!==selected)continue;root.append(line(positions.get(p.a),positions.get(p.b),'#71978b',1.3,.8));}
 for(const n of [...plan.nodes].sort((a,b)=>positions.get(a.id)[2]-positions.get(b.id)[2]||a.id.localeCompare(b.id))){
  const a=n.anchor,group=svg('g',{role:'button',tabindex:0,'aria-label':time(n)+'の測定地点',cursor:'pointer'});const p=positions.get(n.id);
  const tip=svg('title',{});tip.textContent=time(n);group.append(tip);
  group.onclick=()=>onSelect(n.id);group.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(n.id);}};
  group.append(line(project([a[0],-22,a[2]]),p,'#b0b7ab',.6,.65));
  // 8 broad relief petals; 32 inset strokes; 64 ridges are fine structure.
  if(display!=='hpr')for(let i=0;i<8;i++){const m=n.p8[i];if(m<=0)continue;const theta=2*Math.PI*(i+.5)/8,u=Math.cos(theta),v=Math.sin(theta),r=2+6*Math.sqrt(m),height=3*Math.sqrt(m),col='hsl('+Math.round(40+230*(i+.5)/8)+' 40% 61%)';
   const t=at(a,r*u,height,r*v),l=at(a,r*.48*u-v*r*.26,height*.55,r*.48*v+u*r*.26),rr=at(a,r*.48*u+v*r*.26,height*.55,r*.48*v-u*r*.26);
   group.append(polygon([a,l,t,rr].map(project),col,'#758a77',.4,.9));}
  if(display!=='hpr')for(let i=0;i<32;i++){const m=n.p32[i];if(m<=0)continue;const angle=2*Math.PI*(i+.5)/32,r=2+5*Math.sqrt(m),u=Math.cos(angle),v=Math.sin(angle);group.append(line(p,project(at(a,r*u,2*Math.sqrt(m),r*v)),'#526e76',.5,.65));}
  if(display!=='hpr')for(const q of n.ridges){if(q.mass<=0)continue;const theta=q.angle+Math.PI/64,r=1+q.extent;group.append(line(project(at(a,.7*Math.cos(theta),.15,.7*Math.sin(theta))),project(at(a,r*Math.cos(theta),q.extent*.8,r*Math.sin(theta))),q.color,.85,.95));}
  if(display!=='texture'&&n.hpr){const {H,P,R}=n.hpr;
   if(H>0){const l=3.5*Math.sqrt(H),dz=.55;group.append(polygon([at(a,-l,2.3,-dz),at(a,l,2.3,-dz),at(a,l,2.3,dz),at(a,-l,2.3,dz)].map(project),'#759c8e','#456e60',.7,.9));}
   if(P>0){const z=1.1,l=.42,height=7*Math.sqrt(P);group.append(polygon([at(a,-l,0,z),at(a,l,0,z),at(a,l,height,z),at(a,-l,height,z)].map(project),'#cc9a6c','#a97543',.7,.95));}
   if(R>0){const d=1.4*Math.sqrt(R),q=at(a,0,4,0);group.append(polygon([at(q,-d,0,0),at(q,0,d,0),at(q,d,0,0),at(q,0,-d,0)].map(project),'#9992be','#71669c',.7,.95));}
  }
  if(display==='hpr'&&!n.hpr)group.append(svg('circle',{cx:p[0],cy:p[1],r:7,fill:'none',stroke:'#86877c','stroke-dasharray':'2 2'}));
  group.append(svg('circle',{cx:p[0],cy:p[1],r:n.id===selected?4:2.7,fill:n.id===selected?'#294e62':'#668477'}));
  if(n.id===selected)group.append(svg('circle',{cx:p[0],cy:p[1],r:11,fill:'none',stroke:'#294e62','stroke-width':1.3}));
  if(n.id===comparison)group.append(svg('circle',{cx:p[0],cy:p[1],r:12,fill:'none',stroke:'#b7793f','stroke-width':1.6}));
  if(n.id===selected||n.id===comparison){const mark=svg('text',{x:p[0]+12,y:p[1]+(n.id===selected?-9:15),'font-size':11,fill:n.id===selected?'#294e62':'#b7793f'});mark.textContent=n.id===selected?'A':'B';group.append(mark);}
  root.append(group);
 }
 return root;
}
export function mountCommonGarden(root,{asset,sameAsset,allow}){
 const ledger=makeCommonGarden(asset);let yaw=-.6,pitch=.55,zoom=1,selected=null,focus=null,currentScale=1000,disposed=false,display='all',comparison=null;
 const card=el('div',null,'info-card'),notice=el('p','この画面で明示観測した有効な区間だけを最大24件残せます。','note');notice.id='commonGardenNotice';notice.setAttribute('role','status');
 const scene=el('div'),table=el('div'),controls=el('div'),total=el('div');controls.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px';scene.style.cssText='max-width:100%;overflow:hidden';table.style.cssText='max-width:100%;overflow-wrap:anywhere';scene.id='commonGardenScene';table.id='commonGardenTable';
 const clear=btn('この仮の観測庭を空にする',()=>{ledger.clear();selected=null;focus=null;comparison=null;notice.textContent='仮の観測庭だけを空にしました。';draw();});clear.id='commonGardenClear';
 controls.append(btn('↶ 回す',()=>{yaw-=Math.PI/6;draw()}),btn('回す ↷',()=>{yaw+=Math.PI/6;draw()}),btn('＋ 拡大',()=>{zoom=Math.min(4,zoom*1.3);draw()}),btn('－ 縮小',()=>{zoom=Math.max(.5,zoom/1.3);draw()}),btn('全体を見る',()=>{focus=null;zoom=1;draw()}),clear);for(const b of controls.children)b.style.cssText='width:100%;min-width:0;min-height:44px;padding:4px;font-size:.8rem;line-height:1.2;white-space:normal;overflow-wrap:anywhere;';
 const lensLabel=el('label','見え方 '),lens=el('select');lens.id='commonGardenLens';lens.setAttribute('aria-label','共通帯域庭の観測者表示');
 lens.style.cssText='max-width:100%;';for(const [v,t] of [['all','音色＋形態'],['texture','音色の地形だけ'],['hpr','直接H/P/Rの形だけ']]){const o=el('option',t);o.value=v;lens.append(o);}lens.value=display;lens.onchange=()=>{display=lens.value;draw();};lensLabel.append(lens);
 const lensNote=el('p',null,'note');
 card.append(el('b','わたしの共通帯域の観測庭'),el('p','同一原録音・同一尺度・同一native rateだけを比較する一時的な庭です。閉じると消えます。元の世界・保存観測・譜面は一切変更しません。','note'),el('p','30秒は端末負荷により未計測となる場合があります。各区間の上限：FIR 5億積和、原音読取16MiB、専用Worker60秒。','note'),notice,total,lensLabel,lensNote,scene,controls,el('p','8帯域＝大地の花弁、32帯域＝中の筋、64帯域＝細い色の稜線。Hは緑の棚、Pは橙の塔、Rは紫の菱形として別に写します。支持なしのH/P/Rは形を作りません。画面の近さは音響距離ではありません。','note'),table);
 root.append(card);
 function select(id,center=false){selected=id;if(center){focus=id;zoom=1.6;}draw();}
 function draw(){
  if(disposed)return;scene.replaceChildren();table.replaceChildren();if(!sameAsset()){ledger.clear();notice.textContent='元録音が変わったため仮の観測庭は破棄されました。';return;}
  const plan=ledger.plan(currentScale);total.textContent=plan.nodes.length+'区間（この尺度） / '+ledger.size+'件（全尺度）・上限'+MAX_POINTS;
  clear.disabled=ledger.size===0;
  if(!plan.nodes.length){scene.append(el('p','この尺度でまだ観測を庭へ残していません。','note'));return;}
  lensNote.textContent=display==='hpr'?'元の音色座標を固定したまま形態だけを表示。点線丸はH/P/R未定義、音色の近傍線は非表示。':display==='texture'?'元の音色座標を固定し、音色の花弁と確認済み音色近傍線だけを表示。':'元の音色座標を固定し、音色と独立形態を重ねて表示。';
  if(!plan.nodes.some(n=>n.id===selected)){selected=plan.nodes[0].id;focus=null;}
  if(comparison===selected||!plan.nodes.some(n=>n.id===comparison))comparison=null;
  scene.append(gardenSvg(plan,{yaw,pitch,zoom,selected,focus,display,comparison,onSelect:id=>select(id)}));
  const active=plan.nodes.find(n=>n.id===selected);
  table.append(el('b','元区間 '+time(active)));
  table.append(el('div','元支持 ['+active.sourceSupport.join(', ')+') samples @ '+active.rate+'Hz'),el('div','H/P/R '+(active.hpr?['H','P','R'].map(k=>k+' '+fmt(100*active.hpr[k],2)+'%').join(' / '):'未定義：完全中央値支持または正の質量なし')));
  const m=active.moments;table.append(el('div','補足音色（線形STFT）：'+(m?.valid?'重心 '+fmt(m.centroidHz,2)+' Hz / 幅 '+fmt(m.spreadHz,2)+' Hz / 平坦度 '+(m.flatness>0&&m.flatness<1e-5?m.flatness.toExponential(3):fmt(m.flatness,5)):'未定義')));
  table.append(el('p','64帯域Hellinger距離は全比較を直接評価。32・8はその下限。固定3軸表示＝sqrt(p64)の直交射影。研究表示閾値 H64≤'+FIXED_CALIBRATION.threshold+' は知覚校正済みの境界ではありません。','note'));
  if(plan.nodes.length<2)table.append(el('p','別区間をもうひとつ明示観測して残すと、3段の距離を比較できます。','note'));
  renderCommonWitness(table,plan,selected,comparison,id=>{comparison=id;draw();});
  const distances=plan.pairs.filter(p=>p.a===selected||p.b===selected).sort((a,b)=>a.h64-b.h64);
  for(const d of distances){const id=d.a===selected?d.b:d.a,n=plan.nodes.find(n=>n.id===id),row=el('div',null,'growth-item');
   const text=time(n)+' / H8 '+fmt(d.h8,6)+' ≤ H32 '+fmt(d.h32,6)+' ≤ H64 '+fmt(d.h64,6)+(d.near?'（固定基準内）':'（固定基準外）');
   row.append(btn(text,()=>select(id,true)),el('small','投影下限 '+fmt(d.projectionLowerBound,6)+' / H/P/R '+(n.hpr?['H','P','R'].map(k=>k+' '+fmt(n.hpr[k]*100,2)+'%').join(' / '):'未定義')));table.append(row);
  }
  const list=el('details');list.append(el('summary','観測地点の一覧・取り外し'));
  for(const n of plan.nodes){const row=el('div');row.append(btn(time(n)+' へ視点を移す',()=>select(n.id,true)),btn('この区間を仮の庭から外す',()=>{ledger.remove(n.id);notice.textContent='仮の庭だけから取り外しました。';draw()}));list.append(row);}
  table.append(list);
 }
 draw();return {setScale(ms){currentScale=ms;focus=null;selected=null;comparison=null;draw();},add(r,supplement=null){
  if(disposed||!sameAsset()||!allow())return false;
  try{selected=ledger.add(r,supplement);focus=null;notice.textContent='実測区間を仮の庭へ残しました。';draw();return true;}catch(e){notice.textContent=e.message||'観測を置けません。';draw();return false;}
 },destroy(){disposed=true;ledger.clear();}};
}
