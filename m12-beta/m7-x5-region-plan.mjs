// X5 region: new geometry only. The original X3 tier, measurements, support
// grid, source IDs, terrain ray landing and world paths remain untouched.
import * as THREE from './vendor/three.module.min.js';
import {deriveFiveSecondMotion,ADJACENT_DETAIL_VERSION} from './m7-motion-covariance.mjs';
import {MACRO_VERSION} from './macro-observer.mjs';
import {ownerTerrainSampler} from './terrain-mosaic.mjs';
import {surfacePoint} from './worldrium.mjs';
import {M7_SHEETS_VERSION,M7_SHEETS_RULES,certifyM7LocalFootprint,certifyM7Sphere,auditM7SheetContacts,clipM7RasterPolygon,m7OwnerRectangleHeight,sheetCenterline} from './m7-terrain-sheets-plan.mjs';
export const X5_REGION_VERSION='soundrium.m7-x5-region.v0';
export const DETAIL_CLOSURE_VERSION='soundrium.detail-path-closure-5s.v0';
export const X5_REGION_RULES=Object.freeze({closureFloor:1e-5,triangleTolerance:1e-12,closureStart:.05,closureEnd:.90,minOpenGapRadians:.00002,arcSegments:11,rimOuter:.56,rimInner:.36,rimOffsetZ:.90,rimRise:.36,floorBelowRim:.08,rimMaxTriangles:92,
 shelfOffsetZ:-.90,shelfWidth:.52,shelfStations:Object.freeze([-1.08,-.80,-.56,-.54,0,.54,.56,.80,1.08]),shelfProfile:Object.freeze([0,.40,.40,1,1,1,.40,.40,0]),spreadLo:.12,spreadHi:.25,shelfRiseMax:.62,shelfRiseBase:.18,shelfRiseFactor:.12,shelfLift:.04,shelfMinVisibleMargin:.02,
 shelfMaxTriangles:68,totalMaxTriangles:256,plateauMinWidth:.22,plateauMinHeightGap:.07,slopeTol:1e-6,contactEps:1e-6,floodResolutions:Object.freeze([128,256])});
const R=X5_REGION_RULES,K=M7_SHEETS_RULES,finite=Number.isFinite,int=Number.isSafeInteger,clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v);},sum=a=>a.reduce((s,x)=>s+x,0),cmp=(a,b)=>a<b?-1:a>b?1:0;
const fail=(reason,ownerId=null,windowId=null,structure=null)=>({valid:false,reason,ownerId,windowId,structure});
const pdf=p=>Array.isArray(p)&&p.length===32&&p.every(x=>finite(x)&&x>=0)&&Math.abs(sum(p)-1)<1e-6;
const hellinger=(a,b)=>Math.sqrt(sum(a.map((x,i)=>(Math.sqrt(x)-Math.sqrt(b[i]))**2))/2);
const supportEq=(a,b)=>a&&b&&['sourceHash','domain','sourceRate','startFrame','endFrame','scaleSeconds','numericOnly'].every(k=>a[k]===b[k])&&Array.isArray(a.memberIds)&&Array.isArray(b.memberIds)&&a.memberIds.length===b.memberIds.length&&a.memberIds.every((v,i)=>v===b.memberIds[i]);
const pt=(x,y,z)=>[Math.fround(x),Math.fround(y),Math.fround(z)];
/** Versioned exact Hellinger closure on the chronological aligned 5s support.
 * Distances are original PDF geometry. It is not periodicity. */
