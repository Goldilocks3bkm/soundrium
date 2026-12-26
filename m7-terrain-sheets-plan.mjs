// M7 X3: detached, presentation-only local geometry. No measurement or graph writes.
import {deriveFiveSecondMotion,validateSupportedSecond,ADJACENT_DETAIL_VERSION} from './m7-motion-covariance.mjs';
import {MACRO_VERSION} from './macro-observer.mjs';
import {visualRecipe} from './scene-intent.mjs';
import {ownerTerrainSampler} from './terrain-mosaic.mjs';
import {surfacePoint} from './worldrium.mjs';
export const M7_X3_APPEARANCE='soundrium.world-recipe.m7-x3-folded-terrain';
export const M7_SHEETS_VERSION='soundrium.terrain-sheets.v0';
export const M7_SHEETS_RULES=Object.freeze({length:.94,width:.48,thickness:.08,collarMax:.20,collarShoulder:.06,links:4,maxTriangles:96,maxHorizontalRadius:2.15,minKernelRadius:5.8*.73*.67*.8,maxHeightRise:4.35,minRadius:12,maxRadius:34.1,supportFloor:.008,dryMargin:.02,qPadding:.12,guardTolerance:0,nearClearance:.45,baseLength:.18,baseLift:.045,geometryEpsilon:1e-7});
const R=M7_SHEETS_RULES,finite=Number.isFinite,int=Number.isSafeInteger,str=v=>typeof v==='string'&&!!v;
const sum=a=>a.reduce((x,y)=>x+y,0),clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),unit=v=>finite(v)&&v>=0&&v<=1+1e-9;
const compareId=(a,b)=>a<b?-1:a>b?1:0;
const pdf=a=>Array.isArray(a)&&a.length===32&&a.every(v=>finite(v)&&v>=0)&&Math.abs(sum(a)-1)<1e-6;
const identity=s=>[s.sourceHash,s.domain,s.sourceRate,s.startFrame,s.endFrame,s.scaleSeconds,s.numericOnly];
const supportEq=(a,b)=>a&&b&&JSON.stringify(identity(a))===JSON.stringify(identity(b))&&Array.isArray(a.memberIds)&&Array.isArray(b.memberIds)&&a.memberIds.length===b.memberIds.length&&a.memberIds.every((id,i)=>id===b.memberIds[i]);
const invalid=(reason,ownerId=null,windowId=null)=>({valid:false,reason,ownerId,windowId});
function windowRows(w,rows,duplicates){
 const s=w?.support,k=w?.scaleSeconds;
 if(![5,30].includes(k)||!str(w.id)||!s||s.scaleSeconds!==k||s.sourceHash!==w.sourceHash||s.sourceMetadataMismatch||s.startFrame!==w.startFrame||s.endFrame!==w.endFrame||s.numericOnly!==w.numericOnly||!int(s.sourceRate)||s.sourceRate<=0||!int(w.startFrame)||w.startFrame<0||w.startFrame%(k*s.sourceRate)!==0||w.endFrame-w.startFrame!==k*s.sourceRate||!Array.isArray(s.memberIds)||s.memberIds.length!==k||new Set(s.memberIds).size!==k)return null;
 const list=s.memberIds.map(id=>duplicates.has(id)?null:rows.get(id));
 if(list.some((f,i)=>!f||f.sourceHash!==w.sourceHash||f.comparisonDomain!==s.domain||!!f.numericOnly!==w.numericOnly||f.startFrame!==w.startFrame+i*s.sourceRate||f.endFrame!==f.startFrame+s.sourceRate||f.partial||f.missing||f.gapWithin||f.deviceMuted||i>0&&(f.gapBefore||list[i-1]?.gapAfter)))return null;
 return list;
}
function colorWitness(w){
 const c=w?.texture?.conditional;
 if(c?.version!==MACRO_VERSION||c.type!=='texture-conditional'||c.valid!==true||!supportEq(w.support,c.support)||c.unknownSeconds!==0||!int(c.nonzeroSeconds)||c.nonzeroSeconds<=0||c.nonzeroSeconds+c.zeroBandSeconds!==30||!pdf(c.detail))return null;
 const entropy=clamp(-sum(c.detail.filter(v=>v>0).map(v=>v*Math.log(v)))/Math.log(32));
 return {value:entropy,saturation:.30+.35*(1-entropy),windowId:w.id};
}
function roughnessWitness(w){
 const m=w?.motion,v=m?.within;
 if(m?.version!==MACRO_VERSION||m.type!=='motion'||!supportEq(m.support,w.support)||v?.valid!==true||v.complete!==true||v.unknownSeconds!==0||v.validPairs!==v.expectedPairs||!unit(v.meanTV))return null;
 return {value:v.meanTV,contrast:.12*v.meanTV,windowId:w.id};
}
/** New visible-window witnesses, original row identity and chronology checked.
 * Full source hidden by user => no owner; no geometry can bridge different
 * locations merely because they have adjacent times. */
