// Same persistent xyz/alpha/seed for either 2D map or rotatable 3D diagram.
// Pure plan: no data mutation or new evidentiary edges.
import {livingScene} from './living-branch.mjs';
const hash32=(s,seed)=>{let h=(2166136261^(seed>>>0))>>>0;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h;};
export function livingVisual(branch,{original=false}={}){
 const scene=livingScene(branch,{original});
 return {...scene,nodes:scene.nodes.map(n=>({...n,center:n.displayPosition.slice(),petals:4+hash32(n.id,scene.seed)%5,rotation:hash32(n.id,scene.seed^129)/2**32*Math.PI*2,hue:(n.zone==='sky'?205:n.zone==='ground'?104:42)+(hash32(n.id,scene.seed^85)%29)-14}))};
}
export function projectLivingVisual(scene,{width=600,height=380,mode='3d',yaw=-Math.PI/4,pitch=.55,selected=null}={}){
 const scale=Math.min(width/140,height/140),ca=Math.cos(yaw),sa=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const project=([x,y,z])=>mode==='map'?[width/2+x*scale,height/2+z*scale,y]:[width/2+(ca*x-sa*z)*scale,height/2+(sp*(sa*x+ca*z)-cp*y)*scale,cp*(sa*x+ca*z)+sp*y];
 const nodes=scene.nodes.map(n=>({...n,screen:project(n.center)})).sort((a,b)=>a.screen[2]-b.screen[2]),byId=new Map(nodes.map(n=>[n.id,n]));
 const shown=scene.edges.filter(e=>e.a===selected||e.b===selected).map(e=>({a:byId.get(e.a).screen,b:byId.get(e.b).screen,d:e.d}));
 return {nodes,edges:shown,width,height,mode,selected,totalEdges:scene.edges.length};
}
export function paintLivingVisual(ctx,p){
 ctx.clearRect(0,0,p.width,p.height);ctx.fillStyle='#eaf1e4';ctx.fillRect(0,0,p.width,p.height);
 ctx.strokeStyle='#94a89e';ctx.lineWidth=1;for(const e of p.edges){ctx.beginPath();ctx.moveTo(...e.a.slice(0,2));ctx.lineTo(...e.b.slice(0,2));ctx.stroke()}
 for(const n of p.nodes){ctx.save();ctx.globalAlpha=n.alpha;ctx.translate(n.screen[0],n.screen[1]);ctx.rotate(n.rotation);ctx.fillStyle='hsl('+n.hue+',42%,70%)';for(let i=0;i<n.petals;i++){ctx.rotate(2*Math.PI/n.petals);ctx.beginPath();ctx.ellipse(4,0,3.5,2,0,0,2*Math.PI);ctx.fill();}ctx.fillStyle='#fff7d0';ctx.beginPath();ctx.arc(0,0,2,0,2*Math.PI);ctx.fill();if(n.id===p.selected){ctx.globalAlpha=1;ctx.strokeStyle='#456c7f';ctx.beginPath();ctx.arc(0,0,8,0,2*Math.PI);ctx.stroke();}ctx.restore();}
}
