// Opt-in, screen annotation only. No scene geometry or numeric relationships.
export function drawScoreRoute(canvas,plan,screenFor,width,height,dpr=1){
 if(!canvas||!plan||!width||!height)return null;
 const ratio=Math.min(1.75,Math.max(1,dpr||1)),w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const ctx=canvas.getContext('2d');if(!ctx)return null;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
 const memo=new Map();function point(id){if(!memo.has(id))memo.set(id,screenFor(id));return memo.get(id)}
 let paths=0,badges=0;
 ctx.lineCap='round';ctx.lineJoin='round';
 for(const e of plan.segments){const a=point(e.fromId),b=point(e.toId);if(!a||!b||Math.hypot(a.x-b.x,a.y-b.y)<8)continue;
   const dx=b.x-a.x,dy=b.y-a.y,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
   ctx.setLineDash([5,7]);ctx.lineWidth=e.active?3:2;ctx.strokeStyle=e.active?'#ffffff':'rgba(252,248,255,.82)';
   ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
   ctx.lineWidth=e.active?1.6:1;ctx.strokeStyle=e.active?'#7c4987':'rgba(109,67,131,.8)';ctx.stroke();
   ctx.setLineDash([]);const angle=Math.atan2(dy,dx);ctx.beginPath();ctx.moveTo(mx-5*Math.cos(angle+.65),my-5*Math.sin(angle+.65));ctx.lineTo(mx,my);ctx.lineTo(mx-5*Math.cos(angle-.65),my-5*Math.sin(angle-.65));ctx.stroke();paths++;
 }
 // Prioritise actual active cue and order; omit crowded labels, never move points.
 const used=[];
 for(const b of plan.badges.slice().sort((a,b)=>Number(b.active)-Number(a.active)||a.firstIndex-b.firstIndex)){
   const p=point(b.id);if(!p)continue;
   const label=b.label,weight=b.active?'700':'600';ctx.font=weight+' 11px system-ui,sans-serif';const half=Math.max(11,ctx.measureText(label).width/2+6),x=p.x,y=p.y-13;
   if(x-half<2||x+half>width-2||y<12||y>height-12||used.some(q=>Math.abs(q.x-x)<q.half+half+3&&Math.abs(q.y-y)<23))continue;
   ctx.fillStyle=b.active?'#70447e':'rgba(253,247,255,.95)';ctx.strokeStyle=b.active?'#fff7db':'#78548b';ctx.lineWidth=1.3;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-half,y-10,half*2,20,10);else ctx.rect(x-half,y-10,half*2,20);ctx.fill();ctx.stroke();
   ctx.fillStyle=b.active?'#fff7eb':'#654477';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x,y+.2);
   ctx.beginPath();ctx.arc(p.x,p.y,2.5,0,Math.PI*2);ctx.fill();used.push({x,y,half});badges++;
 }
 return {paths,badges,scoreLength:plan.stats.scoreLength};
}