export function compileM7SheetWitnesses(world,ledger,{allFragments=world?.nodes??[]}={}){
 const result={version:M7_SHEETS_VERSION,witnesses:[],rejected:[]};
 if(!world?.m7ShapeVersion||ledger?.version!==MACRO_VERSION)return result;
 const rows=new Map(),duplicates=new Set();for(const f of allFragments){if(rows.has(f.id))duplicates.add(f.id);else rows.set(f.id,f)}
 const visible=new Map((world.nodes??[]).map(n=>[n.id,n])),seen=new Map(),seenIds=new Map();
 const windows=(ledger.windows??[]).slice().sort((a,b)=>compareId(a.id,b.id));
 // Detect conflicting same-scale membership and exact duplicated windows. Never use the last row wins.
 for(const w of windows){if(!windowRows(w,rows,duplicates))continue;seenIds.set(w.id,(seenIds.get(w.id)??0)+1);for(const id of w.support.memberIds){const key=w.scaleSeconds+'|'+id;seen.set(key,(seen.get(key)??0)+1)}}
 const eligible=w=>!!windowRows(w,rows,duplicates)&&seenIds.get(w.id)===1&&w.support.memberIds.every(id=>seen.get(w.scaleSeconds+'|'+id)===1);
 const colorByMember=new Map();
 for(const w of windows)if(w.scaleSeconds===30&&eligible(w)){
  const color=colorWitness(w);if(color)for(const id of w.support.memberIds)colorByMember.set(id,color);
 }
 for(const w of windows){
  if(w.scaleSeconds!==5)continue;
  if(!eligible(w)){result.rejected.push(invalid('incomplete-or-conflicted-window',null,w.id));continue;}
  const members=windowRows(w,rows,duplicates),m=deriveFiveSecondMotion(members);
  if(!m.valid||!m.direction.valid){result.rejected.push(invalid(m.reason??m.direction.reason,null,w.id));continue;}
  if(!members.some(f=>visible.has(f.id)))continue; // visibility of a source is non-evidence
  // Normal app hides all members of a source together. Reject partial view rather than
  // picking a different owner when a member is hidden or foreign.
  if(members.some(f=>!visible.has(f.id))){result.rejected.push(invalid('partially-visible-window',null,w.id));continue;}
  const owner=members.map(f=>visible.get(f.id)).find((n,i)=>n?.valid===true&&!n.notComparable&&!n.visualUnsupported&&['ground','horizon'].includes(n.zone)&&n.sourceHash===members[i].sourceHash&&n.comparisonDomain===members[i].comparisonDomain&&n.startFrame===members[i].startFrame&&n.endFrame===members[i].endFrame&&!!n.numericOnly===!!members[i].numericOnly);
  if(!owner){result.rejected.push(invalid('no-supported-ground-owner',null,w.id));continue;}
  const ownColor=visualRecipe(owner)?.m6?.color;
  if(!ownColor||![ownColor.h,ownColor.s,ownColor.l].every(unit)){result.rejected.push(invalid('owner-color-unavailable',owner.id,w.id));continue;}
  result.witnesses.push({ownerId:owner.id,windowId:w.id,source:{...w.support,memberIds:w.support.memberIds.slice()},motion:m,color:{h:ownColor.h,s:ownColor.s,l:ownColor.l},longColor:colorByMember.get(owner.id)??null,surface:roughnessWitness(w)});
 }
 return result;
}
const rad=deg=>deg*Math.PI/180;
export function sheetCenterline(m){
 if(m?.version!==ADJACENT_DETAIL_VERSION||!m.valid||!m.direction?.valid||m.support?.expectedPairs!==4||!Array.isArray(m.distances)||m.distances.length!==4||!m.distances.every(unit))return null;
 const runs=m.direction.runLengthByStep,signs=m.direction.signByStep;
 if(!Array.isArray(runs)||runs.length!==4||!Array.isArray(signs)||signs.length!==4||!signs.every(v=>[-1,0,1].includes(v)))return null;
 let last=0,k=0;for(let i=0;i<4;i++){k=signs[i]?signs[i]===last?k+1:1:0;if(runs[i]!==k)return null;last=signs[i]}
 if(signs.filter(Boolean).length<2||m.direction.sign!==Math.sign(sum(signs)))return null;
 const direction=m.direction.sign<0?-1:1,angles=runs.map(k=>10+70*k/4),overlaps=m.distances.map(v=>.80-.72*clamp(v));
 const points=[[0,0]];for(const a of angles){const p=points.at(-1);points.push([p[0]+R.length*Math.cos(rad(a)),p[1]+R.length*Math.sin(rad(a))]);}
 const width=points.at(-1)[0],height=points.at(-1)[1];return {direction,angles,overlaps,points,width,height};
}
const bounds=verts=>({minX:Math.min(...verts.map(v=>v[0])),maxX:Math.max(...verts.map(v=>v[0])),minZ:Math.min(...verts.map(v=>v[2])),maxZ:Math.max(...verts.map(v=>v[2]))});
const expand=(q,d)=>({minX:q.minX-d,maxX:q.maxX+d,minZ:q.minZ-d,maxZ:q.maxZ+d});
const corners=q=>[[q.minX,q.minZ],[q.minX,q.maxZ],[q.maxX,q.minZ],[q.maxX,q.maxZ]];
const dot=(a,b)=>sum(a.map((v,i)=>v*b[i]));
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const area=(v,a,b,c)=>.5*Math.hypot(...cross(sub(v[b],v[a]),sub(v[c],v[a])));
const componentVertex=(x,y,z)=>[Math.fround(x),Math.fround(y),Math.fround(z)];
// Fixed numeric tolerance for face contact certificates after Float32 projection.
// Adjacent face pairs must meet only at a shared point/edge; nonadjacent pairs
// need a separating axis. Coplanar face pairs include in-plane edge normals.
const contactEps=1e-6,len=a=>Math.hypot(...a),normal=a=>{const d=len(a);return d>contactEps?a.map(v=>v/d):null;};
const equalPoint=(a,b)=>len(sub(a,b))<=contactEps;
const triEdges=t=>[sub(t[1],t[0]),sub(t[2],t[1]),sub(t[0],t[2])];
function facePairSafe(a,b){
 const shared=a.filter(p=>b.some(q=>equalPoint(p,q)));if(shared.length===3)return false;
 for(let j=0;j<3;j++){const amin=Math.min(...a.map(p=>p[j])),amax=Math.max(...a.map(p=>p[j])),bmin=Math.min(...b.map(p=>p[j])),bmax=Math.max(...b.map(p=>p[j]));if(amax<bmin-contactEps||bmax<amin-contactEps)return true;}
 const ea=triEdges(a),eb=triEdges(b),na=normal(cross(ea[0],ea[1])),nb=normal(cross(eb[0],eb[1]));if(!na||!nb)return false;
 // Two distinct noncoplanar planes containing the same edge intersect along
 // precisely that edge; each triangle is confined to its own plane.
 if(shared.length===2&&len(cross(na,nb))>contactEps)return true;
 const axes=[na,nb,...ea.flatMap(e=>eb.map(f=>cross(e,f))),...ea.map(e=>cross(na,e)),...eb.map(e=>cross(nb,e)),...ea.map(e=>cross(nb,e)),...eb.map(e=>cross(na,e))];
 for(const v of axes){const n=normal(v);if(!n)continue;
  const as=a.map(p=>dot(n,p)),bs=b.map(p=>dot(n,p));
  const al=Math.min(...as),ah=Math.max(...as),bl=Math.min(...bs),bh=Math.max(...bs);
  if(ah<bl-contactEps||bh<al-contactEps)return true;
  if(shared.length){
   // A separating plane touching the shared boundary. At least one triangle
   // must have no other vertices on the plane. Its intersection is then
   // subset of the common vertex/edge (within tolerance).
   for(const [u,vv,upper,lower,ta,tb] of [[as,bs,ah,bl,a,b],[bs,as,bh,al,b,a]]){
    if(Math.abs(upper-lower)>contactEps)continue;
    const t1=ta.filter((p,i)=>Math.abs(u[i]-upper)<=contactEps),t2=tb.filter((p,i)=>Math.abs(vv[i]-lower)<=contactEps);
    if(t1.every(p=>shared.some(q=>equalPoint(p,q)))||t2.every(p=>shared.some(q=>equalPoint(p,q))))return true;
   }
  }
 }
 return false;
}
export function auditM7SheetContacts(vertices,indices,solidEnds){
 if(!Array.isArray(vertices)||!Array.isArray(indices)||!Array.isArray(solidEnds)||solidEnds.at(-1)!==indices.length)return invalid('invalid-contact-input');
 const triangles=[];let begin=0,volumes=[];
 for(const end of solidEnds){
  if(end<=begin||end%3)return invalid('invalid-solid-span');
  const edges=new Map(),origin=vertices[indices[begin]];let volume=0;
  for(let i=begin;i<end;i+=3){
   const ids=indices.slice(i,i+3),t=ids.map(k=>vertices[k]);
   if(t.some(p=>!p||!p.every(finite))||area(vertices,...ids)<=R.geometryEpsilon)return invalid('degenerate-contact-face');
   volume+=dot(sub(t[0],origin),cross(sub(t[1],origin),sub(t[2],origin)))/6;
   for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],key=a<b?a+':'+b:b+':'+a,row=edges.get(key)??{count:0,direction:0};row.count++;row.direction+=a<b?1:-1;edges.set(key,row);}
   triangles.push(t);
  }
  if([...edges.values()].some(e=>e.count!==2||e.direction!==0)||Math.abs(volume)<R.geometryEpsilon)return invalid('open-or-inconsistent-solid-winding');
  volumes.push(volume);begin=end;
 }
 for(let i=0;i<triangles.length;i++)for(let j=i+1;j<triangles.length;j++)if(!facePairSafe(triangles[i],triangles[j]))return {valid:false,reason:'unproved-or-intersecting-sheet-faces',faces:[i,j]};
 return {valid:true,reason:null,faces:triangles.length,volumes};
}

