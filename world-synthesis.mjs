// Artistic sonification of the *visible generated world*, not inverse acoustics,
// recording playback, or a measured spatial sound field. Never writes project data.
export const WORLD_SYNTH_VERSION='soundrium.world-synthesis/1';
const LIMIT=8, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const finite=Number.isFinite;
const unit=(x,def=0)=>finite(x)?clamp(x):def;
function hash(s){let h=2166136261;for(const c of String(s)){h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;}return h;}
const mass=n=>{
 for(const a of [n.detail,n.coarse,n.texture?.detail,n.texture?.coarse]){
  if(!a||![8,32].includes(a.length)||Array.from(a).some(v=>!finite(v)||v<0))continue;
  const z=Array.from(a).reduce((x,y)=>x+y,0);if(z>0&&finite(z))return Array.from(a,v=>v/z);
 }return null;
};
function displayDistance(n,l,wrap){
 if(!l||!finite(l.x)||!finite(l.z)||l.overview)return {w:1,pan:clamp(n.x/35,-1,1)};
 let dx=n.x-l.x;if(finite(wrap)&&wrap>0)dx=((dx+wrap*3/2)%wrap+wrap)%wrap-wrap/2;
 const dz=n.z-l.z,d=Math.hypot(dx,dz);
 // All visible layers remain present; nearer virtual locations are louder.
 // This is artistic map position, never acoustic distance or a GPS location.
 return {w:.10+.90/(1+(d/12)**2),pan:clamp(dx/22,-1,1)};
}
export function buildWorldSynthesisPlan(nodes,{listener=null,heightAt=null,wrap=null,visibleSources=null}={}){
 const groups=new Map(),sourceIds=new Set();let measured=0,excluded=0;
 const seen=new Set();
 for(const n of (Array.isArray(nodes)?nodes:[]).slice().sort((a,b)=>String(a?.id).localeCompare(String(b?.id)))){
  if(!n||typeof n.id!=='string'||seen.has(n.id))continue;seen.add(n.id);
  const s=n.sourceHash,r=n.sceneIntent?n.sceneIntent.projection:n.recipe;
  if(typeof s!=='string'||visibleSources&&!visibleSources.has(s)||n.numericOnly||n.notComparable||n.visualUnsupported||n.valid!==true||!r||![n.x,n.y,n.z].every(finite)||n.missing||n.deviceMuted||n.gapWithin){excluded++;continue;}
  const p=mass(n);if(!p){excluded++;continue;}
  const c=p.reduce((a,v,i)=>a+v*i/(p.length-1),0),e=clamp(-p.reduce((a,v)=>v?a+v*Math.log(v):a,0)/Math.log(p.length));
  const h=typeof heightAt==='function'&&n.zone!=='sky'?heightAt(n.x,n.z):n.y;
  const top=clamp((finite(h)?h:0)/12,-1,1); // virtual relief, not altitude or source distance
  const spatial=displayDistance(n,listener,wrap),motion=unit(n.observers?.motion?.meanTV),contrast=unit(n.observers?.shape?.contrast);
  const morph=n.observers?.morphology, harmonic=unit(morph?.harmonic??morph?.H,1-e);
  // Keep source identity in an independent bus before normalizing; long
  // recordings do not drown out a short second layer simply by node count.
  let g=groups.get(s);if(!g)groups.set(s,g={count:0,w:0,c:0,e:0,h:0,m:0,contrast:0,harm:0,pan:0,sky:0});
  const w=spatial.w;g.count++;g.w+=w;g.c+=w*c;g.e+=w*e;g.h+=w*top;g.m+=w*motion;g.contrast+=w*contrast;g.harm+=w*harmonic;g.pan+=w*spatial.pan;g.sky+=w*(n.zone==='sky'?1:0);
  sourceIds.add(s);measured++;
 }
 const banks=Array.from({length:LIMIT},()=>({w:0,c:0,e:0,h:0,m:0,contrast:0,harm:0,pan:0,sky:0,sources:0}));
 const entries=[...groups].sort(([a],[b])=>a.localeCompare(b));
 for(let i=0;i<entries.length;i++){
  const [id,g]=entries[i];const b=banks[entries.length<=LIMIT?i:hash(id)%LIMIT];const w=g.w/g.count;
  b.w+=w;b.sources++;for(const k of ['c','e','h','m','contrast','harm','pan','sky'])b[k]+=g[k]/g.w*w;
 }
 const total=banks.reduce((a,b)=>a+b.w,0);
 const voices=banks.map((b,slot)=>{
  if(!b.w)return {slot,weight:0,freq:120,over:240,air:500,noise:0,pan:0,pulse:.2,depth:0};
  const c=b.c/b.w,e=b.e/b.w,h=b.h/b.w,m=b.m/b.w,k=b.contrast/b.w,hm=b.harm/b.w,z=b.sky/b.w;
  const freq=clamp(80*Math.pow(2,c*2.7+h*.42+z*.26),55,630);
  return {slot,weight:b.w/total,freq,over:clamp(freq*(1.45+.8*hm+.38*e),100,1800),air:clamp(250+2200*c+900*z+400*h,150,4000),
   noise:clamp(.08+.45*e+.12*z-.12*hm),pan:clamp(b.pan/b.w,-.85,.85),pulse:.10+1.35*m+.38*k,depth:clamp(.035+.22*k+.25*m,0,.52),sources:b.sources};
 });
 return {version:WORLD_SYNTH_VERSION,voices,measured,excluded,sourceCount:sourceIds.size};
}
function smooth(param,value,ctx,tc=.22){if(param&&finite(value))param.setTargetAtTime(value,ctx.currentTime,tc);}
function buildVoice(ctx,destination,noiseBuffer){
 const gain=ctx.createGain(),panner=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
 gain.gain.value=0;gain.connect(panner);panner.connect(destination);
 const tone=ctx.createOscillator(),over=ctx.createOscillator(),tg=ctx.createGain(),og=ctx.createGain();
 tone.type='sine';over.type='sine';tg.gain.value=.73;og.gain.value=.19;tone.connect(tg);over.connect(og);tg.connect(gain);og.connect(gain);
 const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),ng=ctx.createGain();
 noise.buffer=noiseBuffer;noise.loop=true;filter.type='lowpass';filter.Q.value=.8;ng.gain.value=0;noise.connect(filter);filter.connect(ng);ng.connect(gain);
 const lfo=ctx.createOscillator(),depth=ctx.createGain(),am=ctx.createGain();am.gain.value=.75;depth.gain.value=.04;
 // Tremolo on tone voices, never generic speaker volume.
 lfo.connect(depth);depth.connect(am.gain);tg.disconnect();og.disconnect();tg.connect(am);og.connect(am);am.connect(gain);
 tone.start();over.start();noise.start();lfo.start();
 return {gain,panner,tone,over,filter,ng,lfo,depth,dispose:()=>{for(const v of [tone,over,noise,lfo])try{v.stop()}catch{};gain.disconnect();}};
}
function makeNoise(ctx){const a=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=a.getChannelData(0);let h=123456789;
 for(let i=0;i<data.length;i++){h=(Math.imul(1664525,h)+1013904223)>>>0;data[i]=(h/4294967296*2-1)*.35;}return a;}
