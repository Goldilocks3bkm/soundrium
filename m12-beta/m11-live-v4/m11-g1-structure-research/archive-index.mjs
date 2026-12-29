// M11 research: exact causal archive with compact evidence bitset. Old
// archive threshold is fixed engineering candidate (.15), not world q15.
// Same admission order, compatibility, aliases, visits and floating arithmetic.
import {observeArchive,STRUCTURE_CONFIG,STRUCTURE_VERSION} from '../../observer-structure.mjs';
export const ARCHIVE_INDEX_VERSION='soundrium.archive-index.m11.research.v1';
const F=Number.isFinite, sum=a=>a.reduce((x,y)=>x+y,0), sourceOf=f=>f?.sourceHash||(typeof f?.id==='string'&&/^[0-9a-f]{64}:\d+:\d+$/.test(f.id)?f.id.split(':')[0]:null);
const domainOf=f=>typeof f?.comparisonDomain==='string'&&f.comparisonDomain?f.comparisonDomain:null;
const rateOf=f=>{const n=f?.endFrame-f?.startFrame;return Number.isSafeInteger(n)&&n>0&&Math.abs(f?.end-f?.start-1)<1e-8?n:null;};
function singleSecond(f){const r=rateOf(f),a=f?.startFrame,b=f?.endFrame;return r!==null&&!f.gapWithin&&!f.partial&&!f.missing&&!f.deviceMuted&&Number.isSafeInteger(a)&&a>=0&&Number.isSafeInteger(b)&&a%r===0&&F(f.start)&&F(f.end)&&Math.abs(f.start*r-a)<1e-7&&Math.abs(f.end*r-b)<1e-7;}
function qOf(f){const x=f?.detail;if(f?.valid!==true||!(Array.isArray(x)||ArrayBuffer.isView(x))||x.length!==32)return null;const a=Array.from(x);if(!a.every(v=>F(v)&&v>=0)||Math.abs(sum(a)-1)>1e-6)return null;return a.map(Math.sqrt);}
const spanOf=f=>singleSecond(f)&&sourceOf(f)?JSON.stringify([sourceOf(f),f.startFrame,f.endFrame]):null;
const visitOf=f=>f?.visitGroupConfirmed===true&&typeof f.visitGroup==='string'?f.visitGroup:null;
const pair=(i,j)=>j*(j-1)/2+i; // i<j, causal prior only
const keys=['id','sourceHash','comparisonDomain','startFrame','endFrame','start','end','valid','detail','numericOnly','gapWithin','partial','missing','deviceMuted','visitGroup','visitGroupConfirmed'];
function archiveRow(f){return Object.fromEntries(keys.map(k=>[k,k==='detail'&&f[k]!=null?structuredClone(f[k]):f[k]]));}
const exact=(c,m)=>{if(!c)throw Error(m);};
export function summarizeLegacy(a){
 if(!a.valid&&a.state===undefined)return {version:ARCHIVE_INDEX_VERSION,legacyObserverVersion:STRUCTURE_VERSION,observer:'archive-summary',valid:false,reason:a.reason,support:a.support,evidenceAvailable:false};
 const v=a.visitSupport;
 return {version:ARCHIVE_INDEX_VERSION,legacyObserverVersion:STRUCTURE_VERSION,observer:'archive-summary',valid:a.valid,reason:a.reason,support:a.support,threshold:a.threshold,thresholdKind:a.thresholdKind,state:a.state,comparableCount:a.comparableCount,nearCount:a.nearCount,nearest:a.nearest,duplicates:a.duplicates,incompatible:a.incompatible,
 visitSummary:{valid:v.valid,reason:v.reason??null,confirmedQueryVisit:v.confirmedQueryVisit??null,exposureK:v.exposureK,comparableVisits:v.comparableVisits??0,supportingVisits:v.supportingVisits??0,insufficientVisitCount:v.insufficientVisits.length,unresolvedGroupingRecords:v.unresolvedGroupingRecords,conflictingSources:v.conflictingSources},evidenceAvailable:true};
}
/** Exact compatible-prefix representative index. Total eligible count includes
 * duplicate spans, canonical list keeps first compatible admitted span.
 * Per-query same-span exclusion counts every prior copy as duplicate.
 * Invalid rows still enter the causal ledger / visit conflict state. */