function clipPolygon(poly,axis,bound,lower){
 const out=[],inside=v=>lower?v[axis]>=bound:v[axis]<=bound;
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],ai=inside(a),bi=inside(b);if(ai)out.push(a);
  if(ai!==bi){const t=(bound-a[axis])/(b[axis]-a[axis]);const q=a.map((v,k)=>v+(b[k]-v)*t);q[axis]=bound;out.push(q);}}
 return out;
}
/** Exact affine-grid conservative certificate: clipped-cell triangle vertices
 * give extrema of every flat projected face, not an edge sample or nearest cell.
 * Guard is zero throughout Q iff every clipped vertex has zero guard.
 * Q expanded by a fixed .12 before comparison for radial projection chord bulge. */
export function certifyM7LocalFootprint(owner,terrain,flatVertices,{padding=R.qPadding}={}){
 if(padding!==R.qPadding||!owner||![owner.x,owner.z].every(finite)||Math.abs(owner.x)>35||Math.abs(owner.z)>35||!Array.isArray(flatVertices)||flatVertices.length<3||flatVertices.some(v=>!Array.isArray(v)||v.length!==3||!v.every(finite)))return invalid('invalid-local-geometry-or-owner');
 const q=expand(bounds(flatVertices),padding),td=terrain?.userData,tc=td?.terrainComposition,g=tc?.grid,S=tc?.postGuardSupport,G=tc?.cutMask,H=tc?.meshHeights;
 if(!g||g.side!==101||g.extent!==43||Math.abs(g.delta-.86)>1e-12||S?.length!==10201||G?.length!==10201||H?.length!==10201||typeof td.localFootprintSupportAt!=='function'||!finite(td.waterLevel))return invalid('missing-original-guard-raster');
 if(q.minX<=-43||q.maxX>=43||q.minZ<=-43||q.maxZ>=43)return invalid('outside-map-or-seam');
 const ownerRadius=Math.max(...corners(q).map(([x,z])=>Math.hypot(x-owner.x,z-owner.z)));
 if(ownerRadius>R.maxHorizontalRadius||corners(q).some(([x,z])=>!(td.localFootprintSupportAt(owner.id,x,z)>0)))return invalid('outside-single-owner-certificate',owner.id);
 const i0=Math.max(0,Math.floor((q.minX+g.extent)/g.delta)-1),i1=Math.min(g.side-2,Math.floor((q.maxX+g.extent)/g.delta)+1),j0=Math.max(0,Math.floor((q.minZ+g.extent)/g.delta)-1),j1=Math.min(g.side-2,Math.floor((q.maxZ+g.extent)/g.delta)+1);
 let minSupport=Infinity,minHeight=Infinity,triangles=0,maxGuard=0;
 function gridP(i,j){const k=j*g.side+i;return [-g.extent+i*g.delta,-g.extent+j*g.delta,S[k],G[k],H[k]];}
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
  const a=gridP(i,j),b=gridP(i+1,j),c=gridP(i,j+1),d=gridP(i+1,j+1);
  for(let poly of [[a,c,b],[b,c,d]]){
   if(poly.some(v=>!v.every(finite)))return invalid('nonfinite-original-grid');
   for(const [axis,val,lo] of [[0,q.minX,true],[0,q.maxX,false],[1,q.minZ,true],[1,q.maxZ,false]]){poly=clipPolygon(poly,axis,val,lo);if(!poly.length)break;}
   if(!poly.length)continue;triangles++;
   for(const p of poly){minSupport=Math.min(minSupport,p[2]);maxGuard=Math.max(maxGuard,p[3]);minHeight=Math.min(minHeight,p[4]);}
  }
 }
 if(!triangles||!(minSupport>R.supportFloor)||maxGuard>R.guardTolerance||!(minHeight>td.waterLevel+R.dryMargin))return {valid:false,reason:'guard-dry-support-certificate-failed',ownerId:owner.id,q,ownerRadius,minSupport,maxGuard,minHeight,triangles};
 return {valid:true,reason:null,ownerId:owner.id,q,ownerRadius,minSupport,maxGuard,minHeight,triangles,kernelCoreLowerBound:(1-(ownerRadius/R.minKernelRadius)**2)**3.13};
}
/** Projected linear chord interior lies in Q's longitude+latitude wedge.
 * Radius is bounded by a linear dot floor using full center radial, not
 * a horizontal longitude projection which would reject all high latitudes. */
