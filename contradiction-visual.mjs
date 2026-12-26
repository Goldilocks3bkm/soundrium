// A temporary witness: independent rank comparison, not an acoustic edge or route.
export const CONTRAST_COLORS=['#c77959','#528cb6'];
export function drawContradiction(canvas,witness,screenFor,width,height,dpr=1){
 if(!canvas||!witness||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return false;
 const ratio=Math.max(1,Math.min(2,Number.isFinite(dpr)?dpr:1)),w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext('2d');if(!ctx)return false;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
 const point=id=>{const p=screenFor(id);return p&&p.visible!==false&&[p.x,p.y].every(Number.isFinite)&&p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height?p:null;};
 const x=point(witness.anchorId);if(!x)return true;
 for(const [i,c] of witness.comparisons.entries()){
  const p=point(c.preferredId);if(!p)continue;
  ctx.save();ctx.strokeStyle=CONTRAST_COLORS[i];ctx.lineWidth=2.5;ctx.setLineDash(i?[2,5]:[9,5]);
  const dx=p.x-x.x,dy=p.y-x.y,len=Math.hypot(dx,dy);if(len>5){const bend=Math.min(25,len*.22)*(i?-1:1);ctx.beginPath();ctx.moveTo(x.x,x.y);ctx.quadraticCurveTo((x.x+p.x)/2-dy/len*bend,(x.y+p.y)/2+dx/len*bend,p.x,p.y);ctx.stroke();}
  ctx.setLineDash([]);ctx.beginPath();ctx.arc(p.x,p.y,10+i*3,0,Math.PI*2);ctx.stroke();ctx.fillStyle=CONTRAST_COLORS[i];ctx.font='bold 12px system-ui';ctx.fillText(c.preferredId===witness.aId?'A':'B',p.x+12,p.y-10-i*2);ctx.restore();
 }
 ctx.save();ctx.strokeStyle='#fcf7e5';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x.x,x.y,9,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#263e3c';ctx.font='bold 12px system-ui';ctx.fillText('X',x.x+10,x.y+14);ctx.restore();return true;
}
