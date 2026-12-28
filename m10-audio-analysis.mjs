// M10 G1 experimental copy of the M9.8 numeric kernel. The frozen M7/M9
// source module remains byte-for-byte intact. Only opt-in display notices differ.
import {observeShape,observeMotion,observeMorphology,OBSERVER_VERSION} from './observer-motion.mjs';
import {MAX_SOURCE_SECONDS,MAX_SOURCE_BYTES,MAX_PROJECT_METADATA_BYTES} from './source-limits.mjs';
import {readSourceHeader,hashSourceBlob,readPcmSpan,validateFloatSpan,checkAbort} from './long-source-io.mjs';
/**
 * Field Sonar M0, numeric WAV analysis only. Never modifies or plays input.
 * One nonoverlapping full second = one observation. Source-rate-specific
 * comparison domain; this implementation intentionally does not resample.
 */
const VERSION = "m0.source-rate.erb32-nested8.v1";
const MIN_HZ = 20, MAX_HZ = 7000, MAX_SECONDS = MAX_SOURCE_SECONDS;

const ascii = (v, o, n) => {
  let s = "";
  for (let i = 0; i < n; i++) s += String.fromCharCode(v.getUint8(o + i));
  return s;
};

function readWav(buffer) {
  if (!(buffer instanceof ArrayBuffer)) throw new TypeError("WAVファイルのArrayBufferが必要です。");
  const v = new DataView(buffer);
  if(v.byteLength>MAX_SOURCE_BYTES) throw new Error("元WAVは100MiB以下である必要があります。");
  if (v.byteLength < 12 || ascii(v, 0, 4) !== "RIFF" || ascii(v, 8, 4) !== "WAVE")
    throw new Error("RIFF/WAVE形式のWAVを選択してください。RF64等は未対応です。");
  const limit = v.getUint32(4, true) + 8;
  if (limit < 12 || limit > v.byteLength) throw new Error("WAVヘッダのサイズが不正です。");
  let fmt = null, data = null;
  for (let p = 12; p < limit;) {
    if (p + 8 > limit) throw new Error("WAVチャンクヘッダが途中で切れています。");
    const tag = ascii(v, p, 4), len = v.getUint32(p + 4, true);
    const o = p + 8, end = o + len, next = end + (len & 1);
    if (end > limit || next > limit) throw new Error("WAVチャンクサイズが不正です。");
    if (tag === "fmt ") {
      if (fmt !== null || len < 16) throw new Error("WAVのfmtチャンクが不正です。");
      let format = v.getUint16(o, true);
      const channels = v.getUint16(o + 2, true), sampleRate = v.getUint32(o + 4, true);
      const byteRate = v.getUint32(o + 8, true), blockAlign = v.getUint16(o + 12, true);
      const bits = v.getUint16(o + 14, true);
      let channelMask = null;
      if (format === 0xfffe) {
        if (len < 40 || v.getUint16(o + 16, true) < 22)
          throw new Error("WAVE_FORMAT_EXTENSIBLEのfmtが不正です。");
        const validBits = v.getUint16(o + 18, true);
        channelMask = v.getUint32(o + 20, true);
        const subtype = v.getUint32(o + 24, true);
        const guidTail = [0, 0, 16, 0, 128, 0, 0, 170, 0, 56, 155, 113];
        if (!guidTail.every((b, i) => v.getUint8(o + 28 + i) === b) || validBits !== bits)
          throw new Error("このWAVの拡張サブ形式または有効ビット数は未対応です。");
        format = subtype;
      }
      const bytes = bits / 8;
      if (!((format === 1 && [16,24,32].includes(bits)) || (format === 3 && bits === 32)))
        throw new Error("PCM 16/24/32 bitまたはIEEE float32 WAVのみ対応しています。");
      if (!Number.isInteger(channels) || channels < 1 || channels > 32 ||
          sampleRate < 1000 || sampleRate > 192000 ||
          blockAlign !== channels * bytes || byteRate !== sampleRate * blockAlign)
        throw new Error("WAVのチャンネル、レート、ブロックサイズが未対応または不正です。");
      fmt = {format, channels, sampleRate, bits, bytes, blockAlign, channelMask,fmtOffset:o,fmtLength:len};
    } else if (tag === "data") {
      if (data !== null) throw new Error("複数dataチャンクのWAVは未対応です。");
      data = {offset:o,length:len};
    }
    p = next;
  }
  if (!fmt || !data || data.length % fmt.blockAlign !== 0) throw new Error("WAVのfmt/dataまたはフレーム境界が不正です。");
  const frames = data.length / fmt.blockAlign;
  if (frames > MAX_SECONDS * fmt.sampleRate) throw new Error("M0は360秒以下のWAVに対応しています。");
  if (frames < fmt.sampleRate) throw new Error("M0には1秒以上の完全な録音が必要です。");
  function sample(frame, ch) {
    const p = data.offset + frame * fmt.blockAlign + ch * fmt.bytes;
    switch (fmt.format === 3 ? 0 : fmt.bits) {
      case 0: {
        const x = v.getFloat32(p, true);
        if (!Number.isFinite(x)) throw new Error("WAVに非有限float値があります。");
        return x;
      }
      case 16: return v.getInt16(p, true) / 32768;
      case 24: {
        let x = v.getUint8(p) | (v.getUint8(p+1)<<8) | (v.getUint8(p+2)<<16);
        if (x & 0x800000) x -= 0x1000000;
        return x / 8388608;
      }
      case 32: return v.getInt32(p, true) / 2147483648;
    }
  }
  return {...fmt, frames, sample,dataOffset:data.offset};
}