export function certifyM7Sphere(vertices,q){
 const lonL=q.minX/43*Math.PI,lonU=q.maxX/43*Math.PI,latL=q.minZ/86*Math.PI,latU=q.maxZ/86*Math.PI,l0=(lonL+lonU)/2,lat0=(latL+latU)/2;
 if(!(lonL> -Math.PI&&lonU<Math.PI&&lonU-lonL<Math.PI&&latL> -Math.PI/2&&latU<Math.PI/2))return invalid('sphere-seam-or-pole');
 const center=[Math.sin(l0)*Math.cos(lat0),Math.sin(lat0),Math.cos(l0)*Math.cos(lat0)];
 let minRadial=Infinity,maxR=0;
 for(const v of vertices){
  if(!Array.isArray(v)||v.length!==3||!v.every(finite))return invalid('nonfinite-sphere-vertex');
  const [x,y,z]=v,d=x*Math.sin(l0)+z*Math.cos(l0),rho=Math.hypot(x,z),R0=dot(v,center),r=Math.hypot(...v);
  if(!(d>0)||x*Math.cos(lonL)-z*Math.sin(lonL)<0||z*Math.sin(lonU)-x*Math.cos(lonU)<0)return invalid('sphere-longitude-certificate-failed');
  const low=Math.tan(latL)*(latL>=0?rho:d),high=Math.tan(latU)*(latU<=0?rho:d);
  if(y<low||y>high)return invalid('sphere-latitude-certificate-failed');
  minRadial=Math.min(minRadial,R0);maxR=Math.max(maxR,r);
 }
 return minRadial<R.minRadius||maxR>R.maxRadius?invalid('sphere-radius-budget'):({valid:true,reason:null,minRadial,maxR});
}
function qHeight(sampler,q){
 // AABB sample grid corners deliberately use a conservative maximum of owner-only
 // piecewise-linear surfaces; root y remains immutable if unrelated sound is added.
 const g=sampler.grid,i0=Math.max(0,Math.floor((q.minX+g.extent)/g.delta)),i1=Math.min(g.side-1,Math.ceil((q.maxX+g.extent)/g.delta)),j0=Math.max(0,Math.floor((q.minZ+g.extent)/g.delta)),j1=Math.min(g.side-1,Math.ceil((q.maxZ+g.extent)/g.delta));
 let h=-Infinity;for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)h=Math.max(h,sampler.rawVertexHeight(i,j));
 return h;
}
/** One manifold folded ribbon: 11 rings ×4 vertices; unified joint cross
 * sections. Constant diagonal thickness basis makes x progression positive
 * and top/bottom rails disjoint at every station even as slopes vary.
 * Wider collar shoulders are local overlap geometry, not an acoustic edge.
 * Each span has eight faces and an ordinal collar witness; two end caps. */
