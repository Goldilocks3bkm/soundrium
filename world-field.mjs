// Field Sonar research world compiler. Numeric observations only; no media I/O.
// x/y/z are display coordinates, never substitutes for acoustic distance.
const VERSION = "field-sonar-world/1";
const DIMENSIONS = {coarse:8, detail:32};
const WORLD_LIMITS = [35,12,35];
const EPS=1e-12;
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const idOf=(f,i)=>f.id ?? f.fragmentId ?? ("fragment-"+i);
function hash32(s,seed) {
  let h=(2166136261 ^ (Number(seed)>>>0))>>>0;
  for (const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}
  return h;
}
function selectLens(lens){
  if (lens==="texture" || lens==="detail" || lens==="detailed" || lens==="texture-detail") return "detail";
  if (lens==="coarse" || lens==="texture-coarse") return "coarse";
  throw new RangeError("Unsupported texture lens: "+lens);
}
function prob(f,kind){
  if(f.valid===false || f.notComparable===true)return null;
  let p=f[kind] ?? f.texture?.[kind];
  if((!Array.isArray(p) && !ArrayBuffer.isView(p)) || p.length!==DIMENSIONS[kind])return null;
  const a=Array.from(p);
  if(a.some(v=>typeof v!=="number"||!Number.isFinite(v)||v<0))return null;
  // Normalize with max scaling, avoiding overflow for finite large values.
  const max=Math.max(...a);if(max===0)return null;
  const b=a.map(v=>v/max);const sum=b.reduce((x,y)=>x+y,0);
  return b.map(v=>v/sum);
}
function rootProb(p){return p.map(Math.sqrt);}
function dist(a,b){return Math.sqrt(a.reduce((s,x,i)=>s+(x-b[i])**2,0)/2);}
function quantile(x,q){if(!x.length)return null;x.sort((a,b)=>a-b);const i=(x.length-1)*q,j=Math.floor(i);return x[j]+(x[Math.min(j+1,x.length-1)]-x[j])*(i-j);}
// Deterministic symmetric Jacobi eigendecomposition, sufficient for 8/32 dims.
function eigSym(M) {
  const n=M.length, A=M.map(r=>r.slice()), V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>Number(i===j)));
  for(let it=0;it<64*n*n;it++){
    let p=0,q=1,best=0;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){let v=Math.abs(A[i][j]);if(v>best){best=v;p=i;q=j;}}
    if(best<1e-14)break;
    const a=A[p][p], b=A[q][q], c=A[p][q];
    const ang=.5*Math.atan2(2*c,b-a), cs=Math.cos(ang), sn=Math.sin(ang);
    for(let k=0;k<n;k++)if(k!==p&&k!==q){const ap=A[k][p],aq=A[k][q];A[k][p]=A[p][k]=cs*ap-sn*aq;A[k][q]=A[q][k]=sn*ap+cs*aq;}
    A[p][p]=cs*cs*a-2*cs*sn*c+sn*sn*b;A[q][q]=sn*sn*a+2*cs*sn*c+cs*cs*b;A[p][q]=A[q][p]=0;
    for(let k=0;k<n;k++){const vp=V[k][p],vq=V[k][q];V[k][p]=cs*vp-sn*vq;V[k][q]=sn*vp+cs*vq;}
  }
  return Array.from({length:n},(_,i)=>{
    let v=V.map(r=>r[i]),k=0;
    for(let j=1;j<n;j++)if(Math.abs(v[j])>Math.abs(v[k])+EPS)k=j;
    if(v[k]<0)v=v.map(x=>-x);
    return {value:Math.max(0,A[i][i]),v,index:i};
  }).sort((a,b)=>b.value-a.value || a.index-b.index);
}
function unscaled(q,c){return c.basis.map(v=>dot(v,q.map((x,i)=>x-c.center[i])));}
function fit(rows,kind){
  const n=DIMENSIONS[kind],m=rows.length;
  // Stable input order, independent of the order of insertion within this reference.
  const ref=rows.slice().sort((a,b)=>String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0);
  const center=Array.from({length:n},(_,i)=>ref.reduce((s,f)=>s+f.q[i],0)/m);
  const cov=Array.from({length:n},()=>Array(n).fill(0));
  for(const {q} of ref) for(let i=0;i<n;i++)for(let j=i;j<n;j++)cov[i][j]+=(q[i]-center[i])*(q[j]-center[j])/Math.max(1,m-1);
  for(let i=0;i<n;i++)for(let j=i;j<n;j++)cov[j][i]=cov[i][j];
  const eig=eigSym(cov), basis=eig.slice(0,3).map(e=>e.v), eigenvalues=eig.map(e=>e.value);
  const values=ref.map(row=>unscaled(row.q,{center,basis}));
  // Fixed per-axis extent: symmetric about the reference centroid.
  // Degenerate reference directions retain an engineering extent, not huge amplification.
  const bounds=Array.from({length:3},(_,i)=>Math.max(1e-3,...values.map(v=>Math.abs(v[i]))));
  const ds=[];
  for(let i=0;i<m;i++)for(let j=i+1;j<m;j++)ds.push(dist(ref[i].q,ref[j].q));
  const threshold=quantile(ds,.15);
  return {version:VERSION,lens:kind,dimension:n,center,basis,bounds,worldLimits:WORLD_LIMITS.slice(),eigenvalues,threshold,thresholdQuantile:.15,referenceCount:m,referencePairCount:ds.length,referenceIds:ref.map(x=>x.id),uncalibrated:true,thresholdDefinition:"engineering q15 of initial finite pairwise Hellinger distances",rank:eigenvalues.filter(x=>x>1e-12).length};
}
function validateCal(c,kind){
  const n=DIMENSIONS[kind];
  if(c.version!==VERSION||c.lens!==kind||c.dimension!==n)throw new TypeError("Calibration incompatible with current lens/version");
  if(!(Array.isArray(c.center)&&c.center.length===n&&c.center.every(Number.isFinite)&&Array.isArray(c.basis)&&c.basis.length===3&&c.basis.every(v=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite))&&Array.isArray(c.bounds)&&c.bounds.length===3&&c.bounds.every(v=>Number.isFinite(v)&&v>0)))throw new TypeError("Invalid calibration geometry");
  for(let i=0;i<3;i++)for(let j=i;j<3;j++)if(Math.abs(dot(c.basis[i],c.basis[j])-Number(i===j))>1e-7)throw new TypeError("Calibration basis must be orthonormal");
  if(c.threshold!==null&&!(Number.isFinite(c.threshold)&&c.threshold>=0&&c.threshold<=1+EPS))throw new TypeError("Invalid calibration threshold");
}
export function compileWorld(fragments,{lens="texture",calibration=null,seed=177}={}){
  if(!Array.isArray(fragments))throw new TypeError("fragments must be an array");
  const kind=selectLens(lens), rows=[], ids=new Set();
  for(let i=0;i<fragments.length;i++){
    const f=fragments[i];if(!f||typeof f!=="object")throw new TypeError("Invalid fragment at "+i);
    const id=idOf(f,i);if(typeof id!=="string"&&typeof id!=="number")throw new TypeError("Fragment IDs must be strings or numbers");
    if(ids.has(id))throw new TypeError("Duplicate fragment id "+id);ids.add(id);
    const p=prob(f,kind);
    if(p)rows.push({i,id,p,q:rootProb(p)});
  }
  const domain=fragments[0]?.comparisonDomain??null;
  if(fragments.some(f=>(f.comparisonDomain??null)!==domain))throw new TypeError("Mixed comparison domains");
  if(calibration!==null){validateCal(calibration,kind);if((calibration.comparisonDomain??null)!==domain)throw new TypeError("Calibration comparison domain mismatch");}
  const cal=calibration??(rows.length?{...fit(rows,kind),comparisonDomain:domain}:null);
  const nodes=fragments.map((f,i)=>({...f,id:idOf(f,i),x:null,y:null,z:null,zone:null,palette:null,neighbors:[],neighborDistances:[],notComparable:true,geometry:null,displayClamped:false}));
  let clamped=0, comparablePairs=0, nearPairs=0;
  const zones={ground:0,sky:0,horizon:0};
  for(const row of rows){
    const n=nodes[row.i], raw=unscaled(row.q,cal);
    const scaled=raw.map((v,i)=>v/cal.bounds[i]*WORLD_LIMITS[i]);
    const pos=scaled.map((v,i)=>clamp(v,-WORLD_LIMITS[i],WORLD_LIMITS[i]));
    n.x=pos[0];n.y=pos[1];n.z=pos[2];n.zone=n.y>3?"sky":n.y< -3?"ground":"horizon";
    n.displayClamped=scaled.some((v,i)=>Math.abs(v-pos[i])>1e-9);if(n.displayClamped)clamped++;
    n.notComparable=false;zones[n.zone]++;
    const centroid=row.p.reduce((s,v,i)=>s+v*i/(row.p.length-1),0);
    const entropy=clamp(-row.p.reduce((s,v)=>s+(v>0?v*Math.log(v):0),0)/Math.log(row.p.length),0,1);
    n.palette=clamp(centroid,0,1);
    n.geometry={spectralEntropy:entropy,spectralSpread:Math.sqrt(row.p.reduce((s,v,i)=>s+v*(i/(row.p.length-1)-centroid)**2,0)),spectralCentroid:centroid,degree:0,seed:hash32(n.id,seed)};
  }
  const edges=[];
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
    const a=rows[i],b=rows[j];comparablePairs++;if(cal.threshold===null)continue;
    const d=dist(a.q,b.q);if(d<=cal.threshold){
      nearPairs++;edges.push({a:a.id,b:b.id,d});
      nodes[a.i].neighborDistances.push({id:b.id,d});nodes[b.i].neighborDistances.push({id:a.id,d});
    }
  }
  for(const n of nodes)if(!n.notComparable){
    n.neighborDistances.sort((a,b)=>a.d-b.d || (String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0));
    n.neighbors=n.neighborDistances.map(x=>x.id);n.geometry.degree=n.neighbors.length;
  }
  return {nodes,edges,calibration:cal,stats:{version:VERSION,lens:kind,uncalibrated:true,threshold:cal?.threshold??null,thresholdQuantile:.15,referenceCount:cal?.referenceCount??0,comparableNodes:rows.length,notComparableNodes:fragments.length-rows.length,comparablePairs,nearPairs,thresholdEvaluatedPairs:cal?.threshold===null||cal===null?0:comparablePairs,displayClampedNodes:clamped,zones,geometrySeed:Number(seed)>>>0,worldLimits:WORLD_LIMITS.slice(),projectionRank:cal?.rank??0,graphCompleteForComparablePairs:cal!==null&&cal.threshold!==null,projection:"fixed PCA of sqrt probability, not metric display distance"}};
}

