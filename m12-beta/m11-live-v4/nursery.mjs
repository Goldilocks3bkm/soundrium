// Display-only C packet nursery: no DB/API/raw/audio/geometry calls, no timer.
import {admissiblePacket} from './compact-preview.mjs';
export const MAX_GLYPHS=64, WINDOW_SECONDS=64;
const dbfs=v=>v>0?20*Math.log10(v):-Infinity;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const scope=(s)=>s?.sessionId&&s?.epoch?JSON.stringify([s.sessionId,s.epoch]):null;
const numericValid=p=>Number.isSafeInteger(p?.seq)&&p.seq>=0&&Number.isSafeInteger(p.sampleRate)&&p.sampleRate>=8000&&p.startFrame===p.seq*p.sampleRate&&p.endFrame===(p.seq+1)*p.sampleRate&&Number.isFinite(p.rms)&&p.rms>=0&&Number.isFinite(p.peak)&&p.peak>=p.rms&&typeof p.domain==='string'&&(p.texture===null||Array.isArray(p.texture)&&p.texture.length===32&&p.texture.every(x=>Number.isFinite(x)&&x>=0&&x<=1+1e-9))&&Array.isArray(p.shapeEnergy)&&p.shapeEnergy.length===20&&p.shapeEnergy.every(x=>Number.isFinite(x)&&x>=0);
export function createNursery({now=()=>performance.now()}={}){
 let samples=[],displayScope=null,currentScope=null,last=-Infinity,rate=null,domain=null,mode='idle',accepted=0,phase='idle',currentCount=0,currentAllowed=false;
 const copy=p=>({seq:p.seq,startFrame:p.startFrame,endFrame:p.endFrame,sampleRate:p.sampleRate,domain:p.domain,sessionId:p.sessionId,epoch:p.epoch,Croot:p.Croot,rowDigest:p.rowDigest,rms:p.rms,peak:p.peak,texture:p.texture?.slice()??null,shapeEnergy:p.shapeEnergy.slice(),centroidHz:p.centroidHz});
 function append(p,nextMode){
  if(!numericValid(p)||now()-last<1000)return false;const incoming=scope(p);if(!incoming)return false;
  if(incoming!==displayScope){samples=[];displayScope=incoming;rate=p.sampleRate;domain=p.domain;accepted=0;}
  if(rate!==p.sampleRate||domain!==p.domain||samples.length&&p.seq<=samples.at(-1).seq)return false;
  const min=p.seq-WINDOW_SECONDS+1;samples=samples.filter(x=>x.seq>=min);samples.push(copy(p));if(samples.length>MAX_GLYPHS)samples=samples.slice(-MAX_GLYPHS);
  accepted++;last=now();mode=nextMode;return true;
 }
 function update(status){
  phase=status?.phase??'idle';currentAllowed=status?.pressure?.admissionAllowed===true;currentScope=scope(status);currentCount=status?.C?.count??0;
  let p=null;try{p=admissiblePacket(status?.previewPacket,status)}catch{}
  if(!p)return false;
  return append(p,'live');
 }
 // Explicit archive replay ONLY. Caller must have obtained verified persisted C records.
 // Not a live status or ACK; UI labels it as historical, never current observation.
 function replay(record,proof){
  const p=record?.row,m=proof?.meta;
  if(!proof?.locallyVerified||!m||proof.verifiedRows!==m.count||!p||p.sessionId!==m.rawOrigin.sessionId||p.epoch!==m.rawOrigin.epoch||record.seq<0||record.seq>=m.count||record.seq!==p.startFrame/p.sampleRate||record.receipt?.verifiedFrames<p.endFrame)return false;
  if(!/^[a-f0-9]{64}$/.test(record.root)||!/^([a-f0-9]{64})$/.test(p.rowDigest))return false;
  currentScope=scope(p);currentCount=m.count;phase='replay';
  return append({...p,seq:record.seq,Croot:record.root,domain:p.measurementDomain,rms:p.level.rms,peak:p.level.peak,texture:p.texture.detail,shapeEnergy:p.shape.sumSquares,centroidHz:p.texture.centroidHz},'replay');
 }
 function summary(){const end=samples.at(-1)?.seq+1||0,start=Math.max(0,end-WINDOW_SECONDS),length=Math.max(1,end-start);
  const active=mode==='live'&&phase==='running'&&currentAllowed&&currentScope===displayScope;
  return {mode,phase,active,currentScope,displayScope,currentCount,accepted,start,end,length,displayed:samples.length,omitted:samples.length?length-samples.length:0};
 }
 function snapshot(){return {...summary(),samples:samples.map(copy)}}
 return {update,replay,summary,snapshot};
}
export function drawNursery(canvas,s){
 const g=canvas.getContext('2d');if(!g)return false;
 const W=640,H=240,x=54,y=26,w=564,h=112,ty=152,th=54;canvas.width=W;canvas.height=H;
 g.fillStyle='#f5f7f0';g.fillRect(0,0,W,H);
 g.fillStyle='#d6e0d5';g.fillRect(x,y,w,h);g.fillStyle='#e8e9e0';g.fillRect(x,ty,w,th);
 g.font='12px system-ui';g.fillStyle='#40564b';g.fillText('RMS dBFS',4,14);g.fillText('32帯域',4,ty+9);g.fillText('高',31,ty+8);g.fillText('低',31,ty+th);
 for(const level of [0,-20,-40,-60]){const yy=y+(-level/60)*h;g.strokeStyle='#b7c9b9';g.beginPath();g.moveTo(x,yy);g.lineTo(x+w,yy);g.stroke();g.fillStyle='#40564b';g.fillText(String(level),13,yy+4)}
 if(!s.samples.length){g.fillText('確認済み表示サンプル待ち',x+15,y+50);return true;}
 const dx=w/s.length,bottom=y+h;
 // Undelivered display slots retain the neutral gray background. No interpolation.
 for(const p of s.samples){const left=x+(p.seq-s.start)*dx,xx=left+dx/2,level=clamp(dbfs(p.rms),-60,0),peak=clamp(dbfs(p.peak),-60,0),yy=y+(-level/60)*h,py=y+(-peak/60)*h;
  g.fillStyle='#f9fbf4';g.fillRect(left+.5,y,Math.max(dx-1,.5),h);g.fillStyle='#f8faf4';g.fillRect(left+.5,ty,Math.max(dx-1,.5),th);
  // Stem height = level; upper marker = peak. Leaf width just decoration.
  g.strokeStyle='#438068';g.lineWidth=Math.min(2,Math.max(1,dx/7));g.beginPath();g.moveTo(xx,bottom);g.lineTo(xx,yy);g.stroke();
  g.fillStyle='#639c75';g.beginPath();g.ellipse(xx,yy,Math.min(5,dx*.37),3.0,0,0,Math.PI*2);g.fill();
  g.strokeStyle=p.peak>1?'#a3533c':'#344c5c';g.lineWidth=1;g.beginPath();g.moveTo(xx-dx*.37,py);g.lineTo(xx+dx*.37,py);g.stroke();
  if(p.texture===null){g.fillStyle='#b8b9b2';g.fillRect(left+.8,ty,Math.max(dx-1.6,.5),th);}else p.texture.forEach((v,i)=>{const a=Math.sqrt(clamp(v,0,1));g.fillStyle='rgba(31,107,133,'+a.toFixed(3)+')';g.fillRect(left+.5,ty+th-(i+1)*th/32,Math.max(dx-1,.5),th/32+.15)});
 }
 g.fillStyle='#40564b';g.font='12px system-ui';g.textAlign='left';g.fillText(s.start+'秒',x,223);g.textAlign='right';g.fillText(s.end+'秒',x+w,223);g.textAlign='left';return true;
}
export function nurseryLabel(s){
 if(!s.displayed)return '表示用のCサンプル待ち。世界には追加しません。';
 const mode=s.mode==='replay'?'保存Cの照合済み再表示（録音中ではありません）':s.active?'録音中の表示サンプル':'停止・保留中の前回の絵（いまの観測ではありません）';
 const newer=s.currentScope!==s.displayScope?'／別の録音・時点の絵を保持中':'';
 return mode+newer+'。'+s.start+'〜'+s.end+'秒、表示 '+s.displayed+'個／空欄 '+s.omitted+'秒（表示サンプル未取得。観測・録音の欠測とは別）。';
}
