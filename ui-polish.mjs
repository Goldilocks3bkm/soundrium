// Presentation only: every original control keeps its identity and event handlers.
// The dock never accesses audio, storage, measurements, or the world model.
export function installCompactWorldControls(root=document){
 const bar=root.querySelector('.project-actions');
 if(!bar||bar.dataset.polish==='true')return null;
 const more=bar.querySelector('#projectMore'),moreBody=bar.querySelector('#projectMoreBody');
 if(!more||!moreBody)return null;
 const button=id=>root.getElementById(id);
 const e=(tag,id,text)=>{const n=root.createElement(tag);if(id)n.id=id;if(text!==undefined)n.textContent=text;return n;};
 const dock=e('div','worldDock'),alerts=e('div','worldAlerts');
 const primary=[['viewBtn','散歩・地図','compass']];
 const sceneryIds=['worldviewBtn','styleBtn','appearanceBtn','mosaicIntroBtn','growthBtn','newScaleBtn'];
 const recordingIds=['layersBtn','scoreBtn','worldListenBtn','backupBtn'];
 const observationIds=['guideBtn','inspectBtn','compareBtn','grainBtn','lensBtn','clusterBtn'];
 const externalIds=['styleBtn','viewBtn','lensBtn','inspectBtn'];
 const externalPositions=externalIds.map(id=>[button(id),button(id)?.parentNode,button(id)?.nextSibling]);
 const activeIds=['stereoOverlayOff','macroOverlayOff','microOverlayOff','lodOff','rootsOff','contradictionOff','directBloomOff','recurrenceOff','traversalOff','scoreRouteOff','m8BridgeOff'];
 const urgentIds=['recoveryBackupBtn','scoreStopQuick','pendingCaptureBtn','placementBack','growthReturn'];
 const oldChildren=[...bar.children],oldMore=[...moreBody.children],oldSummary=more.querySelector('summary').textContent,oldOpen=more.open;
 const allIds=[...primary.map(x=>x[0]),...sceneryIds,...recordingIds,...observationIds,...activeIds,...urgentIds];
 const oldAttributes=allIds.map(id=>[button(id),['aria-label','title','data-dock-icon','data-dock-label'].map(a=>[a,button(id)?.getAttribute(a)])]);
 const makeGroup=(id,label,icon,existing,existingBody)=>{
   const detail=existing||e('details',id),summary=existing?detail.querySelector('summary'):e('summary');
   const body=existingBody||e('div',id+'Body');
   detail.classList.add('world-dock-group');summary.classList.add('world-dock-tile');
   summary.dataset.dockIcon=icon;summary.dataset.dockLabel=label;summary.textContent=label;summary.setAttribute('aria-label',label);
   body.classList.add('world-dock-popover');
   if(!existing)detail.append(summary,body);
   detail.open=false;return {detail,summary,body};
 };
 const landscape=makeGroup('sceneryMenu','景色','landscape');
 const recordings=makeGroup('recordingTools','音・保存','layers');
 const obs=makeGroup('projectMore','調べる','observe',more,moreBody);
 const active=makeGroup('activeWorldControls','表示中','overlay');
 const groups=[landscape,recordings,obs,active];
 // Labels stay live even when the application replaces button text.
 for(const [id,label,icon] of primary){
   const b=button(id);if(!b)continue;b.classList.add('world-dock-tile');b.dataset.dockIcon=icon;b.dataset.dockLabel=label;dock.append(b);
 }
 for(const [g,ids] of [[landscape,sceneryIds],[recordings,recordingIds],[obs,observationIds],[active,activeIds]]){
   for(const id of ids){const b=button(id);if(b){const icon={guideBtn:'guide',worldviewBtn:'landscape',appearanceBtn:'palette',growthBtn:'landscape',layersBtn:'layers',scoreBtn:'score',worldListenBtn:'listen',backupBtn:'save',compareBtn:'lens',grainBtn:'observe',clusterBtn:'overlay'}[id];if(icon)b.dataset.menuIcon=icon;g.body.append(b);}}
   const hint=e('p',null,g===landscape?'世界の見え方・育った場所':g===recordings?'録音を管理・聴く・保存':g===obs?'世界の説明・音の関係・細かい観測':'表示中の補助線を閉じる');hint.className='dock-hint';g.body.prepend(hint);dock.append(g.detail);
 }
 for(const id of urgentIds){const b=button(id);if(b)alerts.append(b);}
 // Never hide an unfamiliar control added by a subsequent feature.
 for(const b of [...bar.children])if(b!==dock&&b!==alerts&&b.tagName==='BUTTON')alerts.append(b);
 bar.append(dock,alerts);bar.dataset.polish='true';bar.dataset.dock='true';
 const listeners=[];
 const on=(target,type,fn)=>{target.addEventListener(type,fn);listeners.push(()=>target.removeEventListener(type,fn));};
 for(const g of groups){
   on(g.body,'click',ev=>{const b=ev.target.closest('button');if(b&&!b.disabled)g.detail.open=false;});
 }
 const update=()=>{
   for(const [id,label] of primary){
     const b=button(id);if(!b)continue;
     const raw=id==='viewBtn'?'散歩・地図':b.textContent.trim();
     const count=id==='layersBtn'||id==='scoreBtn'?raw.match(/\d+(?:\s*\/\s*\d+)?$/)?.[0]:null;
     b.dataset.dockLabel=count?label+' '+count.replace(/\s+/g,''):label;
     b.title=raw;b.setAttribute('aria-label',raw);
   }
   const growth=button('growthBtn'),n=growth&&!growth.hidden?growth.textContent.match(/\d+$/)?.[0]:null;
   landscape.summary.dataset.dockLabel=n?'景色 '+n:'景色';
   landscape.summary.title=n?'景色・育った場所 '+n:'景色・造形と成長';landscape.summary.setAttribute('aria-label',landscape.summary.title);
   const layers=button('layersCount')?.textContent??'録音の層 0',score=button('scoreCount')?.textContent??'原音の譜面 0';
   recordings.summary.title='音・保存：'+layers+'・'+score+'・世界を聴く・保存';recordings.summary.setAttribute('aria-label',recordings.summary.title);
   const g=button('grainBtn');obs.summary.title='調べる：観測室・音を比べる・'+(g?.textContent||'尺度と比較');obs.summary.setAttribute('aria-label',obs.summary.title);
   const shown=activeIds.filter(id=>button(id)&&!button(id).hidden).length;
   active.detail.hidden=shown===0;active.summary.dataset.dockLabel='表示中 '+shown;
   active.summary.title='表示中の補助線・観測 '+shown+'件';active.summary.setAttribute('aria-label',active.summary.title);if(!shown)active.detail.open=false;
   alerts.hidden=![...alerts.children].some(b=>!b.hidden);
 };
 // Watch only application-owned text/hidden changes, not the attributes we set.
 const observer=new MutationObserver(update);
 for(const id of allIds){const b=button(id);if(b)observer.observe(b,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden']});}
 update();
 return {destroy(){
   observer.disconnect();listeners.forEach(fn=>fn());
   for(const [b,parent,next] of externalPositions.slice().reverse())if(b&&parent)parent.insertBefore(b,next?.parentNode===parent?next:null);
   for(const g of groups)g.body.querySelector('.dock-hint')?.remove();for(const b of oldMore)moreBody.append(b);for(const b of oldChildren)bar.append(b);
   dock.remove();alerts.remove();
   more.classList.remove('world-dock-group');moreBody.classList.remove('world-dock-popover');
   const sum=more.querySelector('summary');sum.classList.remove('world-dock-tile');delete sum.dataset.dockIcon;delete sum.dataset.dockLabel;sum.removeAttribute('title');sum.removeAttribute('aria-label');sum.textContent=oldSummary;more.open=oldOpen;
   for(const [b,attrs] of oldAttributes){if(!b)continue;b.classList.remove('world-dock-tile');for(const [a,v] of attrs){if(v===null)b.removeAttribute(a);else b.setAttribute(a,v);}}
   delete bar.dataset.polish;delete bar.dataset.dock;
 }};
}
// Enhance a large point shelf using the existing buttons. All original IDs
// and callbacks remain; no point is removed from model, graph or selection.
export function makePointShelf(details,{pageSize=20,placeholder='録音名・音の時刻で絞る'}={}){
 if(!details?.querySelector||details.dataset.pointShelf)return null;
 const buttons=[...details.children].filter(el=>el.tagName==='BUTTON');if(buttons.length<=pageSize)return null;
 const doc=details.ownerDocument,div=()=>doc.createElement('div'),input=doc.createElement('input'),controls=div(),list=div(),nav=div(),status=doc.createElement('span'),prev=doc.createElement('button'),next=doc.createElement('button');
 details.dataset.pointShelf='true';controls.className='point-shelf-controls';list.className='point-shelf-list';nav.className='point-shelf-nav';
 input.type='search';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);prev.type=next.type='button';prev.textContent='前の'+pageSize+'件';next.textContent='次の'+pageSize+'件';status.setAttribute('role','status');
 controls.append(input);nav.append(prev,status,next);details.append(controls,list,nav);for(const b of buttons)list.append(b);
 let page=0;
 const render=()=>{const term=input.value.trim().toLocaleLowerCase(),matches=buttons.filter(b=>(b.textContent||'').toLocaleLowerCase().includes(term)),pages=Math.max(1,Math.ceil(matches.length/pageSize));page=Math.min(page,pages-1);
  const visible=new Set(matches.slice(page*pageSize,(page+1)*pageSize));for(const b of buttons)b.hidden=!visible.has(b);
  prev.disabled=page===0;next.disabled=page>=pages-1;status.textContent=(matches.length?page*pageSize+1:0)+'–'+Math.min((page+1)*pageSize,matches.length)+' / '+matches.length+'件（全'+buttons.length+'件）';
 };
 input.addEventListener('input',()=>{page=0;render()});prev.onclick=()=>{page--;render()};next.onclick=()=>{page++;render()};render();
 return {destroy(){for(const b of buttons){b.hidden=false;details.append(b);}controls.remove();list.remove();nav.remove();delete details.dataset.pointShelf;}};
}
