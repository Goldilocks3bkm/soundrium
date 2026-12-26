import {captureHistoricalWorld,reconstructHistoricalWorld,attachHistoricalPreview,verifiedHistoricalPreview,PREVIEW_LIMITS,PACK_LIMIT_BYTES,parseHistoricalPack,createHistoricalMemoryPack} from './historical-world.mjs';
import {validateProjectMetadata} from './world-backup.mjs';
import {createHistoricalStore} from './historical-store.mjs';
const E=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const why={
 'implementation-not-available':'当時の再構成実装がありません。',
 'historical-analysis-changed':'当時の観測台帳とは現在の台帳が異なります。',
 'historical-sources-missing-or-reordered':'当時の録音順と現世界を照合できません。',
 'reconstruction-calibration-drift':'保存された定規では同じ再構成を確認できません。',
 'legacy-numeric-only':'旧年輪には全地図の条件がありません。',
 'duplicate-or-other-world':'このrevisionは記録済み、または別の世界の記録です。',
 'invalid-sidecar':'保存済みの履歴の整合性を確認できません。',
 'core-changed':'保存中に世界が更新されました。現在の世界を確認してください。',
 'conflict':'別の画面で変更されました。履歴を開き直してください。'
};

async function pngFromCanvas(c){
 const get=(canvas)=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('preview-encode')),'image/png'));
 let src=c;
 for(let i=0;i<6;i++){
  if(src.width<=PREVIEW_LIMITS.width&&src.height<=PREVIEW_LIMITS.height){const b=await get(src);if(b.size<=PREVIEW_LIMITS.bytes)return new Uint8Array(await b.arrayBuffer());}
  const next=E('canvas');const scale=Math.min(.75,PREVIEW_LIMITS.width/src.width,PREVIEW_LIMITS.height/src.height);next.width=Math.max(1,Math.floor(src.width*scale));next.height=Math.max(1,Math.floor(src.height*scale));const ctx=next.getContext('2d');if(!ctx)throw Error('preview-encode');ctx.drawImage(src,0,0,next.width,next.height);src=next;
 }
 throw Error('preview-size');
}
async function makePreviewManifest(m,ctx,compile,renderPreview){
 const rebuilt=await reconstructHistoricalWorld(m,ctx,compile);
 if(!rebuilt.ok)return m;
 const c=E('canvas');await renderPreview(rebuilt,c); // dedicated detached canvas, never current renderer
 return attachHistoricalPreview(m,await pngFromCanvas(c));
}

