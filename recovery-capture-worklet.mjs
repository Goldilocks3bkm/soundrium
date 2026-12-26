// Receives browser-provided input only. No audible monitoring: output is
// untouched (zero-filled by Web Audio). Never fill missing input with samples.
class LocalCaptureProcessor extends AudioWorkletProcessor {
 constructor({processorOptions:o}){
  super();this.maxSeconds=o.maxSeconds;this.maxBytes=o.maxBytes;this.frames=0;this.seq=0;this.n=0;this.done=false;this.channels=0;this.lastEnd=null;this.firstContextFrame=null;
  this.port.onmessage=e=>{if(e.data?.type==='stop')this.finish('stopped');};
 }
 fail(reason){if(this.done)return;this.done=true;this.port.postMessage({type:'error',reason});}
 flush(){
  if(!this.n)return;
  const bytes=this.buf.slice(0,this.n*this.channels*4),start=this.frames-this.n;
  this.port.postMessage({type:'chunk',seq:this.seq++,start,frames:this.n,channels:this.channels,bytes,sampleRate,contextStart:this.firstContextFrame+start,contextEnd:this.firstContextFrame+this.frames},[bytes]);this.n=0;
 }
 finish(reason){if(this.done)return;this.flush();this.done=true;this.port.postMessage({type:'done',reason,frames:this.frames,channels:this.channels,sampleRate,firstContextFrame:this.firstContextFrame,endContextFrame:this.firstContextFrame===null?null:this.firstContextFrame+this.frames});}
 process(inputs){
  if(this.done)return false;
  const input=inputs[0];
  if(!input?.length||!input[0]?.length){if(this.frames)this.fail('録音入力が途切れました。');return !this.done;}
  const ch=input.length,n=input[0].length;
  if(![1,2].includes(ch)||input.some(x=>x.length!==n)){this.fail('録音チャンネル構成が変化しました。');return false;}
  if(!this.channels){
   this.channels=ch;this.cap=Math.min(Math.floor(this.maxSeconds*sampleRate),Math.floor((this.maxBytes-56)/(4*ch)));
   this.buf=new ArrayBuffer(4096*ch*4);this.dv=new DataView(this.buf);
   if(this.cap<1){this.fail('録音容量が不足しています。');return false;}
  }
  if(ch!==this.channels||this.lastEnd!==null&&currentFrame!==this.lastEnd){this.fail('録音の連続性が失われました。');return false;}
  if(this.firstContextFrame===null)this.firstContextFrame=currentFrame;this.lastEnd=currentFrame+n;
  for(let i=0;i<n&&this.frames<this.cap;i++){
   for(let j=0;j<ch;j++){
    const v=input[j][i];if(!Number.isFinite(v)){this.fail('不正な録音データです。');return false;}
    this.dv.setFloat32((this.n*ch+j)*4,v,true);
   }
   this.n++;this.frames++;if(this.n===4096)this.flush();
  }
  if(this.frames>=this.cap){this.finish('limit');return false;}
  return true;
 }
}
registerProcessor('soundrium-recovery-capture',LocalCaptureProcessor);
