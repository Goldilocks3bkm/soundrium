import {describeCommonWitness} from './common-garden-witness.mjs';
const ns='http://www.w3.org/2000/svg',T=16000,fmt=(n,d=4)=>Number.isFinite(n)?n.toFixed(d):'未定義';
const el=(t,txt,cls)=>{const x=document.createElement(t);if(txt!=null)x.textContent=txt;if(cls)x.className=cls;return x;};
const svg=(t,a)=>{const x=document.createElementNS(ns,t);for(const [k,v] of Object.entries(a))x.setAttribute(k,String(v));return x;};
const time=n=>fmt(n.start/T,3)+'–'+fmt(n.end/T,3)+'秒';
const signed=(x,n=3)=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(n):'未定義';
function deltaPlot(w){
 const records=[['64',w.delta64],['32',w.delta32],['8',w.delta8]],m=Math.max(...records.flatMap(([,d])=>d.map(Math.abs)));
 const root=svg('svg',{viewBox:'0 0 320 165',width:'100%',style:'display:block;max-width:100%',role:'img','aria-label':'各帯域の符号付きBとAの差、上はBが多く下はAが多い。64、32、8の同じ縦尺度'});
 root.append(svg('rect',{x:0,y:0,width:320,height:165,rx:8,fill:'#f6f5ed'}));
 for(let q=0;q<records.length;q++){
  const [label,d]=records[q],yc=26+q*54,dx=276/d.length;
  const text=svg('text',{x:6,y:yc+3,'font-size':9,fill:'#4f625e'});text.textContent=label;root.append(text);
  root.append(svg('line',{x1:27,x2:307,y1:yc,y2:yc,stroke:'#a6aea3','stroke-width':.7}));
  for(let i=0;i<d.length;i++){const x=d[i],h=m>0?20*Math.abs(x)/m:0;if(h===0)continue;
   const b=svg('rect',{x:29+i*dx,y:x>=0?yc-h:yc,width:Math.max(.6,dx-.5),height:h,fill:x>=0?'#b7793f':'#46768e'}),t=svg('title',{});t.textContent=label+'帯域'+(i+1)+' B−A '+signed(x*100,5)+'百分点';b.append(t);root.append(b);}
 }
 const note=el('p',m===0?'全帯域差は実測0。':'3段共通縦軸 ±'+fmt(100*m,4)+'百分点。上橙＝Bに多い、下青＝Aに多い。','note');
 const wrap=el('div');wrap.append(root,note);return wrap;
}
function hprPlot(v){
 const root=svg('svg',{viewBox:'0 0 320 70',width:'100%',style:'display:block;max-width:100%',role:'img','aria-label':'AとBの直接HPRの実測構成比'});
 for(let q=0;q<2;q++){let x=24;const y=q*32+4,t=svg('text',{x:4,y:y+15,'font-size':11,fill:'#4b5751'});t.textContent=q===0?'A':'B';root.append(t);
  for(let i=0;i<3;i++){const m=(q===0?v.a:v.b)[i],w=288*m;root.append(svg('rect',{x,y,width:w,height:24,fill:['#759c8e','#cc9a6c','#9992be'][i]}));x+=w;}}
 return root;
}
export function renderCommonWitness(root,plan,selected,comparison,onChange){
 const card=el('details');card.open=!!comparison;card.append(el('summary','二つの観測地点の見え方を比べる'));
 const a=plan.nodes.find(n=>n.id===selected),candidates=plan.nodes.filter(n=>n.id!==selected);
 if(!a||!candidates.length){card.append(el('p','同じ尺度で二つ以上の実測区間を庭へ置いてね。','note'));root.append(card);return;}
 const label=el('label','A（青） '+time(a)+' と比べるB（橙） '),choose=el('select');choose.id='commonWitnessB';choose.setAttribute('aria-label','比較するBの元音区間');
 choose.style.cssText='display:block;width:100%;max-width:100%;';
 const none=el('option','比較する区間を選ぶ');none.value='';choose.append(none);
 for(const n of candidates){const o=el('option',time(n));o.value=n.id;choose.append(o);}
 choose.value=candidates.some(n=>n.id===comparison)?comparison:'';choose.onchange=()=>onChange(choose.value||null);label.append(choose);card.append(label);
 const w=choose.value?describeCommonWitness(plan,selected,choose.value):null;
 if(!w){card.append(el('p','同じ原録音・同じ尺度の実測地点だけを比べます。','note'));root.append(card);return;}
 const texture=el('div');texture.append(el('b','音色：粗さを変えると見えなくなる違い'),
 el('div','H8 '+fmt(w.texture.h8,6)+' ≤ H32 '+fmt(w.texture.h32,6)+' ≤ H64 '+fmt(w.texture.h64,6)),deltaPlot(w.texture),
 el('div','粗視化で失われた距離²：64→32 '+fmt(w.texture.loss64to32,6)+' / 32→8 '+fmt(w.texture.loss32to8,6)));
 card.append(texture);
 const m=el('div');m.append(el('b','形態：同じ原窓を直接観測した構成'));
 if(w.morphology){m.append(hprPlot(w.morphology),el('div',['H','P','R'].map((k,i)=>k+' '+signed(w.morphology.delta[i]*100,3)+'百分点').join(' / ')),el('div','H/P/R構成比のHellinger '+fmt(w.morphology.distance,6)),el('p','別の定規です。音色距離との大小を直接比較せず、近い辺も新しく作りません。','note'));}
 else m.append(el('p','一方または両方のH/P/Rに完全支持がありません。構成比の差・距離は未定義。','note'));
 if(w.rank)m.append(el('div','同じ適格候補 '+w.rank.eligible+'件内のBの順位：音色 '+w.rank.texture+'位 / 形態 '+w.rank.morphology+'位（未定義等 '+w.rank.excluded+'件は除外）'),el('p','距離差1e−8以内は同順位。順位が違っても別の問いの結果で、統計的矛盾や物理的な距離の判定ではありません。','note'));
 card.append(m);
 const extra=el('div');extra.append(el('b','補足音色の変化（B−A）'));
 if(w.moments){const [c,s,f]=w.moments.delta;extra.append(el('div','重心 '+signed(c,3)+' Hz / 幅 '+signed(s,3)+' Hz / 平坦度 '+(f!==0&&Math.abs(f)<1e-5?f.toExponential(4):signed(f,6))));}
 else extra.append(el('p','同じ支持の補足測定が揃っていません。','note'));
 card.append(extra,el('p','元の帯域、形態、座標、証書、譜面は変更しません。A/Bの選択と表示の切替だけです。','note'));root.append(card);
}