function makeRibbon(owner,centerline,y0=0){
 const m=centerline,ss=m.direction,vertices=[],indices=[],faceKinds=[],stations=[];
 function station(x,y,width,kind){stations.push({x,y,width,kind});}
 const P=m.points,origin=m.width/2,advance=(p,t,ang)=>[p[0]+t*Math.cos(rad(ang)),p[1]+t*Math.sin(rad(ang))];
 station(0,0,R.width,'panel');
 for(let j=1;j<=3;j++){
  const E=R.collarMax*m.overlaps[j-1],p=P[j],a=advance(p,-E,m.angles[j-1]),b=advance(p,E,m.angles[j]);
  station(...a,R.width,'panel');station(...p,R.width+2*R.collarShoulder*m.overlaps[j-1],'collar');station(...b,R.width,'collar');
 }
 // The fourth distance writes the terminal cuff shoulder (independent of the
 // three internal junctions). Because no fifth plate exists, this is a closing
 // lip, not a fabricated extra connection.
 station(...P[4],R.width+2*R.collarShoulder*m.overlaps[3],'terminal');
 const half=R.thickness/2,dx=Math.SQRT1_2*half,dy=dx;
 for(const {x,y,width} of stations){
  const z=width/2,X=owner.x+ss*(x-origin),Y=y+y0;
  vertices.push(componentVertex(X-ss*dx,Y+dy,owner.z-z),componentVertex(X-ss*dx,Y+dy,owner.z+z),componentVertex(X+ss*dx,Y-dy,owner.z+z),componentVertex(X+ss*dx,Y-dy,owner.z-z));
 }
 const add=(a,b,c,k)=>{if(ss<0)indices.push(a,c,b);else indices.push(a,b,c);faceKinds.push(k);};
 const quad=(a,b,c,d,k)=>{add(a,b,c,k);add(a,c,d,k);};
 quad(3,2,1,0,'cap');
 for(let i=0;i<stations.length-1;i++)for(let j=0;j<4;j++)quad(i*4+j,i*4+(j+1)%4,(i+1)*4+(j+1)%4,(i+1)*4+j,stations[i+1].kind==='terminal'?'terminal':stations[i].kind==='collar'||stations[i+1].kind==='collar'?'collar':j===0?'panel-top':j===2?'panel-bottom':'panel-edge');
 const last=(stations.length-1)*4;quad(last,last+1,last+2,last+3,'cap');
 // terminal seam is visible as a joint band: width depends on fourth observed
 // pair distance even though there is no fifth link at the boundary.
 return {vertices,indices,faceKinds,stations,terminalCollar:R.collarMax*m.overlaps[3]};
}
function baseBlock(owner,m,yTop,yBottom){
 // Supporting block behind the first panel, top leading edge EXACTLY equals
 // lower ribbon start edge, hence joined flat and after one radial mapping.
 const ss=m.direction,origin=m.width/2,dx=Math.SQRT1_2*R.thickness/2,front=owner.x+ss*(-origin)+ss*dx,back=front-ss*R.baseLength,z=R.width/2;
 const v=[[back,yBottom,owner.z-z],[front,yBottom,owner.z-z],[front,yBottom,owner.z+z],[back,yBottom,owner.z+z],[back,yTop,owner.z-z],[front,yTop,owner.z-z],[front,yTop,owner.z+z],[back,yTop,owner.z+z]].map(p=>componentVertex(...p));
 let indices=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];if(ss<0)indices=indices.flatMap((_,i)=>i%3===0?[indices[i],indices[i+2],indices[i+1]]:[]);
 return {vertices:v,indices,faceKinds:Array(12).fill('base')};
}
function railProof(ribbon,sign){
 // Cross-sections share the same diagonal thickness vector. Since centers
 // strictly advance in x and nondecreasing y, top and bottom are separated
 // parallel graphs; side widths stay positive. Each adjacent ring is shared.
 for(let i=1;i<ribbon.stations.length;i++){const a=ribbon.stations[i-1],b=ribbon.stations[i];if(!(b.x>a.x&&b.y>=a.y&&a.width>0&&b.width>0))return false;
  if(sign*(ribbon.vertices[i*4][0]-ribbon.vertices[(i-1)*4][0])<=0)return false;}
 return true;
}
export function planM7Sheet(owner,witness,terrain,lens='detail'){
 const m=sheetCenterline(witness?.motion);
 if(!m||!owner||owner.id!==witness.ownerId||![owner.x,owner.z].every(finite))return invalid('undefined-or-foreign-sheet-witness',owner?.id,witness?.windowId);
 const sampler=ownerTerrainSampler(owner,lens);if(!sampler)return invalid('owner-datum-unavailable',owner.id,witness.windowId);
 // Probe complete local Q including root, independent of current combined world height.
 const provisional=makeRibbon(owner,m),b0=baseBlock(owner,m,.04,-.18),q=expand(bounds([...provisional.vertices,...b0.vertices]),R.qPadding);
 const datum=qHeight(sampler,q),y0=datum+R.baseLift+Math.SQRT1_2*R.thickness/2;
 const ribbon=makeRibbon(owner,m,y0),front=owner.x+m.direction*(-m.width/2+Math.SQRT1_2*R.thickness/2),bottom=Math.min(sampler.heightAt(front,owner.z),sampler.heightAt(front-m.direction*R.baseLength,owner.z),sampler.heightAt(front,owner.z-R.width/2),sampler.heightAt(front,owner.z+R.width/2))-.025;
 if(!finite(datum)||!finite(bottom)||!railProof(ribbon,m.direction))return invalid('invalid-datum-or-folded-rail',owner.id,witness.windowId);
 const base=baseBlock(owner,m,datum+R.baseLift,Math.min(bottom,datum-.025)),n=ribbon.vertices.length;
 const vertices=[...ribbon.vertices,...base.vertices],indices=[...ribbon.indices,...base.indices.map(i=>i+n)],faceKinds=[...ribbon.faceKinds,...base.faceKinds];
 if(indices.length/3>R.maxTriangles||Math.max(...vertices.map(v=>v[1]))-datum>R.maxHeightRise||indices.some(i=>!int(i)||i<0||i>=vertices.length)||faceKinds.length!==indices.length/3)return invalid('sheet-budget',owner.id,witness.windowId);
 const support=certifyM7LocalFootprint(owner,terrain,vertices);
 if(!support.valid)return {...support,windowId:witness.windowId};
 const sphereVertices=vertices.map(v=>surfacePoint(v[0],v[2],v[1]).toArray().map(Math.fround)),sphere=certifyM7Sphere(sphereVertices,support.q);
 if(!sphere.valid)return {...sphere,ownerId:owner.id,windowId:witness.windowId};
 let minArea=Infinity,minSphereArea=Infinity;for(let i=0;i<indices.length;i+=3){minArea=Math.min(minArea,area(vertices,...indices.slice(i,i+3)));minSphereArea=Math.min(minSphereArea,area(sphereVertices,...indices.slice(i,i+3)));}
 if(!(minArea>R.geometryEpsilon&&minSphereArea>R.geometryEpsilon))return invalid('degenerate-sheet-triangle',owner.id,witness.windowId);
 const joined=[ribbon.vertices[2],ribbon.vertices[3]].every(v=>[base.vertices[5],base.vertices[6]].some(b=>b.every((x,i)=>Math.abs(x-v[i])<2e-6)));
 if(!joined)return invalid('unjoined-sheet-base',owner.id,witness.windowId);
 const solidEnds=[ribbon.indices.length,indices.length],flatContacts=auditM7SheetContacts(vertices,indices,solidEnds),sphereContacts=auditM7SheetContacts(sphereVertices,indices,solidEnds);
 if(!flatContacts.valid||!sphereContacts.valid)return {...invalid('sheet-contact-certificate-failed',owner.id,witness.windowId),flatContacts,sphereContacts};

 const colors={h:witness.color.h,s:witness.longColor?.saturation??witness.color.s,l:witness.color.l,conditional:witness.longColor??null,surface:witness.surface??null,terminalCollar:ribbon.terminalCollar};
 return {valid:true,version:M7_SHEETS_VERSION,ownerId:owner.id,windowId:witness.windowId,key:[owner.id,witness.windowId,M7_SHEETS_VERSION].join('|'),source:witness.source,centerline:m,datum,
  vertices,sphereVertices,indices,faceKinds,solidEnds,colors,support,sphere,flatContacts,sphereContacts,
  stats:{triangles:indices.length/3,minArea,minSphereArea,junctions:3,sharedRings:ribbon.stations.length,terminalCollar:ribbon.terminalCollar},reason:null};
}
export function buildM7SheetPlan(world,terrain){
 const source=world?.m7SheetWitnesses;
 if(source?.version!==M7_SHEETS_VERSION)return null;
 const nodes=new Map(world.nodes.map(n=>[n.id,n])),components=[],rejected=source.rejected.slice();
 for(const w of source.witnesses){const n=nodes.get(w.ownerId),p=planM7Sheet(n,w,terrain,world.stats?.lens??'detail');(p.valid?components:rejected).push(p);}
 components.sort((a,b)=>compareId(a.key,b.key));rejected.sort((a,b)=>compareId(a.windowId??'',b.windowId??''));
 return {version:M7_SHEETS_VERSION,components,rejected,stats:{requested:source.witnesses.length,renderable:components.length,rejected:rejected.length}};
}

// M7 X5 read-only reuse: original raster clipping and owner-only datum.
export {clipPolygon as clipM7RasterPolygon,qHeight as m7OwnerRectangleHeight};
