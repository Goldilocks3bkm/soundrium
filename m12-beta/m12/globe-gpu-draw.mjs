// Optional retained WebGL2 renderer for the SAME M12 Cartesian mesh.
// No observation, terrain support, geometry owner or raw interpretation changes.
// Buffer uploads occur only on mesh replacement, not camera/selection renders.
import * as THREE from '../vendor/three.module.min.js';
import {mountLegacyInstances} from './globe-legacy-instances.mjs';
import {interiorPose} from './globe-inside-camera.mjs';
import {gardenWalkPose} from './planar-garden-camera.mjs';
import {rotatePoint} from './globe-cpu-draw.mjs';
const lin=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
const colorsLinear=a=>Float32Array.from(a,lin);
export function makeGpuGeometry(mesh){
 const t=mesh.terrain,terrain=new THREE.BufferGeometry(),objects=new THREE.BufferGeometry(),p=new Float32Array(t.positions),c=colorsLinear(t.colors),ix=new Uint32Array(t.indices);
 terrain.setAttribute('position',new THREE.BufferAttribute(p,3));terrain.setAttribute('color',new THREE.BufferAttribute(c,3));terrain.setIndex(new THREE.BufferAttribute(ix,1));terrain.computeVertexNormals();terrain.computeBoundingSphere();
 const op=new Float32Array(mesh.objects.length*9),oc=new Float32Array(op.length);let i=0;
 for(const q of mesh.objects){for(const v of q.p){op.set(v,i);oc.set(q.color.map(lin),i);i+=3;}}
 objects.setAttribute('position',new THREE.BufferAttribute(op,3));objects.setAttribute('color',new THREE.BufferAttribute(oc,3));objects.computeVertexNormals();objects.computeBoundingSphere();
 const bytes=[p,c,ix,op,oc,terrain.getAttribute('normal').array,objects.getAttribute('normal').array].reduce((n,a)=>n+a.byteLength,0);
 return {terrain,objects,bytes,triangles:t.indices.length/3+mesh.objects.length};
}
export function projectMeshAnchors(mesh,{yaw,pitch,radius,cx,cy}){
 const k=radius/mesh.radius;return mesh.anchors.map(a=>{const v=rotatePoint(a.position,yaw,pitch);return {id:a.id,x:cx+v[0]*k,y:cy-v[1]*k,depth:v[2]/mesh.radius};}).filter(a=>mesh.mode==='garden'||a.depth>=0);
}
export function createGpuGlobe(canvas,{onLost=()=>{}}={}){
 let renderer=null;try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power',preserveDrawingBuffer:false});}
 catch(e){return {ok:false,reason:String(e.message??e)};}
 const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info'),backend=debug?String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)):String(gl.getParameter(gl.RENDERER));
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 const scene=new THREE.Scene();scene.background=new THREE.Color('#f0f4e8');const camera=new THREE.OrthographicCamera(-50,50,50,-50,.1,300);camera.position.z=120;const interior=new THREE.PerspectiveCamera(72,1,.06,150);const raycaster=new THREE.Raycaster();let activeCamera=camera,lastGardenWalk=false;camera.lookAt(0,0,0);
 const hemi=new THREE.HemisphereLight(0xfffdf1,0x8595a7,1.65),sun=new THREE.DirectionalLight(0xfff7e3,2.15);sun.position.set(-34,48,65);scene.add(hemi,sun);const insideFill=new THREE.AmbientLight(0xfff7e6,1.45),insideSun=new THREE.DirectionalLight(0xfff9e9,2.3);insideFill.visible=false;insideSun.visible=false;scene.add(insideFill,insideSun,insideSun.target);const insideFog=new THREE.Fog('#dfe9dd',12,76);
 const group=new THREE.Group();group.rotation.order='XYZ';scene.add(group);
 const terrMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,metalness:0,side:THREE.FrontSide}),objMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.74,metalness:.04,side:THREE.DoubleSide});
 let source=null,g=null,terrain=null,objects=null,marker=null,disposed=false,uploadCount=0,drawCalls=0,frame=[],legacyMounted=null,legacySource=null,filtered=null,filteredRows=null;
 let displayStyle='garden';
 const markerMat=new THREE.MeshBasicMaterial({color:'#d59b5b',transparent:true,opacity:.85,depthTest:true}),markerGeo=new THREE.SphereGeometry(.63,12,8);marker=new THREE.Mesh(markerGeo,markerMat);marker.visible=false;group.add(marker);
 const lost=e=>{e.preventDefault();if(!disposed)onLost('WebGL context lost');};canvas.addEventListener('webglcontextlost',lost);
 function clearLegacy(){if(legacyMounted){group.remove(legacyMounted.group);legacyMounted.dispose();legacyMounted=null;}if(filtered){group.remove(filtered);filtered.geometry.dispose();filtered=null;filteredRows=null;}legacySource=null;if(objects)objects.visible=true;}
 function setLegacy(transport,revisionHash){
  if(transport===legacySource)return;clearLegacy();if(!transport||!source)return;
  const mounted=mountLegacyInstances(source,transport,revisionHash);
  try{const rows=source.objects.filter(q=>q.role==='stereo'||q.role==='acoustic-decoration'||q.role==='sky-habitat'||q.role==='acoustic-thread'||!mounted.ownerIds.has(q.id));
   if(rows.length){const ge=makeGpuGeometry({...source,objects:rows});ge.terrain.dispose();filtered=new THREE.Mesh(ge.objects,objMat);filteredRows=rows;group.add(filtered);}
   legacyMounted=mounted;legacySource=transport;group.add(mounted.group);objects.visible=false;
  }catch(e){mounted.dispose();clearLegacy();throw e;}
 }
 function clear(){clearLegacy();if(terrain){group.remove(terrain);g.terrain.dispose();terrain=null;}if(objects){group.remove(objects);g.objects.dispose();objects=null;}g=null;source=null;marker.visible=false;}
 function setMesh(mesh){
  if(mesh===source)return;clear();if(!mesh)return;source=mesh;terrMat.side=mesh.mode==='inside'?THREE.BackSide:THREE.FrontSide;terrMat.needsUpdate=true;g=makeGpuGeometry(mesh);terrain=new THREE.Mesh(g.terrain,terrMat);objects=new THREE.Mesh(g.objects,objMat);group.add(terrain,objects);uploadCount++;
 }
 function applyStyle(style){
  displayStyle=['garden','light','abstract'].includes(style)?style:'garden';const abstract=displayStyle==='abstract';
  renderer.toneMappingExposure=displayStyle==='light'?1.28:1.05;
  if(objMat.wireframe!==abstract){objMat.wireframe=abstract;objMat.needsUpdate=true;}
  legacyMounted?.group.traverse(n=>{const m=n.material;if(m&&'wireframe'in m&&m.wireframe!==abstract){m.wireframe=abstract;m.needsUpdate=true;}});
 }
 function draw({W,H,dpr,yaw,pitch,radius,cx,cy,selected,walk,gardenWalk=false,style='garden'}){
  if(disposed||!source||!renderer)return null;applyStyle(style);const t=performance.now(),key=[W,H,dpr];if(key.some((v,i)=>v!==frame[i])){renderer.setPixelRatio(dpr);renderer.setSize(W,H,false);frame=key;}
  const k=source.radius/radius,hw=W*k/2,hh=H*k/2;
  camera.left=-hw;camera.right=hw;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
  let anchors;lastGardenWalk=source.mode==='garden'&&gardenWalk===true;
  if(source.mode==='inside'||lastGardenWalk){
   const pose=lastGardenWalk?gardenWalkPose(source,walk):interiorPose(source,walk);hemi.visible=false;sun.visible=false;insideFill.visible=true;insideSun.visible=true;scene.fog=insideFog;insideSun.position.fromArray(pose.position).addScaledVector(new THREE.Vector3(...pose.up),15);insideSun.target.position.fromArray(pose.position);group.rotation.set(0,0,0);interior.aspect=W/H;interior.updateProjectionMatrix();interior.position.fromArray(pose.position);interior.up.fromArray(pose.up);interior.lookAt(new THREE.Vector3(...pose.position).add(new THREE.Vector3(...pose.direction)));interior.updateMatrixWorld(true);activeCamera=interior;
   anchors=source.anchors.map(a=>{const v=new THREE.Vector3(...a.position).project(interior);return {id:a.id,x:(v.x+1)*W/2,y:(1-v.y)*H/2,depth:v.z};}).filter(a=>Math.abs(a.x-W/2)<W/2&&Math.abs(a.y-H/2)<H/2&&a.depth>=-1&&a.depth<=1);
  }else{hemi.visible=true;sun.visible=true;insideFill.visible=false;insideSun.visible=false;scene.fog=null;group.rotation.set(pitch,yaw,0);activeCamera=camera;anchors=projectMeshAnchors(source,{yaw,pitch,radius,cx,cy});}
  const anchor=source.anchors.find(a=>a.id===selected);marker.visible=!!anchor;if(anchor)marker.position.fromArray(anchor.position).addScaledVector(new THREE.Vector3(...anchor.radial),source.mode==='inside'?-.7:.7);
  renderer.render(scene,activeCamera);drawCalls++;
  return {anchors,drawnTriangles:renderer.info.render.triangles,commandMs:performance.now()-t};
 }
 function pickInside(x,y,W,H){
  if((source?.mode!=='inside'&&!lastGardenWalk)||!objects)return null;raycaster.setFromCamera(new THREE.Vector2(x/W*2-1,1-y/H*2),activeCamera);
  const hits=raycaster.intersectObjects([terrain,...(legacyMounted?[...(filtered?[filtered]:[]),...legacyMounted.group.children.filter(c=>c.userData.selectable)]:[objects])],false);const first=hits.find(h=>h.object!==objects&&h.object!==filtered||(h.object===objects?source.objects[h.faceIndex]:filteredRows[h.faceIndex])?.role!=='acoustic-thread');if(first?.object===objects)return source.objects[first.faceIndex]?.id??null;if(first?.object===filtered)return filteredRows[first.faceIndex]?.id??null;return first?.object?.userData?.nodeIds?.[first.instanceId]??null;
 }
 function stats(){return {renderer:'webgl2',backend,bufferBytes:g?.bytes??0,meshTriangles:g?.triangles??0,uploadCount,drawCalls,geometryCount:renderer.info.memory.geometries,legacyOwners:legacyMounted?.ownerIds.size??0};}
 function dispose(){if(disposed)return;disposed=true;canvas.removeEventListener('webglcontextlost',lost);clear();terrMat.dispose();objMat.dispose();markerMat.dispose();markerGeo.dispose();renderer.dispose();renderer=null;}
 return {ok:true,setMesh,setLegacy,draw,pickInside,stats,dispose};
}
