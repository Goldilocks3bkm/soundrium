// Original recording time order. No acoustic graph, no physical walking claim,
// no source playback, persistence, or score changes.
export const RECORDED_ROUTE_VERSION='soundrium.recorded-time-route.v1';
const F=Number.isFinite,I=Number.isSafeInteger,H=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function buildRecordedRoute({asset,world,hiddenSources=[]}={}){
 const a=asset?.analysis,sourceHash=asset?.hash,rate=a?.sampleRate,extent=a?.frameCount;
 if(!H(sourceHash)||a?.hash!==sourceHash||!I(rate)||rate<=0||!I(extent)||extent<0||!Array.isArray(a.fragments)||a.fragments.length>360)return {version:RECORDED_ROUTE_VERSION,valid:false,reason:'source ledger unavailable'};
 if(hiddenSources.includes(sourceHash))return {version:RECORDED_ROUTE_VERSION,valid:false,reason:'source hidden'};
 const byId=new Map((world?.nodes??[]).filter(n=>n.sourceHash===sourceHash).map(n=>[n.id,n]));
 const rows=a.fragments.slice().sort((p,q)=>p.startFrame-q.startFrame),seen=new Set();
 const segments=[],links=[],unplaced=[],gaps=[];let run=[],last=null,lastEnd=0;
 const flush=()=>{if(run.length)segments.push(run);run=[];last=null;};
 for(const f of rows){
  const s=f.startFrame,t=f.endFrame;
  if(!I(s)||!I(t)||s<lastEnd||s<0||t!==s+rate||s%rate!==0||t>extent||f.id!==sourceHash+':'+s+':'+t||seen.has(f.id)||f.numericOnly===true||f.sourceHash&&f.sourceHash!==sourceHash)return {version:RECORDED_ROUTE_VERSION,valid:false,reason:'conflicting or noncanonical source ledger'};
  seen.add(f.id);
  if(s>lastEnd){gaps.push({startFrame:lastEnd,endFrame:s,reason:'not in complete 1s ledger'});flush();}
  lastEnd=t;
  if(f.gapWithin||f.partial||f.missing||f.deviceMuted){
   gaps.push({startFrame:s,endFrame:t,reason:'source support unavailable'});flush();continue;
  }
  const n=byId.get(f.id);
  if(!n||n.numericOnly!==false||n.sourceHash!==sourceHash||n.startFrame!==s||n.endFrame!==t||n.notComparable||n.valid!==true||![n.x,n.y,n.z].every(F)){
   unplaced.push({id:f.id,startFrame:s,endFrame:t,reason:'observed interval lacks visible placement'});flush();continue;
  }
  const q={id:f.id,startFrame:s,endFrame:t,position:[n.x,n.y,n.z]};
  if(last&&(last.endFrame!==q.startFrame||f.gapBefore||last.gapAfter)){
   gaps.push({startFrame:s,endFrame:s,reason:'explicit acquisition discontinuity'});flush();
  }
  if(last)links.push({a:last.id,b:q.id,sourceHash,fromFrame:last.startFrame,toFrame:q.startFrame,kind:'source-time-order-not-acoustic-edge'});
  run.push(q);last={...q,gapAfter:!!f.gapAfter};
 }
 flush();
 if(lastEnd<extent)gaps.push({startFrame:lastEnd,endFrame:extent,reason:'tail without complete 1s placement'});
 return {version:RECORDED_ROUTE_VERSION,valid:true,sourceHash,rate,extent,segments,links,unplaced,gaps,
  interpretation:'only original recorded-time order mapped to existing display coordinates; not physical location or acoustic near relation'};
}
