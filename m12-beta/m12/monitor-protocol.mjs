// Read-only same-origin instrument snapshots. Allowlist, bounded numeric
// observations; no PCM, source IDs, raw paths, credentials or commands.
export const MONITOR_VERSION='soundrium.m12.instrument.v1',MONITOR_STALE_MS=4500;
const F=Number.isFinite,I=Number.isSafeInteger,unit=x=>F(x)&&x>=0&&x<=1;
const num=(x,a=0,b=1e9)=>F(x)&&x>=a&&x<=b?x:null;
const str=(s,m=180)=>typeof s==='string'?s.slice(0,m):'';
const vec=(x,n,min=n)=>Array.isArray(x)&&x.length>=min&&x.length<=n&&x.every(unit)?[...x]:null;
const stateNames=['idle','preparing','prepared','starting','recording','stopping','draining','complete','interrupted','recovery-needed','held'];
const sceneNames=['none','previous','preview','finalizing','pending','confirmed'],presentationNames=['following','held','pressure','preparing','failed'];
export function instrumentSnapshot(input){
 const o=input?.observation,scale=[1,5,30].includes(o?.scaleSeconds)?o.scaleSeconds:null;
 const start=num(o?.startSeconds),end=num(o?.endSeconds);
 const observation=scale!==null&&start!==null&&end!==null&&end>start&&Math.abs(end-start-scale)<1e-6?
 {kind:o.kind==='native-D'?'native-D':o.kind==='conditional-D-macro'?'conditional-D-macro':'unknown',startSeconds:start,endSeconds:end,scaleSeconds:scale,
  spectrum:vec(o.spectrum,32),envelope:vec(o.envelope,scale*20),rmsDb:num(o.rmsDb,-500,100),centroid:num(o.centroid,0,1),recurrence:num(o.recurrence,0,1),rhythmPeriod:num(o.rhythmPeriod,.001,30)}:null;
 return {phase:stateNames.includes(input?.phase)?input.phase:'idle',epoch:I(input?.epoch)&&input.epoch>=0?input.epoch:0,
  receivedSeconds:num(input?.receivedSeconds),durableSeconds:num(input?.durableSeconds),worldSeconds:num(input?.worldSeconds),analysisSeconds:num(input?.analysisSeconds),presentationState:presentationNames.includes(input?.presentationState)?input.presentationState:'following',plannedSeconds:num(input?.plannedSeconds,1,7200),pendingSeconds:num(input?.pendingSeconds),
  rate:num(input?.rate,1000,192000),channels:num(input?.channels,1,8),sceneState:sceneNames.includes(input?.sceneState)?input.sceneState:'none',
  worldScale:[1,5,30].includes(input?.worldScale)?input.worldScale:null,worldOwners:num(input?.worldOwners),nearEdges:num(input?.nearEdges),renderer:input?.renderer==='webgl2'?'GPU':'CPU',
  progress:str(input?.progress),revision:typeof input?.revision==='string'&&/^[0-9a-f]{8,64}$/.test(input.revision)?input.revision.slice(0,12):null,committedRevision:typeof input?.committedRevision==='string'&&/^[0-9a-f]{8,64}$/.test(input.committedRevision)?input.committedRevision.slice(0,12):null,observation};
}
export function makeMonitorMessage(publisher,seq,state,at=Date.now()){
 if(typeof publisher!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(publisher)||!I(seq)||seq<1||!F(at))throw Error('invalid monitor publisher sequence');
 return {version:MONITOR_VERSION,kind:'snapshot',publisher,seq,at,state:instrumentSnapshot(state)};
}
export function createMonitorReceiver({now=()=>Date.now()}={}){
 let last=null,arrived=0,closed=false,history=[];
 function ingest(m){
  if(!m||m.version!==MONITOR_VERSION||typeof m.publisher!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(m.publisher))return false;
  if(m.kind==='closed'){if(last?.publisher===m.publisher){closed=true;return true;}return false;}
  if(m.kind!=='snapshot'||!I(m.seq)||m.seq<1||!F(m.at)||Math.abs(now()-m.at)>10_000||!m.state)return false;
  if(last&&m.publisher!==last.publisher&&!closed&&now()-arrived<MONITOR_STALE_MS)return false;
  if(last?.publisher===m.publisher&&m.seq<=last.seq)return false;
  const state=instrumentSnapshot(m.state);
  if(!last||last.publisher!==m.publisher||last.state.epoch!==state.epoch)history=[];
  last={version:MONITOR_VERSION,kind:'snapshot',publisher:m.publisher,seq:m.seq,at:m.at,state};arrived=now();closed=false;
  const p=history.at(-1);if(!p||arrived-p.at>=750||state.phase!==p.phase){history.push({at:arrived,phase:state.phase,received:state.receivedSeconds,durable:state.durableSeconds,world:state.worldSeconds,analysis:state.analysisSeconds});if(history.length>120)history.shift();}
  return true;
 }
 return {ingest,read:()=>({snapshot:last,state:!last?'waiting':closed?'closed':now()-arrived>MONITOR_STALE_MS?'stale':'connected',history:history.slice()})};
}
export function createMonitorPublisher(read,{env=globalThis,instrumentURL=null}={}){
 let bc=null,timer=null,seq=0,token=null;const publisher=env.crypto.randomUUID(),prefix='soundrium-m12-instrument:';
 function send(){if(bc)try{bc.postMessage(makeMonitorMessage(publisher,++seq,read()));}catch{}}
 function open(){
  if(typeof env.BroadcastChannel!=='function')return {ok:false,reason:'このブラウザは別ウィンドウの観測共有に対応していません。'};
  if(!token){try{token=env.sessionStorage.getItem('soundrium-m12-instrument-token');}catch{}if(!/^[a-zA-Z0-9_-]{1,80}$/.test(token??'')){token=env.crypto.randomUUID();try{env.sessionStorage.setItem('soundrium-m12-instrument-token',token);}catch{}}}
  const url=new URL(instrumentURL??'./m12-instrument.html',env.location.href);url.hash=token;
  const win=env.open(url.href,'soundrium-instrument-'+token,'popup,width=1160,height=720,resizable=yes,scrollbars=yes');
  if(!win)return {ok:false,reason:'ポップアップが許可されていません。録音画面を隠さず別ウィンドウを許可してください。'};
  if(!bc){bc=new env.BroadcastChannel(prefix+token);bc.onmessage=({data:m})=>{if(m?.version===MONITOR_VERSION&&m.kind==='hello')send();};timer=env.setInterval(send,1000);}
  send();return {ok:true};
 }
 function close(){if(bc){try{bc.postMessage({version:MONITOR_VERSION,kind:'closed',publisher});bc.close();}catch{}bc=null;}if(timer!==null)env.clearInterval(timer);timer=null;}
 return {open,close};
}
export function connectMonitor(token,receiver,{env=globalThis,onChange=()=>{}}={}){
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(token)||typeof env.BroadcastChannel!=='function')return null;
 const c=new env.BroadcastChannel('soundrium-m12-instrument:'+token);c.onmessage=({data:m})=>{if(receiver.ingest(m))onChange();};
 const hello=()=>c.postMessage({version:MONITOR_VERSION,kind:'hello'});hello();return {hello,close:()=>c.close()};
}
