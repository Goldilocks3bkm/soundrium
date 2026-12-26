// R2c: presentation-only draped rims and shelves, on the actual combined
// terrain. Old X5/R1/R2a remain byte-for-byte separate.
import {X5_REGION_VERSION,X5_REGION_RULES,DETAIL_CLOSURE_VERSION,rimCycleWitness,rimFloodFill,shelfGeometryPredicate} from './m7-x5-region-plan.mjs';
import {sheetCenterline,certifyM7LocalFootprint,certifyM7Sphere,auditM7SheetContacts,M7_SHEETS_RULES} from './m7-terrain-sheets-plan.mjs';
import {measureR2ProjectedFloor} from './m7r2-floor.mjs';
import {surfacePoint} from './worldrium.mjs';
export const M7_R2C_DRAPE_VERSION='soundrium.m7-r2c-draped-region.v1';
export const M7_R2C_DRAPE_RULES=Object.freeze({bottomEmbed:.025,topShelfMin:.045,roundingGuard:4e-6,sphereMargin:1e-6,maxDepth:1,horizontalTolerance:1e-6});
const R=X5_REGION_RULES,K=M7_SHEETS_RULES,D=M7_R2C_DRAPE_RULES,finite=Number.isFinite;
const fail=(owner,w,structure,reason,extra={})=>({valid:false,reason,ownerId:owner?.id??null,windowId:w?.windowId??null,structure,version:M7_R2C_DRAPE_VERSION,...extra});
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pt=(x,y,z)=>[Math.fround(x),Math.fround(y),Math.fround(z)];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,k)=>a.map(x=>x*k),norm=a=>Math.hypot(...a),unit=a=>mul(a,1/norm(a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const area=p=>p.slice(1,-1).reduce((s,v,i)=>s+norm(cross(sub(v,p[0]),sub(p[i+2],p[0])))/2,0);
const orient=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
const box=v=>[Math.min(...v.map(p=>p[0])),Math.max(...v.map(p=>p[0])),Math.min(...v.map(p=>p[2])),Math.max(...v.map(p=>p[2]))];
const range=v=>Math.max(...v)-Math.min(...v);
const map=v=>surfacePoint(v[0],v[2],v[1]).toArray().map(Math.fround);
function readGround(terrain){
 const td=terrain?.userData,g=td?.terrainComposition?.grid,geo=td?.supportedGroundMesh?.geometry,p=geo?.attributes?.position,idx=geo?.index,H=td?.terrainComposition?.meshHeights;
 if(g?.side!==101||g?.extent!==43||Math.abs(g.delta-.86)>1e-12||p?.count!==10201||idx?.count!==60000||H?.length!==10201||!finite(td.waterLevel)||typeof td.supportAt!=='function')return null;
 const vs=[];for(let j=0;j<101;j++)for(let i=0;i<101;i++){const k=j*101+i,v=[p.getX(k),p.getY(k),p.getZ(k)];if(!v.every(finite)||v[0]!==Math.fround(-43+i*.86)||v[2]!==Math.fround(-43+j*.86)||v[1]!==Math.fround(H[k])||34-.8*Math.max(td.waterLevel,v[1])<=1)return null;vs.push(v);}
 const cells=[];for(let j=0,l=0;j<100;j++)for(let i=0;i<100;i++){const a=j*101+i,b=a+1,c=a+101,d=c+1;for(const ks of [[a,c,b],[b,c,d]]){for(const k of ks)if(idx.getX(l++)!==k)return null;cells.push(ks);}}
 return {vs,cells,td};
}
function localGround(g,b){
 const [x0,x1,z0,z1]=b;if(x0< -43||x1>43||z0< -43||z1>43)return [];
 const ix=x=>Math.floor((x+43)/.86),out=[];
 for(let j=Math.max(0,ix(z0)-1);j<=Math.min(99,ix(z1)+1);j++)for(let i=Math.max(0,ix(x0)-1);i<=Math.min(99,ix(x1)+1);i++){
  const a=j*101+i,b=a+1,c=a+101,d=c+1;for(const ks of [[a,c,b],[b,c,d]])out.push(ks.map(k=>g.vs[k]));
 }return out;
}
function heightAt(tris,p){
 for(const t of tris){const d=orient(t[0],t[1],t[2]),a=orient(t[1],t[2],p)/d,b=orient(t[2],t[0],p)/d,c=1-a-b;
  if(Math.min(a,b,c)>=-1e-9){const h=a*t[0][1]+b*t[1][1]+c*t[2][1];return h;}
 }return null;
}
function meshBuilder(){
 const v=[],indices=[],faceKinds=[];
 return {vertices:v,indices,faceKinds,add:p=>{v.push(p);return v.length-1},
 tri(a,b,c,k){indices.push(a,b,c);faceKinds.push(k)},quad(a,b,c,d,k){this.tri(a,b,c,k);this.tri(a,c,d,k);}};
}
function connect(mesh,stations,closed){
 const n=closed?stations:stations-1,quads=[];
 for(let i=0;i<n;i++){const a=i*4,b=((i+1)%stations)*4;for(let j=0;j<4;j++)mesh.quad(a+j,a+(j+1)%4,b+(j+1)%4,b+j,['panel-edge','panel-top','panel-edge','panel-bottom'][j]);quads.push([a+1,b+1,b+2,a+2]);}
 if(!closed){mesh.quad(3,2,1,0,'cap');const b=(stations-1)*4;mesh.quad(b,b+1,b+2,b+3,'cap');}
 return quads;
}
function faceList(mesh,kind,verts=mesh.vertices){return mesh.faceKinds.flatMap((k,i)=>k===kind?[mesh.indices.slice(i*3,i*3+3).map(j=>verts[j])]:[]);}
function clip(poly,f){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],d=f(a),e=f(b);if(d>=0)out.push(a);if((d>=0)!==(e>=0))out.push(add(a,mul(sub(b,a),d/(d-e))));}return out;}
function facet(t){
 let n=cross(sub(t[1],t[0]),sub(t[2],t[0]));if(!(norm(n)>1e-8))return null;n=unit(n);let c=dot(n,t[0]);if(c<0){n=mul(n,-1);c=-c;}if(c<=1e-8)return null;
 const cone=[];for(let i=0;i<3;i++){let q=cross(t[i],t[(i+1)%3]);if(!(norm(q)>1e-8))return null;q=unit(q);const sign=dot(q,t[(i+2)%3]);if(Math.abs(sign)<1e-8)return null;cone.push(mul(q,Math.sign(sign)));}
 return {n,c,cone};
}
function sphereCandidates(g,faces,mode){
 const points=faces.flat(),center=unit(points.reduce((s,p)=>add(s,unit(p)),[0,0,0])),cosMin=Math.min(...points.map(p=>dot(center,unit(p))));
 if(!finite(cosMin)||cosMin<=0)return null;
 // Angular cap grows by more than the complete grid diagonal. No relevant
 // terrain face may be discarded by this broadphase.
 const threshold=Math.cos(Math.acos(Math.min(1,cosMin))+.096);
 const dirs=g.sphereDirs??(g.sphereDirs=g.vs.map(p=>unit(map([p[0],Math.max(g.td.waterLevel,p[1]),p[2]])))),candidates=[];
 for(const ids of g.cells){if(!ids.some(k=>dot(center,dirs[k])>=threshold))continue;const t=ids.map(k=>g.vs[k]);let faces=[];
  if(mode==='gpu'){
   if(!t.some(v=>g.td.supportAt(v[0],v[2])>.006&&v[1]>g.td.waterLevel+.02))continue;
   faces=[t.map(v=>map([v[0],Math.max(g.td.waterLevel,v[1]),v[2]]))];
  }else{
   const values=t.map(v=>Math.min(g.td.supportAt(v[0],v[2])-.008,(v[1]-g.td.waterLevel-.022)*.35)),p=[];
   for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3],d=values[k],e=values[(k+1)%3];if(d>=0)p.push(a);if((d>=0)!==(e>=0))p.push(add(a,mul(sub(b,a),d/(d-e))));}
   if(p.length<3)continue;const q=p.map(v=>surfacePoint(v[0],v[2],v[1]).toArray());
   faces=q.length===3?[q]:mode==='cpu-alt'?[[q[1],q[2],q[3]],[q[1],q[3],q[0]]]:[[q[0],q[1],q[2]],[q[0],q[2],q[3]]];
  }
  for(const f of faces){const p=facet(f);if(p)candidates.push(p);}
 }return candidates;
}
/** Actual terrain chord plane sign at ALL intersected projected face points.
 * Positive -> above (closer to globe center), negative -> embedded. Radial
 * clearance magnitude is bounded below by plane gap in either direction. */
