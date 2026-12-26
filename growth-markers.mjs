import * as THREE from './vendor/three.module.min.js';

// Import-provenance navigation layer only. The caller passes IDs from the
// most recently *committed* addition. We never infer arrivals from a spatial
// change, replay, motion, graph, or comparison score. No state is persisted.
export const GROWTH_MARKER_LIMIT=24;
export const GROWTH_FADE_SECONDS=12;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const key=id=>typeof id==='string'||typeof id==='number';
export function growthIds(growth){
 const input=growth?.ids;
 if(!(Array.isArray(input)||input instanceof Set))return new Set();
 return new Set([...input].filter(key));
}
export function growthOpacity(growth){
 if(!growth||growth.mode==='off'||growth.enabled===false)return 0;
 if(growth.mode==='static')return .79;
 if(!Number.isFinite(growth.ageSec))return 0;
 const t=clamp(growth.ageSec,0,GROWTH_FADE_SECONDS);
 if(t<=3)return .95;
 const u=(t-3)/(GROWTH_FADE_SECONDS-3);
 return .95*(1-u*u*(3-2*u));
}
// For the transparent sphere's outside view, only mark observation directions
// on the front visible hemisphere. Through-glass rear glyphs may be drawn by
// the presentation renderer, but cannot receive a foreground arrival badge.
export function growthFrontVisible(point,camera,sphereMode='off',sphereRadius=34){
 if(!point||!camera?.position||![point.x,point.y,point.z].every(Number.isFinite))return false;
 if(sphereMode!=='outside')return true;
 const a=point.length(),b=camera.position.length();
 if(!(a>1e-9&&b>sphereRadius))return false;
 return point.dot(camera.position)/(a*b) > sphereRadius/b+1e-5;
}
export function growthTerrainVisible(point,camera,terrain){
 const H=terrain?.userData?.heightAt;if(typeof H!=='function')return true;
 // Conservative simple guard, same purpose as Canvas terrain occlusion.
 // Depth-tested WebGL badges remain subject to the actual renderer too.
 for(let i=1;i<=12;i++){
  const t=i/13,x=camera.position.x+(point.x-camera.position.x)*t,
  y=camera.position.y+(point.y-camera.position.y)*t,z=camera.position.z+(point.z-camera.position.z)*t;
  if(H(x,z)>y+.18)return false;
 }return true;
}
// A bounded, deterministic screen-space selection. Filter fully in-frame
// rings, then prefer those near the center; do not invent compass/map points.
// Candidates: {id,x,y,depth,radius,point?}; points are CSS logical pixels.
export function chooseGrowthMarkers(candidates,growth,width,height,limit=GROWTH_MARKER_LIMIT){
 const ids=growthIds(growth),alpha=growthOpacity(growth),chosen=[];
 if(!alpha||!(width>0&&height>0)||!ids.size)return {markers:chosen,alpha,total:ids.size,eligible:0,hidden:ids.size};
 const seen=new Set(),available=[];
 for(const c of candidates||[]){
  if(!c||!ids.has(c.id)||seen.has(c.id)||![c.x,c.y,c.depth].every(Number.isFinite)||c.depth<=0)continue;
  const radius=clamp(Number.isFinite(c.radius)?c.radius:18,13,30),pad=radius+7;
  if(c.x<pad||c.y<pad||c.x>width-pad||c.y>height-pad)continue;
  seen.add(c.id);available.push({...c,radius});
 }
 const cx=width*.5,cy=height*.5;
 available.sort((a,b)=>((a.x-cx)**2+(a.y-cy)**2)-((b.x-cx)**2+(b.y-cy)**2)||a.depth-b.depth||(String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0));
 // Keep nearby badges legible; this is visual thinning, not an evidence cap.
 for(const c of available){
  if(chosen.length>=Math.max(0,Math.min(GROWTH_MARKER_LIMIT,limit)))break;
  if(chosen.some(o=>Math.hypot(o.x-c.x,o.y-c.y)<Math.max(19,(o.radius+c.radius)*.8)))continue;
  chosen.push(c);
 }
 return {markers:chosen,alpha,total:ids.size,eligible:available.length,hidden:ids.size-chosen.length};
}
// Outline + tiny sprout badge: a UI mark, not an HPR ring, light, relation
// or selectable object. Draw after the actual glyph; preserve context state.
export function drawGrowthBadge2D(ctx,marker,opacity){
 if(!(opacity>0)||!marker)return;
 const {x,y,radius:r}=marker;
 ctx.save();ctx.globalAlpha=opacity;ctx.lineCap='round';
 const a0=.12*Math.PI,a1=1.72*Math.PI;
 ctx.beginPath();ctx.arc(x,y,r,a0,a1);ctx.strokeStyle='#fff9e9';ctx.lineWidth=3.2;ctx.stroke();
 ctx.strokeStyle='#c47c65';ctx.lineWidth=1.35;ctx.stroke();
 const bx=x+r*.66,by=y-r*.73;
 ctx.beginPath();ctx.arc(bx,by,5.5,0,Math.PI*2);ctx.fillStyle='#fff7da';ctx.fill();ctx.strokeStyle='#b88672';ctx.lineWidth=.9;ctx.stroke();
 ctx.beginPath();ctx.moveTo(bx-.15,by+3);ctx.quadraticCurveTo(bx-.35,by, bx+1,by-3);ctx.strokeStyle='#567c67';ctx.lineWidth=1.05;ctx.stroke();
 ctx.beginPath();ctx.moveTo(bx,by);ctx.quadraticCurveTo(bx-4.1,by+.3,bx-3.4,by-2.3);ctx.quadraticCurveTo(bx-.1,by-2.8,bx,by);ctx.fillStyle='#689979';ctx.fill();
 ctx.beginPath();ctx.moveTo(bx+.2,by-.2);ctx.quadraticCurveTo(bx+3.9,by+.1,bx+3.5,by-2.8);ctx.quadraticCurveTo(bx+1.1,by-3.5,bx+.2,by-.2);ctx.fillStyle='#8aae79';ctx.fill();
 ctx.restore();
}
function sproutShapes(){
 const stem=new THREE.Shape();stem.moveTo(.03,-.24);stem.quadraticCurveTo(.00,-.01,.06,.24);stem.lineTo(.11,.23);stem.quadraticCurveTo(.06,-.04,.08,-.24);stem.closePath();
 const a=new THREE.Shape();a.moveTo(.055,.02);a.quadraticCurveTo(-.36,.03,-.29,.30);a.quadraticCurveTo(-.02,.31,.055,.02);a.closePath();
 const b=new THREE.Shape();b.moveTo(.075,.07);b.quadraticCurveTo(.39,.07,.34,.34);b.quadraticCurveTo(.13,.39,.075,.07);b.closePath();return [stem,a,b];
}
// WebGL: three small reusable instanced billboards, all not selectable.
// regionRoot (identity transform) may own this group independently of terrain.
export function createGrowthMarkers(){
 const group=new THREE.Group();group.name='Latest committed observation arrival markers (UI only)';
 const mat=(color)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,depthTest:true,toneMapped:false,side:THREE.DoubleSide});
 const ring=new THREE.InstancedMesh(new THREE.RingGeometry(.93,1,40,1,.12*Math.PI,1.6*Math.PI),mat('#cc816b'),GROWTH_MARKER_LIMIT);
 const disk=new THREE.InstancedMesh(new THREE.CircleGeometry(.32,16),mat('#fff7da'),GROWTH_MARKER_LIMIT);
 const leaf=new THREE.InstancedMesh(new THREE.ShapeGeometry(sproutShapes(),8),mat('#578568'),GROWTH_MARKER_LIMIT);
 for(const mesh of [ring,disk,leaf]){mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=12;mesh.userData={role:'latest-observation-navigation',selectable:false,evidence:false};group.add(mesh);}
 disk.renderOrder=13;leaf.renderOrder=14;
 const tmp=new THREE.Object3D(),right=new THREE.Vector3(),up=new THREE.Vector3(),forward=new THREE.Vector3(),screen=new THREE.Vector3();
 function update(growth,camera,positionOf,options={}){
  const ids=growthIds(growth),alpha=growthOpacity(growth),width=options.width??0,height=options.height??0,candidates=[];
  if(alpha&&width>0&&height>0&&camera&&positionOf){
   camera.updateMatrixWorld(true);
   for(const id of ids){const p=typeof positionOf==='function'?positionOf(id):positionOf.get?.(id);
    if(!p?.isVector3||!growthFrontVisible(p,camera,options.sphereMode,options.sphereRadius??34)||!growthTerrainVisible(p,camera,options.terrain))continue;
    const depth=-screen.copy(p).applyMatrix4(camera.matrixWorldInverse).z;
    if(depth<=Math.max(camera.near,.08)||depth>=camera.far)continue;
    screen.copy(p).project(camera);if(screen.z< -1||screen.z>1)continue;
    candidates.push({id,point:p.clone(),x:(screen.x*.5+.5)*width,y:(.5-screen.y*.5)*height,radius:18,depth});
   }
  }
  const selection=chooseGrowthMarkers(candidates,growth,width,height);
  group.visible=selection.markers.length>0;
  for(const m of [ring,disk,leaf]){m.count=selection.markers.length;m.material.opacity=selection.alpha;}
  if(group.visible){
   right.set(1,0,0).applyQuaternion(camera.quaternion);up.set(0,1,0).applyQuaternion(camera.quaternion);forward.set(0,0,1).applyQuaternion(camera.quaternion);
   tmp.quaternion.copy(camera.quaternion);
   selection.markers.forEach((c,i)=>{
    const pixel=camera.isOrthographicCamera?(camera.top-camera.bottom)/camera.zoom/height:2*c.depth*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/height;
    const r=Math.max(.01,c.radius*pixel);
    tmp.position.copy(c.point).addScaledVector(forward,r*.03);tmp.scale.setScalar(r);tmp.updateMatrix();ring.setMatrixAt(i,tmp.matrix);
    tmp.position.addScaledVector(right,.66*r).addScaledVector(up,.73*r).addScaledVector(forward,r*.025);tmp.scale.setScalar(r);tmp.updateMatrix();disk.setMatrixAt(i,tmp.matrix);
    tmp.position.addScaledVector(forward,r*.022);tmp.scale.setScalar(r*.9);tmp.updateMatrix();leaf.setMatrixAt(i,tmp.matrix);
   });for(const m of [ring,disk,leaf])m.instanceMatrix.needsUpdate=true;
  }
  group.userData.last={total:selection.total,eligible:selection.eligible,rendered:selection.markers.length,hidden:selection.hidden};return group.userData.last;
 }
 group.visible=false;group.userData={role:'latest-observation-navigation',update,last:{total:0,eligible:0,rendered:0,hidden:0}};return group;
}
