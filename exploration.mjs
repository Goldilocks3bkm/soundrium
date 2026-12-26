// Display-only globe navigation: no observation or recording changes.
import * as THREE from './vendor/three.module.min.js';
import {SPHERE_RADIUS, MAP_EXTENT, sphereFrame} from './worldrium.mjs';
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export const wrapLongitude=x=>((x+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
export function globeLandRay(camera,w,h,x,y){
 if(![w,h,x,y].every(Number.isFinite)||w<=0||h<=0||x<0||y<0||x>w||y>h)return null;
 camera.updateMatrixWorld(true);
 const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(x/w*2-1,1-y/h*2),camera);
 return ray;
}
export function landingCoordinates(p){
 if(!p||!p.lengthSq())return null;
 const lon=Math.atan2(p.x,p.z),lat=clamp(Math.asin(clamp(p.y/p.length(),-1,1)),-1.43,1.43);
 return {lon,lat,x:lon*MAP_EXTENT/Math.PI,z:lat*2*MAP_EXTENT/Math.PI};
}
export function landingOnCells(ray,cells){
 let best=null,distance=Infinity;const point=new THREE.Vector3();
 for(const c of cells){const p=c.p;for(let i=1;i<p.length-1;i++){
  const hit=ray.intersectTriangle(p[0],p[i],p[i+1],false,point);
  if(hit){const d=ray.origin.distanceToSquared(hit);if(d<distance){distance=d;best=hit.clone();}}
 }}return best;
}
export function globeLanding(camera,w,h,x,y){
 const ray=globeLandRay(camera,w,h,x,y);
 const p=ray?.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(),SPHERE_RADIUS),new THREE.Vector3());
 return landingCoordinates(p);
}
export function moveOnSphere(controls,f,h,dt,speed=1){
 const mag=Math.hypot(f,h);if(!mag)return;
 f/=Math.max(1,mag);h/=Math.max(1,mag);
 // On the inside of a sphere the observer's "right" is west when facing north.
 // Tangent-vector motion and parallel transport keep heading stable through the seam.
 const frame=sphereFrame(controls.lon*MAP_EXTENT/Math.PI,controls.lat*2*MAP_EXTENT/Math.PI);
 const forward=frame.north.clone().multiplyScalar(Math.cos(controls.heading)).addScaledVector(frame.east,Math.sin(controls.heading));
 const right=new THREE.Vector3().crossVectors(forward,frame.inward);
 const tangent=forward.clone().multiplyScalar(f).addScaledVector(right,h);
 const a=dt*.18*speed*tangent.length(),direction=tangent.normalize();
 const dest=frame.radial.clone().multiplyScalar(Math.cos(a)).addScaledVector(direction,Math.sin(a)).normalize();
 const lon=wrapLongitude(Math.atan2(dest.x,dest.z)),lat=clamp(Math.asin(clamp(dest.y,-1,1)),-1.43,1.43);
 const next=sphereFrame(lon*MAP_EXTENT/Math.PI,lat*2*MAP_EXTENT/Math.PI);
 const q=new THREE.Quaternion().setFromUnitVectors(frame.radial,next.radial);forward.applyQuaternion(q);
 controls.lon=lon;controls.lat=lat;controls.heading=wrapLongitude(Math.atan2(forward.dot(next.east),forward.dot(next.north)));
}
export function outsideZoom(controls,amount){controls.zoom=clamp(controls.zoom*Math.exp(amount),.72,2.4);}
export function navigationKey(key){
 const k=String(key).toLowerCase();return ['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d','shift'].includes(k)?k:null;
}

// For a newly visited overview, the inherited virtual point is the focus,
// not the camera position. A translated default camera keeps its aim.
export function flatOverviewPose(mode,point){
 const x=clamp(point.x,-64,64),z=clamp(point.z,-64,64);
 const [dx,h,dz]=mode==='bird'?[24,49,61]:[44,27,49];
 return {position:new THREE.Vector3(x+dx,h,z+dz),target:new THREE.Vector3(x,0,z)};
}
export function flatOverviewCenter(position,yaw,pitch,bounded=true){
 const distance=pitch<-.01?position[1]/-Math.sin(pitch):0;
 const x=position[0]-Math.sin(yaw)*Math.cos(pitch)*distance,z=position[2]-Math.cos(yaw)*Math.cos(pitch)*distance;
 return bounded?{x:clamp(x,-64,64),z:clamp(z,-64,64)}:{x,z};
}
export function navigationInputBlocked({modal=false,explore=false,worldview=false,dock=false,editor=false,modified=false}={}){
 return modal||explore||worldview||dock||editor||modified;
}
export function visibleReturnStack(stack,worldById){
 return stack.filter(id=>{const n=worldById.get(id);return n?.valid&&!n.notComparable;});
}
export function moveFlatOverview(position,yaw,pitch,delta){
 // Clamp displacement of the projected centre rather than the displaced camera.
 const p=flatOverviewCenter(position,yaw,pitch,false);
 return {x:position[0]+clamp(delta.x,Math.min(0,-64-p.x),Math.max(0,64-p.x)),z:position[2]+clamp(delta.z,Math.min(0,-64-p.z),Math.max(0,64-p.z))};
}
