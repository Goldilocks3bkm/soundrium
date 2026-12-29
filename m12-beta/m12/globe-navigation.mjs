// Camera only: display-coordinate route, not an acoustic metric.
import {moveInside} from './globe-inside-camera.mjs';
const C=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=x=>((x+43)%86+86)%86-43;
const pos=n=>[n.position?.[0],n.position?.[2]],ok=n=>n.comparable&&n.position?.every(Number.isFinite);
export function focusPose(nodes,id=null){
 const list=nodes.filter(ok),n=list.find(x=>x.id===id);
 if(n){const [x,z]=pos(n);return {yaw:-x/43*Math.PI,pitch:C(z/43*Math.PI/2,-1.5,1.5),walk:{x:wrap(x),z:C(z<-40?z+1.8:z-1.8,-41.5,41.5),heading:z<-40?Math.PI:0,look:0}};}
 if(!list.length)return null;
 // Point camera toward a supported display cluster, not a synthetic location.
 let x=0,y=0,z=0;for(const n of list){const [a,b]=pos(n),lon=a/43*Math.PI,lat=b/43*Math.PI/2;x+=Math.sin(lon)*Math.cos(lat);y+=Math.sin(lat);z+=Math.cos(lon)*Math.cos(lat);}
 const len=Math.hypot(x,y,z);if(len<1e-6)return focusPose(list,list[0].id);
 const yaw=-Math.atan2(x,z),pitch=C(Math.asin(C(y/len,-1,1)),-1.5,1.5),ground=list.find(n=>n.zone!=='sky')??list[0],p=focusPose(list,ground.id);return {...p,yaw,pitch};
}
function delta(w,n){const [x,z]=pos(n),dX=wrap(x-w.x)*Math.max(.3,Math.cos(w.z/43*Math.PI/2)),dZ=C(z,-41.5,41.5)-w.z;return {dX,dZ,d:Math.hypot(dX,dZ)};}
export function strollStep(w,nodes,target,visited,dt){
 const list=nodes.filter(n=>ok(n)&&n.zone!=='sky'),near=id=>list.find(n=>n.id===id);
 if(!list.length)return {walk:w,target:null,visited:[],moving:false};
 let n=near(target),d=n?delta(w,n):null;const seen=new Set(visited);
 if(!n||d.d<1.8){
  if(n)seen.add(n.id);
  let candidates=list.filter(x=>!seen.has(x.id)&&delta(w,x).d>=1.8);
  if(!candidates.length){seen.clear();if(n)seen.add(n.id);candidates=list.filter(x=>!seen.has(x.id)&&delta(w,x).d>=1.8);}
  if(!candidates.length)return {walk:w,target:null,visited:[...seen],moving:false};
  candidates.sort((a,b)=>delta(w,a).d-delta(w,b).d||String(a.id).localeCompare(String(b.id)));
  n=candidates[0];d=delta(w,n);
 }
 const desired=Math.atan2(d.dX,d.dZ),turn=((desired-w.heading+Math.PI)% (Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI,heading=w.heading+C(turn,-1.2*dt,1.2*dt);
 const next=moveInside({...w,heading,look:w.look*.96},Math.max(0,Math.cos(turn))*dt*1.8,0);
 return {walk:next,target:n.id,visited:[...seen],moving:true};
}
export function automaticFrameInterval(renderer,commandMs){
 // Renderer-only power budget, never the capture or analysis rate.
 const base=renderer==='webgl2'?50:125;return Math.max(base,Math.min(400,(Number.isFinite(commandMs)?commandMs:0)*4));
}
