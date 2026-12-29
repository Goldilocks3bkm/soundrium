// M11 detached research, not production. One append-only, complete exact
// threshold graph per lens, all recordings in compatible comparison domains.
// Time pages never enter graph admission. Preserve separate visible/all degree,
// raw graph near counts, and presentation's stricter supported context top 8.
// This index neither changes nor fits calibration, nor adopts a world.
import {mosaicAffinity} from '../../scene-recipe-mosaic.mjs';
const dims={coarse:8,detail:32}, domainOf=f=>f.comparisonDomain??null;
const spanOf=f=>f.sourceHash&&Number.isInteger(f.startFrame)&&Number.isInteger(f.endFrame)?JSON.stringify([f.sourceHash,f.startFrame,f.endFrame]):null;
const idCmp=(a,b)=>a<b?-1:a>b?1:0;
function qOf(f,lens){
 if(f.valid===false||f.notComparable===true)return null;
 const p=f[lens]??f.texture?.[lens];
 if((!Array.isArray(p)&&!ArrayBuffer.isView(p))||p.length!==dims[lens])return null;
 const a=Array.from(p);if(a.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<0))return null;
 const max=Math.max(...a);if(max===0)return null;
 const b=a.map(v=>v/max),sum=b.reduce((x,y)=>x+y,0);
 return b.map(v=>Math.sqrt(v/sum));
}
const pair=(a,b)=>{const i=Math.min(a,b),j=Math.max(a,b);return j*(j-1)/2+i;};
export class ExactWorldIndex{
 constructor({lens='coarse',capacity=7200,calibrationByDomain}={}){
  if(!dims[lens]||!Number.isSafeInteger(capacity)||capacity<1||capacity>7200||!calibrationByDomain)throw Error('invalid fixed index limits');
  this.lens=lens;this.dim=dims[lens];this.capacity=capacity;this.cals=structuredClone(calibrationByDomain);
  this.q=new Float64Array(capacity*this.dim);this.valid=new Uint8Array(capacity);
  this.near=new Uint8Array(Math.ceil(capacity*(capacity-1)/2/8));
  this.degree=new Uint32Array(capacity);this.eligible=new Uint32Array(capacity);
  this.rows=[];this.byId=new Map();this.domains=new Map();this.context=Array.from({length:capacity},()=>[]);
  this.affinity=[];this.spans=[];this.componentParent=new Int32Array(capacity);this.componentJoined=new Uint8Array(capacity);
  this.comparablePairs=0;this.evaluatedPairs=0;this.nearPairs=0;this.distanceEvaluations=0;
 }
 threshold(d){const c=this.cals[d===null?'':d]?.[this.lens];if(!c)throw Error('no frozen calibration for domain');if(c.version!=='field-sonar-world/1'||c.lens!==this.lens||c.dimension!==this.dim||c.comparisonDomain!==d||!(c.threshold===null||Number.isFinite(c.threshold)&&c.threshold>=0&&c.threshold<=1+1e-12))throw Error('incompatible calibration');return c.threshold;}
 distance(i,j){let s=0;for(let k=0,a=i*this.dim,b=j*this.dim;k<this.dim;k++)s+=(this.q[a+k]-this.q[b+k])**2;return Math.sqrt(s/2);}
 hasNear(i,j){if(i===j)return false;const p=pair(i,j);return (this.near[p>>3]&(1<<(p&7)))!==0;}
 setNear(i,j){const p=pair(i,j);this.near[p>>3]|=1<<(p&7);}
 find(i){while(this.componentParent[i]!==i){this.componentParent[i]=this.componentParent[this.componentParent[i]];i=this.componentParent[i];}return i;}
 join(i,j){let a=this.find(i),b=this.find(j);if(a!==b){if(idCmp(this.rows[a].id,this.rows[b].id)<0)this.componentParent[b]=a;else this.componentParent[a]=b;}this.componentJoined[i]=this.componentJoined[j]=1;}
 addContext(i,j,d){
  const a=this.rows[i],b=this.rows[j];if(!this.affinity[i]||!this.affinity[j]||!domainOf(a)||!!a.numericOnly!==!!b.numericOnly)return;
  if(b.sourceHash&&b.sourceHash===a.sourceHash&&b.startFrame===a.startFrame&&b.endFrame===a.endFrame)return;
  this.eligible[i]++;
  const list=this.context[i],span=this.spans[j],cmp=(x,y)=>x.d-y.d||idCmp(this.rows[x.j].id,this.rows[y.j].id);
  // If worse than the current eighth distinct representative, it cannot
  // improve a present span either. Avoid allocation for dense graphs.
  const worst=list.at(-1);
  if(list.length===8&&(d>worst.d||d===worst.d&&idCmp(this.rows[j].id,this.rows[worst.j].id)>=0))return;
  const same=span===null?-1:list.findIndex(x=>this.spans[x.j]===span),item={j,d};
  if(same>=0){if(cmp(item,list[same])>=0)return;list.splice(same,1);}
  list.push(item);list.sort(cmp);if(list.length>8)list.pop();
 }
 append(batch){
  if(!Array.isArray(batch)||this.rows.length+batch.length>this.capacity)throw Error('index capacity');
  // Validate the complete batch first. Append is synchronous research only,
  // not a persistence transaction; durable CAS is a different G1 gate.
  const ids=new Set(this.byId.keys()),prep=batch.map(row=>{
   if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id))throw Error('duplicate/invalid id');ids.add(row.id);
   const f=structuredClone(row),d=domainOf(f);
   if(d!==null&&(typeof d!=='string'||!d))throw Error('invalid domain');
   const q=qOf(f,this.lens),threshold=q?this.threshold(d):null;
   return {f,d,q,threshold,affinity:q?mosaicAffinity(f):null,span:spanOf(f)};
  });
  for(const {f,d,q,threshold,affinity,span} of prep){
   const j=this.rows.length;this.rows.push(f);this.byId.set(f.id,j);this.componentParent[j]=j;this.affinity[j]=affinity;this.spans[j]=span;
   if(!this.domains.has(d))this.domains.set(d,[]);
   const indexes=this.domains.get(d);
   if(q){this.valid[j]=1;this.q.set(q,j*this.dim);
    for(const i of indexes)if(this.valid[i]){
     this.comparablePairs++;if(threshold===null)continue;
     this.evaluatedPairs++;this.distanceEvaluations++;const dist=this.distance(i,j);
     if(dist<=threshold){this.setNear(i,j);this.nearPairs++;this.degree[i]++;this.degree[j]++;
      this.addContext(i,j,dist);this.addContext(j,i,dist);
      const a=this.rows[i],b=f;
      if(a.valid===true&&b.valid===true&&typeof domainOf(a)==='string'&&(a.numericOnly===true)===(b.numericOnly===true)&&(a.scaleMs??1000)===(b.scaleMs??1000))this.join(i,j);
     }
    }
   }
   indexes.push(j);
  }
 }
 lookup(id){const i=this.byId.get(id);if(i===undefined)throw Error('unknown id');return i;}
 rankedNeighbors(id,{hiddenSourceHashes=[],visibleOnly=false}={}){
  const i=this.lookup(id),hidden=new Set(hiddenSourceHashes);if(visibleOnly&&hidden.has(this.rows[i].sourceHash))return [];
  const result=[];for(const j of this.domains.get(domainOf(this.rows[i]))??[])if(this.hasNear(i,j)&&(!visibleOnly||!hidden.has(this.rows[j].sourceHash)))result.push({id:this.rows[j].id,d:this.distance(i,j)});
  result.sort((a,b)=>a.d-b.d||idCmp(a.id,b.id));return result;
 }
 contextSummary(id){
  const i=this.lookup(id),f=this.rows[i],th=this.valid[i]?this.threshold(domainOf(f)):null;
  const usedNeighbors=this.context[i].map(({j,d})=>({id:this.rows[j].id,d,influence:th===0?1:.25+.75*(1-Math.max(0,Math.min(1,d/th)))}));
  return {totalNeighbors:this.eligible[i],usedNeighbors};
 }
 component(id){let i=this.lookup(id);return this.componentJoined[i]?this.rows[this.find(i)].id:null;}
 *edges({hiddenSourceHashes=[],visibleOnly=false}={}){
  const hidden=new Set(hiddenSourceHashes);
  // Preserve R10 domain insertion order / pair traversal; materialize only
  // small oracle tests, otherwise use iterator and exact indexed queries.
  for(const members of this.domains.values())for(let a=0;a<members.length;a++)for(let b=a+1;b<members.length;b++){
   const i=members[a],j=members[b];
   if(this.hasNear(i,j)&&(!visibleOnly||!hidden.has(this.rows[i].sourceHash)&&!hidden.has(this.rows[j].sourceHash)))yield {a:this.rows[i].id,b:this.rows[j].id,d:this.distance(i,j)};
  }
 }
 stats(){return {lens:this.lens,total:this.rows.length,comparablePairs:this.comparablePairs,evaluatedPairs:this.evaluatedPairs,nearPairs:this.nearPairs,distanceEvaluations:this.distanceEvaluations,allocatedTypedBytes:this.q.byteLength+this.valid.byteLength+this.near.byteLength+this.degree.byteLength+this.eligible.byteLength+this.componentParent.byteLength+this.componentJoined.byteLength,graphsComplete:this.domains.size>0&&[...this.domains.keys()].every(d=>{const c=this.cals[d===null?'':d]?.[this.lens];return !!c&&this.threshold(d)!==null;})};}
}
