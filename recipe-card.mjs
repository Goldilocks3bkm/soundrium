import {SWIRL_VERSION,SWIRL_LABEL,visualFamily} from './swirl-forms.mjs';
import {swirlLayerColors} from './swirl-parts.mjs';
// A read-only guide to an existing visual recipe. No new acoustic features,
// playback, source inference, coordinates, or distances.
export const CARD_VERSION='soundrium.recipe-card.v1';
const KEYS=['forest','snow','crystal','shore'],COLORS={forest:'#83ac83',snow:'#a9cfdf',crystal:'#aa90c6',shore:'#dcc185'};
const LABELS={forest:'葉',snow:'雪',crystal:'光鉱',shore:'岸辺'};
const FAMILIES={swirl:'一巻き花',bell:'釣鐘花',reed:'風の穂',tree:'枝葉の樹',shelf:'茸の棚',crystal:'鉱石花',cloud:'綿雲',ribbon:'流れ雲',star:'星の結晶',rain:'光の粒',veil:'薄い光幕',foldleaf:'折り葉の扇',shell:'重ね貝の花',spire:'硝子の塔',geode:'空洞の鉱花',rosette:'紙の蓮',fern:'羽根の林',kite:'空の折り紙',lantern:'吊り灯籠',crescent:'薄月の環',lattice:'透かし星籠',frostbranch:'霜枝',fernleaf:'ひらく葉',iceflower:'氷の花',lightseed:'灯の種',sunray:'光の扇',mist:'薄霧の羽'};
const finite=Number.isFinite,unit=x=>finite(x)&&x>=0&&x<=1;
const sum=a=>a.reduce((s,x)=>s+x,0),fmt=(x,n=2)=>finite(x)?x.toFixed(n):'未定義',pct=x=>unit(x)?Math.round(x*100)+'%':'未定義';
const weights=w=>w&&KEYS.every(k=>unit(w[k]))&&Math.abs(sum(KEYS.map(k=>w[k]))-1)<1e-5?Object.fromEntries(KEYS.map(k=>[k,w[k]])):null;
const color=c=>{
 if(!c||![c.h,c.s,c.l].every(unit))return null;
 const a=c.s*Math.min(c.l,1-c.l);
 const channel=n=>{const k=(n+c.h*12)%12;return c.l-a*Math.max(-1,Math.min(k-3,9-k,1));};
 return '#'+[0,8,4].map(n=>Math.round(255*channel(n)).toString(16).padStart(2,'0')).join('');
};
function familyLabel(k,labels){return typeof labels?.[k]==='string'?labels[k]:FAMILIES[k]??'意匠名未対応';}
function sourceLabel(node,opts){
 const title=typeof opts.sourceTitle==='string'&&opts.sourceTitle.trim()?opts.sourceTitle:null;
 const name=typeof opts.sourceName==='string'?opts.sourceName:typeof node.sourceName==='string'?node.sourceName:null;
 return {title:node.numericOnly===true?'仮想数値例':title??name??'元録音名未確認',name:node.numericOnly===true?null:name,time:finite(node.start)&&finite(node.end)?fmt(node.start,3)+'–'+fmt(node.end,3)+' 秒':null,
   sourceHash:typeof node.sourceHash==='string'?node.sourceHash:null,startFrame:Number.isSafeInteger(node.startFrame)?node.startFrame:null,endFrame:Number.isSafeInteger(node.endFrame)?node.endFrame:null};
}
export function buildRecipeCard(node,opts={}){
 const source=sourceLabel(node??{},opts);
 if(!node||node.shortOnly||node.scaleMs!=null&&node.scaleMs!==1000||!finite(node.start)||!finite(node.end)||Math.abs(node.end-node.start-1)>1e-6)return {version:CARD_VERSION,status:'unsupported-scale',source};
 const r=node.recipe;if(node.notComparable||node.valid!==true||!r)return {version:CARD_VERSION,status:'unavailable',source,actualSilence:node.numericOnly===false&&node.rms===0};
 const s=unit(opts.phase)&&typeof opts.stateAt==='function'?opts.stateAt(r,opts.phase):null;
 const p=typeof opts.paintAt==='function'?opts.paintAt(r,s,opts.abstract===true):null;
 const m=r.mosaic,final=weights(m?.weights),self=weights(m?.individualWeights),context=m?.context;
 const neighborMix=context&&unit(context.mix)&&Array.isArray(context.usedNeighbors)&&context.usedNeighbors.length<=8&&context.usedNeighbors.length>0&&context.usedNeighbors.every(e=>typeof e.id==='string'&&finite(e.d)&&e.d>=0&&unit(e.influence))&&new Set(context.usedNeighbors.map(e=>e.id)).size===context.usedNeighbors.length&&final&&self?context.mix:null;
 const neighbors=neighborMix===null?[]:context.usedNeighbors.filter(e=>typeof e.id==='string'&&finite(e.d)&&e.d>=0&&unit(e.influence)).map(e=>{
  const o=typeof opts.neighborOf==='function'?opts.neighborOf(e.id):null;
  return {id:e.id,d:e.d,influence:e.influence,name:typeof o?.name==='string'?o.name:null,time:finite(o?.start)&&finite(o?.end)?fmt(o.start,3)+'–'+fmt(o.end,3)+' 秒':null,visible:typeof o?.visible==='boolean'?o.visible:null};
 });
 const masses=Array.isArray(r.bands)&&r.bands.length===8&&r.bands.every((b,i)=>b.band===i&&unit(b.mass))&&Math.abs(sum(r.bands.map(b=>b.mass))-1)<1e-5?r.bands.map(b=>b.mass):null;
 const env=Array.isArray(r.shape?.relativeRms)&&r.shape.relativeRms.length===20&&r.shape.relativeRms.every(unit)?r.shape.relativeRms.slice():null;
 const growth=env&&s&&Number.isSafeInteger(s.completedBins)&&s.completedBins>=0&&s.completedBins<=20&&unit(s.growth)?{completedBins:s.completedBins,cumulative:s.growth,phase:opts.phase}:null;
 const before=neighborMix!==null?familyLabel(context.individualVariant,opts.familyLabels):null;
 const f=r.swirlForm,swirl=f?.version===SWIRL_VERSION&&Array.isArray(f.layers)&&f.layers.length===4?{shape:f.shape,baseLabel:familyLabel(r.family,opts.familyLabels),layers:f.layers.map(l=>({pair:l.pair,mass:l.mass,energy:l.energy,width:l.width,height:l.height})),colors:swirlLayerColors(r,opts.abstract===true)}:null;
 return {version:CARD_VERSION,status:'ok',source,numericOnly:node.numericOnly===true,...(swirl?{swirl}:{}),family:visualFamily(r),label:swirl?SWIRL_LABEL[visualFamily(r)]:familyLabel(r.family,opts.familyLabels),before,rule:typeof r.rule==='string'?r.rule:null,
   swatch:color(p?.base),accent:color(p?.accent),accentMix:unit(p?.mix)?p.mix:null,weights:final,selfWeights:self,neighborMix,neighbors,
   contextChanged:neighborMix!==null&&typeof context.changed==='boolean'?context.changed:null,
   contextScope:neighborMix!==null?context.scope??null:null,threshold:neighborMix!==null&&finite(context.threshold)?context.threshold:null,lens:neighborMix!==null?context.lens??null:null,
   totalNeighbors:neighborMix!==null&&Number.isSafeInteger(context.totalNeighbors)?context.totalNeighbors:null,
   masses,env,growth,
   level:finite(node.rmsDb)?node.rmsDb:null,actualSilence:node.numericOnly===false&&node.rms===0,motion:finite(r.motion?.meanTV)?r.motion.meanTV:null,
   micro:r.micro&&['H','P','R'].every(k=>unit(r.micro[k]))&&Math.abs(sum(['H','P','R'].map(k=>r.micro[k]))-1)<1e-5?{...r.micro}:null};
}
const NS='http://www.w3.org/2000/svg';
const S=(tag,attrs={})=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;};
const H=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text!==null)e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;};
// Pictogram only, never claim this is the exact mesh or a recovered source.
export function specimenGlyph(model){
 const g=S('svg',{viewBox:'0 0 100 100','aria-hidden':'true',style:'width:100%;height:auto;display:block'});
 const base=model.swatch??'#b6c1b6',mono='#667e70',fill=(d,c=base)=>g.append(S('path',{d,fill:c,stroke:mono,'stroke-width':1.1,'stroke-linejoin':'round'}));
 const line=(d,c=mono,w=1.5)=>g.append(S('path',{d,fill:'none',stroke:c,'stroke-width':w,'stroke-linecap':'round'}));
 const ell=(x,y,rx,ry,col=base,rot=0)=>g.append(S('ellipse',{cx:x,cy:y,rx,ry,fill:col,stroke:mono,'stroke-width':.8,transform:'rotate('+rot+' '+x+' '+y+')'}));
 const f=model.family;
 if(model.swirl){
  line('M50 93L50 57',mono,3);fill('M31 57L50 78L69 57Z','#c4a77d');
  const ls=model.swirl.layers,cs=model.swirl.colors;
  for(let j=0;j<4;j++)ell(50,53-j*10,Math.max(5,32*ls[j].width),Math.max(4,20*ls[j].height),cs?.[j]??base);
  if(model.swirl.shape==='swirl')fill('M46 22Q45 11 50 6Q57 14 55 22Z',cs?.[3]??base);
 }
 else if(['cloud','veil','mist','ribbon'].includes(f)){ell(33,57,21,13);ell(52,49,26,18);ell(73,58,19,12);line('M19 70 Q45 84 80 70',base,3);}
 else if(['star','lightseed','sunray','lattice','kite','crescent','rain','lantern'].includes(f)){
  if(f==='crescent')fill('M66 13A36 36 0 1 0 85 67A30 30 0 0 1 66 13Z');
  else if(f==='lantern')fill('M29 28Q50 13 71 28L66 76Q50 89 34 76Z');
  else if(f==='kite')fill('M50 10L84 46L50 78L16 46Z');
  else if(f==='rain'){for(let i=0;i<5;i++)ell(20+i*15,28+(i%2)*18,5,12);}
  else {const pts=[];for(let i=0;i<16;i++){const a=i*Math.PI/8-Math.PI/2,r=i%2?14:34;pts.push((50+r*Math.cos(a))+','+(50+r*Math.sin(a)));}g.append(S('polygon',{points:pts.join(' '),fill:base,stroke:mono}));ell(50,50,7,7,'#fff4cf');}
 }
 else if(['tree','frostbranch','fern','fernleaf','reed'].includes(f)){line('M50 88Q48 60 51 20',mono,3);for(let i=0;i<4;i++){const y=31+i*13;line('M50 '+y+'Q33 '+(y-5)+' 22 '+(y-14));line('M50 '+y+'Q67 '+(y-5)+' 78 '+(y-14));ell(27,y-11,7,14,base,-55);ell(73,y-11,7,14,base,55);}}
 else if(['crystal','spire','geode','iceflower'].includes(f)){fill('M50 12L65 36L62 82L36 82L34 36Z');fill('M21 36L34 52L31 84L12 84Z');fill('M79 35L88 58L85 85L66 85Z');line('M50 12L50 82','#fff9e3');}
 else if(f==='shelf'){line('M50 86L50 48',mono,4);fill('M13 48Q25 10 50 13Q75 10 87 48Q50 65 13 48Z');line('M24 48Q50 58 76 48','#fff8df');}
 else if(f==='shell'){for(let i=0;i<5;i++){const y=20+i*11;fill('M'+(20+i*4)+' '+y+' Q50 '+(y+35)+' '+(80-i*4)+' '+y+' Q50 '+(y+50)+' '+(20+i*4)+' '+y+'Z');}}
 else if(f==='swirl'){line('M50 88L50 64',mono,3);fill('M17 64Q7 50 25 39Q19 24 43 24Q38 8 56 6Q54 22 69 26Q91 37 79 49Q98 64 70 70Q40 81 17 64Z');line('M20 62Q48 70 78 51M27 39Q50 48 71 29','#fff6dd',2);}
 else {line('M50 91L50 59',mono,2.5);const a=model.masses;for(let i=0;i<8;i++){const t=i*45,rad=t*Math.PI/180;const len=a?9+15*Math.sqrt(a[i]):16;ell(50+Math.sin(rad)*len*.7,37-Math.cos(rad)*len*.7,7,len,base,t); }ell(50,37,8,8,'#fff4cc');}
 if(model.accent&&model.accentMix!==null&&model.accentMix>0)ell(79,15,7,7,model.accent);
 return g;
}
function stack(w,title){
 const block=H('div',null,{class:'rc-stack'});block.append(H('b',title));
 if(!w){block.append(H('span',' 未定義'));return block;}
 const bar=H('div',null,{class:'rc-stack-bar',role:'img','aria-label':KEYS.map(k=>LABELS[k]+' '+pct(w[k])).join('、')});
 for(const k of KEYS){const el=H('i',null,{style:'flex-basis:'+(100*w[k])+'%;background:'+COLORS[k]});el.title=LABELS[k]+' '+pct(w[k]);bar.append(el);}block.append(bar);
 const key=H('div',null,{class:'rc-keys'});for(const k of KEYS)key.append(H('span',LABELS[k]+' '+pct(w[k]),{style:'border-left:4px solid '+COLORS[k]}));block.append(key);return block;
}
export function mountRecipeCard(container,node,opts={}){
 const root=H('section',null,{class:'recipe-card','aria-label':'景色のレシピ'});
 const style=H('style',`.recipe-card{color:#3a584d;background:#faf8e9;border:1px solid #d2ddca;border-radius:16px;padding:12px;font:14px/1.45 system-ui,sans-serif;box-sizing:border-box;overflow-wrap:anywhere}.recipe-card h3{font-size:17px;margin:0}.recipe-card p{margin:5px 0}.recipe-card .rc-source{font-size:11px;color:#627c70}.recipe-card .rc-head{display:grid;grid-template-columns:88px minmax(0,1fr);gap:12px;align-items:center}.recipe-card .rc-glyph{background:#eff0d9;border-radius:14px;padding:5px}.recipe-card .rc-head b{font-size:18px}.recipe-card .rc-swatch{display:inline-block;border:1px solid #aab9aa;border-radius:8px;width:24px;height:16px;vertical-align:middle}.recipe-card .rc-stack{margin:8px 0}.recipe-card .rc-stack-bar{display:flex;height:15px;border-radius:8px;overflow:hidden;background:#efefe6}.recipe-card .rc-stack-bar i{height:100%;min-width:0;flex-grow:0;flex-shrink:0}.recipe-card .rc-keys{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;font-size:10px;margin:4px 0}.recipe-card .rc-keys span{padding-left:3px;white-space:nowrap}.recipe-card .rc-note{font-size:11px;color:#627c70}.recipe-card .rc-context{border:1px solid #d8dfc9;border-radius:11px;padding:8px;background:#f2f2dc}.recipe-card details{margin-top:8px}.recipe-card summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:650}.recipe-card .rc-bands{display:flex;align-items:end;gap:3px;height:44px;background:#eeefdd;padding:4px;border-radius:8px}.recipe-card .rc-bands i{flex:1;background:#78a88e;min-width:0}.recipe-card button{min-height:44px}.recipe-card .rc-growth{font-size:12px}.recipe-card progress{width:100%;height:12px;accent-color:#82a68d}`);
 const area=H('div',null);root.append(style,area);container.append(root);
 function update(n,o=opts){
  const m=buildRecipeCard(n,o);area.replaceChildren();area.append(H('h3','景色のレシピ'));
  const src=m.source;area.append(H('p',src.title+(src.time?' · '+src.time:''),{class:'rc-source'}));
  if(src.name&&src.name!==src.title)area.append(H('p','元ファイル：'+src.name,{class:'rc-source'}));
  if(m.status!=='ok'){area.append(H('p',m.status==='unsupported-scale'?'この尺度は別の観測室へ。1秒の形の説明を補いません。':m.actualSilence?'実無音。比較できる造形はありません。元の録音は保持されています。':'比較できる造形がまだありません。元の録音は保持されています。'));return m;}
  const head=H('div',null,{class:'rc-head'}),glyph=H('div',null,{class:'rc-glyph'});glyph.append(specimenGlyph(m),H('span','形の記号',{class:'rc-note'}));
  const info=H('div',null);info.append(H('b',m.label));
  if(m.swirl)info.append(H('p','基礎意匠：'+m.swirl.baseLabel,{class:'rc-note'}));
  if(m.before&&m.contextChanged&&!m.swirl)info.append(H('p','単独の姿：'+m.before+' → 近傍混成：'+m.label,{class:'rc-note'}));
  const sw=H('p',null);sw.append(H('span',null,{class:'rc-swatch',style:'background:'+(m.swatch??'#ebeee5')}),H('span',m.swatch?' 現在の基調色':' 色の情報なし'));info.append(sw,H('p','録音を写した形ではなく、音の数値に対応する意匠。',{class:'rc-note'}));head.append(glyph,info);area.append(head);
  if(m.swirl){const box=H('div',null,{class:'rc-context'});box.append(H('b','4層の花冠（固定装飾文法）'));for(const [i,l] of m.swirl.layers.entries()){const row=H('p',null);row.append(H('span',null,{class:'rc-swatch',style:'background:'+(m.swirl.colors?.[i]??'#ebeee5')}),H('span',' 帯域 '+(i*2+1)+'–'+(i*2+2)+' · 質量 '+pct(l.mass)+' · 相対包絡エネルギー '+pct(l.energy)));box.append(row);}box.append(H('p','4層は音源数ではありません。色は混成配分と帯域・包絡を描いた顔料。上の基調色は従来の色の定規です。',{class:'rc-note'}));area.append(box);}
  if(m.weights)area.append(stack(m.weights,'色・姿に混ざる4つの素材（概数）'));
  else area.append(H('p','4素材の混成は未対応・未定義。',{class:'rc-note'}));
  if(m.neighborMix!==null){const c=H('div',null,{class:'rc-context'});c.append(H('b','自分の音と、つながった音'),H('p','自分 '+pct(1-m.neighborMix)+' ＋ 近傍 '+pct(m.neighborMix)+'（造形の配分）'),H('p','使った音 '+m.neighbors.length+'件'+(m.totalNeighbors!==null?' / 支持あり '+m.totalNeighbors+'件':'')),H('p',m.swirl?'基礎意匠に近傍の混成が加わり、花冠の色と層を決める。':m.contextChanged?'近傍によって形の種類が変わった':m.contextChanged===false?'形の種類はそのまま。色・配分は混ざる':'形の変化は未定義',{class:'rc-note'}));area.append(c);}
  else area.append(H('p','近傍混成の記録なし（孤立・支持不足・旧造形などを含む）。',{class:'rc-note'}));
  if(m.growth){const box=H('div',null,{class:'rc-growth'});box.append(H('b','窓内で育つ姿'),H('p','完了した50ms窓 '+m.growth.completedBins+'/20 · 累積エネルギー '+pct(m.growth.cumulative)),H('progress',null,{max:1,value:m.growth.cumulative,'aria-label':'完了窓の累積エネルギー比'}));area.append(box);}else area.append(H('p','窓内の育ち：現在の時間状態なし・未定義。',{class:'rc-note'}));
  const details=H('details',null);details.append(H('summary','音と形の詳しい関係'));
  if(m.selfWeights)details.append(stack(m.selfWeights,'この音だけの配分'));
  if(m.rule)details.append(H('p','造形規則：'+m.rule,{class:'rc-note'}));
  if(m.masses){const bars=H('div',null,{class:'rc-bands',role:'img','aria-label':m.masses.map((x,i)=>'帯域 '+(i+1)+' '+pct(x)).join('、')});m.masses.forEach((x,i)=>bars.append(H('i',null,{style:'height:'+(100*x)+'%',title:'帯域 '+(i+1)+' '+pct(x)})));details.append(H('p','8つの帯域の比率（低→高）'),bars);}else details.append(H('p','帯域の比率：未定義'));
  if(m.env){const v=S('svg',{viewBox:'0 0 200 36',role:'img','aria-label':'相対包絡20窓',style:'width:100%;height:36px'});v.append(S('polyline',{points:m.env.map((x,i)=>(i/19*198+1)+','+(35-32*x)).join(' '),fill:'none',stroke:'#729a88','stroke-width':1.6}));details.append(H('p','1秒の相対包絡（20×50ms）'),v);}else details.append(H('p','包絡：未定義'));
  details.append(H('p','Level '+(m.actualSilence?'実無音（RMS 0）':m.level===null?'未定義':fmt(m.level,1)+' dBFS')+' / Motion '+fmt(m.motion,3)+' / H/P/R '+(m.micro?['H','P','R'].map(k=>pct(m.micro[k])).join(' / '):'未定義')));
  if(m.neighbors.length){details.append(H('p','確定した音響近傍・距離（Hellinger、'+(m.lens==='coarse'?'粗8':m.lens==='detail'?'細32':'定規未確認')+'）。色の配分や画面の近さとは別。'));
   for(const e of m.neighbors){const t=(e.name??e.id)+(e.time?' · '+e.time:'')+' · 距離 '+fmt(e.d,4)+' · 造形係数 '+fmt(e.influence,3)+(e.visible===false?' · 非表示層':'');
    const item=H('p',t,{class:'rc-note'});if(e.visible!==false&&typeof o.onNeighbor==='function'){const b=H('button','この音へ',{type:'button'});b.onclick=()=>o.onNeighbor(e.id);item.append(b);}details.append(item);}
   details.append(H('p','暫定閾値 '+fmt(m.threshold,4)+'。'+(m.contextScope==='all-record-supported-threshold-neighbors'?'全録音の確定関係':m.contextScope==='visible-supported-threshold-neighbors'?'表示中の確定関係':'近傍関係（範囲未確認）')+'を使用。独立再訪・実位置の証拠ではありません。',{class:'rc-note'}));}
  details.append(H('p','元の音の意味・生き物・気温を推定したものではありません。育ちの時間は録音済み窓の演出で、年月の成長ではありません。',{class:'rc-note'}));area.append(details);return m;
 }
 update(node,opts);return {update,destroy(){root.remove();}};
}