export function deriveM7DetailClosure(rows,motion=null){
 const invalid=reason=>({version:DETAIL_CLOSURE_VERSION,valid:false,reason,support:null,length:null,endpointDistance:null,closure:null});
 if(!Array.isArray(rows)||rows.length!==5)return invalid('exact-five-second-support-required');
 const sorted=rows.slice().sort((a,b)=>(a?.startFrame??Infinity)-(b?.startFrame??Infinity));
 if(sorted.some((f,i)=>!f||!pdf(f.detail)||i>0&&(f.gapBefore||sorted[i-1]?.gapAfter)))return invalid('missing-or-gapped-detail');
 const m=deriveFiveSecondMotion(sorted);
 if(!m.valid||m.version!==ADJACENT_DETAIL_VERSION)return invalid(m.reason??'invalid-five-second-domain');
 if(motion&&(motion.version!==m.version||JSON.stringify(motion.support)!==JSON.stringify(m.support)||JSON.stringify(motion.distances)!==JSON.stringify(m.distances)||JSON.stringify(motion.centroids)!==JSON.stringify(m.centroids)||JSON.stringify(motion.direction)!==JSON.stringify(m.direction)))return invalid('stale-adjacent-detail-witness');
 const L=sum(m.distances),d=hellinger(sorted[0].detail,sorted[4].detail);
 if(!finite(L)||!finite(d)||L<=R.closureFloor)return {...invalid('zero-or-below-path-length-floor'),support:m.support,length:L,endpointDistance:d};
 if(d>L+R.triangleTolerance)return {...invalid('path-triangle-inequality-failed'),support:m.support,length:L,endpointDistance:d};
 return {version:DETAIL_CLOSURE_VERSION,valid:true,reason:null,support:m.support,length:L,endpointDistance:d,closure:clamp(1-d/L)};
}
function shapeWitness(w){
 const q=w?.shape;
 if(q?.version!==MACRO_VERSION||q.type!=='shape'||q.valid!==true||!supportEq(q.support,w.support)||!Array.isArray(q.bins)||q.bins.length!==100||!Array.isArray(q.relativeRms)||q.relativeRms.length!==100||
 !finite(q.temporalSpread)||q.temporalSpread<0||q.temporalSpread>.5)return {valid:false,reason:'five-second-shape-unavailable',temporalSpread:null};
 // Confirm recorded numerical envelope support and temporalSpread, not merely
 // a scalar supplied with mismatched window information.
 const rate=w.support.sourceRate,totalFrames=rate*5;let energy=0,center=0;const powers=[];
 for(let i=0;i<100;i++){
  const j=i%20,k=Math.floor(i/20),b=q.bins[i],start=w.startFrame+k*rate+Math.floor(j*rate/20),end=w.startFrame+k*rate+Math.floor((j+1)*rate/20);
  if(!b||b.startFrame!==start||b.endFrame!==end||!finite(b.rms)||b.rms<0||!finite(q.peakRms)||q.peakRms<=0||Math.abs(q.relativeRms[i]-b.rms/q.peakRms)>1e-9)return {valid:false,reason:'inconsistent-five-second-shape-bins',temporalSpread:null};
  const e=q.relativeRms[i]**2*(end-start),t=(start+end-2*w.startFrame)/(2*totalFrames);powers.push([e,t]);energy+=e;center+=e*t;
 }
 if(!(energy>0))return {valid:false,reason:'zero-shape-energy',temporalSpread:null};center/=energy;
 const spread=Math.sqrt(sum(powers.map(([e,t])=>e*(t-center)**2))/energy);
 if(Math.abs(spread-q.temporalSpread)>1e-9)return {valid:false,reason:'inconsistent-five-second-temporal-spread',temporalSpread:null};
 return {valid:true,reason:null,temporalSpread:spread,version:MACRO_VERSION,windowId:w.id};
}
export function compileM7X5RegionWitnesses(world,ledger,{allFragments=world?.nodes??[]}={}){
 const x3=world?.m7SheetWitnesses,result={version:X5_REGION_VERSION,witnesses:[],rejected:[]};
 if(x3?.version!==M7_SHEETS_VERSION||ledger?.version!==MACRO_VERSION)return result;
 const rows=new Map(),dups=new Set(),windows=new Map(),duplicates=new Set();
 for(const f of allFragments){if(rows.has(f.id))dups.add(f.id);else rows.set(f.id,f)}
 for(const w of ledger.windows??[]){if(windows.has(w.id))duplicates.add(w.id);else windows.set(w.id,w);}
 for(const w of x3.witnesses){
  const win=windows.get(w.windowId);
  if(!win||duplicates.has(w.windowId)||win.scaleSeconds!==5||!supportEq(win.support,w.source)||win.support.memberIds.some(id=>dups.has(id))||!win.support.memberIds.includes(w.ownerId)){
   result.rejected.push(fail('foreign-or-stale-x3-window',w.ownerId,w.windowId));continue;
  }
  const raw=win.support.memberIds.map(id=>rows.get(id)),closure=deriveM7DetailClosure(raw,w.motion);
  if(!closure.valid&&closure.reason!=='zero-or-below-path-length-floor'){result.rejected.push(fail(closure.reason,w.ownerId,w.windowId));continue;}
  result.witnesses.push({version:X5_REGION_VERSION,ownerId:w.ownerId,windowId:w.windowId,x3:w,closure,shape:shapeWitness(win)});
 }
 return result;
}
const bounds=v=>({minX:Math.min(...v.map(p=>p[0])),maxX:Math.max(...v.map(p=>p[0])),minZ:Math.min(...v.map(p=>p[2])),maxZ:Math.max(...v.map(p=>p[2]))});
const pad=(q,p)=>({minX:q.minX-p,maxX:q.maxX+p,minZ:q.minZ-p,maxZ:q.maxZ+p});
function ownerMin(sampler,q){
 const g=sampler.grid,i0=Math.max(0,Math.floor((q.minX+g.extent)/g.delta)),i1=Math.min(g.side-1,Math.ceil((q.maxX+g.extent)/g.delta)),j0=Math.max(0,Math.floor((q.minZ+g.extent)/g.delta)),j1=Math.min(g.side-1,Math.ceil((q.maxZ+g.extent)/g.delta));let h=Infinity;
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)h=Math.min(h,sampler.rawVertexHeight(i,j));
 return Math.max(-.08,h);
}
/** Reuse exact original terrain triangle/Q clipping. For a linear top
 * function per X interval, extrema of top-ground occur at the clipped vertices. */
