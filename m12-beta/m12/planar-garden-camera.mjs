// Renderer-only first-person view on the planar garden surface. No acoustic
// path, physical location or world observation changes.
import {meshPlanarHeight} from './observed-scene-mesh.mjs';
const C=(v,a,b)=>Math.max(a,Math.min(b,v)),limit=42.5;
export function moveGarden(p,forward=0,side=0){
 const d=Math.max(1,Math.hypot(forward,side)),dx=Math.sin(p.heading)*forward+Math.cos(p.heading)*side,dz=Math.cos(p.heading)*forward-Math.sin(p.heading)*side;
 return {...p,x:C(p.x+.65*dx/d,-limit,limit),z:C(p.z+.65*dz/d,-limit,limit)};
}
export function gardenWalkPose(mesh,p){
 if(mesh?.mode!=='garden')throw Error('planar garden mesh required');
 const x=C(p.x,-limit,limit),z=C(p.z,-limit,limit),h=meshPlanarHeight(x,z,mesh.segments,mesh.rings,mesh.terrain.positions),a=C(p.look,-1.15,1.15);
 return {position:[x,h+2.45,z],up:[0,1,0],direction:[Math.sin(p.heading)*Math.cos(a),Math.sin(a),Math.cos(p.heading)*Math.cos(a)],groundHeight:h};
}
export function gardenStrollStep(walk,nodes,target=null,visited=[],dt=.1){
 const points=nodes.filter(n=>n.comparable&&n.zone!=='sky'&&n.position.every(Number.isFinite)).map(n=>({id:n.id,x:C(n.position[0],-limit,limit),z:C(n.position[2],-limit,limit)}));
 const seen=new Set(visited);let t=points.find(p=>p.id===target&&!seen.has(p.id)),distance=p=>Math.hypot(p.x-walk.x,p.z-walk.z);
 if(!t)t=points.filter(p=>!seen.has(p.id)&&distance(p)>1.25).sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id))[0];
 if(!t)return {moving:false,walk,target:null,visited:[...seen]};
 const d=distance(t);if(d<1.25){seen.add(t.id);return gardenStrollStep(walk,nodes,null,[...seen],dt);}
 const x=t.x-walk.x,z=t.z-walk.z,step=Math.min(d-1.1,Math.max(0,Math.min(dt,.18))*3.0),heading=Math.atan2(x,z);
 return {moving:true,walk:{...walk,x:C(walk.x+step*x/d,-limit,limit),z:C(walk.z+step*z/d,-limit,limit),heading,look:-.12},target:t.id,visited:[...seen]};
}
