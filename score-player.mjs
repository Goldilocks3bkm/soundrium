import {boundedPlay} from './async-session.mjs';
// Soundrium source-score player. No synthesis or generated audio. Default
// playback preserves exact excerpts; an explicitly separate caller may request
// bounded playback-only level and rate edits of the same recorded interval.
const u32max=0xffffffff;
function putTag(v,o,s){for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));}
function int(x){return Number.isSafeInteger(x)&&x>=0;}

/** Rewrap only the exact analyzed source frame range in a new RIFF container.
 * Does not decode, manipulate or manufacture any PCM sample.
 */
export function makeExcerpt(asset,node) {
  const a=asset?.analysis,f=asset?.file,l=a?.layout;
  if(!a||!f||typeof f.slice!=="function"||!int(f.size)||!l||!node||
     node.numericOnly||typeof node.sourceHash!=="string"||node.sourceHash!==a.hash)
    throw Error("この音の元録音が確認できません。");
  const s=node.startFrame,e=node.endFrame,ba=l.blockAlign;
  if(!int(s)||!int(e)||e<=s||!int(a.frameCount)||e>a.frameCount||
     !int(ba)||ba<1||!int(l.dataOffset)||!int(l.fmtOffset)||!int(l.fmtLength)||l.fmtLength<16)
    throw Error("元録音の再生範囲が不正です。");
  // The range must be the exact stored observation, never an inferred interval.
  const canonical=a.fragments?.find(n=>n.id===node.id);
  if(!canonical||canonical.startFrame!==s||canonical.endFrame!==e)
    throw Error("記録済みの音の範囲と一致しません。");
  const from=l.dataOffset+s*ba,to=l.dataOffset+e*ba,size=to-from;
  const fullDataEnd=l.dataOffset+a.frameCount*ba,fmtEnd=l.fmtOffset+l.fmtLength;
  if(!int(from)||!int(to)||!int(fullDataEnd)||!int(fmtEnd)||
     l.dataOffset<20||l.fmtOffset<20||to>fullDataEnd||fullDataEnd>f.size||
     size>u32max||fmtEnd>f.size||
     (l.fmtOffset<fullDataEnd&&l.dataOffset<fmtEnd))
    throw Error("元録音のバイト範囲が不正です。");
  const fmtPad=l.fmtLength&1,dataPad=size&1;
  // Float WAV requires a fact chunk; its sample length is metadata only.
  const factNeeded=a.manifest?.sourceFormat==="IEEE_FLOAT";
  const riffLength=4+8+l.fmtLength+fmtPad+(factNeeded?12:0)+8+size+dataPad;
  if(riffLength>u32max)throw Error("再生区間が大きすぎます。");
  const header=new ArrayBuffer(20),h=new DataView(header);
  putTag(h,0,"RIFF");h.setUint32(4,riffLength,true);putTag(h,8,"WAVE");
  putTag(h,12,"fmt ");h.setUint32(16,l.fmtLength,true);
  const parts=[header,f.slice(l.fmtOffset,l.fmtOffset+l.fmtLength),new Uint8Array(fmtPad)];
  if(factNeeded) {
    const fact=new ArrayBuffer(12),v=new DataView(fact);
    putTag(v,0,"fact");v.setUint32(4,4,true);v.setUint32(8,e-s,true);parts.push(fact);
  }
  const dh=new ArrayBuffer(8),d=new DataView(dh);
  putTag(d,0,"data");d.setUint32(4,size,true);
  parts.push(dh,f.slice(from,to),new Uint8Array(dataPad));
  return new Blob(parts,{type:"audio/wav"});
}

/** User-initiated, stable source traversal of the caller's explicit node IDs.
 * resolve(id) must synchronously return {asset,node} for an authorized source.
 * One player owns its URL only; do not allow other players to control the same
 * audio element simultaneously. stop() and dispose() are idempotent.
 */
