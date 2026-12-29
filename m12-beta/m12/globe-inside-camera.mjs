// Renderer-only navigation on the same sphere. No new observation or location.
// Coordinates are display-space, not geographic/physical source positions.
import {globeFrame} from './observed-scene-mesh.mjs';
const C=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=x=>((x+43)%86+86)%86-43;
export function moveInside(p,forward=0,side=0){
 const step=0.65,lat=p.z/43*Math.PI/2,dx=Math.sin(p.heading)*forward+Math.cos(p.heading)*side,dz=Math.cos(p.heading)*forward-Math.sin(p.heading)*side;
 return {...p,x:wrap(p.x+step*dx/Math.max(.3,Math.cos(lat))),z:C(p.z+step*dz,-41.5,41.5)};
}
export function interiorPose(mesh,p){
 if(mesh?.mode!=='inside')throw Error('inside mesh required');
 const f=globeFrame(p.x,p.z),i=C((p.x/43+1)*.5*mesh.segments,0,mesh.segments),j=C((p.z/43+1)*.5*mesh.rings,0,mesh.rings);
 const stride=mesh.segments+1,h=mesh.terrain.heights,h0=Math.max(...[Math.floor(j),Math.ceil(j)].flatMap(a=>[Math.floor(i),Math.ceil(i)].map(b=>h[a*stride+b])));
 // Conservative clearance from the sampled triangulated ground, not objects.
 const radius=Math.max(3,mesh.radius-h0-3),up=f.radial.map(x=>-x),position=f.radial.map(x=>x*radius);
 const tangent=f.east.map((x,i)=>x*Math.sin(p.heading)+f.north[i]*Math.cos(p.heading)),pitch=C(p.look,-1.15,1.15),direction=tangent.map((x,i)=>x*Math.cos(pitch)+up[i]*Math.sin(pitch));
 return {position,up,direction,groundHeight:h0,radius};
}
