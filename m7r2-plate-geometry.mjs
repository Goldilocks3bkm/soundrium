// R2a: presentation-only, five detached plates and their four registered stitches.
import {auditM7SheetContacts} from './m7-terrain-sheets-plan.mjs';
export const R2_PLATE_RULES=Object.freeze({s:.94,W:.56,T:.06,G:.15,tieW:.16,tieShare:.4,seat:.03,half:Math.sqrt(1-Math.exp(-1/32)),maxTriangles:132});
const R=R2_PLATE_RULES,E=2e-6,finite=Number.isFinite;
const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(...a),unit=a=>a.map(v=>v/len(a)),perp=a=>[-a[1],a[0]],bad=reason=>({valid:false,reason});
export const r2OverlapShare=d=>finite(d)&&d>=0&&d<=1?.06+.74*2**(-d/R.half):null;
function prism(path,width,thickness,kind,ordinal,key,m,owner,y0,neighbors){
 const vertices=[],indices=[],faceKinds=[],normals=path.slice(1).map((p,i)=>perp(unit(sub(p,path[i]))));
 for(let i=0;i<path.length;i++){
  const n=i===0?normals[0]:i===path.length-1?normals.at(-1):unit(add(normals[i-1],normals[i]));
  const scale=thickness/2/(i===0||i===path.length-1?1:dot(n,normals[i-1]));
  for(const [side,z] of [[1,-1],[1,1],[-1,1],[-1,-1]]){
   const p=add(path[i],n,side*scale);
   vertices.push([owner.x+m.direction*(p[0]-m.width/2),p[1]+y0,owner.z+z*width/2].map(Math.fround));
  }
 }
 const tri=(a,b,c,k)=>{indices.push(...(m.direction===1?[a,b,c]:[a,c,b]));faceKinds.push(k)};
 const quad=(a,b,c,d,k)=>{tri(a,b,c,k);tri(a,c,d,k)};
 quad(3,2,1,0,'cap');
 for(let i=0;i<path.length-1;i++){
  const a=i*4,b=a+4;
  for(const [j,k,name] of [[0,1,'upper'],[1,2,'side'],[2,3,'lower'],[3,0,'side']])quad(a+j,a+k,b+k,b+j,name);
 }
 const a=(path.length-1)*4;quad(a,a+1,a+2,a+3,'cap');
 return {kind,ordinal,key,vertices,indices,faceKinds,...(neighbors?{neighbors}: {})};
}
export function flattenR2Solids(solids){
 const vertices=[],indices=[],faceKinds=[],solidEnds=[];
 for(const s of solids){indices.push(...s.indices.map(i=>i+vertices.length));vertices.push(...s.vertices);faceKinds.push(...s.faceKinds);solidEnds.push(indices.length)}
 return {vertices,indices,faceKinds,solidEnds};
}
export function buildR2PlateAssembly(centerline,owner,y0=0){
 const m=centerline;
 if(!m||![-1,1].includes(m.direction)||!m.angles||m.angles.length!==4||!m.angles.every(a=>[10,27.5,45,62.5,80].includes(a))||!Array.isArray(m.distances)||m.distances.length!==4||m.distances.some(d=>r2OverlapShare(d)===null)||typeof owner?.id!=='string'||![owner.x,owner.z,y0,m.width].every(finite))return bad('incomplete-r2-centerline');
 const t=m.angles.map(a=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)]),n=t.map(perp),P=[[0,0]];
 for(const u of t)P.push(add(P.at(-1),u,R.s));
 if(!Array.isArray(m.points)||m.points.length!==5||m.points.some((p,i)=>!Array.isArray(p)||p.length!==2||!p.every(finite)||len(sub(p,P[i]))>1e-8)||Math.abs(P[4][0]-m.width)>1e-8)return bad('invalid-r2-centerline');
 const k=R.G/R.s,L=m.distances.map(d=>R.s*r2OverlapShare(d)),lower=(j,x)=>add(add(P[j],t[j],x),n[j],-k*x),upper=(j,x)=>add(add(P[j],t[j],x),n[j],k*(R.s-x));
 const plates=P.map((p,i)=>[...(i>0?[upper(i-1,R.s/2-L[i-1]/2)]:[]),p,...(i<4?[lower(i,R.s/2+L[i]/2)]:[])]);
 const solids=plates.map((p,i)=>prism(p,R.W,R.T,'board',i,owner.id+':board:'+i,m,owner,y0));
 const joints=[];
 for(let j=0;j<4;j++){
  const u=unit(add(t[j],n[j],-k)),c=add(P[j],t[j],R.s/2),q=R.tieShare*L[j]/2;
  const thickness=R.G/Math.hypot(1,k)-R.T+2*R.seat;
  const neighbors=[solids[j].key,solids[j+1].key];
  solids.push(prism([add(c,u,-q),add(c,u,q)],R.tieW,thickness,'stitch',j,owner.id+':stitch:'+j,m,owner,y0,neighbors));
  joints.push({ordinal:j,distance:m.distances[j],expectedOverlap:L[j],axis:[m.direction*t[j][0],t[j][1],0],normal:[m.direction*n[j][0],n[j][1],0],origin:[owner.x+m.direction*(P[j][0]-m.width/2),P[j][1]+y0,owner.z]});
 }
 const baseSeat={edge:[solids[0].vertices[3],solids[0].vertices[2]],direction:m.direction,rearLength:.18,width:R.W,boardKey:solids[0].key};
 return {valid:true,reason:null,solids,...flattenR2Solids(solids),centerline:m,localIntervals:joints,baseSeat};
}
const tris=s=>Array.from({length:s.indices.length/3},(_,i)=>s.indices.slice(i*3,i*3+3).map(j=>s.vertices[j]));
const edges=t=>t.map((v,i)=>sub(t[(i+1)%3],v));
function intersects(a,b){
 for(let j=0;j<3;j++)if(Math.max(...a.map(p=>p[j]))<Math.min(...b.map(p=>p[j]))-E||Math.max(...b.map(p=>p[j]))<Math.min(...a.map(p=>p[j]))-E)return false;
 const ea=edges(a),eb=edges(b),na=cross(ea[0],ea[1]),nb=cross(eb[0],eb[1]);
 for(const ax of [na,nb,...ea.flatMap(e=>eb.map(f=>cross(e,f))),...ea.map(e=>cross(na,e)),...eb.map(e=>cross(nb,e)),...ea.map(e=>cross(nb,e)),...eb.map(e=>cross(na,e))]){
  if(len(ax)<1e-12)continue;const n=unit(ax),as=a.map(p=>dot(n,p)),bs=b.map(p=>dot(n,p));
  if(Math.max(...as)<Math.min(...bs)-E||Math.max(...bs)<Math.min(...as)-E)return false;
 }return true;
}
// Signed solid angle; strictly internal points have |sum|=4pi. Surface points
// cannot satisfy the additional minimum point-to-triangle plane clearance.
function inside(p,ts){
 let total=0;
 for(const tri of ts){
  const [a,b,c]=tri.map(v=>sub(v,p)),la=len(a),lb=len(b),lc=len(c);
  if(Math.min(la,lb,lc)<E)return false;
  const n=unit(cross(sub(b,a),sub(c,a))),dist=Math.abs(dot(n,a));
  // If projected point is in the triangle, disallow ambiguous near-boundary containment.
  if(dist<E){const cs=[dot(n,cross(sub(b,a),a.map(x=>-x))),dot(n,cross(sub(c,b),b.map(x=>-x))),dot(n,cross(sub(a,c),c.map(x=>-x)))];if(cs.every(x=>x>=-E)||cs.every(x=>x<=E))return false;}
  total+=2*Math.atan2(dot(a,cross(b,c)),la*lb*lc+dot(a,b)*lc+dot(b,c)*la+dot(c,a)*lb);
 }
 return Math.abs(Math.abs(total)-4*Math.PI)<1e-5;
}
export function auditR2SolidIntersection(a,b){
 const at=tris(a),bt=tris(b);
 for(let i=0;i<at.length;i++)for(let j=0;j<bt.length;j++)if(intersects(at[i],bt[j]))return {intersects:true,reason:'face-contact',faces:[i,j]};
 if(a.vertices.some(p=>inside(p,bt))||b.vertices.some(p=>inside(p,at)))return {intersects:true,reason:'solid-containment'};
 return {intersects:false,reason:null};
}
export function auditR2AssemblyContacts(solids,{sphere=false,base=null}={}){
 if(!Array.isArray(solids)||solids.length!==9)return bad('incomplete-r2-assembly');
 const validSolid=s=>s&&Array.isArray(s.vertices)&&s.vertices.every(p=>Array.isArray(p)&&p.length===3&&p.every(finite))&&Array.isArray(s.indices)&&s.indices.length%3===0&&s.indices.every(i=>Number.isInteger(i)&&i>=0&&i<s.vertices.length);
 if(!solids.every(validSolid)||base&&!validSolid(base))return bad('invalid-r2-solid');
 if(sphere){solids=solids.map(s=>s.sphereVertices?{...s,vertices:s.sphereVertices}:s);if(base?.sphereVertices)base={...base,vertices:base.sphereVertices};}
 if(!solids.every(validSolid))return bad('invalid-projected-solid');
 const boards=solids.filter(s=>s.kind==='board').sort((a,b)=>a.ordinal-b.ordinal),ties=solids.filter(s=>s.kind==='stitch').sort((a,b)=>a.ordinal-b.ordinal);
 if(boards.length!==5||ties.length!==4||new Set(solids.map(s=>s.key)).size!==9||boards.some((s,i)=>s.ordinal!==i)||ties.some((s,i)=>s.ordinal!==i||s.neighbors?.[0]!==boards[i].key||s.neighbors?.[1]!==boards[i+1].key))return bad('invalid-r2-assembly-registry');
 let checks=0;const contacts=[];
 for(const s of solids){if(!Array.isArray(s.faceKinds)||s.faceKinds.length!==s.indices.length/3)return bad('invalid-r2-faces');const a=auditM7SheetContacts(s.vertices,s.indices,[s.indices.length]);if(!a.valid)return {...a,solid:s.key}}
 for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++){
  let a=solids[i],b=solids[j];checks++;
  if(a.kind==='stitch'){[a,b]=[b,a]}
  const side=a.kind==='board'&&b.kind==='stitch'?b.neighbors.indexOf(a.key):-1;
  if(side<0){const p=auditR2SolidIntersection(a,b);if(p.intersects)return {...bad('unregistered-solid-contact'),pair:[a.key,b.key],detail:p};continue;}
  const at=tris(a),bt=tris(b),rail=side===0?[2,3,6,7]:[0,1,4,5],opposite=side===0?[0,1,4,5]:[2,3,6,7],allowed=side===0?'upper':'lower';
  if(rail.some(k=>!inside(b.vertices[k],at))||opposite.some(k=>inside(b.vertices[k],at)))return {...bad('incorrect-stitch-insertion'),pair:[a.key,b.key]};
  const fractions=[];
  for(let i=0;i<4;i++){
   const k=rail[i],other=opposite[[1,0,3,2][i]],point=b.vertices[k],dir=unit(sub(b.vertices[other],point)),crossings=lineHits(a,point,dir);
   if(crossings.length!==2||!(crossings[0]<-E&&crossings[1]>E))return {...bad('unproved-insertion-depth'),pair:[a.key,b.key],crossings};
   const fraction=crossings[1]/(crossings[1]-crossings[0]);
   if(sphere?!(fraction>0&&fraction<1):Math.abs(fraction-.5)>.0002)return {...bad('incorrect-stitch-seat-depth'),pair:[a.key,b.key],fraction};
   fractions.push(fraction);
  }
  let hits=0;
  for(let x=0;x<at.length;x++)for(let y=0;y<bt.length;y++)if(intersects(at[x],bt[y])){
   if(a.faceKinds[x]!==allowed)return {...bad('stitch-piercing-or-wrong-face'),pair:[a.key,b.key],faces:[x,y]};hits++;
  }
  if(!hits)return {...bad('floating-stitch'),pair:[a.key,b.key]};
  contacts.push({board:a.key,stitch:b.key,insideRailVertices:4,innerFaceContacts:hits,seatFractions:fractions});
 }
 if(base){
  if(!validSolid(base)||base.indices.length!==36)return bad('invalid-base-budget');
  const board=boards[0],ends=[board.vertices[3],board.vertices[2]],shared=base.vertices.filter(p=>board.vertices.some(q=>len(sub(p,q))<=E));
  if(shared.length!==2||ends.some(p=>!shared.some(q=>len(sub(p,q))<=E)))return bad('invalid-base-shared-edge');
  const f=flattenR2Solids([board,base]),b=auditM7SheetContacts(f.vertices,f.indices,f.solidEnds);
  if(!b.valid||base.vertices.some(p=>inside(p,tris(board)))||board.vertices.some(p=>inside(p,tris(base))))return bad('unproved-base-seat');
  for(const other of solids.filter(s=>s!==board)){if(auditR2SolidIntersection(other,base).intersects)return {...bad('unregistered-base-contact'),pair:[other.key,base.key]};checks++;}
 }
 const triangleCount=solids.reduce((n,s)=>n+s.indices.length/3,0);
 return triangleCount!==R.maxTriangles||contacts.length!==8?bad('incorrect-r2-topology-budget'):{valid:true,reason:null,sphere,checks,contacts,triangleCount};
}
// A line through the actual triangle mesh in the joint's local frame. Dedup
// diagonal hits; interval requires exactly two unique surface intersections.
function lineHits(s,origin,direction){
 const hits=[];
 for(const tri of tris(s)){
  const [a,b,c]=tri,e1=sub(b,a),e2=sub(c,a),h=cross(direction,e2),det=dot(e1,h);
  if(Math.abs(det)<1e-12)continue;
  const u=dot(sub(origin,a),h)/det,q=cross(sub(origin,a),e1),v=dot(direction,q)/det;
  if(u>=-E&&v>=-E&&u+v<=1+E)hits.push(dot(e2,q)/det);
 }
 return hits.sort((a,b)=>a-b).filter((d,i,a)=>i===0||d-a[i-1]>E);
}
/** Measure projected overlap of the two actual board fragments and minimum
 * sampled clear gap on sections outside the stitch. No nominal L is returned
 * as a measurement; endpoints come from actual cut vertices. */