const erb = x => 21.4 * Math.log10(1 + 0.00437 * x);
function fftPlan(n) {
  const rev = new Uint32Array(n), cos = new Float64Array(n/2), sin = new Float64Array(n/2);
  for (let i=1; i<n; i++) rev[i] = (rev[i>>1]>>1) | ((i&1)*(n>>1));
  for (let k=0; k<n/2; k++) {
    const a = -2*Math.PI*k/n;
    cos[k]=Math.cos(a); sin[k]=Math.sin(a);
  }
  return (r, im) => {
    for (let i=0; i<n; i++) {
      const j=rev[i];
      if (i<j) {
        const t=r[i];r[i]=r[j];r[j]=t;
        const q=im[i];im[i]=im[j];im[j]=q;
      }
    }
    for (let size=2; size<=n; size*=2) {
      const half=size/2, step=n/size;
      for (let p=0;p<n;p+=size) for(let j=0;j<half;j++) {
        const a=p+j,b=a+half,k=j*step;
        const tr=r[b]*cos[k]-im[b]*sin[k],ti=r[b]*sin[k]+im[b]*cos[k];
        r[b]=r[a]-tr; im[b]=im[a]-ti; r[a]+=tr; im[a]+=ti;
      }
    }
  };
}

function analysisPlan(sampleRate) {
  const windowFrames=Math.round(sampleRate*.064), hopFrames=Math.round(sampleRate*.016);
  const fftSize=2**Math.ceil(Math.log2(windowFrames));
  const weights=new Float64Array(windowFrames);
  let w2=0;
  for(let i=0;i<windowFrames;i++) {
    weights[i]=.5-.5*Math.cos(2*Math.PI*i/windowFrames); // periodic Hann
    w2+=weights[i]*weights[i];
  }
  const hi=Math.min(MAX_HZ,sampleRate/2), lo=MIN_HZ;
  const span=erb(hi)-erb(lo), e0=erb(lo), bins=[];
  for(let k=1;k<fftSize/2;k++) {
    const f=k*sampleRate/fftSize;
    if(f<lo || f>=hi) continue;
    // 32 soft bins with partition of unity; clamp at outermost centers.
    const t=Math.max(0,Math.min(31,32*(erb(f)-e0)/span-.5)), a=Math.floor(t);
    bins.push({k,f,a,b:Math.min(31,a+1),mix:t-a});
  }
  const r=new Float64Array(fftSize), im=new Float64Array(fftSize), fft=fftPlan(fftSize);
  return {windowFrames,hopFrames,fftSize,weights,w2,bins,r,im,fft,hi,lo,
    domain:VERSION+"|fs="+sampleRate+"|band="+lo+":"+hi+"|w="+windowFrames+"|hop="+hopFrames+"|fft="+fftSize};
}

