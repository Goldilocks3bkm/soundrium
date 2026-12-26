// Independent coordinate views. No changes to measured Texture coordinates,
// calibration, relations, source intervals, or the original comparison lens.
export const PLACEMENT_VERSION='soundrium.placement-lenses.v1';
export const PLACEMENT_LENSES=Object.freeze([
 {id:'shape-envelope',label:'時間包絡の世界',basis:'20 peak-normalized RMS values'},
 {id:'morphology-hpr',label:'横・縦・残差の形の世界',basis:'sqrt H/P/R'},
 {id:'motion-tv',label:'変化量の世界',basis:'mean TV, scalar'},
 {id:'level-rms',label:'音量の世界',basis:'raw linear RMS, scalar'},
 {id:'recurrence-rate',label:'再帰率の世界',basis:'RR'},
 {id:'recurrence-rqa3',label:'再帰構造の世界',basis:'RR/DET/LAM'},
 {id:'prediction-errors',label:'過去基準との差の世界',basis:'two errors'}
].map(Object.freeze));
const EPS=1e-12,F=Number.isFinite,limits=[35,12,35],clip=(x,a,b)=>Math.max(a,Math.min(b,x)),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const ids=new Set(PLACEMENT_LENSES.map(x=>x.id)),order=(a,b)=>String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0;
const key=(lens,domain)=>JSON.stringify([PLACEMENT_VERSION,lens,domain]);
function vector(f,lens,options){
 const v=options.comparisonVector(f,lens==='motion-tv'?'motion-signed':lens,{structureVector:options.structureVector});
 if(!v?.valid)return {ok:false,reason:v?.reason??'unknown comparison observation'};
 let x=Array.from(v.values);
 if(lens==='morphology-hpr')x=x.map(z=>Math.sqrt(Math.max(0,z)));
 if(lens==='motion-tv'){
  // Existing motion-signed validates complete trajectory and support. Use
  // measured summary of that same support as a DIFFERENT, scalar view.
  const mean=x.reduce((s,z)=>s+Math.abs(z),0)/(2*(x.length/32));
  if(!F(mean)||Math.abs(mean-f.observers?.motion?.meanTV)>1e-7)return {ok:false,reason:'inconsistent mean TV'};
  x=[mean];
 }
 if(!x.length||x.length>64||!x.every(F))return {ok:false,reason:'unsupported placement dimensions'};
 return {ok:true,x,domain:key(lens,v.domain),metricDomain:v.domain,sourceSupport:v.support,reason:null};
}
function eigen(M){
 const n=M.length,A=M.map(r=>r.slice()),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));
 for(let it=0;it<64*n*n;it++){
  let p=0,q=0,best=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(A[i][j])>best){p=i;q=j;best=Math.abs(A[i][j]);}
  if(best<1e-14)break;
  const a=A[p][p],b=A[q][q],c=A[p][q],ang=.5*Math.atan2(2*c,b-a),cs=Math.cos(ang),sn=Math.sin(ang);
  for(let k=0;k<n;k++)if(k!==p&&k!==q){const x=A[k][p],y=A[k][q];A[k][p]=A[p][k]=cs*x-sn*y;A[k][q]=A[q][k]=sn*x+cs*y;}
  A[p][p]=cs*cs*a-2*cs*sn*c+sn*sn*b;A[q][q]=sn*sn*a+2*cs*sn*c+cs*cs*b;A[p][q]=A[q][p]=0;
  for(let k=0;k<n;k++){const x=V[k][p],y=V[k][q];V[k][p]=cs*x-sn*y;V[k][q]=sn*x+cs*y;}
 }
 return Array.from({length:n},(_,i)=>{let v=V.map(r=>r[i]),j=0;for(let k=1;k<n;k++)if(Math.abs(v[k])>Math.abs(v[j])+EPS)j=k;if(v[j]<0)v=v.map(x=>-x);return {v,value:Math.max(0,A[i][i]),i}}).sort((a,b)=>b.value-a.value||a.i-b.i);
}
function project(x,c){
 const d=x.map((v,i)=>v-c.center[i]);
 // First PC→x, second→z, third→y. Rank-one features remain a line;
 // no invented three-dimensional structure.
 return [0,2,1].map(i=>i<c.basis.length?dot(d,c.basis[i]):0);
}
function fit(rows,lens,domain){
 const sorted=rows.slice().sort(order),m=rows.length,n=sorted[0].v.x.length;
 const center=Array.from({length:n},(_,i)=>sorted.reduce((s,r)=>s+r.v.x[i],0)/m);
 const cov=Array.from({length:n},()=>Array(n).fill(0));
 for(const r of sorted){const x=r.v.x.map((v,i)=>v-center[i]);for(let i=0;i<n;i++)for(let j=i;j<n;j++)cov[i][j]+=x[i]*x[j]/Math.max(1,m-1);}
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)cov[j][i]=cov[i][j];
 const eig=eigen(cov),rank=eig.filter(e=>e.value>1e-12).length,basis=eig.slice(0,Math.min(3,rank)).map(e=>e.v);
 const values=sorted.map(r=>project(r.v.x,{center,basis}));
 const bounds=Array.from({length:3},(_,i)=>values.reduce((s,x)=>Math.max(s,Math.abs(x[i])),1e-3));
 return {version:PLACEMENT_VERSION,lens,domain,dimension:n,referenceCount:m,referenceIds:sorted.map(r=>r.id),center,basis,bounds,rank,eigenvalues:eig.map(e=>e.value),threshold:null,calibrated:false};
}
function validCalibration(c,lens,domain,n){
 if(c?.version!==PLACEMENT_VERSION||c.lens!==lens||c.domain!==domain||c.dimension!==n||c.threshold!==null||
 !Array.isArray(c.center)||c.center.length!==n||!c.center.every(F)||!Array.isArray(c.basis)||c.basis.length>3||
 !c.basis.every(v=>Array.isArray(v)&&v.length===n&&v.every(F))||!Array.isArray(c.bounds)||c.bounds.length!==3||!c.bounds.every(x=>F(x)&&x>0))throw new TypeError('Invalid independent placement calibration');
 for(let i=0;i<c.basis.length;i++)for(let j=i;j<c.basis.length;j++)if(Math.abs(dot(c.basis[i],c.basis[j])-(i===j?1:0))>1e-7)throw new TypeError('Placement basis not orthonormal');
}
function textureGeometry(f,t){
 if(t?.geometry)return {...t.geometry,degree:0};
 const p=Array.isArray(f.detail)&&f.detail.length===32&&f.detail.every(x=>F(x)&&x>=0)&&Math.abs(f.detail.reduce((a,b)=>a+b,0)-1)<1e-6?f.detail:null;
 if(!p)return {degree:0,seed:0};
 const c=p.reduce((s,x,i)=>s+x*i/31,0),e=-p.reduce((s,x)=>s+(x>0?x*Math.log(x):0),0)/Math.log(32);
 let seed=2166136261;for(const x of String(f.id)){seed=Math.imul(seed^x.charCodeAt(0),16777619)>>>0;}
 return {spectralCentroid:c,spectralEntropy:e,spectralSpread:Math.sqrt(p.reduce((s,x,i)=>s+x*(i/31-c)**2,0)),degree:0,seed};
}
export function compilePlacementLens(fragments,{lens,calibrationByDomain={},hiddenSourceHashes=[],comparisonVector,structureVector,textureNodes=[]}={}){
 if(!ids.has(lens)||!Array.isArray(fragments)||typeof comparisonVector!=='function')throw new TypeError('Independent placement lens/options unavailable');
 const opt={comparisonVector,structureVector},hidden=new Set(hiddenSourceHashes),textureMap=new Map(textureNodes.map(n=>[n.id,n])),seen=new Set(),groups=new Map(),all=[],events=[];
 const next=Object.assign(Object.create(null),calibrationByDomain);
 for(const f of fragments){
  if(typeof f?.id!=='string'||seen.has(f.id))throw new TypeError('Duplicate/missing observation ID');
  seen.add(f.id);const v=vector(f,lens,opt),t=textureMap.get(f.id),geo=textureGeometry(f,t);
  const n={...f,id:f.id,x:null,y:null,z:null,zone:null,notComparable:true,neighbors:[],neighborDistances:[],geometry:geo,palette:t?.palette??geo.spectralCentroid??null,displayClamped:false,
   placementLens:lens,placementDomain:v.domain??null,placementReason:v.reason,textureCoordinates:t&&!t.notComparable?[t.x,t.y,t.z]:null};
  // valid now describes availability of this placement, not texture validity.
  n.textureValid=f.valid;n.valid=v.ok;
  all.push(n);
  if(v.ok){if(!groups.has(v.domain))groups.set(v.domain,[]);groups.get(v.domain).push({id:f.id,v,n});}
 }
 const domains=[];
 for(const [domain,rows] of groups){
  const old=next[domain];if(old)validCalibration(old,lens,domain,rows[0].v.x.length);
  const boot=old?.referenceCount===1&&rows.length>=2,c=!old||boot?fit(rows,lens,domain):old;
  if(!old||boot)events.push({domain,reason:boot?'bootstrap-1-to-2':'initial-reference',referenceCount:c.referenceCount});
  next[domain]=c;
  for(const {v,n} of rows){
   const raw=project(v.x,c).map((z,i)=>z/c.bounds[i]*limits[i]),p=raw.map((z,i)=>clip(z,-limits[i],limits[i]));
   [n.x,n.y,n.z]=p;n.zone=n.y>3?'sky':n.y< -3?'ground':'horizon';n.notComparable=false;
   n.displayClamped=raw.some((z,i)=>Math.abs(z-p[i])>1e-9);
  }
  domains.push({domain,calibration:c,totalNodes:rows.length,visibleNodes:rows.filter(r=>!hidden.has(r.n.sourceHash)).length});
 }
 const nodes=all.filter(n=>!hidden.has(n.sourceHash)),zones={ground:0,sky:0,horizon:0};
 for(const n of nodes)if(!n.notComparable)zones[n.zone]++;
 const descriptor=PLACEMENT_LENSES.find(x=>x.id===lens);
 const units=lens==='level-rms'?'linear FS RMS':lens==='morphology-hpr'?'Hellinger':lens==='motion-tv'?'absolute mean TV difference':'fixed normalised RMS Euclidean';
 const stats={version:PLACEMENT_VERSION,lens,label:descriptor.label,featureBasis:descriptor.basis,metricUnits:units,appearanceUsesTexture:true,sessionView:true,persistentCalibration:false,threshold:null,calibrated:false,uncalibrated:true,
  referenceCount:domains.reduce((s,x)=>s+x.calibration.referenceCount,0),comparableNodes:nodes.filter(n=>!n.notComparable).length,notComparableNodes:nodes.filter(n=>n.notComparable).length,
  zones,displayClampedNodes:nodes.filter(n=>n.displayClamped).length,nearPairs:0,edgesDefined:false,
  projectionRank:domains.length===1?domains[0].calibration.rank:null,projection:'independent fixed feature PCA; no threshold or measured edges',domains,calibrationEvents:events,domainCount:domains.length,
  totalNodes:all.length,hiddenNodes:all.length-nodes.length};
 return {world:{nodes,edges:[],allEdges:[],calibration:null,stats},calibrationByDomain:next};
}
/** Exact independent distance ranking at a selected anchor. No threshold.
 * For scalar Motion TV this is absolute difference of the mean TV, NOT the
 * directional Motion-signed lens in the regular comparison catalog.
 */
