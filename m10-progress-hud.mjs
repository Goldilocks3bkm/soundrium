/* M10 G1: transient, source-local one-second observation preview.
 * This module deliberately owns no world, calibration, asset or persistence state.
 * Host must forward only the active job's messages and clear it on every exit. */
export const M10_PREVIEW_LIMIT=24;
const PHASES=Object.freeze({read:'元録音を確認中',analyze:'音を観測中',prepare:'世界を準備中',preserve:'録音・地図を確定中',commit:'世界へ反映中'});
const clamp=x=>Math.max(0,Math.min(1,x));
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const SVG='http://www.w3.org/2000/svg';
const CSS_URL=new URL('./m10-progress.css',import.meta.url).href;

// Metadata from a finished one-second analysis only. RMS can be measured even
// while the texture is not comparable; keep that distinction in the chart.
// Never hold fragments, large vectors, raw samples or authoritative IDs here.
export function normalizePreviewRow(row){
  if(!row||!Number.isSafeInteger(row.second)||row.second<1||!finite(row.rms)||row.rms<0||typeof row.valid!=='boolean')return null;
  if(row.valid&&(!finite(row.centroid)||row.centroid<=0))return null;
  if('startFrame' in row||'endFrame' in row||'sampleRate' in row){
    const {startFrame,endFrame,sampleRate}=row;
    if(!integer(startFrame)||!integer(endFrame)||!integer(sampleRate)||sampleRate===0||endFrame-startFrame!==sampleRate||startFrame!==(row.second-1)*sampleRate)return null;
  }
  return {second:row.second,rms:row.rms,valid:row.valid,centroid:row.valid?row.centroid:null};
}

export function createPreviewBuffer(limit=M10_PREVIEW_LIMIT){
  if(!integer(limit)||limit<1||limit>M10_PREVIEW_LIMIT)throw new RangeError('Invalid preview limit');
  const bySecond=new Map();let latest=0;
  return {
    append(row){
      const s=normalizePreviewRow(row);if(!s)return false;
      // Ignore duplicates and unsupported backwards notices. Worker sends a
      // monotonically increasing complete-prefix sequence; a late reply must
      // not revive an old chart. Host owns cancellation/session identity.
      if(s.second<=latest)return false;
      latest=s.second;bySecond.set(s.second,s);
      while(bySecond.size>limit)bySecond.delete(bySecond.keys().next().value);
      return true;
    },
    snapshot:()=>Array.from(bySecond.values(),r=>({...r})),
    clear(){bySecond.clear();latest=0;}
  };
}

