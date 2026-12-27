// V1 pure research projection. No THREE, renderer, camera, IO, official
// geometry mutation or acoustic coordinate rewrite. Caller supplies existing
// committed D world identity and supported terrain. Exterior is display only.
export const EXTERIOR_PROJECTION_VERSION='soundrium.exterior-projection.v1';
export const EXTERIOR_RULES=Object.freeze({radius:34,extent:43,heightScale:.8,objectScale:.82,supportFloor:.006,dryMargin:.02,maxEdge:10.75});
const R=EXTERIOR_RULES,F=Number.isFinite,hash=/^[a-f0-9]{64}$/;
const assert=(x,m)=>{if(!x)throw Error(m)},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k),len=a=>Math.hypot(...a),unit=a=>{const l=len(a);assert(l>1e-10,'Degenerate outward vector');return mul(a,1/l)};
const point=p=>p&&[p.x,p.y,p.z].every(F);
export function exteriorFrame(x,z){
 // The exterior latitude convention intentionally reverses flat z (south).
 // east × outward = south; no negative-scale/mirrored object transform.
 assert(F(x)&&F(z)&&Math.abs(x)<R.extent&&Math.abs(z)<R.extent,'Exterior pole/seam outside supported chart');
 const lon=x/R.extent*Math.PI,lat=-z/R.extent*Math.PI/2,cl=Math.cos(lat),sl=Math.sin(lat),so=Math.sin(lon),co=Math.cos(lon);
 const outward=[so*cl,sl,co*cl],east=[co,0,-so],south=[so*sl,-cl,co*sl];
 assert(Math.abs(dot(cross(east,outward),south)-1)<1e-12,'Exterior basis not right handed');
 return {lon,lat,outward,east,south,determinant:dot(cross(east,outward),south)};
}
export function exteriorInverse(p){
 assert(Array.isArray(p)&&p.length===3&&p.every(F)&&len(p)>1e-9,'Invalid exterior direction');const q=unit(p);
 const lon=Math.atan2(q[0],q[2]),lat=Math.asin(Math.max(-1,Math.min(1,q[1])));
 assert(Math.abs(lon)<Math.PI-1e-9&&Math.abs(lat)<Math.PI/2-1e-9,'Exterior seam/pole inverse unsupported');
 return {x:lon*R.extent/Math.PI,z:-lat*2*R.extent/Math.PI,height:(len(p)-R.radius)/R.heightScale};
}
export function exteriorSurfacePoint(x,z,height){
 assert(F(height)&&R.radius+R.heightScale*height>1,'Invalid exterior height');
 return mul(exteriorFrame(x,z).outward,R.radius+R.heightScale*height);
}
function support(t,x,z,height){
 try{const s=t.supportAt(x,z),h=t.heightAt(x,z),g=typeof t.guardAt==='function'?t.guardAt(x,z):null;
 return F(s)&&s>R.supportFloor&&F(h)&&F(height)&&h>t.waterLevel+R.dryMargin&&height>t.waterLevel+R.dryMargin&&(g===null||g===0);
 }catch{return false}
}
// Conservative admission of existing flat triangles only. No invented land:
// all source vertices and edge midpoints/centroid must be supported, no seam,
// no huge bridging edge. This is a display witness, not a collision certificate.
export function projectExteriorTerrain({positions,indices,colors=null,terrain}={}){
 assert((Array.isArray(positions)||ArrayBuffer.isView(positions))&&positions.length%3===0&&(Array.isArray(indices)||ArrayBuffer.isView(indices))&&indices.length%3===0&&(!colors||colors.length===positions.length)&&terrain&&typeof terrain.supportAt==='function'&&typeof terrain.heightAt==='function'&&F(terrain.waterLevel),'Invalid exterior source terrain');
 assert(positions.length<=3*100000&&indices.length<=600000,'Exterior terrain cap');
 const out=[],outColor=[],outIndex=[],normals=[],sourceVertexIndices=[],sourceTriangleIndices=[],held=[],bySource=new Map();
 const vert=i=>[positions[3*i],positions[3*i+1],positions[3*i+2]];
 function admitVertex(i,p){if(bySource.has(i))return bySource.get(i);const j=out.length/3;bySource.set(i,j);sourceVertexIndices.push(i);out.push(...p);normals.push([0,0,0]);if(colors){const c=vertColor(i);outColor.push(...c);}return j}
 const vertColor=i=>[colors[3*i],colors[3*i+1],colors[3*i+2]];
 for(let t=0;t<indices.length;t+=3){
  const ids=[indices[t],indices[t+1],indices[t+2]];
  assert(ids.every(i=>Number.isSafeInteger(i)&&i>=0&&i<positions.length/3),'Invalid terrain index');
  const v=ids.map(vert);assert(v.every(p=>p.every(F))&&(!colors||ids.every(i=>vertColor(i).every(F))),'Nonfinite terrain source');
  if(new Set(ids).size!==3||v.some(p=>Math.abs(p[0])>=R.extent||Math.abs(p[2])>=R.extent)||[0,1,2].some(i=>Math.hypot(v[i][0]-v[(i+1)%3][0],v[i][2]-v[(i+1)%3][2])>R.maxEdge)){held.push({triangle:t/3,reason:'chart-edge-or-degenerate'});continue;}
  const probes=[...v,...[0,1,2].map(i=>mul(add(v[i],v[(i+1)%3]),.5)),mul(add(add(v[0],v[1]),v[2]),1/3)];
  if(!probes.every(p=>support(terrain,p[0],p[2],p[1]))){held.push({triangle:t/3,reason:'unsupported-source-footprint'});continue;}
  const p=v.map(q=>exteriorSurfacePoint(q[0],q[2],q[1])),face=cross(sub(p[1],p[0]),sub(p[2],p[0])),radial=add(add(p[0],p[1]),p[2]),sign=dot(face,radial);
  if(len(face)<1e-9||Math.abs(sign)<1e-9){held.push({triangle:t/3,reason:'degenerate-exterior-face'});continue;}
  const n=sign<0?mul(face,-1):face;
  if(p.some(v=>dot(n,v)<=1e-9)){held.push({triangle:t/3,reason:'backfolded-exterior-face'});continue;}
  const j=ids.map((id,i)=>admitVertex(id,p[i]));if(sign<0){[j[1],j[2]]=[j[2],j[1]];}
  outIndex.push(...j);sourceTriangleIndices.push(t/3);for(const k of j)normals[k]=add(normals[k],n);
 }
 const flatNormals=normals.flatMap((n,i)=>{const v=unit(n),p=out.slice(3*i,3*i+3);assert(dot(v,p)>0,'Non-outward accumulated normal');return v;});
 return {version:EXTERIOR_PROJECTION_VERSION,projectionOnly:true,positions:new Float64Array(out),normals:new Float64Array(flatNormals),indices:new Uint32Array(outIndex),colors:colors?new Float64Array(outColor):null,sourceVertexIndices,sourceTriangleIndices,held,walkable:false};
}
// Same native ID and unmodified numerical coordinates. Source world hash is
// an opaque caller-provided binding to committed D, not authenticated here.
// Sky positions are illustrative exterior displacement, not acoustic depth.
export function projectExteriorNodes({world,worldHash,terrain,flatPositions=new Map()}={}){
 assert(world&&Array.isArray(world.nodes)&&world.nodes.length<=10000&&typeof worldHash==='string'&&hash.test(worldHash)&&terrain&&typeof terrain.heightAt==='function'&&typeof terrain.supportAt==='function'&&F(terrain.waterLevel)&&typeof flatPositions.get==='function','Invalid committed D exterior source');
 const seen=new Set(),nodes=[],held=[];
 for(const n of world.nodes){
  assert(typeof n.id==='string'&&n.id.length>0&&!seen.has(n.id),'Duplicate or invalid D point ID');seen.add(n.id);
  if(n.valid!==true||n.notComparable||n.visualUnsupported||n.numericOnly||!point(n)||!['ground','horizon','sky'].includes(n.zone)){held.push({id:n.id,reason:'unsupported-point'});continue;}
  if(Math.abs(n.x)>=R.extent||Math.abs(n.z)>=R.extent){held.push({id:n.id,reason:'chart-edge'});continue;}
  const f=exteriorFrame(n.x,n.z),flatY=n.zone==='sky'?n.y:terrain.heightAt(n.x,n.z);
  if(!F(flatY)||(n.zone!=='sky'&&!support(terrain,n.x,n.z,flatY))){held.push({id:n.id,reason:'unsupported-footprint'});continue;}
  const radius=n.zone==='sky'?R.radius+7+(n.y-3)*1.24:R.radius+flatY*R.heightScale;
  if(!F(radius)||radius<=1){held.push({id:n.id,reason:'unsupported-radius'});continue;}
  const base=mul(f.outward,radius),a=flatPositions.get(n.id);
  if(a!==undefined&&!point(a)){held.push({id:n.id,reason:'invalid-source-anchor'});continue;}
  const pos=a?add(base,add(mul(f.east,(a.x-n.x)*R.objectScale),add(mul(f.outward,(a.y-flatY)*R.objectScale),mul(f.south,(a.z-n.z)*R.objectScale)))):base;
  nodes.push({id:n.id,sourceCoordinates:[n.x,n.y,n.z],sourceBase:[n.x,flatY,n.z],base,position:pos,anchorKind:a?'transformed-existing-anchor':'base-only-no-object-anchor',basis:[f.east,f.outward,f.south],determinant:f.determinant,objectScale:R.objectScale,sourceZone:n.zone});
 }
 return {version:EXTERIOR_PROJECTION_VERSION,projectionOnly:true,sourceWorldHash:worldHash,nodes,held,walkable:false,measurementChanged:false};
}
