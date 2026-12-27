// M9.8 world guide: the paper Duet先生 reads from. DOM only; text goes in as text.
// It never touches the scene, storage or audio. Every action is a callback that
// the page already had, and runs only when somebody presses it.
import {GUIDE_RULES,STATUS_WORDS,NATURES,valueOf,fixed} from './world-guide-catalog.mjs';
import {SILHOUETTE_LABELS} from './m6-silhouette.mjs';
import {buildGuideSlip,slipMarkdown,valueText,valueWord} from './world-guide-export.mjs';

const NS='http://www.w3.org/2000/svg';
export const GUIDE_TABS=Object.freeze([['world','この世界'],['form','この形'],['history','変わったこと']]);
const GLYPHS={
 radial:'M24 24 24 5M24 24 40 14M24 24 42 32M24 24 24 43M24 24 6 32M24 24 8 14|M24 5l3 6-3 5-3-5ZM40 14l-3 5-6 1 2-5ZM42 32l-6 1-5-3 5-2ZM24 43l-3-6 3-5 3 5ZM6 32l6-4 5 2-5 3ZM8 14l7 1 2 5-6-1Z',
 branch:'M24 44V26M24 34 12 22M24 28 37 15M24 26 21 7M12 22 7 13M37 15 42 9M37 15 31 7|',
 layer:'|M6 36h32l4 5H9ZM10 27h30l4 5H7ZM5 18h29l5 5H9ZM12 9h25l4 5H8Z',
 shell:'M33 11A17 17 0 1 0 41 27M29 17A9.500 9.500 0 1 0 33.500 26|',
 other:'M24 8A16 16 0 1 1 23.900 8M15 24h18|',
 sky:'M8 30Q24 14 40 30M12 38h24M16 43h16|M24 6l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z'
};
/** Pure renderer: `state` = {evidence, words}; `on` = page callbacks. */
export function mountWorldGuide(host,{state,on,tab='world',opened=new Set(),context=()=>({})}){
 const doc=host.ownerDocument,root=doc.createElement('section');root.className='world-guide';root.setAttribute('aria-label','ワールドガイド');host.append(root);
 let current=GUIDE_TABS.some(([k])=>k===tab)?tab:'world',data=state,scope='world',picked=null,alive=true,sound={active:false,id:null},turning=true;
 const el=(t,c,x)=>{const n=doc.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n;};
 const svg=(t,a={})=>{const n=doc.createElementNS(NS,t);for(const [k,v] of Object.entries(a))n.setAttribute(k,String(v));return n;};
 const button=(label,fn,{cls='guide-button',key=null,disabled=false,reason=null}={})=>{const b=el('button',cls,label);b.type='button';b.disabled=disabled;if(key)b.dataset.guideKey=key;if(reason)b.title=reason;b.addEventListener('click',fn);return b;};
 const fold=(id,title,cls='guide-card')=>{const d=el('details',cls),s=el('summary',null,title);d.dataset.guideFold=id;s.dataset.guideKey='fold:'+id;d.open=opened.has(id);d.append(s);d.addEventListener('toggle',()=>{if(!alive||!d.isConnected)return;if(d.open)opened.add(id);else opened.delete(id);});return d;};
 const glyph=(kind,size=40)=>{const [lines,fills]=(GLYPHS[kind]??GLYPHS.other).split('|'),g=svg('svg',{viewBox:'0 0 48 48',width:size,height:size,'aria-hidden':'true',class:'guide-glyph guide-glyph-'+(GLYPHS[kind]?kind:'other')});if(fills)g.append(svg('path',{d:fills,class:'fill'}));if(lines)g.append(svg('path',{d:lines,class:'line'}));return g;};
 function speech(lines){
  const box=el('div','guide-speech'),pic=el('span','guide-face');pic.setAttribute('aria-hidden','true');pic.dataset.pose=current;if(turning)pic.classList.add('turning');pic.append(el('i'));
  const bubble=el('div','guide-bubble');bubble.append(el('b','guide-name','Duet先生'));for(const x of lines)if(x)bubble.append(el('p',null,x));box.append(pic,bubble);return box;
 }
 function blocks(rows,into){for(const b of rows??[]){const p=el('p','guide-line guide-'+b.nature);if(NATURES[b.nature])p.append(el('span','guide-tag',b.nature==='fact'&&data.evidence.view.state==='hypothetical'?'仮の数値':NATURES[b.nature]),doc.createTextNode(b.text));else p.textContent=b.text;into.append(p);}return into;}
 function deeper(rows,into,id){if(!rows?.length)return;const d=fold(id,'もう少し細かい話','guide-more');blocks(rows,d);into.append(d);}
 function lines(rows,into){const dl=el('dl','guide-pairs');for(const [k,v] of rows){dl.append(el('dt',null,k),el('dd',null,v));}into.append(dl);return into;}
 function jump(id,label,key){return button(label,()=>on.select(id),{cls:'guide-jump',key});}

 const here=()=>sound.active&&sound.id!=null&&sound.id===data.evidence.node?.id,elsewhere=()=>sound.active&&!here();
 function worldPanel(p){
  const w=data.words.world,e=data.evidence;p.append(speech(w.lead));
  if(w.chips.length){const ul=el('ul','guide-chips');for(const [k,v] of w.chips){const li=el('li');li.append(el('small',null,k),el('b',null,v));ul.append(li);}p.append(ul);}
  if(w.action==='add'){p.append(button('音を追加する',()=>on.add(),{cls:'guide-button primary',key:'add'}));const s=button('音声なしの見本で試す',()=>on.example(),{key:'example'});p.append(s);return;}
  if(w.action==='wait')return;
  if(w.action==='scale'){p.append(button('音の尺度を選び直す',()=>on.scale(),{cls:'guide-button primary',key:'scale'}));return;}
  if(w.action==='show-layers')p.append(button('録音の層を開く',()=>on.layers(),{cls:'guide-button primary',key:'layers'}));
  else p.append(button('形を選んで、理由を聞く',()=>show('form'),{cls:'guide-button primary',key:'to-form'}));
  if(w.action==='demo')p.append(button('自分の音を追加する',()=>on.add(),{key:'add'}));
  for(const c of w.cards){
   const d=fold('world:'+c.id,c.title);blocks(c.blocks,d);deeper(c.more,d,'more:world:'+c.id);
   if(c.id==='forms'&&c.forms?.length)d.append(formBars(c));
   if(c.lines?.length)lines(c.lines,d);
   if(c.links){const o=el('div','guide-ops');for(const k of c.links)o.append(button({inspect:'観測室へ',macro:'時間の地層へ',stereo:'左右の音へ'}[k],()=>on[k](),{key:'beyond:'+k}));d.append(o);}
   if(c.scale)d.append(colourScale());
   if(c.structures?.length)d.append(structureList(c));
   p.append(d);
  }
  p.append(detailFold('world',Object.values(e.world).flat()),slipFold());
 }
 function formBars(c){
  const ul=el('ul','guide-forms'),max=Math.max(1,...c.forms.map(f=>f.count));
  for(const f of c.forms){const li=el('li'),b=button('',()=>on.select(f.representative),{cls:'guide-form-row',key:'form:'+f.kind}),bar=el('span','guide-bar'),i=el('i');i.style.width=(100*f.count/max).toFixed(1)+'%';bar.append(i);
   b.append(glyph(f.kind,34),el('span','guide-form-name',f.label),bar,el('b',null,f.count+'個'));b.setAttribute('aria-label',f.label+' '+f.count+'個。代表の理由を見る');li.append(b);ul.append(li);}
  return ul;
 }
 function colourScale(){const d=el('div','guide-colour');d.setAttribute('role','img');d.setAttribute('aria-label','低いほうの橙から、黄、緑、青、紫を通って、高いほうの桃色まで');d.append(el('i'),el('small',null,'低い寄り'),el('small',null,'高い寄り'));return d;}
 function structureList(c){const ul=el('ul','guide-structures');for(const s of c.structures){const li=el('li');li.append(el('b',null,s.label+' '+s.count+'か所'));if(s.text)li.append(el('p',null,s.text));if(s.example)li.append(jump(s.example,'これを支えるかけらへ','structure:'+s.kind));else li.append(el('small',null,'いまの尺度で開ける観測点はありません。'));ul.append(li);}return ul;}

 function formPanel(p){
  const n=data.words.node,w=data.words.world,forms=w.cards.find(c=>c.id==='forms');
  if(n?.pending||data.evidence.view.state==='pending'){p.append(speech(n?.lead??w.lead));return;}
  if(!n&&w.action==='scale'){p.append(speech(w.lead),button('音の尺度を選び直す',()=>on.scale(),{cls:'guide-button primary',key:'scale'}));return;}
  if(!n){
   p.append(speech(data.evidence.view.state==='empty'?['形は、音を足すとできます。まだひとつもないので、選ぶところからお待ちしています。']:['景色のなかの形を選ぶと、その形になった理由を話します。','すぐ見たいときは、ここから代表をひとつ選んでもかまいません。']));
   if(data.evidence.view.state==='empty')p.append(button('音を追加する',()=>on.add(),{cls:'guide-button primary',key:'add'}));
   else{p.append(button('景色へ戻って選ぶ',()=>on.close(),{cls:'guide-button primary',key:'close'}));if(forms?.forms?.length){p.append(el('p','guide-small',`それぞれの形で、二番めと点差がいちばん大きいかけらです（形のあるかけら${forms.denominator}個のなかから）。`));p.append(formBars(forms));}}
   return;
  }
  const head=el('header','guide-subject');head.append(glyph(data.evidence.node.kind??(data.evidence.node.zone==='sky'?'sky':'other'),46));const t=el('div');t.append(el('h3',null,n.title),el('small',null,[n.zone?n.zone+'のかけら':null,n.where,n.hypothetical?'仮想の数値':null].filter(Boolean).join('・')));head.append(t);p.append(head,speech(n.lead));
  if(n.figure)p.append(figure());
  const ops=el('div','guide-ops');ops.append(button(here()?'元の音を止める':'元の音を聴く',()=>on.listen(),{key:'listen',disabled:!n.canListen,reason:n.listen}),button('観測室で数値を見る',()=>on.inspect(),{key:'inspect'}),button('景色でこの形を見る',()=>on.visit(data.evidence.node.id),{key:'visit',disabled:!data.evidence.node.explainable}));p.append(ops);
  if(!n.canListen)p.append(el('p','guide-small',n.listen));
  const other=el('div','guide-other-sound');other.append(el('span',null,'前に選んだ音が、まだ鳴っています。'),button('その音を止める',()=>on.quiet(),{cls:'guide-jump',key:'quiet'}));other.hidden=!elsewhere();p.append(other);
  for(const s of n.sections){const d=fold('node:'+s.id,s.title);
   if(s.swatch&&[s.swatch.h,s.swatch.s,s.swatch.l].every(Number.isFinite)){const i=el('span','guide-swatch');i.style.background=`hsl(${Math.round(s.swatch.h)} ${Math.round(100*s.swatch.s)}% ${Math.round(100*s.swatch.l)}%)`;i.setAttribute('aria-hidden','true');d.append(i);}
   if(s.lines)lines(s.lines,d);blocks(s.blocks,d);deeper(s.more,d,'more:node:'+s.id);if(s.note)d.append(el('p','guide-small',s.note));
   if(s.near?.length){const box=el('div','guide-near');s.near.forEach((x,i)=>box.append(jump(x.id,`${i+1}番めに近い音へ（距離 ${fixed(x.d,3)}）`,'near:'+i)));d.append(box);}
   p.append(d);}
  p.append(detailFold('node',Object.values(data.evidence.node.evidence)),slipFold());
 }
 /** 観測 → 造形 → 見える形, drawn from the values the rule itself read. */
 function figure(){
  const E=data.evidence.node.evidence,f=E.form,box=el('ol','guide-steps'),step=(title,body,caption)=>{const li=el('li');li.append(el('b',null,title),body);if(caption)li.append(el('small',null,caption));box.append(li);return li;};
  if(f.ruleId==='silhouette'){
   const {bars,threshold}=E.envelope.data,g=svg('svg',{viewBox:'0 0 200 92',class:'guide-envelope',role:'img','aria-label':`1秒を20に割った強さ。${valueOf(E.envelope,'rises')}回、いちばん強いところの半分以上へ立ち上がった`});
   bars.forEach((v,i)=>g.append(svg('rect',{x:i*10+1.2,y:(84-78*v).toFixed(2),width:7.600,height:Math.max(.8,78*v).toFixed(2),rx:1.500,class:v>=threshold?'up':'low'})));
   g.append(svg('line',{x1:0,x2:200,y1:84-78*threshold,y2:84-78*threshold,class:'half'}));
   step('観測',g,'1秒の音の強さ。左から右へ、始めから終わりまで。点線は、いちばん強いところの半分。');
   const s=el('div','guide-scores');for(const k of f.data.ranked){const v=valueOf(f,'score:'+k),r=el('div',k===f.data.kind?'win':'');const bar=el('span','guide-bar'),i=el('i');i.style.width=(100*Math.min(1,v)).toFixed(1)+'%';bar.append(i);r.append(el('span',null,SILHOUETTE_LABELS[k]),bar,el('b',null,fixed(v)));s.append(r);}
   step('造形',s,'四つの形の点数。いちばん高いものを描く、という造形のきまりです。');
   const out=el('div','guide-result');out.append(glyph(f.data.kind,58),el('span',null,data.words.node.title));step('見える形',out,null);
  }else{
   const s=el('div','guide-scores');for(const [k,l] of [['harmonic','続く響き'],['transient','短く立つ音'],['residual','残り']]){const v=valueOf(f,k),r=el('div'),bar=el('span','guide-bar'),i=el('i');i.style.width=(100*v).toFixed(1)+'%';bar.append(i);r.append(el('span',null,l),bar,el('b',null,Math.round(100*v)+'%'));s.append(r);}
   step('観測',s,'1秒の音を、三つの成分に分けた割合。');
   const m=el('div','guide-scores');for(const [a,b] of [['続く響き','薄い膜'],['短く立つ音','光の筋'],['残り','霧']]){const r=el('div','map');r.append(el('span',null,a),el('span',null,'→'),el('b',null,b));m.append(r);}
   step('造形',m,'割合が大きいほど、その部分を大きく描く、という造形のきまりです。');
   const out=el('div','guide-result');out.append(glyph('sky',58),el('span',null,data.words.node.title));step('見える形',out,null);
  }
  return box;
 }
 function historyPanel(p){
  const h=data.words.history;p.append(speech(h.lead));if(h.lines.length)lines(h.lines,p);
  const st=data.evidence.view.state;
  if(st==='empty')p.append(button('音を追加する',()=>on.add(),{cls:'guide-button primary',key:'add'}));
  if(st==='real'||st==='no-fragments'){const latest=data.evidence.history.latest,ids=latest?.data?.addedIds??[];if(ids.length){const box=el('div','guide-near');ids.slice(0,3).forEach((id,i)=>box.append(jump(id,`加わったかけら${i+1}`,'added:'+i)));if(ids.length>3)box.append(el('small',null,`いま開ける${ids.length}個のうち、はじめの3個です。`));p.append(box);}
   if(valueOf(latest,'addedHidden'))p.append(button('録音の層を開く',()=>on.layers(),{key:'history-layers'}));
   p.append(button('成長の年輪を開く',()=>on.history(),{key:'history'}));}
  p.append(detailFold('history',Object.values(data.evidence.history)));
 }
 function detailFold(id,rows){
  const d=fold('detail:'+id,'詳しく見る','guide-detail');if(!rows.length){d.hidden=true;return d;}
  const v=data.evidence.view;d.append(el('p','guide-small',`表示中の層の世界（版${v.revision??'未記録'}・${v.scaleMs}ミリ秒・${v.placement?'一時の別配置':v.bands+'帯域'}）の値です。「0」「未測定」「不成立」は、別のものとして書き分けています。`));
  const build=()=>{if(d.dataset.built)return;d.dataset.built='true';for(const r of rows){const t=GUIDE_RULES[r.ruleId],s=el('section','guide-row');const h=el('h4',null,t?.title??r.ruleId);h.append(el('span','guide-status guide-status-'+r.status,STATUS_WORDS[r.status]));s.append(h);if(t)s.append(el('p',null,t.meaning));
    if(r.support&&Number.isFinite(r.support.startSeconds))s.append(el('small',null,`録音のはじめから ${r.support.startSeconds.toFixed(3)}〜${r.support.endSeconds.toFixed(3)}秒`));
    if(r.values.length)lines(r.values.map(x=>[valueWord(x.key),valueText(x)+(x.value!==null&&x.status!==r.status?`［${STATUS_WORDS[x.status]}］`:'')]),s);
    if(r.reason)s.append(el('small',null,'理由の記号：'+r.reason));
    if(t?.limits.length){const u=el('ul','guide-limits');for(const x of t.limits)u.append(el('li',null,x));s.append(u);}
    s.append(el('code',null,`きまり ${r.ruleId} v${t?.version??'?'}`));d.append(s);}
   if(id!=='history')d.append(button('観測室を開く',()=>on.inspect(),{key:'inspect:'+id}));};
  if(d.open)build();d.addEventListener('toggle',()=>{if(d.open)build();});return d;
 }
 function slipFold(){
  const d=fold('slip','観測票を持ち帰る','guide-detail'),hasNode=!!data.evidence.node;scope=picked==='selected'&&!hasNode?'world':picked??(current==='form'&&hasNode?'selected':'world');
  d.append(el('p',null,'この説明のもとになった数を、手元に保存できます。外へは送りません。'));
  const pick=el('fieldset','guide-scope');pick.append(el('legend',null,'入れるもの'));
  const preview=el('p','guide-small'),status=el('p','guide-small');status.setAttribute('role','status');
  const make=()=>buildGuideSlip(data.evidence,{scope,...context()});
  const draw=()=>{try{const s=make();preview.textContent=`${s.rows.length}項目。対象：${s.subject}。入れないもの：${s.excluded.join('、')}。録音は「録音1」のような仮の名前になります。`;}catch(x){preview.textContent=x.message;}};
  for(const [k,l,ok] of [['selected','選んだ形',hasNode],['world','いまの世界と記録',true]]){const lab=el('label'),i=el('input');i.type='radio';i.name='guide-scope-'+current;i.value=k;i.checked=scope===k;i.disabled=!ok;i.addEventListener('change',()=>{picked=scope=k;draw();status.textContent='';});lab.append(i,doc.createTextNode(l));pick.append(lab);}
  const save=(kind)=>{try{const s=make(),text=kind==='md'?slipMarkdown(s):JSON.stringify(s,null,1)+'\n';on.download(new Blob([text],{type:kind==='md'?'text/markdown;charset=utf-8':'application/json'}),'soundrium-guide-slip.'+kind);status.textContent='観測票を保存しました。';}catch(x){status.textContent=x.message;}};
  const ops=el('div','guide-ops');ops.append(button('ガイドの観測票を保存',()=>save('md'),{key:'slip-md'}),button('データで保存（JSON）',()=>save('json'),{key:'slip-json'}),button('解説用データをコピー',async()=>{try{await on.copy(slipMarkdown(make()));status.textContent='コピーしました。';}catch{status.textContent='コピーできませんでした。保存のほうを使ってください。';}},{key:'slip-copy'}));
  d.append(pick,preview,ops,status);draw();return d;
 }
 const panels={world:worldPanel,form:formPanel,history:historyPanel};
 function render(focusKey=null){
  const nav=el('div','guide-tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','ガイドの見出し');
  for(const [k,l] of GUIDE_TABS){const b=button(l,()=>show(k),{cls:'guide-tab',key:'tab:'+k});b.id='guide-tab-'+k;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(k===current));b.setAttribute('aria-controls','guide-panel');b.tabIndex=k===current?0:-1;nav.append(b);}
  nav.addEventListener('keydown',ev=>{const i=GUIDE_TABS.findIndex(([k])=>k===current),step={ArrowRight:1,ArrowLeft:-1}[ev.key],to=ev.key==='Home'?0:ev.key==='End'?GUIDE_TABS.length-1:step?(i+step+GUIDE_TABS.length)%GUIDE_TABS.length:null;if(to===null)return;ev.preventDefault();ev.stopPropagation();show(GUIDE_TABS[to][0],true);});
  const p=el('div','guide-panel');p.id='guide-panel';p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby','guide-tab-'+current);panels[current](p);
  turning=false;root.replaceChildren(nav,p);root.dataset.tab=current;root.dataset.state=data.evidence.view.state;
  if(focusKey)[...root.querySelectorAll('[data-guide-key]')].find(x=>x.dataset.guideKey===focusKey)?.focus({preventScroll:true});
 }
 function show(k,focus=false){if(!panels[k])return;const same=k===current;current=k;turning=!same;on.tab?.(k);render(focus||doc.activeElement&&root.contains(doc.activeElement)?'tab:'+k:null);if(!same)on.scrollTop?.();}
 render();
 return {root,get tab(){return current;},show,
  update(next){if(!alive)return;const key=root.contains(doc.activeElement)?doc.activeElement.dataset.guideKey??null:null;data=next;render(key);},
  /** Only the label follows playback; nothing else is redrawn. */
  playing(active,id=null){sound={active:!!active,id};const b=root.querySelector('[data-guide-key=listen]'),o=root.querySelector('.guide-other-sound');if(b)b.textContent=here()?'元の音を止める':'元の音を聴く';if(o)o.hidden=!elsewhere();},
  destroy(){alive=false;root.remove();}};
}
