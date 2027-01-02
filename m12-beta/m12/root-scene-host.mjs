import {BASIC_VIEW_LABELS} from './simple-ui-policy.mjs';
// The same main visual surface can show legacy or M12. Only a committed
// presentation callback may replace the old view; never a numeric ACK alone.
export function createRootSceneHost({app,stage,doc=app.ownerDocument,onActivate=()=>{},onDeactivate=()=>{},onState=()=>{},onAction=()=>{}}={}){
 const viewport=doc.createElement('div');viewport.className='m12-main-viewport m12-scene-viewport';viewport.dataset.visible='false';viewport.setAttribute('aria-hidden','true');
 const canvas=doc.createElement('canvas');canvas.id='m12MainCanvas';canvas.tabIndex=0;canvas.setAttribute('aria-label','サウンドリウム本体の観測世界');
 viewport.append(canvas);stage.append(viewport);
 const nav=doc.createElement('aside');nav.className='rightcontrols m12-root-controls';nav.hidden=false;nav.setAttribute('aria-label','世界の主操作');
 const buttons=new Map();
 for(const [action,label,icon] of [['view','視点：通常','compass'],['style','見え方：具現','palette'],['sound','世界を聴く','listen'],['guide','詳細設定','lab']]){
  const b=doc.createElement('button');b.type='button';b.className='square';b.dataset.m12Action=action;
  const img=doc.createElement('img');img.className='tool-illustration';img.src='./icons/'+icon+'.svg';img.alt='';img.setAttribute('aria-hidden','true');
  const labelNode=doc.createElement('span');labelNode.textContent=label;b.append(img,labelNode);b.onclick=()=>onAction(action);buttons.set(action,{b,labelNode});nav.append(b);
 }app.querySelector('.topactions').append(nav);
 const resume=doc.createElement('button');resume.type='button';resume.className='m12-resume-button';resume.textContent='新しい世界';resume.hidden=true;resume.onclick=()=>arm();app.querySelector?.('.topactions')?.prepend(resume);
 const selection=doc.createElement('div');selection.className='m12-main-selection';selection.hidden=true;const selectionText=doc.createElement('span'),selectionGuide=doc.createElement('button');selectionGuide.type='button';selectionGuide.textContent='原音・詳しく見る';selectionGuide.onclick=()=>onAction('inspect-point');selection.append(selectionText,selectionGuide);app.append(selection);
 const badge=doc.createElement('div');badge.className='m12-main-badge';badge.hidden=true;const text=doc.createElement('span'),back=doc.createElement('button');back.type='button';back.textContent='従来の庭へ';badge.append(text,back);app.append(badge);
 let active=false,armed=false,shown=null;
 function report(){try{onState({active,armed,shown});}catch{}}
 function showLegacy(){armed=false;if(active){active=false;viewport.dataset.visible='false';viewport.setAttribute('aria-hidden','true');app.dataset.m12Active='false';badge.hidden=true;nav.hidden=false;selection.hidden=true;onDeactivate();}resume.hidden=!shown;report();}
 function present(p){
  if(!p?.visible?.packet)return false;
  shown=p;
  if(!armed){resume.hidden=false;report();return false;}
  if(p.stats?.meshState!=='ready'&&p.stats?.mode!=='map'){report();return false;}
  const packet=p.visible.packet,scale=p.stats.scale,owners=p.stats.owners;
  const node=packet.layers?.find(l=>l.scaleSeconds===scale)?.nodes?.find(n=>n.id===p.stats.selected),source=node&&packet.sourceEvidence?.find(e=>e.sourceHash===node.sourceHash);
  selectionText.textContent=node?(source?(node.startFrame/source.rate).toFixed(2)+'–'+(node.endFrame/source.rate).toFixed(2)+'秒の音のかけら':'選んだ暫定観測地点'):'世界に触れて音のかけらを選ぶ';
  selectionGuide.disabled=!node;selection.hidden=!node;
  updateControls(p.stats);
  text.textContent=(p.stats.mode==='garden-walk'?'庭・散歩':p.stats.mode==='garden'?'庭・鳥瞰':p.stats.mode==='inside'?'球内':p.stats.mode==='map'?'音響地図':'世界球')+' ｜ '+(packet.provisional?'暫定':'確定')+' '+scale+'秒尺度・'+owners+'地点';
  viewport.dataset.revision=packet.revisionHash??p.visible.key??'preview';viewport.dataset.scale=String(scale);viewport.dataset.state=packet.provisional?'provisional':'confirmed';
  if(!active){active=true;viewport.dataset.visible='true';viewport.setAttribute('aria-hidden','false');app.dataset.m12Active='true';badge.hidden=false;nav.hidden=false;resume.hidden=true;onActivate();}
  report();return true;
 }
 function updateControls(stats){const view=buttons.get('view'),style=buttons.get('style'),sound=buttons.get('sound');
  view.labelNode.textContent='視点：'+(BASIC_VIEW_LABELS[stats.mode]??'通常');view.b.setAttribute('aria-label',view.labelNode.textContent+'。クリックで視点を切替');
  style.labelNode.textContent='見え方：'+(stats.style==='abstract'?'抽象':'具現');style.b.setAttribute('aria-label',style.labelNode.textContent+'。クリックで切替');
  if(stats.sound!==undefined){sound.labelNode.textContent=stats.sound?'音を停止':'世界を聴く';sound.b.setAttribute('aria-pressed',String(!!stats.sound));} if(stats.blocked!==undefined)sound.b.disabled=!!stats.blocked;
 }
 function arm(){armed=true;if(shown)present(shown);report();}
 back.onclick=showLegacy;
 return {canvas,viewport,badge,arm,present,showLegacy,updateControls,active:()=>active,shown:()=>shown,dispose(){showLegacy();viewport.remove();badge.remove();nav.remove();resume.remove();selection.remove();}};
}
