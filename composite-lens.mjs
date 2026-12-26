// Independent, ephemeral design ruler. No modification of original acoustic
// graph, original calibration, raw observations, WAV, playback or score.
import {comparisonVector} from './comparison-lenses.mjs';
export const COMPOSITE_VERSION='soundrium.composite-placement.v1';
export const COMPONENTS=Object.freeze([
 {id:'texture',label:'音色',metric:'detail32 Hellinger',dimension:32},
 {id:'shape',label:'時間包絡',metric:'20 RMS-normalized envelope Euclidean',dimension:20},
 {id:'hpr',label:'横・縦・残差',metric:'HPR Hellinger',dimension:3},
 {id:'motion',label:'帯域変化量',metric:'absolute mean TV difference',dimension:1},
 {id:'level',label:'音量',metric:'absolute difference of r/(1+r), r=raw linear FS RMS',dimension:1}
].map(Object.freeze));
export const DEFAULT_WEIGHTS=Object.freeze({texture:40,shape:25,hpr:20,motion:10,level:5});
const F=Number.isFinite, sum=a=>a.reduce((s,x)=>s+x,0),dot=(a,b)=>sum(a.map((x,i)=>x*b[i])),d2=(a,b)=>sum(a.map((x,i)=>(x-b[i])**2));
const arr=a=>Array.isArray(a)||ArrayBuffer.isView(a)?Array.from(a):null, clip=(x,a,b)=>Math.max(a,Math.min(b,x)),EPS=1e-12;
const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
export function canonicalWeights(weights){
 if(!weights||typeof weights!=='object'||Array.isArray(weights)||Object.keys(weights).some(k=>!COMPONENTS.some(c=>c.id===k)))throw new TypeError('複合定規の重みが不正です。');
 const clean=Object.fromEntries(COMPONENTS.map(c=>[c.id,weights[c.id]??0]));
 if(Object.values(clean).some(x=>!Number.isInteger(x)||x<0||x>100)||sum(Object.values(clean))!==100)throw new RangeError('重みは整数％で合計100にしてください。');
 return clean;
}
export const weightKey=w=>JSON.stringify([COMPOSITE_VERSION,canonicalWeights(w)]);
function support(f){
 const rate=f?.endFrame-f?.startFrame;
 if(!Number.isSafeInteger(rate)||rate<=0||!Number.isSafeInteger(f.startFrame)||f.startFrame<0||
   !Number.isSafeInteger(f.endFrame)||f.startFrame%rate!==0||!F(f.start)||!F(f.end)||
   Math.abs(f.start-f.startFrame/rate)>1e-8||Math.abs(f.end-f.endFrame/rate)>1e-8||
   typeof f.comparisonDomain!=='string'||!f.comparisonDomain||f.gapWithin||f.partial||f.missing||f.deviceMuted)return null;
 const numericOnly=f.numericOnly===true;
 if(!numericOnly&&(!/^[0-9a-f]{64}$/.test(f.sourceHash??'')||f.id!==f.sourceHash+':'+f.startFrame+':'+f.endFrame))return null;
 return {rate,scaleSeconds:1,numericOnly,sourceHash:numericOnly?null:f.sourceHash,startFrame:f.startFrame,endFrame:f.endFrame,domain:f.comparisonDomain};
}
const probability=(p,n)=>p?.length===n&&p.every(x=>F(x)&&x>=0&&x<=1+1e-8)&&Math.abs(sum(p)-1)<1e-7;
function component(f,c,s){
 if(c==='texture'){
  const p=arr(f.detail),coarse=arr(f.coarse);
  if(f.valid!==true||!probability(p,32)||coarse&&(!probability(coarse,8)||coarse.some((x,i)=>Math.abs(x-sum(p.slice(4*i,4*i+4)))>1e-7)))return null;
  return {values:p.map(x=>Math.sqrt(x/sum(p)/2)),domain:JSON.stringify(['texture.detail32.H.v1',s.domain,s.rate,1]),observerVersion:'m0.texture-detail.v1'};
 }
 const id={shape:'shape-envelope',hpr:'morphology-hpr',motion:'motion-signed',level:'level-rms'}[c],v=comparisonVector(f,id);
 if(!v.valid)return null;
 let values=Array.from(v.values);
 if(c==='shape')values=values.map(x=>x/Math.sqrt(20));
 else if(c==='hpr')values=values.map(x=>Math.sqrt(Math.max(0,x)/2));
 else if(c==='motion'){
  const tv=sum(values.map(Math.abs))/(2*(values.length/32));
  if(!F(tv)||Math.abs(tv-f.observers?.motion?.meanTV)>1e-7||tv<0||tv>1+1e-8)return null;
  values=[tv];
 }else if(c==='level'){
  // Monotone bounded mapping, unlike clipping values above full scale.
  // Stable arithmetic for huge finite values; max mathematically <1.
  const r=values[0];values=[r<=1?r/(1+r):1-1/(1+r)];
 }
 return {values,domain:v.domain,observerVersion:v.observerVersion};
}
export function compositeVector(f,weights=DEFAULT_WEIGHTS){
 const w=canonicalWeights(weights),s=support(f);
 if(!s)return {valid:false,domain:null,reason:'完全な1秒の原支持が確認できません。',missing:[],values:null};
 const values=[],parts=[],missing=[];
 for(const c of COMPONENTS){
  if(!w[c.id])continue;
  const p=component(f,c.id,s);
  if(!p||p.values.length!==c.dimension||!p.values.every(F)){missing.push(c.id);continue;}
  const z=Math.sqrt(w[c.id]/100),first=values.length;
  values.push(...p.values.map(x=>x*z));
  parts.push({id:c.id,weightPercent:w[c.id],start:first,end:values.length,domain:p.domain,observerVersion:p.observerVersion});
 }
 if(missing.length)return {valid:false,domain:null,reason:'選択成分の観測不足',missing,values:null,support:s};
 const domain=JSON.stringify([COMPOSITE_VERSION,w,s.numericOnly,s.domain,s.rate,1,parts.map(p=>[p.id,p.domain])]);
 return {valid:true,weights:w,values,parts,domain,support:s,reason:null,missing:[]};
}
function compare(x,y){
 if(!x?.valid||!y?.valid||x.domain!==y.domain||x.values.length!==y.values.length)return null;
 const components=x.parts.map(p=>{const weightedSquared=d2(x.values.slice(p.start,p.end),y.values.slice(p.start,p.end));return {id:p.id,weightPercent:p.weightPercent,distance:Math.sqrt(weightedSquared/(p.weightPercent/100)),weightedSquared}});
 return {distance:Math.sqrt(sum(components.map(p=>p.weightedSquared))),components};
}
export function compositeDistance(a,b,weights=DEFAULT_WEIGHTS){
 const x=compositeVector(a,weights),y=compositeVector(b,weights),d=compare(x,y);
 return {valid:!!d,distance:d?.distance??null,components:d?.components??null,domain:d?x.domain:null,threshold:null,calibrated:false,reason:d?null:!x.valid?x.reason:!y.valid?y.reason:'互換性のない観測定義'};
}
function rowsOf(fragments,weights){
 if(!Array.isArray(fragments))throw TypeError('観測列が不正です。');
 const seen=new Set();return fragments.map(f=>{
  if(typeof f?.id!=='string'||seen.has(f.id))throw TypeError('観測ID重複または欠落');
  seen.add(f.id);return {id:f.id,f,v:compositeVector(f,weights)};
 });
}
// Cyclic Jacobi sweeps avoid repeatedly scanning the matrix for a maximum
// between rotations. 57-dimensional covariance, ≤48 sweeps, deterministic.
function eigen(M){
 const n=M.length,A=M.map(r=>r.slice()),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));
 let converged=false;
 for(let sweep=0;sweep<48;sweep++){
  let largest=0;
  for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
   const c=A[p][q];largest=Math.max(largest,Math.abs(c));if(Math.abs(c)<1e-14)continue;
   const a=A[p][p],b=A[q][q],ang=.5*Math.atan2(2*c,b-a),cs=Math.cos(ang),sn=Math.sin(ang);
   for(let k=0;k<n;k++)if(k!==p&&k!==q){const x=A[k][p],y=A[k][q];A[k][p]=A[p][k]=cs*x-sn*y;A[k][q]=A[q][k]=sn*x+cs*y;}
   A[p][p]=cs*cs*a-2*cs*sn*c+sn*sn*b;A[q][q]=sn*sn*a+2*cs*sn*c+cs*cs*b;A[p][q]=A[q][p]=0;
   for(let k=0;k<n;k++){const x=V[k][p],y=V[k][q];V[k][p]=cs*x-sn*y;V[k][q]=sn*x+cs*y;}
  }
  if(largest<1e-12){converged=true;break;}
 }
 if(!converged)throw Error('複合地図の投影が収束しませんでした。');
 return Array.from({length:n},(_,i)=>{
  let v=V.map(row=>row[i]),j=0;for(let k=1;k<n;k++)if(Math.abs(v[k])>Math.abs(v[j])+EPS)j=k;
  if(v[j]<0)v=v.map(x=>-x);return {v,value:Math.max(0,A[i][i]),i};
 }).sort((a,b)=>b.value-a.value||a.i-b.i);
}
function project(x,c){
 const d=x.map((v,i)=>v-c.center[i]);return [0,2,1].map(i=>c.basis[i]?dot(d,c.basis[i]):0);
}
function fit(rows,domain){
 const sorted=rows.slice().sort(order),n=sorted[0].v.values.length,m=sorted.length,center=Array.from({length:n},(_,i)=>sum(sorted.map(r=>r.v.values[i]))/m),cov=Array.from({length:n},()=>Array(n).fill(0));
 for(const r of sorted){const x=r.v.values.map((v,i)=>v-center[i]);for(let i=0;i<n;i++)for(let j=i;j<n;j++)cov[i][j]+=x[i]*x[j]/Math.max(1,m-1);}
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)cov[j][i]=cov[i][j];
 const eig=eigen(cov),rank=eig.filter(e=>e.value>1e-12).length,basis=eig.slice(0,Math.min(3,rank)).map(e=>e.v);
 const pp=sorted.map(r=>project(r.v.values,{center,basis})),bounds=[0,1,2].map(i=>Math.max(.001,...pp.map(p=>Math.abs(p[i]))));
 return {version:COMPOSITE_VERSION,domain,dimension:n,referenceCount:m,referenceIds:sorted.map(r=>r.id),center,basis,bounds,rank,eigenvalues:eig.map(e=>e.value),threshold:null,calibrated:false};
}
function validate(c,domain,n){
 if(c?.version!==COMPOSITE_VERSION||c.domain!==domain||c.dimension!==n||c.threshold!==null||!Number.isInteger(c.referenceCount)||c.referenceCount<1||
   !Array.isArray(c.center)||c.center.length!==n||!c.center.every(F)||!Array.isArray(c.basis)||c.basis.length>3||
   !c.basis.every(v=>Array.isArray(v)&&v.length===n&&v.every(F))||!Array.isArray(c.bounds)||c.bounds.length!==3||!c.bounds.every(x=>F(x)&&x>0))throw TypeError('複合定規の固定投影が不正です。');
 for(let i=0;i<c.basis.length;i++)for(let j=i;j<c.basis.length;j++)if(Math.abs(dot(c.basis[i],c.basis[j])-(i===j?1:0))>1e-7)throw TypeError('投影軸が正規直交ではありません。');
}
function textureGeometry(f,t){
 if(t?.geometry)return {...t.geometry,degree:0};
 const p=arr(f.detail);if(!probability(p,32))return {degree:0,seed:0};
 const c=sum(p.map((v,i)=>v*i/31)),e=-sum(p.map(v=>v>0?v*Math.log(v):0))/Math.log(32);
 let seed=2166136261;for(const x of f.id)seed=Math.imul(seed^x.charCodeAt(0),16777619)>>>0;
 return {spectralCentroid:c,spectralEntropy:e,spectralSpread:Math.sqrt(sum(p.map((v,i)=>v*(i/31-c)**2))),degree:0,seed};
}
export function compileCompositeLens(fragments,{weights=DEFAULT_WEIGHTS,calibrationByDomain={},hiddenSourceHashes=[],textureNodes=[]}={}){
 const w=canonicalWeights(weights),rows=rowsOf(fragments,w),hidden=new Set(hiddenSourceHashes),texture=new Map(textureNodes.map(n=>[n.id,n])),groups=new Map(),all=[],events=[],next=Object.assign(Object.create(null),calibrationByDomain);
 for(const r of rows){
  const f=r.f,t=texture.get(f.id),geometry=textureGeometry(f,t);
  r.n={...f,x:null,y:null,z:null,zone:null,notComparable:true,neighbors:[],neighborDistances:[],geometry,palette:t?.palette??geometry.spectralCentroid??null,displayClamped:false,
   placementLens:'composite',placementDomain:r.v.domain,placementReason:r.v.reason,compositeMissing:r.v.missing,textureCoordinates:t&&!t.notComparable?[t.x,t.y,t.z]:null,textureValid:f.valid,valid:r.v.valid};
  all.push(r.n);if(r.v.valid){if(!groups.has(r.v.domain))groups.set(r.v.domain,[]);groups.get(r.v.domain).push(r);}
 }
 const domains=[];
 for(const [domain,rr] of groups){
  const old=next[domain];if(old)validate(old,domain,rr[0].v.values.length);
  const boot=old?.referenceCount===1&&rr.length>=2,c=(!old||boot)?fit(rr,domain):old;next[domain]=c;
  if(!old||boot)events.push({domain,reason:boot?'bootstrap-1-to-2':'initial-reference',referenceCount:c.referenceCount});
  for(const {n,v} of rr){const raw=project(v.values,c).map((z,i)=>z/c.bounds[i]*[35,12,35][i]),p=raw.map((z,i)=>clip(z,-[35,12,35][i],[35,12,35][i]));[n.x,n.y,n.z]=p;n.zone=n.y>3?'sky':n.y< -3?'ground':'horizon';n.notComparable=false;n.displayClamped=raw.some((z,i)=>Math.abs(z-p[i])>1e-9);}
  domains.push({domain,calibration:c,totalNodes:rr.length,visibleNodes:rr.filter(r=>!hidden.has(r.f.sourceHash)).length});
 }
 const nodes=all.filter(n=>!hidden.has(n.sourceHash)),zones={ground:0,sky:0,horizon:0};
 for(const n of nodes)if(!n.notComparable)zones[n.zone]++;
 return {world:{nodes,edges:[],allEdges:[],calibration:null,stats:{version:COMPOSITE_VERSION,lens:'composite',label:'重みで読む一時地図',weights:w,featureBasis:'concatenated sqrt-weight-scaled bounded observer features',metricUnits:'weighted RMS of component distances (0–1)',appearanceUsesTexture:true,sessionView:true,persistentCalibration:false,threshold:null,calibrated:false,uncalibrated:true,referenceCount:sum(domains.map(d=>d.calibration.referenceCount)),comparableNodes:nodes.filter(n=>!n.notComparable).length,notComparableNodes:nodes.filter(n=>n.notComparable).length,zones,displayClampedNodes:nodes.filter(n=>n.displayClamped).length,nearPairs:0,edgesDefined:false,projectionRank:domains.length===1?domains[0].calibration.rank:null,projection:'fixed independent composite PCA; exact ranking uses full vector; no threshold',domains,calibrationEvents:events,domainCount:domains.length,totalNodes:all.length,hiddenNodes:all.length-nodes.length}},calibrationByDomain:next};
}
export function rankCompositeNeighbors(fragments,anchorId,{weights=DEFAULT_WEIGHTS,hiddenSourceHashes=[],limit=8}={}){
 if(!Number.isSafeInteger(limit)||limit<0)throw TypeError('順位上限が不正です。');
 const rows=rowsOf(fragments,weights),a=rows.find(r=>r.id===anchorId),hidden=new Set(hiddenSourceHashes),all=[],excluded=[];
 for(const r of rows){if(r===a)continue;const d=compare(a?.v,r.v),visible=!hidden.has(r.f.sourceHash);
  if(d)all.push({id:r.id,...d,visible,sourceHash:r.f.sourceHash??null,evidence:{anchor:a.v.support,candidate:r.v.support}});
  else excluded.push({id:r.id,visible,reason:!a?.v.valid?'anchor unavailable':!r.v.valid?r.v.reason:'incompatible composite domain',missing:r.v.missing});}
 all.sort((a,b)=>a.distance-b.distance||order(a,b));let rank=0,last;
 all.forEach((r,i)=>{if(i===0||r.distance!==last)rank=i+1;last=r.distance;r.rank=rank;});
 return {version:COMPOSITE_VERSION,lens:'composite',weights:canonicalWeights(weights),anchorId,anchorAvailable:!!a?.v.valid,threshold:null,calibrated:false,relationKind:'exact composite artistic ranking; no graph threshold',all,visible:all.filter(r=>r.visible).slice(0,limit),excluded,comparableCount:all.length,visibleComparableCount:all.filter(r=>r.visible).length,excludedCount:excluded.length};
}
