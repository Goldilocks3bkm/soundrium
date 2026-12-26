import {CAPTURE_CONSTRAINTS,captureTrackSettings} from './source-provenance.mjs';
import {makeCapturedWav,CAPTURE_MAX_SECONDS,CAPTURE_MAX_BYTES} from './capture-wav.mjs';
// Inject browser dependencies only for tests. No call happens until start().
export function createLocalCapture({onState=()=>{},onResult=()=>{},onChunk=()=>{},onAvailability=()=>{},env=globalThis,closeTimeoutMs=8000,workletURL=new URL('./capture-worklet.mjs',import.meta.url)}={}){
 const doc=env.document,nav=env.navigator;
 let generation=0,session=null,disposed=false,phase='idle',closing=null,closeIssue=null;
 const notify=(status,more={})=>{phase=status;onState({status,...more})};
 const stopTracks=stream=>{for(const t of stream?.getTracks?.()??[])try{t.stop()}catch{}};
 const current=s=>!!s&&session===s&&!s.closed;
 function close(s){
  if(!s||s.closed)return;
  s.closed=true;clearTimeout(s.timer);
  for(const f of s.off)try{f()}catch{}
  try{s.node?.port.close()}catch{}try{s.node?.disconnect()}catch{}try{s.source?.disconnect()}catch{}try{s.gain?.disconnect()}catch{}
  stopTracks(s.stream);
  if(session===s)session=null;
  // A second recording must not start while Chrome/Safari is releasing
  // the previous AudioContext. Tracks are stopped synchronously first.
  if(s.ctx&&s.ctx.state!=='closed'){
   const token={};closing=token;closeIssue=null;
   const tell=()=>{try{onAvailability()}catch{}};
   const settled=()=>{if(closing!==token||s.ctx.state!=='closed')return false;clearTimeout(token.timer);s.ctx.removeEventListener?.('statechange',settled);closing=null;closeIssue=null;tell();return true;};
   const stalled=()=>{if(!settled()&&closing===token){closeIssue='前の録音機能の終了を確認できません。録音を保存してからページを開き直すか、WAV追加を利用してください。';tell();}};
   s.ctx.addEventListener?.('statechange',settled);
   token.timer=setTimeout(stalled,closeTimeoutMs);
   let end;try{end=Promise.resolve(s.ctx.close())}catch(e){end=Promise.reject(e)}
   // A rejected close does not establish that the browser released the context.
   end.then(()=>{if(!settled())stalled();},stalled);
  }
 }
 function abort(s,reason,status='error'){
  if(!current(s))return;
  close(s);s.chunks.length=0;notify(status,{error:reason});
 }
 // A browser-side interruption is not a worklet terminal receipt. The
 // already received, structurally checked and finite prefix can still be
 // exported exactly. Never manufacture a v1 doneReceivedAt or resume capture.
 function interrupted(s,interruption,reason,status='error'){
  if(!current(s))return;
  if(!['recording','stopping'].includes(phase)||!s.frames){
   abort(s,reason+' 音なしの終了です。',status);return;
  }
  completePrefix(s,{sampleRate:s.ctx.sampleRate,channels:s.channels,frames:s.frames,
   firstContextFrame:s.firstContextFrame,endContextFrame:s.contextEnd,
   reason:'interrupted',interruption},false);
 }
 const timeout=(s,ms,message,cause=null)=>{clearTimeout(s.timer);s.timer=setTimeout(()=>cause?interrupted(s,cause,message):abort(s,message),ms)};
 function listen(s,t,event,fn){t.addEventListener(event,fn);s.off.push(()=>t.removeEventListener(event,fn));}
 function trackInterrupted(s){
  if(s.track?.muted===true){interrupted(s,'track-muted','マイクが中断されました。');return true;}
  if(s.track?.readyState==='ended'){interrupted(s,'track-ended','マイクが切断されました。');return true;}
  return false;
 }
 function visibilityInterrupted(s){
  if(doc?.hidden){interrupted(s,'visibility-hidden','画面を離れたため録音を停止しました。','cancelled');return true;}return false;
 }
 function completePrefix(s,m,terminalVerified){
  if(!current(s))return;
  try {
   const blob=makeCapturedWav({sampleRate:m.sampleRate,channels:m.channels,frames:s.frames,chunks:s.chunks,maxBytes:s.maxBytes});
   const previewClockVerified=terminalVerified&&m.reason!=='interrupted'&&s.previewFirstContextFrame!=null&&s.previewFirstContextFrame===m.firstContextFrame;
   const metadata={version:'soundrium.local-capture.v1',sampleRate:m.sampleRate,channels:m.channels,frames:s.frames,duration:s.frames/m.sampleRate,settings:s.settings,reason:m.reason,interruption:m.interruption??null,
     firstContextFrame:m.firstContextFrame,endContextFrame:m.endContextFrame,firstChunkReceivedAt:s.firstChunkReceivedAt,doneReceivedAt:terminalVerified?Date.now():null,terminalVerified,basis:'Web Audio context PCM; not hardware unprocessed or SPL-calibrated'};
   const filename='Soundrium-recording-'+new Date().toISOString().replace(/[:.]/g,'-')+'.wav';
   metadata.filename=filename;const file=typeof env.File==='function'?new env.File([blob],filename,{type:'audio/wav'}):blob;
   close(s);s.chunks.length=0;
   // The UI can fail independently of PCM delivery. Closing occurs first so
   // late messages cannot add bytes or publish a second result.
   try{notify('ready',{metadata,previewClockVerified})}finally{onResult({file,metadata});}
  } catch(e){if(current(s))abort(s,e.message);else if(phase!=='ready')notify('error',{error:e.message});}
 }
 function finish(s,m){
  if(!current(s)||!['recording','stopping'].includes(phase))return;
  if(visibilityInterrupted(s)||trackInterrupted(s))return;
  if(!Number.isSafeInteger(m.firstContextFrame)||m.firstContextFrame<0||!Number.isSafeInteger(m.endContextFrame)||m.endContextFrame-m.firstContextFrame!==s.frames||m.firstContextFrame!==s.firstContextFrame||m.endContextFrame!==s.contextEnd||!Number.isSafeInteger(s.firstChunkReceivedAt)||m.frames!==s.frames||m.channels!==s.channels||m.sampleRate!==s.ctx.sampleRate||!['stopped','limit','interrupted'].includes(m.reason)||m.reason==='interrupted'&&!['frame-gap','channel-change','input-lost','invalid-sample'].includes(m.interruption)||m.reason!=='interrupted'&&m.interruption!=null||m.reason==='stopped'&&phase!=='stopping'||m.reason==='limit'&&m.frames!==Math.min(Math.floor(s.maxSeconds*s.ctx.sampleRate),Math.floor((s.maxBytes-56)/(4*m.channels)))){
   interrupted(s,'invalid-done','録音の終了確認が一致しません。');return;
  }
  completePrefix(s,m,true);
 }
 function receive(s,m){
  if(!current(s)||!['recording','stopping'].includes(phase))return;
  if(visibilityInterrupted(s)||trackInterrupted(s))return;
  if(m?.type==='error'){interrupted(s,'worklet-error',m.reason||'録音処理が止まりました。');return;}
  if(m?.type==='done'){finish(s,m);return;}
  if(m?.type!=='chunk'||m.start!==s.frames||!Number.isSafeInteger(m.frames)||m.frames<1||m.frames>4096||
    ![1,2].includes(m.channels)||s.channels&&m.channels!==s.channels||!(m.bytes instanceof ArrayBuffer)||
    m.bytes.byteLength!==4*m.frames*m.channels||
    !Number.isSafeInteger(m.firstContextFrame)||m.firstContextFrame<0||!Number.isSafeInteger(m.contextStart)||!Number.isSafeInteger(m.contextEnd)||m.contextStart!==m.firstContextFrame+m.start||m.contextEnd!==m.contextStart+m.frames||
    s.frames>0&&(m.firstContextFrame!==s.firstContextFrame||m.contextStart!==s.contextEnd)||
    s.frames+m.frames>Math.floor(s.maxSeconds*s.ctx.sampleRate)||
    (s.frames+m.frames)*4*m.channels+56>s.maxBytes){interrupted(s,'invalid-chunk','録音ブロックの順序・容量が不正です。');return;}
  // Verify samples before admitting the block, not only when packaging it.
  // The worklet normally emits finite Float32 PCM; reject the entire bad block.
  const dv=new DataView(m.bytes);for(let i=0;i<m.bytes.byteLength;i+=4)if(!Number.isFinite(dv.getFloat32(i,true))){interrupted(s,'invalid-sample','不正なサンプルが見つかりました。');return;}
  if(s.frames===0){s.firstChunkReceivedAt=Date.now();s.firstContextFrame=m.firstContextFrame;}s.contextEnd=m.contextEnd;s.channels=m.channels;s.frames+=m.frames;s.chunks.push(m.bytes);
  // Independent preview failure must never abort or mutate the raw capture.
  try{
   // The optional preview evidence never changes PCM admission. Only use clock
   // evidence if the worklet first-frame field is present and invariant.
   if(m.start===0&&Number.isSafeInteger(m.firstContextFrame)&&m.firstContextFrame>=0)s.previewFirstContextFrame=m.firstContextFrame;
   else if(m.firstContextFrame!==s.previewFirstContextFrame)s.previewFirstContextFrame=null;
   onChunk({start:m.start,frames:m.frames,channels:m.channels,sampleRate:s.ctx.sampleRate,bytes:m.bytes.slice(0)});
  }catch{}
  if(phase==='recording'){timeout(s,1800,'録音入力が停止しました。','input-timeout');notify('recording',{frames:s.frames,duration:s.frames/s.ctx.sampleRate,channels:s.channels})}
 }
 async function start({maxSeconds=CAPTURE_MAX_SECONDS,maxBytes=CAPTURE_MAX_BYTES}={}){
  if(disposed||session||closing)return false;
  if(!env.isSecureContext||doc?.hidden||nav?.userActivation?.isActive===false||!nav?.mediaDevices?.getUserMedia||
    !(env.AudioContext||env.webkitAudioContext)||!env.AudioWorkletNode){
   notify('error',{error:'Safariの安全なページを開き、録音ボタンから開始してください。WAV追加も利用できます。'});return false;
  }
  if(!Number.isFinite(maxSeconds)||maxSeconds<=0||maxSeconds>CAPTURE_MAX_SECONDS||!Number.isSafeInteger(maxBytes)||maxBytes<60||maxBytes>CAPTURE_MAX_BYTES){
   notify('error',{error:'録音できる容量を確認してください。'});return false;
  }
  const s={id:++generation,ctx:null,stream:null,track:null,node:null,source:null,gain:null,chunks:[],frames:0,channels:0,off:[],closed:false,maxSeconds,maxBytes,timer:null};
  session=s;
  try{notify('requesting');
   listen(s,doc,'visibilitychange',()=>visibilityInterrupted(s));
   listen(s,env,'pagehide',()=>interrupted(s,'pagehide','ページを離れたため録音を停止しました。','cancelled'));
   listen(s,env,'blur',()=>{if(['recording','stopping'].includes(phase))interrupted(s,'window-blur','画面の操作を離れたため録音を停止しました。','cancelled')});
   s.ctx=new (env.AudioContext||env.webkitAudioContext)();
   // Both calls happen in the explicit user gesture stack, before awaiting.
   const resume=Promise.resolve(s.ctx.resume());resume.catch(()=>{});
   const capture=nav.mediaDevices.getUserMedia({video:false,audio:structuredClone(CAPTURE_CONSTRAINTS)});
   timeout(s,30000,'録音の許可を確認できませんでした。');
   const stream=await capture;
   if(!current(s)){stopTracks(stream);return false;}s.stream=stream;if(doc?.hidden){interrupted(s,'visibility-hidden','画面を離れたため録音を停止しました。','cancelled');return false;}
   const tracks=stream.getAudioTracks();
   if(tracks.length!==1||tracks[0].muted||tracks[0].readyState!=='live'){abort(s,'マイク入力を確認できません。');return false;}
   const track=tracks[0];s.track=track;const settings=track.getSettings?.()??{};
   s.settings=captureTrackSettings(settings);
   listen(s,track,'ended',()=>interrupted(s,'track-ended','マイクが切断されました。'));
   listen(s,track,'mute',()=>interrupted(s,'track-muted','マイクが中断されました。'));
   await resume;if(!current(s))return false;if(doc?.hidden){interrupted(s,'visibility-hidden','画面を離れたため録音を停止しました。','cancelled');return false;}
   if(!s.ctx.audioWorklet||s.ctx.state!=='running')throw Error('録音処理を開始できません。');
   await s.ctx.audioWorklet.addModule(workletURL);if(!current(s))return false;if(doc?.hidden){interrupted(s,'visibility-hidden','画面を離れたため録音を停止しました。','cancelled');return false;}if(s.ctx.state!=='running'||track.muted||track.readyState!=='live')throw Error('マイク入力を確認できません。');
   s.node=new env.AudioWorkletNode(s.ctx,'soundrium-local-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCountMode:'max',channelInterpretation:'discrete',processorOptions:{maxSeconds,maxBytes}});
   s.node.port.onmessage=e=>{try{receive(s,e.data)}catch(err){interrupted(s,'receiver-error','録音の受信処理が停止しました。')}};listen(s,s.node,'processorerror',()=>interrupted(s,'processor-error','録音処理が停止しました。'));
   listen(s,s.ctx,'statechange',()=>{if(current(s)&&s.ctx.state!=='running')interrupted(s,'context-interrupted','録音処理が中断しました。')});
   s.source=s.ctx.createMediaStreamSource(stream);s.gain=s.ctx.createGain();s.gain.gain.value=0;
   // Silent pull graph; no input ever copied to an output.
   // Connect the input before the output makes the worklet pullable.
   s.source.connect(s.node);s.node.connect(s.gain);notify('recording',{frames:0,duration:0});
   s.gain.connect(s.ctx.destination);timeout(s,3500,'録音データが届きません。','input-timeout');return true;
  }catch(e){abort(s,e?.name==='NotAllowedError'?'マイクの許可がありません。WAV追加も利用できます。':e.message||'マイクを開始できません。');return false;}
 }
 function stop(){
  const s=session;if(!current(s))return false;
  if(phase==='requesting'){abort(s,'録音を取り消しました。','cancelled');return false;}
  if(phase!=='recording'||trackInterrupted(s))return false;
  try{notify('stopping');timeout(s,750,'録音の終了を確認できません。','stop-timeout');s.node.port.postMessage({type:'stop'});return true;}catch(err){interrupted(s,'stop-error','録音の終了操作に失敗しました。');return false;}
 }
 function cancel(){if(session)abort(session,'録音を取り消しました。','cancelled');}
 function dispose(){cancel();disposed=true;}
 function getPreviewClock(){
  const s=session;
  if(!s||!current(s)||phase!=='recording'||s.previewFirstContextFrame==null||s.ctx.state!=='running'||s.track?.muted||s.track?.readyState!=='live')return null;
  const rate=s.ctx.sampleRate,currentContextFrame=Math.ceil(s.ctx.currentTime*rate);
  return {rate,firstContextFrame:s.previewFirstContextFrame,currentContextFrame,receivedFrames:s.frames,limit:Math.floor(Math.min(s.maxSeconds*rate,(s.maxBytes-56)/(4*s.channels))/rate)};
 }
 return {start,stop,cancel,dispose,getPreviewClock,get canStart(){return !disposed&&!session&&!closing;},get closeIssue(){return closeIssue;},get status(){return phase;}};
}
