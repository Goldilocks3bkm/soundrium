import {gardenDomains,gardenSnapshot,gardenExperiment} from './experiment-garden.mjs';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const fmt=(v,n=3)=>Number.isFinite(v)?v.toFixed(n):'未定義';
function draw(canvas,nodes,edges,{after,anchorId}){
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const W=canvas.width,H=canvas.height,loc=new Map(),project=([x,y,z])=>[W/2+4.7*x+.8*y,H/2+2.9*z-3*y];
 ctx.clearRect(0,0,W,H);
 const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#dcebee');g.addColorStop(.48,'#f9f4e8');g.addColorStop(1,'#e6e8d2');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.strokeStyle='#91a8a1';ctx.globalAlpha=.24;ctx.lineWidth=.65;
 for(let i=-35;i<=35;i+=10){const a=project([i,0,-35]),b=project([i,0,35]);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
 const p=project([-35,0,i]),q=project([35,0,i]);ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.stroke();}
 for(const n of nodes)loc.set(n.id,project(after?n.displayPosition:n.position));
 ctx.globalAlpha=.27*(after?(nodes[0]?.alpha??1):1);ctx.strokeStyle='#567d70';
 for(const e of edges){const a=loc.get(e.a),b=loc.get(e.b);if(!a||!b)continue;ctx.lineWidth=.5+1.2*(1-e.d);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}
 for(const n of nodes){
  const [x,y]=loc.get(n.id),original=project(n.position);ctx.save();ctx.globalAlpha=after?n.alpha:1;
  if(after&&n.displacement>.01){ctx.strokeStyle='#b29379';ctx.lineWidth=.75;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(...original);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([]);}
  const petals=n.mutation.petals,rot=n.mutation.rotation,hue=n.zone==='sky'?205:n.zone==='ground'?104:42;
  ctx.translate(x,y);ctx.rotate(rot);ctx.fillStyle='hsl('+(hue+n.mutation.hueShift)+', 42%, 70%)';ctx.strokeStyle='#527b6c';ctx.lineWidth=.55;
  for(let j=0;j<petals;j++){ctx.rotate(Math.PI*2/petals);ctx.beginPath();ctx.ellipse(3.3,0,3,1.65,0,0,Math.PI*2);ctx.fill();ctx.stroke();}
  ctx.fillStyle='#fbf3d5';ctx.beginPath();ctx.arc(0,0,2.2,0,Math.PI*2);ctx.fill();ctx.stroke();
  if(n.id===anchorId){ctx.globalAlpha=1;ctx.strokeStyle='#9e6945';ctx.beginPath();ctx.arc(0,0,8,0,Math.PI*2);ctx.stroke();}
  ctx.restore();
 }
 ctx.globalAlpha=1;
}
function field(label,min,max,step,value,unit,cb){
 const l=el('label'),title=el('span',label),v=el('output',String(value)+unit),input=el('input');input.type='range';input.min=min;input.max=max;input.step=step;input.value=value;input.setAttribute('aria-label',label);input.style.width='100%';
 input.oninput=()=>{v.textContent=input.value+unit;cb(Number(input.value));};l.append(title,el('span',' '),v,input);return {l,input};
}
export function mountExperimentGarden(root,{world,anchorId=null,onBack=()=>{},currentWorld=()=>world}){
 let disposed=false,raf=null,snapshot=null,settings={tau:0,gravity:0,delta:5,elapsed:0,halfLife:30,seed:177};
 const intro=el('p','確かめた音の関係はそのままに、育ち方だけを試します。左は元座標と確定辺を写した庭、右は仮の庭。両面とも比較用の花記号で、元の景観そのものではありません。原音・観測・距離・譜面・保存設定は一切変わりません。','note');
 const domains=gardenDomains(world),choose=el('select');choose.setAttribute('aria-label','実験する比較領域');
 for(const [i,d] of domains.entries()){const o=el('option','領域 '+(i+1)+' · '+d.count+'点 · '+(d.lens??'音色'));o.value=String(i);choose.append(o);}
 const controls=el('div',null,'info-card'),status=el('div',null,'info-card'),canvases=el('div');
 canvases.style.display='flex';canvases.style.flexWrap='wrap';canvases.style.gap='8px';
 const view=(title)=>{const c=el('div'),h=el('b',title),canvas=el('canvas');canvas.width=520;canvas.height=300;canvas.style.width='100%';canvas.style.borderRadius='10px';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title+'の装飾的2次元投影');c.style.flex='1 1 260px';c.style.minWidth='0';c.append(h,canvas);canvases.append(c);return canvas;};
 const before=view('元の座標・辺：比較用の庭'),after=view('仮の庭：実験表示');
 const tau=field('Sensitivity：候補閾値',0,1,.001,0,'',v=>{settings.tau=v;schedule();});
 const gravity=field('Gravity：確定辺への引力',0,1,.05,0,'',v=>{settings.gravity=v;schedule();});
 const drift=field('Drift：最大移動幅（表示単位）',0,12,.25,5,'',v=>{settings.delta=v;schedule();});
 const elapsed=field('Memory：明示の仮想経過日数',0,365,1,0,'日',v=>{settings.elapsed=v;schedule();});
 const half=field('Memory：表示半減期',1,365,1,30,'日',v=>{settings.halfLife=v;schedule();});
 const seed=el('input');seed.type='number';seed.min='0';seed.max='4294967295';seed.value='177';seed.setAttribute('aria-label','造形seed');seed.onchange=()=>{const v=Number(seed.value);if(Number.isInteger(v)&&v>=0&&v<=4294967295){settings.seed=v;schedule();}else seed.value=String(settings.seed);};
 const mutate=el('button','Mutation：造形seedを変える');mutate.type='button';mutate.onclick=()=>{settings.seed=(settings.seed+1)>>>0;seed.value=String(settings.seed);schedule();};
 const reset=el('button','実験設定を戻す');reset.type='button';reset.onclick=()=>load();
 controls.append(tau.l,gravity.l,drift.l,elapsed.l,half.l,seed,mutate,reset);
 status.setAttribute('role','status');
 const back=el('button','観測室へ戻る');back.type='button';back.onclick=onBack;
 root.append(intro,choose,canvases,controls,status,back);
 function load(){
  if(!domains.length)return;
  try{snapshot=gardenSnapshot(world,domains[Number(choose.value)||0].domain,{anchorId});}
  catch(e){snapshot=null;status.textContent=e.message;return;}
  settings={tau:snapshot.baseThreshold??0,gravity:0,delta:5,elapsed:0,halfLife:30,seed:177};
  for(const [f,k] of [[tau,'tau'],[gravity,'gravity'],[drift,'delta'],[elapsed,'elapsed'],[half,'halfLife']]){f.input.value=String(settings[k]);f.input.oninput();}
  seed.value='177';schedule();
 }
 function schedule(){if(disposed||raf!==null)return;raf=requestAnimationFrame(()=>{raf=null;render();});}
 function render(){
  if(disposed||!snapshot)return;
  if(currentWorld()!==world){status.textContent='元の世界が変わったため、この実験庭は終了です。観測室から開き直してください。';controls.hidden=true;return;}
  const b=gardenExperiment(snapshot,{tau:snapshot.baseThreshold??0}),a=gardenExperiment(snapshot,settings),q=a.sensitivity;
  draw(before,b.nodes,b.drawnEdges,{after:false,anchorId:snapshot.anchorId});draw(after,a.nodes,a.drawnEdges,{after:true,anchorId:snapshot.anchorId});
  status.replaceChildren(el('b','同じ定規・同じ原点'));
  status.append(el('div','元閾値 '+fmt(snapshot.baseThreshold)+' ／ 候補 '+fmt(q.tau)),
   el('div','確定近 '+q.knownNear+' ／ 確定遠 '+q.knownFar+' ／ 未判定 '+q.unknown+'（同領域 '+q.totalPairs+'組）'),
   el('div','元閾値での全組判定 '+(snapshot.coverage?'確認済み（値の保存とは別）':'全組判定を確認できません。未評価を含む可能性あり')),
   el('div','数値距離が保持される組 '+q.exactDistancesRetained+' ／ 距離値未保持 '+q.notRetainedNumericDistances+'（元の閾値判定済みでも候補閾値を超える領域は再判定しない）'),
   el('div','線の表示 '+a.drawnEdges.length+'/'+q.knownNear+'本。表示上限は観測関係数を変えない。'),
   el('div','最大表示移動 '+fmt(Math.max(...a.nodes.map(n=>n.displacement)))+'（制限 '+settings.delta+'） ／ '+(snapshot.anchorId?'選択点を固定':'固定錨なし')),
   el('div','仮想経過 '+settings.elapsed+'日、半減期 '+settings.halfLife+'日、表示alpha '+fmt(a.nodes[0]?.alpha)),
   el('p','実際の収音年齢は仮定しません。明示の仮想経過を全点に適用する表示実験です。半減期で記録を消しません。','note'),
   el('p','花の形・色は造形seedのみ。距離から出る目標辺長は単調な表示写像。複数辺の引力が競合するため、各辺が必ず短くなるとは限りません。見た目の近さから辺を作りません。履歴保存は未連携、閉じると設定を破棄。','note'));
 }
 choose.onchange=load;
 if(!domains.length){status.textContent='実録音の元の音色地図で比較可能な点が必要です。数値デモ・別尺度の代用は行いません。';controls.hidden=true;canvases.hidden=true;choose.hidden=true;}
 else load();
 return {destroy(){disposed=true;if(raf!==null)cancelAnimationFrame(raf);}};
}