export class CompactArchiveIndex{
 constructor({capacity=7200,threshold=STRUCTURE_CONFIG.archiveThreshold,K=STRUCTURE_CONFIG.visitExposure}={}){
  exact(Number.isSafeInteger(capacity)&&capacity>0&&capacity<=7200&&F(threshold)&&threshold>=0&&threshold<=1&&Number.isSafeInteger(K)&&K>=1&&K<=100,'archive bounds');
  this.capacity=capacity;this.threshold=threshold;this.K=K;
  this.rows=[];this.byId=new Map();this.groups=new Map();this.sourceVisit=new Map();this.sourceConflicts=new Set();
  this.q=new Float64Array(capacity*32);this.near=new Uint8Array(Math.ceil(capacity*(capacity-1)/2/8));this.summaries=[];
  this.sources=[];this.spans=[];this.visits=[];this.distanceEvaluations=0;this.nearPairs=0;this.maxPage=256;
 }
 distance(i,j){let d=0;for(let k=0,a=i*32,b=j*32;k<32;k++){const q=this.q[a+k]-this.q[b+k];d+=q*q;}return Math.min(1,Math.sqrt(d/2));}
 hasNear(i,j){if(i>=j||i<0||j>=this.rows.length)return false;const p=pair(i,j);return !!(this.near[p>>3]&(1<<(p&7)));}
 addNear(i,j){const p=pair(i,j);this.near[p>>3]|=1<<(p&7);this.nearPairs++;}
 append(f){
  exact(typeof f?.id==='string'&&f.id&&!this.byId.has(f.id)&&this.rows.length<this.capacity,'duplicate/invalid id or archive capacity');
  const j=this.rows.length,r=archiveRow(f),source=sourceOf(r),domain=domainOf(r),visit=visitOf(r),q=qOf(r),span=spanOf(r),rate=rateOf(r);
  // Conflict detection includes query and all previous accepted ledger rows
  // even if numerically incompatible. Empty visit string counts for conflict.
  if(source&&typeof visit==='string'){
   if(this.sourceVisit.has(source)&&this.sourceVisit.get(source)!==visit)this.sourceConflicts.add(source);
   else if(!this.sourceVisit.has(source))this.sourceVisit.set(source,visit);
  }
  this.rows.push(r);this.sources.push(source);this.spans.push(span);this.visits.push(visit);this.byId.set(r.id,j);
  const support={source,domain,scope:'caller-supplied previously known records',exposureK:this.K};
  if(!q||!singleSecond(r)||!domain){const invalid={version:STRUCTURE_VERSION,observer:'archive',valid:false,reason:'query or configuration unavailable',support};const s=summarizeLegacy(invalid);this.summaries.push(s);return structuredClone(s);}
  this.q.set(q,j*32);
  const groupKey=JSON.stringify([rate,domain,!!r.numericOnly]),g=this.groups.get(groupKey)??{indices:[],spanSet:new Set(),total:0};
  const qVisit=!source||this.sourceConflicts.has(source)?null:visit;
  let comparable=0,nearCount=0,nearest=null,unresolved=0;const byVisit=new Map();
  for(const i of g.indices){
   if(span!==null&&this.spans[i]===span)continue;
   const d=this.distance(i,j);this.distanceEvaluations++;comparable++;
   if(d<=this.threshold){this.addNear(i,j);nearCount++;}
   const id=this.rows[i].id,s=this.sources[i],raw=this.visits[i],v=this.sourceConflicts.has(s)||!s||typeof raw!=='string'||!raw?null:raw;
   if(!nearest||d<nearest.d||d===nearest.d&&id<nearest.id)nearest={id,source:s,visit:v,d};
   if(!v)unresolved++;
   if(qVisit&&typeof qVisit==='string'&&v&&v!==qVisit){const rec=byVisit.get(v)??{count:0,hit:false};rec.count++;if(rec.count<=this.K&&d<=this.threshold)rec.hit=true;byVisit.set(v,rec);}
  }
  let comparableVisits=0,supportingVisits=0,insufficientVisitCount=0;
  for(const rec of byVisit.values()){if(rec.count>=this.K){comparableVisits++;if(rec.hit)supportingVisits++;}else insufficientVisitCount++;}
  const visitValid=!!qVisit&&comparableVisits>0;
  const s={version:ARCHIVE_INDEX_VERSION,legacyObserverVersion:STRUCTURE_VERSION,observer:'archive-summary',valid:comparable>0,reason:comparable>0?null:'no comparable prior records',support,threshold:this.threshold,thresholdKind:'engineering candidate',state:nearCount?'exists-in-comparable-prefix':comparable?'absent-in-comparable-prefix':'unknown',
   comparableCount:comparable,nearCount,nearest,duplicates:g.total-comparable,incompatible:j-g.total,
   visitSummary:{valid:visitValid,reason:visitValid?null:qVisit?'no equally exposed comparable visits':'query visit not explicitly confirmed',confirmedQueryVisit:visitValid?qVisit:null,exposureK:this.K,comparableVisits,supportingVisits,insufficientVisitCount,unresolvedGroupingRecords:unresolved,conflictingSources:this.sourceConflicts.size},evidenceAvailable:true};
  g.total++;if(span===null||!g.spanSet.has(span)){g.indices.push(j);if(span!==null)g.spanSet.add(span);}this.groups.set(groupKey,g);
  this.summaries.push(s);return structuredClone(s);
 }
 lookup(id){const i=this.byId.get(id);exact(i!==undefined,'unknown archive id');return i;}
 summary(id){return structuredClone(this.summaries[this.lookup(id)]);}
 // Bounded public page. Only one query's temporary index/distance list is
 // sorted for visual order. No per-world arrays of nearEvidence objects.
 page(id,{offset=0,limit=128,order='admission',visibleIds=null}={}){
  exact(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(limit)&&limit>0&&limit<=this.maxPage&&['admission','distance'].includes(order),'archive page bounds');
  const j=this.lookup(id),s=this.summaries[j],visible=visibleIds===null?null:new Set(visibleIds),matches=[];
  for(let i=0;i<j;i++)if(this.hasNear(i,j)&&(!visible||visible.has(this.rows[i].id)))matches.push(i);
  let selected;
  if(order==='distance'){
   const ds=matches.map(i=>({i,d:this.distance(i,j)}));ds.sort((a,b)=>a.d-b.d||(this.rows[a.i].id<this.rows[b.i].id?-1:this.rows[a.i].id>this.rows[b.i].id?1:0));selected=ds.slice(offset,offset+limit);
  }else selected=matches.slice(offset,offset+limit).map(i=>({i,d:this.distance(i,j)}));
  return {version:ARCHIVE_INDEX_VERSION,id,cutoffAdmissionIndex:j,scope:visible?'visible-subset':'all-record-prior-prefix',order,offset,limit,total:matches.length,globalNearCount:s.nearCount??null,evidenceAvailable:s.evidenceAvailable,items:selected.map(({i,d})=>({id:this.rows[i].id,distance:d,source:this.sources[i]}))};
 }
 // Explicit one-query compatibility export; no bulk full legacy timeline.
 // Replays unchanged old archive function over the exact admitted prefix,
 // including per-visit tested IDs and conflict evidence. Validate summary.
 materializeOne(id){
  const j=this.lookup(id),a=observeArchive(this.rows[j],this.rows.slice(0,j),{threshold:this.threshold,K:this.K});
  exact(JSON.stringify(summarizeLegacy(a))===JSON.stringify(this.summaries[j]),'archive summary/legacy replay mismatch');
  return a;
 }
 stats(){return {version:ARCHIVE_INDEX_VERSION,rows:this.rows.length,nearPairs:this.nearPairs,distanceEvaluations:this.distanceEvaluations,typedBytes:this.q.byteLength+this.near.byteLength,capacity:this.capacity,fullNearObjectsRetained:0};}
}