function rasterBounds(terrain,q,top=null){
 const td=terrain.userData,g=td.terrainComposition?.grid,H=td.terrainComposition?.meshHeights;
 if(!g||g.side!==101||g.extent!==43||Math.abs(g.delta-.86)>1e-12||H?.length!==10201||q.minX<-43||q.maxX>43||q.minZ<-43||q.maxZ>43)return null;
 const i0=Math.max(0,Math.floor((q.minX+g.extent)/g.delta)-1),i1=Math.min(g.side-2,Math.floor((q.maxX+g.extent)/g.delta)+1),j0=Math.max(0,Math.floor((q.minZ+g.extent)/g.delta)-1),j1=Math.min(g.side-2,Math.floor((q.maxZ+g.extent)/g.delta)+1);
 let max=-Infinity,min=Infinity,minMargin=Infinity,n=0;
 const at=(i,j)=>[-g.extent+i*g.delta,-g.extent+j*g.delta,H[j*g.side+i]];
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const a=at(i,j),b=at(i+1,j),c=at(i,j+1),d=at(i+1,j+1);
  for(let poly of [[a,c,b],[b,c,d]]){
   if(poly.some(p=>!p.every(finite)))return null;
   for(const [axis,val,lo] of [[0,q.minX,true],[0,q.maxX,false],[1,q.minZ,true],[1,q.maxZ,false]]){poly=clipM7RasterPolygon(poly,axis,val,lo);if(!poly.length)break;}
   for(const p of poly){const h=Math.max(td.waterLevel,p[2]);max=Math.max(max,h);min=Math.min(min,h);if(top)minMargin=Math.min(minMargin,top(p[0])-h);n++;}
  }
 }
 return n?{max,min,minMargin:top?minMargin:null,verticesExamined:n}:null;
}
function meshBuilder(){
 const vertices=[],indices=[],faceKinds=[];
 return {vertices,indices,faceKinds,add:v=>{vertices.push(v);return vertices.length-1},
 tri(a,b,c,k){indices.push(a,b,c);faceKinds.push(k)},quad(a,b,c,d,k){this.tri(a,b,c,k);this.tri(a,c,d,k);}};
}
function finalMesh(mesh,datum,owner,w,terrain,structure,extra){
 const v=mesh.vertices,idx=mesh.indices,limit=structure==='rim'?R.rimMaxTriangles:R.shelfMaxTriangles;
 if(v.some(p=>!p.every(finite))||idx.length/3>limit||Math.max(...v.map(p=>p[1]))-datum>K.maxHeightRise)return fail('region-geometry-budget',owner.id,w.windowId,structure);
 const support=certifyM7LocalFootprint(owner,terrain,v);
 if(!support.valid)return {...support,structure,windowId:w.windowId};
 const sphereVertices=v.map(p=>surfacePoint(p[0],p[2],p[1]).toArray().map(Math.fround)),sphere=certifyM7Sphere(sphereVertices,support.q);
 if(!sphere.valid)return {...sphere,ownerId:owner.id,windowId:w.windowId,structure};
 const solidEnds=[idx.length],flatContacts=auditM7SheetContacts(v,idx,solidEnds),sphereContacts=auditM7SheetContacts(sphereVertices,idx,solidEnds);
 if(!flatContacts.valid||!sphereContacts.valid)return {...fail('region-contact-certificate',owner.id,w.windowId,structure),flatContacts,sphereContacts};
 const c=w.x3;
 return {valid:true,version:X5_REGION_VERSION,structure,ownerId:owner.id,windowId:w.windowId,key:[owner.id,w.windowId,X5_REGION_VERSION,structure].join('|'),source:c.source,datum,
 vertices:v,sphereVertices,indices:idx,faceKinds:mesh.faceKinds,solidEnds,colors:{...c.color,s:c.longColor?.saturation??c.color.s,conditional:c.longColor??null,surface:c.surface??null},support,sphere,flatContacts,sphereContacts,
 stats:{triangles:idx.length/3},...extra,reason:null};
}
function pointInPoly(x,z,poly){
 let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];if((a[2]>z)!==(b[2]>z)&&x<(b[0]-a[0])*(z-a[2])/(b[2]-a[2])+a[0])inside=!inside;
 }return inside;
}
/** Actual horizontal wall cross-section raster. Flood-fill center to outside
 * at two resolutions. A tiny subpixel open gap is never classified as closed:
 * exact cyclic connectivity is a separate requirement. */