// Live output only: the last node is a hard gate AFTER compressor latency.
// Offline WAV synthesis retains its original exact graph and mathematics.
function assignNow(param,value,ctx){
 if(typeof param.cancelScheduledValues==='function')param.cancelScheduledValues(ctx.currentTime);
 if(typeof param.setValueAtTime==='function')param.setValueAtTime(value,ctx.currentTime);
 param.value=value;
}
function graph(ctx,{liveOutput=false}={}){
 const master=ctx.createGain(),limiter=ctx.createDynamicsCompressor();master.gain.value=0;limiter.threshold.value=-14;limiter.ratio.value=5;master.connect(limiter);
 const output=liveOutput?ctx.createGain():null;let connected=false;
 if(output){output.gain.value=0;limiter.connect(output);}else limiter.connect(ctx.destination);
 // Disconnect destination, not merely the pre-compressor exponential fade.
 // Attempt both operations even if one fails; never promise a verified
 // isolation on an exceptional graph.
 function isolate(){
  if(!output)return;
  let error=null;
  try{assignNow(output.gain,0,ctx);}catch(e){error=e;try{output.gain.value=0;}catch{}}
  try{output.disconnect();connected=false;}catch(e){error??=e;}
  try{assignNow(master.gain,0,ctx);}catch(e){error??=e;}
  if(error)throw Error('World synthesis output isolation failed: '+String(error?.message??error));
 }
 function openOutput(){
  if(!output)return;
  try{
   if(!connected){output.connect(ctx.destination);connected=true;}
   assignNow(output.gain,1,ctx);
  }catch(e){try{isolate();}catch{}throw e;}
 }

 const noise=makeNoise(ctx),voices=Array.from({length:LIMIT},()=>buildVoice(ctx,master,noise));
 return {update(plan,volume=.55){
  smooth(master.gain,plan?.measured?clamp(volume)*.34:0,ctx,.12);
  for(const p of plan?.voices??[]){const v=voices[p.slot];if(!v)continue;smooth(v.gain.gain,p.weight*.85,ctx);
   smooth(v.tone.frequency,p.freq,ctx);smooth(v.over.frequency,p.over,ctx);
   smooth(v.filter.frequency,p.air,ctx);smooth(v.ng.gain,p.noise,ctx);
   if(v.panner.pan)smooth(v.panner.pan,p.pan,ctx);
   smooth(v.lfo.frequency,p.pulse,ctx);smooth(v.depth.gain,p.depth,ctx);
  }
 },quiet(){smooth(master.gain,0,ctx,.035);},isolate,openOutput,dispose(){try{isolate();}finally{voices.forEach(v=>v.dispose());master.disconnect();limiter.disconnect();}}};
}
// Best-effort device-buffer settling advisory, not acoustic silence proof.
// Already-rendered OS/device buffers cannot be recalled by a JS graph.
function outputSettleMs(ctx){
 if(!ctx)return 0;
 const latency=k=>finite(ctx[k])&&ctx[k]>=0?ctx[k]:0;
 const quantum=finite(ctx.sampleRate)&&ctx.sampleRate>0?128/ctx.sampleRate:0;
 return Math.ceil(1000*(latency('baseLatency')+latency('outputLatency')+2*quantum));
}
export function createWorldSynth(){
 let ctx=null,g=null,enabled=true,volume=.55,failed=false,isolated=false,generation=0,readyGeneration=-1;
 const authorized=(epoch,c,graphRef)=>enabled&&!isolated&&generation===epoch&&ctx===c&&g===graphRef;
 return {get enabled(){return enabled},get volume(){return volume},get isolated(){return isolated},
  get state(){return failed?'unavailable':!enabled||isolated||!ctx||ctx.state!=='running'||readyGeneration!==generation?'waiting':'ready'},
  setEnabled(v){
   // An acquisition fence cannot be bypassed by a late or accidental enable.
   if(isolated){enabled=false;return false;}
   const next=!!v;if(next!==enabled){generation++;readyGeneration=-1;enabled=next;}
   if(!enabled)g?.quiet();return enabled;
  },
  setVolume(v){volume=unit(v,.55);},
  isolateOutput(){
   // Synchronous authority revocation before awaiting anything. The live
   // graph's downstream gate is zeroed and detached, including any limiter
   // tail. A stale resume may change AudioContext.state, never the gate.
   generation++;readyGeneration=-1;isolated=true;enabled=false;
   g?.isolate();
   return {settleMs:outputSettleMs(ctx),isolated:true};
  },
  releaseOutput(){
   if(isolated){isolated=false;enabled=false;generation++;readyGeneration=-1;}
   // Never reconnect, unlock, enable or schedule audio on release.
   return {isolated,enabled};
  },
  async unlock(){
   if(!enabled||isolated)return false;
   const epoch=generation;let c=null,graphRef=null;
   try{
    const C=globalThis.AudioContext??globalThis.webkitAudioContext;if(!C)throw Error('Web Audio未対応');
    if(!ctx){
     // Publish context/graph only after successful construction. A partial
     // graph has no destination connection and is closed on failure.
     const next=new C();try{const nextGraph=graph(next,{liveOutput:true});ctx=next;g=nextGraph;}
     catch(e){if(next.state!=='closed')try{void next.close();}catch{}throw e;}
    }
    c=ctx;graphRef=g;
    if(c.state!=='running')await c.resume();
    if(!authorized(epoch,c,graphRef)||c.state!=='running')return false;
    graphRef.openOutput();readyGeneration=epoch;failed=false;return true;
   }catch{
    if(generation===epoch&&enabled&&!isolated){failed=true;readyGeneration=-1;}
    return false;
   }
  },
  update(plan){if(enabled&&!isolated&&ctx?.state==='running'&&readyGeneration===generation)g.update(plan,volume);else g?.quiet();},
  quiet(){g?.quiet();},
  dispose(){
   generation++;readyGeneration=-1;enabled=false;
   const oldContext=ctx,oldGraph=g;ctx=null;g=null;
   try{oldGraph?.dispose();}finally{if(oldContext&&oldContext.state!=='closed')void oldContext.close();}
  }
 };
}
export async function renderWorldSynthesisWav(plan,{seconds=12,rate=24000,volume=.55}={}){
 if(!plan?.measured||!Number.isInteger(seconds)||seconds<1||seconds>30)throw Error('合成する観測地点がありません。');
 const C=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext;if(!C)throw Error('この端末は合成WAVの書き出しに対応していません。');
 const ctx=new C(2,seconds*rate,rate),g=graph(ctx);g.update(plan,volume);
 const b=await ctx.startRendering(),n=b.length,buf=new ArrayBuffer(44+n*4),v=new DataView(buf),tag=(i,s)=>{for(let j=0;j<s.length;j++)v.setUint8(i+j,s.charCodeAt(j));};
 tag(0,'RIFF');v.setUint32(4,36+n*4,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,n*4,true);
 const l=b.getChannelData(0),r=b.getChannelData(1);
 for(let i=0;i<n;i++){const fade=Math.min(1,i/(rate*.08),(n-i-1)/(rate*.15));v.setInt16(44+i*4,Math.round(clamp(l[i]*fade,-1,1)*32767),true);v.setInt16(46+i*4,Math.round(clamp(r[i]*fade,-1,1)*32767),true);}
 g.dispose();return new Blob([buf],{type:'audio/wav'});
}