export function rankPlacementNeighbors(fragments,anchorId,{lens,comparisonVector,structureVector,hiddenSourceHashes=[],limit=8}={}){
 if(!ids.has(lens)||typeof comparisonVector!=='function'||!Number.isSafeInteger(limit)||limit<0)throw new TypeError('Invalid placement ranking options');
 const opts={comparisonVector,structureVector},a=fragments.find(f=>f.id===anchorId),av=a?vector(a,lens,opts):null,hidden=new Set(hiddenSourceHashes),all=[],excluded=[];
 for(const f of fragments){
  if(f.id===anchorId)continue;
  const v=vector(f,lens,opts),visible=!hidden.has(f.sourceHash);
  if(!av?.ok||!v.ok||v.domain!==av.domain||v.x.length!==av.x.length){excluded.push({id:f.id,visible,reason:!av?.ok?'anchor unavailable':!v.ok?v.reason:'incompatible placement comparison definition'});continue;}
  const sq=v.x.reduce((s,x,i)=>s+(x-av.x[i])**2,0);
  const distance=lens==='morphology-hpr'?Math.sqrt(sq/2):Math.sqrt(sq/v.x.length);
  all.push({id:f.id,distance,visible,sourceHash:f.sourceHash??null,evidence:{anchor:av.sourceSupport,candidate:v.sourceSupport}});
 }
 all.sort((a,b)=>a.distance-b.distance||order(a,b));let rank=0,last;
 all.forEach((v,i)=>{if(i===0||v.distance!==last)rank=i+1;last=v.distance;v.rank=rank;});
 return {lens,anchorId,anchorAvailable:av?.ok===true,threshold:null,calibrated:false,relationKind:'exact independent distance ranking, no graph threshold',all,visible:all.filter(x=>x.visible).slice(0,limit),excluded,
  comparableCount:all.length,visibleComparableCount:all.filter(x=>x.visible).length,excludedCount:excluded.length};
}
