import {createRecoveryAdapter} from './recovery-capture-adapter.mjs';
import {createCaptureConfirmation} from './capture-confirmation.mjs';
const $=id=>document.getElementById(id);
let adapter=null,prepared=null,url=null;
const confirmation=createCaptureConfirmation();
function resetConfirmation(){confirmation.clear();$('confirmSeal').checked=$('confirmDiscard').checked=false;}
function consumeConfirmation(kind,checkbox){const ok=confirmation.consume(kind,adapter.state,$(checkbox).checked);resetConfirmation();return ok;}
const canCapture=()=>!!(window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&(window.AudioContext||window.webkitAudioContext)&&window.AudioWorkletNode);
function sync(){
 if(!adapter)return;
 const s=adapter.state,v=s.snapshot?.verified,open=s.snapshot?.m?.state==='open';
 if(confirmation.update(s))$('confirmSeal').checked=$('confirmDiscard').checked=false;
 const names={checking:'確認中',idle:'録音可能',preserved:'保全済み録音あり',blocked:'端末保存を確認できません',requesting:'マイク許可を確認中',recording:'録音中',stopping:'停止処理中',finishing:'確定処理中',error:'録音停止',cancelled:'中断'};
 $('status').textContent=(names[s.phase]??s.phase)+' ／ 完了済み保存 '+s.committedFrames+'フレーム ／ 保存待ち '+s.pendingBytes+'バイト';
 $('warning').textContent=s.issue??'';
 $('reload').disabled=s.busy||s.active;
 $('start').disabled=!s.ready||s.busy||s.active||!!s.snapshot||!$('optin').checked||!canCapture();
 $('stop').disabled=!s.active||s.phase!=='recording';
 $('interrupt').disabled=!s.active;
 $('recover').hidden=!s.snapshot||s.active;
 $('openDraft').hidden=!open;
 $('seal').disabled=!confirmation.allowed('seal',s,$('confirmSeal').checked);
 $('prepare').disabled=!v?.exportAllowed||s.busy||s.active;
 $('discard').disabled=!confirmation.allowed('discard',s,$('confirmDiscard').checked);
 $('details').textContent=v?('確定済み '+(v.committedFrames/v.sampleRate).toFixed(3)+'秒 ／ '+v.sampleRate+' Hz / '+v.channels+'ch ／ 元context frame '+v.firstContextFrame+'–'+v.endContextFrame+' ／ '+(v.unknownTail?'その後は未取得・長さ不明':'終了確認済み')+(v.knownGap?' ／ 未観測gap '+v.knownGap.contextStart+'–'+v.knownGap.contextEnd:'')):'';
 if(prepared?.manifest.epoch!==v?.epoch||prepared?.manifest.root!==v?.root)prepared=null;
 $('downloads').hidden=!prepared||s.busy;
}
function download(blob,name){
 if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();const current=url;
 setTimeout(()=>{if(url===current){URL.revokeObjectURL(url);url=null}},60000);
}
try{
 adapter=createRecoveryAdapter({onState:sync});
 $('reload').onclick=()=>{resetConfirmation();sync();return adapter.refresh()};
 $('optin').onchange=sync;
 $('confirmSeal').onchange=()=>{confirmation.bind('seal',adapter.state,$('confirmSeal').checked);sync()};
 $('confirmDiscard').onchange=()=>{confirmation.bind('discard',adapter.state,$('confirmDiscard').checked);sync()};
 $('start').onclick=()=>{if($('optin').checked)adapter.start({confirmed:true})};
 $('stop').onclick=()=>adapter.stop();$('interrupt').onclick=()=>adapter.interrupt();
 $('seal').onclick=()=>{const confirmed=consumeConfirmation('seal','confirmSeal');sync();return adapter.protectOpen({confirmed})};
 $('prepare').onclick=async()=>{resetConfirmation();sync();prepared=await adapter.exportSaved({confirmed:true});sync()};
 $('wav').onclick=()=>{if(prepared)download(prepared.file,'Soundrium-recovery-'+prepared.manifest.epoch+'.wav')};
 $('manifest').onclick=()=>{if(prepared)download(new Blob([JSON.stringify(prepared.manifest,null,2)],{type:'application/json'}),'Soundrium-recovery-'+prepared.manifest.epoch+'.json')};
 $('discard').onclick=async()=>{const confirmed=consumeConfirmation('discard','confirmDiscard');sync();if(await adapter.discard({confirmed})){prepared=null;sync()}};
 window.addEventListener('pagehide',()=>adapter.dispose(),{once:true});
 void adapter.refresh();
}catch(e){$('warning').textContent=e.message;$('status').textContent='端末内の保存を利用できません。通常のWAV追加へ戻ってください。';$('reload').disabled=true}
