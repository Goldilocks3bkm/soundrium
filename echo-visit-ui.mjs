import * as THREE from './vendor/three.module.min.js';
import {deriveEchoWitness,rehashVisitPair,stillSameEchoContext} from './echo-visit.mjs';
const E=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const S=(tag,attrs)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function svgMap(plan){
 const w=300,h=190,lim=64,clamp=(x)=>Math.max(-lim,Math.min(lim,x));
 const svg=S('svg',{viewBox:`0 0 ${w} ${h}`,role:'img','aria-label':'再訪対応の確認済み観測点の投影位置。本当の地理座標ではありません。'});
 svg.style.cssText='width:100%;max-width:500px;background:linear-gradient(#e9f1e8,#f7f1dc);border-radius:10px;display:block;';
 for(let i=1;i<4;i++){svg.append(S('line',{x1:i*w/4,y1:0,x2:i*w/4,y2:h,stroke:'#aab8a455'}),S('line',{x1:0,y1:i*h/4,x2:w,y2:i*h/4,stroke:'#aab8a455'}));}
 for(const p of plan.markers){const x=10+(clamp(p.x)/lim+1)*(w-20)/2,y=10+(clamp(p.z)/lim+1)*(h-20)/2;const attrs=p.role==='earlier'?{fill:'#eab971',stroke:'#9b6a31',r:3.6}:{fill:'#f6ffe6',stroke:'#46845b',r:5.6};const c=S('circle',{cx:x,cy:y,'stroke-width':1.7,...attrs});const t=S('title',{});t.textContent=(p.role==='earlier'?'先行':'再訪')+'元区間 '+p.id.split(':').slice(1).join('–');c.append(t);svg.append(c);}
 return svg;
}
export function mountEchoVisits(container,{getContext,readCore,readVisits,inspect,describeVisitPair,observeArchive,onLocate,onShowOverlay,onVerifiedWitness}){
 const root=E('section',undefined,'info-card'),heading=E('h3','再訪の輪 · Echo');root.append(heading,E('p','本人が別日の同じ場所・同じ条件と確認した一組に限り、既知の4区間と音色が対応した場所を地図で確認します。訪問回数や成熟年齢ではありません。'));
 container.append(root);const select=E('select'),run=E('button','この組を照合する'),status=E('p','実訪問を確認中…','note'),result=E('div');status.setAttribute('role','status');run.type='button';run.disabled=true;root.append(select,run,status,result);
 let active=true,busy=false,controller=null,current=null;
 const setStatus=t=>{if(active)status.textContent=t};
 async function context(){
  const before=getContext();if(!before||before.scale!==1000||before.demo||before.placement||!before.ready)throw Error('1秒の元音色地図で確認してね。');
  const [core,visits]=await Promise.all([readCore(),readVisits()]),after=getContext();
  if(!after?.ready||after.scale!==1000||after.demo||after.placement||before.visitRevision!==visits.revision||after.visitRevision!==visits.revision||!stillSameEchoContext(before,after)||core.revision!==before.projectRevision||!same(core.assetOrder,before.assetOrder))throw Error('世界が更新されました。開き直してね。');
  return {...before,visitRevision:visits.revision,visits};
 }
 const eligiblePairs=ctx=>ctx.visits.pairs.filter(p=>describeVisitPair(p,ctx.assets).state==='eligible');
 async function start(){try{const ctx=await context();if(!active)return;const pairs=eligiblePairs(ctx);for(const [i,p] of pairs.entries()){const o=E('option',(ctx.assets.get(p.a)?.name??'先行録音')+' → '+(ctx.assets.get(p.b)?.name??'再訪録音'));o.value=String(i);select.append(o)}current={ctx,pairs};run.disabled=pairs.length===0;setStatus(pairs.length?'組を選んで照合。':'比較条件が揃った本人確認の組はまだありません。成熟は未確定です。');}catch(e){setStatus(e.message)}}
 function draw(plan,ctx){
  result.replaceChildren();if(!plan.ok){result.append(E('p',plan.reason));return}
  result.append(E('p','一組内の再訪観測：近い音あり '+plan.supported.length+'区間 / K=4内に近い音なし '+plan.unsupported.length+'区間 / 比較未確定 '+plan.unresolved.length+'区間。いずれも訪問回数ではありません。'));
  if(onShowOverlay&&plan.markers.length){const show=E('button','この再訪の輪を世界に表示');show.type='button';show.onclick=async()=>{try{const now=await context();if(!active||!stillSameEchoContext(ctx,now))throw Error('記録や地図が更新されました。照合し直してね。');onShowOverlay(plan,ctx);}catch(e){setStatus(e.message)}};result.append(show);}
  result.append(svgMap(plan),E('p','琥珀色：比較した先行観測、緑の輪：対応した再訪観測。表示位置がない・非表示の観測は描きません。位置の近さは地理的な近さでも音響距離でもありません。','note'));
  const rows=E('div');result.append(rows);
  const button=(text,id)=>{const b=E('button',text);b.type='button';b.onclick=async()=>{try{const now=await context();if(!active||!stillSameEchoContext(ctx,now))throw Error('記録や地図が更新されました。照合し直してね。');if(!plan.markers.some(m=>m.id===id))throw Error('表示位置なし');onLocate?.(id);}catch(e){setStatus(e.message)}};return b};
  let offset=0;const more=E('button','次の対応を見る');more.type='button';
  function page(){const page=plan.supported.slice(offset,offset+16);for(const q of page){const card=E('div',undefined,'info-card');card.append(E('b','再訪：'+q.id.split(':').slice(1).join('–')+' frame'),E('p','固定された先行4区間の内、条件に一致した観測：'+q.matched.length+'区間。'));if(q.visible)card.append(button('この再訪観測へ',q.id));else card.append(E('p','現在の地図に表示位置なし','note'));for(const h of q.matched){const m=plan.markers.find(p=>p.id===h.id);card.append(E('p','先行 '+h.id.split(':').slice(1).join('–')+' frame · Hellinger '+h.distance.toFixed(4)));if(m)card.append(button('この先行観測へ',h.id));}rows.append(card)}offset+=page.length;more.hidden=offset>=plan.supported.length;}
  more.onclick=page;result.append(more);page();
  result.append(E('p','本人確認・元音SHAとPCM SHA・比較条件を照合しましたが、独立試行・希少率・成熟年齢は証明されていません。Echoは読み取り専用の対応印で、元地形・記録・譜面を変更しません。','note'));
 }
 run.onclick=async()=>{if(!active||busy||!current)return;busy=true;run.disabled=true;controller=new AbortController();result.replaceChildren();setStatus('元WAVのSHAと支持、現在の実訪問記録を再確認中…');
  try{const ctx=await context(),pair=current.pairs[Number(select.value)];if(!pair||!stillSameEchoContext(current.ctx,ctx)||!ctx.visits.pairs.some(p=>same(p,pair)))throw Error('確認記録が更新されました。開き直してね。');
   const verified=await rehashVisitPair(pair,ctx.assets,inspect,{signal:controller.signal}),after=await context();
   if(!active)return;if(!verified||!stillSameEchoContext(ctx,after))throw Error('元録音・地図・確認記録との対応が確かめられません。');
   const plan=deriveEchoWitness({pair,assets:ctx.assets,assetOrder:ctx.assetOrder,worldNodes:ctx.nodes,describeVisitPair,observeArchive,proofVerified:verified});draw(plan,ctx);if(plan.ok&&plan.supported.length)await onVerifiedWitness?.(plan,ctx,pair);setStatus(plan.ok?'対応の観測を確認しました。':'この組は未確認です。');
  }catch(e){setStatus(e.message)}finally{busy=false;controller=null;if(active)run.disabled=false}
 };
 void start();return {destroy(){active=false;controller?.abort();root.remove()}};
}