function sphereMargins(faces,candidates){
 if(!candidates?.length)return null;let lo=Infinity,hi=-Infinity;
 for(const f of faces){let coverage=0;const A=area(f);for(const {n,c,cone} of candidates){let p=f;for(const q of cone){p=clip(p,v=>dot(q,v));if(!p.length)break;}
   if(!p.length)continue;coverage+=area(p);for(const v of p){const d=c-dot(n,v);if(!finite(d)||dot(n,v)<=0)return null;lo=Math.min(lo,d);hi=Math.max(hi,d);}
  }
  if(Math.abs(coverage-A)>Math.max(1e-8,A*1e-6))return null;
 }return finite(lo)&&finite(hi)?{min:lo,max:hi}:null;
}
function clearAndEmbed(mesh,ground,tris,topMin){
 const top=measureR2ProjectedFloor(faceList(mesh,'panel-top'),tris),bottom=measureR2ProjectedFloor(faceList(mesh,'panel-bottom'),tris);
 if(!top.valid||!bottom.valid)return null;
 const lift=Math.max(0,topMin-top.min)+D.roundingGuard,embed=Math.max(0,bottom.max+D.bottomEmbed)+D.roundingGuard;
 mesh.vertices.forEach((p,i)=>p[1]=Math.fround(p[1]+(i%4===1||i%4===2?lift:-embed)));
 const t=measureR2ProjectedFloor(faceList(mesh,'panel-top'),tris),b=measureR2ProjectedFloor(faceList(mesh,'panel-bottom'),tris);
 if(!t.valid||!b.valid||t.min<topMin-1e-8||b.max> -D.bottomEmbed+1e-8)return null;
 return {lift,embed,top:t,bottom:b,topMin};
}
function finalize(mesh,ground,owner,w,terrain,structure,clearance,geometry,classification){
 const v=mesh.vertices,idx=mesh.indices,support=certifyM7LocalFootprint(owner,terrain,v);
 if(!support.valid)return {...support,windowId:w.windowId,structure,version:M7_R2C_DRAPE_VERSION};
 const heights=v.map(p=>p[1]),depth=-clearance.bottom.min;
 if(idx.length/3>(structure==='rim'?R.rimMaxTriangles:R.shelfMaxTriangles)||range(heights)>K.maxHeightRise||depth>D.maxDepth)
  return fail(owner,w,structure,'drape-height-or-depth-budget',{depth,clearance});
 const sphereVertices=v.map(map),sphere=certifyM7Sphere(sphereVertices,support.q);
 if(!sphere.valid)return {...sphere,ownerId:owner.id,windowId:w.windowId,structure,version:M7_R2C_DRAPE_VERSION};
 const top=faceList(mesh,'panel-top',sphereVertices),bottom=faceList(mesh,'panel-bottom',sphereVertices),margins=[];
 for(const mode of ['gpu','cpu','cpu-alt']){
  const candidates=sphereCandidates(ground,[...top,...bottom],mode),t=sphereMargins(top,candidates),b=sphereMargins(bottom,candidates);
  if(!t||!b)return fail(owner,w,structure,'drape-sphere-coverage-unproved',{mode});
  if(!(t.min>D.sphereMargin&&b.max< -D.sphereMargin))return fail(owner,w,structure,'drape-sphere-contact-unproved',{mode,top:t,bottom:b});
  margins.push({mode,topMin:t.min,bottomMax:b.max});
 }
 const solidEnds=[idx.length],flatContacts=auditM7SheetContacts(v,idx,solidEnds),sphereContacts=auditM7SheetContacts(sphereVertices,idx,solidEnds);
 if(!flatContacts.valid||!sphereContacts.valid)return fail(owner,w,structure,'drape-solid-contact-unproved',{flatContacts,sphereContacts});
 const c=w.x3;
 return {valid:true,reason:null,version:M7_R2C_DRAPE_VERSION,structure,geometryKind:classification,ownerId:owner.id,windowId:w.windowId,key:[owner.id,w.windowId,M7_R2C_DRAPE_VERSION,structure].join('|'),source:c.source,
 vertices:v,sphereVertices,indices:idx,faceKinds:mesh.faceKinds,solidEnds,colors:{...c.color,s:c.longColor?.saturation??c.color.s,conditional:c.longColor??null,surface:c.surface??null},support,sphere,flatContacts,sphereContacts,viewLayer:'abstract',evidenceLayer:'acoustic-evidence',selectable:false,walkable:false,
 clearance:{...clearance,sphereMargins:margins,depth},geometry,stats:{triangles:idx.length/3}};
}
function regionInput(owner,w,terrain,structure){
 if(w?.version!==X5_REGION_VERSION||!owner?.id||w.ownerId!==owner.id||!w.x3?.color)return fail(owner,w,structure,'drape-foreign-owner-or-witness');
 const ground=readGround(terrain);return ground?{valid:true,ground}:fail(owner,w,structure,'drape-ground-unavailable');
}
export function planM7R2CRim(owner,w,terrain,lens='detail'){
 const input=regionInput(owner,w,terrain,'rim');if(!input.valid)return input;const {ground}=input;
 const c=w.closure?.closure;if(!w.closure?.valid||w.closure.version!==DETAIL_CLOSURE_VERSION||!finite(c)||c<0||c>1)return fail(owner,w,'rim','closure-undefined');
 const closed=c>=R.closureEnd,raw=2*Math.PI*smooth((c-R.closureStart)/(R.closureEnd-R.closureStart)),phi=closed?2*Math.PI:Math.min(raw,2*Math.PI-R.minOpenGapRadians);
 if(c<=R.closureStart||phi<=0)return fail(owner,w,'rim','closure-below-rim-birth');
 const stations=closed?R.arcSegments:R.arcSegments+1,center=[owner.x,owner.z+R.rimOffsetZ],points=[];
 for(let i=0;i<stations;i++){const a=phi*i/R.arcSegments;for(const r of [R.rimOuter,R.rimInner])points.push(pt(center[0]+r*Math.cos(a),0,center[1]+r*Math.sin(a)));}
 const tris=localGround(ground,box(points)),mesh=meshBuilder();
 for(let i=0;i<stations;i++){const o=points[i*2],v=points[i*2+1],a=heightAt(tris,o),b=heightAt(tris,v);if(!finite(a)||!finite(b))return fail(owner,w,'rim','drape-ground-unavailable');for(const p of [pt(o[0],a-D.bottomEmbed,o[2]),pt(o[0],a+R.rimRise,o[2]),pt(v[0],b+R.rimRise,v[2]),pt(v[0],b-D.bottomEmbed,v[2])])mesh.add(p);}
 const quads=connect(mesh,stations,closed),clearance=clearAndEmbed(mesh,ground,tris,R.floorBelowRim);
 if(!clearance)return fail(owner,w,'rim','drape-flat-clearance-unproved');
 const cycle=rimCycleWitness(mesh.vertices,quads),flood=R.floodResolutions.map(n=>rimFloodFill(mesh.vertices,quads,center,n));
 if(cycle.closed!==closed||closed&&!flood.every(f=>f&&f.leak===false&&f.interiorArea>0))return fail(owner,w,'rim','drape-rim-cycle-unproved');
 const tops=mesh.vertices.filter((_,i)=>i%4===1||i%4===2),horizontal=range(tops.map(p=>p[1]))<=D.horizontalTolerance;
 // For a genuine horizontal enclosed rim, test *all* terrain beneath the
 // filled inner polygon against the lowest actual rim-top height.
 const minTop=Math.min(...tops.map(p=>p[1])),inner=Array.from({length:stations},(_,i)=>mesh.vertices[4*i+2]),centerTop=[Math.fround(center[0]),minTop,Math.fround(center[1])];
 const inside=closed?measureR2ProjectedFloor(inner.map((p,i)=>[centerTop,[p[0],minTop,p[2]],[inner[(i+1)%stations][0],minTop,inner[(i+1)%stations][2]]]),tris):null;
 const basin=closed&&horizontal&&inside?.valid&&inside.min>=R.floorBelowRim;
 const geometryKind=basin?'basin':closed?'draped-rim':'open-rim';
 const geometry={closed,horizontal,spanRadians:phi,stations,endGap:closed?0:Math.hypot(tops[0][0]-tops.at(-2)[0],tops[0][2]-tops.at(-2)[2]),quads,center,actualFloorMax:inside?.groundMax??null,interiorMargin:inside?.min??null,topRange:range(tops.map(p=>p[1])),cycle,flood,waterSurface:false,basin};
 return {...finalize(mesh,ground,owner,w,terrain,'rim',clearance,geometry,geometryKind),closure:w.closure};
}
export function planM7R2CShelf(owner,w,terrain,lens='detail'){
 const input=regionInput(owner,w,terrain,'shelf');if(!input.valid)return input;const {ground}=input;
 const spread=w.shape?.temporalSpread;if(!w.shape?.valid||!finite(spread)||spread<0||spread>.5)return fail(owner,w,'shelf','five-second-temporal-spread-undefined');
 const m=sheetCenterline(w.x3?.motion);if(!m)return fail(owner,w,'shelf','x3-height-witness-undefined');
 const q=smooth((spread-R.spreadLo)/(R.spreadHi-R.spreadLo)),peak=Math.min(R.shelfRiseMax,R.shelfRiseBase+R.shelfRiseFactor*m.height),p=R.shelfStations,z=owner.z+R.shelfOffsetZ,half=R.shelfWidth/2,mesh=meshBuilder();
 const ends=[pt(owner.x+p[0],0,z-half),pt(owner.x+p.at(-1),0,z+half)],tris=localGround(ground,box(ends)),heights=[];
 for(let i=0;i<p.length;i++){
  const x=Math.fround(owner.x+p[i]),a=pt(x,0,z-half),b=pt(x,0,z+half),A=heightAt(tris,a),B=heightAt(tris,b),relief=R.shelfLift+peak*((1-q)*R.shelfProfile[i]+q*Math.sin(Math.PI*(p[i]-p[0])/(p.at(-1)-p[0])));
  if(!finite(A)||!finite(B))return fail(owner,w,'shelf','drape-ground-unavailable');heights.push(A,B);
  for(const v of [pt(x,A-D.bottomEmbed,a[2]),pt(x,A+relief,a[2]),pt(x,B+relief,b[2]),pt(x,B-D.bottomEmbed,b[2])])mesh.add(v);
 }
 connect(mesh,p.length,false);const clearance=clearAndEmbed(mesh,ground,tris,D.topShelfMin);
 if(!clearance)return fail(owner,w,'shelf','drape-flat-clearance-unproved');
 // Real top rail and independent relative-relief rail predicates. Only a
 // flat crossbar with measured horizontal plateaus can count as old shelf;
 // otherwise report distinct draped structure, never double-count labels.
 const v=mesh.vertices,other=v.map((a,i)=>i%4===1?v[i+1]:a),relative=v.map((a,i)=>[a[0],a[1]-heights[Math.floor(i/4)*2+(i%4>=2?1:0)],a[2]]),p1=shelfGeometryPredicate(v),p2=shelfGeometryPredicate(other),r1=shelfGeometryPredicate(relative),r2=shelfGeometryPredicate(relative.map((a,i)=>i%4===1?relative[i+1]:a));
 if(!p1||!p2||!r1||!r2)return fail(owner,w,'shelf','drape-shelf-profile-unproved');
 const crossFlat=v.every((a,i)=>i%4!==1||Math.abs(a[1]-v[i+1][1])<=D.horizontalTolerance),shelf=crossFlat&&p1.shelf&&p2.shelf,dune=crossFlat&&p1.dune&&p2.dune,geometryKind=shelf?'shelf':dune?'dune':r1.shelf&&r2.shelf?'draped-shelf':r1.dune&&r2.dune?'draped-dune':'draped-bank';
 const geometry={transition:q,peak,topMargin:clearance.top.min,predicate:p1,farPredicate:p2,relativePredicate:r1,farRelativePredicate:r2,crossFlat,groundRange:range(heights)};
 return {...finalize(mesh,ground,owner,w,terrain,'shelf',clearance,geometry,geometryKind),shape:w.shape};
}
