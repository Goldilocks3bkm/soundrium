// Within-window TV and between-window H stay separate. Decorative fold
// amplitude is not a measured trajectory; slab offsets are not velocity.
const upper=[[.59,.79,.69],[.67,.82,.70],[.82,.87,.65]],lower=[[.55,.71,.63],[.71,.78,.62],[.81,.80,.60]],support=[.53,.67,.55],P=Math.PI;
export function motionTriangleCost(detail){const n=detail==='full'?10:detail==='medium'?7:detail==='low'?5:3;return 3*n*2+3*(detail==='full'?12:4)+4;}
export function drawMotionStrata({parameters,detail='full',local,triangle}){
 const {withinTV,betweenH}=parameters,valid=x=>x===null||Number.isFinite(x)&&x>=0&&x<=1;if(!valid(withinTV)||!valid(betweenH)||withinTV===null&&betweenH===null)throw Error('invalid motion strata');
 const tri=(a,b,c,col,part)=>triangle(local(...a),local(...b),local(...c),col,part);
 function quad(a,b,c,d,col,part){tri(a,b,c,col,part);tri(b,d,c,col,part);}
 if(withinTV!==null){
  // Upper fold height remains fixed even if the lower observer is absent.
  // Two thin editorial supports make the membranes grounded without
  // falsely rendering lower strata as a measured zero.
  for(const x of [-.72,.72])quad([x-.035,0,0],[x+.035,0,0],[x-.035,.69,0],[x+.035,.69,0],support,'membrane-support');
  const n=detail==='full'?10:detail==='medium'?7:detail==='low'?5:3,amplitude=.39*withinTV;
  for(let j=0;j<3;j++){
   const width=2.50-j*.18,base=.72+j*.24,point=(i,z,dy=0)=>{const t=i/n,x=(t-.5)*width,y=base+amplitude*Math.sin(t*2*P+j*.32)+dy;return [x,y,z];};
   for(let i=0;i<n;i++)quad(point(i,-.22+j*.04),point(i+1,-.22+j*.04),point(i,.22+j*.04,-.10),point(i+1,.22+j*.04,-.10),upper[j],'fold-'+j);
  }
 }
 if(betweenH!==null)for(let j=0;j<3;j++){
  const y=.065+j*.18,delta=(j-1)*betweenH*.42,x0=-1.10+delta,x1=1.10+delta,z0=-.30,z1=.30,h=.075,part='stratum-'+j,col=lower[j];
  const a=[x0,y,z0],b=[x1,y,z0],c=[x0,y,z1],d=[x1,y,z1],down=p=>[p[0],p[1]-h,p[2]];
  quad(a,b,c,d,col,part);quad(c,d,down(c),down(d),col.map(v=>v*.86),part);
  if(detail==='full'){quad(a,b,down(a),down(b),col,part);quad(a,c,down(a),down(c),col,part);quad(b,d,down(b),down(d),col,part);quad(down(a),down(b),down(c),down(d),col,part);}
 }
}
