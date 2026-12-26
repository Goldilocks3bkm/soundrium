import {witnessPair} from './recurrence-witness.mjs';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
export function mountRecurrenceWitness(root,{getModel,openPoint,canShowPair=()=>false,onShowPair=()=>{}}){
 const section=el('section',undefined,'recurrence-witness');
 const choose=el('select');choose.setAttribute('aria-label','反復の観測尺度');
 for(const scale of [1,5,30]){const o=el('option',scale+'秒');o.value=String(scale);choose.append(o);}
 const result=el('div');
 section.append(el('h3','反復の織り目'),el('p','録音中のどの時間同士が似ているかを観測した証拠。青緑は閾値内の反復候補、灰緑は比較したが閾値外、薄色は比較対象外・支持なし。地図上の距離や、同じ音源の証明ではありません。','note'),choose,result);
 root.append(section);
 function render(){
  result.replaceChildren();const m=getModel(Number(choose.value));
  if(!m.valid){result.append(el('p',m.reason,'note'));return;}
  const fmt=x=>x==null?'未定義':(100*x).toFixed(1)+'%';
  result.append(el('p','反復率 '+fmt(m.RR)+'・斜めの連続 '+fmt(m.DET)+'・縦の持続 '+fmt(m.LAM)+'。工学閾値 '+m.threshold+'／'+m.metric,'note'));
  const grid=el('canvas');grid.width=m.size*6;grid.height=m.size*6;
  grid.style.cssText='width:min(100%,310px);height:auto;aspect-ratio:1;border:1px solid #9baea4;border-radius:8px;cursor:crosshair;display:block;margin:8px auto;image-rendering:pixelated';
  grid.setAttribute('role','img');grid.setAttribute('aria-label','反復行列。横軸・縦軸とも元録音の時間順。下の選択欄でも組を指定できます。');
  const ctx=grid.getContext('2d');
  for(let i=0;i<m.size;i++)for(let j=0;j<m.size;j++){const k=i*m.size+j;ctx.fillStyle=m.eligible[k]?(m.recurrent[k]?'#427e70':'#a9b8ae'):'#efece1';ctx.fillRect(j*6,i*6,6,6);}
  const fields=el('div',undefined,'score-controls'),a=el('select'),b=el('select');
  for(const [sel,label] of [[a,'時間A'],[b,'時間B']]){sel.setAttribute('aria-label',label);for(let i=0;i<m.size;i++){const s=m.supports[i],o=el('option',label+' '+(s.startFrame/s.rate).toFixed(3)+'秒');o.value=String(i);sel.append(o);}fields.append(sel);}
  const detail=el('div');
  // Open a compared pair, not an excluded diagonal, on first display when possible.
  let first=m.recurrent.findIndex(x=>x===1);if(first<0)first=m.eligible.findIndex(x=>x===1);
  a.value=String(first>=0?Math.floor(first/m.size):0);b.value=String(first>=0?first%m.size:0);
  function show(){
   const pair=witnessPair(m,Number(a.value),Number(b.value));detail.replaceChildren();if(!pair)return;
   const span=s=>(s.startFrame/s.rate).toFixed(3)+'–'+(s.endFrame/s.rate).toFixed(3)+'秒';
   detail.append(el('p',span(pair.a)+' × '+span(pair.b)+'：'+({unknown:'比較対象外・支持なし',recurrent:'反復候補（閾値内）',nonrecurrent:'閾値外（この定規）'})[pair.state]));
   if(m.scale>1&&pair.state==='recurrent'&&canShowPair(m,Number(a.value),Number(b.value))){const mark=el('button','この反復候補を世界に映す','panel-button');mark.type='button';mark.onclick=()=>onShowPair(m,Number(a.value),Number(b.value));detail.append(mark);}
   if(m.scale>1&&pair.state!=='unknown')for(const [label,s] of [['Aの元の場所',pair.a],['Bの元の場所',pair.b]]){const btn=el('button',label,'panel-button');btn.type='button';btn.onclick=()=>openPoint(s.id);detail.append(btn);}
  }
  grid.addEventListener('click',event=>{const r=grid.getBoundingClientRect();const x=Math.max(0,Math.min(m.size-1,Math.floor((event.clientX-r.left)/r.width*m.size))),y=Math.max(0,Math.min(m.size-1,Math.floor((event.clientY-r.top)/r.height*m.size)));a.value=String(y);b.value=String(x);show();});
  a.onchange=b.onchange=show;
  result.append(grid,el('p','左上が窓の始まり、右下が終わり。対角線・重複支持・欠測は比較対象外。','note'),fields,detail);show();
 }
 choose.onchange=render;render();
}