// Optional current-scene overlay. The renderer is never replaced or mutated.
// The caller passes the same camera/getPos used by the ordinary scene. Show
// only after explicit user action; clear on changing any source/display state.
export function createEchoOverlay({stage,getContext,getNode,getPosition,getCamera,readCore,readVisits,getSphereMode=()=> 'off',getFrontVisible=()=>true,onClear=()=>{}}){
 let active=null,layer=null,legend=null,timer=null,serial=0,waiting=false;
 function clear(){++serial;active=null;if(timer!==null)clearInterval(timer);timer=null;layer?.remove();legend?.remove();layer=legend=null;waiting=false;onClear();}
 function show(plan,ctx,maturityPlan=null){
  clear();if(!plan?.ok||!plan.markers.length)return false;active={plan,ctx,maturityPlan};
  layer=E('canvas');layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
  layer.setAttribute('aria-label','確認した一組の再訪対応印。画面への投影ガイドであり遮蔽の計測はしません。');stage.append(layer);
  legend=E('button','再訪の輪（投影）を閉じる');legend.type='button';legend.style.cssText='position:absolute;right:12px;bottom:132px;z-index:5;pointer-events:auto;background:#f5f1dd;color:#41624a;border:1px solid #8ba78f;border-radius:12px;padding:8px 12px;min-height:40px;';legend.onclick=clear;stage.append(legend);
  timer=setInterval(async()=>{if(!active||waiting)return;waiting=true;const t=serial,b=active.ctx;try{const [core,visits]=await Promise.all([readCore(),readVisits()]);if(t!==serial)return;if(core.revision!==b.projectRevision||!same(core.assetOrder,b.assetOrder)||visits.revision!==b.visitRevision)clear();}catch{if(t===serial)clear();}finally{if(t===serial)waiting=false;}},2000);
  return true;
 }
 function draw(){
  if(!active||!layer)return;const {plan,ctx,maturityPlan}=active,now=getContext();
  if(!now?.ready||now.demo||now.scale!==1000||now.placement||!stillSameEchoContext(ctx,{...now,visitRevision:now.visitRevision}))return clear();
  const w=layer.clientWidth,h=layer.clientHeight;if(!w||!h)return;
  const dpr=Math.min(1.5,globalThis.devicePixelRatio||1);if(layer.width!==Math.round(w*dpr)||layer.height!==Math.round(h*dpr)){layer.width=Math.round(w*dpr);layer.height=Math.round(h*dpr)}
  const g=layer.getContext('2d');if(!g)return clear();g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
  const camera=getCamera();if(!camera)return;
  camera.updateMatrixWorld(true);
  const marks=new Set(),ringIds=new Set();
  function projectRing(point){
   const v=new THREE.Vector3(...point);if(!getFrontVisible(v))return null;
   const cam=v.clone().applyMatrix4(camera.matrixWorldInverse);if(cam.z>=-camera.near)return null;
   const p=v.clone().project(camera);if(![p.x,p.y,p.z].every(Number.isFinite)||Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1)return null;
   return [(p.x+1)*w/2,(1-p.y)*h/2];
  }
  // A single supported paper-thin ring replaces the later marker only when
  // the complete projected outline can be drawn. No depth claim or new pick.
  for(const r of maturityPlan?.rings??[]){
   const points=(getSphereMode()==='off'?r.flat:r.sphere).map(projectRing);if(points.some(p=>!p)||points.length<3)continue;
   g.beginPath();g.moveTo(...points[0]);for(const p of points.slice(1))g.lineTo(...p);g.closePath();
   g.strokeStyle='#87bc81';g.lineWidth=1.6;g.stroke();ringIds.add(r.id);
  }
  for(const m of plan.markers){
   if(m.role==='later'&&ringIds.has(m.id))continue;
   const n=getNode(m.id);if(!n||n.sourceHash!==m.sourceHash||n.startFrame!==m.startFrame||n.endFrame!==m.endFrame)continue;
   const pos=getPosition(n);if(!pos||!pos.clone)continue;
   const p=pos.clone();const cam=p.clone().applyMatrix4(camera.matrixWorldInverse);if(cam.z>=-camera.near)continue;p.project(camera);
   // No behind-camera or clipped dots. Do not create relation lines or depth inference.
   if(![p.x,p.y,p.z].every(Number.isFinite)||Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1)continue;
   const x=(p.x+1)*w/2,y=(1-p.y)*h/2,key=Math.round(x/5)+':'+Math.round(y/5)+':'+m.role;if(marks.has(key))continue;marks.add(key);
   g.beginPath();g.arc(x,y,m.role==='earlier'?5:8,0,2*Math.PI);
   g.strokeStyle=m.role==='earlier'?'#b98345':'#65aa74';g.lineWidth=2.1;g.stroke();
   if(m.role==='later'){g.beginPath();g.arc(x,y,11,0,2*Math.PI);g.strokeStyle='#a7d989a0';g.lineWidth=1.2;g.stroke();}
  }
 }
 return {show,clear,draw,get enabled(){return !!active}};
}
