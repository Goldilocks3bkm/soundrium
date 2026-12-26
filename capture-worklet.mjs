// Receives only browser input. The optional startup gate waits for a stable
// contiguous channel configuration; no padding, stitching, or resampling.
class LocalCaptureProcessor extends AudioWorkletProcessor {
 constructor({processorOptions:o}){
  super();this.maxSeconds=o.maxSeconds;this.maxBytes=o.maxBytes;this.frames=0;this.n=0;this.done=false;this.channels=0;this.lastEnd=null;this.firstContextFrame=null;this.warm=[];
  this.port.onmessage=e=>{if(e.data?.type==='stop')this.finish('stopped');};
 }
 fail(reason){if(this.done)return;this.done=true;this.port.postMessage({type:'error',reason});}
 flush(){
  if(!this.n)return;
  const bytes=this.buf.slice(0,this.n*this.channels*4),start=this.frames-this.n;
  this.port.postMessage({type:'chunk',start,frames:this.n,channels:this.channels,firstContextFrame:this.firstContextFrame,contextStart:this.firstContextFrame+start,contextEnd:this.firstContextFrame+this.frames,bytes},[bytes]);this.n=0;
 }
 finish(reason,interruption=null){
  if(this.done)return;
  if(!this.frames){this.fail('安定した録音データがまだ届いていません。もう一度開始してください。');return;}
  this.flush();this.done=true;this.port.postMessage({type:'done',reason,interruption,frames:this.frames,channels:this.channels,sampleRate,firstContextFrame:this.firstContextFrame,endContextFrame:this.firstContextFrame+this.frames});
 }
 interrupt(reason){if(this.frames)this.finish('interrupted',reason);else this.fail(reason);}
 copy(input,frame){
  const ch=input.length,n=input[0].length;
  if(this.firstContextFrame===null)this.firstContextFrame=frame;
  this.lastEnd=frame+n;
  for(let i=0;i<n&&this.frames<this.cap;i++){
   for(let j=0;j<ch;j++){
    const v=input[j][i];if(!Number.isFinite(v)){this.interrupt('invalid-sample');return false;}
    this.dv.setFloat32((this.n*ch+j)*4,v,true);
   }
   this.n++;this.frames++;if(this.n===4096)this.flush();
  }
  if(this.frames>=this.cap){this.finish('limit');return false;}
  return true;
 }
 process(inputs){
  if(this.done)return false;
  const input=inputs[0],frame=currentFrame;
  if(!input?.length||!input[0]?.length){if(this.frames)this.interrupt('input-lost');else this.warm=[];return !this.done;}
  const ch=input.length,n=input[0].length;
  if(![1,2].includes(ch)||input.some(x=>x.length!==n)){
    if(this.frames)this.interrupt('channel-change');else this.warm=[];return !this.done;
  }
  if(!Number.isSafeInteger(frame)||frame<0){this.interrupt('frame-gap');return false;}
  if(!this.channels){
   // The graph can briefly change channel configuration during startup.
   // Buffer 3 render quanta and only commit a stable contiguous run.
   const prev=this.warm.at(-1);
   if(prev&&(prev.ch!==ch||prev.frame+prev.n!==frame))this.warm=[];
   this.warm.push({ch,n,frame,input:input.map(x=>x.slice())});
   if(this.warm.length<3)return true;
   this.channels=ch;this.cap=Math.min(Math.floor(this.maxSeconds*sampleRate),Math.floor((this.maxBytes-56)/(4*ch)));
   this.buf=new ArrayBuffer(4096*ch*4);this.dv=new DataView(this.buf);
   if(this.cap<1){this.fail('録音容量が不足しています。');return false;}
   const warm=this.warm;this.warm=[];
   for(const q of warm)if(!this.copy(q.input,q.frame))return false;
   return true;
  }
  // Do not disguise a real discontinuity as contiguous PCM. Return only the
  // verified prefix, flushing its exact partial block before the terminal message.
  if(ch!==this.channels){this.interrupt('channel-change');return false;}
  if(frame!==this.lastEnd){this.interrupt('frame-gap');return false;}
  return this.copy(input,frame);
 }
}
registerProcessor('soundrium-local-capture',LocalCaptureProcessor);
