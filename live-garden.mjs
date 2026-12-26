import {issueLivePrediction,scoreLivePrediction,validLiveClock,unknownPrediction} from './live-prediction.mjs';
// Preview only. Exact captured PCM goes to a worker in whole native-rate seconds.
// Never provides a new recording, permanent positions, or persistent observation IDs.
export function createLiveGarden({makeWorker,onChange=()=>{},getClock=()=>null}){
 let worker=null,phase='idle',rows=[],pending=0,received=0,rate=0,channels=0,buffer=null,filled=0,seq=0,done=0,reason='',predictions=[],predictionActive=false,predictionOrigin=null,lastClockFrame=null;
 const state=()=>({phase,rows:rows.slice(),received,rate,channels,pending,reason,predictions:predictions.slice()});
 const emit=()=>{try{onChange(state())}catch{}};
 function stopPrediction(reason='capture-stopped'){predictionActive=false;predictions=predictions.map(p=>p.status==='pending'?unknownPrediction(p,reason):p);emit()}
 function halt(p,msg=''){try{worker?.terminate()}catch{}worker=null;buffer=null;filled=0;pending=0;predictionActive=false;predictions=predictions.map(x=>x.status==='pending'?unknownPrediction(x,'preview-ended'):x);phase=p;reason=msg;emit()}
 function start(){
  halt('idle');rows=[];predictions=[];predictionOrigin=null;lastClockFrame=null;received=rate=channels=filled=seq=done=0;reason='';
  try{const w=makeWorker();worker=w;phase='observing';predictionActive=true;
   w.onmessage=e=>{if(worker!==w||phase!=='observing')return;const r=e.data;
    if(pending<1||done>=seq||r?.error||r?.seq!==done||!validSummary(r?.summary)){halt('limited','観測プレビューを停止しました。元録音はそのまま続きます。');return;}
    const index=done;rows.push(r.summary);done++;pending--;
    if(predictionActive){
     let c=null;try{c=getClock()}catch{}
     if(!validLiveClock(c)||c.rate!==rate||c.receivedFrames!==received){predictions=predictions.map(p=>p.status==='pending'?unknownPrediction(p,'clock-or-support-unconfirmed'):p);}
     else if(predictionOrigin!==null&&(predictionOrigin!==c.firstContextFrame||c.currentContextFrame<lastClockFrame)){
      predictionActive=false;predictions=predictions.map(p=>p.status==='unknown'?p:unknownPrediction(p,'clock-origin-or-order-changed'));
     }
     else{
      predictionOrigin=c.firstContextFrame;lastClockFrame=c.currentContextFrame;
      predictions=predictions.map(p=>scoreLivePrediction(p,index,r.summary,{clock:c}));
      try{const p=issueLivePrediction(rows,c,{limit:Math.min(c.limit??30,30)});if(p&&!predictions.some(x=>x.targetIndex===p.targetIndex))predictions.push(p)}catch{}
     }
    }
    emit();
   };
   w.onerror=()=>{if(worker===w)halt('limited','観測プレビューを停止しました。元録音はそのまま続きます。')};emit();
  }catch{halt('limited','この端末では録音中の観測プレビューを使えません。')}
 }
 function accept({start,frames,channels:ch,sampleRate,bytes}){
  if(phase!=='observing')return;
  if(!Number.isSafeInteger(frames)||frames<1||frames>4096||start!==received||![1,2].includes(ch)||!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||
     !(bytes instanceof ArrayBuffer)||bytes.byteLength!==frames*ch*4||rate&&rate!==sampleRate||channels&&channels!==ch){halt('limited','取得範囲が連続していないため、プレビューのみ停止しました。');return;}
  if(received+frames>30*sampleRate){halt('limited','録音中のプレビューは最初の30秒まで。元録音は続いています。');return;}
  received+=frames;rate=sampleRate;channels=ch;
  let src=new Uint8Array(bytes),offset=0;
  while(offset<src.length){
   if(!buffer)buffer=new Uint8Array(rate*ch*4);
   const n=Math.min(buffer.length-filled,src.length-offset);buffer.set(src.subarray(offset,offset+n),filled);filled+=n;offset+=n;
   if(filled===buffer.length){
    if(pending>=2){halt('limited','解析が録音に追いつかないため、プレビューのみ停止しました。録音は続きます。');return;}
    const data=buffer.buffer;buffer=null;filled=0;pending++;
    try{worker.postMessage({seq:seq++,sampleRate:rate,channels:ch,bytes:data},[data]);}
    catch{halt('limited','プレビューを送れませんでした。録音は続きます。');return;}
   }
  }
 }
 function finish(ok,{clockVerified=true}={}){if(ok&&!clockVerified)predictions=predictions.map(p=>p.status==='unknown'?p:unknownPrediction(p,'final-clock-unconfirmed'));if(!ok){rows=[];predictions=[];received=rate=channels=0;halt('idle');return;}if(phase==='observing')halt('finished','確定した観測のプレビューです。正式な地図と定規は世界に追加したときに計算します。');else if(phase==='limited'){reason='録音は終了しました。プレビューの観測済み部分だけを表示しています。未観測の時間は追加していません。';emit();}else emit();}
 return {start,accept,finish,stopPrediction,getState:state};
}
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1+1e-8;
export function validSummary(s){
 if(!s||typeof s.valid!=='boolean'||!Number.isFinite(s.rms)||s.rms<0)return false;
 if(s.detail!=null&&(!s.valid||!Array.isArray(s.detail)||s.detail.length!==32||!s.detail.every(unit)||Math.abs(s.detail.reduce((a,b)=>a+b,0)-1)>1e-6))return false;
 if(!s.valid&&(s.coarse!==null||s.centroid!==null))return false;
 if(s.valid&&(!Array.isArray(s.coarse)||s.coarse.length!==8||!s.coarse.every(unit)||Math.abs(s.coarse.reduce((a,b)=>a+b,0)-1)>1e-6||!Number.isFinite(s.centroid)||s.centroid<0))return false;
 if(s.hpr!==null&&(!Array.isArray(s.hpr)||s.hpr.length!==3||!s.hpr.every(unit)||Math.abs(s.hpr.reduce((a,b)=>a+b,0)-1)>1e-6))return false;
 return s.envelope===null||Array.isArray(s.envelope)&&s.envelope.length===20&&s.envelope.every(unit);
}
export function summarizeLiveFragment(f){
 const h=f.observers?.morphology,e=f.observers?.shape?.relativeRms;
 const s={valid:f.valid===true,rms:f.rms,coarse:f.valid?f.coarse:null,detail:f.valid&&Array.isArray(f.detail)?f.detail:null,centroid:f.valid?f.centroid:null,hpr:h&&[h.H,h.P,h.R].every(unit)?[h.H,h.P,h.R]:null,envelope:Array.isArray(e)?e:null};
 if(!validSummary(s))throw Error('Invalid observation summary');return s;
}
