// CPU depth-sorted rendering of actual 3D Cartesian candidate meshes.
// Painter approximation (no pixel depth buffer); renderer-only lighting.
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const norm=v=>{const d=Math.hypot(...v);return d>1e-10?v.map(x=>x/d):[0,0,1];};
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const light=norm([-.42,.68,1]);
export function rotatePoint(p,yaw,pitch){
 const co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),x=p[0]*co+p[2]*si,z=-p[0]*si+p[2]*co;
 return [x,p[1]*cp-z*sp,p[1]*sp+z*cp];
}
export function prepareCpuTriangles(mesh,{yaw,pitch,radius,cx,cy}){
 const rate=radius/mesh.radius,project=v=>[cx+v[0]*rate,cy-v[1]*rate,v[2]];
 const terrain=mesh.terrain,p=terrain.positions,col=terrain.colors,ix=terrain.indices,rot=[],tris=[];
 for(let j=0;j<p.length;j+=3)rot.push(rotatePoint([p[j],p[j+1],p[j+2]],yaw,pitch));
 function add(a,b,c,color,owner,terrain){
  const normal=norm(cross(sub(b,a),sub(c,a))),z=(a[2]+b[2]+c[2])/3;
  // Cull outward-turned terrain; object faces are double-sided.
  if(terrain&&(normal[2]<=1e-7||mesh.mode!=='garden'&&z<0))return;
  const q=[project(a),project(b),project(c)],area=Math.abs((q[1][0]-q[0][0])*(q[2][1]-q[0][1])-(q[1][1]-q[0][1])*(q[2][0]-q[0][0]));
  if(area<.01)return;
  const shade=.53+.47*(terrain?Math.max(0,dot(normal,light)):Math.abs(dot(normal,light)));
  tris.push({q,z,color:color.map(x=>Math.round(C(x*shade)*255)),owner,terrain});
 }
 for(let j=0;j<ix.length;j+=3){const a=ix[j],b=ix[j+1],c=ix[j+2];add(rot[a],rot[b],rot[c],[0,1,2].map(k=>(col[3*a+k]+col[3*b+k]+col[3*c+k])/3),null,true);}
 for(const t of mesh.objects){const [a,b,c]=t.p.map(p=>rotatePoint(p,yaw,pitch));add(a,b,c,t.color,t.id,false);}
 tris.sort((a,b)=>a.z-b.z);
 const anchors=mesh.anchors.map(a=>{const v=rotatePoint(a.position,yaw,pitch),[x,y,z]=project(v);return {id:a.id,x,y,depth:z/mesh.radius};}).filter(a=>mesh.mode==='garden'||a.depth>=0);
 return {tris,anchors};
}
export function presentationRgb(rgb,style='garden',terrain=false){
 if(style==='light')return rgb.map(x=>Math.round(x*.78+255*.22));
 if(style==='abstract')return terrain?rgb.map(x=>Math.round(x*.28+220*.72)):rgb.map(x=>Math.round(x*.55+85*.45));
 return rgb;
}
export function drawCpuGlobe(ctx,mesh,options){
 const {tris,anchors}=prepareCpuTriangles(mesh,options);
 ctx.lineJoin='round';ctx.lineWidth=.45;
 for(const t of tris){
  const [a,b,c]=t.q,style='rgb('+presentationRgb(t.color,options.style,t.terrain).join(',')+')';ctx.fillStyle=style;ctx.strokeStyle=style;
  ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();if(options.style!=='abstract'||t.terrain)ctx.fill();if(t.terrain||options.style==='abstract')ctx.stroke();
 }
 const selected=anchors.find(a=>a.id===options.selected);
 if(selected){ctx.strokeStyle='#fffdf4';ctx.lineWidth=2;ctx.beginPath();ctx.arc(selected.x,selected.y,7,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#c3874b';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(selected.x,selected.y,9,0,Math.PI*2);ctx.stroke();}
 return {anchors,drawnTriangles:tris.length};
}
