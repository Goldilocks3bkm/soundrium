import * as THREE from './vendor/three.module.min.js';
import { buildPhenomena } from './phenomena-mosaic.mjs';
import { buildObjects } from './objects-mosaic.mjs';
import {usesM7X5LocalReveal} from './m7-x5-local-plan.mjs';
import {skyMosaicWitness,stableSkyOrder} from './sky-mosaic.mjs';
export const SPHERE_RADIUS=34;
export const MAP_EXTENT=43;
const C=(v,a,b)=>Math.min(b,Math.max(a,v));
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
export function sphereFrame(x,z){
 const lon=C(x/MAP_EXTENT,-1,1)*Math.PI,lat=C(z/MAP_EXTENT,-1,1)*Math.PI/2;
 const radial=V(Math.sin(lon)*Math.cos(lat),Math.sin(lat),Math.cos(lon)*Math.cos(lat));
 const east=V(Math.cos(lon),0,-Math.sin(lon)),north=V(-Math.sin(lon)*Math.sin(lat),Math.cos(lat),-Math.cos(lon)*Math.sin(lat));
 const inward=radial.clone().negate(),basis=new THREE.Matrix4().makeBasis(east,inward,north);
 return {radial,east,north,inward,basis,lon,lat};
}
export function surfacePoint(x,z,height=0){return sphereFrame(x,z).radial.multiplyScalar(SPHERE_RADIUS-height*.80)}
export function nodeBase(n,terrain){
 const f=sphereFrame(n.x,n.z), flatY=n.zone==='sky'?n.y:terrain.userData.heightAt(n.x,n.z);
 const radius=n.zone==='sky'?SPHERE_RADIUS-7-(n.y-3)*1.24:SPHERE_RADIUS-flatY*.80;
 return {point:f.radial.clone().multiplyScalar(radius),flatY,frame:f};
}
export function sphereAnchor(n,terrain,flatAnchor){
 const a=nodeBase(n,terrain);if(!flatAnchor)return a.point.clone();return a.point.clone().addScaledVector(a.frame.east,(flatAnchor.x-n.x)*.82).addScaledVector(a.frame.inward,(flatAnchor.y-a.flatY)*.82).addScaledVector(a.frame.north,(flatAnchor.z-n.z)*.82);
}
export function worldriumLayout(world,terrain,flatPositions){
 const transforms=new Map(),positions=new Map();
 for(const n of world.nodes){if(!n.valid||n.notComparable)continue;const a=nodeBase(n,terrain);
  const m=new THREE.Matrix4().makeTranslation(a.point.x,a.point.y,a.point.z).multiply(a.frame.basis)
    .multiply(new THREE.Matrix4().makeScale(.82,.82,.82)).multiply(new THREE.Matrix4().makeTranslation(-n.x,-a.flatY,-n.z));
  transforms.set(n.id,m);positions.set(n.id,sphereAnchor(n,terrain,flatPositions?.get(n.id)));
 }return {transforms,positions};
}
function sphereTerrain(terrain){
 const source=terrain.userData.supportedGroundMesh.geometry,position=source.attributes.position,color=source.attributes.color,index=source.index;
 const old=position.array,points=new Float32Array(old.length),col=new Float32Array(color.array),indices=[];
 for(let i=0;i<position.count;i++){
  const x=old[i*3],y=old[i*3+1],z=old[i*3+2],v=surfacePoint(x,z,Math.max(terrain.userData.waterLevel,y));
  points.set(v.toArray(),i*3);
 }
 for(let i=0;i<index.count;i+=3){const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];if(!ids.some(k=>terrain.userData.supportAt(old[k*3],old[k*3+2])>.006&&old[k*3+1]>terrain.userData.waterLevel+.02))continue;indices.push(...ids)}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(points,3));geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
 const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.82,depthWrite:false,emissive:new THREE.Color('#82978e'),emissiveIntensity:.17});
 const mesh=new THREE.Mesh(geo,material);mesh.name='inner shell: observed terrain patches';mesh.renderOrder=1;mesh.userData={role:'curved projection of existing supported terrain'};return mesh;
}
function meridians(){
 const pts=[];for(const lat of [-60,-30,0,30,60])for(let j=0;j<96;j++){const a=j/96*2*Math.PI,b=(j+1)/96*2*Math.PI,l=lat*Math.PI/180;for(const p of [a,b])pts.push(SPHERE_RADIUS*Math.sin(p)*Math.cos(l),SPHERE_RADIUS*Math.sin(l),SPHERE_RADIUS*Math.cos(p)*Math.cos(l))}
 for(let j=0;j<12;j++)for(let i=0;i<48;i++){const lon=j*Math.PI/6;for(const k of [i,i+1]){const lat=k/48*Math.PI-Math.PI/2;pts.push(SPHERE_RADIUS*Math.sin(lon)*Math.cos(lat),SPHERE_RADIUS*Math.sin(lat),SPHERE_RADIUS*Math.cos(lon)*Math.cos(lat))}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));const g=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:'#b2ddda',transparent:true,opacity:.16,depthWrite:false}));g.name='context globe graticule';g.renderOrder=3;return g;
}
function contextStars(){
 const p=[],c=[];let z=1224;const r=()=>((z=Math.imul(1664525,z)+1013904223|0)>>>0)/4294967296;
 for(let i=0;i<660;i++){const a=r()*Math.PI*2,y=r()*2-1,d=160+r()*28,t=Math.sqrt(1-y*y);p.push(Math.sin(a)*t*d,y*d,Math.cos(a)*t*d);const b=.45+r()*.55;c.push(b*.9,b,b*.91)}
 const ge=new THREE.BufferGeometry();ge.setAttribute('position',new THREE.Float32BufferAttribute(p,3));ge.setAttribute('color',new THREE.Float32BufferAttribute(c,3));const q=new THREE.Points(ge,new THREE.PointsMaterial({size:.46,vertexColors:true,transparent:true,opacity:.8,depthWrite:false}));q.name='presentation starfield (not observation)';return q;
}
function mosaicSea(world,style){
 const geo=new THREE.SphereGeometry(SPHERE_RADIUS+.065,64,32),pos=geo.attributes.position,colors=new Float32Array(pos.count*3);
 const sky=stableSkyOrder(world.nodes).map(n=>({n,w:skyMosaicWitness(n)})).filter(x=>x.w).map(({n,w})=>({d:sphereFrame(n.x,n.z).radial,c:new THREE.Color().setRGB(...w.rgb,THREE.SRGBColorSpace),id:n.id}));
 const base=new THREE.Color(style==='garden'?'#9abfb5':'#a9a5c8');
 for(let i=0;i<pos.count;i++){const d=V(pos.getX(i),pos.getY(i),pos.getZ(i)).normalize(),pig=new THREE.Color(0,0,0);let sum=0;
  for(const o of sky){const t=C((d.dot(o.d)-.88)/.12,0,1),w=t*t*(3-2*t);if(w>0){pig.add(o.c.clone().multiplyScalar(w));sum+=w;}}
  const c=base.clone();if(sum>0)c.lerp(pig.multiplyScalar(1/sum),C(1-Math.exp(-sum*.72),0,.7));colors.set([c.r,c.g,c.b],i*3);
 }
 geo.setAttribute('color',new THREE.BufferAttribute(colors,3));const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,transparent:true,opacity:.09,depthWrite:false,toneMapped:false}));mesh.userData={role:'artistic local upper-observation color over neutral sphere substrate',evidenceCount:sky.length};return mesh;
}
export function buildWorldrium(world,terrain,style='garden'){
 const group=new THREE.Group();group.name='Worldrium | curved inner shell';
 const flat=buildObjects(world,terrain,style),layout=worldriumLayout(world,terrain,flat.userData.positions),m=new THREE.Matrix4(),out=new THREE.Matrix4();
 const earth=sphereTerrain(terrain),water=mosaicSea(world,style);
 water.name='presentation inner sea shell (unobserved)';water.renderOrder=-2;
 const rim=new THREE.Mesh(new THREE.SphereGeometry(SPHERE_RADIUS+.19,64,32),new THREE.ShaderMaterial({
  side:THREE.FrontSide,transparent:true,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec3 vN; varying vec3 vV; void main(){vec4 p=modelViewMatrix*vec4(position,1.0);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader:'varying vec3 vN; varying vec3 vV; void main(){float f=pow(1.0-max(dot(normalize(vN),normalize(vV)),0.0),2.6);gl_FragColor=vec4(.58,.85,.80,.025+f*.53);}'
 }));
 rim.renderOrder=7;rim.name='context transparent glass rim';
 const grid=meridians(),stars=contextStars(),effects=buildPhenomena(world,terrain,style,(id,pos)=>{const t=layout.transforms.get(id);return t?pos.clone().applyMatrix4(t):pos.clone();});
 group.add(stars,water,earth,flat,effects,grid,rim);
 // Every instanced object is transformed through its own observation-local tangent frame.
 // No projection distances are used for measured relations.
 let lastPhase=null;function place(phase){
  if(phase===lastPhase)return;lastPhase=phase;flat.userData.update(phase);effects.userData.update(phase);
  for(const [id,t] of layout.transforms){const p=flat.userData.positions.get(id);if(p)layout.positions.set(id,p.clone().applyMatrix4(t));else layout.positions.delete(id);}
  for(const child of flat.children){if(!child.isInstancedMesh)continue;const ids=child.userData.nodeIds||[];
   for(let i=0;i<child.count;i++){const t=layout.transforms.get(ids[i]);if(!t)continue;child.getMatrixAt(i,m);out.multiplyMatrices(t,m);child.setMatrixAt(i,out)}
   child.instanceMatrix.needsUpdate=true;child.frustumCulled=false;child.computeBoundingSphere();
  }
 }
 function mode(v){
  const inside=v==='inside';water.material.opacity=inside?1:.13;water.material.depthWrite=inside;water.material.transparent=!inside;water.material.needsUpdate=true;
  earth.material.opacity=inside?1:.78;earth.material.transparent=!inside;earth.material.depthWrite=inside;earth.material.needsUpdate=true;
  rim.visible=!inside;grid.visible=!inside;stars.visible=!inside;
 }
 place(world.nodes.some(n=>usesM7X5LocalReveal(n,n.sceneIntent?.projection))?1:0);mode('outside');
 group.userData={...layout,innerTerrain:earth,objects:flat,update:place,mode,radius:SPHERE_RADIUS};
 return group;
}
// Sphere camera. Longitude/latitude are visual coordinates, not geographic observations.
export function sphereCameraPose(camera,mode,controls,terrain){
 const {lon,lat,heading,pitch,zoom}=controls;
 const f=sphereFrame(lon*MAP_EXTENT/Math.PI,lat*2*MAP_EXTENT/Math.PI);
 camera.far=380;
 if(mode==='outside'){
  const angle=THREE.MathUtils.degToRad(camera.fov)/2,minor=Math.atan(Math.tan(angle)*Math.min(1,camera.aspect)),distance=SPHERE_RADIUS/Math.sin(minor)*1.13*zoom;
  camera.position.copy(f.radial).multiplyScalar(distance);camera.up.set(0,1,0);camera.lookAt(0,0,0);
 } else{
  const x=lon*MAP_EXTENT/Math.PI,z=lat*2*MAP_EXTENT/Math.PI;
  const height=terrain?.userData.heightAt(x,z)??0;
  camera.position.copy(f.radial).multiplyScalar(SPHERE_RADIUS-height*.8-2.9);
  const forward=f.east.clone().multiplyScalar(Math.sin(heading)).addScaledVector(f.north,Math.cos(heading));
  const direction=forward.multiplyScalar(Math.cos(pitch)).addScaledVector(f.inward,Math.sin(pitch)).normalize();
  camera.up.copy(f.inward);camera.lookAt(camera.position.clone().add(direction));
 }
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
}
