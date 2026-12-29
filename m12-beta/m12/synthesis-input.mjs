// Read-only input adapter for the original Soundrium artistic terrain
// sonification. It uses exact per-support measured band masses; not a
// reconstruction of music or the source waveform, not acoustic position.
import {compileMacroObservations,macroDistance} from '../m11-live-v4/m11-g1-structure-research/macro-observer-bounded.mjs';
import {MACRO_WORLD_VERSION} from '../macro-world.mjs';
import {checkAbort} from '../long-source-io.mjs';
const need=(v,m)=>{if(!v)throw Error(m);},sum=a=>a.reduce((s,x)=>s+x,0);
function ratio(r){
 const d=r?.detail,c=r?.coarse;if(!Array.isArray(d)||d.length!==32||!Array.isArray(c)||c.length!==8||![...d,...c].every(v=>Number.isFinite(v)&&v>=0))return null;
 if(Math.abs(sum(d)-1)>1e-6||Math.abs(sum(c)-1)>1e-6||c.some((x,i)=>Math.abs(x-sum(d.slice(i*4,i*4+4)))>1e-6))return null;return {detail:[...d],coarse:[...c]};
}
export async function prepareSynthesisInput(api,{revisionHash,scaleSeconds,signal,onProgress=()=>{}}={}){
 const packet=await api.readCurrentWorld();need(packet?.revisionHash===revisionHash,'世界版が変わりました。');
 const l=packet.layers.find(x=>x.scaleSeconds===scaleSeconds);need(l&&[1,5,30].includes(scaleSeconds),'観測尺度を確認してください。');
 const cat=await api.catalog();need(cat.head===revisionHash,'世界版が変わりました。');
 const ns=new Map(l.nodes.map(n=>[n.id,n])),forms=new Map(l.scene.nodes.map(n=>[n.id,n])),sources=new Map(cat.sources.map(s=>[s.sourceHash,s])),rows=[];
 const bySource=new Map();for(const q of packet.support){if(q.scaleSeconds!==scaleSeconds||q.state!=='observed'||!ns.get(q.id)?.comparable||!forms.get(q.id)?.form)continue;const a=bySource.get(q.sourceHash)??[];a.push(q);bySource.set(q.sourceHash,a);}
 let count=0;for(const ev of packet.sourceEvidence){checkAbort(signal);const src=sources.get(ev.sourceHash),selected=(bySource.get(ev.sourceHash)??[]).sort((a,b)=>a.startFrame-b.startFrame);
  need(src?.state==='observed'&&src.evidenceRoot===ev.evidenceRoot,'元音の観測根拠が変わりました。');if(!selected.length)continue;
  let cursor=0,next=0;
  for await(const page of api.verifiedPages(ev.sourceHash,ev.evidenceRoot,{signal})){
   checkAbort(signal);need(page.startSecond===next,'観測ページが一致しません。');
   const ordered=[...page.fragments].sort((a,b)=>a.startFrame-b.startFrame),wanted=[];while(cursor<selected.length&&selected[cursor].startFrame<page.endSecond*ev.rate){const q=selected[cursor++];need(q.startFrame>=page.startSecond*ev.rate&&q.endFrame<=page.endSecond*ev.rate,'観測区間がページをまたいでいます。');wanted.push(q);}
   const d=new Map(ordered.map(r=>[r.id,r])),m=new Map();
   if(scaleSeconds>1&&wanted.length){const x=compileMacroObservations(ordered,{scales:[scaleSeconds],sourceMetadataByHash:{[ev.sourceHash]:{hash:ev.sourceHash,sourceRate:ev.rate,frameCount:ev.frames}}});for(const w of x.windows)m.set(w.id,w);}
   for(const q of wanted){const n=ns.get(q.id),f=forms.get(q.id),e=f.evidence;let p;
    if(scaleSeconds===1){const r=d.get(q.id);need(r?.valid===true&&r.comparisonDomain===n.comparisonDomain&&r.startFrame===q.startFrame&&r.endFrame===q.endFrame,'音の詳細区間が一致しません。');p=ratio(r);}
    else{const w=m.get(q.id),c=w?.texture?.conditional;need(w&&macroDistance(w,w,'texture-conditional-detail')===0&&macroDistance(w,w,'texture-conditional-coarse')===0&&n.comparisonDomain===JSON.stringify([MACRO_WORLD_VERSION,scaleSeconds,'conditional','observed',c.comparisonDomain]),'音の広い観測区間が一致しません。');p=ratio(c);}
    need(p&&n.position.every(Number.isFinite),'音の帯域根拠が不完全です。');
    rows.push({id:q.id,sourceHash:q.sourceHash,x:n.position[0],y:n.position[1],z:n.position[2],zone:n.zone,valid:true,notComparable:false,recipe:{family:f.form.family},...p,observers:{motion:e.motion?.withinTV===null?null:{meanTV:e.motion?.withinTV},shape:e.shape?{contrast:e.shape.contrast}:null,morphology:e.morphology??null}});
   }next=page.endSecond;onProgress({sourceHash:ev.sourceHash,done:next,total:Math.floor(ev.frames/ev.rate)});
   await new Promise(r=>setTimeout(r,0));
  }
  need(cursor===selected.length,'観測区間が不足しています。');count++;
 }
 need(rows.length===Array.from(bySource.values()).reduce((n,a)=>n+a.length,0)&&((await api.catalog()).head===revisionHash),'世界の観測根拠が変わりました。');
 return {revisionHash,scaleSeconds,rows,eligible:rows.length,excluded:l.nodes.length-rows.length,sources:count,artistic:true};
}
