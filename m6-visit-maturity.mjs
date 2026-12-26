// W5b: one paper-thin local interpretation of a verified pair. Not a count,
// maturity estimate, age, acoustic relation or geographical assertion.
// This module NEVER changes terrain, stored observations or source positions.
import {VERSION as ECHO_VERSION,deriveEchoWitness} from './echo-visit.mjs';
import {surfacePoint} from './worldrium-mosaic.mjs';
export const VERSION='soundrium.visual-visit.v0';
export const RULES=Object.freeze({radius:.30,samples:48,localSupportFloor:.006,terrainSupportFloor:.006,waterClearance:.02,flatLift:.075,sphereInwardLift:.12});
// Fixed radius, fixed samples and fixed lift regardless of match count or
// distances. Geometry, if possible, is exactly one thin outline per later ID.
const validPoint=(p)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const identity=(m)=>m&&typeof m.sourceHash==='string'&&m.id===m.sourceHash+':'+m.startFrame+':'+m.endFrame;
const cmp=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
function validWitness(w){
 return w?.version===ECHO_VERSION&&w.ok===true&&w.exposureK===4&&w.maturity===null&&w.pair?.kind==='later-same-place'&&
   Array.isArray(w.supported)&&Array.isArray(w.unsupported)&&Array.isArray(w.unresolved)&&Array.isArray(w.markers);
}
function localRing(m,t){
 if(m.zone!=='ground'&&m.zone!=='horizon')return {reason:'not-local-ground'};
 if(!t||typeof t.localFootprintSupportAt!=='function'||typeof t.guardAt!=='function'||typeof t.supportAt!=='function'||typeof t.heightAt!=='function'||!Number.isFinite(t.waterLevel))return {reason:'local-support-unavailable'};
 if(![m.x,m.y,m.z].every(Number.isFinite))return {reason:'local-anchor-unavailable'};
 const r=RULES;
 function sample(x,z){
  const own=t.localFootprintSupportAt(m.id,x,z),all=t.supportAt(x,z),gap=t.guardAt(x,z),height=t.heightAt(x,z);
  if(![own,all,gap,height].every(Number.isFinite))return {reason:'local-support-unavailable'};
  if(own<=r.localSupportFloor)return {reason:'outside-own-footprint'};
  if(gap!==0||all<=r.terrainSupportFloor)return {reason:'postguard-support-unavailable'};
  if(height<=t.waterLevel+r.waterClearance)return {reason:'water-clamped'};
  return {height};
 }
 // Centre and rim/chord midpoints must all be supported; no partial rings,
 // no extrapolated bridge. Additional radial checks cover the narrow disc.
 const centre=sample(m.x,m.z);if(centre.reason)return centre;
 const points=[],sphere=[];
 for(let i=0;i<r.samples*2;i++){
  const angle=Math.PI*2*i/(r.samples*2),dx=Math.cos(angle)*r.radius,dz=Math.sin(angle)*r.radius;
  for(const k of [.5,1]){
   const x=m.x+dx*k,z=m.z+dz*k,q=sample(x,z);if(q.reason)return q;
   if(k!==1||i%2)continue;
   points.push([x,q.height+r.flatLift,z]);
   // The ordinary globe maps flat height inward with a scale of .80.
   // Extra inward lift avoids intersecting the projected triangle surface.
   sphere.push(surfacePoint(x,z,q.height+r.sphereInwardLift/.80).toArray());
  }
 }
 if(!points.every(validPoint)||!sphere.every(validPoint))return {reason:'local-projection-unavailable'};
 return {ring:{id:m.id,sourceHash:m.sourceHash,startFrame:m.startFrame,endFrame:m.endFrame,role:'later',zone:m.zone,
   kind:'paper-thin-one-pair-outline',count:1,radius:r.radius,closed:true,flat:points,sphere,anchor:[m.x,m.y,m.z]}};
}
// Input is the direct output of deriveEchoWitness after the real source proof
// has been rehashed by the caller, not an arbitrary persisted/rendered flag.
// Unsupported and unresolved evidence are retained as separate counts; they
// cannot enter the geometry path. Existing earlier comparison anchors and
// supported later fallback markers remain ordinary Echo projection guides.
export function planM6VisitMaturity(witness,terrain){
 const unavailable={version:VERSION,ok:false,maturity:null,rings:[],fallbacks:[],earlierMarkers:[],supported:0,unsupported:0,unresolved:0};
 if(!validWitness(witness))return {...unavailable,reason:'pair-witness-unavailable'};
 const supported=witness.supported,excluded=new Set([...witness.unsupported,...witness.unresolved].map(q=>q.id));
 const laterBy=new Map(),earlierBy=new Map();
 for(const m of witness.markers){
  if(!identity(m))continue;
  const map=m.role==='later'&&m.sourceHash===witness.pair.b?laterBy:m.role==='earlier'&&m.sourceHash===witness.pair.a?earlierBy:null;
  if(!map)continue;if(map.has(m.id))return {...unavailable,reason:'duplicate-anchor'};map.set(m.id,m);
 }
 const rings=[],fallbacks=[],used=new Set(),earlierIds=new Set();
 for(const q of supported.slice().sort(cmp)){
  if(used.has(q.id)||excluded.has(q.id)||!Array.isArray(q.testedIds)||q.testedIds.length!==4||new Set(q.testedIds).size!==4||!Array.isArray(q.matched)||q.matched.length===0||!q.matched.every(h=>q.testedIds.includes(h.id)&&Number.isFinite(h.distance)&&h.distance>=0&&h.distance<=q.threshold))
    return {...unavailable,reason:'inconsistent-pair-evidence'};
  used.add(q.id);for(const h of q.matched)earlierIds.add(h.id);
  if(!q.visible)continue;
  const m=laterBy.get(q.id);if(!m)continue;
  const local=localRing(m,terrain?.userData??terrain);
  if(local.ring)rings.push(local.ring);else fallbacks.push({id:m.id,marker:{...m},reason:local.reason});
 }
 return {version:VERSION,ok:true,maturity:null,exposureK:4,pair:{...witness.pair},rings,fallbacks,
  earlierMarkers:[...earlierBy.values()].filter(m=>earlierIds.has(m.id)).sort(cmp).map(m=>({...m})),
  supported:supported.length,unsupported:witness.unsupported.length,unresolved:witness.unresolved.length,
  interpretation:'Selected verified pair only; paper outline on locally supported terrain; fallback is a projection guide; no age or accumulated visit count.'};
}
export function deriveM6VisitMaturity(echoOptions,terrain){return planM6VisitMaturity(deriveEchoWitness(echoOptions),terrain);}
export function ringPointsForView(ring,view){return view==='sphere'||view==='globe'||view==='worldrium'?ring?.sphere:ring?.flat;}
