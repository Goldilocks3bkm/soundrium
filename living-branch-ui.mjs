import {createLivingBranchStore} from './living-branch-store.mjs';
import {createLivingExport} from './living-export.mjs';
import {LIMITS,livingSettings} from './living-branch.mjs';
import {livingVisual,projectLivingVisual,paintLivingVisual} from './living-branch-visual.mjs';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const failText=e=>({conflict:'別の画面で枝が更新されました。読み直してください。','core-changed':'元の世界が更新されました。読み直してください。','branch-limit':'8枝まで保存できます。既存枝は削除しません。','branch-budget':'保存上限6MiBに達しました。既存枝は保持します。','duplicate-branch':'同じ起点と設定の枝は保存済みです。','missing-branch':'選択した枝が見つかりません。',damaged:'枝の台帳を確認できません。書き換えず停止します。',unavailable:'この端末では枝を保存できません。'}[e?.code]??(e?.name==='QuotaExceededError'?'端末の保存容量が足りません。元の世界・枝は保持します。':e?.message??'枝を保存できませんでした。'));
const nstr=x=>Number.isFinite(x)?x.toFixed(3):'未定義';
export function mountLivingBranchPanel(root,{loadVerifiedCore,readCoreSnapshot,allow=()=>true,onBack=()=>{},notify=()=>{},storeFactory=createLivingBranchStore}={}){
 let disposed=false,busy=false,ledger=null,core=null,branchId=null,eventIndex=null,selected=null,yaw=-Math.PI/4,pitch=.55,mode='3d',store=null;
 const section=el('div'),status=el('p','確認済み世界と枝を読み込んでいます…','note'),content=el('div');status.setAttribute('role','status');
 const back=el('button','実験庭へ戻る');back.type='button';back.onclick=onBack;
 root.append(el('p','Living表示枝は、同じ元音の実測と定規を保持したまま、育ち方の試行だけを保存する別の庭です。主世界、元録音、観測、譜面、校正は変わりません。花の形と位置の移動は表現であり、新しい音響観測ではありません。'),el('p','明示操作のみ保存。最大8枝、各24段階、全6MiB。保存された枝の自動削除、時間経過・再訪の自動推測や成熟はしません。','note'),back,status,section,content);
 const archiveLink=el('a','退避したLiving表示枝を見る（別ページ・閲覧専用）');archiveLink.href='./living-archive.html';archiveLink.target='_blank';archiveLink.rel='noopener noreferrer';archiveLink.style.cssText='display:block;box-sizing:border-box;min-height:44px;padding:10px;margin:6px 0;border:1px solid #aebda5;border-radius:12px;color:#294940;background:#eef3e6;text-decoration:none;';root.append(archiveLink);
 const exportDetails=el('details'),exportSummary=el('summary','Living表示枝を読み取り専用JSONで退避'),exportArea=el('textarea'),exportNote=el('p','全枝・全段階の表示と元録音SHAを保存できます。原音は入りません。別端末への復元はまだ対応していません。','note');
 exportArea.readOnly=true;exportArea.style.cssText='width:100%;box-sizing:border-box;min-height:90px;font-size:.78rem;';exportArea.setAttribute('aria-label','書き出したLiving表示枝JSON');
 exportDetails.append(exportSummary,exportNote,exportArea);exportDetails.hidden=true;root.append(exportDetails);
 const setStatus=msg=>{if(!disposed)status.textContent=msg};
 const button=(text,fn,disabled=false)=>{const b=el('button',text);b.type='button';b.disabled=disabled||busy;b.onclick=fn;return b;};
 function domains(){if(core?.meta?.worldScale!==1000)return [];const hidden=new Set(core.meta.hiddenSourceHashes),m=new Map();for(const a of core.assets)if(!hidden.has(a.hash))for(const f of a.analysis.fragments)if(f.valid===true&&typeof f.comparisonDomain==='string')m.set(f.comparisonDomain,(m.get(f.comparisonDomain)??0)+1);return [...m].map(([id,count])=>({id,count}));}
 const branch=()=>ledger?.branches.find(b=>b.id===branchId)??null;
 function exactCoreMatch(e){return e?.base.revision===core?.meta?.revision&&e.base.sourceOrder.length===core.meta.assetOrder.length&&e.base.sourceOrder.every((h,i)=>h===core.meta.assetOrder[i]);}
 function possibleAppend(e){return core?.meta?.revision===e?.base.revision+1&&core.meta.assetOrder.length===e.base.sourceOrder.length+1&&e.base.sourceOrder.every((h,i)=>h===core.meta.assetOrder[i]);}
 async function refresh({keep=true}={}){
  if(disposed||busy)return;busy=true;setStatus('確認済み世界と枝の台帳を照合中…');render();
  try{
   // Independent history remains readable even when core is absent or corrupt.
   ledger=await store.read();try{core=await loadVerifiedCore()}catch{core=null}
   if(!keep||!branch())branchId=ledger.branches.at(-1)?.id??null;eventIndex=null;
   setStatus(core?'保存済み世界を確認しました。':'現在の元世界は未確認。保存済み枝の閲覧だけができます。');
  }catch(e){ledger=null;core=null;setStatus(failText(e));}
  finally{busy=false;if(!disposed)render();}
 }
 async function commit(kind,domain,settings){
  if(disposed||busy||!allow()||!ledger)return;
  busy=true;setStatus('元の世界を照合し、表示枝だけを保存しています…');render();
  try{
   livingSettings(settings);const result=await store.commit({expectedGeneration:ledger.generation,branchId:kind==='start'?null:branchId,domain,settings,kind});
   branchId=result.branch.id;eventIndex=null;
   ledger={...ledger,generation:result.generation,branches:kind==="start"?[...ledger.branches,result.branch]:ledger.branches.map(b=>b.id===result.branch.id?result.branch:b)};
   let refreshed=true;try{ledger=await store.read()}catch{refreshed=false;}try{core=await loadVerifiedCore()}catch{core=null}
   const msg=(result.coreStillCurrent?'表示枝を保存しました。':result.coreStatus==='unverified'?'表示枝は保存済みです。現在の元世界の最新性は確認できません。':'以前に確認した世界の枝は保存されましたが、元世界はその後変わりました。')+(refreshed?'':' 枝の再読込を確認できません。読み直してください。');setStatus(msg);notify(msg);
  }catch(e){setStatus(failText(e));}
  finally{busy=false;if(!disposed)render();}
 }
 async function exportAll(download){
  if(disposed||busy)return;busy=true;exportArea.value='';setStatus('全枝・全段階を照合しています…');render();
  try{
   // Fresh durable ledger only, never use stale rendered state or save anything.
   const saved=await store.read(),pack=await createLivingExport(saved);if(disposed)return;
   const json=JSON.stringify(pack);exportArea.value=json;exportDetails.hidden=false;exportDetails.open=true;
   exportNote.textContent='保存された全'+saved.branches.length+'枝・'+saved.generation+'段階の退避用JSON。原音なし、復元機能なし。ファイル保存が制限される端末は下のテキストをコピーできます。';
   if(download){
    const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));try{const a=el('a');a.href=url;a.download='Soundrium-Living-display-branches.json';document.body.append(a);a.click();a.remove()}finally{setTimeout(()=>URL.revokeObjectURL(url),60000)}
   }
   setStatus('照合済みJSONを用意しました。'+(download?' ファイル保存を開始しました。実際のダウンロード完了は端末で確認してください。':' テキストをコピーできます。'));
  }catch(e){if(!disposed){exportArea.value='';exportDetails.hidden=true;setStatus('書き出しを確認できません。'+failText(e))}}
  finally{busy=false;if(!disposed)render();}
 }
 function render(){
  if(disposed)return;
  section.replaceChildren();content.replaceChildren();
  section.append(button('保存状態を読み直す',()=>refresh()));
  if(!ledger)return;
  section.append(button('全Living枝のJSONを保存',()=>exportAll(true),!ledger.branches.length),button('退避用Living JSONを表示',()=>exportAll(false),!ledger.branches.length));
  const b=branch(),last=b?.events.at(-1),ds=domains(),active=el('select');active.setAttribute('aria-label','表示枝の選択');
  const empty=el('option','新しい枝');empty.value='';active.append(empty);
  for(const [i,row] of ledger.branches.entries()){const o=el('option','枝 '+(i+1)+' ／ '+row.events.length+'段階');o.value=row.id;o.selected=row.id===branchId;active.append(o)}
  active.value=branchId??'';active.disabled=busy;active.onchange=()=>{branchId=active.value||null;eventIndex=null;selected=null;render()};
  section.append(el('p','保存済み '+ledger.branches.length+'/'+LIMITS.branches+'枝 ／ 現在の世界版 '+(core?.meta?.revision??'未確認')),active);
  const domain=el('select');domain.setAttribute('aria-label','新しい枝の比較領域');
  for(const [i,d] of ds.entries()){const o=el('option','領域 '+(i+1)+' ／ '+d.count+'点');o.value=d.id;domain.append(o)}
  if(b){const idx=Math.min(eventIndex??(b.events.length-1),b.events.length-1),e=b.events[idx];
   const eventSelect=el('select');eventSelect.setAttribute('aria-label','保存された段階');
   for(const [i,event] of b.events.entries()){const o=el('option','段階 '+(i+1)+' ・ 元世界版 '+event.base.revision+' ・ '+({start:'起点',append:'録音追加',settings:'設定'}[event.kind]??event.kind));o.value=String(i);o.selected=i===idx;eventSelect.append(o)}
   eventSelect.onchange=()=>{eventIndex=Number(eventSelect.value);selected=null;render()};eventSelect.disabled=busy;
   const viewing={...b,events:b.events.slice(0,idx+1)},scene=livingVisual(viewing),original=livingVisual(viewing,{original:true});
   content.append(el('p','元世界版 '+e.base.revision+' ／ '+e.base.sourceOrder.length+'録音 ／ 仮想経過 '+e.virtualDay+'日 ／ '+(exactCoreMatch(e)?'現行版・録音順と一致（保存時に全照合）':'過去または別版の保存表示。現在の元世界として扱いません。'),'note'),eventSelect,
   el('p','候補閾値内の確定辺 '+e.knownNear+'、確定遠 '+e.knownFar+'、未判定 '+e.unknown+'。原音を新たに分類した結果ではありません。既存点の最大移動 '+nstr(Math.max(...e.nodes.map(n=>n.eventDisplacement)))+' / 制限 '+e.settings.delta+'。再訪による成熟なし。','note'));
   const controls=el('div'),box=el('div');controls.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:6px 0;';box.style.cssText='display:flex;flex-wrap:wrap;gap:6px;';
   const canvases=[original,scene].map((model,i)=>{const wrap=el('div'),c=el('canvas');c.width=600;c.height=380;c.style.cssText='width:100%;height:auto;';wrap.style.cssText='flex:1 1 240px;min-width:0;';c.setAttribute('aria-label',i?'保存されたLiving表示':'同じ元座標の比較図');wrap.append(el('b',i?'Living表示':'元座標'),c);box.append(wrap);return {c,model};});
   const draw=()=>{for(const {c,model} of canvases){const ctx=c.getContext('2d');if(ctx)paintLivingVisual(ctx,projectLivingVisual(model,{mode,yaw,pitch,selected,width:c.width,height:c.height}))}};
   const choosePoint=el('select');choosePoint.setAttribute('aria-label','選択して関係を表示');const none=el('option','点を選択（確定辺だけ表示）');none.value='';choosePoint.append(none);
   for(const node of scene.nodes){const o=el('option',node.id.slice(0,8)+'… '+node.id.split(':').slice(-2).join('–'));o.value=node.id;choosePoint.append(o)}choosePoint.value=selected??'';choosePoint.onchange=()=>{selected=choosePoint.value||null;draw()};
   controls.append(button(mode==='3d'?'平面図へ':'立体図へ',()=>{mode=mode==='3d'?'map':'3d';render()}),button('左回転',()=>{yaw-=.3;draw()},mode==='map'),button('右回転',()=>{yaw+=.3;draw()},mode==='map'),button('上から',()=>{pitch=Math.min(1.25,pitch+.2);draw()},mode==='map'),button('横から',()=>{pitch=Math.max(.1,pitch-.2);draw()},mode==='map'));
   for(const b of controls.children)b.style.cssText='width:100%;min-width:0;min-height:44px;white-space:normal;overflow-wrap:anywhere;padding:4px;font-size:.8rem;line-height:1.2;';content.append(box,controls,choosePoint);draw();
   const detail=el('details'),summary=el('summary','元録音SHAの順序（保存された証拠）');detail.append(summary,...e.base.sourceOrder.map(h=>el('code',h,'macro-id')));content.append(detail);
   if(idx!==b.events.length-1){content.append(el('p','過去段階は閲覧専用。最新段階に戻ってから保存してください。','note'));return}
  }
  const source=b?last.base.domain:ds[0]?.id;
  const controls=el('div',undefined,'info-card');controls.append(el('b',b?'最新段階の次の操作':'新しい枝を保存'));
  if(!b)controls.append(domain);
  const threshold=d=>core?.meta?.calibrationByDomain?.[d]?.[core?.meta?.lens]?.threshold??0;
  const initial=b?last.settings:{tau:threshold(domain.value||source),gravity:0,delta:5,elapsedDays:0,halfLife:30,seed:177,anchorId:null};const fields={};
  for(const [key,title,min,max,step] of [['tau','Sensitivity 候補閾値',0,1,.001],['gravity','Gravity 確定辺への引力',0,1,.05],['delta','Drift 1段階の最大移動',0,12,.25],['elapsedDays','今回だけの仮想経過日数',0,365,1],['halfLife','Memory 半減期（日）',1,365,1],['seed','Mutation 造形seed',0,4294967295,1]]){
   const l=el('label',title+' '),input=el('input');input.type='number';input.min=String(min);input.max=String(max);input.step=key==='seed'?'1':'any';input.value=String(key==='elapsedDays'?0:initial[key]);input.setAttribute('aria-label',title);input.style.width='100%';input.disabled=busy;l.append(input);controls.append(l);fields[key]=input;
  }
  if(!b)domain.onchange=()=>{fields.tau.value=String(threshold(domain.value))};
  const anchor=el('select');anchor.setAttribute('aria-label','位置を固定する点');const none=el('option','固定点なし');none.value='';anchor.append(none);
  if(last)for(const n of last.nodes){const o=el('option',n.id.slice(0,8)+'… '+n.id.split(':').slice(-2).join('–'));o.value=n.id;anchor.append(o)}anchor.value=initial.anchorId??'';anchor.disabled=busy;controls.append(anchor);
  function settings(){const s={};for(const [k,f] of Object.entries(fields)){if(!f.value.trim()||!f.checkValidity())throw Error('設定の範囲を確認してください。');s[k]=Number(f.value)}s.anchorId=anchor.value||null;return s;}
  function go(kind){try{const s=settings();void commit(kind,b?source:domain.value,s)}catch(e){setStatus(failText(e))}}
  const guard=!allow()||!core||core.meta.worldScale!==1000;
  if(b){controls.append(button('同じ版の設定を1段階保存',()=>go('settings'),guard||!exactCoreMatch(last)||b.events.length>=LIMITS.events),button('次の確定録音追加で枝を進める',()=>go('append'),guard||!possibleAppend(last)||b.events.length>=LIMITS.events),el('p','録音追加は世界版+1かつ1録音だけ。古い原音・定規・元座標・表示層の完全一致を保存時に再検証します。間の操作を推測で埋めず、その場合は新しい枝を作ります。','note'))}
  else controls.append(button('この設定を新しい枝として明示保存',()=>go('start'),guard||!ds.length||ledger.branches.length>=LIMITS.branches));
  if(guard)controls.append(el('p','現在は保存できません。元の1秒の確定世界で開き直してください。過去枝の閲覧はできます。','note'));
  content.append(controls);
 }
 try{store=storeFactory({loadVerifiedCore,readCoreSnapshot});void refresh({keep:false})}catch(e){setStatus(failText(e));}
 return {destroy(){disposed=true;}};
}