export function openHistoricalWorldPanel({loadVerifiedCore,readCoreSnapshot,implementationToken,compile,renderPreview,onReturn,enabled}){
 const dialog=E('dialog');dialog.id='historicalDialog';dialog.style.cssText='width:min(92vw,640px);max-height:90vh;overflow:auto;padding:18px;border:1px solid #99ac91;border-radius:18px;background:#f7f7ed;color:#334a3c;';
 const title=E('h2','世界の記憶・読み取り専用');const done=E('button','現在の世界に戻る');done.type='button';done.style.cssText='position:sticky;top:0;z-index:1;display:block;background:#f8f6e8;padding:10px 14px;border:1px solid #aebda5;border-radius:12px;';done.onclick=()=>dialog.close();
 const intro=E('p','保存された世界とその観測条件だけを記録します。昔の景色を推測して作りません。原音・現在の地図・譜面は変更しません。');
 const status=E('p','確認中…');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const list=E('div'),preview=E('section'),save=E('button','今の保存済み世界を記録する'),download=E('button','この端末の記憶パックを保存'),archiveDownload=E('button','移行した記憶パックを保存'),importInput=E('input'),importControls=E('div');save.type=download.type=archiveDownload.type='button';save.disabled=download.disabled=archiveDownload.disabled=true;archiveDownload.hidden=true;importInput.type='file';importInput.accept='.json,application/json';importInput.setAttribute('aria-label','補助記憶パックを選択');importControls.append(E('p','補助記憶パックを移す（履歴が空の場合のみ。原音のしおりを先に復元してね）'),importInput);for(const b of [save,download])b.style.cssText='display:block;width:100%;padding:10px;margin:6px 0;border:1px solid #aebda5;border-radius:12px;background:#eef1e3;';
 const textDetails=E('details'),textOutput=E('textarea'),textInput=E('textarea'),textExport=E('button','記憶パックJSONを表示'),textImport=E('button','入力した記憶JSONを照合');textExport.type=textImport.type='button';textOutput.readOnly=true;textOutput.setAttribute('aria-label','書き出した記憶JSON');textInput.setAttribute('aria-label','復元する記憶JSON');for(const a of [textOutput,textInput])a.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:.78rem;min-height:64px;';textDetails.append(E('summary','ファイル保存ができない場合（記憶JSONテキスト）'),textExport,textOutput,textInput,textImport);
 dialog.append(title,done,intro,status,save,download,archiveDownload,importControls,textDetails,list,preview);
 document.body.append(dialog);let active=true,working=false,state,serial=0,importTicket=null;
 dialog.addEventListener('close',()=>{active=false;serial++;dialog.remove();onReturn?.();},{once:true});dialog.showModal();
 const setStatus=t=>{if(active)status.textContent=t;};
 function buttonState(){if(!active)return;save.disabled=working||!state||!enabled?.();download.disabled=working||!state?.ring?.manifests?.length;archiveDownload.hidden=!state?.archive;archiveDownload.disabled=working||!state?.archive;importInput.disabled=working||state?.generation!==0||!enabled?.();textExport.disabled=working||!state?.ring?.manifests?.length&&!state?.archive;textImport.disabled=importInput.disabled;}
 let store;try{store=createHistoricalStore({readCoreSnapshot,loadVerifiedCore,validateMetadata:validateProjectMetadata})}catch(e){setStatus('この端末では履歴を保存できません。');return}
 async function context(){const core=await loadVerifiedCore();if(!core||core.compatibility?.mode==='archive-only')throw Error('verified-core-missing');return {currentMeta:core.meta,currentAssets:core.assets,verifiedSourceOrder:core.meta.assetOrder,implementationToken};}
 async function select(m,transferred=false){const s=++serial;preview.replaceChildren(E('h3',(transferred?'移行元revision ':'保存revision ')+m.revision),E('p','記録日時：'+m.createdAt),E('p','当時の層 '+m.sources.length+'、非表示 '+m.display.hiddenSourceHashes.length+'、尺度 '+m.display.worldScale+'ms。'),E('p','造形版 '+m.display.appearanceVersion+' / 投影版 '+m.display.projectionVersion));
  const counts=E('ul');for(const source of m.sources)counts.append(E('li',source.name+' · 1秒 '+(source.oneSecondCount??'未記録')+' / 50ms '+(source.shortCounts?.[50]??'未記録')+' / 250ms '+(source.shortCounts?.[250]??'未記録')));const sourceDetail=E('details');sourceDetail.append(E('summary','当時の録音 '+m.sources.length+'層'),counts);preview.append(sourceDetail);
  const detail=E('details');detail.append(E('summary','当時の校正と厳密な録音識別子'),E('pre',JSON.stringify({sourceOrder:m.sourceOrder,sources:m.sources,display:m.display,implementationToken:m.implementationToken},null,2)));detail.style.cssText='overflow:auto;max-width:100%;';preview.append(detail,E('p','上は記録された値です。過去の訪問を増やしたり、欠けた観測を補ったりしません。'));
  try{
   const saved=await verifiedHistoricalPreview(m);if(!active||s!==serial)return;
   if(saved.ok){const img=E('img');img.alt='チェックポイント保存時の静止ベース世界';img.style.cssText='display:block;width:100%;max-width:600px;height:auto;border-radius:10px;';img.width=saved.width;img.height=saved.height;img.src='data:image/png;base64,'+m.preview.data;const gallery=E('div');gallery.append(E('h4','保存時の静止画'),img,E('p','記録時に描いた静止画そのもの。現在の実装で再構成した画像ではありません。'));preview.insertBefore(gallery,sourceDetail);gallery.scrollIntoView({block:'nearest'});}
   else preview.append(E('p','この記録に確認済みの保存静止画はありません。'));
   if(transferred){preview.append(E('p','移行した保存画像・数値です。移行元のrevisionとこの端末のrevisionは別のもの。元の履歴軸が検証されていないため、再構成はしません。'));return;}
   const result=await reconstructHistoricalWorld(m,{...await context(),historicalOrigin:transferred?'transferred':'local'},compile);if(!active||s!==serial)return;if(!result.ok){preview.append(E('p',(why[result.reason]??'当時の地図を再構成できません。')+(saved.ok?' 保存時の静止画と数値のみ表示しています。':' 数値記録のみ表示しています。')));return;}
   const canvas=E('canvas');canvas.setAttribute('aria-label','過去の保存地図の静止画');canvas.style.cssText='width:100%;max-width:600px;aspect-ratio:4/3;display:block;border-radius:10px;';preview.append(E('h4','同じ実装版からの再構成'),canvas);
   try{await renderPreview(result,canvas);if(active&&s===serial)preview.append(E('p','保存されたベース地図の静止プレビュー。カメラ自由操作・アニメーション・一時配置・追加表示の完全な再現ではありません。'));}catch(e){canvas.remove();if(active&&s===serial)preview.append(E('p','この表示条件の地図描画は確認できません。数値のみ表示しています。'))}
  }catch(e){if(active&&s===serial)preview.append(E('p','現在の入力を検証できません。数値のみ表示しています。'))}
 }
 function show(){if(!active)return;list.replaceChildren(E('p','保存 '+state.ring.manifests.length+'件 / 容量上限により省略 '+state.ring.omitted+'件。旧年輪の数値差分とは別の記録です。'));for(const m of [...state.ring.manifests].reverse()){const b=E('button','revision '+m.revision+' · '+m.sources.length+'層 · '+m.createdAt.slice(0,10));b.type='button';b.style.cssText='display:block;margin:.4em 0;width:100%;padding:8px;border:1px solid #aebda5;border-radius:10px;background:#f7f6e8;';b.onclick=()=>void select(m);list.append(b)}if(state.archive){list.append(E('h3','移行した保存画像・数値（読み取り専用）'));for(const m of [...state.archive.ring.manifests].reverse()){const b=E('button','移行元 revision '+m.revision+' · '+m.sources.length+'層');b.type='button';b.style.cssText='display:block;margin:.4em 0;width:100%;';b.onclick=()=>void select(m,true);list.append(b)}}buttonState();}
 async function refresh(){working=true;buttonState();try{state=await store.read();show();setStatus('世界の記憶を確認しました。');}catch(e){state=null;setStatus(why[e.code]??'保存済み履歴を読み込めません。上書きしません。');}finally{working=false;buttonState()}}
 save.onclick=async()=>{if(!active||working||!state||!enabled?.())return;working=true;buttonState();setStatus('保存済み音源と観測を検証中…');try{const ctx=await context();if(!active||!enabled?.())return;let m=await captureHistoricalWorld({meta:ctx.currentMeta,assets:ctx.currentAssets,verifiedSourceOrder:ctx.verifiedSourceOrder,implementationToken});let staticSaved=false;try{m=await makePreviewManifest(m,ctx,compile,renderPreview);staticSaved=!!m.preview;}catch{/* Preserve useful exact numeric record if rendering/PNG encoding unavailable. */}
 if(!active||!enabled?.())return;let result;
 try{result=await store.append(m,{expectedGeneration:state.generation});}
 catch(e){if(e.code!=='snapshot-too-large'||!m.preview)throw e;const {preview,manifestToken,...body}=m; // oversized full ring policy unavailable; recapture only original immutable verified context
 m=await captureHistoricalWorld({meta:ctx.currentMeta,assets:ctx.currentAssets,verifiedSourceOrder:ctx.verifiedSourceOrder,implementationToken});staticSaved=false;
 if(!active||!enabled?.())return;result=await store.append(m,{expectedGeneration:state.generation});}
 state=result;show();setStatus((result.coreStillCurrent?'この保存版を記録しました。':result.coreStatus==='unverified'?'記録時の版は保存済みです。現在の元世界の最新性は確認できません。':'記録時の版は保存されました。その後、現在の世界が更新されています。')+(staticSaved?' 静止画も保存しました。':' 静止画は保存できなかったため数値記録のみです。'));}catch(e){setStatus(why[e.code]??'記録を保存できません。正本は変更していません。');}finally{working=false;buttonState()}};

 function writePack(pack,name){const url=URL.createObjectURL(new Blob([JSON.stringify(pack)],{type:'application/json'})),a=E('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 download.onclick=async()=>{if(!active||!state||working)return;working=true;buttonState();try{const p=await createHistoricalMemoryPack(state.ring);if(active)writePack(p,'soundrium-memory-pack.json');}catch(e){setStatus('記憶パックの整合性を確認できません。');}finally{working=false;buttonState()}};
 archiveDownload.onclick=()=>{if(active&&!working&&state?.archive)writePack(state.archive,'soundrium-memory-pack-transferred.json')};
 const decodePng=async(bytes,w,h)=>{const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));try{const img=E('img');img.src=url;await img.decode();if(img.naturalWidth!==w||img.naturalHeight!==h)throw Error('preview-png-decode');}finally{URL.revokeObjectURL(url)}};
 const startImport=async file=>{
  if(!active||!file||working||state?.generation!==0||!enabled?.())return;const s=++serial;importTicket=null;
  working=true;buttonState();preview.replaceChildren(E('p','記憶パックの録音順、分析、校正、画像を照合しています…'));
  try{if(file.size>PACK_LIMIT_BYTES)throw Error('pack-size');const pack=parseHistoricalPack(await file.text()),p=await store.previewImport(pack);
   for(const m of p.pack.ring.manifests)if(m.preview){const v=await verifiedHistoricalPreview(m);if(!v.ok)throw Error('preview-damaged');await decodePng(v.bytes,v.width,v.height);}
   if(!active||serial!==s)return;importTicket=p;const confirm=E('button','照合済みの記憶パックを取り込む');confirm.type='button';
   preview.replaceChildren(E('h3','取り込み前の確認'),E('p',p.count+'件の移行元revision：'+p.originalRevisions.join('、')),E('p','対応する元録音と観測内容を照合済み。現在のlocal revision '+p.localRevision+' とは別の履歴軸です。保存画像と数値だけを移し、過去地図の再構成は行いません。元音、地図、譜面には変更を加えません。'),confirm);
   confirm.onclick=async()=>{if(!active||working||importTicket!==p||serial!==s||state?.generation!==0||!enabled?.())return;working=true;confirm.disabled=true;buttonState();try{const done=await store.importPack(p.pack,{confirm:true,expectedGeneration:p.expectedGeneration,expectedLocalRevision:p.localRevision,expectedLocalSourceOrder:p.localSourceOrder,expectedPackToken:p.pack.packToken});state=done;importTicket=null;preview.replaceChildren(E('p','読み取り専用の移行元の記憶を保存しました。再構成は行いません。'));show();setStatus(done.coreStillCurrent?'移行完了。':done.coreStatus==='unverified'?'記憶の移行は保存済みです。現在の元世界の最新性は確認できません。':'移行時の世界は照合できました。その後、別の画面で更新がありました。');}catch(e){setStatus('取り込みを停止しました。正本と既存の履歴に変更はありません。');}finally{working=false;buttonState()}};
  }catch(e){if(active&&serial===s)preview.replaceChildren(E('p','記憶パックを照合できませんでした。取り込みは行いません。'));}finally{working=false;buttonState()}
 };
 importInput.onchange=()=>{const f=importInput.files?.[0];importInput.value="";void startImport(f);};textImport.onclick=()=>void startImport(new Blob([textInput.value],{type:"application/json"}));textExport.onclick=async()=>{if(!active||working||!state)return;working=true;buttonState();try{const p=state.ring.manifests.length?await createHistoricalMemoryPack(state.ring):state.archive;if(active&&p){textOutput.value=JSON.stringify(p);setStatus("記憶JSONを用意しました。選んで保存できます。");}}catch(e){setStatus("記憶JSONを用意できませんでした。");}finally{working=false;buttonState();}};
 void refresh();return dialog;
}
