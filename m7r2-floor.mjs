// R2a presentation-only floor. Read actual terrain triangles; write no terrain/graph state.
import {certifyM7LocalFootprint,certifyM7Sphere,M7_SHEETS_RULES} from './m7-terrain-sheets-plan.mjs';
import {surfacePoint} from './worldrium.mjs';
export const R2_FLOOR_RULES=Object.freeze({margin:.045,pedestalCap:1,embed:.025,roundingGuard:0.000004,epsilon:1e-8,sphereGuard:1e-6});
const R=R2_FLOOR_RULES,finite=Number.isFinite, bad=(reason,stats={})=>({valid:false,reason,...stats});
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),scale=(a,k)=>a.map(x=>x*k);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a),unit=a=>scale(a,1/norm(a)),area=t=>norm(cross(sub(t[1],t[0]),sub(t[2],t[0])))/2;
const polygonArea=p=>p.slice(1,-1).reduce((s,v,i)=>s+area([p[0],v,p[i+2]]),0);
const point=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const round=v=>v.map(Math.fround), map=v=>round(surfacePoint(v[0],v[2],v[1]).toArray());
const orient=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
const box=vs=>[Math.min(...vs.map(v=>v[0])),Math.max(...vs.map(v=>v[0])),Math.min(...vs.map(v=>v[2])),Math.max(...vs.map(v=>v[2]))];
const boxesMeet=(a,b)=>!(a[0]>b[1]||a[1]<b[0]||a[2]>b[3]||a[3]<b[2]);
// Clipping retains original y even if projection has zero area. Thus a
// vertical face or projected edge is tested, rather than silently discarded.
function clip(poly,f,eps=0){
 const out=[];for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],d=f(a)+eps,e=f(b)+eps;
  if(d>=0)out.push(a);
  if((d>=0)!==(e>=0))out.push(add(a,scale(sub(b,a),d/(d-e))));
 }return out;
}
function projectClip(face,t){
 const sign=Math.sign(orient(t[0],t[1],t[2]));
 if(!sign)return [];
 let p=face;for(let i=0;i<3&&p.length;i++)p=clip(p,v=>sign*orient(t[i],t[(i+1)%3],v));
 return p;
}
function terrainHeight(t,p){
 const d=orient(t[0],t[1],t[2]),u=orient(t[1],t[2],p)/d,v=orient(t[2],t[0],p)/d;
 return u*t[0][1]+v*t[1][1]+(1-u-v)*t[2][1];
}
function solidFaces(solids){
 const faces=[];for(const s of solids){
  if(!Array.isArray(s.vertices)||!s.vertices.every(point)||!Array.isArray(s.indices)||s.indices.length%3||!s.indices.length||s.indices.some(i=>!Number.isInteger(i)||i<0||i>=s.vertices.length)||s.faceKinds?.length!==s.indices.length/3)return null;
  for(let i=0;i<s.indices.length;i+=3){const t=s.indices.slice(i,i+3).map(k=>s.vertices[k]);if(!(area(t)>M7_SHEETS_RULES.geometryEpsilon))return null;faces.push(t);}
 }return faces;
}
// Read the same Float32 source geometry that sphereTerrain maps, and assert
// it is the known indexed terrain grid. Any unmatched data is unsupported.
function meshReader(terrain){
 const td=terrain?.userData,g=td?.terrainComposition?.grid,geo=td?.supportedGroundMesh?.geometry,p=geo?.attributes?.position,idx=geo?.index,H=td?.terrainComposition?.meshHeights;
 if(g?.side!==101||g?.extent!==43||Math.abs(g.delta-.86)>1e-12||H?.length!==10201||!finite(td.waterLevel)||p?.count!==10201||idx?.count!==60000||typeof td.supportAt!=='function')return null;
 const vs=[];for(let j=0;j<101;j++)for(let i=0;i<101;i++){
  const k=j*101+i,v=[p.getX(k),p.getY(k),p.getZ(k)];
  if(!point(v)||34-.8*Math.max(td.waterLevel,v[1])<=1||v[0]!==Math.fround(-43+i*.86)||v[2]!==Math.fround(-43+j*.86)||v[1]!==Math.fround(H[k]))return null;
  vs.push(v);
 }
 for(let j=0,l=0;j<100;j++)for(let i=0;i<100;i++){
  const a=j*101+i,b=a+1,c=a+101,d=c+1;
  for(const k of [a,c,b,b,c,d])if(idx.getX(l++)!==k)return null;
 }
 return {vs,td};
}
function localTriangles(reader,extent){
 const [l,r,b,t]=extent;if(l< -43||r>43||b< -43||t>43)return [];
 const ix=x=>Math.floor((x+43)/.86);
 const a=Math.max(0,ix(l)-1),c=Math.min(99,ix(r)+1),d=Math.max(0,ix(b)-1),e=Math.min(99,ix(t)+1),out=[];
 for(let j=d;j<=e;j++)for(let i=a;i<=c;i++){
  const k=j*101+i,A=reader.vs[k],B=reader.vs[k+1],C=reader.vs[k+101],D=reader.vs[k+102];
  for(const q of [[A,C,B],[B,C,D]])if(boxesMeet(extent,box(q)))out.push(q);
 }return out;
}
// Exact affine extrema over every intersection. Already clipped polygons
// contain the extremal witnesses even on vertical/degenerate projections.
export function measureR2ProjectedFloor(faces,terrainTriangles){
 let min=Infinity,max=-Infinity,groundMin=Infinity,groundMax=-Infinity,pairs=0;
 for(const f of faces){
  const fb=box(f);let covered=0;
  for(const t of terrainTriangles){if(!boxesMeet(fb,box(t)))continue;const p=projectClip(f,t);if(!p.length)continue;
   covered+=polygonArea(p);pairs++;
   for(const v of p){const H=terrainHeight(t,v),d=v[1]-H;if(!finite(d))return bad('floor-unknown');min=Math.min(min,d);max=Math.max(max,d);groundMin=Math.min(groundMin,H);groundMax=Math.max(groundMax,H);}
  }
  // Vertical faces may lie exactly on a grid edge; double coverage is fine
  // for extrema. Missing coverage (not an observed terrain triangle) is not.
  const A=polygonArea(f);if(covered+Math.max(R.epsilon,A*1e-7)<A)return bad('floor-unknown',{coverage:covered,faceArea:A});
 }
 return pairs&&finite(min)?{valid:true,min,max,groundMin,groundMax,pairs}:bad('floor-unknown');
}
function sphereFacet(t){
 const n0=cross(sub(t[1],t[0]),sub(t[2],t[0]));if(!(norm(n0)>R.epsilon))return null;
 let n=unit(n0),c=dot(n,t[0]);if(c<0){n=scale(n,-1);c=-c;}if(!(c>R.epsilon))return null;
 const cone=[];for(let i=0;i<3;i++){
  let q=cross(t[i],t[(i+1)%3]);if(!(norm(q)>R.epsilon))return null;q=unit(q);const sign=dot(q,t[(i+2)%3]);if(Math.abs(sign)<R.epsilon)return null;
  cone.push(scale(q,Math.sign(sign)));
 }return {n,c,cone};
}
function actualSphereCandidates(reader,sphereFaces,mode='gpu'){
 const points=sphereFaces.flat(),center=unit(points.reduce((s,p)=>add(s,unit(p)),[0,0,0])),cosMax=Math.min(...points.map(p=>dot(center,unit(p))));
 if(!finite(cosMax)||cosMax<=0)return null;
 // Every ground cone is within the angular cap of any of its vertices:
 // max grid longitude step π*.86/43 + latitude step π*.86/86 < .095 rad.
 // Float32 point conversion changes directions by <1e-6 rad within Q.
 const threshold=Math.cos(Math.acos(Math.min(1,cosMax))+.096),radials=reader.vs.map(v=>unit(map([v[0],Math.max(reader.td.waterLevel,v[1]),v[2]])));
 const candidates=[];for(let j=0;j<100;j++)for(let i=0;i<100;i++){
  const a=j*101+i,b=a+1,c=a+101,d=c+1;
  for(const ids of [[a,c,b],[b,c,d]]){
   if(!ids.some(k=>dot(center,radials[k])>=threshold))continue;
   const t=ids.map(k=>reader.vs[k]);
   let faces;
   if(mode==='gpu'){
    if(!t.some(v=>reader.td.supportAt(v[0],v[2])>.006&&v[1]>reader.td.waterLevel+.02))continue;
    faces=[t.map(v=>map([v[0],Math.max(reader.td.waterLevel,v[1]),v[2]]))];
   }else{
    // Mosaic Canvas path paperTerrainCells clips the original triangle in
    // flat coordinates and only then maps doubles. Certify both diagonals
    // of a possible nonplanar coastline quad, not just GPU's complete face.
    const score=t.map(v=>Math.min(reader.td.supportAt(v[0],v[2])-.008,(v[1]-reader.td.waterLevel-.022)*.35)),p=[];
    for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3],d=score[k],e=score[(k+1)%3];if(d>=0)p.push(a);if((d>=0)!==(e>=0))p.push(add(a,scale(sub(b,a),d/(d-e))));}
    if(p.length<3)continue;
    const q=p.map(v=>surfacePoint(v[0],v[2],v[1]).toArray());
    faces=q.length===3?[q]:mode==='cpu-alt'?[[q[1],q[2],q[3]],[q[1],q[3],q[0]]]:[[q[0],q[1],q[2]],[q[0],q[2],q[3]]];
   }
   for(const q of faces){const f=sphereFacet(q);if(f)candidates.push(f);}
  }
 }return candidates;
}
// Take actual chord faces and clip each against every candidate terrain
// *angular cone*. At P on a clipped plate face, ground radial distance
// minus |P| = (c-n·P)/(n·unit(P)) >= c-n·P, with denominator in (0,1].
// The numerator is affine and reaches its minimum at a clipped vertex.
// No radial-vertex-only sampling. Coverage uses actual 3D face area.
export function measureR2SphereClearance(sphereFaces,terrain,mesh=null,mode='gpu'){
 const reader=mesh??meshReader(terrain);if(!reader)return bad('sphere-floor-unknown');
 const candidates=actualSphereCandidates(reader,sphereFaces,mode);if(!candidates?.length)return bad('sphere-floor-unknown');
 let min=Infinity,pairs=0;
 for(const face of sphereFaces){
  let covered=0;const A=polygonArea(face);
  for(const {n,c,cone} of candidates){
   let p=face;for(const q of cone){p=clip(p,v=>dot(q,v));if(!p.length)break;}
   if(!p.length)continue;covered+=polygonArea(p);pairs++;
   for(const v of p){const d=c-dot(n,v);if(!finite(d)||dot(n,v)<=0)return bad('sphere-floor-unknown');min=Math.min(min,d);}
  }
  // Local sphere grid is star-shaped, no duplicate projected cells within
  // Q. Reject missing/angular ambiguity instead of treating it as open sky.
  if(Math.abs(covered-A)>Math.max(R.epsilon,A*1e-6))return bad('sphere-floor-unknown',{coverage:covered,faceArea:A});
 }
 if(!(min>R.sphereGuard))return bad('sphere-floor-clearance',{min,pairs,candidates:candidates.length});
 return {valid:true,min,pairs,candidates:candidates.length};
}
function makeBase(seat,lift,owner,board,terrainTriangles){
 if(!seat||seat.boardKey!==board.key||![1,-1].includes(seat.direction)||seat.rearLength!==.18||seat.width!==.56||seat.edge?.length!==2||!seat.edge.every(point))return bad('floor-support-unknown');
 const [u,v]=seat.edge.map(p=>round([p[0],p[1]+lift,p[2]])).sort((a,b)=>a[2]-b[2]);
 if(u[0]!==v[0]||u[1]!==v[1]||Math.abs(v[2]-u[2]-.56)>1e-5||![u,v].every(p=>board.vertices.some(q=>q.every((x,i)=>x===p[i]))))return bad('floor-support-unknown');
 const s=seat.direction,x=u[0],z=u[2],zz=v[2],rear=Math.fround(x-s*seat.rearLength),Y=u[1];
 const top=[[rear,Y,z],u,v,[rear,Y,zz]],footprint=measureR2ProjectedFloor([[top[0],top[1],top[2]],[top[0],top[2],top[3]]],terrainTriangles);
 if(!footprint.valid)return bad('floor-support-unknown');
 const h=Y-footprint.groundMin;
 if(h>R.pedestalCap)return bad('floor-height-cap',{baseHeight:h,footprintMin:footprint.groundMin,lift});
 if(!(h>0))return bad('floor-support-unknown',{baseHeight:h});
 const bottom=Math.fround(footprint.groundMin-R.embed),vertices=[...top.map(p=>[p[0],bottom,p[2]]),...top];
 let indices=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
 if(s<0)indices=indices.flatMap((_,i)=>i%3===0?[indices[i],indices[i+2],indices[i+1]]:[]);
 return {valid:true,kind:'base',ordinal:0,key:board.key+'|base',ownerId:owner.id,boardKey:board.key,vertices,indices,faceKinds:Array(12).fill('base'),baseHeight:h,footprintMin:footprint.groundMin,footprintMax:footprint.groundMax,seatEdge:[u,v]};
}
export function certifyR2Floor(owner,terrain,assembly){
 if(!assembly?.valid||!owner?.id||!Array.isArray(assembly.solids)||!assembly.solids.length)return bad('floor-unknown');
 const solids0=assembly.solids,faces=solidFaces(solids0),reader=meshReader(terrain),seat=assembly.baseSeat;
 if(!faces||!reader||!seat?.edge?.every(point)||![1,-1].includes(seat.direction))return bad('floor-unknown');
 const footprint=seat.edge.map(p=>[Math.fround(p[0]-seat.direction*seat.rearLength),p[1],p[2]]);
 const extent=box([...solids0.flatMap(s=>s.vertices),...footprint]),terrainTriangles=localTriangles(reader,extent);
 const pre=measureR2ProjectedFloor(faces,terrainTriangles);if(!pre.valid)return pre;
 // Small fixed numerical safety guard only, explicitly reported. Mathematical
 // minimum lift can be negative for provisional y0 above terrain; movement
 // relative to this datum is then clamped at zero (no unnecessary lowering).
 const exactLift=Math.max(0,R.margin-pre.min),lift=exactLift+(exactLift>0?R.roundingGuard:0);
 const solids=solids0.map(s=>({...s,vertices:s.vertices.map(p=>round([p[0],p[1]+lift,p[2]]))}));
 const plateFaces=solidFaces(solids);if(!plateFaces)return bad('floor-unknown');
 const flat=measureR2ProjectedFloor(plateFaces,terrainTriangles);
 if(!flat.valid||flat.min<R.margin-R.epsilon)return bad('flat-floor-clearance',{lift,flat});
 const board=solids.find(s=>s.key===seat.boardKey&&s.kind==='board');if(!board)return bad('floor-support-unknown');
 const base=makeBase(seat,lift,owner,board,terrainTriangles);if(!base.valid)return base;
 const vertices=[],indices=[],faceKinds=[],solidEnds=[];
 for(const s of [...solids,base]){indices.push(...s.indices.map(i=>i+vertices.length));vertices.push(...s.vertices);faceKinds.push(...s.faceKinds);solidEnds.push(indices.length);}
 const triangleCount=indices.length/3,heightRise=Math.max(...vertices.map(v=>v[1]))-base.footprintMin;
 if(triangleCount>144)return bad('floor-triangle-budget',{triangleCount,triangleLimit:144,lift,baseHeight:base.baseHeight,footprintMin:base.footprintMin});
 if(heightRise>M7_SHEETS_RULES.maxHeightRise)return bad('floor-height-cap',{lift,baseHeight:base.baseHeight,footprintMin:base.footprintMin,heightRise});
 const support=certifyM7LocalFootprint(owner,terrain,vertices);if(!support.valid)return bad('floor-support-unknown',{support,lift});
 const sphereVertices=vertices.map(map),sphere=certifyM7Sphere(sphereVertices,support.q);if(!sphere.valid)return bad('floor-sphere-budget',{sphere,lift});
 const sphereSolids=solids.map(s=>({...s,vertices:s.vertices.map(map)})),sphereFaces=solidFaces(sphereSolids);
 if(!sphereFaces)return bad('sphere-floor-unknown');
 const sphereFloor=measureR2SphereClearance(sphereFaces,terrain,reader);if(!sphereFloor.valid)return {...sphereFloor,lift,mode:'gpu'};
 const cpuFloor=measureR2SphereClearance(sphereFaces,terrain,reader,'cpu');if(!cpuFloor.valid)return {...cpuFloor,lift,mode:'cpu'};
 const cpuAlt=measureR2SphereClearance(sphereFaces,terrain,reader,'cpu-alt');if(!cpuAlt.valid)return {...cpuAlt,lift,mode:'cpu-alt'};
 for(let i=0;i<solids.length;i++)solids[i].sphereVertices=sphereSolids[i].vertices;
 base.sphereVertices=base.vertices.map(map);
 return {valid:true,reason:null,solids,base,vertices,indices,faceKinds,solidEnds,sphereVertices,support,sphere,
  clearance:{lift,exactLift,roundingGuard:lift-exactLift,flatMin:flat.min,sphereMin:Math.min(sphereFloor.min,cpuFloor.min,cpuAlt.min),gpuSphereMin:sphereFloor.min,cpuSphereMin:Math.min(cpuFloor.min,cpuAlt.min),footprintMin:base.footprintMin,baseHeight:base.baseHeight,flatPairs:flat.pairs,spherePairs:sphereFloor.pairs,sphereCandidates:sphereFloor.candidates}};
}
