// Detached R2c F8 taxonomy: geometric structures, not every qualifying
// adjective. Counts only renderer-accepted witnesses/components.
// One local owner is one primary structure; one independently supported
// regional component is one primary structure. Colors never become types.
export const M7_R2_COUNTS_VERSION='soundrium.m7-r2.f8-counts.v1';
const alias=Object.freeze({
 tower:'strata-tower','strata-tower':'strata-tower',
 'folded-layer':'layered-strata','layered-strata':'layered-strata',
 'column-row':'column-row','open-arch':'open-arch',
 'finite-sector-fan':'finite-sector-fan','multi-panel-crown':'multi-panel-crown',
 'crystal-cluster':'crystal-cluster','sky-particle-cluster':'sky-particle-cluster',
 'alternating-layer-shelf':'alternating-layer-shelf',
 'vertical-woven-wall':'vertical-woven-wall','woven-wall':'vertical-woven-wall',
 membrane:'membrane',ribbon:'ribbon',
 basin:'basin','water-basin':'basin','open-rim':'open-rim',
 shelf:'shelf','slope-shelf':'draped-shelf','draped-shelf':'draped-shelf','draped-dune':'draped-dune','draped-bank':'draped-bank',
 'draped-rim':'draped-rim','terrain-rim':'draped-rim',dune:'dune','folded-bank':'folded-bank'
});
const order=['vertical-woven-wall','alternating-layer-shelf','column-row','open-arch','finite-sector-fan','multi-panel-crown','crystal-cluster','sky-particle-cluster','membrane','ribbon'];
const localDescriptors=new Set(['membrane','ribbon','crystal-cluster','multi-panel-crown','finite-sector-fan']);
const localPrimaries=new Set(order);
const regionPrimaries=new Set(['strata-tower','layered-strata','basin','open-rim','shelf','draped-shelf','draped-rim','draped-dune','draped-bank','dune','folded-bank']);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const type=k=>Object.hasOwn(alias,k)?alias[k]:null;
const sorted=a=>[...a].sort(cmp);
function histogram(rows,fn){const out={};for(const r of rows)for(const k of fn(r))out[k]=(out[k]??0)+1;return Object.fromEntries(Object.entries(out).sort(([a],[b])=>cmp(a,b)));}
/** Input regional components must be accepted/visible by the renderer plan
 * (occlusion camera masks are separate). Local acceptedStructures is the
 * existing all-partIds accepted witness ledger, not candidate labels. */
export function summarizeM7R2StructureCounts(regionalComponents=[],localWitnesses=[]){
 const byKey=new Map(),bad=[],local=new Map();
 const put=(key,row)=>{const p=byKey.get(key);if(!p){byKey.set(key,row);return;}
  if(p.primary!==row.primary||p.ownerId!==row.ownerId){byKey.delete(key);bad.push({key,reason:'contradictory-geometry-classification'});}
 };
 const regionKnown=new Set();
 for(const r of regionalComponents){
  if(r?.valid!==true||typeof r.ownerId!=='string'||typeof r.key!=='string'||!r.indices?.length){bad.push({key:r?.key??null,reason:'unproved-regional-component'});continue;}
  const k=type(r.geometryKind);
  if(!regionPrimaries.has(k)){bad.push({key:r.key,reason:'unknown-regional-primary',kind:r.geometryKind??null});continue;}
  const key='regional:'+r.key;
  // Same accepted component from another presentation layer is not another
  // physical object. Its descriptors are geometry kinds only, not pigment.
  if(regionKnown.has(key)&&!byKey.has(key))continue;regionKnown.add(key);
  put(key,{key,scope:'regional',ownerId:r.ownerId,primary:k,descriptors:[]});
 }
 for(const w of localWitnesses){
  if(typeof w?.ownerId!=='string'||!Array.isArray(w.acceptedStructures))continue;
  let kinds=local.get(w.ownerId);if(!kinds)local.set(w.ownerId,kinds=new Set());
  for(const k0 of w.acceptedStructures){const k=type(k0);if(!localPrimaries.has(k)){bad.push({key:'local:'+w.ownerId,reason:'unknown-local-primary',kind:k0});continue;}kinds.add(k);}
 }
 for(const [ownerId,kinds] of local){
  if(!kinds.size)continue;const key='local:'+ownerId,prior=order.filter(k=>kinds.has(k)),primary=prior[0];
  // Two distinct root topologies are contradictory for one individual.
  const subShelf=kinds.has('vertical-woven-wall')&&kinds.has('alternating-layer-shelf');
  const roots=prior.filter(k=>!localDescriptors.has(k)&&!(subShelf&&k==='alternating-layer-shelf'));
  if(roots.length>1||roots.length===1&&prior.length>1&&prior[0]!==roots[0]||kinds.has('finite-sector-fan')&&kinds.has('multi-panel-crown')){
   bad.push({key,reason:'contradictory-local-primary',kinds:sorted(kinds)});continue;
  }
  const descriptors=prior.slice(1).filter(k=>localDescriptors.has(k)||(subShelf&&k==='alternating-layer-shelf'));
  // An indexed ribbon is a membrane subtype, not two separate descriptors.
  if(descriptors.includes('ribbon')&&descriptors.includes('membrane'))descriptors.splice(descriptors.indexOf('membrane'),1);
  put(key,{key,scope:'local',ownerId,primary,descriptors:sorted(descriptors)});
 }
 const rows=[...byKey.values()].sort((a,b)=>cmp(a.key,b.key)),owners=new Set(rows.map(r=>r.ownerId));
 const primaryKinds=histogram(rows,r=>[r.primary]),secondaryDescriptors=histogram(rows,r=>r.descriptors);
 const rejected=[...new Map(bad.map(r=>[JSON.stringify(r),r])).values()].sort((a,b)=>cmp(JSON.stringify(a),JSON.stringify(b)));
 return {version:M7_R2_COUNTS_VERSION,primaryKinds,secondaryDescriptors,primaryTotal:rows.length,structureOwners:owners.size,
 localOwnerCount:rows.filter(r=>r.scope==='local').length,regionalComponentCount:rows.filter(r=>r.scope==='regional').length,
 rows,rejected};
}
