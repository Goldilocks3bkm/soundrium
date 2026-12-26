import {drawLiveAcousticGarden} from './live-acoustic-garden-ui.mjs';
const ns='http://www.w3.org/2000/svg';
function shape(tag,attrs){const v=document.createElementNS(ns,tag);for(const [k,x] of Object.entries(attrs))v.setAttribute(k,x);return v}
const clamp=x=>Math.max(0,Math.min(1,x));
export function drawLiveGarden(container,state){
 if(!container)return;
 const {rows,phase,reason,received,rate}=state;container.hidden=phase==='idle';
 if(phase==='idle'){container.replaceChildren();return;}
 const title=document.createElement('b');title.textContent='録音中に育つ小さな観測庭（仮景色）';
 const note=document.createElement('p');note.className='note';
 note.textContent=rows.length+' / '+(rate?Math.floor(received/rate):0)+'個の完全な1秒を観測（分母はプレビューへ届いた取得区間。未観測部分は置きません）。音色で色、包絡で花弁、H/P/Rで枝・結晶・霞。時間順の仮景色で、正式な音響距離の地図とは別です。'+(reason?' '+reason:'');
 const svg=shape('svg',{viewBox:'0 0 360 180',width:'100%',role:'img','aria-label':'取得した音の観測から時間順に庭が育つ'});
 svg.append(shape('rect',{width:360,height:180,fill:'#e1ede6',rx:12}),shape('path',{d:'M0 144 Q80 132 150 153 T360 139 V180 H0Z',fill:'#c8dbc3'}));
 rows.forEach((s,i)=>{
  const x=12+(i%15)*24,y=145-Math.floor(i/15)*71;
  const level=clamp((20*Math.log10(Math.max(s.rms,1e-6))+65)/65),height=9+42*level;
  if(!s.valid){svg.append(shape('circle',{cx:x,cy:y-2,r:2.5,fill:'#718b81'}));return;}
  const hue=clamp(Math.log2(1+s.centroid/80)/7)*210+55;
  const c='hsl('+hue+' 37% 54%)',p='hsl('+hue+' 57% 75%)';
  svg.append(shape('path',{d:'M'+x+' '+y+' Q'+(x-7)+' '+(y-height/2)+' '+x+' '+(y-height),fill:'none',stroke:'#5b8873','stroke-width':1.6}));
  if(s.hpr){
   const [h,power,res]=s.hpr;
   for(let j=0;j<Math.ceil(h*5);j++)svg.append(shape('ellipse',{cx:x+(j%2?5:-5),cy:y-8-j*6,rx:4+4*h,ry:2.5,fill:c}));
   if(power>.15)svg.append(shape('path',{d:'M'+x+' '+(y-height-5)+' l4 7 -4 6 -4 -6Z',fill:'#fffbdf',stroke:c,'stroke-width':.6}));
   if(res>.1)svg.append(shape('ellipse',{cx:x,cy:y-height,rx:4+8*res,ry:3+5*res,fill:'#fff4d5',opacity:.4+.4*res}));
  }
  if(s.envelope)for(let j=0;j<5;j++){const e=s.envelope.slice(j*4,j*4+4).reduce((a,b)=>a+b,0)/4,t=j*Math.PI*2/5,r=2+e*5;svg.append(shape('ellipse',{cx:x+Math.cos(t)*r,cy:y-height+Math.sin(t)*r,rx:2+3*e,ry:1.6+2*e,fill:p,transform:'rotate('+(t*180/Math.PI)+' '+(x+Math.cos(t)*r)+' '+(y-height+Math.sin(t)*r)+')'}));}
  svg.append(shape('circle',{cx:x,cy:y-height,r:2.7,fill:c}));
 });
 const prediction=document.createElement('p');prediction.className='note';
 const claims=state.predictions??[],score=claims.filter(x=>x.status==='scored').at(-1);
 const pending=claims.filter(x=>x.status==='pending').at(-1),unknown=claims.filter(x=>x.status==='unknown').length;
 const fmt=x=>x==null?'未定義':x.toFixed(3);
 prediction.textContent='録音時の予測（試験）：'+(score?' '+score.targetIndex+'–'+(score.targetIndex+1)+'秒の誤差 直前 '+fmt(score.errors.previous)+'／平均 '+fmt(score.errors.mean)+'／中央値 '+fmt(score.errors.median)+'。':'まだ照合済みの予測はありません。')+(pending?' '+pending.targetIndex+'秒からの未来窓へ発行済み。':'')+(unknown?' 未採点 '+unknown+'件。':'')+' 完全な過去5窓以上と、AudioContext上で対象の開始より1秒以上前に発行できた場合のみ。未取得・中断は照合しません。録音時刻の証明や主世界の既存予測定規ではありません。';
 container.replaceChildren(title,svg,note,prediction,drawLiveAcousticGarden(rows));
}