async function sha256(buffer) {
  if(!globalThis.crypto?.subtle) throw new Error("SHA-256には安全なブラウザコンテキスト（HTTPS/localhost）が必要です。");
  const h=await globalThis.crypto.subtle.digest("SHA-256",buffer);
  return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,"0")).join("");
}

/** Hellinger distance for equal-dimension normalized nonnegative distributions. */
export function hellinger(a,b) {
  if(!a || !b || a.length!==b.length || a.length===0) throw new Error("比較次元が一致しません。");
  let s=0, sa=0, sb=0;
  for(let i=0;i<a.length;i++) {
    if(!Number.isFinite(a[i]) || a[i]<0 || !Number.isFinite(b[i]) || b[i]<0)
      throw new Error("有効な確率分布が必要です。");
    sa+=a[i]; sb+=b[i]; s+=(Math.sqrt(a[i])-Math.sqrt(b[i]))**2;
  }
  if(Math.abs(sa-1)>1e-6 || Math.abs(sb-1)>1e-6) throw new Error("正規化された確率分布が必要です。");
  return Math.sqrt(s/2);
}

/** Numeric WAV analysis. ArrayBuffer entry stays byte-compatible with old
 * callers; long browser import should use the bounded Blob entry. */
export async function analyzeWav(arrayBuffer,{onProgress,signal,metadataBudgetBytes=MAX_PROJECT_METADATA_BYTES,knownHashes=[],previewProgress=false}={}){
  checkAbort(signal);const wav=readWav(arrayBuffer);
  if(wav.channels>8)throw new Error("研究版では8チャンネル以下のWAVに対応します。");
  const hash=await sha256(arrayBuffer);checkAbort(signal);if(Array.isArray(knownHashes)&&knownHashes.includes(hash))throw new Error("この録音は、すでにこの世界にあります。");
  return analyzeCore(wav,{hash,onProgress,signal,metadataBudgetBytes,previewProgress,
    sampleFor:(start,end)=>wav.sample,validateTail:(start)=>{if(wav.format===3)for(let f=start;f<wav.frames;f++)for(let ch=0;ch<wav.channels;ch++)wav.sample(f,ch);}});
}
/** Long recording path: immutable original Blob, streaming whole SHA and one
 * second PCM span at a time. Same data, arithmetic, ID and comparison domain. */
