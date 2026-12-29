import {connectMonitor,createMonitorReceiver} from './monitor-protocol.mjs';
const $=id=>document.getElementById(id),receiver=createMonitorReceiver(),F=Number.isFinite,C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const phase={idle:'待機',preparing:'録音準備',prepared:'開始待ち',starting:'入力確認',recording:'録音中',stopping:'停止確認中',draining:'原音保全中',complete:'原音保全完了',interrupted:'中断・末尾未確認','recovery-needed':'照合が必要',held:'保留'};
const presentation={following:'自動追随',held:'VA表示保留',pressure:'録音優先・切替保留',preparing:'新しい景色を準備中',failed:'切替保留'};
const scenes={none:'未観測',previous:'以前の確定世界',preview:'録音中の暫定景色',finalizing:'最後の暫定景色・最終照合中',pending:'最後の暫定景色・確定保留',confirmed:'現在録音の確定観測'};
function format(n){if(!F(n))return '—';const whole=Math.floor(n),m=Math.floor(whole/60),s=whole%60,decimal=Math.floor((n-whole)*10+.0001);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+decimal;}
const seconds=n=>F(n)?n.toFixed(1)+' s':'—';
function set(id,v){$(id).textContent=v??'—';}
function meter(id,n,total){$(id).style.width=F(n)&&F(total)&&total>0?C(n/total)*100+'%':'0%';}
function surface(id){const el=$(id),r=el.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));if(el.width!==w)el.width=w;if(el.height!==h)el.height=h;const ctx=el.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w/d,h/d);return {ctx,W:w/d,H:h/d};}
function grid(ctx,W,H){ctx.strokeStyle='#e2e7d9';ctx.lineWidth=1;for(let i=1;i<5;i++){ctx.beginPath();ctx.moveTo(10,H*i/5);ctx.lineTo(W-10,H*i/5);ctx.stroke();}}
function chart(history){
 const {ctx,W,H}=surface('timeline');grid(ctx,W,H);if(!history.length)return;
 const end=history.at(-1).at,start=Math.min(history[0].at,end-1000),span=Math.max(1000,end-start),max=Math.max(1,...history.flatMap(h=>[h.received??0,h.durable??0,h.world??0,h.analysis??0]));
 const series=[['received','#779aaa'],['durable','#658e75'],['world','#c29b63'],['analysis','#a18eb7']];
 for(const [k,color] of series){ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.beginPath();let begun=false;for(const h of history){if(!F(h[k])){begun=false;continue;}const x=12+(W-24)*(h.at-start)/span,y=H-18-(H-35)*h[k]/max;if(!begun){ctx.moveTo(x,y);begun=true;}else ctx.lineTo(x,y);}ctx.stroke();}
 ctx.fillStyle='#758574';ctx.font='11px system-ui';ctx.fillText('0 秒',8,H-5);ctx.textAlign='right';ctx.fillText('現在 '+max.toFixed(1)+' 秒',W-9,14);ctx.textAlign='left';
}
function bars(id,values,kind){
 const {ctx,W,H}=surface(id);grid(ctx,W,H);if(!Array.isArray(values)||!values.length){ctx.font='13px system-ui';ctx.fillStyle='#758574';ctx.textAlign='center';ctx.fillText('観測なし',W/2,H/2);return;}
 const count=Math.min(values.length,80),step=(W-18)/count;
 for(let j=0;j<count;j++){const a=Math.floor(j*values.length/count),b=Math.floor((j+1)*values.length/count),v=values.slice(a,b).reduce((n,x)=>n+x,0)/Math.max(1,b-a),scaled=kind==='spectrum'?Math.sqrt(C(v)):C(v),height=Math.max(1,(H-20)*scaled);ctx.fillStyle=kind==='spectrum'?`hsl(${165+j/count*55} 27% ${46+12*j/count}%)`:'#759878';ctx.fillRect(9+j*step,H-10-height,Math.max(1,step-1),height);}
}
function render(){
 const r=receiver.read(),s=r.snapshot?.state;const name={waiting:'接続待ち',connected:'接続中',stale:'通信が途絶えています',closed:'録音室を閉じました'}[r.state];set('linkState',name);$('linkState').dataset.state=r.state;
 if(!s){set('lastUpdate','録音室で計器を開いてください。');chart([]);bars('spectrum',null,'spectrum');bars('envelope',null,'envelope');return;}
 set('lastUpdate',r.state==='connected'?'最終受信 '+new Date(r.snapshot.at).toLocaleTimeString('ja-JP')+' ／ 読み取り専用':'最後に受信した値を保持しています。新しい音としては扱いません。');
 const p=s.plannedSeconds;for(const [id,v] of [['received',s.receivedSeconds],['durable',s.durableSeconds],['world',s.worldSeconds]]){set(id,format(v));meter(id+'Meter',v,p);}
 set('worldKind',scenes[s.sceneState]+' ／ '+presentation[s.presentationState]);set('analysis',format(s.analysisSeconds));set('committedRevision',s.committedRevision??'確定版なし');set('pending',seconds(s.pendingSeconds));set('lag',F(s.durableSeconds)&&F(s.worldSeconds)?seconds(Math.max(0,s.durableSeconds-s.worldSeconds)):'—');
 set('stage',phase[s.phase]);set('progress',s.progress||'観測値を待っています。');set('format',F(s.rate)?s.rate+' Hz / '+(s.channels??'?')+' ch':'—');set('planned',format(p));set('scale',s.worldScale&&s.sceneState!=='none'?s.worldScale+'秒 / '+s.worldOwners:'—');set('edges',s.nearEdges===null?'—':Math.round(s.nearEdges).toLocaleString('ja-JP'));set('revision',s.revision??'表示中は暫定または未観測');set('renderer',s.renderer+'表示 ／ '+scenes[s.sceneState]);
 const o=s.observation;set('observation',o?`${o.kind==='native-D'?'1秒詳細観測':'長尺度の条件付き観測'} ${format(o.startSeconds)} 〜 ${format(o.endSeconds)}（最後に確認した範囲）`:'観測値が届いていません。');
 set('binLabel',o?.envelope?o.envelope.length+'個の0.05秒包絡（表示のみ間引き）':'実観測の時間支持');set('rms',F(o?.rmsDb)?o.rmsDb.toFixed(1)+' dBFS':'—');set('centroid',F(o?.centroid)?o.centroid.toFixed(3):'—');set('recurrence',F(o?.recurrence)?(o.recurrence*100).toFixed(1)+'%':'—');set('rhythm',F(o?.rhythmPeriod)?o.rhythmPeriod.toFixed(2)+' s':'—');chart(r.history);bars('spectrum',o?.spectrum,'spectrum');bars('envelope',o?.envelope,'envelope');
}
const token=location.hash.slice(1),connection=connectMonitor(token,receiver,{onChange:render});$('reconnect').onclick=()=>{connection?.hello();render();};const timer=setInterval(render,1000);window.addEventListener('resize',render);window.addEventListener('pagehide',()=>{clearInterval(timer);connection?.close();});render();
