// Validate a bounded excerpt of the committed / verified-page short ledger.
// No source edits or spectral reanalysis; the existing probe reads exact PCM.
import {multiscaleDistance,MULTISCALE_VERSION,SCALE_CONFIG} from './multiscale-analysis.mjs';
const int=Number.isSafeInteger,F=Number.isFinite;
const near=(a,b)=>F(a)&&F(b)&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b));
const blocked=f=>!!(f?.gapWithin||f?.partial||f?.missing||f?.deviceMuted);
const fail=t=>{throw Error(t)};
export const SHORT_PROBE_CONTEXT_VERSION='soundrium.observer-probe.short-context.v1';
export function makeShortProbeContext(target,rows=[],origin='verified-page'){
 if(!target||![50,250].includes(target.scaleMs)||!['stored-tail','verified-page'].includes(origin))throw Error('短窓の原支持がありません。');
 const history=Array.from(rows).filter(r=>r&&r.sourceHash===target.sourceHash&&r.scaleMs===target.scaleMs&&r.startFrame<target.startFrame)
  .sort((a,b)=>a.startFrame-b.startFrame).slice(-20);
 return {version:SHORT_PROBE_CONTEXT_VERSION,origin,target,history};
}
function support(s,r,m){
 return !!s&&s.sourceHash===m.sourceHash&&s.sourceRate===m.sourceRate&&s.rateDomain===m.sourceRate&&
 s.startFrame===r.startFrame&&s.endFrame===r.endFrame&&s.nominalScaleMs===r.scaleMs&&
 near(s.durationSeconds,(r.endFrame-r.startFrame)/m.sourceRate)&&s.coverage==='complete nominal nonoverlapping window, no padding/resampling';
}
function rowGeometry(r,m,ms,parentRows){
 if(!r||r.numericOnly!==false||r.levelOnly||blocked(r)||r.sourceHash!==m.sourceHash||r.scaleMs!==ms||!int(r.startFrame)||!int(r.endFrame)||r.endFrame<=r.startFrame||r.endFrame>m.sourceFrameCount)return null;
 const i=Math.round(r.startFrame*1000/(m.sourceRate*ms)),a=Math.floor(i*m.sourceRate*ms/1000),b=Math.floor((i+1)*m.sourceRate*ms/1000);
 if(!int(i)||i<0||r.startFrame!==a||r.endFrame!==b||(i+1)*ms*m.sourceRate>m.sourceFrameCount*1000||
 r.id!==m.sourceHash+':'+ms+'ms:'+a+':'+b||!near(r.start,a/m.sourceRate)||!near(r.end,b/m.sourceRate)||
 !support(r.support,r,m)||!Array.isArray(r.parents))return null;
 // One complete source-parent or a true unparented tail; no fabricated parent.
 const parentEnd=Math.floor(m.sourceFrameCount/m.sourceRate)*m.sourceRate;
 let gapBefore=!!r.gapBefore,gapAfter=!!r.gapAfter;
 if(b<=parentEnd){
  const p0=Math.floor(a/m.sourceRate)*m.sourceRate,p1=p0+m.sourceRate,id=m.sourceHash+':'+p0+':'+p1;
  const all=parentRows.filter(p=>p?.id===id),p=all[0];
  if(all.length!==1||!p||p.numericOnly===true||p.sourceHash&&p.sourceHash!==m.sourceHash||
   blocked(p)||p.startFrame!==p0||p.endFrame!==p1||!near(p.start,p0/m.sourceRate)||!near(p.end,p1/m.sourceRate)||
   a<p0||b>p1||r.parents.length!==1||r.parents[0].id!==id||r.parents[0].relation!=='contained-in-parent')return null;
  if(a===p0)gapBefore||=!!p.gapBefore;
  if(b===p1)gapAfter||=!!p.gapAfter;
 }else if(a<parentEnd||r.parents.length!==0)return null;
 // Original short-ledger Level is already present, even where Texture is undefined.
 // The independent source probe will measure from PCM rather than trusting this value.
 const cfg=SCALE_CONFIG[ms],win=Math.round(m.sourceRate*cfg.frameMs/1000),hop=Math.round(m.sourceRate*cfg.hopMs/1000),fft=2**Math.ceil(Math.log2(win));
 const expectedDomain=MULTISCALE_VERSION+'|fs='+m.sourceRate+'|scaleMs='+ms+'|supportFrames='+(b-a)+'|band=20:'+Math.min(7000,m.sourceRate/2)+'|w='+win+'|hop='+hop+'|fft='+fft+'|shapeBinMs='+cfg.shapeBinMs;
 const l=r.level;
 if(r.comparisonDomain!==expectedDomain||!l||l.valid!==true||
   l.version!==MULTISCALE_VERSION||l.domain!=='level|'+r.comparisonDomain||!support(l.support,r,m)||
   !F(l.rms)||l.rms<0||!F(l.peak)||l.peak<l.rms-1e-9||
   !F(l.referenceOverFraction)||l.referenceOverFraction<0||l.referenceOverFraction>1||
   l.silence!==(l.rms===0)||(l.rms===0?(l.rmsDb!==null||l.crest!==null):(!near(l.rmsDb,20*Math.log10(l.rms))||!near(l.crest,l.peak/l.rms))))return null;
 const valid=multiscaleDistance(r,r,'texture-detail')===0;
 return {id:r.id,...m,scaleMs:ms,startFrame:a,endFrame:b,numericOnly:false,
  domain:valid?r.texture.domain:null,distribution:valid?r.texture.detail:null,valid,memberIds:[r.id],parentIds:r.parents.map(p=>p.id),
  gapBefore,gapAfter,storedLevel:{rms:l.rms,peak:l.peak,referenceOverFraction:l.referenceOverFraction}};
}
export function selectShortProbeWindow(context,parentRows,meta,targetId,scaleMs){
 if(!context||context.version!==SHORT_PROBE_CONTEXT_VERSION||!['stored-tail','verified-page'].includes(context.origin)||!Array.isArray(context.history)||context.history.length>20||
  !Array.isArray(parentRows)||parentRows.length>360||![50,250].includes(scaleMs))fail('短窓台帳の版・観測範囲が不正です。');
 if(context.target?.id!==targetId)fail('選択した短窓と原支持IDが一致しません。');
 const target=rowGeometry(context.target,meta,scaleMs,parentRows);
 if(!target)fail('選択した短窓の完全な原支持を確認できません。残余・欠測・偽親IDは補いません。');
 if(context.origin==='stored-tail'&&target.parentIds.length)fail('末尾台帳にあるはずのない親付き短窓です。');
 const seen=new Set([targetId]),past=[];
 let last=-1;
 for(const r of context.history){
  if(!r||seen.has(r.id)||r.startFrame<=last||r.endFrame>target.startFrame)fail('短窓履歴の順序・重複が不正です。');
  seen.add(r.id);last=r.startFrame;
  // Explicit invalid row terminates continuity; no scan through gaps.
  const q=rowGeometry(r,meta,scaleMs,parentRows);
  if(context.origin==='stored-tail'&&q?.parentIds.length)fail('末尾履歴に親付き短窓があります。');
  past.push(q);
 }
 return {target,past,origin:context.origin};
}