export function previewEncoding(row){
  const db=row.rms>0?20*Math.log10(row.rms):null;
  // This chart is temporal and display-only. Grey outline = measured level,
  // unavailable comparable texture. No sound is a measured zero, not a gap.
  return {height:db===null?0:clamp((Math.max(-70,Math.min(0,db))+70)/70),
    color:row.valid?`hsl(${40+180*clamp(Math.log2(1+row.centroid/80)/7)} 39% 47%)`:null,
    db};
}
function element(doc,tag,className){const n=doc.createElement(tag);if(className)n.className=className;return n;}
function svgElement(doc,tag,attrs={}){const n=doc.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
function loadStyle(doc){
  if(doc.querySelector('link[data-m10-progress-style]'))return;
  const link=element(doc,'link');link.rel='stylesheet';link.href=CSS_URL;link.dataset.m10ProgressStyle='';doc.head.append(link);
}
function progressCount(done,total,short){
  if(!integer(done)||!integer(total)||total<done)return '';
  return `${short?'短い区間の処理':'完全な1秒の観測'} ${done} / ${total}`;
}
function chartSpeech(row){
  if(!row)return 'まだ完全な1秒の観測は届いていません。';
  const d=previewEncoding(row).db;
  return `${row.second-1}〜${row.second}秒：${d===null?'音量ゼロ':`${d.toFixed(1)} dBFS`}、${row.valid?`重心 ${Math.round(row.centroid)} Hz`:'音色は比較不能'}。`;
}

export function createImportProgressHUD({host,document:doc=host?.ownerDocument||globalThis.document}={}){
  if(!doc||!host)throw new TypeError('Import HUD needs a DOM host');
  loadStyle(doc);
  const view=doc.defaultView,raf=view?.requestAnimationFrame?.bind(view)||((fn)=>setTimeout(fn,16)),caf=view?.cancelAnimationFrame?.bind(view)||clearTimeout;
  const hud=element(doc,'section','m10-progress-hud');hud.hidden=true;hud.setAttribute('aria-label','音の取り込み状況');
  const left=element(doc,'div','m10-progress-text');
  const title=element(doc,'strong','m10-progress-phase'),detail=element(doc,'span','m10-progress-detail');
  title.textContent=PHASES.read;left.append(title,detail);
  const preview=element(doc,'figure','m10-preview');
  const svg=svgElement(doc,'svg',{viewBox:'0 0 144 24',preserveAspectRatio:'xMidYMid meet','aria-hidden':'true',focusable:'false'});
  const bars=svgElement(doc,'g');svg.append(svgElement(doc,'path',{d:'M0 22.5H144',stroke:'#899b86','stroke-width':'.75'}),bars);
  const caption=element(doc,'figcaption');caption.textContent='仮観測・時間順';preview.append(svg,caption);
  const progress=element(doc,'div','m10-progress-meter');progress.setAttribute('role','progressbar');progress.setAttribute('aria-label','現在の処理');progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax','100');
  const fill=element(doc,'div','m10-progress-fill');progress.append(fill);
  const sr=element(doc,'div','m10-progress-sr');sr.setAttribute('role','status');sr.setAttribute('aria-live','polite');sr.setAttribute('aria-atomic','true');
  const note=element(doc,'span','m10-progress-sr');note.textContent='時間順の直近24個以内の完全な1秒の観測。棒の高さは音量、色は音色の重心。灰色の輪郭は音色の比較ができない観測。正式な地図・保存の確定ではありません。';
  hud.append(left,preview,progress,sr,note);
  const status=host.querySelector?.('#statusText');if(status&&status.parentElement===host)status.after(hud);else host.prepend(hud);
  const buffer=createPreviewBuffer();let state={phase:'read',done:null,total:null,message:'',fraction:null,short:false,hashing:false,durable:null},scheduled=null,active=false,lastSpeech='',lastAnnouncedPhase='';
  function schedule(){if(!active||scheduled!==null)return;scheduled=raf(()=>{scheduled=null;render();});}
  function render(){
    if(!active)return;
    const rows=buffer.snapshot(),last=rows.at(-1),counts=progressCount(state.done,state.total,state.short);
    title.textContent=PHASES[state.phase];
    detail.textContent=(state.message||counts||'処理の完了まで世界を保持')+(state.phase==='commit'&&state.durable===true?' · 録音保存済み':'');
    const pending=state.fraction===null;progress.dataset.pending=String(pending);
    if(pending){progress.removeAttribute('aria-valuenow');fill.style.width='0%';}
    else{const n=Math.round(clamp(state.fraction)*100);progress.setAttribute('aria-valuenow',String(n));fill.style.width=`${n}%`;}
    const items=[];
    // Right-aligned chronological slots. Each bar maps to its actual source
    // second, so a missing notice leaves a blank slot, never a made-up zero.
    for(const row of rows){
      const offset=(last.second-row.second);if(offset>=M10_PREVIEW_LIMIT)continue;
      const x=(M10_PREVIEW_LIMIT-1-offset)*6+1,y0=22,h=previewEncoding(row),height=row.rms===0?1:Math.max(2,20*h.height),y=y0-height;
      items.push(svgElement(doc,'rect',{x,y,width:4,height,rx:1.4,fill:h.color||'none',stroke:h.color||'#667b6d','stroke-width':h.color?.length?0:1,'data-second':row.second,'data-valid':row.valid?'true':'false'}));
    }
    bars.replaceChildren(...items);
    // Do not announce every intermediate count. Phase or final count changes
    // are useful, rapid individual worker notices are not separate events.
    const countSpeech=counts&&(state.done===state.total||state.done%10===0)?`。${counts}`:'';
    const speech=`${PHASES[state.phase]}${countSpeech}${state.phase==='commit'&&state.durable===true?'。元録音の保存済み':''}。仮観測、正式な地図ではありません。`;
    const announcePhase=`${state.phase}:${state.short}:${state.durable}`;
    if(lastAnnouncedPhase!==announcePhase||countSpeech&&lastSpeech!==speech){sr.textContent=speech;lastSpeech=speech;lastAnnouncedPhase=announcePhase;}
    preview.setAttribute('aria-label',chartSpeech(last));
  }
  function begin({name,total}={}){
    if(scheduled!==null){caf(scheduled);scheduled=null;}
    buffer.clear();lastSpeech='';lastAnnouncedPhase='';active=true;state={phase:'read',done:null,total:null,message:typeof name==='string'?name.slice(0,160):'',fraction:null,short:false,hashing:false,durable:null};
    if(integer(total))state.total=total;
    host.dataset.m10ImportHud='active';hud.hidden=false;render();
  }
  function update(next={}){
    if(!active||!next||typeof next!=='object')return;
    const newPhase=typeof next.phase==='string'&&Object.hasOwn(PHASES,next.phase)&&state.phase!==next.phase;
    const newKind='short' in next&&state.short!==(next.short===true);
    if(newPhase||newKind){
      state={...state,phase:newPhase?next.phase:state.phase,done:null,total:null,message:'',fraction:null,short:next.short===true,hashing:false};
    }
    if(integer(next.done)&&integer(next.total)&&next.done<=next.total){state.done=next.done;state.total=next.total;state.fraction=next.total?next.done/next.total:0;}
    if('fraction' in next)state.fraction=finite(next.fraction)?clamp(next.fraction):null;
    if('short' in next)state.short=next.short===true;
    if('message' in next)state.message=typeof next.message==='string'?next.message.slice(0,160):'';
    if('durable' in next)state.durable=next.durable===true;
    if(next.preview)buffer.append(next.preview);
    if(Array.isArray(next.rows))for(const row of next.rows.slice(-M10_PREVIEW_LIMIT))buffer.append(row);
    if(newPhase||newKind)render();else schedule();
  }
  function analysisProgress(f,d,opts={}){
    if(!active)return;
    const short=opts.short===true;
    if(d?.phase==='hash'){
      const hasBytes=finite(d.hashedBytes)&&finite(d.totalBytes)&&d.hashedBytes>=0&&d.totalBytes>0&&d.hashedBytes<=d.totalBytes;
      update({phase:short?'analyze':'read',short,message:hasBytes?`照合 ${(d.hashedBytes/1048576).toFixed(1)} / ${(d.totalBytes/1048576).toFixed(1)} MiB`:'元録音を照合',fraction:hasBytes?d.hashedBytes/d.totalBytes:null});return;
    }
    update({phase:'analyze',short,done:d?.done,total:d?.total,message:'',fraction:finite(f)?clamp(f):null,preview:short?null:d?.preview});
  }
  function finish(){
    if(scheduled!==null){caf(scheduled);scheduled=null;}
    active=false;buffer.clear();hud.hidden=true;delete host.dataset.m10ImportHud;bars.replaceChildren();sr.textContent='';lastSpeech='';lastAnnouncedPhase='';preview.removeAttribute('aria-label');
    progress.removeAttribute('aria-valuenow');fill.style.width='0%';detail.textContent='';
  }
  return {begin,update,analysisProgress,finish,destroy(){finish();hud.remove();},element:hud};
}