export function rimFloodFill(vertices,quads,center,resolution){
 if(!R.floodResolutions.includes(resolution)||!Array.isArray(quads)||quads.length===0)return null;
 const N=resolution,extent=.82,step=2*extent/N,x0=center[0]-extent,z0=center[1]-extent,barrier=new Uint8Array(N*N),seen=new Uint8Array(N*N);
 for(const ids of quads){const poly=ids.map(i=>vertices[i]);if(poly.length!==4||poly.some(v=>!v))return null;
  const b=bounds(poly),i0=Math.max(0,Math.floor((b.minX-x0)/step)),i1=Math.min(N-1,Math.floor((b.maxX-x0)/step)),j0=Math.max(0,Math.floor((b.minZ-z0)/step)),j1=Math.min(N-1,Math.floor((b.maxZ-z0)/step));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)if(pointInPoly(x0+(i+.5)*step,z0+(j+.5)*step,poly))barrier[j*N+i]=1;
 }
 const start=Math.floor(N/2)*N+Math.floor(N/2);if(barrier[start])return {resolution,leak:null,interiorPixels:0,reason:'blocked-center'};
 const queue=new Int32Array(N*N);let head=0,tail=0;queue[tail++]=start;seen[start]=1;let leak=false;
 while(head<tail){const p=queue[head++],i=p%N,j=(p-i)/N;if(i===0||i===N-1||j===0||j===N-1)leak=true;
  for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=i+di,b=j+dj;if(a<0||a>=N||b<0||b>=N)continue;const k=b*N+a;if(!barrier[k]&&!seen[k]){seen[k]=1;queue[tail++]=k;}}
 }
 return {resolution,leak,interiorPixels:tail,interiorArea:tail*step*step,reason:null};
}
// Independent index connectivity witness for the actual top-wall arcs; an
// open arc with both end caps is a closed solid but NOT a closed basin.
export function rimCycleWitness(vertices,quads){
 if(!Array.isArray(quads)||!quads.length)return {closed:false,reason:'missing-rim-strip'};
 function loop(a,b){
  const next=new Map(),prev=new Map();
  for(const q of quads){const u=q[a],v=q[b];if(!int(u)||!int(v)||u===v||!vertices[u]||!vertices[v]||next.has(u)||prev.has(v))return false;next.set(u,v);prev.set(v,u);}
  if(next.size!==quads.length||[...next.keys()].some(u=>!prev.has(u)))return false;
  let v=quads[0][a],seen=new Set();while(!seen.has(v)&&next.has(v)){seen.add(v);v=next.get(v);}
  return v===quads[0][a]&&seen.size===quads.length;
 }
 const closed=loop(0,1)&&loop(3,2);return {closed,reason:closed?null:'open-or-disconnected-rim-strip'};
}
export function planM7X5Rim(owner,w,terrain,lens='detail'){
 if(w?.version!==X5_REGION_VERSION||w.ownerId!==owner?.id||!w.closure?.valid||w.closure.version!==DETAIL_CLOSURE_VERSION||!finite(w.closure.closure)||w.closure.closure<0||w.closure.closure>1)return fail('closure-undefined',owner?.id,w?.windowId,'rim');
 const c=w.closure.closure,closed=c>=R.closureEnd,rawPhi=2*Math.PI*smooth((c-R.closureStart)/(R.closureEnd-R.closureStart)),phi=closed?2*Math.PI:Math.min(rawPhi,2*Math.PI-R.minOpenGapRadians);
 if(c<=R.closureStart||phi<=0)return fail('closure-below-rim-birth',owner.id,w.windowId,'rim');
 const n=R.arcSegments,stations=closed?n:n+1,center=[owner.x,owner.z+R.rimOffsetZ],p=[];
 for(let i=0;i<stations;i++){const angle=phi*(i/n),co=Math.cos(angle),si=Math.sin(angle);p.push([center[0]+R.rimOuter*co,0,center[1]+R.rimOuter*si],[center[0]+R.rimInner*co,0,center[1]+R.rimInner*si]);}
 const Q=pad(bounds(p),K.qPadding),sampler=ownerTerrainSampler(owner,lens);if(!sampler)return fail('owner-datum-unavailable',owner.id,w.windowId,'rim');
 const datum=m7OwnerRectangleHeight(sampler,Q),bottom=ownerMin(sampler,Q)-.025,top=datum+R.rimRise,actual=rasterBounds(terrain,Q);
 if(!actual||!finite(datum)||!finite(bottom)||actual.min<bottom-1e-6||top-actual.max<R.floorBelowRim)return fail('rim-not-above-original-floor',owner.id,w.windowId,'rim');
 const mesh=meshBuilder(),quads=[];
 for(let i=0;i<stations;i++){const o=p[i*2],v=p[i*2+1];for(const q of [pt(o[0],bottom,o[2]),pt(o[0],top,o[2]),pt(v[0],top,v[2]),pt(v[0],bottom,v[2])])mesh.add(q);}
 for(let i=0;i<n;i++){const a=i*4,b=((i+1)%stations)*4;for(let j=0;j<4;j++)mesh.quad(a+j,a+(j+1)%4,b+(j+1)%4,b+j,['panel-edge','panel-top','panel-edge','panel-bottom'][j]);quads.push([a+1,b+1,b+2,a+2]);}
 if(!closed){mesh.quad(3,2,1,0,'cap');const b=(stations-1)*4;mesh.quad(b,b+1,b+2,b+3,'cap');}
 const cycle=rimCycleWitness(mesh.vertices,quads),flood=R.floodResolutions.map(n=>rimFloodFill(mesh.vertices,quads,center,n)),classification=cycle.closed&&closed&&flood.every(v=>v&&v.leak===false&&v.interiorArea>0)?'basin':closed?'unsupported':'open-rim';
 if(classification==='unsupported'||cycle.closed!==closed)return fail('closed-rim-flood-fill-failed',owner.id,w.windowId,'rim');
 // Real vertex-derived angular coverage and end gap witness.
 const span=phi,gap=Math.hypot(mesh.vertices[1][0]-mesh.vertices[(stations-1)*4+1][0],mesh.vertices[1][2]-mesh.vertices[(stations-1)*4+1][2]);
 return finalMesh(mesh,datum,owner,w,terrain,'rim',{geometryKind:classification,closure:w.closure,geometry:{closed,spanRadians:span,stations,endGap:closed?0:gap,quads,center,actualFloorMax:actual.max,top,bottom,margin:top-actual.max,cycle,flood}});
}
export function shelfGeometryPredicate(vertices,stations=R.shelfStations.length){
 if(vertices.length!==stations*4)return null;
 const top=Array.from({length:stations},(_,i)=>vertices[4*i+1]),plateaus=[],slopes=[];
 for(let i=0;i<top.length-1;i++){const dx=top[i+1][0]-top[i][0],dy=top[i+1][1]-top[i][1];if(!(dx>0))return null;const slope=dy/dx;slopes.push(slope);
  if(Math.abs(dy)<=R.slopeTol){const prior=plateaus.at(-1);if(prior&&Math.abs(prior.height-top[i][1])<=R.slopeTol&&prior.end===i){prior.end=i+1;prior.width+=dx;}else plateaus.push({start:i,end:i+1,height:top[i][1],width:dx});}
 }
 const qualifying=plateaus.filter(p=>p.width>=R.plateauMinWidth-1e-6),levels=[];
 for(const p of qualifying)if(!levels.some(h=>Math.abs(h-p.height)<R.slopeTol))levels.push(p.height);
 const sorted=levels.slice().sort((a,b)=>a-b),shelf=sorted.length>=2&&sorted.at(-1)-sorted[0]>=R.plateauMinHeightGap;
 const peak=top.reduce((best,p,i)=>p[1]>top[best][1]?i:best,0);
 const ascent=slopes.slice(0,peak),descent=slopes.slice(peak),curvature=slopes.slice(1).map((v,i)=>Math.abs(v-slopes[i]));
 const dune=ascent.length>=3&&descent.length>=3&&ascent.every(v=>v>R.slopeTol)&&descent.every(v=>v< -R.slopeTol)&&curvature.some(v=>v>1e-4);
 return {shelf,dune,qualifyingPlateaus:qualifying,distinctLevels:sorted,slopes,curvature,peak};
}
export function planM7X5Shelf(owner,w,terrain,lens='detail'){
 if(w?.version!==X5_REGION_VERSION||w.ownerId!==owner?.id||!w.shape?.valid||!finite(w.shape.temporalSpread)||w.shape.temporalSpread<0||w.shape.temporalSpread>.5)return fail('five-second-temporal-spread-undefined',owner?.id,w?.windowId,'shelf');
 const m=sheetCenterline(w.x3?.motion);if(!m)return fail('x3-height-witness-undefined',owner.id,w.windowId,'shelf');
 const q=smooth((w.shape.temporalSpread-R.spreadLo)/(R.spreadHi-R.spreadLo)),p=R.shelfStations,centerZ=owner.z+R.shelfOffsetZ,half=R.shelfWidth/2;
 const Q=pad({minX:owner.x+p[0],maxX:owner.x+p.at(-1),minZ:centerZ-half,maxZ:centerZ+half},K.qPadding),sampler=ownerTerrainSampler(owner,lens);if(!sampler)return fail('owner-datum-unavailable',owner.id,w.windowId,'shelf');
 const datum=m7OwnerRectangleHeight(sampler,Q),bottom=ownerMin(sampler,Q)-.025,peak=Math.min(R.shelfRiseMax,R.shelfRiseBase+R.shelfRiseFactor*m.height);
 const tops=p.map((x,i)=>datum+R.shelfLift+peak*((1-q)*R.shelfProfile[i]+q*Math.sin(Math.PI*(x-p[0])/(p.at(-1)-p[0]))));
 const mesh=meshBuilder();for(let i=0;i<p.length;i++){const x=owner.x+p[i],y=tops[i];for(const v of [pt(x,bottom,centerZ-half),pt(x,y,centerZ-half),pt(x,y,centerZ+half),pt(x,bottom,centerZ+half)])mesh.add(v);}
 for(let i=0;i<p.length-1;i++){const a=i*4,b=(i+1)*4;for(let j=0;j<4;j++)mesh.quad(a+j,a+(j+1)%4,b+(j+1)%4,b+j,['panel-edge','panel-top','panel-edge','panel-bottom'][j]);}
 mesh.quad(3,2,1,0,'cap');const b=(p.length-1)*4;mesh.quad(b,b+1,b+2,b+3,'cap');
 const predicate=shelfGeometryPredicate(mesh.vertices);if(!predicate)return fail('invalid-shelf-profile',owner.id,w.windowId,'shelf');
 // Exact per-station segment top-ground comparison. Do not call a shelf/dune
 // that is actually buried under the existing combined terrain.
 let minMargin=Infinity;
 for(let i=0;i<p.length-1;i++){const a=mesh.vertices[i*4+1],b=mesh.vertices[(i+1)*4+1],z2=mesh.vertices[i*4+2][2];
  const measured=rasterBounds(terrain,{minX:a[0],maxX:b[0],minZ:a[2],maxZ:z2},x=>a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));
  if(!measured||measured.min<bottom-1e-6)return fail('shelf-ground-contact-unavailable',owner.id,w.windowId,'shelf');minMargin=Math.min(minMargin,measured.minMargin);
 }
 if(minMargin<R.shelfMinVisibleMargin)return fail('shelf-top-buried-in-original-floor',owner.id,w.windowId,'shelf');
 return finalMesh(mesh,datum,owner,w,terrain,'shelf',{geometryKind:predicate.shelf?'shelf':predicate.dune?'dune':'folded-bank',shape:w.shape,geometry:{transition:q,peak,topMargin:minMargin,predicate}});
}
const boxCache=new WeakMap();
function boxOf(component,key){let row=boxCache.get(component);if(!row){row={};boxCache.set(component,row);}return row[key]??(row[key]=new THREE.Box3().setFromPoints(component[key].map(p=>new THREE.Vector3(...p))));}
function inside(p,v,idx,ends){
 const ray=new THREE.Ray(new THREE.Vector3(...p),new THREE.Vector3(.431,.778,.459).normalize()),tmp=new THREE.Vector3(),verts=v.map(x=>new THREE.Vector3(...x));let start=0;
 for(const end of ends){const hits=[];for(let i=start;i<end;i+=3){const hit=ray.intersectTriangle(verts[idx[i]],verts[idx[i+1]],verts[idx[i+2]],false,tmp);if(hit){const d=hit.distanceTo(ray.origin);if(d>1e-8)hits.push(d);}}
  hits.sort((a,b)=>a-b);let n=0,last=-Infinity;for(const h of hits)if(h-last>1e-7){n++;last=h;}if(n%2===1)return true;start=end;
 }
 return false;
}
/** Between separate components any unexplained surface or solid contact is
 * forbidden. Preserve X3 priority; if two X5 candidates conflict reject both,
 * never make first iteration the winner. Check actual CPU/GPU shared chords. */
