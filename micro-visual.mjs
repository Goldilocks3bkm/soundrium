// Soundrium microscope, numeric-only UI. No sound output, fetching, or world mutation.
export const MICRO_VISUAL_VERSION='soundrium.micro-visual.v1';
const NS='http://www.w3.org/2000/svg';
export const BAND_COLORS=Object.freeze(['#777bb0','#5b8bc5','#479dba','#45ad96','#94b95a','#d2b44e','#dc9464','#c77497']);
const finite=Number.isFinite, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const vec=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(x=>finite(x)&&x>=0);
const fmt=(x,n=2)=>finite(x)?x.toFixed(n):'—';
const state=(r,ok)=>r?.valid===true&&ok?'measured':r?.valid===false?'undefined':'unavailable';
const reason=r=>typeof r?.reason==='string'?r.reason:null;
function parentBounds(result,id) {
  if(!result||typeof id!=='string'||!result.manifest?.complete)throw Error('未確定の観測');
  const match=/^([a-f0-9]{64}):(\d+):(\d+)$/.exec(id);
  const rate=result.sourceRate;
  if(!match||match[1]!==result.hash||!Number.isSafeInteger(rate)||rate<1)throw Error('親・元録音が一致しません');
  const a=Number(match[2]),b=Number(match[3]);
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a%rate!==0||b-a!==rate||b>result.frameCount)throw Error('1秒の親区間ではありません');
  return {a,b,rate};
}
export function buildMicroModel(result,parentId,scale=50){
  if(![50,250].includes(scale))throw RangeError('50/250msのみ');
  const {a,b,rate}=parentBounds(result,parentId),n=1000/scale;
  const links=result.byParentId?.[parentId]?.[scale]||[];
  const source=result.scales?.[scale]?.observations||[];
  const index=new Map();
  for(const o of source){
    if(index.has(o.id))throw Error('重複観測ID');
    index.set(o.id,o);
  }
  const found=new Map();
  for(const l of links){
    const o=index.get(l.id);
    if(!o||found.has(o.startFrame)||l.relation!=='contained-in-parent'||o.sourceHash!==result.hash||o.scaleMs!==scale||o.startFrame<a||o.endFrame>b||
      o.id!==result.hash+':'+scale+'ms:'+o.startFrame+':'+o.endFrame||!o.parents?.some(p=>p.id===parentId&&p.relation==='contained-in-parent'))throw Error('観測リンク・支持区間不一致');
    found.set(o.startFrame,o);
  }
  const rows=[];
  for(let i=0;i<n;i++){
    const startFrame=a+Math.floor(i*rate*scale/1000),endFrame=a+Math.floor((i+1)*rate*scale/1000);
    const o=found.get(startFrame),base={i,startFrame,endFrame,startMs:1000*(startFrame-a)/rate,endMs:1000*(endFrame-a)/rate};
    if(!o){rows.push({...base,id:null,observation:null,state:'unavailable',level:null,shape:null,texture:null,motion:null});continue;}
    found.delete(startFrame);
    if(o.endFrame!==endFrame||o.support?.startFrame!==startFrame||o.support?.endFrame!==endFrame||o.support?.sourceRate!==rate)throw Error('観測格子不一致');
    const L=o.level,S=o.shape,T=o.texture,M=o.motion;
    const level=state(L,finite(L?.rms)&&L.rms>=0&&(L.rms===0?L.silence===true:finite(L.rmsDb)));
    const shape=state(S,vec(S?.relativeRms,scale/5)&&S.relativeRms.every(x=>x<=1));
    const texture=state(T,vec(T?.coarse,8)&&Math.abs(T.coarse.reduce((a,b)=>a+b,0)-1)<1e-6&&finite(T.centroidHz));
    const motion=state(M,finite(M?.meanTV)&&M.meanTV>=0&&M.meanTV<=1+1e-10&&finite(M.netCentroidChangeHz));
    rows.push({...base,id:o.id,observation:o,state:level==='measured'&&L.rms===0?'silence':'observed',
      level:{state:level,rms:level==='measured'?L.rms:null,db:level==='measured'&&L.rms>0?L.rmsDb:null,reason:reason(L)},
      shape:{state:shape,relative:shape==='measured'?[...S.relativeRms]:null,center:shape==='measured'&&finite(S.temporalCentroid)?clamp(S.temporalCentroid):null,reason:reason(S)},
      texture:{state:texture,mass:texture==='measured'?[...T.coarse]:null,centroidHz:texture==='measured'?T.centroidHz:null,frames:T?.support?.validFrames??null,expected:T?.support?.expectedFrames??null,reason:reason(T)},
      motion:{state:motion,tv:motion==='measured'?clamp(M.meanTV):null,deltaHz:motion==='measured'?M.netCentroidChangeHz:null,pairs:M?.validPairs??null,expected:M?.expectedPairs??null,reason:reason(M)}
    });
  }
  if(found.size)throw Error('範囲外または非格子観測');
  return {version:MICRO_VISUAL_VERSION,parentId,scale,sourceHash:result.hash,sourceRate:rate,startFrame:a,endFrame:b,rows,measuredCount:rows.filter(r=>r.id!==null).length};
}
function html(tag,attrs={},text){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;}
function svg(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;}
function path(d,stroke,extra={}){return svg('path',{d,stroke,fill:'none','stroke-linecap':'round',...extra});}
function leaf(row){
  const g=svg('svg',{viewBox:'0 0 72 94','aria-hidden':'true',focusable:'false',style:'width:100%;display:block;min-height:72px;max-height:112px;'});
  g.append(path('M1 48 H71','#d1ddd5',{'stroke-width':1,'stroke-dasharray':'2 3'}));
  if(row.state==='unavailable'){
    g.append(path('M24 35 L48 60 M48 35 L24 60','#9ba9a5',{'stroke-width':1.4,'stroke-dasharray':'2 3'}));return g;
  }
  if(row.state==='silence'){
    g.append(svg('circle',{cx:36,cy:44,r:8,fill:'none',stroke:'#7c969d','stroke-width':1.4}),path('M17 44 H55','#7c969d',{'stroke-width':1.2}),svg('text',{x:36,y:70,'font-size':9,'text-anchor':'middle',fill:'#536a71'},'0'));return g;
  }
  const mass=row.texture.mass;
  const len=row.level.state==='measured'&&row.level.db!==null?10+27*clamp((row.level.db+72)/72):13;
  const cx=36,cy=44;
  if(mass){
    for(let j=0;j<8;j++){
      const angle=(-90+45*j)*Math.PI/180;
      const extent=len*(.25+.75*Math.sqrt(mass[j])),w=2+7*Math.sqrt(mass[j]);
      const x=cx+extent*Math.cos(angle),y=cy+extent*Math.sin(angle);
      const px=-Math.sin(angle)*w,py=Math.cos(angle)*w;
      g.append(svg('path',{d:`M ${cx} ${cy} Q ${cx+px+extent*.5*Math.cos(angle)} ${cy+py+extent*.5*Math.sin(angle)} ${x} ${y} Q ${cx-px+extent*.5*Math.cos(angle)} ${cy-py+extent*.5*Math.sin(angle)} ${cx} ${cy} Z`,fill:BAND_COLORS[j],opacity:.2+.78*Math.sqrt(mass[j]),stroke:BAND_COLORS[j],'stroke-width':.6}));
    }
    g.append(svg('circle',{cx,cy,r:2.1,fill:'#fff9e7',stroke:'#8c947d','stroke-width':.6}));
    // Exact mass stacked ribbon: fixed order; small nonzero mass is not inflated.
    let x=5;for(let j=0;j<8;j++){const w=62*mass[j];if(w>0)g.append(svg('rect',{x,y:83,width:w,height:5,fill:BAND_COLORS[j]}));x+=w;}
  }else g.append(svg('circle',{cx,cy,r:11,fill:'none',stroke:'#a8aaa3','stroke-dasharray':'2 3'}));
  if(row.shape.relative){
    const a=row.shape.relative;
    g.append(path(a.map((x,i)=>`${i?'L':'M'} ${5+62*i/(a.length-1)} ${79-14*x}`).join(' '),'#405d5a',{'stroke-width':1.15}));
  }
  if(row.motion.state==='measured'){
    const extent=5+17*row.motion.tv,dy=-Math.sign(row.motion.deltaHz)*Math.min(8,Math.abs(row.motion.deltaHz)/70);
    g.append(path(`M ${36-extent/2} 10 Q36 ${10+dy*.5} ${36+extent/2} ${10+dy}`,'#8d6b8e',{'stroke-width':1.3}),svg('circle',{cx:36+extent/2,cy:10+dy,r:1.6,fill:'#8d6b8e'}));
  }
  return g;
}
const states={measured:'観測済み',undefined:'未定義',unavailable:'未観測'};
export function mountMicroVisual(container,{onSelect}={}){
  if(!container?.appendChild)throw TypeError('DOM container required');
  let result=null,parentId=null,scale=50,model=null,selected=null,destroyed=false;
  const root=html('section',{class:'sr-micro','aria-label':'音の顕微鏡'});
  const styles=html('style',{},'.sr-micro{font:14px/1.5 system-ui,sans-serif;color:#354746;background:#f7f8f0;border:1px solid #cfdfd5;border-radius:18px;padding:12px;box-sizing:border-box;max-width:100%;color-scheme:light}.sr-micro *{box-sizing:border-box}.sr-micro h3{margin:0;font-size:17px;letter-spacing:.08em}.sr-micro p{margin:6px 0;font-size:12px}.sr-micro header{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.sr-micro .scale{display:flex;gap:5px}.sr-micro button{font:inherit;color:inherit;border:1px solid #c1d3c8;background:#ffffff;border-radius:11px;padding:7px;cursor:pointer;min-height:44px}.sr-micro button:focus-visible{outline:3px solid #568b9a;outline-offset:2px}.sr-micro button[aria-pressed=true]{background:#e0eee8;border-color:#648f83;box-shadow:inset 0 0 0 1px #648f83}.sr-micro .grid{display:grid;gap:5px;margin-top:9px}.sr-micro .cell{padding:3px;min-width:0;position:relative;overflow:hidden}.sr-micro .cell:disabled{cursor:default;opacity:.67}.sr-micro .time{font-size:10px;white-space:nowrap;display:block;line-height:1.25}.sr-micro .status{font-size:10px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sr-micro .legend{display:flex;gap:2px;align-items:center;font-size:11px;flex-wrap:wrap}.sr-micro .legend i{width:10px;height:10px;display:block;border-radius:2px}.sr-micro .detail{border-top:1px solid #cfdfd5;padding-top:8px;margin-top:9px;font-size:12px;overflow-wrap:anywhere}.sr-micro .detail dl{display:grid;grid-template-columns:auto 1fr;gap:4px 9px;margin:5px 0}.sr-micro .detail dt{font-weight:bold}.sr-micro .detail dd{margin:0}.sr-micro .note{color:#60736d;font-size:11px}');
  const head=html('header'),buttons=html('div',{class:'scale','aria-label':'時間幅'});
  const controls=[50,250].map(s=>{const b=html('button',{type:'button','aria-pressed':String(s===scale)},s+' ms');b.addEventListener('click',()=>setScale(s));buttons.append(b);return b;});
  head.append(html('h3',{},'音の顕微鏡'),buttons);
  const help=html('p',{class:'note'},'左上から右へ、次の段へと1秒を読む。葉の長さ＝音量（固定 −72〜0 dBFS）、色＝低い〜高い帯域の質感。下の線＝窓内の相対包絡。紫の印＝局所変動。');
  const legend=html('div',{class:'legend'},'低域');
  for(const c of BAND_COLORS)legend.append(html('i',{style:'background:'+c,'aria-hidden':'true'}));
  legend.append(html('span',{},'高域　｜　○ 0＝実無音　｜　×の点線＝未観測　｜　点線の輪＝質感未定義'));
  const msg=html('p',{'aria-live':'polite'},'1秒の観測を選んでね。');
  const grid=html('div',{class:'grid',role:'group','aria-label':'時間順の短窓'});
  const detail=html('div',{class:'detail','aria-live':'polite'},'葉を選ぶと数値を確認できます。再生は行いません。');
  root.append(styles,head,help,legend,msg,grid,detail);
  container.append(root);
  function showDetail(r){
    detail.replaceChildren();
    if(!r){detail.textContent='葉を選ぶと数値を確認できます。再生は行いません。';return;}
    detail.append(html('strong',{},`${fmt(r.startMs,1)}–${fmt(r.endMs,1)} ms ／ sample ${r.startFrame}–${r.endFrame}（終端を含まない）`));
    const dl=html('dl');
    const add=(a,b)=>dl.append(html('dt',{},a),html('dd',{},b));
    add('音量',r.level.state==='measured'?(r.state==='silence'?'実無音 (RMS 0、dBFS −∞)':fmt(r.level.db,1)+' dBFS ／ RMS '+fmt(r.level.rms,5)):states[r.level.state]+' '+(r.level.reason||''));
    add('包絡',r.shape.state==='measured'?'時間中心 '+fmt(r.shape.center===null?null:r.shape.center*100,0)+'% ／ 最大値基準 '+r.shape.relative.length+'区間':states[r.shape.state]+' '+(r.shape.reason||''));
    add('質感',r.texture.state==='measured'?fmt(r.texture.centroidHz,0)+' Hz ／ '+r.texture.frames+'/'+r.texture.expected+' STFT frames':states[r.texture.state]+' '+(r.texture.reason||''));
    if(r.texture.mass)add('8帯域',r.texture.mass.map(x=>fmt(x*100,1)+'%').join(' ／ '));
    add('局所変動',r.motion.state==='measured'?'TV '+fmt(r.motion.tv,3)+' ／ 重心変化 '+(r.motion.deltaHz>0?'+':'')+fmt(r.motion.deltaHz,1)+' Hz ／ '+r.motion.pairs+'/'+r.motion.expected+' pairs':states[r.motion.state]+' '+(r.motion.reason||''));
    detail.append(dl,html('p',{class:'note'},'図は実録音の数値表現。色・長さは絵としての定規で、物理位置・生物種・音響距離を意味しません。包絡の高さは各窓内で相対値。'));
  }
  function select(id,notify=true){
    const r=model?.rows.find(x=>x.id!==null&&x.id===id)||null;
    selected=r?.id??null;
    for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(!!r&&b.dataset.id===r.id));
    showDetail(r);
    if(notify)onSelect?.(r?.observation??null);
    return r?.observation??null;
  }
  function render(){
    controls.forEach((b,i)=>b.setAttribute('aria-pressed',String([50,250][i]===scale)));
    grid.replaceChildren();model=null;selected=null;showDetail(null);
    if(!result||!parentId)return;
    try{model=buildMicroModel(result,parentId,scale);}catch(e){msg.textContent=e.message;return;}
    msg.textContent=`${model.measuredCount}/${model.rows.length} 区間を観測 ｜ 1秒内の順番（別尺度の距離は合成しない）`;
    grid.style.gridTemplateColumns='repeat('+(scale===50?5:4)+',minmax(0,1fr))';
    for(const r of model.rows){
      const label=`${Math.round(r.startMs)}–${Math.round(r.endMs)}`;
      const status=r.state==='unavailable'?'未観測':r.state==='silence'?'実無音':r.level.db!==null?fmt(r.level.db,0)+' dBFS':'音量未定義';
      const b=html('button',{type:'button',class:'cell','aria-label':label+' ms '+status,'aria-pressed':'false'});
      b.dataset.id=r.id||'';if(!r.id)b.disabled=true;
      b.append(html('span',{class:'time'},label),leaf(r),html('span',{class:'status'},status));
      b.addEventListener('click',()=>select(r.id));grid.append(b);
    }
  }
  function setScale(v){if(![50,250].includes(v))throw RangeError('50/250msのみ');if(destroyed)return;scale=v;render();onSelect?.(null);}
  return {get activeScale(){return !destroyed&&model?model.scale:null;},update(r,p){if(destroyed)return;result=r;parentId=p;render();onSelect?.(null);return model;},setScale,select,
    clear(message='1秒の観測を選んでね。'){result=null;parentId=null;model=null;selected=null;grid.replaceChildren();msg.textContent=message;showDetail(null);onSelect?.(null);},
    destroy(){if(destroyed)return;destroyed=true;result=null;model=null;root.remove();}};
}
