const e=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
const fmt=(v,d=3)=>Number.isFinite(v)?v.toFixed(d):'未定義',names=['forest','snow','crystal','shore'],labels={forest:'葉',snow:'雪',crystal:'光鉱',shore:'岸'};
const kinds={placement:'配置',family:'形の種類',shape:'造形寸法・層',pigment:'基礎顔料',mosaic:'混成の比率','relief-marks':'H/P/R表面意匠の割当'};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function line(x,label,s){x.append(e('div',label+'：'+s))}
function pigment(x,c){if(!c)return e('span','未対応');const s=e('span',fmt(c.h,4)+' / '+fmt(c.s,3)+' / '+fmt(c.l,3));const chip=e('i');chip.style.cssText='display:inline-block;width:2em;height:1em;border:1px solid #d0c9ba;margin-right:.4em;border-radius:3px;background:hsl('+(c.h*360)+' '+(c.s*100)+'% '+(c.l*100)+'%);';s.prepend(chip);return s;}
function stateCard(s,label){
 const c=e('div',null,'info-card');c.append(e('b',label));line(c,'形／位置',String(s.family??'未定義')+' ／ '+s.position.map(v=>fmt(v)).join(', '));
 line(c,'寸法・高さ',fmt(s.scale)+' ／ '+fmt(s.height));
 const p=e('div','基礎顔料 H/S/L：');p.append(pigment(c,s.basePaint));c.append(p);
 if(s.weights){line(c,'混成',names.map(k=>labels[k]+' '+fmt(s.weights[k]*100,1)+'%').join(' ／ '));}
 if(s.swirl)line(c,'層花造形',s.swirl.shape+' ／ 柔らかさ '+fmt(s.swirl.softness));
 if(s.hpr){line(c,'観測H/P/R（元の比）',['H','P','R'].map(k=>fmt(s.hpr.shares[k]*100,1)+'%').join(' ／ '));line(c,'表面意匠の数',s.hpr.marks?.join(' / ')??'未定義');}
 else line(c,'H/P/R','対応する実測支持のある表面意匠は未確認');
 if(s.context?.valid){
  line(c,'近傍混成',fmt(s.context.mix)+' ／ 確認辺 '+s.context.used.length+'本');
  const q=e('details');q.append(e('summary','確定辺の根拠IDと距離'));for(const x of s.context.used)q.append(e('p',x.id+' ／ d='+fmt(x.d,6)+' ／ 造形寄与 '+fmt(x.influence)));
  c.append(q);
 }else line(c,'近傍混成','未使用');
 return c;
}
export function renderGrowthWitness(root,record,{currentView,onGuide=()=>{},nameFor=h=>h}={}){
 if(!record)return;
 const list=record.witnesses??[];
 const intro=e('div',null,'info-card');
 intro.append(e('b','変わった姿の根拠'),e('p','同じ観測ID・同じ元数値・同じ定規・同じ造形設定で、録音追加の直前と直後を比べた表示レシピです。観測値の変化や音源の変化ではありません。端末内の今回案内のみ。','note'));
 if(record.view&&!equal(record.view,currentView))intro.append(e('p','現在とは異なる表示条件で記録された比較です。案内先の現景色が同じとは限りません。','note'));
 if(record.comparisonStatus==='not-comparable-or-no-prior-view')intro.append(e('p','今回の追加は保存済みの比較可能な直前ビューを確認できないため、既存点の変化を判定していません。','note'));
 if(record.unknown?.length)line(intro,'比較を保留した既存点',record.unknown.length+'（異校正・元支持/造形版・確認辺不一致など）');
 if(record.contextOnlyCount)line(intro,'近傍条件のみが変化した比較件数',String(record.contextOnlyCount)+'（見た目の変化とは数えない）');
 line(intro,'表示変化の根拠がある点',String(list.length));root.append(intro);
 if(!list.length)return;
 const outer=e('details');outer.append(e('summary','育ちの前後を比較する（'+list.length+'件）'));
 const holder=e('div'),more=e('button','次の比較を表示');more.type='button';let at=0;
 function append(){
  for(const w of list.slice(at,at+10)){
   const d=e('details');d.append(e('summary',w.kinds.map(k=>kinds[k]??k).join('・')+' ／ '+nameFor(w.sourceHash)));
   const row=e('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:6px;';
   const l=stateCard(w.before,'追加直前'),r=stateCard(w.after,'追加直後');for(const c of [l,r])c.style.cssText='flex:1 1 220px;min-width:0;overflow-wrap:anywhere;';row.append(l,r);
   const button=e('button','今の地図でこの音を探す');button.type='button';button.onclick=()=>onGuide(w.id);
   d.append(e('p','元支持 '+w.id+' ／ '+w.startFrame+'–'+w.endFrame+' frames'),e('p','今回追加した録音：'+nameFor(w.addedSource)),row);
   if(w.before.hpr&&w.after.hpr&&equal(w.before.hpr.shares,w.after.hpr.shares))d.append(e('p','H/P/R観測比は同じです。形が変わっても新しいH/P/R測定とは扱いません。','note'));
   d.append(button);holder.append(d);
  }
  at+=10;more.hidden=at>=list.length;
 }
 more.onclick=append;append();outer.append(holder,more);root.append(outer);
}
