// User's explicit confirmed-edge route only. Cyan/teal solid ordered line,
// not the score's purple dashed path, nor the world's root geometry.
export function drawTraversalRoute(canvas,plan,screenFor,width,height,dpr=1){
 if(!canvas||!plan||!(width>0&&height>0))return null;
 const ratio=Math.min(1.75,Math.max(1,Number.isFinite(dpr)?dpr:1)),W=Math.round(width*ratio),H=Math.round(height*ratio);
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
 const ctx=canvas.getContext('2d');if(!ctx)return null;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
 if(plan.status!=='ok')return {segments:0,badges:0,omitted:0};
 const pointCache=new Map(),point=id=>{if(!pointCache.has(id)){const p=screenFor(id);pointCache.set(id,p&&[p.x,p.y].every(Number.isFinite)&&p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height&&p.visible!==false?p:null);}return pointCache.get(id);};
 let segments=0,badges=0,omitted=0;
 ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([]);
 for(const s of plan.segments){
  const a=point(s.fromId),b=point(s.toId);if(!a||!b||Math.hypot(a.x-b.x,a.y-b.y)<8){omitted++;continue;}
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle='rgba(255,255,236,.95)';ctx.lineWidth=3.5;ctx.stroke();ctx.strokeStyle='#087e86';ctx.lineWidth=1.7;ctx.stroke();
  const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,t=Math.atan2(b.y-a.y,b.x-a.x);
  ctx.beginPath();ctx.moveTo(mx-6*Math.cos(t+.65),my-6*Math.sin(t+.65));ctx.lineTo(mx,my);ctx.lineTo(mx-6*Math.cos(t-.65),my-6*Math.sin(t-.65));ctx.stroke();segments++;
 }
 const grouped=new Map();plan.path.forEach((id,i)=>{if(!grouped.has(id))grouped.set(id,[]);grouped.get(id).push(i+1);});
 const chosen=[...grouped.entries()].sort(([a],[b])=>Number(b===plan.currentId)-Number(a===plan.currentId)),seen=[];
 for(const [id,orders] of chosen){const p=point(id);if(!p)continue;const text=orders.length<=3?orders.join('·'):orders.slice(0,2).join('·')+'…';ctx.font='700 11px system-ui,sans-serif';const half=Math.max(12,ctx.measureText(text).width/2+5),x=p.x,y=p.y+14;
  if(x-half<1||x+half>width-1||y<10||y>height-10||seen.some(q=>Math.abs(q.x-x)<q.half+half+3&&Math.abs(q.y-y)<22))continue;
  ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-half,y-10,2*half,20,7);else ctx.rect(x-half,y-10,2*half,20);
  ctx.fillStyle=id===plan.currentId?'#087e86':'#e7fbef';ctx.strokeStyle='#087e86';ctx.lineWidth=1.3;ctx.fill();ctx.stroke();ctx.fillStyle=id===plan.currentId?'#fffbee':'#126e76';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);seen.push({x,y,half});badges++;
 }
 return {segments,badges,omitted,routeLength:plan.path.length};
}