export function disjointM7Regions(a,b){
 for(const key of ['vertices','sphereVertices']){
  const av=a[key],bv=b[key];if(!boxOf(a,key).clone().expandByScalar(R.contactEps).intersectsBox(boxOf(b,key)))continue;
  const i=a.indices.length,n=av.length,verts=[...av,...bv],indices=[...a.indices,...b.indices.map(k=>k+n)],ends=[...a.solidEnds,...b.solidEnds.map(k=>k+i)];
  if(av.some(v=>bv.some(p=>Math.hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])<=R.contactEps)))return false;
  if(!auditM7SheetContacts(verts,indices,ends).valid)return false;
  // A contained solid has no face crossing; test a vertex per closed solid
  // in both directions, after all surface-pair checks.
  let start=0;for(const end of a.solidEnds){if(inside(av[a.indices[start]],bv,b.indices,b.solidEnds))return false;start=end;}
  start=0;for(const end of b.solidEnds){if(inside(bv[b.indices[start]],av,a.indices,a.solidEnds))return false;start=end;}
 }
 return true;
}
export function buildM7X5RegionPlan(world,terrain,x3Plan){
 const source=world?.m7X5RegionWitnesses;
 if(source?.version!==X5_REGION_VERSION)return null;
 const nodes=new Map(world.nodes.map(n=>[n.id,n])),proposed=[],rejected=source.rejected.slice(),old=x3Plan?.components??[];
 for(const w of source.witnesses){
  const owner=nodes.get(w.ownerId),lens=world.stats?.lens??'detail';
  for(const fn of [planM7X5Rim,planM7X5Shelf]){const p=fn(owner,w,terrain,lens);(p.valid?proposed:rejected).push(p);}
 }
 proposed.sort((a,b)=>cmp(a.key,b.key));
 const conflict=new Map(),blockedByOld=new Set();
 for(const p of proposed)if(old.some(o=>!disjointM7Regions(p,o))){conflict.set(p.key,'region-conflicts-with-existing-folded-sheet');blockedByOld.add(p.key);}
 for(let i=0;i<proposed.length;i++)for(let j=i+1;j<proposed.length;j++){
  const a=proposed[i],b=proposed[j];if(blockedByOld.has(a.key)||blockedByOld.has(b.key))continue;
  if(!disjointM7Regions(a,b)){conflict.set(a.key,'region-conflicts-with-other-new-component');conflict.set(b.key,'region-conflicts-with-other-new-component');}
 }
 const components=proposed.filter(p=>{if(!conflict.has(p.key))return true;rejected.push(fail(conflict.get(p.key),p.ownerId,p.windowId,p.structure));return false;});
 const budget=new Map();for(const p of [...old,...components])budget.set(p.windowId,(budget.get(p.windowId)??0)+p.indices.length/3);
 const bounded=components.filter(p=>{if(budget.get(p.windowId)<=R.totalMaxTriangles)return true;rejected.push(fail('combined-region-budget',p.ownerId,p.windowId,p.structure));return false;});
 rejected.sort((a,b)=>cmp(a.windowId??'',b.windowId??'')||cmp(a.structure??'',b.structure??'')||cmp(a.reason??'',b.reason??''));
 return {version:X5_REGION_VERSION,components:bounded,rejected,stats:{requested:source.witnesses.length*2,renderable:bounded.length,rejected:rejected.length,kinds:bounded.reduce((out,p)=>(out[p.geometryKind]=(out[p.geometryKind]??0)+1,out),{})}};
}
