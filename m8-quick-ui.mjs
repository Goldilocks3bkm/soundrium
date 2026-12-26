// M8 observer rank view. Presentation only; never changes coordinates or thresholds.
export const M8_QUICK_LABELS=Object.freeze({'texture-detail':'音色','shape-envelope':'かたち','motion-signed':'動き'});
export const M8_QUICK_COLORS=Object.freeze({'texture-detail':'#f2d88b','shape-envelope':'#9ce4d8','motion-signed':'#e6b9ec'});
const clamp=x=>Math.max(0,Math.min(1,x));
export function quickRankView(ledger,lens,visibleLimit=12){
 const row=ledger?.lenses?.find(r=>r.id===lens), candidates=Array.isArray(row?.visibleTop)?row.visibleTop:[];
 const displayed=candidates.slice(0,visibleLimit), omittedTie=Math.max(0,candidates.length-displayed.length);
 return {anchorId:ledger?.anchorId??null,lens,rows:displayed,allTop:candidates,omittedTie,known:ledger?.candidateCounts?.jointlySupported??0,excluded:ledger?.candidateCounts?.excluded??0,hidden:row?.hiddenCount??0,available:row?.anchorAvailable===true,ranked:ledger?.state==='ranked',reason:row?.anchorReason??ledger?.state??null};
}
export function renderM8Quick(panel,{ledger,lens,active,canBack,hideBack=false,describe,onLens,onVisit,onBack,onClose,onDetails,onPath,onEar,onBridge,onGrains}){
 const wasOpen=panel.querySelector('.m8-expand')?.getAttribute('aria-expanded')==='true';panel.replaceChildren();const doc=panel.ownerDocument,el=(tag,label,cls)=>{const n=doc.createElement(tag);if(label)n.textContent=label;if(cls)n.className=cls;return n;};
 const btn=(label,fn,cls,attrs={})=>{const b=el('button',label,cls);b.type='button';for(const [k,v] of Object.entries(attrs))b.setAttribute(k,String(v));b.addEventListener('click',fn);return b;};
 const row=el('div',null,'m8-rulers');row.append(el('span','似ている音','m8-title'));
 for(const [id,label] of Object.entries(M8_QUICK_LABELS)){const hint={'texture-detail':'響きの色が近い音','shape-envelope':'大きさの時間変化が近い音','motion-signed':'帯域の動きが近い音'}[id],b=btn(label,()=>onLens(id),'m8-ruler',{'data-ruler':id,'aria-pressed':active&&lens===id,'title':hint,'aria-label':label+'：'+hint});row.append(b);}
 if(active&&!hideBack)row.append(btn('↩',onBack,'m8-back',{'aria-label':'前の音へ戻る'}));
 if(active)row.append(btn('×',onClose,'m8-close',{'aria-label':'聞き方を閉じる'}));
 if(active&&!hideBack&&!canBack)row.querySelector('.m8-back').disabled=true;
 panel.append(row);if(!active)return;
 const v=quickRankView(ledger,lens);const summary=el('div',v.available?(v.ranked?('比べられる音 '+v.known+'件・比べられない音 '+v.excluded+'件'+(v.hidden?'・非表示 '+v.hidden+'件':'')+(v.omittedTie?'・同順位の省略 '+v.omittedTie+'件':'')):'共通の比較候補がありません'):'この音は三つの聞き方で比較できません','m8-summary');summary.setAttribute('role','status');panel.append(summary);
 const items=el('div',null,'m8-neighbors');
 for(const q of v.rows){const name=describe(q.id),b=btn(q.rank+'位 '+name,()=>onVisit(q.id),'m8-peer',{'title':q.rank+'位 '+name+' · '+q.distance.toFixed(6),'data-peer':q.id,'aria-label':q.rank+'位 '+name+' へ移動'}),match=String(name).match(/^(.*) (\d+:\d+–\d+:\d+)$/);if(match){b.replaceChildren(el('b',q.rank+'位 · '+match[2]),el('small',match[1]));}items.append(b);}
 if(v.rows.length)panel.append(items);
 const actions=el('div',null,'m8-actions'),more=el('div',null,'m8-more');more.hidden=!wasOpen;more.id='m8MoreActions';const expand=btn('詳しい観測',()=>{more.hidden=!more.hidden;expand.setAttribute('aria-expanded',String(!more.hidden))},'m8-action m8-expand',{'aria-expanded':wasOpen,'aria-controls':more.id});actions.append(btn('道を譜面に',onPath,'m8-action'),btn('耳で比べる',onEar,'m8-action'),expand);more.append(btn('関係の記録',onDetails,'m8-action'),btn('音をつなぐ橋',onBridge,'m8-action'),btn('音の細部（50/250ms）',onGrains,'m8-action'));panel.append(actions,more);
}
export function drawM8Quick(canvas,{now,startedAt,previous,current,screen,size,dpr=1,reduced=false}={}){
 const w=size?.width,h=size?.height;if(!(w>0&&h>0))return false;const scale=Math.min(2,Math.max(1,dpr||1));
 if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);}
 const c=canvas.getContext('2d');if(!c)return false;c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,w,h);
 const t=reduced?1:clamp((now-startedAt)/260),smooth=t*t*(3-2*t);
 const draw=(v,alpha,stretch)=>{if(!v||alpha<=0)return;const p=screen(v.anchorId);if(!p)return;
 for(const q of v.rows){const dest=screen(q.id);if(!dest)continue;const x=p.x+(dest.x-p.x)*stretch,y=p.y+(dest.y-p.y)*stretch;
 c.save();c.globalAlpha=alpha*.92;c.lineWidth=2;c.strokeStyle=M8_QUICK_COLORS[v.lens]??'#fff1b9';c.shadowColor='#345451';c.shadowBlur=3;c.setLineDash([5,3]);c.beginPath();c.moveTo(p.x,p.y);const bend=Math.min(30,Math.hypot(x-p.x,y-p.y)*.12);c.quadraticCurveTo((p.x+x)/2,(p.y+y)/2-bend,x,y);c.stroke();c.setLineDash([]);
 if(stretch>.98){c.fillStyle=c.strokeStyle;c.beginPath();c.arc(x,y,4,0,2*Math.PI);c.fill();}
 c.restore();}
 };
 if(previous?.anchorId===current?.anchorId)draw(previous,1-smooth,1-smooth*.35);
 draw(current,smooth,.35+.65*smooth);
 return t<1;
}