export function createScorePlayer({audio,resolve,editCue=null,onState=()=>{},onCue=()=>{},onEnd=()=>{}}={}) {
  if(!audio||typeof audio.play!=="function"||typeof audio.pause!=="function"||
     typeof audio.addEventListener!=="function"||typeof resolve!=="function")
    throw TypeError("音源を参照する再生要素が必要です。");
  const doc=typeof document!=="undefined"?document:null;
  const win=typeof window!=="undefined"?window:null;
  let session=0,cueSerial=0,disposed=false,plan=[],clipUrl=null,detachCue=null,startTask=null;
  let state={playing:false,pending:false,index:-1,id:null,elapsed:0,duration:0,error:null};
  const notify=patch=>{
    state={...state,...patch};
    onState({...state});
  };
  function assigned(url) {return audio.src===url||audio.getAttribute?.("src")===url;}
  function observed(url) {return assigned(url)&&audio.currentSrc===url;}
  function release() {
    startTask?.cancel();startTask=null;detachCue?.();detachCue=null;
    const url=clipUrl;clipUrl=null;
    if(!url)return;
    try{
      // Do not pause or clear an external user's subsequently assigned source.
      if(assigned(url)) {
        audio.pause();audio.removeAttribute("src");audio.load?.();
      }
    } finally {URL.revokeObjectURL(url);}
  }
  function stop() {
    session++;cueSerial++;plan=[];
    release();
    notify({playing:false,pending:false,index:-1,id:null,elapsed:0,duration:0,error:null});
  }
  function fail(token,serial,error) {
    if(token!==session||serial!==cueSerial||disposed)return;
    session++;cueSerial++;plan=[];release();
    notify({playing:false,pending:false,error:error instanceof Error?error.message:String(error)});
  }
  function finish(token,serial) {
    if(token!==session||serial!==cueSerial||disposed)return;
    session++;cueSerial++;plan=[];release();
    notify({playing:false,pending:false,elapsed:state.duration,error:null});
    onEnd();
  }
  async function begin(token,index) {
    if(token!==session||disposed)return false;
    const serial=++cueSerial;
    release();
    if(index===plan.length) {finish(token,serial);return true;}
    const id=plan[index];
    notify({playing:false,pending:true,index,id,elapsed:0,duration:0,error:null});
    if(token!==session||serial!==cueSerial||disposed)return false;
    try {
      if(doc?.hidden)throw Error("画面を開いてから再生してください。");
      const source=resolve(id);
      if(!source?.asset||!source?.node||source.node.id!==id)
        throw Error("元録音のない音が見つかったため、譜面を停止しました。");
      const blob=makeExcerpt(source.asset,source.node);
      const fs=source.asset.analysis.sampleRate;
      if(!Number.isFinite(fs)||fs<=0)throw Error("録音のサンプルレートが不正です。");
      const duration=(source.node.endFrame-source.node.startFrame)/fs;
      clipUrl=URL.createObjectURL(blob);
      const url=clipUrl;
      const owns=()=>token===session&&serial===cueSerial&&!disposed&&clipUrl===url&&assigned(url);
      const matches=()=>owns()&&observed(url);
      const ended=()=>{
        // Ignore delayed events from a previous source. The physical clip
        // already ends at the exact stored source frame; no trim timer needed.
        if(!matches()||!audio.ended)return;
        void begin(token,index+1);
      };
      const tick=()=>{
        if(!matches())return;
        const t=Number.isFinite(audio.currentTime)?audio.currentTime:0;
        notify({elapsed:Math.max(0,Math.min(duration,t))});
      };
      const error=()=>{
        if((matches()||owns()&&state.pending&&!audio.currentSrc)&&audio.error)fail(token,serial,Error("この元録音の再生に失敗したため、譜面を停止しました。"));
      };
      const paused=()=>{
        if(matches()&&state.playing&&audio.paused&&!audio.ended)stop();
      };
      const listeners=[["ended",ended],["timeupdate",tick],["error",error],["pause",paused]];
      for(const [name,handler] of listeners)audio.addEventListener(name,handler);
      detachCue=()=>{for(const [name,handler] of listeners)audio.removeEventListener(name,handler);};
      audio.loop=false;audio.playbackRate=1;
      audio.src=url;
      if(editCue){
        const e=editCue(id,index);
        if(!e||!Number.isFinite(e.rate)||e.rate<.70||e.rate>1.32||!Number.isFinite(e.volume)||e.volume<0||e.volume>1)
          throw Error("世界の変換条件を確認できません。");
        audio.volume=e.volume;
        audio.preservesPitch=false; if("webkitPreservesPitch" in audio)audio.webkitPreservesPitch=false;
        audio.playbackRate=e.rate;
      }
      notify({duration});
      if(!owns())return false;
      onCue(id,index);
      if(!owns())return false;
      // Synchronous call before first await preserves user activation on cue 0.
      // Later cues continue only the same explicitly user-started plan.
      startTask=boundedPlay(audio);await startTask.promise;
      if(!owns())return false;
      startTask=null;notify({playing:true,pending:false,error:null});
      return true;
    }catch(e){fail(token,serial,e);return false;}
  }
  async function play(ids,index=0) {
    if(disposed)throw Error("この譜面プレイヤーは終了しています。");
    // Validate and snapshot before replacement; no auto-selected neighbors.
    if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=="string"||!id)||
       !int(index)||index>=ids.length){
      stop();notify({error:"再生順と開始位置を指定してください。"});return false;
    }
    const copy=ids.slice();
    const token=++session;cueSerial++;
    release();plan=copy;
    return begin(token,index);
  }
  const hidden=()=>{if(doc?.hidden&&(clipUrl||state.playing||state.pending))stop();};
  const pagehide=()=>{if(clipUrl||state.playing||state.pending)stop();};
  doc?.addEventListener("visibilitychange",hidden);
  win?.addEventListener("pagehide",pagehide);
  function dispose(){
    if(disposed)return;
    stop();disposed=true;
    doc?.removeEventListener("visibilitychange",hidden);
    win?.removeEventListener("pagehide",pagehide);
  }
  return {play,stop,pause:stop,dispose,getState:()=>({...state})};
}
