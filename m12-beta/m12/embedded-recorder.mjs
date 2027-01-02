// Recorder drawer in the ORIGINAL Soundrium document (no iframe/navigation).
// Its control IDs are scoped, but the real capture gateway and journal are
// shared with the existing M12 worker. Collapsing never destroys recording.
import {mountRecorderUI} from './recorder-ui.mjs';
import {RECORDER_MARKUP,RECORDER_STYLE,SIMPLE_STYLE,ROOT_STRIP_STYLE} from './embedded-recorder-template.mjs';
import {mountRootRecordingStrip} from './root-recording-strip.mjs';
import {simplifyEmbeddedRecorder} from './simple-recorder-layout.mjs';
export function createEmbeddedRecorder({host,captureFence,onCaptureState=()=>{},onPresentation=()=>{},onCommitted=()=>{},viewCanvas=null,initialViewMode='garden',onPrimaryBegin=()=>{}}={}){
 if(!host?.attachShadow)throw Error('録音パネルを用意できません。');
 const root=host.attachShadow({mode:'open'}),doc=host.ownerDocument,style=doc.createElement('style');style.textContent=RECORDER_STYLE+SIMPLE_STYLE+(viewCanvas?ROOT_STRIP_STYLE:"");root.append(style);
 const wrapper=doc.createElement('div');
 const bar=doc.createElement('div');bar.className='bar';const title=doc.createElement('strong');title.textContent='サウンドリウム｜長時間録音';
 const minimize=doc.createElement('button');minimize.type='button';minimize.textContent='畳む';const close=doc.createElement('button');close.type='button';close.textContent='閉じる';bar.append(title,minimize,close);
 const main=doc.createElement('main');main.innerHTML=RECORDER_MARKUP;wrapper.append(bar,main);root.append(wrapper);
 if(viewCanvas){const c=root.getElementById('liveWorldCanvas');c?.parentElement?.replaceChildren(doc.createTextNode('世界の景色は本体の画面に表示します。'));}
 if(viewCanvas)simplifyEmbeddedRecorder(main,root,doc);
 const strip=viewCanvas?mountRootRecordingStrip(main,root,doc,()=>{setCollapsed(true);onPrimaryBegin();}):null;
 let collapsed=false,api;
 function setCollapsed(value){collapsed=!!value;wrapper.classList.toggle('drawer-collapse',collapsed);minimize.textContent=collapsed?'開く':'畳む';if(strip){host.dataset.compact=String(collapsed);strip.details.setAttribute('aria-expanded',String(!collapsed));strip.details.textContent=collapsed?'詳細':'閉じる';}}
 function update(s){try{onCaptureState(s)}catch{}const active=api?.active()||['preparing','prepared','starting','recording','stopping','draining','recovery-needed'].includes(s?.phase)||s?.leaseHeld;close.disabled=strip?false:!!active;close.title=active?'原音の保全が終わるまで録音パネルは閉じられません。':'';}
 api=mountRecorderUI({root,viewCanvas,captureFence,initialViewMode,onCaptureState:update,onPresentation,onCommitted});
 minimize.onclick=()=>setCollapsed(!collapsed);
 close.onclick=()=>{if(strip){setCollapsed(true);return;}if(api.busy()){setCollapsed(true);return;}host.hidden=true;};
 if(strip){strip.details.onclick=()=>setCollapsed(!collapsed);host.hidden=false;setCollapsed(true);
  // Keep the original status/menu controls below the measured compact strip
  // at narrow widths, including when a real warning increases its height.
  const position=()=>{if(collapsed){const rect=host.getBoundingClientRect();host.parentElement?.style.setProperty('--m12-strip-bottom',Math.ceil(rect.bottom+7)+'px');host.parentElement?.style.setProperty('--m14-record-h',Math.ceil(rect.height+22)+'px');}};
  position();if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(position);ro.observe(host);window.addEventListener('resize',position);window.addEventListener('pagehide',()=>{ro.disconnect();window.removeEventListener('resize',position);},{once:true});}
 }
 return {api,root,open(){host.hidden=false;setCollapsed(false);api.refreshWorld();},collapse:()=>setCollapsed(true),isOpen:()=>!host.hidden};
}
