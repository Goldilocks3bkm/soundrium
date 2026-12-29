// Optional read-only portable evidence. D rows are retained once per source;
// selected macro supports reference members, never impersonate a continuous FFT.
import {compileMacroObservations,macroDistance} from '../m11-live-v4/m11-g1-structure-research/macro-observer-bounded.mjs';
import {measurementDefinition} from '../m11-live-v4/m11-g2-long-research/measurement-page.mjs';
import {MACRO_WORLD_VERSION} from '../macro-world.mjs';
import {checkAbort} from '../long-source-io.mjs';
export const VERSION='soundrium.m12.spectral-evidence.v1',MAX_BYTES=64*1024*1024;
const enc=new TextEncoder(),need=(x,m)=>{if(!x)throw Error(m)},sum=a=>a.reduce((s,x)=>s+x,0);
export async function spectralSHA(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function ratios(r,valid){
 const {coarse,detail}=r;need(Array.isArray(coarse)&&coarse.length===8&&Array.isArray(detail)&&detail.length===32&&[...coarse,...detail].every(v=>Number.isFinite(v)&&v>=0),'spectral ratio shape');
 need(Math.abs(sum(coarse)-(valid?1:0))<=1e-6&&Math.abs(sum(detail)-(valid?1:0))<=1e-6,'spectral ratio normalization');
 for(let i=0;i<8;i++)need(Math.abs(coarse[i]-sum(detail.slice(4*i,4*i+4)))<=1e-6,'spectral ratio nesting');
 return {coarse:[...coarse],detail:[...detail]};
}
export async function buildSpectralEvidenceSidecar(api,{revisionHash,signal,onProgress,maxBytes=MAX_BYTES}={}){
 need(Number.isSafeInteger(maxBytes)&&maxBytes>0&&maxBytes<=MAX_BYTES,'spectral export bound');
 const p=await api.readCurrentWorld();need(p?.revisionHash===revisionHash,'世界版が変わりました。');checkAbort(signal);
 const cat=await api.catalog();need(cat.head===revisionHash,'世界版が変わりました。');
 const sourceMap=new Map(cat.sources.map(s=>[s.sourceHash,s])),nodeMap=new Map(p.layers.flatMap(l=>l.nodes.map(n=>[n.id,n]))),bySource=new Map();
 for(const s of p.support){const a=bySource.get(s.sourceHash)??[];a.push(s);bySource.set(s.sourceHash,a);}
 let bytes=0,seen=0;const account=o=>{bytes+=enc.encode(JSON.stringify(o)).length+1;need(bytes<=maxBytes,'周波数観測の同梱容量を超えました。通常の世界ZIPは保存できます。');return o;};
 const sources=[];
 for(const ev of p.sourceEvidence){
  checkAbort(signal);const s=sourceMap.get(ev.sourceHash);need(s?.state==='observed'&&s.evidenceRoot===ev.evidenceRoot&&s.header.frameCount===ev.frames&&s.header.sampleRate===ev.rate,'spectral source evidence changed');
  const md=measurementDefinition(ev.rate),rate=ev.rate,selected=[...(bySource.get(ev.sourceHash)??[])].sort((a,b)=>a.startFrame-b.startFrame),dRows=[],supports=[];
  need(s.domain===md.comparisonDomain,'spectral definition changed');let next=0,cursor=0;
  for await(const page of api.verifiedPages(ev.sourceHash,ev.evidenceRoot,{signal})){
   checkAbort(signal);need(page.startSecond===next&&page.endSecond===Math.min(Math.floor(ev.frames/rate),next+30),'spectral page sequence');
   const ordered=[...page.fragments].sort((a,b)=>a.startFrame-b.startFrame),byFrame=new Map();
   for(const r of ordered){need(r.sourceHash===ev.sourceHash&&r.comparisonDomain===md.comparisonDomain&&r.startFrame===next*rate+byFrame.size*rate&&r.endFrame===r.startFrame+rate&&r.id===ev.sourceHash+':'+r.startFrame+':'+r.endFrame,'spectral D identity');
    const row=account({id:r.id,startFrame:r.startFrame,endFrame:r.endFrame,scaleSeconds:1,comparisonDomain:r.comparisonDomain,valid:r.valid,status:r.valid?'measured':r.rms===0?'observed-silence':'profile-unavailable',...ratios(r,r.valid)});
    dRows.push(row);byFrame.set(r.startFrame,row);
   }
   const wanted=[];while(cursor<selected.length&&selected[cursor].startFrame<page.endSecond*rate){const q=selected[cursor++];need(q.startFrame>=next*rate&&q.endFrame<=page.endSecond*rate,'spectral support crossed page');wanted.push(q);}
   const scales=[...new Set(wanted.map(q=>q.scaleSeconds))].filter(n=>n>1),macroMap=new Map();
   if(scales.length&&ordered.length){const m=compileMacroObservations(ordered,{scales,sourceMetadataByHash:{[ev.sourceHash]:{hash:ev.sourceHash,sourceRate:rate,frameCount:ev.frames}}});for(const w of [...m.windows,...m.unknownWindows])macroMap.set(w.support.scaleSeconds+':'+w.support.startFrame,w);}
   for(const q of wanted){
    const n=nodeMap.get(q.id),members=[];for(let a=q.startFrame;a<q.endFrame;a+=rate){const row=byFrame.get(a);if(row)members.push(row.id);}
    let record={...q,memberIds:members,worldComparisonDomain:n?.comparisonDomain??null,worldComparable:n?.comparable??false,profile:q.scaleSeconds===1?'D-native':'D-derived-conditional',valid:false,status:'unobserved-window',comparisonDomain:null,coarse:null,detail:null};
    if(q.state==='observed'&&q.scaleSeconds===1){const row=byFrame.get(q.startFrame);need(row?.id===q.id&&n?.comparisonDomain===row.comparisonDomain,'spectral D world binding');record={...record,valid:row.valid,status:row.status,comparisonDomain:row.comparisonDomain,ratioRef:row.id};delete record.coarse;delete record.detail;}
    else if(q.scaleSeconds>1){
     const w=macroMap.get(q.scaleSeconds+':'+q.startFrame);if(w)need(w.id===q.id,'spectral macro identity');
     if(q.state==='observed'){need(w?.texture&&n,'spectral macro support missing');const o=w.texture.conditional,valid=macroDistance(w,w,'texture-conditional-detail')===0&&macroDistance(w,w,'texture-conditional-coarse')===0;
      const domain=JSON.stringify([MACRO_WORLD_VERSION,q.scaleSeconds,'conditional','observed',valid?o.comparisonDomain:'undefined-profile']);
      need(n.comparisonDomain===domain&&members.length===q.scaleSeconds,'spectral macro world binding');
      record={...record,valid,status:valid?'measured':w.level?.valid&&w.level.silence?'observed-silence':'profile-unavailable',comparisonDomain:valid?o.comparisonDomain:null,...(valid?ratios(o,true):{})};
     }
    }
    supports.push(account(record));seen++;
   }
   next=page.endSecond;onProgress?.({sourceHash:ev.sourceHash,done:next,total:Math.floor(ev.frames/rate)});await new Promise(r=>setTimeout(r,0));
  }
  need(next===Math.floor(ev.frames/rate)&&cursor===selected.length&&dRows.length===next,'spectral evidence incomplete');
  const meta=account({sourceHash:ev.sourceHash,evidenceRoot:ev.evidenceRoot,frames:ev.frames,rate,unknownTail:ev.unknownTail,knownFringeFrames:ev.frames%rate,measurement:md});sources.push({...meta,dRows,supports});
 }
 need(seen===p.support.length&&((await api.catalog()).head===revisionHash),'spectral world changed');
 const body={version:VERSION,worldRevision:revisionHash,rawAudioIncluded:false,policy:'Exact normalized in-band ratios; invalid D arrays are measured zero placeholders, not a distribution. Macro conditional ratios are not a continuous FFT. Selected D ratios are referenced by ratioRef. Missing support has null ratios. No cross-domain or cross-scale metric.',sources};
 const bodyBytes=enc.encode(JSON.stringify(body));need(bodyBytes.length<=maxBytes,'周波数観測の同梱容量を超えました。通常の世界ZIPは保存できます。');checkAbort(signal);
 const sha256=await spectralSHA(bodyBytes);need((await api.catalog()).head===revisionHash,'世界版が変わりました。');checkAbort(signal);
 return {version:VERSION,worldRevision:revisionHash,bodyBytes,sha256};
}
