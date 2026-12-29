// AudioWorklet transport only. No device access, storage, or audible output.
// Fixed journal blocks over variable native render quanta. Credits are returned
// by the receiver only after journal ACK; never allocate an unbounded backlog.
const MAX_QUANTUM_FRAMES=16384;
const MAX_CREDITS=32;
class LiveCaptureProcessor extends AudioWorkletProcessor {
 constructor({processorOptions:o={}}={}){
  super();
  this.maxSeconds=o.maxSeconds;this.maxBytes=o.maxBytes;this.requestedBlockFrames=o.blockFrames??null;
  this.creditLimit=Number.isSafeInteger(o.credits)&&o.credits>=1&&o.credits<=MAX_CREDITS?o.credits:32;
  this.credits=this.creditLimit;this.nextSeq=0;this.ackSeq=0;this.sentFrames=0;this.frames=0;this.n=0;
  this.done=false;this.frozen=null;this.channels=0;this.lastEnd=null;this.firstContextFrame=null;this.warm=[];
  this.port.onmessage=e=>{
   if(this.done)return;
   const m=e.data;
   if(m?.type==='ack'){
    if(m.seq!==this.ackSeq||m.seq>=this.nextSeq||this.credits>=this.creditLimit){if(this.frozen)this.fail('order-error');else this.freeze('interrupted','order-error');return;}
    this.ackSeq++;this.credits++;
    if(this.frozen)this.flushFinal();
   }else if(m?.type==='stop'){this.freeze('stopped');}
   else if(m?.type==='abort'){this.done=true;this.warm=[];this.buf=null;}
  };
 }
 fail(reason){if(this.done)return;this.done=true;this.warm=[];this.buf=null;this.port.postMessage({type:'error',reason});}
 flush(terminal=false){
  if(!this.n)return true;
  if(!this.credits)return false;
  const n=this.n,start=this.sentFrames,bytes=this.buf.slice(0,n*this.channels*4),seq=this.nextSeq++;
  this.credits--;this.sentFrames+=n;this.n=0;
  this.port.postMessage({type:'chunk',seq,startFrame:start,frames:n,contextStart:this.firstContextFrame+start,
   contextEnd:this.firstContextFrame+start+n,channels:this.channels,sampleRate,
   terminal,bytes},[bytes]);
  return true;
 }
 flushFinal(){
  if(!this.frozen||this.done)return;
  // The exact frozen final block is retained until an ACK frees one credit.
  // No further native frames are accepted while waiting.
  if(this.n&&!this.flush(this.n!==this.blockFrames))return;
  const f=this.frozen;
  this.done=true;this.buf=null;this.warm=[];
  this.port.postMessage({type:'done',...f,frames:this.sentFrames,channels:this.channels,sampleRate,
   firstContextFrame:this.firstContextFrame,endContextFrame:this.firstContextFrame+this.sentFrames,nextSeq:this.nextSeq});
 }
 freeze(reason,interruption=null,gapStart=null,gapEnd=null){
  if(this.done||this.frozen)return;
  if(!this.channels||!this.frames){this.fail('no-stable-input');return;}
  this.frozen={reason,interruption,gapStart,gapEnd};
  // Main thread can stop tracks before draining journal; no input is needed now.
  this.port.postMessage({type:'halt',...this.frozen,frames:this.frames,firstContextFrame:this.firstContextFrame,
   endContextFrame:this.firstContextFrame+this.frames});
  this.flushFinal();
 }
 scan(input){for(const channel of input)for(let i=0;i<channel.length;i++)if(!Number.isFinite(channel[i]))return false;return true;}
 copy(input,frame){
  const n=input[0].length,ch=input.length;
  this.lastEnd=frame+n;
  for(let i=0;i<n&&this.frames<this.cap;i++){
   for(let j=0;j<ch;j++)this.dv.setFloat32((this.n*ch+j)*4,input[j][i],true);
   this.n++;this.frames++;
   if(this.n===this.blockFrames&&!this.flush()){
    // Freeze at this exact retained boundary. One full block plus at most
    // creditLimit sent-but-unacknowledged blocks can be alive.
    if(this.frames===this.cap)this.freeze('limit');else this.freeze('interrupted','backpressure');return false;
   }
  }
  if(this.frames===this.cap){this.freeze('limit');return false;}
  return true;
 }
 process(inputs){
  if(this.done)return false;
  if(this.frozen)return true; // waiting for downstream ACK, never copying input
  const input=inputs[0],frame=currentFrame,n=input?.[0]?.length??0,ch=input?.length??0;
  if(![1,2].includes(ch)||!Number.isSafeInteger(n)||n<=0||n>MAX_QUANTUM_FRAMES||input.some(x=>x.length!==n)){
   if(this.channels)this.freeze('interrupted',ch&&n?'channel-change':'input-lost');
   else this.warm=[];
   return !this.done;
  }
  if(!Number.isSafeInteger(frame)||frame<0||!Number.isSafeInteger(frame+n)){
   if(this.channels)this.freeze('interrupted','order-error');else this.warm=[];
   return !this.done;
  }
  if(!this.scan(input)){
   if(this.channels)this.freeze('interrupted','invalid-sample');else this.warm=[];
   return !this.done;
  }
  if(!this.channels){
   const prev=this.warm.at(-1);
   if(prev&&(prev.ch!==ch||prev.frame+prev.n!==frame))this.warm=[];
   this.warm.push({ch,n,frame,input:input.map(x=>x.slice())});
   if(this.warm.length<3)return true;
   const blockFrames=this.requestedBlockFrames??Math.floor(sampleRate/4);
   this.cap=Math.min(Math.floor(this.maxSeconds*sampleRate),Math.floor(this.maxBytes/(4*ch)));
   if(!Number.isSafeInteger(sampleRate)||sampleRate<8000||sampleRate>192000||!Number.isSafeInteger(blockFrames)||blockFrames<1||blockFrames>sampleRate||
    !Number.isSafeInteger(this.cap)||this.cap<1||!Number.isSafeInteger(this.warm[0].frame+this.cap)){this.fail('invalid-capture-cap');return false;}
   this.channels=ch;this.blockFrames=blockFrames;this.firstContextFrame=this.warm[0].frame;
   this.buf=new ArrayBuffer(blockFrames*ch*4);this.dv=new DataView(this.buf);
   const warm=this.warm;this.warm=[];
   this.port.postMessage({type:'begin',sampleRate,channels:ch,firstContextFrame:this.firstContextFrame,
    blockFrames,maxFrames:this.cap,credits:this.creditLimit});
   for(const q of warm)if(!this.copy(q.input,q.frame))return !this.done;
   return true;
  }
  if(ch!==this.channels){this.freeze('interrupted','channel-change');return !this.done;}
  if(frame!==this.lastEnd){
   if(frame>this.lastEnd)this.freeze('interrupted','known-gap',this.lastEnd,frame);
   else this.freeze('interrupted','order-error');
   return !this.done;
  }
  this.copy(input,frame);return !this.done;
 }
}
registerProcessor('soundrium-m11-live-capture',LiveCaptureProcessor);
