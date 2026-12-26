// Temporary, recording-local view of complete one-second worker summaries.
// No recording IDs, source IO, playback, saved observation, world or clock.
export const LIVE_ACOUSTIC_VERSION='soundrium.live-acoustic-garden.v1';
const SQ2=Math.SQRT2, EPS=1e-12;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const length=a=>Math.sqrt(dot(a,a));
function probability(p,n){
 return Array.isArray(p)&&p.length===n&&p.every(x=>Number.isFinite(x)&&x>=0)&&Math.abs(p.reduce((a,b)=>a+b,0)-1)<1e-6?p.map(Math.sqrt):null;
}
const dist=(a,b)=>length(a.map((x,i)=>x-b[i]))/SQ2;
export function liveAcousticGarden(rows){
 if(!Array.isArray(rows)||rows.length>30)throw Error('観測庭の表示上限です。');
 const valid=rows.map((s,i)=>({index:i,detail:s?.valid===true?probability(s.detail,32):null,coarse:s?.valid===true?probability(s.coarse,8):null})).filter(x=>x.detail!==null);
 // Fit on the first two valid, distinct detailed observations. Equal early
 // observations do not provide a nonzero PCA direction. Never re-fit.
 const a=valid[0],b=a&&valid.find(x=>dist(x.detail,a.detail)>EPS);
 if(!b)return {version:LIVE_ACOUSTIC_VERSION,reference:null,nodes:[],unknown:rows.length-valid.length,valid:valid.length,pairs:[],newest:null};
 const center=a.detail.map((v,i)=>(v+b.detail[i])/2),delta=b.detail.map((v,i)=>v-a.detail[i]),norm=length(delta),
 axis=delta.map(v=>v/norm);
 const nodes=valid.map(v=>{
  const q=v.detail.map((x,i)=>x-center[i]),pc=dot(q,axis);
  // Rank-one PCA score and orthogonal residual length, NOT a second PC.
  const residual=length(q.map((x,i)=>x-pc*axis[i]));
  return {index:v.index,pc,residual};
 });
 const pairs=[];
 for(let i=0;i<valid.length;i++)for(let j=i+1;j<valid.length;j++){
  const u=valid[i],v=valid[j];
  pairs.push({a:u.index,b:v.index,detail:dist(u.detail,v.detail),coarse:u.coarse&&v.coarse?dist(u.coarse,v.coarse):null});
 }
 const newest=valid.at(-1)?.index??null;
 return {version:LIVE_ACOUSTIC_VERSION,reference:[a.index,b.index],nodes,unknown:rows.length-valid.length,valid:valid.length,pairs,newest};
}
export function nearestLiveAcoustic(plan){
 return plan.pairs.filter(p=>p.a===plan.newest||p.b===plan.newest).sort((a,b)=>a.detail-b.detail||a.a-b.a||a.b-b.b);
}
