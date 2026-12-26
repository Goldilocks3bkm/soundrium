import {createSceneryPack,verifySceneryPack,sceneryPackOverview,MAX_BYTES} from './scenery-pack.mjs';
export function mountSceneryPack(container,{getRows,currentSourceOrder,currentContext,onNotice=()=>{}}){
 const e=(tag,t)=>{const x=document.createElement(tag);if(t!==null)x.textContent=t;return x};
 const button=t=>{const b=e('button',t);b.type='button';return b};
 const root=e('section',null);root.className='info-card';const status=e('p','元音・世界・端末の景色のしおりを変更しません。');status.setAttribute('role','status');
 const save=button('景色のしおりJSONを保存'),show=button('JSONを表示'),load=button('別JSONを読む（閲覧のみ）'),file=e('input',null);file.type='file';file.accept='.json,application/json';file.hidden=true;
 const details=e('details',null),output=e('textarea',null),input=e('textarea',null),read=button('貼り付けたJSONを照合');output.readOnly=true;output.setAttribute('aria-label','景色のしおりJSON');input.setAttribute('aria-label','閲覧する景色のしおりJSON');for(const t of [output,input]){t.rows=4;t.style.cssText='display:block;width:100%;box-sizing:border-box;';}
 details.append(e('summary','ファイル保存できない場合・JSONテキスト'),show,output,input,read);
 const results=e('div',null);let busy=false,active=true,previewSerial=0;
 function controls(){for(const b of [save,show,load,read])b.disabled=busy}
 async function work(fn){if(busy||!root.isConnected)return;busy=true;controls();try{await fn()}catch(err){if(root.isConnected)status.textContent=err.message||'照合できませんでした。'}finally{busy=false;controls()}}
 const pack=()=>createSceneryPack(getRows());
 save.onclick=()=>void work(async()=>{const p=await pack();if(!root.isConnected)return;const url=URL.createObjectURL(new Blob([JSON.stringify(p)],{type:'application/json'})),a=e('a',null);a.href=url;a.download='Soundrium-scenery-bookmarks.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent=p.items.length+'件の景色のしおりJSONを書き出しました。ダウンロード先をご確認ください。';});
 show.onclick=()=>void work(async()=>{const p=await pack();if(!root.isConnected)return;output.value=JSON.stringify(p);status.textContent=p.items.length+'件を確認しました。表示したJSONを別途保存できます。'});
 load.onclick=()=>file.click();
 function clearPreview(message){++previewSerial;results.replaceChildren();if(active&&root.isConnected&&message)status.textContent=message;return previewSerial;}
 function previewText(loadText){const serial=clearPreview('景色のしおりJSONを照合しています…');return work(async()=>{try{const text=await loadText();if(!active||!root.isConnected||serial!==previewSerial)return;const p=await verifySceneryPack(text);if(!active||!root.isConnected||serial!==previewSerial)return;
  const list=sceneryPackOverview(p,{currentSourceOrder:currentSourceOrder(),currentContext:currentContext()});
  results.replaceChildren(e('b','照合済みの記録（閲覧のみ）'),e('p','現在の世界に追加・復元・移動はしていません。過去の見た目の再現を保証しません。'));
  for(const r of list){const d=e('details',null),s=e('summary',r.name+' · '+(r.binding==='demo'?'デモの視点':r.binding==='unattached'?'照合先の原音不足 '+r.missingCount:'原音参照あり'));d.append(s,e('p','保存日時：'+new Date(r.created).toISOString()+' ／ '+r.pose.sphereMode+' · '+r.pose.view+' ／ 尺度 '+r.context.scale+'ms'),e('p','位置：'+r.pose.position.map(v=>v.toFixed(3)).join(', ')+' ／ 画角 '+r.pose.fov+'°'),e('p','世界球 lon '+r.pose.controls.lon.toFixed(4)+' / lat '+r.pose.controls.lat.toFixed(4)+' / zoom '+r.pose.controls.zoom.toFixed(2)),e('p',r.presentationMatch?'表示条件の記録は一致しています（地形同一性は検証していません）。':'現在の表示条件とは異なります。'));results.append(d);}
  status.textContent=list.length+'件の内容とチェックサムを確認しました。保存領域は変更しません。';onNotice('景色のしおりを閲覧しました。');}catch(err){if(active&&root.isConnected&&serial===previewSerial){results.replaceChildren();status.textContent=err.message||'照合できませんでした。'}}});}
 input.maxLength=MAX_BYTES;input.oninput=()=>clearPreview('新しい入力です。照合してください。');
 read.onclick=()=>{const text=input.value;void previewText(()=>text)};file.onchange=()=>{const f=file.files?.[0];file.value='';if(!f)return;input.value='';void previewText(async()=>{if(f.size>MAX_BYTES)throw Error('景色のしおりパックは2MiB以下です。');try{return await f.text()}catch{throw Error('JSONを読み込めませんでした。')}});};
 root.append(e('b','景色のしおりを別JSONで残す'),e('p','別端末でも名前・視点・保存時の表示条件を閲覧できます。元の景色や音、世界の完全復元ではありません。'),save,load,file,details,status,results);container.append(root);return{destroy(){active=false;++previewSerial;root.remove()}};
}