export async function analyzeWavBlob(blob,{onProgress,signal,metadataBudgetBytes=MAX_PROJECT_METADATA_BYTES,knownHashes=[],previewProgress=false}={}){
  const w=await readSourceHeader(blob,{signal});
  if(w.frameCount<w.sampleRate)throw new Error("M0には1秒以上の完全な録音が必要です。");
  const count=Math.floor(w.frameCount/w.sampleRate);
  const hash=await hashSourceBlob(blob,{signal,onProgress:(hashedBytes,totalBytes)=>onProgress?.(0,{done:0,total:count,phase:"hash",hashedBytes,totalBytes})});
  if(Array.isArray(knownHashes)&&knownHashes.includes(hash))throw new Error("この録音は、すでにこの世界にあります。");
  return analyzeCore({...w,frames:w.frameCount},{hash,onProgress,signal,metadataBudgetBytes,previewProgress,
    sampleFor:(a,b)=>readPcmSpan(blob,w,a,b,{signal}),validateTail:(start)=>validateFloatSpan(blob,w,start,w.frameCount,{signal})});
}
// Detached range worker: same immutable original Blob and globally
// verified full SHA, absolute frames. Caller must verify the aggregate
// result and full tail before use. Never expose a partial result as a world.
export async function analyzeWavVerifiedRange(blob,{hash,startSecond,endSecond,signal,metadataBudgetBytes=MAX_PROJECT_METADATA_BYTES}={}){
  if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw Error('full-source SHA is required');
  const w=await readSourceHeader(blob,{signal}),count=Math.floor(w.frameCount/w.sampleRate);
  if(!Number.isSafeInteger(startSecond)||!Number.isSafeInteger(endSecond)||startSecond<0||endSecond<=startSecond||endSecond>count)throw RangeError('invalid complete-second range');
  return analyzeCore({...w,frames:w.frameCount},{hash,signal,metadataBudgetBytes,startSecond,endSecond,
    sampleFor:(a,b)=>readPcmSpan(blob,w,a,b,{signal}),validateTail:async()=>{}});
}
// Worker-private numerical block before complete original SHA is known.
// Internal placeholder has final ID length for exact byte budgeting; never
// returned. The caller must bind every row to the verified original hash.
export async function analyzeWavUnboundRange(blob,{startSecond,endSecond,signal,metadataBudgetBytes=MAX_PROJECT_METADATA_BYTES}={}){
  const w=await readSourceHeader(blob,{signal}),count=Math.floor(w.frameCount/w.sampleRate);
  if(!Number.isSafeInteger(startSecond)||!Number.isSafeInteger(endSecond)||startSecond<0||endSecond<=startSecond||endSecond>count)throw RangeError('invalid complete-second range');
  const marker='0'.repeat(64);
  const r=await analyzeCore({...w,frames:w.frameCount},{hash:marker,signal,metadataBudgetBytes,startSecond,endSecond,sampleFor:(a,b)=>readPcmSpan(blob,w,a,b,{signal}),validateTail:async()=>{}});
  checkAbort(signal);
  return {...r,hash:null,fragments:r.fragments.map(({id,...f})=>{if(id!==marker+':'+f.startFrame+':'+f.endFrame)throw Error('unbound range identity');return f})};
}
async function analyzeCore(wav,{hash,onProgress,signal,metadataBudgetBytes,previewProgress,sampleFor,validateTail,startSecond=0,endSecond=null}){
  checkAbort(signal);
  if(!Number.isSafeInteger(metadataBudgetBytes)||metadataBudgetBytes<=0)throw new Error("観測台帳の残容量が不足しています。");
  const cap=Math.min(MAX_PROJECT_METADATA_BYTES,metadataBudgetBytes),encoder=new TextEncoder();
  const {sampleRate,channels,frames}=wav,p=analysisPlan(sampleRate),count=Math.floor(frames/sampleRate),fragments=[];
  const result=()=>({sampleRate,channels,duration:frames/sampleRate,hash,fragments,
    layout:{fmtOffset:wav.fmtOffset,fmtLength:wav.fmtLength,dataOffset:wav.dataOffset,blockAlign:wav.blockAlign},frameCount:frames,unobservedTailFrames:frames-count*sampleRate,
    manifest:{version:VERSION,observerVersion:OBSERVER_VERSION,comparisonDomain:p.domain,sourceRate:sampleRate,
      sourceFormat:wav.format===1?"PCM":"IEEE_FLOAT",sourceBits:wav.bits,channelMask:wav.channelMask,
      bandHz:[p.lo,p.hi],bandUpperExclusive:true,commonBandCrossRate:false,
      channelPooling:"mean channel power, frame-local DC",normalization:"unit in-band spectral power",
      window:"periodic Hann",windowFrames:p.windowFrames,hopFrames:p.hopFrames,fftSize:p.fftSize,
      detail:"ERB-rate 32 center-interpolated soft bins",coarse:"adjacent groups of four detail bins",
      distance:"Hellinger; same comparisonDomain, valid distributions only",
      scaleSeconds:1,hopSeconds:1,maximumSeconds:MAX_SECONDS}});
  let metadataBytes=encoder.encode(JSON.stringify(result())).byteLength;
  if(metadataBytes>cap)throw new Error("観測台帳の残容量が不足しています。");
  onProgress?.(0,{done:0,total:count});
  const pcm=Array.from({length:channels},()=>new Float64Array(sampleRate));
  for(let i=startSecond;i<(endSecond??count);i++){
    checkAbort(signal);const startFrame=i*sampleRate,endFrame=startFrame+sampleRate;
    const sampleForSecond=await sampleFor(startFrame,endFrame);
    let e=0, clipCount=0, peak=0;
    for(let ch=0;ch<channels;ch++) for(let j=0;j<sampleRate;j++) {
      const x=sampleForSecond(startFrame+j,ch); pcm[ch][j]=x;
      e+=x*x; const ax=Math.abs(x); peak=Math.max(peak,ax);
      if(ax>=1) clipCount++;
    }
    const rms=Math.sqrt(e/(channels*sampleRate));
    let bandE=0, weightedHz=0, frameCount=0;
    const detail=new Array(32).fill(0), timeBands=[], linearRows=[];
    for(let o=0; o+p.windowFrames<=sampleRate; o+=p.hopFrames) {
      frameCount++;
      const frameBands=new Array(32).fill(0),linear=new Float64Array(p.bins.length);
      for(let ch=0;ch<channels;ch++) {
        const x=pcm[ch];
        let dc=0;
        for(let j=0;j<p.windowFrames;j++)dc+=x[o+j];
        dc/=p.windowFrames; // frame-local DC, no outside support
        p.r.fill(0);p.im.fill(0);
        for(let j=0;j<p.windowFrames;j++)p.r[j]=(x[o+j]-dc)*p.weights[j];
        p.fft(p.r,p.im);
        for(let bi=0;bi<p.bins.length;bi++) {
          const b=p.bins[bi];const power=2*(p.r[b.k]**2+p.im[b.k]**2)/(p.fftSize*p.w2);
          bandE+=power; weightedHz+=power*b.f;
          detail[b.a]+=power*(1-b.mix);detail[b.b]+=power*b.mix;
          frameBands[b.a]+=power*(1-b.mix);frameBands[b.b]+=power*b.mix;linear[bi]+=power/channels;
        }
      }
      timeBands.push(frameBands);linearRows.push(linear);
    }
    const valid=bandE>0 && Number.isFinite(bandE);
    const coarse=new Array(8).fill(0);
    if(valid) for(let k=0;k<32;k++){
      detail[k]/=bandE;coarse[k>>2]+=detail[k];
    }
    const fragment={
      id:hash+":"+startFrame+":"+endFrame,
      start:startFrame/sampleRate,end:endFrame/sampleRate,startFrame,endFrame,
      rmsDb:rms>0?20*Math.log10(rms):null,rms,peak,referenceOverFraction:clipCount/(sampleRate*channels),
      coarse,detail,valid,observers:{shape:observeShape(pcm,sampleRate),motion:observeMotion(timeBands,p.windowFrames,p.hopFrames,sampleRate),morphology:observeMorphology(linearRows,p.windowFrames,p.hopFrames,p.fftSize,sampleRate)},reason:valid?null:(rms===0?"undefined zero":"zero band energy"),
      centroid:valid?weightedHz/bandE:null,
      comparisonDomain:p.domain,
      support:{frameCount,windowFrames:p.windowFrames,hopFrames:p.hopFrames}
    };
    metadataBytes+=encoder.encode(JSON.stringify(fragment)).byteLength+(fragments.length?1:0);
    if(metadataBytes>cap)throw new Error("録音の観測台帳が保存可能な容量を超えています。以前の世界は保持します。");
    fragments.push(fragment);
    checkAbort(signal);
    // G1 opt-in display-only notice. Exactly one completed whole-second
    // summary per message; no PCM, source hash, final ID, or observer ledger.
    // The copy cannot modify the canonical fragment even for same-thread
    // consumers. Completion here is NOT validation of the source tail,
    // persistence or adoption into a world. Consumers must discard on failure.
    if(onProgress){
      const d={done:i+1,total:count};
      if(previewProgress===true)d.preview={
        second:i+1,startFrame,endFrame,sampleRate,
        rms,rmsDb:fragment.rmsDb,peak,valid,centroid:fragment.centroid,
        coarse:coarse.slice()
      };
      onProgress((i+1)/count,d);
    }
    // Yield to the app between small bounded batches (no AudioWorklet use).
    if(i%4===3 && i+1<count) await new Promise(resolve=>setTimeout(resolve,0));
  }
  await validateTail(count*sampleRate);checkAbort(signal);
  return result();
}
