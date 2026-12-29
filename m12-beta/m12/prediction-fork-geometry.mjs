// Two explicitly separate historical comparison errors, not a future forecast.
const green=[.42,.64,.50],blue=[.49,.71,.78],gold=[.83,.73,.46],P=Math.PI;
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=v=>mul(v,1/(Math.hypot(...v)||1));
export function predictionTriangleCost(detail){
 if(detail==='compact')return 16;const n=detail==='full'?6:detail==='medium'?5:3;const segments=detail==='full'?4:3,sphere=detail==='full'?8:detail==='medium'?6:4;return 2*n+2*segments*2*n+12+3*2*sphere;
}
export function drawPredictionFork({parameters,detail='full',local,triangle}){
 const {previousError,medianError}=parameters,valid=x=>x===null||Number.isFinite(x)&&x>=0&&x<=1;if(!valid(previousError)||!valid(medianError)||previousError===null&&medianError===null)throw Error('invalid prediction decoration');
 const tri=(a,b,c,col,part)=>triangle(local(...a),local(...b),local(...c),col,part);
 function quad(a,b,c,d,col,part){tri(a,b,c,col,part);tri(b,d,c,col,part);}
 const compact=detail==='compact',n=detail==='full'?6:detail==='medium'?5:3;
 function stem(a,b,r,col,part){
  const axis=norm(sub(b,a));
  if(compact){const w=mul(norm([-axis[1],axis[0],0]),r);quad(add(a,w),sub(a,w),add(b,w),sub(b,w),col,part);return;}
  const u=norm(cross(axis,Math.abs(axis[1])>.8?[1,0,0]:[0,1,0])),v=norm(cross(axis,u));const q=(p,i)=>add(p,add(mul(u,r*Math.cos(i*2*P/n)),mul(v,r*Math.sin(i*2*P/n))));
  for(let i=0;i<n;i++)quad(q(a,i),q(a,i+1),q(b,i),q(b,i+1),col,part);
 }
 stem([0,0,0],[0,.48,0],.065,green,'root');
 function bead(x,y,z,r,col,part){
  const a=[x-r,y,z],b=[x,y,z+r*.7],c=[x+r,y,z],d=[x,y,z-r*.7],u=[x,y+r,z],v=[x,y-r,z];
  if(compact){tri(a,c,u,col,part);tri(c,a,v,col,part);return;}
  const m=detail==='full'?8:detail==='medium'?6:4,ring=Array.from({length:m},(_,i)=>[x+r*Math.cos(i*2*P/m),y,z+r*.84*Math.sin(i*2*P/m)]);for(let i=0;i<m;i++){tri(ring[i],ring[(i+1)%m],u,col,part);tri(ring[(i+1)%m],ring[i],v,col,part);}
 }
 for(const [kind,value,sign,col] of [['previous',previousError,-1,blue],['median',medianError,1,gold]]){
  if(value===null)continue;
  const x=sign*(.22+.83*value),y=.65+1.48*value;
  const seg=detail==='full'?4:3,pts=Array.from({length:seg+1},(_,i)=>{const t=i/seg;return [x*(.6*t+.4*t*t),.48+(y-.48)*t*t*.7+(y-.48)*t*.3,0];});
  if(compact)stem(pts[0],pts[3],.022,green,kind+'-stem');
  else for(let i=1;i<pts.length;i++)stem(pts[i-1],pts[i],.024,green,kind+'-stem');
  if(kind==='previous'){
   const w=value===0?.033:.08+.06*value,h=value===0?.045:.12+.07*value,a=[x-w,y+h*.6,0],b=[x+w,y+h*.6,0],top=[x,y+1.55*h,0],front=[x,y+h*.6,w*.45],back=[x,y+h*.6,-w*.45],bot=[x,y,0],ring=[a,front,b,back];
   if(compact){tri(bot,a,top,col,kind+'-leaf');tri(bot,top,b,col,kind+'-leaf');}
   else if(detail==='low'){for(let i=0;i<4;i++){tri(bot,ring[i],ring[(i+1)%4],col,kind+'-leaf');tri(top,ring[(i+1)%4],ring[i],col,kind+'-leaf');}}
   else{const leaf=[bot,[x-w*.72,y+h*.34,0],[x-w,y+h*.91,0],top,[x+w*.66,y+h*.92,0],[x+w*.55,y+h*.33,0]],f=[x,y+h*.72,w*.33],b=[x,y+h*.72,-w*.33];for(let i=0;i<leaf.length;i++){tri(leaf[i],leaf[(i+1)%leaf.length],f,col,kind+'-leaf');tri(leaf[(i+1)%leaf.length],leaf[i],b,col,kind+'-leaf');}}
  }else{
   const r=value===0?.027:.065+.025*value;for(let i=0;i<3;i++)bead(x+(i-1)*r*1.4,y+r+(i===1?r*.55:0),(i-1)*r*.20,r,col,kind+'-bead-'+i);
  }
 }
}
