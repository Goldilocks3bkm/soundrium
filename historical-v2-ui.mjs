// W5a independent local v2 world memory. No core writes, no audio playback,
// no implicit conversion to/from v1. Save only on explicit user action.
import {captureHistoricalWorldV2,reconstructHistoricalWorldV2,verifyHistoricalManifestV2,attachHistoricalPreviewV2,verifiedHistoricalPreviewV2,emptyHistoricalRingV2,appendHistoricalManifestV2,validateHistoricalRingV2,createHistoricalPackV2,verifyHistoricalPackV2,parseHistoricalPackV2,HISTORICAL_V2_LIMITS} from './historical-world-v2.mjs';
import {VERSION as OLD_VERSION,createHistoricalMemoryPack,previewHistoricalPack,PREVIEW_LIMITS} from './historical-world.mjs';
import {validateProjectMetadata} from './world-backup.mjs';
const DB='soundrium-historical-world-v2',STORE='history',KEY='ring';
const fail=code=>Object.assign(Error(code),{code});
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
const same=(a,b)=>canonical(a)===canonical(b);
const matchCore=(m,c)=>m.base.revision===c?.revision&&same(m.base.sourceOrder,c.assetOrder);
export function createHistoricalV2Store({indexedDB=globalThis.indexedDB,readCoreSnapshot,readSidecarBinding,dbName=DB}={}){
 if(!indexedDB||typeof readCoreSnapshot!=='function'||typeof readSidecarBinding!=='function')throw fail('unavailable');
 async function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);let blocked=false;r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onblocked=()=>{blocked=true;reject(fail('blocked'))};r.onerror=()=>reject(r.error);r.onsuccess=()=>{if(blocked){r.result.close();return;}resolve(r.result)}})}
 async function rawRead(){const db=await open();try{return await new Promise((resolve,reject)=>{const t=db.transaction(STORE,'readonly'),r=t.objectStore(STORE).get(KEY);t.oncomplete=()=>resolve(r.result??null);t.onabort=()=>reject(t.error??fail('storage'));t.onerror=()=>reject(t.error??fail('storage'))})}finally{db.close()}}
 async function read(){const row=await rawRead();if(!row)return {generation:0,ring:emptyHistoricalRingV2()};if(!Number.isSafeInteger(row.generation)||row.generation<1||Object.keys(row).length!==2)throw fail('damaged');return {generation:row.generation,ring:await validateHistoricalRingV2(row.ring)}}
 async function matches(m){return matchCore(m,await readCoreSnapshot())&&same(m.sidecarBinding,await readSidecarBinding());}
 async function append(manifest,{expectedGeneration}={}){
  if(!await verifyHistoricalManifestV2(manifest))throw fail('damaged');
  const known=await read();if(known.generation!==expectedGeneration)throw fail('conflict');if(!await matches(manifest))throw fail('core-or-sidecar-changed');
  const ring=await appendHistoricalManifestV2(known.ring,manifest);
  if(same(ring,known.ring))return {...known,coreStatus:'current',idempotent:true};
  const db=await open();try{await new Promise((resolve,reject)=>{const t=db.transaction(STORE,'readwrite'),store=t.objectStore(STORE),req=store.get(KEY);let error;
   t.oncomplete=resolve;t.onabort=()=>reject(error??t.error??fail('storage'));t.onerror=()=>reject(t.error??fail('storage'));
   req.onsuccess=()=>{const observed=req.result;if((observed?.generation??0)!==expectedGeneration||!same(observed?.ring??emptyHistoricalRingV2(),known.ring)){error=fail('conflict');t.abort();return;}store.put({generation:expectedGeneration+1,ring},KEY)};
  })}finally{db.close()}
  let coreStatus='unverified';try{coreStatus=await matches(manifest)?'current':'changed'}catch{}
  return {generation:expectedGeneration+1,ring,coreStatus,idempotent:false};
 }
 return {read,append};
}
const E=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const why={
 'implementation-not-available':'当時の実装がこの端末にありません。','transform-version-unavailable':'当時の変換規則がありません。','sidecar-revision-unavailable':'当時の独立観測記録の版を照合できません。',
 'reconstruction-intent-drift':'再現した地図・造形が保存署名と一致しません。','reconstruction-calibration-drift':'当時の定規では同じ再構成を確認できません。',
 'historical-analysis-changed':'当時の観測台帳が一致しません。','historical-sources-missing-or-reordered':'当時の録音順を照合できません。','transferred-revision-axis':'別端末の記録は読み取り専用です。',
 'manifest-damaged':'記録の署名が一致しません。','core-or-sidecar-changed':'保存中に世界または独立記録が更新されました。','revision-not-ascending':'この世界の版はすでに記録されています。',
 'conflict':'別画面で更新されました。開き直してください。','blocked':'保存領域が別画面で開かれています。','snapshot-too-large':'この記録は保存上限を超えます。','unavailable':'保存領域または元の観測を確認できません。'
};
const message=e=>why[e?.code??e?.reason??e?.message]??'記録を確認できませんでした（'+String(e?.code??e?.reason??e?.message??'不明')+'）。';
async function pngFromCanvas(c){
 let src=c;const get=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(fail('preview-encode')),'image/png'));
 for(let i=0;i<6;i++){
  if(src.width<=PREVIEW_LIMITS.width&&src.height<=PREVIEW_LIMITS.height){const b=await get(src);if(b.size<=PREVIEW_LIMITS.bytes)return new Uint8Array(await b.arrayBuffer());}
  const dst=E('canvas'),ratio=Math.min(.75,PREVIEW_LIMITS.width/src.width,PREVIEW_LIMITS.height/src.height);dst.width=Math.max(1,Math.floor(src.width*ratio));dst.height=Math.max(1,Math.floor(src.height*ratio));const ctx=dst.getContext('2d');if(!ctx)throw fail('preview-encode');ctx.drawImage(src,0,0,dst.width,dst.height);src=dst;
 }
 throw fail('preview-size');
}
function downloadJson(data,name){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})),a=E('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
/** Screen-only pack verification: a foreign pack never gets a local revision
 * axis. Bind each old source/analysis against the verified current core. */
export async function inspectHistoricalV2Pack(pack,core){
 const accepted=await verifyHistoricalPackV2(pack);
 if(!core||core.compatibility?.mode==='archive-only')throw fail('unavailable');
 for(const m of accepted.pack.ring.manifests){
  const legacyRing={version:OLD_VERSION,manifests:[m.base],omitted:0},legacyPack=await createHistoricalMemoryPack(legacyRing);
  await previewHistoricalPack(legacyPack,{currentMeta:core.meta,currentAssets:core.assets,verifiedSourceOrder:core.meta.assetOrder,validateMetadata:validateProjectMetadata});
 }
 return accepted;
}
export function openHistoricalWorldV2Panel({loadVerifiedCore,readCoreSnapshot,readSidecarBinding,implementationToken,transformVersion,compile,renderPreview,enabled,onReturn}){
 const dialog=E('dialog');dialog.id='historicalV2Dialog';dialog.style.cssText='width:min(92vw,640px);max-height:90vh;overflow:auto;padding:18px;border:1px solid #99ac91;border-radius:18px;background:#f7f7ed;color:#334a3c;';
 const title=E('h2','世界の記憶 v2・読み取り専用'),done=E('button','現在の世界に戻る'),intro=E('p','保存済みの観測・変換規則・独立記録の版を照合して、当時の世界を記録する場所。原音や現在の地図、譜面は変更しません。旧記憶とは別です。'),status=E('p','確認中…'),list=E('div'),preview=E('section');
 done.type='button';done.onclick=()=>dialog.close();done.style.cssText='position:sticky;top:0;z-index:1;display:block;background:#f8f6e8;margin-bottom:8px;';
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const save=E('button','今の保存済み世界を記録する'),download=E('button','この端末のv2記憶パックを書き出す'),backLocal=E('button','この端末の記録に戻る'),importInput=E('input'),importLabel=E('label','別端末のv2記録を照合（読み取り専用）');
 save.type=download.type=backLocal.type='button';backLocal.hidden=true;importInput.type='file';importInput.accept='.json,application/json';importLabel.append(importInput);
 dialog.append(title,done,intro,status,save,download,importLabel,backLocal,list,preview);document.body.append(dialog);
 let store=null,local=null,busy=false,closed=false,previewUrl=null,sequence=0;
 const revoke=()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null};
 const canSave=()=>!closed&&!busy&&!!local&&(typeof enabled!=='function'||enabled());
 const buttons=()=>{save.disabled=!canSave();download.disabled=closed||busy||!local?.ring?.manifests.length;importInput.disabled=closed||busy;};
 const setBusy=b=>{busy=b;buttons()};
 const showStatus=s=>{if(!closed)status.textContent=s;};
 const core=async()=>{const c=await loadVerifiedCore();if(!c||c.compatibility?.mode==='archive-only')throw fail('unavailable');return c;};
 const context=async(historicalOrigin='local')=>{const c=await core();return {currentMeta:c.meta,currentAssets:c.assets,verifiedSourceOrder:c.meta.assetOrder,implementationToken,transformVersion,sidecarBinding:await readSidecarBinding(),historicalOrigin};};
 async function showManifest(m,{foreign=false}={}){
  if(closed)return;const seq=++sequence;revoke();preview.replaceChildren();
  const head=E('h3','記録 revision '+m.base.revision+' / 独立記録 '+(m.sidecarBinding.revision??'なし')+(foreign?'（外来・読み取り専用）':''));
  const detail=E('details');detail.append(E('summary','保存条件と署名'),E('pre',JSON.stringify({version:m.version,manifestToken:m.manifestToken,transformVersion:m.transformVersion,implementationToken:m.base.implementationToken,sidecarBinding:m.sidecarBinding,intentSignature:m.intentSignature,display:m.base.display,sources:m.base.sources},null,2)));
  preview.append(head,detail);
  const png=await verifiedHistoricalPreviewV2(m);if(closed||seq!==sequence)return;
  if(png.ok){previewUrl=URL.createObjectURL(new Blob([png.bytes],{type:'image/png'}));const image=E('img');image.alt='保存された当時の静止プレビュー';image.src=previewUrl;image.style.cssText='max-width:100%;height:auto;display:block';preview.append(E('p','保存時の静止画像'),image);}
  if(foreign){preview.append(E('p','外来記録に対して現在の世界から再構成することはありません。'));return;}
  let rebuilt;try{rebuilt=await reconstructHistoricalWorldV2(m,await context(),compile)}catch(e){rebuilt={ok:false,reason:e?.code??'unavailable'}}
  if(closed||seq!==sequence)return;
  if(!rebuilt.ok){preview.append(E('p',message(rebuilt)+' 保存された数値と静止画像のみ閲覧できます。'));return;}
  if(typeof renderPreview==='function'){const canvas=E('canvas');canvas.style.cssText='max-width:100%;display:block';preview.append(E('p','署名が一致した再構成'),canvas);try{await renderPreview(rebuilt,canvas)}catch(e){canvas.remove();preview.append(E('p',message(e)));}}
  else preview.append(E('p','保存署名と再構成は一致しました。'));
 }
 function renderList(ring,foreign=false){backLocal.hidden=!foreign;list.replaceChildren();list.append(E('p',`${foreign?'外来':'この端末'}の記録 ${ring.manifests.length}件 · 省略 ${ring.omitted.count}件${ring.omitted.throughRevision===null?'':'（revision '+ring.omitted.throughRevision+' / 独立記録 '+(ring.omitted.throughSidecarRevision??'なし')+' まで）'}`));for(const m of ring.manifests.slice().reverse()){const b=E('button',`revision ${m.base.revision} / 独立記録 ${m.sidecarBinding.revision??"なし"} · ${m.base.createdAt} · ${m.intentSignature.nodeCount}観測`);b.type='button';b.style.display='block';b.onclick=()=>showManifest(m,{foreign});list.append(b);}}
 backLocal.onclick=()=>{if(local&&!busy){sequence++;revoke();preview.replaceChildren();renderList(local.ring);showStatus('この端末の記録を表示しています。');}};
 save.onclick=async()=>{if(!canSave())return;setBusy(true);showStatus('保存済み観測と独立記録を照合中…');
  try{
   const c=await core(),binding=await readSidecarBinding(),snapshot={assets:c.assets,display:c.meta};const built=await compile(snapshot);
   if(!same(built.calibrationByDomain,c.meta.calibrationByDomain)||!same(built.shortCalibrationByScale,c.meta.shortCalibrationByScale))throw fail('reconstruction-calibration-drift');
   let m=await captureHistoricalWorldV2({meta:c.meta,assets:c.assets,verifiedSourceOrder:c.meta.assetOrder,implementationToken,transformVersion,sidecarBinding:binding,world:built.world});
   // Verify exact second pass before saving. A static preview is optional,
   // and failure to encode it does not create a false reconstructed scene.
   const p=await reconstructHistoricalWorldV2(m,{currentMeta:c.meta,currentAssets:c.assets,verifiedSourceOrder:c.meta.assetOrder,implementationToken,transformVersion,sidecarBinding:binding},compile);if(!p.ok)throw fail(p.reason);
   if(typeof renderPreview==='function')try{const cv=E('canvas');await renderPreview(p,cv);m=await attachHistoricalPreviewV2(m,await pngFromCanvas(cv));}catch{/* valid no-preview manifest */}
   if(closed)return;local=await store.append(m,{expectedGeneration:local.generation});if(closed)return;renderList(local.ring);showStatus(local.coreStatus==='current'?'記録しました。':'記録時の版を保存しましたが、その後に世界または独立記録が更新されました。');
  }catch(e){showStatus(message(e));}finally{setBusy(false);}
 };
 download.onclick=async()=>{if(busy||!local?.ring?.manifests.length)return;setBusy(true);try{const p=await createHistoricalPackV2(local.ring);if(!closed)downloadJson(p,'soundrium-world-memory-v2.json');showStatus('書き出しました。');}catch(e){showStatus(message(e));}finally{setBusy(false);}};
 importInput.onchange=async()=>{const file=importInput.files?.[0];if(!file||busy)return;setBusy(true);try{if(file.size>HISTORICAL_V2_LIMITS.packBytes)throw fail('pack-size');const p=parseHistoricalPackV2(await file.text()),checked=await inspectHistoricalV2Pack(p,await core());if(closed)return;revoke();preview.replaceChildren();renderList(checked.pack.ring,true);showStatus('署名とこの端末の録音・観測台帳を照合しました。外来記録は保存せず、読み取り専用で表示します。');}catch(e){showStatus(message(e));}finally{importInput.value='';setBusy(false);}};
 dialog.addEventListener('close',()=>{closed=true;sequence++;revoke();dialog.remove();onReturn?.();},{once:true});
 dialog.showModal();setBusy(true);
 (async()=>{try{store=createHistoricalV2Store({readCoreSnapshot,readSidecarBinding});local=await store.read();if(closed)return;renderList(local.ring);showStatus('保存領域を確認しました。');}catch(e){showStatus(message(e));}finally{setBusy(false);}})();
 return {dialog,close:()=>dialog.close()};
}
