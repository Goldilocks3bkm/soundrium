// Time chimes are a static visual response to supported periodicity; three
// bells are an editorial motif, not a beat count, generated sound or phase.
const P=Math.PI,add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,b)=>a.map(x=>x*b),sub=(a,b)=>a.map((x,i)=>x-b[i]),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>mul(v,1/(Math.hypot(...v)||1)),bronze=[.68,.53,.30],wood=[.42,.62,.51],glass=[.43,.75,.71],pale=[.84,.91,.83];
export function chimeTriangleCost(detail){if(detail==='compact')return 26;const n=detail==='full'?10:detail==='medium'?8:5,m=detail==='full'?6:detail==='medium'?4:3;return 7*2*m+3*((detail==='low'?4:6)*n+4*m);}
export function drawRhythmChimes({parameters,detail='full',local,triangle}){
 const {spacing,clarity,bellCount}=parameters;if(!Number.isFinite(spacing)||spacing<.5||spacing>.97||!Number.isFinite(clarity)||bellCount!==3)throw Error('invalid rhythm form');
 const color=mix(pale,glass,Math.max(0,Math.min(1,(clarity-.55)/.45))),span=spacing+.32;
 const tri=(a,b,c,col,part)=>triangle(local(...a),local(...b),local(...c),col,part);
 function quad(a,b,c,d,col,part){tri(a,b,c,col,part);tri(b,d,c,col,part);}
 if(detail==='compact'){
  // Static arch silhouette and three crossed cup silhouettes. 26 triangles
  // use shared display budget even when detailed chimes do not fit.
  const rail=[[-span,0,0],[-span,1.7,0],[0,2.21,0],[span,1.7,0],[span,0,0]];
  for(let i=1;i<rail.length;i++){const a=rail[i-1],b=rail[i],v=sub(b,a),q=norm([-v[1],v[0],0]),w=mul(q,.035);quad(sub(a,w),add(a,w),sub(b,w),add(b,w),wood,'arch');}
  for(let j=0;j<3;j++){
   const x=(j-1)*spacing,top=1.30,m=.84,roof=2.21-Math.abs(x)/span*.51;
   quad([x-.012,roof,0],[x+.012,roof,0],[x-.012,top,0],[x+.012,top,0],bronze,'hanger-'+j);
   // Crossed, double-sided low-distance cup cards give a recognizable
   // silhouette from either side without a full tube. Three distinct cups.
   quad([x-.07,top,0],[x+.07,top,0],[x-.20,m,0],[x+.20,m,0],color,'bell-'+j);
   quad([x,top,-.07],[x,top,.07],[x,m,-.20],[x,m,.20],color,'bell-'+j);
  }
  // Eight arch, six hangers, twelve bell-card triangles = 26.
  return;
 }
 const n=detail==='full'?10:detail==='medium'?8:5,m=detail==='full'?6:detail==='medium'?4:3;
 function tube(a,b,r,col,part){
  const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[1])>.8?[1,0,0]:[0,1,0])),v=norm(cross(axis,u));
  function point(base,i){const t=i/m*2*P;return add(base,add(mul(u,r*Math.cos(t)),mul(v,r*Math.sin(t))));}
  for(let i=0;i<m;i++)quad(point(a,i),point(a,i+1),point(b,i),point(b,i+1),col,part);
 }
 const rail=[[-span,0,0],[-span,1.62,0],[-span*.75,1.97,0],[0,2.13,0],[span*.75,1.97,0],[span,1.62,0],[span,0,0]];
 for(let i=1;i<rail.length;i++)tube(rail[i-1],rail[i],.04,wood,'arch');
 tube([-span,1.60,0],[span,1.60,0],.025,wood,'rail');
 for(let j=0;j<3;j++){
  const x=(j-1)*spacing,y=j===1?1.33:1.25,point=(r,h,i)=>[x+Math.cos(i/n*2*P)*r,h,Math.sin(i/n*2*P)*r];
  tube([x,1.60,0],[x,y,0],.012,bronze,'hanger-'+j);
  for(let i=0;i<n;i++){
   const a=point(.075,y,i),b=point(.075,y,i+1),c=point(.155,y-.20,i),d=point(.155,y-.20,i+1),e=point(.205,y-.45,i),f=point(.205,y-.45,i+1);
   quad(a,b,c,d,color,'bell-'+j);quad(c,d,e,f,color,'bell-'+j);
   // Narrow rim at high detail only, not a transparent shader claim.
   if(detail!=='low')quad(e,f,point(.225,y-.46,i),point(.225,y-.46,i+1),mix(color,pale,.38),'rim-'+j);
  }
  tube([x,y-.17,0],[x,y-.49,0],.014,bronze,'clapper-'+j);
 }
}
