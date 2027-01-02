// Six original sky silhouettes; actual Cartesian triangles, renderer-neutral.
import {SKY_KINDS,validSkyIntent} from './sky-intent.mjs';
import {rankedDecorations} from './acoustic-decoration-intent.mjs';
const TAU=Math.PI*2,C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),F=Number.isFinite;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,b)=>a.map(v=>v*b),dot=(a,b)=>a.reduce((z,v,i)=>z+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=v=>Math.hypot(...v),norm=a=>{const l=length(a);return l>1e-9?mul(a,1/l):[0,1,0];};
const mix=(a,b,t)=>a.map((x,i)=>C(x*(1-t)+b[i]*t)),cream=[.94,.94,.84],gold=[.88,.76,.45],jade=[.49,.72,.63],blue=[.61,.80,.85],ink=[.32,.47,.46];
const validRGB=c=>Array.isArray(c)&&c.length===3&&c.every(x=>F(x)&&x>=0&&x<=1);
export function drawSkyHabitat(kind,p,detail,color,emit){
 if(!SKY_KINDS.includes(kind)||!['low','medium','full'].includes(detail)||!F(p?.height)||p.height<2.5||p.height>6||!F(p?.width)||p.width<1||p.width>3.4||!validRGB(color))throw Error('invalid sky habitat');
 const H=p.height,W=p.width/2,N=detail==='low'?4:detail==='medium'?8:12;
 const body=mix(color,jade,.42),light=mix(color,cream,.64),accent=mix(color,gold,.70),glass=mix(color,blue,.60),shadow=mix(body,ink,.46);
 let count=0;const tri=(a,b,c,c0=body)=>{emit(a,b,c,c0);count++;},quad=(a,b,c,d,col)=>{tri(a,b,c,col);tri(a,c,d,col);};
 function ring(y,r,x=0,z=0,n=N,phase=0){return Array.from({length:n},(_,i)=>{const a=TAU*i/n+phase;return [x+Math.cos(a)*r,y,z+Math.sin(a)*r];});}
 function band(a,b,c){for(let i=0;i<a.length;i++){const j=(i+1)%a.length;quad(a[i],a[j],b[j],b[i],c);}}
 function cap(r,center,c){for(let i=0;i<r.length;i++)tri(r[i],r[(i+1)%r.length],center,c);}
 function tube(a,b,ra,rb,col,n=N){
  const v=norm(sub(b,a)),base=Math.abs(v[1])>.9?[1,0,0]:[0,1,0],u=norm(cross(v,base)),w=cross(v,u);
  const rr=(p,r)=>Array.from({length:n},(_,i)=>add(p,add(mul(u,r*Math.cos(i*TAU/n)),mul(w,r*Math.sin(i*TAU/n)))));
  const r1=rr(a,ra),r2=rr(b,rb);band(r1,r2,col);
 }
 function pathTube(points,r,col,n=5){for(let i=1;i<points.length;i++)tube(points[i-1],points[i],r,r*.91,col,n);}
 function disc(y,r,col){
  const a=ring(y+.075,r),b=ring(y+.22,r*.94),c=ring(y,r*.72);band(c,a,shadow);band(a,b,col);cap(b,[0,y+.22,0],light);cap(c,[0,y,0],shadow);
 }
 function annulus(y,r,inner,col,thick=.055){
  const a=ring(y,r),b=ring(y,inner),c=ring(y+thick,r),d=ring(y+thick,inner);band(a,c,shadow);band(b,d,mix(col,shadow,.3));band(c,d,col);band(a,b,shadow);
 }
 function gem(x,y,z,r,h,col){
  const n=5,a=ring(y+h*.36,r,x,z,n,.3);cap(a,[x,y+h,z],col);cap(a,[x,y,z],mix(col,shadow,.28));
 }
 function leaf(a,b,width,col){
  const d=sub(b,a),v=norm(cross(norm(d),[0,1,0]));const side=length(v)>.01?v:[1,0,0],mid=add(a,mul(d,.54)),l=add(mid,mul(side,width)),r=add(mid,mul(side,-width)),crest=add(mid,[0,width*.26,0]);tri(a,l,crest,col);tri(l,b,crest,mix(col,light,.24));tri(b,r,crest,col);tri(r,a,crest,mix(col,shadow,.23));
 }
 if(kind==='window-tree'){
  disc(0,W*.62,body);
  // Two trunks form an actual window: no cap or panel across the opening.
  const s=W*.37,lower=H*.18,upper=H*.61;
  for(const side of [-1,1]){
   const pts=[[side*W*.52,.20,0],[side*s,lower,0],[side*s*.9,H*.40,0],[side*s*.52,H*.53,0],[0,upper,0]];
   for(let i=1;i<pts.length;i++)tube(pts[i-1],pts[i],W*(.16-i*.012),W*(.148-i*.012),body,Math.max(5,N-3));
   tube([side*W*.50,.22,0],[side*W*.64,H*.10,W*.15],W*.085,W*.025,shadow,5);
  }
  tube([0,upper,0],[0,H*.84,0],W*.13,W*.035,body,Math.max(5,N-3));
  const branches=detail==='low'?4:detail==='medium'?6:8;
  for(let i=0;i<branches;i++){const a=TAU*i/branches+.4,bandMass=p.bands[i%8],t=i/(branches-1),y=H*(.51+.30*t),root=[0,y,0],len=W*(.62+.30*Math.sqrt(bandMass)),mid=[Math.cos(a)*len*.58,y+H*.06,Math.sin(a)*len*.58],end=[Math.cos(a)*len,y+H*.13,Math.sin(a)*len];tube(root,mid,W*.046,W*.028,body,5);tube(mid,end,W*.028,W*.012,body,5);
   const leaves=detail==='low'?1:detail==='medium'?3:4;
   for(let j=0;j<leaves;j++){const t=(j+.7)/(leaves+.3),pos=add(mid,mul(sub(end,mid),t)),dir=a+(j%2?1:-1)*.90,L=W*(.14+.20*Math.sqrt(bandMass)),tip=[pos[0]+Math.cos(dir)*L,Math.min(H,pos[1]+H*.055),pos[2]+Math.sin(dir)*L];leaf(pos,tip,L*.28,mix(body,light,.22+j*.12));}
  }
 }else if(kind==='time-ring-tower'){
  disc(0,W*.60,body);tube([0,.23,0],[0,H*.88,0],W*.105,W*.06,glass,N);
  const n=Math.max(3,Math.min(detail==='low'?4:8,p.count));
  for(let i=0;i<n;i++){const q=i/(n-1),y=.28+H*.60*q+H*.09*q*p.spacing,r=W*(1-.52*q);annulus(y,r,r*.74,accent,.065+H*.007);
   if(detail!=='low')for(let j=0;j<4;j++){const a=TAU*j/4+.45*i;gem(Math.cos(a)*r*.88,y+.07,Math.sin(a)*r*.88,W*.045,H*.045,light);}
  }
  const pointCount=detail==='low'?8:detail==='medium'?24:36;const points=Array.from({length:pointCount},(_,i)=>{const t=i/(pointCount-1);const a=t*TAU*(1.5+(p.DET??0));const r=W*(.97-t*.50);return [Math.cos(a)*r,.28+t*H*.75,Math.sin(a)*r];});pathTube(points,W*.026,glass,4);
  gem(0,H*.84,0,W*.16,H*.16,light);
 }else if(kind==='glass-organ'){
  disc(0,W*.70,glass);
  const peaks=p.peaks,max=Math.max(...peaks.map(q=>q.height));
  for(let i=0;i<peaks.length;i++){
   const q=peaks[i],x=(i-(peaks.length-1)/2)*W*.48,z=(i%2-.5)*W*.24,r=W*(.17+.035*q.prominence),top=.29+(H-.29)*(.38+.62*q.height/max);
   const lo=ring(.23,r,x,z),hi=ring(top,r,x,z),inner=ring(top,r*.63,x,z),deep=ring(Math.max(.24,top-r*1.6),r*.63,x,z);
   band(lo,hi,glass);band(hi,inner,light);band(inner,deep,shadow);cap(deep,[x,Math.max(.24,top-r*1.6),z],shadow);
   if(detail!=='low')for(let j=1;j<=2;j++){const y=.23+(top-.23)*(j/3);band(ring(y,r*1.018,x,z),ring(y+.036,r*1.018,x,z),accent);}
  }
 }else if(kind==='migrant-seed'){
  const y=H*.42;gem(0,y-H*.12,0,W*.16,H*.22,accent);
  // Four sail surfaces taper around the seed, with a folded rib.
  for(let i=0;i<4;i++){const a=TAU*i/4+.35,width=W*(.62+.38*p.opening),root=[0,y,0],tip=[Math.cos(a)*width,H*.85,Math.sin(a)*width],rim1=[Math.cos(a+.45)*width*.86,H*.70,Math.sin(a+.45)*width*.86],rim2=[Math.cos(a-.45)*width*.86,H*.70,Math.sin(a-.45)*width*.86],fold=add(mul(add(root,tip),.5),[0,H*.08,0]);tri(root,rim1,fold,glass);tri(rim1,tip,fold,light);tri(tip,rim2,fold,glass);tri(rim2,root,fold,mix(glass,shadow,.24));tube(root,fold,W*.024,W*.018,accent,4);tube(fold,tip,W*.018,W*.006,light,4);}
  const trailN=detail==='low'?5:10;const q=Array.from({length:trailN},(_,i)=>{const t=i/(trailN-1);return [W*.22*Math.sin(t*TAU),H*.03+t*H*.28,W*.22*Math.cos(t*TAU)];});pathTube(q,W*.018,light,4);
 }else if(kind==='inverse-rain'){
  disc(0,W*.82,glass);for(const r of [.30,.53,.72])annulus(.225,W*r,W*(r-.04),accent,.028);
  const steps=p.steps,ns=Math.min(detail==='low'?4:detail==='medium'?8:12,steps.length);
  for(let j=0;j<ns;j++){const t=(j+.45)/ns,a=j*2.399963,W1=W*(.24+.52*Math.sin(Math.PI*t)),x=Math.cos(a)*W1,z=Math.sin(a)*W1,y=H*(.14+.70*t),r=W*(.065+.11*C(steps[j]*3));gem(x,y,z,r,H*(.095+.065*C(steps[j]*3)),j%2?light:accent);if(detail!=='low')tube([x,y-.18,z],[x,y-.015,z],r*.14,r*.07,glass,4);}
 }else{
  const y=H*.47,R=W*.79;gem(0,y-H*.16,0,W*.27,H*.33,glass);
  // Three thin rings around a central actual crystal; error controls distinct radii.
  const errors=[p.previous,p.median,...(F(p.B)?[p.B]:[])],segments=detail==='low'?8:detail==='medium'?20:32;
  for(let k=0;k<errors.length;k++){
   const tilt=(k-1)*.92+.22,r=R*(.67+.33*errors[k]),u=[Math.cos(tilt),Math.sin(tilt),0],v=[-Math.sin(tilt)*.25,Math.cos(tilt)*.25,.9682458],pts=[];
   for(let i=0;i<=segments;i++){const a=i/segments*TAU;pts.push(add([0,y,0],add(mul(u,r*Math.cos(a)),mul(v,r*Math.sin(a)))));}
   pathTube(pts,W*.034,k===0?accent:k===1?light:glass,4);
  } 
  gem(0,H*.06,0,W*.055,H*.07,accent);
 }
 return count;
}
export const SKY_BUDGET={low:1200,medium:2400,full:4800};
// Build only after shared main terrain and anchors were produced; eligibility
// remains stable even when the renderer chooses a cheaper / suppressed form.
export function buildSkyHabitats({layer,owners,anchors,mode,detail,enabled,filter,selected,budget=SKY_BUDGET[detail],surfaceClearance}){
 const by=new Map(owners.map(o=>[o.node.id,o])),aMap=new Map(anchors.map(a=>[a.id,a])),rows=[],all=[],seen=new Set(),dupes=new Set();
 for(const r of layer.skyIntent??[]){
  if(seen.has(r?.ownerId))dupes.add(r?.ownerId);seen.add(r?.ownerId);
 }
 for(const r of layer.skyIntent??[]){const o=by.get(r?.ownerId);if(!o||dupes.has(r.ownerId)||!validSkyIntent(r,o.node,layer.scaleSeconds))continue;all.push(r);}
 for(const r of all){const k=filter==='all'?r.primary:SKY_KINDS.includes(filter)?filter:null,c=r.candidates.find(x=>x.kind===k&&x.status==='eligible');if(c)rows.push({...c,ownerId:r.ownerId,sourceHash:r.sourceHash});}
 const ranked0=rankedDecorations(rows,selected),first=[],rest=[],types=new Set();
 // Display selection only: one representative of each available motif before
 // repeated copies, after the exact selected ID. Never change eligibility.
 for(const r of ranked0){if(!types.has(r.kind)){first.push(r);types.add(r.kind);}else rest.push(r);}
 const ranked=[...first,...rest],shown=[],objects=[],occupied=[],suppressed={overlap:0,budget:0,clearance:0},entries=[];
 const upgrades=detail==='full'?['medium','full']:detail==='medium'?['medium']:[];let triangles=0,extent=0;
 if(enabled)for(const r of ranked){
  const o=by.get(r.ownerId),a=aMap.get(r.ownerId);if(!o||!a)continue;
  const g=mode==='garden',dir=mode==='inside'?-1:1,up=mul(a.radial,dir),east=g?[1,0,0]:o.frame.east,north=g?[0,0,1]:o.frame.north;
  const angle=(r.kind==='window-tree'?0:.24),xx=add(mul(east,Math.cos(angle)),mul(north,Math.sin(angle))),zz=add(mul(north,Math.cos(angle)),mul(east,-Math.sin(angle)));
  const size=r.parameters.width/2,center=add(a.position,mul(up,r.parameters.height*.5));
  if(occupied.some(q=>length(sub(q.center,center))<(q.size+size)*.82)){suppressed.overlap++;continue;}
  let rejected='budget';
  const build=(lod,allowance,requestedScales=[1,.72,.50])=>{
   const local=[],raw=(p,q,t,c)=>local.push({p:[p,q,t],color:c,id:a.id,role:'sky-habitat',motif:r.kind});
   drawSkyHabitat(r.kind,r.parameters,lod,o.color,raw);
   if(local.length>allowance){rejected='budget';return null;}
   for(const scale of requestedScales){
    const transform=p=>add(a.position,add(add(mul(xx,p[0]*scale),mul(zz,p[2]*scale)),mul(up,p[1]*scale)));
    const out=local.map(t=>({...t,p:t.p.map(transform)}));
    const cache=new Map();let valid=true;
    for(const t of out){if(!t.p.every(p=>p.every(F))||!validRGB(t.color)){valid=false;break;}
     const [b,c,d]=t.p,points=[b,c,d,mul(add(b,c),.5),mul(add(c,d),.5),mul(add(d,b),.5),mul(add(add(b,c),d),1/3)];
     for(const p of points){const key=p.join(','),clear=cache.has(key)?cache.get(key):surfaceClearance(p);cache.set(key,clear);if(!F(clear)||clear<.25){valid=false;break;}}if(!valid)break;
    }
    if(valid)return {out,lod,scale,pick:transform([0,r.parameters.height*.48,0])};
    rejected='clearance';
   }
   return null;
  };
  const accepted=build('low',budget-triangles);
  if(!accepted){suppressed[rejected]++;continue;}
  occupied.push({center,size});triangles+=accepted.out.length;entries.push({r,a,accepted,build});
 }
 // First give every nonoverlapping admitted owner a recognizable silhouette.
 // Then upgrade detail without suppressing an already admitted specimen.
 for(const lod of upgrades)for(const e of entries){
  const previous=e.accepted,allowed=budget-triangles+previous.out.length;
  const next=e.build(lod,allowed,[previous.scale]);
  if(next){triangles+=next.out.length-previous.out.length;e.accepted=next;}
 }
 for(const {r,a,accepted} of entries){
  for(const t of accepted.out){objects.push(t);if(mode==='outside')for(const p of t.p)extent=Math.max(extent,length(p));}
  shown.push({ownerId:r.ownerId,motif:r.kind,detail:accepted.lod,position:a.position,pickPosition:accepted.pick,radial:a.radial,visualScale:accepted.scale});
 }
 return {objects,anchors:shown,extent,summary:{enabled,filter,budget,eligible:rows.length,eligibleAll:all.reduce((s,r)=>s+r.candidates.filter(q=>q.status==='eligible').length,0),shown:shown.length,triangles,suppressed,byKind:Object.fromEntries(SKY_KINDS.map(kind=>[kind,{eligible:all.filter(r=>r.candidates.some(c=>c.kind===kind&&c.status==='eligible')).length,shown:shown.filter(r=>r.motif===kind).length}]))}};
}
