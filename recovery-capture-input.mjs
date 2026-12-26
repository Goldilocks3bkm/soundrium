import {CAPTURE_CONSTRAINTS,captureTrackSettings} from './source-provenance.mjs';
import {MAX_SECONDS as CAPTURE_MAX_SECONDS,MAX_BYTES as CAPTURE_MAX_BYTES} from './capture-journal.mjs';
// Inject browser dependencies only for tests. No call happens until start().
export function createRecoveryCaptureInput({onState=()=>{},onLeaf=()=>{},onDone=()=>{},onAbort=()=>{},env=globalThis,workletURL=new URL('./recovery-capture-worklet.mjs',import.meta.url)}={}){
 const doc=env.document,nav=env.navigator;
 let generation=0,session=null,disposed=false,phase='idle';
 const notify=(status,more={})=>{phase=status;onState({status,...more})};
 const stopTracks=stream=>{for(const t of stream?.getTracks?.()??[])try{t.stop()}catch{}};
 const current=s=>session===s&&!s.closed;
 function close(s){
  if(!s||s.closed)return;
  s.closed=true;clearTimeout(s.timer);
  for(const f of s.off)try{f()}catch{}
  try{s.node?.port.close()}catch{}try{s.node?.disconnect()}catch{}try{s.source?.disconnect()}catch{}try{s.gain?.disconnect()}catch{}
  stopTracks(s.stream);try{Promise.resolve(s.ctx?.close()).catch(()=>{})}catch{}
  if(session===s)session=null;
 }
 function abort(s,reason,status='error'){
  if(!current(s))return;
  close(s);notify(status,{error:reason});onAbort({reason,status});
 }
 const timeout=(s,ms,message)=>{clearTimeout(s.timer);s.timer=setTimeout(()=>abort(s,message),ms)};
 function listen(s,t,event,fn){t.addEventListener(event,fn);s.off.push(()=>t.removeEventListener(event,fn));}
 // A track property may change before its queued lifecycle event arrives.
 // Reject only known mute/ended state. No frame-exact backdating; previously
 // committed leaves remain as-is, and the unconfirmed tail is unknown.
 function trackInterrupted(s){
  if(s.track?.muted===true){abort(s,'マイクが中断されました。');return true;}
  if(s.track?.readyState==='ended'){abort(s,'マイクが切断されました。');return true;}
  return false;
 }
 function finish(s,m){
  if(!current(s)||!['recording','stopping'].includes(phase))return;
  if(doc?.hidden){abort(s,'画面を離れたため録音を停止しました。','cancelled');return;}
  if(trackInterrupted(s))return;
  if(!Number.isSafeInteger(m.firstContextFrame)||m.firstContextFrame<0||!Number.isSafeInteger(m.endContextFrame)||m.endContextFrame-m.firstContextFrame!==s.frames||!Number.isSafeInteger(s.firstChunkReceivedAt)||m.frames!==s.frames||m.channels!==s.channels||m.sampleRate!==s.ctx.sampleRate||!['stopped','limit'].includes(m.reason)||m.reason==='stopped'&&phase!=='stopping'||m.reason==='limit'&&m.frames!==Math.min(Math.floor(s.maxSeconds*s.ctx.sampleRate),Math.floor((s.maxBytes-56)/(4*m.channels)))){
   abort(s,'録音の終了確認が一致しません。');return;
  }
  try {
   if(s.firstContextFrame!==m.firstContextFrame||s.contextEnd!==m.endContextFrame)throw Error('録音の元支持が一致しません。');
   if(s.partial){onLeaf({...s.partial,terminal:true,terminalEvidence:'explicit-worklet-finish'});s.partial=null;if(!current(s))return;}
   const metadata={version:'soundrium.local-capture.v1',sampleRate:m.sampleRate,channels:m.channels,frames:s.frames,duration:s.frames/m.sampleRate,settings:s.settings,reason:m.reason,
     firstContextFrame:m.firstContextFrame,endContextFrame:m.endContextFrame,firstChunkReceivedAt:s.firstChunkReceivedAt,doneReceivedAt:Date.now(),basis:'Web Audio context PCM; not hardware unprocessed or SPL-calibrated'};
   close(s);notify('finishing',{metadata});onDone(metadata);
  } catch(e){if(current(s))abort(s,e.message);else notify('error',{error:e.message});}
 }
 function receive(s,m){
  if(!current(s)||!['recording','stopping'].includes(phase))return;
  if(doc?.hidden){abort(s,'画面を離れたため録音を停止しました。','cancelled');return;}
  if(trackInterrupted(s))return;
  if(m?.type==='error'){abort(s,m.reason||'録音処理が止まりました。');return;}
  if(m?.type==='done'){finish(s,m);return;}
  if(m?.type!=='chunk'||s.partial||m.seq!==s.nextSeq||m.sampleRate!==s.ctx.sampleRate||!Number.isSafeInteger(m.contextStart)||m.contextStart<0||m.contextEnd!==m.contextStart+m.frames||(s.contextEnd!==null&&m.contextStart!==s.contextEnd)||m.start!==s.frames||!Number.isSafeInteger(m.frames)||m.frames<1||m.frames>4096||
    ![1,2].includes(m.channels)||s.channels&&m.channels!==s.channels||!(m.bytes instanceof ArrayBuffer)||
    m.bytes.byteLength!==4*m.frames*m.channels||s.frames+m.frames>Math.floor(s.maxSeconds*s.ctx.sampleRate)||
    (s.frames+m.frames)*4*m.channels+56>s.maxBytes){abort(s,'録音ブロックの順序・容量が不正です。');return;}
  if(s.frames===0){s.firstChunkReceivedAt=Date.now();s.firstContextFrame=m.contextStart} s.channels=m.channels;s.frames+=m.frames;s.nextSeq++;s.contextEnd=m.contextEnd;
  const leaf={seq:m.seq,startFrame:m.start,frames:m.frames,contextStart:m.contextStart,contextEnd:m.contextEnd,channels:m.channels,sampleRate:m.sampleRate,bytes:m.bytes,terminal:false,settings:s.settings,firstChunkReceivedAt:s.firstChunkReceivedAt,maxSeconds:s.maxSeconds,maxBytes:s.maxBytes};
  if(m.frames===4096)onLeaf(leaf);else s.partial=leaf;
  if(!current(s))return;
  if(phase==='recording'){timeout(s,1800,'録音入力が停止しました。');notify('recording',{frames:s.frames,duration:s.frames/s.ctx.sampleRate,channels:s.channels})}
 }
 async function start({maxSeconds=CAPTURE_MAX_SECONDS,maxBytes=CAPTURE_MAX_BYTES}={}){
  if(disposed||session)return false;
  if(!env.isSecureContext||doc?.hidden||nav?.userActivation?.isActive===false||!nav?.mediaDevices?.getUserMedia||
    !(env.AudioContext||env.webkitAudioContext)||!env.AudioWorkletNode){
   notify('error',{error:'Safariの安全なページを開き、録音ボタンから開始してください。WAV追加も利用できます。'});return false;
  }
  if(!Number.isFinite(maxSeconds)||maxSeconds<=0||maxSeconds>CAPTURE_MAX_SECONDS||!Number.isSafeInteger(maxBytes)||maxBytes<60||maxBytes>CAPTURE_MAX_BYTES){
   notify('error',{error:'録音できる容量を確認してください。'});return false;
  }
  const s={id:++generation,ctx:null,stream:null,track:null,node:null,source:null,gain:null,partial:null,firstContextFrame:null,contextEnd:null,nextSeq:0,frames:0,channels:0,off:[],closed:false,maxSeconds,maxBytes,timer:null};
  session=s;
  try{notify('requesting');
   listen(s,doc,'visibilitychange',()=>{if(doc.hidden)abort(s,'画面が閉じられたので録音を停止しました。','cancelled')});
   listen(s,env,'pagehide',()=>abort(s,'ページが閉じられたので録音を停止しました。','cancelled'));
   listen(s,env,'blur',()=>{if(['recording','stopping'].includes(phase))abort(s,'画面の操作を離れたため録音を停止しました。','cancelled')});
   s.ctx=new (env.AudioContext||env.webkitAudioContext)();
   // Both calls happen in the explicit user gesture stack, before awaiting.
   const resume=Promise.resolve(s.ctx.resume());resume.catch(()=>{});
   const capture=nav.mediaDevices.getUserMedia({video:false,audio:structuredClone(CAPTURE_CONSTRAINTS)});
   timeout(s,30000,'録音の許可を確認できませんでした。');
   const stream=await capture;
   if(!current(s)){stopTracks(stream);return false;}s.stream=stream;if(doc?.hidden){abort(s,'画面を離れたため録音を停止しました。','cancelled');return false;}
   const tracks=stream.getAudioTracks();
   if(tracks.length!==1||tracks[0].muted||tracks[0].readyState!=='live'){abort(s,'マイク入力を確認できません。');return false;}
   const track=tracks[0];s.track=track;const settings=track.getSettings?.()??{};
   s.settings=captureTrackSettings(settings);
   listen(s,track,'ended',()=>abort(s,'マイクが切断されました。'));
   listen(s,track,'mute',()=>abort(s,'マイクが中断されました。'));
   await resume;if(!current(s))return false;if(doc?.hidden){abort(s,'画面を離れたため録音を停止しました。','cancelled');return false;}
   if(!s.ctx.audioWorklet||s.ctx.state!=='running')throw Error('録音処理を開始できません。');
   await s.ctx.audioWorklet.addModule(workletURL);if(!current(s))return false;if(doc?.hidden){abort(s,'画面を離れたため録音を停止しました。','cancelled');return false;}if(s.ctx.state!=='running'||track.muted||track.readyState!=='live')throw Error('マイク入力を確認できません。');
   s.node=new env.AudioWorkletNode(s.ctx,'soundrium-recovery-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCountMode:'max',channelInterpretation:'discrete',processorOptions:{maxSeconds,maxBytes}});
   s.node.port.onmessage=e=>{try{receive(s,e.data)}catch(err){abort(s,'録音画面の更新に失敗したため録音を停止しました。')}};listen(s,s.node,'processorerror',()=>abort(s,'録音処理が停止しました。'));
   listen(s,s.ctx,'statechange',()=>{if(current(s)&&s.ctx.state!=='running')abort(s,'録音処理が中断しました。')});
   s.source=s.ctx.createMediaStreamSource(stream);s.gain=s.ctx.createGain();s.gain.gain.value=0;
   // Silent pull graph; no input ever copied to an output.
   s.node.connect(s.gain);s.gain.connect(s.ctx.destination);notify('recording',{frames:0,duration:0});
   s.source.connect(s.node);timeout(s,3500,'録音データが届きません。');return true;
  }catch(e){abort(s,e?.name==='NotAllowedError'?'マイクの許可がありません。WAV追加も利用できます。':e.message||'マイクを開始できません。');return false;}
 }
 function stop(){
  const s=session;if(!current(s))return false;
  if(phase==='requesting'){abort(s,'録音を取り消しました。','cancelled');return false;}
  if(phase!=='recording'||trackInterrupted(s))return false;
  try{notify('stopping');timeout(s,750,'録音の終了を確認できないため停止しました。');s.node.port.postMessage({type:'stop'});return true;}catch(err){abort(s,'録音の終了操作に失敗したため停止しました。');return false;}
 }
 function cancel(){if(session)abort(session,'録音を取り消しました。','cancelled');}
 function dispose(){cancel();disposed=true;}
 return {start,stop,cancel,dispose,get status(){return phase;}};
}
