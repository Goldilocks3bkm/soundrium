// Separate renderer transfer for 5/30s conditional macro observations.
// Form motifs are editorial, not source classification or measured bearings.
// Uses only committed scene traits, no random decoration or extra ownership.
const C=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a.map((x,i)=>x*(1-t)+b[i]*t),mul=(a,b)=>a.map(x=>C(x*b)),TAU=2*Math.PI;
const CREAM=[.97,.94,.84],ICE=[.86,.94,.98],WOOD=[.54,.45,.33],TEAL=[.46,.73,.65];
export function drawMacroForm({form:f,sky,detail,local,rise,width,lean,col,mat,triangle}){
 if(!['canopy','snow-shelf','crystal-ridge','terrace'].includes(f.family))return false;
 const n=detail==='low'?4:detail==='medium'?6:8;
 const paint=mix(col,mat,.35),accent=mix(col,CREAM,.32),shift=f.variation===null?0:.12*f.variation;
 const tri=(a,b,c,paint=col)=>triangle(local(...a),local(...b),local(...c),paint);
 const quad=(a,b,c,d,color)=>{tri(a,b,c,color);tri(a,c,d,color);};
 function ring(y,r,cx=0,cz=0,phase=0){return Array.from({length:n},(_,i)=>{const t=i*TAU/n+phase,w=1+shift*Math.cos(t*3);return [cx+r*Math.cos(t)*w,y,cz+r*Math.sin(t)*w];});}
 function band(a,b,color){for(let i=0;i<a.length;i++){const j=(i+1)%a.length;quad(a[i],a[j],b[j],b[i],color);}}
 function cap(r,center,color){for(let i=0;i<r.length;i++)tri(r[i],r[(i+1)%r.length],center,color);}
 function crystal(x,z,y,h,r,color,phase=0){
  const count=detail==='low'?3:4,base=[],waist=[];for(let i=0;i<count;i++){const a=TAU*i/count+phase;base.push([x+r*Math.cos(a),y,z+r*Math.sin(a)]);waist.push([x+r*.58*Math.cos(a),y+h*.72,z+r*.58*Math.sin(a)]);}
  band(base,waist,mix(color,mat,.25));cap(waist,[x+lean*h/rise*.27,y+h,z],mix(color,ICE,.18));
 }
 function leaf(x,z,y,angle,len,w,color){
  const dx=Math.cos(angle),dz=Math.sin(angle),a=[x,y,z],b=[x+dx*len*.52-dz*w,y+len*.20,z+dz*len*.52+dx*w],c=[x+dx*len,y+len*.48,z+dz*len],d=[x+dx*len*.52+dz*w,y+len*.20,z+dz*len*.52-dx*w],m=[x+dx*len*.48,y+len*.34,z+dz*len*.48];
  tri(a,b,m,color);tri(b,c,m,mix(color,CREAM,.16));tri(c,d,m,color);tri(d,a,m,mul(color,.80));
 }
 // Upper motifs are detached from ground and never interpreted as geography.
 if(sky){
  const span=width*(1.05+(f.variation??0)*.45);
  if(f.family==='snow-shelf'){
   const count=detail==='low'?2:detail==='medium'?4:5;
   for(let i=0;i<count;i++){const t=i/(count-1),x=(t-.5)*span*2.4,y=rise*(.12+.12*Math.sin(t*Math.PI)),r=span*(.30+.28*(1-Math.abs(t-.5)*2));const a=ring(y,r,x,0),b=ring(y+rise*.12,r*.74,x,0);band(a,b,mix(mat,ICE,.40));cap(b,[x,y+rise*.22,0],mix(accent,ICE,.58));}
  }else if(f.family==='terrace'){
   const count=detail==='low'?3:detail==='medium'?5:7,dy=rise*.20,wiggle=(f.betweenVariation??0)*rise*.18;
   for(let i=0;i<count;i++){const a=i/count,b=(i+1)/count,x=(a-.5)*span*2.2,z=(b-.5)*span*.7,y=dy+wiggle*Math.sin(a*TAU),y2=dy+wiggle*Math.sin(b*TAU);quad([x,y,-span*.38],[x+span*2.2/count,y2,-span*.38],[x+span*2.2/count,y2+rise*.32,z],[x,y+rise*.32,z],mix(accent,mat,.35+i/count*.30));}
  }else if(f.family==='canopy'){
   const count=detail==='low'?3:detail==='medium'?5:7;
   for(let i=0;i<count;i++){const t=i*TAU/count;leaf(0,0,rise*.15,t,span*(.66+.14*(f.variation??0)),span*.25,mix(TEAL,accent,.30+i/count*.35));}
   crystal(0,0,0,rise*.35,span*.19,accent,.3);
  }else{
   const peakCount=Math.min(detail==='low'?3:detail==='medium'?5:7,f.peaks?.length??0),spanY=rise*.56;
   for(let i=0;i<peakCount;i++){const p=f.peaks?.[i],t=(p&&Number.isFinite(p.band)?p.band/32:i/peakCount)*TAU,a=span*(.52+.35*(p?.height??0));crystal(Math.cos(t)*a,Math.sin(t)*a,spanY*.20,spanY*(.5+.6*(p?.prominence??0)),span*.20,mix(accent,ICE,.25),t);}
   crystal(0,0,0,spanY,span*.24,col);
  }
  surfaceMarks();return true;
 }
 function surfaceMarks(){
  const m=f.surface;if(!m||m.complete!==true||![m.H,m.P,m.R].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||Math.abs(m.H+m.P+m.R-1)>1e-5)return;
  const y=sky?rise*.22:rise*.17,r=width*.15;
  if(m.H>0){const h=r*(.3+.4*m.H);quad([-r,y,0],[0,y+h,0],[r,y,0],[0,y-h,0],mix(col,ICE,.42));}
  if(m.P>0){const h=r*(.2+.5*m.P);tri([r*.12,y,0],[r*.70,y,0],[r*.41,y+h,r*.1],mix(accent,ICE,.65));}
  if(m.R>0&&detail!=='low'){const h=r*(.12+.25*m.R);for(let i=0;i<2;i++){const x=-r*.6+i*r*.5;tri([x,y,r*.15],[x+h,y,r*.15],[x,y+h,r*.18],mul(mat,.80));}}
 }
 if(f.family==='canopy'){
  const trunk=width*.16,bottom=ring(0,trunk),top=ring(rise*.77,trunk*.58,lean*.65);band(bottom,top,WOOD);cap(top,[lean*.65,rise*.80,0],mix(WOOD,CREAM,.18));
  const count=detail==='low'?4:detail==='medium'?6:8,variation=f.betweenVariation??0;
  for(let i=0;i<count;i++){const t=i*TAU/count,slot=i/count,y=rise*(.30+.56*slot),len=width*(.80+.65*(1-slot)+.35*variation),color=mix(TEAL,col,.33+.24*slot);leaf(lean*y/rise,0,y,t,len,width*(.24+.15*variation),color);}
  if(f.rhythm&&detail!=='low'){const count=Math.min(4,Math.max(1,Math.round(f.rhythm.acf*4)));for(let i=0;i<count;i++){const t=i*TAU/count;leaf(lean*.65,0,rise*.77,t,width*.54,width*.19,accent);}}
 }else if(f.family==='snow-shelf'){
  const levels=detail==='low'?2:detail==='medium'?3:4,ceil=f.shelves===null?levels:Math.max(2,Math.min(levels,f.shelves+2));
  for(let i=0;i<ceil;i++){const t=i/ceil,y=rise*t*.82,r=width*(1-.56*t),x=lean*t,a=ring(y,r,x),b=ring(y+rise*.15,r*.87,x,0,.05*t);band(a,b,mix(mat,[.64,.77,.84],.40));cap(b,[x,y+rise*.18,0],mix(ICE,accent,.26));}
 }else if(f.family==='crystal-ridge'){
  crystal(lean*.20,0,0,rise,width*.36,paint,.2);
  const count=detail==='low'?2:detail==='medium'?3:5,peaks=f.peaks??[];
  for(let i=0;i<count;i++){const p=peaks[i],t=(p&&Number.isFinite(p.band)?p.band/32:i/count)*TAU,r=width*.70,h=rise*(.32+.48*(p?.height??.2));crystal(Math.cos(t)*r,Math.sin(t)*r,0,h,width*(.18+.15*(p?.prominence??0)),mix(col,ICE,.20+i/count*.15),t);}
 }else{
  const levels=detail==='low'?2:detail==='medium'?3:4,count=f.repetitions===null?levels:Math.max(2,Math.min(levels,1+f.repetitions));
  for(let i=0;i<count;i++){const t=i/count,y=rise*t*.68,r=width*(1-.48*t),x=lean*t*.65,z=(f.betweenVariation??0)*width*.32*Math.sin(t*Math.PI),a=ring(y,r,x,z),b=ring(y+rise*.15,r*.90,x,z);band(a,b,mix(mat,WOOD,.20));cap(b,[x,y+rise*.16,z],mix(accent,mat,.50));}

 }
 surfaceMarks();return true;
}
