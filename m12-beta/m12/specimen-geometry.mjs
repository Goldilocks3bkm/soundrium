// Miniature sculptural studies, deliberately independent from fernleaf,
// rhythm-chimes and the existing prediction-fork ornament. Local axes are
// artistic only. Emit triangles; no scene/observer mutation.
import {SPECIMEN_KINDS} from './specimen-intent.mjs';
const TAU=Math.PI*2,F=Number.isFinite,U=x=>F(x)&&x>=0&&x<=1,C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,b)=>a.map(v=>v*b),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),norm=v=>mul(v,1/(Math.hypot(...v)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const colors={stem:[.33,.57,.57],fern:[.45,.68,.65],leaf:[.69,.80,.73],branch:[.46,.70,.73],tip:[.82,.89,.81],cup:[.48,.70,.77],rim:[.84,.93,.91],interior:[.66,.82,.83]};
const levels=['marker','compact','low','medium','full'];
// Bounds cover the most populated silhouette for each level. Never under-
// budget; low detail may omit small leaflets, not the observed specimen.
const costs={
 'pinnula-tacita':[8,70,316,528,676],
 'ramus-resonans':[8,74,216,352,520],
 'campanula-auris':[8,80,190,380,600]
};
export function specimenCost(kind,detail='full'){
 const i=levels.indexOf(detail);if(i<0||!costs[kind])throw Error('unknown specimen shape/detail');return costs[kind][i];
}
export function drawSpecimen({kind,parameters:p,local,emit,detail='full'}){
 const lod=levels.indexOf(detail);
 if(!SPECIMEN_KINDS.includes(kind)||lod<0||typeof local!=='function'||typeof emit!=='function'||!F(p?.height)||!F(p?.width)||p.height<=0||p.height>3||p.width<=0||p.width>3||!U(p.strength))throw Error('invalid specimen form');
 const H=p.height,W=p.width*.5,seg=[0,0,3,4,5][lod];let count=0;
 const tri=(a,b,c,col)=>{emit(local(...a),local(...b),local(...c),col);count++;};
 const quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(b,d,c,col)};
 function stem(a,b,r,col=colors.stem){
  const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[1])>.82?[1,0,0]:[0,1,0])),v=norm(cross(axis,u));
  if(Math.hypot(...sub(a,b))<1e-8)return;
  if(!seg){const q=mul(u,r);quad(sub(a,q),add(a,q),sub(b,q),add(b,q),col);return;}
  const point=(base,i)=>add(base,add(mul(u,r*Math.cos(i/seg*TAU)),mul(v,r*Math.sin(i/seg*TAU))));
  for(let j=0;j<seg;j++)quad(point(a,j),point(a,j+1),point(b,j),point(b,j+1),col);
 }
 function leaf(a,b,width,col=colors.leaf,curvature=.025){
  const axis=norm(sub(b,a)),u=norm(cross(axis,[0,0,1])),mid=mix(a,b,.54);
  const left=add(mid,mul(u,width)),right=sub(mid,mul(u,width)),ridge=add(mid,[0,0,curvature]);
  if(lod<3){tri(a,left,b,col);if(lod>1)tri(a,b,right,mix(col,colors.stem,.15));return;}
  tri(a,left,ridge,col);tri(left,b,ridge,col);tri(a,ridge,right,mix(col,colors.stem,.12));tri(ridge,b,right,mix(col,colors.stem,.12));
 }
 function marker(){
  const s=Math.min(.20,W*.5),y=.045;
  // Separate tiny silhouettes, not countable flowers or new owner anchors.
  if(kind==='pinnula-tacita')for(let i=0;i<4;i++){const z=-s+i*s*.50,w=s*(1-i*.16);tri([-w,y,z],[0,y,z+s*.38],[w,y,z],colors.fern);}
  if(kind==='ramus-resonans')for(let i=0;i<4;i++){const t=i/4*TAU;tri([0,y,0],[Math.cos(t-.15)*s,y,Math.sin(t-.15)*s],[Math.cos(t+.15)*s,y,Math.sin(t+.15)*s],colors.branch)}
  if(kind==='campanula-auris')for(let i=0;i<8;i++){const t=i/8*TAU,u=(i+1)/8*TAU;tri([0,y,0],[s*Math.cos(t),y,s*Math.sin(t)],[s*Math.cos(u),y,s*Math.sin(u)],i%2?colors.cup:colors.rim)}
 }
 if(lod===0){marker();return count}
 if(kind==='pinnula-tacita'){
  if(!Array.isArray(p.tiers)||p.tiers.length!==32||!p.tiers.every(U))throw Error('missing fern tier evidence');
  // A single graduated frond: central rachis, alternating pinnate branches,
  // leaflets drawn from the actual four masses in each spectral tier.
  const n=lod===1?5:8,baseMass=Math.max(...p.tiers,.001),bend=t=>.12*W*Math.sin(t*Math.PI);
  let last=[0,0,0];
  for(let i=0;i<=n;i++){
   const t=(i+.7)/(n+1.2),a=[bend(t),t*H,.03*Math.sin(t*Math.PI)];
   stem(last,a,.025*(1-.65*t),colors.stem);last=a;if(i===n)break;
   const idx=Math.min(7,Math.round(i*7/(n-1))),bins=p.tiers.slice(idx*4,idx*4+4),mass=bins.reduce((s,v)=>s+v,0);
   // The broad silhouette follows the original botanical study, while mass
   // changes each tier's length. A measured zero is a very short tier.
   const envelope=Math.sin(Math.PI*C(t,0,1))**.65,span=W*envelope*(.32+.68*C(mass/(baseMass*2))),slope=H*(.08+.035*(1-t));
   for(const side of [-1,1]){
    const mid=add(a,[side*span*.58,slope*.35,side*.05*envelope]),tip=add(a,[side*span,slope,side*.09*envelope]);
    stem(a,mid,.011,colors.fern);if(lod!==1)stem(mid,tip,.007,colors.fern);
    const leafCount=lod===1?1:lod===2?2:lod===3?3:4;
    for(let j=0;j<leafCount;j++){
     const k=leafCount===1?1:Math.round(j*3/(leafCount-1)),q=(j+1)/(leafCount+1),v=bins[k]/baseMass;
     if(v<=1e-9)continue;
     const root=q<.58?mix(a,mid,q/.58):mix(mid,tip,(q-.58)/.42),l=(.05+.18*Math.sqrt(v))*W*(1-.5*q);
     leaf(root,add(root,[side*l*.30,l,lod>=3?.015*side:0]),l*.30,mix(colors.fern,colors.leaf,.14+.50*v));
    }
   }
  }
  stem(last,[bend(1),H,0],.009,colors.stem);
 }else if(kind==='ramus-resonans'){
  if(!Array.isArray(p.blocks)||p.blocks.length!==8)throw Error('missing branch evidence');
  // Several separate stems emerging from the root, growing toward the
  // positive/negative differences in observed coarse time blocks.
  const active=p.blocks.map((b,i)=>({b,i})).filter(x=>x.b&&U(x.b.meanTV)&&x.b.meanTV>=.15);
  const selected=new Set((lod===1?active.slice().sort((a,b)=>b.b.meanTV-a.b.meanTV||a.i-b.i).slice(0,4):active).map(x=>x.i));
  for(let i=0;i<p.blocks.length;i++){
   const b=p.blocks[i];if(!b||!U(b.meanTV)||!F(b.direction)||!Array.isArray(b.positive)||!Array.isArray(b.negative)||b.positive.length!==4||b.negative.length!==4||![...b.positive,...b.negative].every(U))continue;
   if(!selected.has(i))continue;
   // Each qualifying temporal block receives a definite ordered stem; the
   // signs express spectral redistribution, not actual direction in space.
   const theta=i/8*TAU,dx=Math.cos(theta),dz=Math.sin(theta),w=W*(.28+.66*C(b.meanTV*2)),h=H*(.56+.42*(i+1)/8);
   const mid=[dx*w*.31,h*.55,dz*w*.30],tip=[dx*w,h,dz*w];
   stem([0,0,0],mid,.018,colors.stem);stem(mid,tip,.010,colors.branch);
   const pairLimit=lod===1?1:lod===2?2:lod===3?3:4;
   for(let j=0;j<pairLimit;j++){
    const k=pairLimit===1?1:Math.round(j*3/(pairLimit-1)),mass=b.positive[k]+b.negative[k];
    if(mass<=1e-9)continue;
    const q=.24+.56*(j+1)/(pairLimit+1),root=mix(mid,tip,q),s=C((b.positive[k]-b.negative[k])/(mass||1),-1,1),length=.10+.22*C(mass*4);
    const d=add(root,[Math.cos(theta+Math.PI/2)*length*s, length*.88,Math.sin(theta+Math.PI/2)*length*s]);
    stem(root,d,.005,colors.branch);
    if(lod>=2){const a=add(d,[-.018,0,0]),c=add(d,[.018,0,0]);tri(a,c,add(d,[0,.04,0]),colors.tip);}
   }
   if(lod>=2){tri(add(tip,[-.02,0,0]),add(tip,[.02,0,0]),add(tip,[0,.04,0]),colors.tip);}
  }
 }else{
  if(!Array.isArray(p.peaks)||p.peaks.length<1||p.peaks.length>4||!p.peaks.every(q=>F(q.band)&&q.band>=0&&q.band<=31&&U(q.height)&&q.height>0&&U(q.prominence)&&q.prominence>0))throw Error('missing cup evidence');
  // Upturned lobed cups, *not* the inverted hanging time bells. All flowers
  // rise on curved stems from a common leaf-bearing base.
  const base=[0,0,0],join=[0,H*.38,0],center=[.025,H*.63,0];
  stem(base,join,.028,colors.stem);stem(join,center,.018,colors.stem);
  const nLeaves=lod===1?2:lod===2?3:4;
  for(let i=0;i<nLeaves;i++){
   const root=[0,H*(.13+.12*i),0],span=W*(.44+.05*i);
   for(const s of [-1,1])leaf(root,add(root,[s*span,.13+.025*i,0]),span*.24,colors.leaf,.04);
  }
  for(let i=0;i<p.peaks.length;i++){
   const q=p.peaks[i],normBand=q.band/31,angle=i/Math.max(1,p.peaks.length)*TAU;
   const x=p.peaks.length===1?0:Math.cos(angle)*W*.70,z=p.peaks.length===1?0:Math.sin(angle)*W*.50,y=H*(.78+.13*normBand);
   const bottom=[x,y,z],mid=mix(center,bottom,.60);mid[1]-=H*.05;
   stem(center,mid,.015,colors.stem);stem(mid,bottom,.010,colors.stem);
   const radius=.105+.14*C(Math.sqrt(q.height)),height=.22+.10*C(q.prominence*4),col=mix(colors.cup,colors.rim,C(q.prominence*5)*.4),N=lod===1?4:lod===2?6:lod===3?8:10;
   const pos=(r,h,j)=>[x+r*Math.cos(j/N*TAU),y+h,z+r*Math.sin(j/N*TAU)];
   const lip=j=>height*(1+.10*Math.cos(j/N*TAU*5));
   for(let j=0;j<N;j++){
    const a=pos(radius*.27,0,j),b=pos(radius*.27,0,j+1),c=pos(radius*.76,height*.48,j),d=pos(radius*.76,height*.48,j+1),e=pos(radius,lip(j),j),f=pos(radius,lip(j+1),j+1);
    if(lod===1)quad(a,b,e,f,col);else{quad(a,b,c,d,col);quad(c,d,e,f,col);}
    if(lod>=3){const g=pos(radius*.91,lip(j)-.014,j),h=pos(radius*.91,lip(j+1)-.014,j+1);quad(e,f,g,h,colors.rim);tri(g,h,[x,y+height*.30,z],colors.interior);}
   }
  }
 }
 if(count>specimenCost(kind,detail))throw Error('specimen triangle cost exceeded');
 return count;
}
