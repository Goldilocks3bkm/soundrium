// Detached research timeline. Same R10 local numerical kernels and causal
// window rules; archive is explicitly a new representation, not old array.
import {observeStructure,observeRhythm,observeRecurrenceLong,detailHellinger,STRUCTURE_CONFIG as C,STRUCTURE_VERSION} from '../../observer-structure.mjs';
import {CompactArchiveIndex} from '../m11-g1-structure-research/archive-index.mjs';
import {ExactWorldIndex} from '../m11-g1-graph-research/exact-index.mjs';
export const TIMELINE_VERSION='soundrium.structure-timeline.resident.m11.research.v1';
const F=Number.isFinite,sum=a=>a.reduce((x,y)=>x+y,0),sourceOf=f=>f?.sourceHash||(typeof f?.id==='string'&&/^[0-9a-f]{64}:\d+:\d+$/.test(f.id)?f.id.split(':')[0]:null),domainOf=f=>typeof f?.comparisonDomain==='string'&&f.comparisonDomain?f.comparisonDomain:null;
const rateOf=f=>{const n=f?.endFrame-f?.startFrame;return Number.isSafeInteger(n)&&n>0&&Math.abs(f?.end-f?.start-1)<1e-8?n:null;};
const singleSecond=f=>{const r=rateOf(f),a=f?.startFrame,b=f?.endFrame;return r!==null&&!f.gapWithin&&!f.partial&&!f.missing&&!f.deviceMuted&&Number.isSafeInteger(a)&&a>=0&&Number.isSafeInteger(b)&&a%r===0&&F(f.start)&&F(f.end)&&Math.abs(f.start*r-a)<1e-7&&Math.abs(f.end*r-b)<1e-7;};
const sameSource=(a,b)=>!!sourceOf(a)&&sourceOf(a)===sourceOf(b)&&!!domainOf(a)&&domainOf(a)===domainOf(b)&&rateOf(a)===rateOf(b)&&!!a.numericOnly===!!b.numericOnly;
const adjacent=(a,b)=>singleSecond(a)&&singleSecond(b)&&sameSource(a,b)&&a.endFrame===b.startFrame&&!a.gapAfter&&!b.gapBefore;
function detailOf(f){const x=f?.detail;if(f?.valid!==true||!(Array.isArray(x)||ArrayBuffer.isView(x))||x.length!==32)return null;const a=Array.from(x);return a.every(v=>F(v)&&v>=0)&&Math.abs(sum(a)-1)<=1e-6?a:null;}
const invalid=(observer,reason,support={})=>({version:STRUCTURE_VERSION,observer,valid:false,reason,support});
// Verbatim R10 operations/order (only helper names and ?.frame access differ).
function median(rows){
 const m=Array.from({length:32},(_,k)=>{const v=rows.map(x=>x[k]).sort((a,b)=>a-b),j=Math.floor(v.length/2);return v.length%2?v[j]:(v[j-1]+v[j])/2;});
 const n=sum(m);return n>0?m.map(v=>v/n):null;
}
function predict(f,past){
 const v=detailOf(f),support={source:sourceOf(f),domain:domainOf(f),targetSeconds:1,targetStartFrame:f.startFrame,cutoffFrame:past.at(-1)?.endFrame??null,historyCount:past.length};
 if(!singleSecond(f)||!sourceOf(f)||!domainOf(f))return invalid('predictability','target complete support unavailable',support);
 if(!v)return invalid('predictability','target distribution unavailable',support);
 if(past.length<C.historyMin)return invalid('predictability','insufficient contiguous prior complete windows',support);
 const prior=detailOf(past.at(-1)),med=median(past.map(detailOf));
 if(!prior||!med)return invalid('predictability','baseline distribution undefined',support);
 return {version:STRUCTURE_VERSION,observer:'predictability',valid:true,reason:null,support,previousError:detailHellinger(v,prior),medianError:detailHellinger(v,med),metric:'Hellinger prediction error',baselines:'previous and normalized coordinatewise median; no future data'};
}
const note='local TV, long Hellinger, envelope ACF, prediction error and archive counts are separate; thresholds uncalibrated';
class OwnedCompactTimeline{
 constructor(options={}){
  if(Object.hasOwn(options,'visitOf'))throw Error('custom visit function requires independent version; default explicit visit evidence only');
  this.archive=new CompactArchiveIndex(options);this.capacity=this.archive.capacity;this.inputCount=0;this.fragments=[];this.byId=Object.create(null);this.windows=[];this.seen=new Set();this.history=[];this.block5=[];this.block30=[];this.last=null;
 }
 append(fragments,localWitnesses){
  if(!Array.isArray(fragments)||!Array.isArray(localWitnesses)||localWitnesses.length!==fragments.length||this.inputCount+fragments.length>this.capacity)throw Error('compact timeline capacity held');
  this.inputCount+=fragments.length;
  for(const [j,row] of fragments.entries()){
   // Exactly the R10 timeline admission rule. Skipped rows are not prefix
   // observations and do not bridge, reset, or invent time windows.
   if(typeof row?.id!=='string'||!row.id||this.seen.has(row.id))continue;
   const f=row;this.seen.add(f.id);this.fragments.push(f);
   if(!this.last||!adjacent(this.last,f)){this.history=[];this.block5=[];this.block30=[];}
   const local=localWitnesses[j];if(!local||local.rhythm?.version!==STRUCTURE_VERSION||local.recurrence?.version!==STRUCTURE_VERSION||local.rhythm.support?.source!==sourceOf(f)||local.recurrence.support?.source!==sourceOf(f)||local.rhythm.support?.domain!==domainOf(f)||local.recurrence.support?.domain!==domainOf(f))throw Error('local full-detail witness unavailable');
   const prediction=predict(f,this.history),archiveSummary=this.archive.append(f);
   this.byId[f.id]={...local,predictability:prediction,archiveSummary};
   if(detailOf(f)&&singleSecond(f)&&sourceOf(f)&&domainOf(f)){this.history.push(f);if(this.history.length>C.historyMax)this.history.shift();}
   else this.history=[];
   if(singleSecond(f)&&sourceOf(f)&&domainOf(f)){
    for(const [scale,block] of [[5,this.block5],[30,this.block30]]){
     const index=f.startFrame/rateOf(f);
     if(index%scale===0)block.length=0;else if(!block.length)continue;
     block.push(f);
     if(block.length===scale){this.windows.push({id:STRUCTURE_VERSION+':'+scale+':'+block[0].id+':'+block.at(-1).id,scaleSeconds:scale,memberIds:block.map(x=>x.id),source:sourceOf(f),domain:domainOf(f),rhythm:observeRhythm(block),recurrence:observeRecurrenceLong(block),nonoverlap:true});block.length=0;}
    }
   }else{this.block5=[];this.block30=[];}
   this.last=f;
  }
 }
 // Only consumers explicitly accepting new representation may use this
 // snapshot. Macro compiler reads solely exact windows/predictability.
 snapshot(){return {version:TIMELINE_VERSION,legacyObserverVersion:STRUCTURE_VERSION,byId:this.byId,windows:this.windows,config:C,comparisonNote:note};}
 materializeOne(id){const q=this.byId[id];if(!q)throw Error('unknown timeline id');const {archiveSummary,...local}=q;return structuredClone({...local,archive:this.archive.materializeOne(id)});}
 // Validation-only oracle adapter; intentionally prohibited above old public cap.
 materializeSmallLegacy(){if(this.fragments.length>360)throw Error('bulk legacy archive materialization forbidden');const byId=Object.create(null);for(const f of this.fragments)byId[f.id]=this.materializeOne(f.id);return {version:STRUCTURE_VERSION,byId,windows:structuredClone(this.windows),config:C,comparisonNote:note};}
}

// The graph index owns the sole private full-row clone. Only its newly
// appended prefix may be admitted here, never arbitrary caller references.
// Internal kernels read the raw observations and the candidate returns
// detached results. This is ownership by encapsulation, not Object.freeze
// of every nested typed array; index must not be exposed to consumers.
export function createResidentTimeline(index,{capacity=index.capacity}={}){
 if(!(index instanceof ExactWorldIndex))throw Error('owned graph index required');
 const t=new OwnedCompactTimeline({capacity});
 return Object.freeze({
  appendIndexedThrough(end,localWitnesses){
   if(!Number.isSafeInteger(end)||end<t.fragments.length||end>index.rows.length)throw Error('owned timeline prefix mismatch');
   t.append(index.rows.slice(t.fragments.length,end),localWitnesses);
  },
  snapshot:()=>t.snapshot(),
  archive:t.archive,
  materializeOne:id=>t.materializeOne(id),
  materializeSmallLegacy:()=>t.materializeSmallLegacy(),
  ownershipStats:()=>({rows:t.fragments.length,sharedOwnerReferences:t.fragments.reduce((n,r,i)=>n+Number(r===index.rows[i]),0),additionalFullRowClones:0})
 });
}
