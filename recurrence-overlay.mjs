// Optional screen witness for a measured recurrence pair. Never an acoustic
// graph edge, geographic line, or new projected position.
export function drawRecurrenceOverlay(canvas,witness,project,width,height,dpr=1){
 if(!canvas||!witness||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return false;
 const ratio=Math.max(1,Math.min(2,Number.isFinite(dpr)?dpr:1)),w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext('2d');if(!ctx)return false;
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
 const good=p=>p&&p.visible!==false&&[p.x,p.y].every(Number.isFinite)&&p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height;
 const a=project(witness.a),b=project(witness.b);if(!good(a)||!good(b))return true;
 ctx.save();ctx.strokeStyle='#e2be78';ctx.fillStyle='#fff9df';ctx.lineWidth=2.5;ctx.setLineDash([3,5]);
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
 if(len>12){ctx.beginPath();ctx.moveTo(a.x,a.y);const bend=Math.min(32,len*.23);ctx.quadraticCurveTo((a.x+b.x)/2-dy/len*bend,(a.y+b.y)/2+dx/len*bend,b.x,b.y);ctx.stroke();}
 ctx.setLineDash([]);for(const [p,r,label] of [[a,9,'A'],[b,14,'B']]){ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.stroke();ctx.font='bold 12px system-ui';ctx.fillText(label,p.x+r+3,p.y-r+3);}ctx.restore();return true;
}