export function measureR2AssemblyGaps(assembly){
 if(!assembly?.valid||assembly.localIntervals?.length!==4)return bad('incomplete-gap-witness');
 const records=[];
 for(const j of assembly.localIntervals){
  const a=assembly.solids[j.ordinal],b=assembly.solids[j.ordinal+1],proj=p=>dot(sub(p,j.origin),j.axis);
  const ar=a.vertices.slice(-8).map(proj),br=b.vertices.slice(0,8).map(proj);
  const lo=Math.max(Math.min(...ar),Math.min(...br)),hi=Math.min(Math.max(...ar),Math.max(...br));
  // Outer endpoint support includes cap bevel projection where contact
  // length shrinks to zero thickness. Inset a measured cap-width allowance,
  // then require both surfaces throughout both lateral sections.
  const inset=R.T*R.G/R.s+1e-4,min=lo+inset,max=hi-inset;
  if(!(max>min))return bad('missing-projected-overlap');
  let minGap=Infinity,sections=0;
  for(const z of [-.20,.20])for(let i=0;i<=16;i++){
   const o=add(add(j.origin,j.axis,min+(max-min)*i/16),[0,0,z]);
   const ah=lineHits(a,o,j.normal),bh=lineHits(b,o,j.normal);
   if(ah.length!==2||bh.length!==2||!(bh[0]>ah[1]))return {...bad('unproved-outside-stitch-section'),joint:j.ordinal,section:i,ah,bh};
   minGap=Math.min(minGap,(bh[0]-ah[1])/Math.hypot(1,R.G/R.s));sections++;
  }
  if(minGap<.08)return {...bad('insufficient-clear-gap'),joint:j.ordinal,minGap};
  records.push({ordinal:j.ordinal,distance:j.distance,projectedOverlap:hi-lo,measuredInteriorSpan:max-min,minGap,sections});
 }
 return {valid:true,reason:null,records};
}
