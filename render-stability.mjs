// Presentation only: no observation, project storage, or audio ownership.
export function createSceneDisposer(root){
 const done=new WeakSet();
 const resources=(object,geometries,materials)=>object.traverse(n=>{
  if(n.geometry)geometries.add(n.geometry);
  for(const m of Array.isArray(n.material)?n.material:[n.material])if(m)materials.add(m);
 });
 return object=>{
  if(!object||done.has(object))return;
  done.add(object);object.removeFromParent();
  const geos=new Set(),mats=new Set(),liveGeos=new Set(),liveMats=new Set();
  resources(object,geos,mats);
  // Three.js owns the per-instance GPU attributes separately, and listens to
  // the InstancedMesh dispose event, not its geometry's dispose event.
  object.traverse(n=>{if(n!==object&&done.has(n))return;done.add(n);if(n.isInstancedMesh)n.dispose();});
  if(root)resources(root,liveGeos,liveMats);
  for(const g of geos)if(!liveGeos.has(g))g.dispose();
  for(const m of mats)if(!liveMats.has(m))m.dispose();
 };
}
export function createRenderDirtyTracker(){
 let previous=null;
 return {reset(){previous=null;},changed(values){return !previous||values.length!==previous.length||values.some((v,i)=>!Object.is(v,previous[i]));},commit(values){previous=values.slice();}};
}
// Exact same first 180 entries as the former per-frame stable sort.
export function createNearestEdgeCache(limit=180){
 let previous=null,result=[];
 return edges=>{
  if(edges!==previous){previous=edges;result=(edges||[]).slice().sort((a,b)=>a.d-b.d).slice(0,limit);}
  return result;
 };
}
// Layer failures are not observation failures; only a successful build is
// eligible for a cache hit. A subsequent explicit refresh retries.
export function buildVisualLayer(key,{buildPlan,buildLayer=null,addLayer=null,disposeLayer=null}){
 if(!key)return {key:null,plan:null,layer:null};
 let layer=null;
 try{
  const plan=buildPlan();
  if(buildLayer){layer=buildLayer(plan);addLayer?.(layer);}
  return {key,plan,layer};
 }catch(error){
  if(layer)try{disposeLayer?.(layer)}catch{}
  return {key:null,plan:null,layer:null,error};
 }
}
