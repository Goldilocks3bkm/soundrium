import {visualFamily} from './swirl-forms.mjs';
// Display-history sidecar. Pure functions; never modify core measurements.
export const GROWTH_HISTORY_VERSION='soundrium.growth-history.v1';
export const GROWTH_HISTORY_LIMITS=Object.freeze({events:64,bytes:2*1024*1024,evidencePerEvent:1200});
const F=Number.isFinite,I=Number.isSafeInteger,S=x=>typeof x==='string'&&x.length>0&&x.length<=1024,H=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),cmp=(a,b)=>a<b?-1:a>b?1:0,clone=x=>JSON.parse(JSON.stringify(x));
const srcs=x=>Array.isArray(x)&&x.every(H)&&new Set(x).size===x.length,prefix=(a,b)=>a.length<=b.length&&a.every((x,i)=>x===b[i]);
function canonical(x){if(x===null||typeof x==='boolean'||typeof x==='string'||F(x))return x;if(Array.isArray(x))return x.map(canonical);if(!obj(x))throw TypeError('Noncanonical value');const o={};for(const k of Object.keys(x).sort(cmp)){if(['__proto__','constructor','prototype'].includes(k))throw TypeError('Unsafe key');o[k]=canonical(x[k]);}return o;}
const stable=x=>JSON.stringify(canonical(x)),same=(a,b)=>stable(a)===stable(b),bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length,number=x=>F(x)?x:null;
function view(v){if(!obj(v)||![50,250,1000,5000,30000].includes(v.scaleMs)||!['all-records','visible-only','not-observed'].includes(v.scope)||!S(v.lens)||!S(v.appearanceVersion)||!S(v.projectionVersion)||!S(v.style))throw TypeError('Incomplete view definition');return {scaleMs:v.scaleMs,lens:v.lens,appearanceVersion:v.appearanceVersion,projectionVersion:v.projectionVersion,style:v.style,scope:v.scope};}
const canonicalObservationId=(hash,scale,start,end)=>scale===1000?hash+':'+start+':'+end:hash+':'+scale+'ms:'+start+':'+end;
function nodes(w,scale){const m=new Map();for(const n of w?.nodes??[]){if(n.numericOnly)continue;if(!S(n.id)||m.has(n.id)||!H(n.sourceHash)||!I(n.startFrame)||!I(n.endFrame)||n.startFrame<0||n.endFrame<=n.startFrame||n.id!==canonicalObservationId(n.sourceHash,scale,n.startFrame,n.endFrame))throw TypeError('Invalid observation provenance');m.set(n.id,n);}return m;}
function cal(w,d){if(!w||!S(d))return null;return w.stats?.domains?.find(x=>x.domain===d)?.calibration??(w.calibration?.comparisonDomain===d?w.calibration:null);}
// Hash only the numeric, canonical calibration object, never source audio.
export async function calibrationTokensForWorld(w){
 const out=Object.create(null);if(!globalThis.crypto?.subtle)return out;
 for(const row of w?.stats?.domains??[]){if(!S(row.domain)||!row.calibration)continue;try{
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(row.calibration)));out[row.domain]=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
 }catch{/* Comparison itself still checks the full canonical calibration; omit unavailable hash. */}}
 return out;
}
function ce(c,token){return c?{version:c.version??null,lens:c.lens??null,domain:c.comparisonDomain??c.domain??null,referenceCount:I(c.referenceCount)?c.referenceCount:null,threshold:number(c.threshold),contentToken:H(token)?token:null}:null;}
const KEYS=['forest','snow','crystal','shore'];
function weights(w){return obj(w)&&KEYS.every(k=>F(w[k])&&w[k]>=0&&w[k]<=1)&&Math.abs(KEYS.reduce((s,k)=>s+w[k],0)-1)<1e-6?Object.fromEntries(KEYS.map(k=>[k,w[k]])):null;}
function visual(n){
 const r=n.recipe??{},m=r.mosaic,c=m?.context,p=n.valid===true&&!n.notComparable&&[n.x,n.y,n.z].every(F)?[n.x,n.y,n.z]:null;
 return {id:n.id,sourceHash:n.sourceHash,sourceSpan:[n.startFrame,n.endFrame],domain:n.comparisonDomain??null,available:!!p,position:p,zone:p?n.zone??null:null,displayClamped:n.displayClamped===true,
 family:p&&S(visualFamily(r))?visualFamily(r):null,recipeVersion:p&&S(r.version)?r.version:null,mosaic:p&&m?{weights:weights(m.weights),individualWeights:weights(m.individualWeights??m.weights),dominant:m.dominant??null,variant:m.variant??null,context:c?{version:c.version??null,scope:c.scope??null,mix:number(c.mix),threshold:number(c.threshold),totalNeighbors:I(c.totalNeighbors)?c.totalNeighbors:null,usedNeighbors:Array.isArray(c.usedNeighbors)?c.usedNeighbors.filter(e=>S(e.id)&&F(e.d)&&e.d>=0&&F(e.influence)&&e.influence>=0).slice(0,8).map(e=>({id:e.id,d:e.d,influence:e.influence})):null}:null}:null,unavailableReason:p?null:n.reason??'no measured anchor'};
}
function changes(a,b){if(a.available!==b.available)return ['availability'];if(!a.available)return [];const d=[];if(!same(a.position,b.position)||a.zone!==b.zone||a.displayClamped!==b.displayClamped)d.push('placement');if(a.family!==b.family)d.push('family');if(!same(a.mosaic?.weights??null,b.mosaic?.weights??null)||a.mosaic?.dominant!==b.mosaic?.dominant||a.mosaic?.variant!==b.mosaic?.variant)d.push('mosaic');if(!same(a.mosaic?.context??null,b.mosaic?.context??null))d.push('context');return d;}
export function buildGrowthEvent({kind='append',sourceHash=null,beforeRevision,afterRevision,beforeSources,afterSources,beforeView,afterView,oldWorld=null,newWorld=null,sourceObservationIds=[],recordedAt,calibrationTokensBefore={},calibrationTokensAfter={}}){
 if(!['append','appearance-change','calibration-change','view-recompute','legacy-gap'].includes(kind)||!I(beforeRevision)||beforeRevision<0||afterRevision!==beforeRevision+1||!srcs(beforeSources)||!srcs(afterSources)||!prefix(beforeSources,afterSources)||!Array.isArray(sourceObservationIds)||!sourceObservationIds.every(S)||new Set(sourceObservationIds).size!==sourceObservationIds.length||typeof recordedAt!=='string'||!F(Date.parse(recordedAt)))throw TypeError('Invalid committed event');
 if(kind==='append'&&(!H(sourceHash)||afterSources.length!==beforeSources.length+1||afterSources.at(-1)!==sourceHash))throw TypeError('Append source mismatch');
 if(kind!=='append'&&(sourceHash!==null||afterSources.length!==beforeSources.length))throw TypeError('Non-append must preserve source order');
 const bv=beforeView?view(beforeView):null,av=view(afterView),old=nodes(oldWorld,bv?.scaleMs??av.scaleMs),next=nodes(newWorld,av.scaleMs),sourceIds=new Set(sourceObservationIds),deltas=[],unknown=[],counts={added:0,unsupported:0,changed:0,unchanged:0,unknown:0};
 const equalView=!!bv&&same(bv,av)&&av.scope==='all-records'&&!!oldWorld&&!!newWorld;
 for(const [id,n] of Array.from(next).sort((a,b)=>cmp(a[0],b[0]))){
  if(!afterSources.includes(n.sourceHash))throw TypeError('Foreign observation');const p=old.get(id),after=visual(n);
  if(kind==='append'&&n.sourceHash===sourceHash){if(!sourceIds.has(id)||p)throw TypeError('Uncommitted or reused source interval');const status=after.available?'added':'unsupported';counts[status]++;deltas.push({id,status,before:null,after,changes:[]});continue;}
  if(!p){counts.unknown++;unknown.push({id,reason:'prior view missing'});continue;}
  if(p.sourceHash!==n.sourceHash||p.startFrame!==n.startFrame||p.endFrame!==n.endFrame)throw TypeError('Observation source span changed');
  const c0=cal(oldWorld,p.comparisonDomain),c1=cal(newWorld,n.comparisonDomain);
  if(!equalView||p.comparisonDomain!==n.comparisonDomain||!c0||!c1||!same(c0,c1)){counts.unknown++;unknown.push({id,reason:!equalView?'view definition differs or incomplete':!c0||!c1?'calibration missing':'comparison calibration changed',beforeCalibration:ce(c0,calibrationTokensBefore[p.comparisonDomain]),afterCalibration:ce(c1,calibrationTokensAfter[n.comparisonDomain])});continue;}
  const before=visual(p),d=changes(before,after);
  if(d.length){counts.changed++;deltas.push({id,status:'changed',before,after,changes:d});}else counts.unchanged++;
 }
 for(const id of old.keys())if(!next.has(id)){counts.unknown++;unknown.push({id,reason:'later view missing; not deletion'});}
 if(kind==='append')for(const id of sourceIds)if(!next.has(id)){counts.unknown++;unknown.push({id,reason:'new source interval not inspected'});}
 const ds=new Set([...old.values(),...next.values()].map(n=>n.comparisonDomain).filter(S));
 const calibrationChanges=Array.from(ds).sort(cmp).map(d=>{const b=cal(oldWorld,d),a=cal(newWorld,d);return {domain:d,same:!!b&&!!a&&same(b,a),before:ce(b,calibrationTokensBefore[d]),after:ce(a,calibrationTokensAfter[d])};});
 return {version:GROWTH_HISTORY_VERSION,kind,sourceHash,beforeRevision,afterRevision,beforeSources:beforeSources.slice(),afterSources:afterSources.slice(),recordedAt,beforeView:bv,afterView:av,coverage:equalView?'comparable-full-view':'partial-or-different-view',counts,deltas,unknown,calibrationChanges,interpretation:'appearance history only, no changed acoustic distance asserted'};
}
export function emptyGrowthHistory(coreSources=[],{baselineRevision=0}={}){
 if(!srcs(coreSources)||!I(baselineRevision)||baselineRevision<0)throw TypeError('Invalid baseline');
 return {version:GROWTH_HISTORY_VERSION,baselineRevision,headRevision:baselineRevision,baselineSources:coreSources.slice(),sourceOrder:coreSources.slice(),events:[],omitted:{events:0,evidence:0,throughRevision:null},continuity:'starts-here-no-prior-claims'};
}
export function appendGrowthHistory(history,events,{committedRevision,committedSources,maxEvents=GROWTH_HISTORY_LIMITS.events,maxBytes=GROWTH_HISTORY_LIMITS.bytes,maxEvidence=GROWTH_HISTORY_LIMITS.evidencePerEvent}={}){
 if(history?.version!==GROWTH_HISTORY_VERSION||!Array.isArray(events)||!events.length||!srcs(committedSources)||!I(committedRevision)||committedRevision<=history.headRevision||!I(maxEvents)||maxEvents<1||!I(maxBytes)||maxBytes<1024||!I(maxEvidence)||maxEvidence<0)throw TypeError('Invalid history append');
 const h=clone(history),first=events[0],seen=new Set(),incoming=[];
 if(!prefix(h.sourceOrder,first.beforeSources))throw TypeError('History not a prefix of committed ledger');
 const gap=!same(h.sourceOrder,first.beforeSources);
 for(const e of events){
  if(e?.version!==GROWTH_HISTORY_VERSION||e.afterRevision!==committedRevision||e.beforeRevision<h.headRevision||!same(e.afterSources,committedSources)||!same(e.beforeSources,first.beforeSources)||e.kind!==first.kind||e.sourceHash!==first.sourceHash)throw TypeError('Event does not match committed core');
  const k=stable(e.afterView);if(seen.has(k))throw TypeError('Duplicate history view');seen.add(k);
  const x=clone(e),n=x.deltas.length+x.unknown.length;x.omittedEvidence=Math.max(0,n-maxEvidence);
  if(n>maxEvidence){x.deltas=x.deltas.slice(0,maxEvidence);x.unknown=x.unknown.slice(0,Math.max(0,maxEvidence-x.deltas.length));}
  h.omitted.evidence+=x.omittedEvidence;incoming.push(x);
 }
 h.events.push({revision:committedRevision,sourceOrder:committedSources.slice(),gapBefore:gap?{reason:'unrecorded source additions',fromRevision:h.headRevision,fromSources:h.sourceOrder.slice(),toSources:first.beforeSources.slice()}:null,views:incoming});
 h.headRevision=committedRevision;h.sourceOrder=committedSources.slice();if(gap)h.continuity='contains-explicit-gap';
 while(h.events.length>maxEvents||bytes(h)>maxBytes){if(!h.events.length)throw RangeError('Growth sidecar root exceeds budget');const e=h.events.shift();h.omitted.events++;h.omitted.throughRevision=e.revision;h.omitted.evidence+=e.views.reduce((s,v)=>s+v.deltas.length+v.unknown.length,0);}
 return h;
}
export function checkGrowthBinding(history,coreSources,coreRevision){
 if(history?.version!==GROWTH_HISTORY_VERSION||!srcs(history.sourceOrder)||!srcs(coreSources)||!I(coreRevision)||!I(history.headRevision))return {ok:false,reason:'invalid sidecar/root'};
 if(history.headRevision>coreRevision||!prefix(history.sourceOrder,coreSources))return {ok:false,reason:'different or newer core ledger'};
 return {ok:true,state:same(history.sourceOrder,coreSources)?'bound-current-source-order':'bound-older-prefix',missingSourceCount:coreSources.length-history.sourceOrder.length};
}
