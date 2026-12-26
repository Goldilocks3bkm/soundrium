// A display-only group glyph at an actual representative anchor. Count and
// pigment refer to grouped display members, never an audio source or edge.
const colors={forest:'#83a77d',snow:'#b8dbe6',crystal:'#ad95c8',shore:'#dec391',neutral:'#b4bdba'};
export function drawLodGroup(ctx,g){
 const [x,y]=g.screen,r=Math.min(18,11+Math.log2(g.count)*1.45);
 ctx.save();ctx.beginPath();ctx.arc(x,y,r+2,0,Math.PI*2);ctx.fillStyle='rgba(249,248,237,.92)';ctx.fill();ctx.strokeStyle='#6d8980';ctx.lineWidth=1;ctx.stroke();
 let at=-Math.PI/2;
 for(const [k,c] of Object.entries(colors)){const n=g.pigment[k]||0;if(n<=0)continue;ctx.beginPath();ctx.arc(x,y,r-2,at,at+Math.PI*2*n);ctx.strokeStyle=c;ctx.lineWidth=4;ctx.stroke();at+=Math.PI*2*n;}
 ctx.font='bold 11px system-ui,sans-serif';ctx.fillStyle='#496858';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(g.count),x,y+.3);
 ctx.restore();return r+5;
}
