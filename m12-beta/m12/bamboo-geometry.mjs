// Independent bamboo ornament from atlas shape parameters. Six interlocking
// diagonal sheath strips form a closed taper instead of overlapping detached
// planes (which flicker in the CPU painter). Delicate outward lips at full LOD.
// Never changes acoustic owner positions, terrain or graph.
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),P=Math.PI;
const RINGS=[[0,.50],[.10,.49],[.30,.43],[.52,.33],[.74,.23],[.88,.14],[1,0]];
const LEVELS=[0,.15,.31,.46,.61,.76,.89,1];
const palettes=[[.74,.61,.43],[.64,.49,.32],[.77,.61,.40],[.67,.52,.36],[.74,.64,.43],[.67,.64,.37]];
const green=[.58,.70,.40],bright=[.89,.78,.55],mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
function profile(t){t=C(t);for(let j=1;j<RINGS.length;j++)if(t<=RINGS[j][0]){const [a,r]=RINGS[j-1],[b,q]=RINGS[j];return r+(q-r)*(t-a)/(b-a);}return 0;}
function ringHeight(j,a){
 if(j===0||j===7)return LEVELS[j];
 // Each sheath's leading point winds around the body. Smaller change
 // near apex keeps adjacent boundaries ordered everywhere.
 const phase=j*2.85+.7,amp=j===6?.073:.112;
 return LEVELS[j]+amp*Math.pow(Math.max(0,Math.cos(a-phase)),2)-.022;
}
export function bambooTriangleCost(detail){
 if(detail==='compact')return 20;
 const n=detail==='full'?14:detail==='medium'?10:6;
 return n*(6*2+1+(detail==='full'?6*2:0))+6*8; // six strips, tip fan, optional narrow rims
}
export function drawBamboo({parameters,detail='full',local,triangle}){
 const {height:H,width:W,sheathCount}=parameters;
 if(!Number.isFinite(H)||H<=0||!Number.isFinite(W)||W<=0||sheathCount!==6||!['full','medium','low','compact'].includes(detail))throw Error('invalid bamboo decoration parameters');
 if(detail==='compact'){
  // Distant editorial silhouette: two brown layers and green apex,
  // four-sided closed shell. Enough geometry to reveal every affordable
  // owner rather than deleting most of a source from the visible world.
  const levels=[0,.46,.87],cols=[palettes[1],palettes[3]],point=(t,i)=>{const a=i/4*2*P,r=W*profile(t);return local(Math.cos(a)*r,H*t,Math.sin(a)*r*.90);};
  for(let j=0;j<2;j++)for(let i=0;i<4;i++){const a=point(levels[j],i),b=point(levels[j],(i+1)%4),c=point(levels[j+1],i),d=point(levels[j+1],(i+1)%4);triangle(a,b,c,cols[j],'sheath-'+j);triangle(b,d,c,cols[j],'sheath-'+j);}
  const tip=local(0,H,0);for(let i=0;i<4;i++)triangle(point(levels[2],i),point(levels[2],(i+1)%4),tip,green,'core');return;
 }
 const n=detail==='full'?14:detail==='medium'?10:6,angle=k=>2*P*k/n;
 function at(t,a,pad=0){const rad=W*profile(t)+pad;return local(Math.cos(a)*rad,H*t,Math.sin(a)*rad*.90);}
 function point(j,a,pad=0){return at(ringHeight(j,a),a,pad);}
 for(let j=0;j<6;j++){
  for(let i=0;i<n;i++){
   const a=angle(i),b=angle((i+1)%n),lip=detail==='full'?.016:0;
   const p=point(j,a),q=point(j,b),u=point(j+1,a,lip),v=point(j+1,b,lip);
   // The top edge of each strip rises in a different azimuth. Each
   // quadrilateral remains on the outer cone; no internal core triangles
   // can show through or conflict with the painter's depth ordering.
   const tint=.03+.08*(.5+.5*Math.cos((a+b)/2+j*2.4)),paint=mix(palettes[j],bright,tint);
   // Near the leading point, split a narrow light edge out of the
   // surface itself. It follows the same strip (no intersecting plane).
   const mid=(i+.5)/n*2*P,leading=(j+1)*2.85+.7;
   if(Math.cos(mid-leading)>.67){
    const tA=ringHeight(j+1,a)-.016,tB=ringHeight(j+1,b)-.016,la=at(tA,a,lip*.75),lb=at(tB,b,lip*.75),rimPaint=mix(palettes[j],bright,.52);
    triangle(p,q,la,paint,'sheath-'+j);triangle(q,lb,la,paint,'sheath-'+j);
    triangle(la,lb,u,rimPaint,'seam-'+j);triangle(lb,v,u,rimPaint,'seam-'+j);
   }else{triangle(p,q,u,paint,'sheath-'+j);triangle(q,v,u,paint,'sheath-'+j);}
   if(lip){const x=point(j+1,a),y=point(j+1,b),rim=mix(palettes[j],bright,.43);triangle(u,v,x,rim,'rim-'+j);triangle(v,y,x,rim,'rim-'+j);}
  }
 }
 const tip=local(0,H,0);
 for(let i=0;i<n;i++){const a=angle(i),b=angle((i+1)%n);triangle(point(6,a),point(6,b),tip,green,'core');}
}
