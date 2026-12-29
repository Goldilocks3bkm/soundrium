// Detached local M7-R3 candidate for confirmed D only. The old solver's
// measured local parts are reused, not approximated by the macro faceted art.
// The old capped macro ledger is deliberately excluded: a selected D fringe
// is not a complete multi-scale corpus. No world revision or raw data is edited.
import {attachRecipes} from '../scene-recipe-mosaic.mjs';
import {attachSwirlForms} from '../swirl-forms.mjs';
import {compileM7R3SceneIntents} from '../m7r2-scene-intent.mjs';
import {visualRecipe} from '../scene-intent.mjs';
import {buildTerrain} from '../terrain-mosaic.mjs';
import {buildObjects} from '../objects-mosaic.mjs';
export const LOCAL_ART_VERSION='soundrium.m12.legacy-d-local-art.v1';
export function compileLegacyDetailedArt(layer){
 if(layer?.scaleSeconds!==1||layer.kind!=='D'||!Array.isArray(layer.world?.nodes)||!Array.isArray(layer.world.allEdges))throw Error('confirmed 1s D layer required');
 if(layer.world.nodes.some(n=>n.previewCompact||n.provisional||n.recipe||n.sceneIntent))throw Error('undecorated confirmed D only');
 const w=structuredClone(layer.world),options={allFragments:w.nodes};
 attachSwirlForms(attachRecipes(w,options));compileM7R3SceneIntents(w,options);
 return {version:LOCAL_ART_VERSION,world:w,macroIncluded:false,canonicalGeometry:false};
}
export function buildLegacyDetailedArt(layer,{style='garden'}={}){
 const plan=compileLegacyDetailedArt(layer),w=plan.world,terrain=buildTerrain(w,style,{macroEnabled:false});
 const objects=buildObjects(w,terrain,style);
 const expected=w.nodes.filter(n=>n.valid===true&&!n.notComparable&&n.zone&&visualRecipe(n)).map(n=>n.id);
 const rendered=new Set();for(const c of objects.children)for(const id of c.userData?.nodeIds??[])rendered.add(id);
 return {...plan,terrain,objects,expected,rendered:[...rendered].sort(),pending:expected.filter(id=>!rendered.has(id))};
}

// Reload only selected D supports from independently verified pages. The
// committed packet owns coordinates, relation identities and distance witnesses.
// Never redraw a reconstructed graph if it differs from the pinned packet.
import {compileLayeredWorld} from '../layered-world.mjs';
import {verifyWorldRevisionPacket} from './world-revision-contract.mjs';
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
export async function rehydrateLegacyD(packet,{readSourcePages,signal}={}){
 if(!await verifyWorldRevisionPacket(packet)||typeof readSourcePages!=='function')throw Error('verified revision and D page provider required');
 const l=packet.layers.find(x=>x.scaleSeconds===1&&x.kind==='D');if(!l)throw Error('no detailed D layer');
 const wanted=new Map(l.nodes.map(n=>[n.id,n])),rows=[],sources=packet.sourceEvidence;
 for(const s of sources){
  if(!l.nodes.some(n=>n.sourceHash===s.sourceHash))continue;
  for await(const page of readSourcePages(s.sourceHash,s.evidenceRoot)){
   if(signal?.aborted)throw Error('aborted');
   for(const n of page.fragments){const p=wanted.get(n.id);if(!p)continue;if(n.previewCompact||n.sourceHash!==p.sourceHash||n.startFrame!==p.startFrame||n.endFrame!==p.endFrame||n.comparisonDomain!==p.comparisonDomain)throw Error('D support mismatch');rows.push(n);wanted.delete(n.id);}
  }
 }
 if(wanted.size)throw Error('missing detailed D support');
 const lens=Object.values(l.calibration).find(x=>x?.detail||x?.coarse)?.detail?'detail':'coarse';
 // Current M12 browser uses the detail lens. Try each supported lens only to
 // match the committed graph; do not expose a candidate until exact equality.
 for(const kind of [lens,lens==='detail'?'coarse':'detail']){
  const candidate=compileLayeredWorld(rows,{lens:kind,calibrationByDomain:l.calibration}).world;
  const m=new Map(candidate.nodes.map(n=>[n.id,n]));
  if(!l.nodes.every(p=>{const n=m.get(p.id);return n&&[n.x??null,n.y??null,n.z??null].every((x,i)=>x===p.position[i])&&n.zone===p.zone&&(n.notComparable===false)===p.comparable&&JSON.stringify(stable(n.geometry??null))===JSON.stringify(stable(p.textureGeometry));}))continue;
  const edges=candidate.allEdges.map(e=>{const ids=[e.a,e.b].sort(cmp);return {a:ids[0],b:ids[1],d:e.d};}).sort((a,b)=>cmp(a.a,b.a)||cmp(a.b,b.b));
  if(edges.length!==l.edges.length||edges.some((e,i)=>e.a!==l.edges[i].a||e.b!==l.edges[i].b||e.d!==l.edges[i].d))continue;
  return {kind:'D',scaleSeconds:1,world:candidate};
 }
 throw Error('D local art graph differs from pinned world');
}

// Completed local object batches, using the existing instanced geometry and
// materials byte-for-byte. Keep the original flat base and local transforms;
// a renderer can re-anchor them on the verified display sphere, not a new graph.
export function packLegacyDetailedArt(built,revisionHash){
 if(built?.version!==LOCAL_ART_VERSION||!/^[0-9a-f]{64}$/.test(revisionHash)||built.pending.length)throw Error('unsupported local art transport');
 built.objects.userData.update(1,true);
 const rendered=new Set(built.rendered),roots=built.world.nodes.filter(n=>rendered.has(n.id)).map(n=>({id:n.id,x:n.x,y:n.zone==='sky'?n.y:built.terrain.userData.heightAt(n.x,n.z),z:n.z}));
 const rootIds=new Set(roots.map(n=>n.id)),batches=[];
 for(const o of built.objects.children){
  if(!o.isInstancedMesh||!o.visible)continue;
  const g=o.geometry,m=o.material;
  if(!g.attributes.position||!g.attributes.normal||!o.instanceColor)throw Error('unsupported local part geometry');
  const ids=[...o.userData.nodeIds];
  if(ids.length!==o.count||ids.some(id=>!rootIds.has(id)))throw Error('legacy local part lost owner');
  batches.push({name:o.name,nodeIds:ids,selectable:o.userData.selectable!==false,positions:g.attributes.position.array.slice(),normals:g.attributes.normal.array.slice(),indices:g.index?.array.slice()??null,matrices:o.instanceMatrix.array.slice(0,o.count*16),colors:o.instanceColor.array.slice(0,o.count*3),
   material:{basic:m.isMeshBasicMaterial===true,opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite,side:m.side,toneMapped:m.toneMapped,roughness:m.roughness??null,metalness:m.metalness??null}});
 }
 if(new Set(batches.flatMap(b=>b.nodeIds)).size!==rootIds.size)throw Error('completed local art lost owner');
 return {version:LOCAL_ART_VERSION,revisionHash,scaleSeconds:1,pose:'complete',macroIncluded:false,canonicalGeometry:false,roots,batches,ownerCount:roots.length};
}
