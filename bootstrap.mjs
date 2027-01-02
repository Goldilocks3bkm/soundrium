// Independent start boundary: import/dependency/evaluation failures are
// visible even if app.mjs never reaches initProject or its own error handler.
export async function startSoundrium({load=()=>import('./app.mjs'),doc=document,report=error=>console.error('Soundrium startup unavailable',error)}={}){
 try{await load();return true;}
 catch(error){
  report(error);
  const status=doc.getElementById('statusText'),save=doc.getElementById('saveState'),fallback=doc.getElementById('fallback');
  if(status)status.textContent='起動に失敗しました。画面を再読み込みしてください。';
  if(save)save.textContent='保存領域の状態は未確認です。再試行前にブラウザのデータを消さないでください。';
  if(fallback){fallback.hidden=false;fallback.textContent='アプリの起動に失敗しました。保存済みの世界は初期化しないでください。';}
  // Partially installed handlers cannot be trusted before bootstrap concludes.
  const app=doc.getElementById('app');if(app)delete app.dataset.m14Loading;if(app)for(const el of app.querySelectorAll('button,input,select'))el.disabled=true;
  return false;
 }
}
if(typeof document!=='undefined')await startSoundrium();
