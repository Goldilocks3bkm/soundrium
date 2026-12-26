// Independent garden camera and projection. No project state or observations are written.
export const OBSERVATION_EXPLORATION_VERSION='soundrium.observation-exploration.v1';
export const MODES=['overview','walk','sphere-out','sphere-in'];
const F=Number.isFinite,C=(x,a,b)=>Math.max(a,Math.min(b,x)),PI=Math.PI,EXT=43,R=34,NEAR=.55,MAX_DETAIL=96;
const v=(x,y,z)=>[x,y,z],add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const n=Math.hypot(...a);return n>1e-10?mul(a,1/n):null;},wrap=x=>((x+PI)%(2*PI)+2*PI)%(2*PI)-PI;
const finite=(x,d)=>F(x)?x:d;
export function makeNavigation(mode='overview'){
 return {mode:MODES.includes(mode)?mode:'overview',walk:{x:0,z:-38,heading:0,pitch:.1},outside:{lon:.4,lat:.18,distance:2.7},inside:{lon:.4,lat:.1,heading:0,pitch:.12}};
}
function sanitized(n){
 const d=makeNavigation(n?.mode),w=n?.walk,o=n?.outside,i=n?.inside;
 d.walk={x:C(finite(w?.x,0),-40,40),z:C(finite(w?.z,-38),-40,40),heading:wrap(finite(w?.heading,0)),pitch:C(finite(w?.pitch,.1),-1.2,1.2)};
 d.outside={lon:wrap(finite(o?.lon,.4)),lat:C(finite(o?.lat,.18),-1.35,1.35),distance:C(finite(o?.distance,2.7),1.55,6)};
 d.inside={lon:wrap(finite(i?.lon,.4)),lat:C(finite(i?.lat,.1),-1.35,1.35),heading:wrap(finite(i?.heading,0)),pitch:C(finite(i?.pitch,.12),-1.2,1.2)};
 return d;
}
export function setNavigationMode(n,mode){const a=sanitized(n);if(MODES.includes(mode))a.mode=mode;return a;}
export function resetNavigation(n){return makeNavigation(n?.mode);}
export function sphereFrame(lon,lat){
 const sl=Math.sin(lon),cl=Math.cos(lon),sp=Math.sin(lat),cp=Math.cos(lat),rad=[sl*cp,sp,cl*cp];
 return {radial:rad,inward:mul(rad,-1),east:[cl,0,-sl],north:[-sl*sp,cp,-cl*sp]};
}
function frameOfAnchor(a){return sphereFrame(C(a[0]/EXT,-1,1)*PI,C(a[2]/EXT,-1,1)*PI/2);}
export function sphereAnchorFor(a){const f=frameOfAnchor(a);return mul(f.radial,R-a[1]*.65);}
function mapSpherePoint(a,p){const f=frameOfAnchor(a),d=sub(p,a);return add(add(add(sphereAnchorFor(a),mul(f.east,.82*d[0])),mul(f.inward,.82*d[1])),mul(f.north,.82*d[2]));}
function forwardAt(f,heading){return add(mul(f.north,Math.cos(heading)),mul(f.east,Math.sin(heading)));}
function rotateFromTo(x,a,b){
 const axis=cross(a,b),sn=Math.hypot(...axis),cs=C(dot(a,b),-1,1);
 if(sn<1e-10)return x.slice();
 const k=mul(axis,1/sn);return add(add(mul(x,cs),mul(cross(k,x),sn)),mul(k,dot(k,x)*(1-cs)));
}
export function moveNavigation(n,forward,right,dt=.12){
 const s=sanitized(n);if(![forward,right,dt].every(F)||dt<=0)return s;
 const scale=Math.max(1,Math.hypot(forward,right));forward=C(forward/scale,-1,1);right=C(right/scale,-1,1);dt=C(dt,0,.16);
 if(s.mode==='walk'){
  const w=s.walk,f=[Math.sin(w.heading),0,Math.cos(w.heading)],r=cross(f,[0,1,0]),d=add(mul(f,forward),mul(r,right));
  w.x=C(w.x+d[0]*dt*7,-40,40);w.z=C(w.z+d[2]*dt*7,-40,40);
 }else if(s.mode==='sphere-in'){
  const w=s.inside,f=sphereFrame(w.lon,w.lat),head=forwardAt(f,w.heading),r=cross(head,f.inward),d=add(mul(head,forward),mul(r,right)),l=Math.hypot(...d);
  if(l>1e-10){
   const theta=dt*.26*l,next=norm(add(mul(f.radial,Math.cos(theta)),mul(d,Math.sin(theta)/l)));
   if(next){
    const lon=wrap(Math.atan2(next[0],next[2])),lat=C(Math.asin(C(next[1],-1,1)),-1.35,1.35),nframe=sphereFrame(lon,lat),h=rotateFromTo(head,f.radial,nframe.radial);
    w.lon=lon;w.lat=lat;w.heading=wrap(Math.atan2(dot(h,nframe.east),dot(h,nframe.north)));
   }
  }
 }else if(s.mode==='sphere-out'){
  s.outside.distance=C(s.outside.distance*Math.exp(-forward*dt*.9),1.55,6);s.outside.lon=wrap(s.outside.lon+right*dt*.9);
 }
 return s;
}
// yawDelta/pitchDelta in radians; drag and visible buttons use same operation.
export function lookNavigation(n,yawDelta,pitchDelta){
 const s=sanitized(n);if(![yawDelta,pitchDelta].every(F))return s;
 const dx=C(yawDelta,-PI,PI),dy=C(pitchDelta,-PI,PI);
 if(s.mode==='walk'){s.walk.heading=wrap(s.walk.heading-dx);s.walk.pitch=C(s.walk.pitch+dy,-1.2,1.2);}
 else if(s.mode==='sphere-in'){s.inside.heading=wrap(s.inside.heading-dx);s.inside.pitch=C(s.inside.pitch+dy,-1.2,1.2);}
 else if(s.mode==='sphere-out'){s.outside.lon=wrap(s.outside.lon+dx);s.outside.lat=C(s.outside.lat+dy,-1.35,1.35);}
 return s;
}
export function focusNavigation(n,node){
 const s=sanitized(n);if(!node||!Array.isArray(node.anchor)||node.anchor.length!==3||!node.anchor.every(F))return s;
 const a=node.anchor,c=node.crown??a;
 if(s.mode==='walk'){
  const w=s.walk,f=[Math.sin(w.heading),0,Math.cos(w.heading)];
  w.x=C(a[0]-f[0]*6,-40,40);w.z=C(a[2]-f[2]*6,-40,40);
  const d=sub(c,[w.x,-9.8,w.z]),h=Math.hypot(d[0],d[2]);
  if(h>1e-5)w.heading=wrap(Math.atan2(d[0],d[2]));w.pitch=C(Math.atan2(d[1],Math.max(h,1e-6)),-1.2,1.2);
 }else if(s.mode==='sphere-out'){
  s.outside.lon=C(a[0]/EXT,-1,1)*PI;s.outside.lat=C(a[2]/EXT,-1,1)*PI/2;s.outside.lat=C(s.outside.lat,-1.35,1.35);s.outside.distance=2.0;
 }else if(s.mode==='sphere-in'){
  const lon=wrap(C(a[0]/EXT,-1,1)*PI),lat=C(a[2]/EXT,-1,1)*PI/2;
  const fromLat=C(lat-.18,-1.35,1.35),alt=Math.abs(fromLat-lat)<.08;
  s.inside.lon=lon;s.inside.lat=alt?C(lat+.18,-1.35,1.35):fromLat;
  const f=sphereFrame(s.inside.lon,s.inside.lat),eye=mul(f.radial,R-2.7),d=sub(mapSpherePoint(a,c),eye);
  s.inside.heading=wrap(Math.atan2(dot(d,f.east),dot(d,f.north)));
  s.inside.pitch=C(Math.atan2(dot(d,f.inward),Math.hypot(dot(d,f.east),dot(d,f.north))),-1.2,1.2);
 }
 return s;
}
export function cameraForNavigation(n){
 const s=sanitized(n);let eye,forward,up;
 if(s.mode==='walk'){
  const w=s.walk;eye=[w.x,-9.8,w.z];up=[0,1,0];forward=add(mul([Math.sin(w.heading),0,Math.cos(w.heading)],Math.cos(w.pitch)),mul(up,Math.sin(w.pitch)));
 }else if(s.mode==='sphere-out'){
  const w=s.outside,f=sphereFrame(w.lon,w.lat);eye=mul(f.radial,R*w.distance);forward=f.inward;up=f.north;
 }else if(s.mode==='sphere-in'){
  const w=s.inside,f=sphereFrame(w.lon,w.lat);eye=mul(f.radial,R-2.7);up=f.inward;forward=add(mul(forwardAt(f,w.heading),Math.cos(w.pitch)),mul(up,Math.sin(w.pitch)));
 }else return null;
 forward=norm(forward);const right=norm(cross(forward,up));up=norm(cross(right,forward));
 return {mode:s.mode,eye,forward,right,up};
}
const interp=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
function nearClip(poly){
 const out=[];
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],a=p[2]>=NEAR,b=q[2]>=NEAR;
  if(a)out.push(p);
  if(a!==b)out.push(interp(p,q,(NEAR-p[2])/(q[2]-p[2])));
 }
 return out;
}
function screenClip(poly,w,h){
 let out=poly;
 for(const [axis,bound,sign] of [[0,0,1],[0,w,-1],[1,0,1],[1,h,-1]]){
  const last=out;out=[];
  for(let i=0;i<last.length;i++){
   const p=last[i],q=last[(i+1)%last.length],a=(p[axis]-bound)*sign>=0,b=(q[axis]-bound)*sign>=0;
   if(a)out.push(p);
   if(a!==b)out.push(interp(p,q,(bound-p[axis])/(q[axis]-p[axis])));
  }
  if(out.length<3)return [];
 }
 return out;
}
function gridSegments(mode){
 const out=[];
 if(mode==='walk'){
  for(let u=-35;u<=35;u+=10){out.push([[-35,-12,u],[35,-12,u]],[[u,-12,-35],[u,-12,35]]);}
 }else{
  const point=(lon,lat)=>mul(sphereFrame(lon,lat).radial,R);
  // Decorative grid only. Not measured land, location, relation or blank space.
  for(let j=0;j<8;j++){const lon=j*PI/4;for(let i=0;i<12;i++)out.push([point(lon,-PI/2+i*PI/12),point(lon,-PI/2+(i+1)*PI/12)]);}
  for(let j=-2;j<=2;j++){const lat=j*PI/6;for(let i=0;i<24;i++)out.push([point(i*PI/12,lat),point((i+1)*PI/12,lat)]);}
 }
 return out;
}
export function projectExplorationGarden(plan,{navigation,width=600,height=380,selected=null}={}){
 if(!plan?.nodes||plan.nodes.length>360||!Array.isArray(plan.edges)||!F(width)||!F(height)||width<1||height<1||width>1600||height>1600)throw Error('独立庭の描画条件が不正です。');
 const cam=cameraForNavigation(navigation);if(!cam)throw Error('俯瞰は既存投影を使ってね。');
 const focal=Math.min(width,height)*.91,toCam=p=>{const d=sub(p,cam.eye);return [dot(d,cam.right),dot(d,cam.up),dot(d,cam.forward)];};
 const project=p=>[width/2+focal*p[0]/p[2],height/2-focal*p[1]/p[2],p[2]];
 const screen=p=>p[2]>=NEAR?project(p):null,visible=p=>p&&p[0]>=0&&p[0]<=width&&p[1]>=0&&p[1]<=height;
 function line(a,b){
  let p=toCam(a),q=toCam(b);
  if(p[2]<NEAR&&q[2]<NEAR)return null;
  if(p[2]<NEAR)p=interp(p,q,(NEAR-p[2])/(q[2]-p[2]));
  if(q[2]<NEAR)q=interp(q,p,(NEAR-q[2])/(p[2]-q[2]));
  const pp=project(p),qq=project(q);
  // Canvas clips final line; clamp only to avoid huge unobservable coords.
  if(Math.max(pp[0],qq[0])<0||Math.min(pp[0],qq[0])>width||Math.max(pp[1],qq[1])<0||Math.min(pp[1],qq[1])>height)return null;
  return [pp,qq];
 }
 const spherical=cam.mode!=='walk';
 const objects=[],nodemap=new Map();
 for(const n of plan.nodes){
  if(!n.anchor?.every(F)||!n.crown?.every(F))continue;
  const transform=p=>spherical?mapSpherePoint(n.anchor,p):p;
  const a=transform(n.anchor),b=transform(n.crown),as=screen(toCam(a)),bs=screen(toCam(b));
  if(!visible(as)&&!visible(bs))continue;
  const o={id:n.id,anchor:visible(as)?as:null,crown:visible(bs)?bs:null,depth:Math.min(as?.[2]??Infinity,bs?.[2]??Infinity),selected:n.id===selected,stem:line(a,b),faces:[],_n:n,_transform:transform};
  objects.push(o);nodemap.set(n.id,o);
 }
 const priority=objects.slice().sort((a,b)=>Number(b.selected)-Number(a.selected)||a.depth-b.depth||a.id.localeCompare(b.id));
 const detailed=new Set(priority.slice(0,MAX_DETAIL).map(o=>o.id));
 for(const o of objects){
  if(detailed.has(o.id))for(const p of o._n.petals)for(const [i,f] of p.faces.entries()){
   const points=screenClip(nearClip(f.map(x=>toCam(o._transform(x)))).map(project),width,height);
   if(points.length>=3) o.faces.push({points,color:p.color,shade:i%2===0?.86:.56,depth:points.reduce((s,x)=>s+x[2],0)/points.length});
  }
  o.faces.sort((a,b)=>b.depth-a.depth);delete o._n;delete o._transform;
 }
 objects.sort((a,b)=>b.depth-a.depth||a.id.localeCompare(b.id));
 const lines=[];
 for(const e of plan.edges){if(e.a!==selected&&e.b!==selected)continue;const a=nodemap.get(e.a),b=nodemap.get(e.b);
  if(a?.anchor&&b?.anchor&&F(e.d)&&e.d>=0)lines.push({a:a.anchor,b:b.anchor,d:e.d,aId:e.a,bId:e.b});}
 return {version:OBSERVATION_EXPLORATION_VERSION,mode:cam.mode,objects,lines,grid:gridSegments(cam.mode).map(([a,b])=>line(a,b)).filter(Boolean),
  width,height,visibleCount:objects.length,detailedCount:objects.filter(o=>o.faces.length>0).length,totalCount:plan.nodes.length,selected};
}
export function hitExplorationGarden(p,x,y){
 if(!p||![x,y].every(F))return null;let best=null,d=Infinity,depth=Infinity;
 for(const o of p.objects)for(const point of [o.anchor,o.crown])if(point){const q=Math.hypot(point[0]-x,point[1]-y);if(q<=14&&(q<d-1e-6||Math.abs(q-d)<=1e-6&&point[2]<depth)){best=o.id;d=q;depth=point[2];}}
 return best;
}
export function paintExplorationGarden(ctx,p){
 const path=(points,close=false)=>{ctx.beginPath();for(let i=0;i<points.length;i++)i?ctx.lineTo(points[i][0],points[i][1]):ctx.moveTo(points[i][0],points[i][1]);if(close)ctx.closePath();};
 const dot=(a,r,fill)=>{if(!a)return;ctx.beginPath();ctx.arc(a[0],a[1],r,0,2*PI);ctx.fillStyle=fill;ctx.fill();};
 ctx.clearRect(0,0,p.width,p.height);const bg=ctx.createLinearGradient(0,0,0,p.height);
 if(p.mode==='sphere-out'){bg.addColorStop(0,'#e0eaf0');bg.addColorStop(1,'#f1eedf');}else{bg.addColorStop(0,'#dcebf2');bg.addColorStop(.58,'#f6f2df');bg.addColorStop(1,'#d7e4d1');}
 ctx.fillStyle=bg;ctx.fillRect(0,0,p.width,p.height);
 ctx.lineWidth=.75;ctx.strokeStyle='rgba(107,142,133,.32)';for(const q of p.grid){path(q);ctx.stroke();}
 ctx.lineWidth=1.2;ctx.strokeStyle='#648b7a';for(const e of p.lines){path([e.a,e.b]);ctx.stroke();}
 for(const o of p.objects){
  if(o.stem&&o.faces.length){ctx.lineWidth=1;ctx.strokeStyle='#648b7a';path(o.stem);ctx.stroke();}
  for(const f of o.faces){ctx.globalAlpha=f.shade;ctx.fillStyle=f.color;path(f.points,true);ctx.fill();}
  ctx.globalAlpha=1;
  dot(o.anchor,o.selected?4:2,o.selected?'#294c68':'#718f80');dot(o.crown,o.selected?4:2.4,o.faces.length?'#fff7d4':'#8fa99b');
  const focus=o.crown??o.anchor;if(o.selected&&focus){ctx.strokeStyle='#a9794a';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(focus[0],focus[1],9,0,2*PI);ctx.stroke();}
 }
}
