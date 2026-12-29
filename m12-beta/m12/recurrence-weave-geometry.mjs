// Distinct structure channels: RR aperture density, DET diagonal strand,
// LAM independent vertically stacked resting ledges. No reconstructed RQA matrix.
const wood=[.55,.73,.59],light=[.73,.84,.68],braid=[.38,.65,.59],shelf=[.78,.70,.47],shadow=[.62,.56,.37];
const P=Math.PI;
export function weaveTriangleCost(detail){
 if(detail==='compact')return 6*4+4*2+4*2; // max apertures, independent braid and shelves
 const n=detail==='full'?8:detail==='medium'?6:4;
 const q=detail==='full'?8:2;return 6*(2+n)*q+4*q+4*6;
}
export function drawReturnWeave({parameters,detail='full',local,triangle}){
 const {apertures,braidSteps,shelfSteps}=parameters;
 const count=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b,optional=v=>v===null||count(v,0,4);
 if(!count(apertures,2,6)||!optional(braidSteps)||!optional(shelfSteps))throw Error('invalid recurrence geometry');
 const tri=(a,b,c,col,part)=>triangle(local(...a),local(...b),local(...c),col,part);
 function quad(a,b,c,d,col,part){tri(a,b,c,col,part);tri(b,d,c,col,part);}
 function strip(a,b,w,col,part){
  const dx=b[0]-a[0],dy=b[1]-a[1],v=Math.hypot(dx,dy)||1,x=-dy/v*w/2,y=dx/v*w/2,ab=[a[0]+x,a[1]+y,a[2]],ac=[a[0]-x,a[1]-y,a[2]],bb=[b[0]+x,b[1]+y,b[2]],bc=[b[0]-x,b[1]-y,b[2]];
  quad(ab,ac,bb,bc,col,part);
  if(detail==='full'){const z=p=>[p[0],p[1],p[2]-.045],dark=col.map(x=>x*.87);quad(z(ab),z(ac),z(bb),z(bc),col,part);quad(ab,z(ab),bb,z(bb),dark,part);quad(ac,z(ac),bc,z(bc),dark,part);}
 }
 const width=2.44,span=width/apertures;
 for(let j=0;j<apertures;j++){
  const x=-width/2+span*(j+.5),w=span*.43,part='aperture-'+j;
  if(detail==='compact'){
   // distant open arch with pointed solid legs; no filled-in hole.
   tri([x-w,0,0],[x-w+.065,0,0],[x-w,1.35,0],wood,part);
   tri([x+w-.065,0,0],[x+w,0,0],[x+w,1.35,0],wood,part);
   tri([x-w,1.35,0],[x,1.99,0],[x,1.85,0],light,part);tri([x+w,1.35,0],[x,1.99,0],[x,1.85,0],light,part);
  }else{
   strip([x-w,0,0],[x-w,1.34,0],.07,wood,part);strip([x+w,0,0],[x+w,1.34,0],.07,wood,part);
   const n=detail==='full'?8:detail==='medium'?6:4;
   for(let i=0;i<n;i++){const a=i/n*P,b=(i+1)/n*P;strip([x-w*Math.cos(a),1.34+.65*Math.sin(a),0],[x-w*Math.cos(b),1.34+.65*Math.sin(b),0],.07,wood,part);}
  }
 }
 // Braid is entirely independent of the aperture count; its ordered extent
 // is quantized solely from DET. No braid for measured zero or unavailable.
 const pts=[[-1.18,.60,.07],[-.59,.84,.08],[0,1.09,.09],[.59,1.36,.08],[1.18,1.62,.07]];
 for(let j=0;j<(braidSteps??0);j++)strip(pts[j],pts[j+1],.075,braid,'braid-'+j);
 // LAM shelves: distinct vertical series along fixed right stem/foot.
 // Bottom/top face visible with all LOD, thickness only full.
 for(let j=0;j<(shelfSteps??0);j++){
  const y=.24+j*.27,a=[.58,y,.06],b=[1.38,y,.06],c=[.58,y,.28],d=[1.38,y,.28],part='shelf-'+j;
  if(detail==='compact'){quad([a[0],y-.025,a[2]],[b[0],y-.025,b[2]],[a[0],y+.035,a[2]],[b[0],y+.035,b[2]],shelf,part);}
  else{quad(a,b,c,d,shelf,part);quad(c,d,[c[0],y-.045,c[2]],[d[0],y-.045,d[2]],shadow,part);quad(a,b,[a[0],y-.045,a[2]],[b[0],y-.045,b[2]],shadow,part);}
 }
}
