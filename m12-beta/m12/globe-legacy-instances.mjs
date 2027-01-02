// Render-only adapter for the old confirmed D local parts. One retained batch
// per original primitive/material; no expanded triangle duplication.
import * as THREE from '../vendor/three.module.min.js';
import {globeFrame} from './observed-scene-mesh.mjs';
const vec=a=>new THREE.Vector3(...a);
export function mountLegacyInstances(mesh,transport,revisionHash){
 if(mesh?.scaleSeconds!==1||transport?.scaleSeconds!==1||transport?.revisionHash!==revisionHash||transport?.version!=='soundrium.m12.legacy-d-local-art.v1'||transport.canonicalGeometry!==false)throw Error('local art revision/scale mismatch');
 const anchors=new Map(mesh.anchors.map(a=>[a.id,a])),matrices=new Map(),group=new THREE.Group(),old=new THREE.Matrix4(),placed=new THREE.Matrix4(),ownerIds=new Set(),allOwnerIds=new Set(),skyShown=new Set((mesh.skyAnchors??[]).map(x=>x.ownerId));
 try{
  for(const r of transport.roots){
   const a=anchors.get(r.id);if(!a||matrices.has(r.id))throw Error('legacy local part anchor missing/duplicate');
   const {east,radial,north}=globeFrame(r.x,r.z),inside=mesh.mode==='inside';
   // Positive determinant required by instancing. Exterior uses the opposite
   // local north basis; decoration direction does not imply source direction.
   const basis=mesh.mode==='garden'?new THREE.Matrix4():new THREE.Matrix4().makeBasis(vec(east),vec(radial).multiplyScalar(inside?-1:1),vec(north).multiplyScalar(inside?1:-1));
   const m=new THREE.Matrix4().makeTranslation(...a.position).multiply(basis).multiply(new THREE.Matrix4().makeScale(.82,.82,.82)).multiply(new THREE.Matrix4().makeTranslation(-r.x,-r.y,-r.z));
   if(!(m.determinant()>0))throw Error('invalid local sphere frame');matrices.set(r.id,m);
  }
  for(const b of transport.batches){
   if(b.positions.length!==b.normals.length||b.positions.length%3||b.matrices.length!==b.nodeIds.length*16||b.colors.length!==b.nodeIds.length*3)throw Error('legacy batch layout');
   const indexes=[];for(let i=0;i<b.nodeIds.length;i++){const id=b.nodeIds[i];if(!matrices.has(id))throw Error('unbound legacy local part');allOwnerIds.add(id);if(!skyShown.has(id))indexes.push(i);}if(!indexes.length)continue;
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(b.positions,3));g.setAttribute('normal',new THREE.BufferAttribute(b.normals,3));if(b.indices)g.setIndex(new THREE.BufferAttribute(b.indices,1));g.computeBoundingSphere();
   const x=b.material,base={color:0xffffff,opacity:x.opacity,transparent:x.transparent,depthWrite:x.depthWrite,side:x.side,toneMapped:x.toneMapped};
   const mat=x.basic?new THREE.MeshBasicMaterial(base):new THREE.MeshStandardMaterial({...base,roughness:x.roughness,metalness:x.metalness});
   const obj=new THREE.InstancedMesh(g,mat,indexes.length);group.add(obj);obj.name=b.name;obj.userData={nodeIds:indexes.map(i=>b.nodeIds[i]),selectable:b.selectable};const color=new THREE.Color();
   for(let j=0;j<indexes.length;j++){const i=indexes[j],id=b.nodeIds[i],t=matrices.get(id);if(!t)throw Error('unbound legacy local part');old.fromArray(b.matrices,i*16);placed.multiplyMatrices(t,old);obj.setMatrixAt(j,placed);obj.setColorAt(j,color.fromArray(b.colors,i*3));ownerIds.add(id);}
   obj.instanceMatrix.needsUpdate=true;obj.instanceColor.needsUpdate=true;obj.computeBoundingSphere();
  }
  if(allOwnerIds.size!==transport.ownerCount)throw Error('legacy owner count mismatch');
  return {group,ownerIds,dispose:()=>disposeGroup(group)};
 }catch(e){disposeGroup(group);throw e;}
}
function disposeGroup(g){g.traverse(x=>{x.geometry?.dispose();x.material?.dispose?.();x.isInstancedMesh&&x.dispose?.();});}
