import {liveAcousticGarden,nearestLiveAcoustic} from './live-acoustic-garden.mjs';
const ns='http://www.w3.org/2000/svg';
const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;return e};
function sh(tag,attrs){const v=document.createElementNS(ns,tag);for(const [k,x] of Object.entries(attrs))v.setAttribute(k,x);return v}
const clamp=x=>Math.max(0,Math.min(1,x));
const fmt=x=>x==null?'未定義':x.toFixed(3);
const span=i=>i+'–'+(i+1)+'秒';
export function drawLiveAcousticGarden(rows){
 const section=el('section');section.setAttribute('aria-label','録音中の仮音響距離庭');
 section.append(el('b','別の眺め：仮音響距離庭'));
 const note=el('p');note.className='note';
 try {
  const plan=liveAcousticGarden(rows);
  if(!plan.reference){
   note.textContent='固定する最初の異なる有効な2窓を待っています。有効 '+plan.valid+'、詳細音色が未定義 '+plan.unknown+'。未定義の音は遠い場所に置きません。';
   section.append(note);return section;
  }
  const svg=sh('svg',{viewBox:'0 0 360 202',width:'100%',role:'img','aria-label':'初期2窓で固定した音色の仮投影。横方向はPCA、縦方向は残差。'});
  svg.append(sh('rect',{width:360,height:202,fill:'#eff2e0',rx:12}),sh('path',{d:'M22 164H338M180 16V164',stroke:'#8ca294','stroke-width':.7,'stroke-dasharray':'3 3',fill:'none'}));
  const projects=new Map(plan.nodes.map(n=>[n.index,{x:180+150*n.pc/Math.SQRT2,y:164-140*n.residual/Math.SQRT2}]));
  const nearest=nearestLiveAcoustic(plan),first=nearest[0];
  if(first){const a=projects.get(first.a),b=projects.get(first.b);svg.append(sh('path',{d:'M'+a.x+' '+a.y+'L'+b.x+' '+b.y,stroke:'#7c9699','stroke-width':1.1,'stroke-dasharray':'2 3'}))}
  for(const n of plan.nodes){
   const s=rows[n.index],{x,y}=projects.get(n.index),hue=clamp(Math.log2(1+s.centroid/80)/7)*210+55,
    c='hsl('+hue+' 37% 49%)',p='hsl('+hue+' 54% 73%)',level=clamp((20*Math.log10(Math.max(s.rms,1e-6))+65)/65),r=2+3*level;
   if(s.hpr){const [h,power,res]=s.hpr;if(res>.1)svg.append(sh('circle',{cx:x,cy:y,r:r+res*5,fill:'#eed6a2',opacity:.55}));
    if(h>.05)svg.append(sh('path',{d:'M'+x+' '+y+'q-5 -5 -4 -9M'+x+' '+y+'q5 -5 4 -9',stroke:c,fill:'none','stroke-width':.8+1.2*h}));
    if(power>.15)svg.append(sh('path',{d:'M'+x+' '+(y-r-4)+'l3 4 -3 4 -3 -4Z',fill:'#fffbe8',stroke:c,'stroke-width':.6}));
   }
   if(s.envelope)for(let j=0;j<5;j++){const e=s.envelope.slice(j*4,j*4+4).reduce((a,b)=>a+b,0)/4,t=j*Math.PI*2/5,rr=r+e*3;
    svg.append(sh('ellipse',{cx:x+Math.cos(t)*rr,cy:y+Math.sin(t)*rr,rx:1+2*e,ry:1+e,fill:p}));}
   const point=sh('circle',{cx:x,cy:y,r:n.index===plan.newest?r+1:r,fill:c,stroke:n.index===plan.newest?'#343a35':'#faf9e9','stroke-width':1});
   const t=sh('title',{});t.textContent=span(n.index)+' / PCA '+fmt(n.pc)+' 残差 '+fmt(n.residual);point.append(t);svg.append(point);
  }
  note.textContent='固定元 '+plan.reference.map(span).join('・')+'。横＝初期2窓の主成分（1軸）、縦＝その軸に収まらない成分の長さ。追加しても既存位置は不変。重なり・画面距離は音響距離ではありません。色・花弁・枝・結晶・霞は時間順庭と同じ観測。詳細音色が未定義 '+plan.unknown+'窓は置きません。';
  const info=el('p','最新の有効窓 '+span(plan.newest)+'からの実測比較（点線は詳細音色の最小距離の1窓、同距離の場合は先の窓。近さの閾値なし）。');info.className='note';
  const list=el('ul');for(const pair of nearest.slice(0,5))list.append(el('li',span(pair.a===plan.newest?pair.b:pair.a)+' 詳細32 Hellinger '+fmt(pair.detail)+'／粗8 '+fmt(pair.coarse)));
  const limit=el('p','全 '+plan.pairs.length+' 比較を計算済み、上位5件のみ表示。録音中の仮定規であり、保存・主世界・譜面・録音時の予測判定とは無関係です。');limit.className='note';
  section.append(svg,note,info,list,limit);
 }catch{
  note.textContent='仮音響距離庭を表示できません。時間順の観測庭と録音はそのままです。';section.append(note);
 }
 return section;
}
