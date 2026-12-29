// Renderer-neutral M12 globe mesh candidate. Real 3D Cartesian triangles,
// generated from fixed acoustic display coordinates and scene intent. Neither
// physical terrain nor the legacy M7 mesh; exact acoustic graph never changes.
import {createTerrainSupportIndex} from './terrain-support-index.mjs';
import {createPlanarTerrainSupportIndex} from './planar-terrain-support-index.mjs';
import {macroTerrainParameters,macroTerrainSample} from './macro-terrain-field.mjs';
import {drawMacroForm} from './macro-globe-forms.mjs';
import {boundedTerrainRise} from '../m6-terrain-composition.mjs';
import {SCENE_VERSION} from './observed-scene-intent.mjs';
import {decorationRows,planDecorationLod,DECORATION_KINDS} from './acoustic-decoration-intent.mjs';
import {drawBamboo,bambooTriangleCost} from './bamboo-geometry.mjs';
import {drawRhythmChimes,chimeTriangleCost} from './rhythm-chime-geometry.mjs';
import {drawReturnWeave,weaveTriangleCost} from './recurrence-weave-geometry.mjs';
import {drawPredictionFork,predictionTriangleCost} from './prediction-fork-geometry.mjs';
import {drawMotionStrata,motionTriangleCost} from './motion-strata-geometry.mjs';
import {drawAcousticMarker,markerTriangleCost} from './acoustic-marker-geometry.mjs';
import {buildAcousticThreads} from './acoustic-thread-geometry.mjs';
import {stereoSidecarDistance} from './stereo-sidecar.mjs';
export const MESH_VERSION='soundrium.m12.observed-globe-mesh.v1';
const F=Number.isFinite,C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),cmp=(a,b)=>a<b?-1:a>b?1:0;
const add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,b)=>a.map(x=>x*b),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const normalize=v=>{const d=Math.hypot(...v);return v.map(x=>x/d);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function stableAngle(id){let h=2166136261;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/2**32*2*Math.PI;}
const PI=Math.PI,EXTENT=43,R=34;
const MAT={forest:[.39,.63,.42],snow:[.89,.91,.95],crystal:[.54,.72,.83],shore:[.81,.72,.48]},BED=[.54,.69,.66];
export function globeFrame(x,z){
 const lon=C(x/EXTENT,-1,1)*PI,lat=C(z/EXTENT,-1,1)*PI/2,c=Math.cos(lat);
 return {radial:[Math.sin(lon)*c,Math.sin(lat),Math.cos(lon)*c],east:[Math.cos(lon),0,-Math.sin(lon)],north:[-Math.sin(lon)*Math.sin(lat),Math.cos(lat),-Math.cos(lon)*Math.sin(lat)]};
}
// Intersect a radial line with the ACTUAL displayed grid cell (two facets)
// rather than float above the coarser tessellation. Renderer-only ornaments
// use this surface; the established world and owner anchors stay untouched.
export function meshSurfaceRadius(radial,segments,rings,positions){
 const lng=Math.atan2(radial[0],radial[2]),lat=Math.asin(C(radial[1],-1,1)),u=C((lng/PI+1)*.5),v=C((lat/(PI/2)+1)*.5),i=Math.min(segments-1,Math.floor(u*segments)),j=Math.min(rings-1,Math.floor(v*rings)),a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;
 const sub=(a,b)=>a.map((x,k)=>x-b[k]),vertex=k=>positions.slice(k*3,k*3+3);
 for(const ix of [[a,b,d],[a,d,c]]){
  const [p,q,r]=ix.map(vertex),u=sub(q,p),v=sub(r,p),n=cross(u,v),den=dot(n,radial);if(Math.abs(den)<1e-9)continue;
  const radius=dot(n,p)/den;if(!(radius>0&&F(radius)))continue;
  const w=sub(mul(radial,radius),p),uu=dot(u,u),vv=dot(v,v),uv=dot(u,v),wu=dot(w,u),wv=dot(w,v),det=uu*vv-uv*uv;if(det<1e-12)continue;
  const x=(wu*vv-wv*uv)/det,y=(wv*uu-wu*uv)/det;
  if(x>=-1e-5&&y>=-1e-5&&x+y<=1+1e-5)return radius;
 }
 return null;
}
// Linear height on the actual displayed planar triangle, not a fresh
// acoustic measurement or a second terrain calculation.
export function meshPlanarHeight(x,z,segments,rings,positions){
 const u=C((x/EXTENT+1)*.5),v=C((z/EXTENT+1)*.5),i=Math.min(segments-1,Math.floor(u*segments)),j=Math.min(rings-1,Math.floor(v*rings)),fu=u*segments-i,fv=v*rings-j,a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1,h=k=>positions[3*k+1];
 return fu>=fv?h(a)*(1-fu)+h(b)*(fu-fv)+h(d)*fv:h(a)*(1-fv)+h(c)*(fv-fu)+h(d)*fu;
}
function hsl({h,s,l}){const a=s*Math.min(l,1-l),k=n=>(n+h*12)%12,f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return [f(0),f(8),f(4)];}
function tint(form){return Object.keys(MAT).reduce((a,k)=>add(a,mul(MAT[k],form.contextual[k])),[0,0,0]);}
export function buildObservedGlobe(layer,{segments=64,rings=32,mode='outside',detail='full',decorations=false,selected=null,decorationBudget=null,decorationFilter='all',threads=false,threadBudget=2600,terrainIndex=true}={}){
 if(layer?.scene?.version!==SCENE_VERSION||layer.scene.scaleSeconds!==layer.scaleSeconds||!Number.isInteger(segments)||segments<16||segments>128||!Number.isInteger(rings)||rings<8||rings>64||!['outside','inside','garden'].includes(mode)||!['full','medium','low'].includes(detail))throw Error('invalid globe mesh parameters or scene intent');
 const garden=mode==='garden',dir=mode==='inside'?-1:1,forms=new Map(layer.scene.nodes.map(n=>[n.id,n.form])),owners=[];
 for(const n of [...layer.nodes].sort((a,b)=>cmp(a.id,b.id))){
  const f=forms.get(n.id);if(!f||!n.comparable||!n.position.every(F))continue;
  const frame=globeFrame(n.position[0],n.position[2]);
  const macro=layer.scaleSeconds===1?null:macroTerrainParameters(f,layer.scaleSeconds),base=tint(f),paint=macro?add(mul(base,.66),mul(hsl(f.color),.34)):base;
  owners.push({id:n.id,node:n,frame,form:f,color:paint,angular:.055+.12*f.radius,cosAngular:Math.cos(.055+.12*f.radius),macro});
 }
 const ground=owners.filter(o=>o.node.zone!=='sky'),supportIndex=garden?createPlanarTerrainSupportIndex(ground,{radius:R,enabled:terrainIndex}):createTerrainSupportIndex(ground,{enabled:terrainIndex});
 function field(radial){
  let max=0,total=0,wSum=0,col=[0,0,0];
  const candidates=garden?supportIndex.candidates(radial[0],radial[2]):supportIndex.candidates(radial);
  for(const o of candidates){let w,term;const sample=garden?normalize([radial[0]-o.node.position[0],R,radial[2]-o.node.position[2]]):radial,frame=garden?{radial:[0,1,0],east:[1,0,0],north:[0,0,1]}:o.frame;if(o.macro){const q=macroTerrainSample(frame,o.macro,sample);if(!q)continue;({w,term}=q);}else{const cosine=C(dot(frame.radial,sample),-1,1);if(cosine<o.cosAngular)continue;const angle=Math.acos(cosine);if(angle>=o.angular)continue;w=(1-(angle/o.angular)**2)**2;term=w*o.form.rise*1.9;}max=Math.max(max,term);total+=term;wSum+=w;col=add(col,mul(o.color,w));}
  const h=boundedTerrainRise(max,total),mix=C(wSum,0,1);
  let color=wSum>0?add(mul(BED,1-mix),mul(col,mix/wSum)):BED;
  if(layer.scaleSeconds!==1&&wSum>0){const snow=C(h/5)*.16; color=add(mul(color,1-snow),mul([.94,.95,.91],snow));}
  return {height:h,support:wSum,color};
 }
 const pos=[],colors=[],indices=[],heights=[],supports=[];
 for(let j=0;j<=rings;j++){const z=(j/rings*2-1)*EXTENT;for(let i=0;i<=segments;i++){const x=(i/segments*2-1)*EXTENT,v=garden?[x,0,z]:globeFrame(x,z).radial,f=field(v);pos.push(...(garden?[x,f.height,z]:mul(v,R+dir*f.height)));colors.push(...f.color);heights.push(f.height);supports.push(f.support);}}
 for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;if(garden)indices.push(a,d,b,a,c,d);else indices.push(a,b,d,a,d,c);}
 const tris=[],anchors=[],macroFamilies={},stereoById=new Map((layer.stereo?.rows??[]).filter(x=>x.state==='observed').map(x=>[x.ownerId,x.observation]));let stereoOwners=0;
 function triangle(a,b,c,color,id,role){tris.push({p:[a,b,c],color,id,...(role?{role}:{})});}
 for(const o of owners){
  const f=o.form,{radial,east,north}=garden?{radial:[0,1,0],east:[1,0,0],north:[0,0,1]}:o.frame,x=o.node.position[0],z=o.node.position[2],g=field(garden?[x,0,z]:radial),sky=o.node.zone==='sky',y=o.node.position[1];
  const rad=sky?R+dir*(4+C(y/12,-1,1)*2):R+dir*g.height;
  const base=garden?[x,sky?8+C(y/12,-1,1)*4:g.height,z]:mul(radial,rad),local=(x,y,z)=>add(base,add(add(mul(east,x),mul(north,z)),mul(radial,dir*y))),rise=f.rise*2.4,width=f.radius*.9,lean=f.lean*.6,col=hsl(f.color),mat=o.color;
  anchors.push({id:o.id,position:base,radial,zone:o.node.zone});
  // Independent silhouette from material-family; morphology modifies facets,
  // recurrence controls additive shelves. Missing traits add no ornament.
  const macro=layer.scaleSeconds!==1&&drawMacroForm({form:f,sky,detail,local,rise,width,lean,col,mat,triangle:(a,b,c,paint)=>triangle(a,b,c,paint,o.id,'macro-form')});
  if(macro)macroFamilies[f.family]=(macroFamilies[f.family]??0)+1;
  const crystal=f.dominant==='crystal',canopy=f.dominant==='forest',n=detail==='low'?4:detail==='medium'?(crystal?5:6):(crystal?5:canopy?7:10),tip=local(lean,rise,0);
  const surface=f.surface,facets=surface?Math.round(2+surface.P*5):null;
  const ring=(r,h,offset=0)=>Array.from({length:n},(_,i)=>{const t=(i/n+offset)*2*PI,wiggle=f.variation===null?1:1+.18*f.variation*Math.cos(t*3+h/rise*PI);return local(Math.cos(t)*r*wiggle+lean*h/rise,h,Math.sin(t)*r*wiggle);});
  const bottom=ring(width,0),mid=ring(width*(canopy?.82:crystal?.47:.94),rise*(canopy?.55:.34)+(f.betweenVariation===null?0:rise*.12*f.betweenVariation),crystal?.07:0);
  if(!macro)for(let i=0;i<n;i++){const j=(i+1)%n,shade=facets===null?1:.88+.12*((i%facets)/Math.max(1,facets-1)),c=mul(mat,shade);triangle(bottom[i],bottom[j],mid[i],c,o.id);triangle(bottom[j],mid[j],mid[i],c,o.id);triangle(mid[i],mid[j],tip,col,o.id);}
  if(!macro&&canopy){for(let i=0;i<n;i++){const t=i/n*2*PI,dx=Math.cos(t),dz=Math.sin(t),a=local(lean,rise*.65,0),b=local(lean+dx*width*1.65,rise*.87,dz*width*1.65),c=local(lean+dx*width*.65-dz*width*.5,rise, dz*width*.65+dx*width*.5);triangle(a,b,c,col,o.id);}}
  // Separate channel-pair decorative overlay. No new owner, no inferred
  // stereo source direction, no change to terrain/texture graph.
  const st=stereoById.get(o.id);
  if(st&&stereoSidecarDistance(st,st)===0&&st.support.sourceHash===o.node.sourceHash&&st.support.startFrame===o.node.startFrame&&st.support.endFrame===o.node.endFrame&&st.support.scaleSeconds===layer.scaleSeconds){
   stereoOwners++;const E=st.moments.E0+st.moments.E1,shares=[st.moments.E0/E,st.moments.E1/E],gap=.055+.12*(1-st.crossShare);
   for(let channel=0;channel<2;channel++){
    const share=shares[channel];if(share<=0)continue;const sign=channel===0?-1:1,a=Math.sqrt(share)*width,paint=channel===0?[.34,.72,.76]:[.92,.69,.37];
    const root=local(sign*gap,rise*.48,0),tip=local(sign*(gap+1.5*a),rise*.48+.8*a,st.crossShare*.25*a),b=local(sign*(gap+.66*a),rise*.48+.2*a,-.33*a),c=local(sign*(gap+.66*a),rise*.48+.4*a,.33*a),mid=local(sign*(gap+.88*a),rise*.48+.55*a,0);
    triangle(root,b,mid,paint,o.id,'stereo');triangle(b,tip,mid,paint,o.id,'stereo');triangle(tip,c,mid,mul(paint,.84),o.id,'stereo');triangle(c,root,mid,mul(paint,.84),o.id,'stereo');
   }
  }
  const count=f.repetitions===null?0:Math.min(detail==='low'?1:detail==='medium'?3:8,f.repetitions);
  if(!macro)for(let j=0;j<count;j++){const h=rise*(j+1)/(count+1),r=width*(.82+.18*(1-j/Math.max(1,count))),band=ring(r,h),inner=ring(r*.72,h+.04);for(let i=0;i<n;i++){const q=(i+1)%n;triangle(band[i],band[q],inner[i],col,o.id);triangle(band[q],inner[q],inner[i],col,o.id);}}
 }
 // New glyphs are separate display geometry; select a bounded subset
 // independently of the primary mesh, and leave all owners/terrain unchanged.
 const budget=decorationBudget??(detail==='full'?8000:detail==='medium'?5000:3000);
 const costs={'rhythm-chimes':chimeTriangleCost,'bamboo-shoot':bambooTriangleCost,'return-weave':weaveTriangleCost,'prediction-fork':predictionTriangleCost,'motion-strata':motionTriangleCost},drawers={'rhythm-chimes':drawRhythmChimes,'bamboo-shoot':drawBamboo,'return-weave':drawReturnWeave,'prediction-fork':drawPredictionFork,'motion-strata':drawMotionStrata};
 const rows=decorationRows(layer),activeRows=decorationFilter==='all'?rows:rows.filter(r=>r.kind===decorationFilter),cost=(kind,lod)=>lod==='marker'?markerTriangleCost(kind):costs[kind](lod),choice=planDecorationLod(activeRows,selected,decorations?budget:0,detail,cost,decorationBudget===null?'marker':'compact'),byOwner=new Map(owners.map(o=>[o.id,o]));
 let decorationTriangles=0;const decorationAnchors=[],decorationLods={};
 for(const {row:d,detail:ornamentDetail} of choice.shown){
  const o=byOwner.get(d.ownerId);if(!o||o.node.zone==='sky')continue;
  const {radial,east,north}=garden?{radial:[0,1,0],east:[1,0,0],north:[0,0,1]}:o.frame,angle=stableAngle(o.id)+DECORATION_KINDS.indexOf(d.kind)*2*PI/5,distance=o.form.radius*.9*1.6+d.parameters.width/2+.22,offset=add(mul(east,Math.cos(angle)*distance),mul(north,Math.sin(angle)*distance));
  const rr=garden?[0,1,0]:normalize(add(mul(radial,R),offset)),heading=garden?[1,0,0]:normalize(add(east,mul(rr,-dot(east,rr)))),across=garden?[0,0,1]:normalize(cross(rr,heading)),surface=garden?null:(meshSurfaceRadius(rr,segments,rings,pos)??(R+dir*field(rr).height));
  const dx=garden?C(o.node.position[0]+offset[0],-EXTENT,EXTENT):0,dz=garden?C(o.node.position[2]+offset[2],-EXTENT,EXTENT):0,base=garden?[dx,meshPlanarHeight(dx,dz,segments,rings,pos)+.012,dz]:mul(rr,surface+dir*.012);
  const local=(x,y,z)=>add(base,add(add(mul(heading,x),mul(across,z)),mul(rr,dir*y)));
  const before=tris.length,drawDecoration=ornamentDetail==='marker'?drawAcousticMarker:drawers[d.kind];drawDecoration({kind:d.kind,parameters:d.parameters,detail:ornamentDetail,local,triangle:(a,b,c,color,part)=>tris.push({p:[a,b,c],color,id:o.id,role:'acoustic-decoration',motif:d.kind,part})});
  decorationTriangles+=tris.length-before;decorationLods[ornamentDetail]=(decorationLods[ornamentDetail]??0)+1;decorationAnchors.push({ownerId:o.id,motif:d.kind,detail:ornamentDetail,position:base,pickPosition:local(0,ornamentDetail==='marker'?.055:d.parameters.height*.55,0),radial:rr});
 }
 const decorationSummary={enabled:!!decorations,eligible:choice.eligible,eligibleAll:rows.filter(r=>r.status==='eligible').length,filter:decorationFilter,shown:decorationAnchors.length,markers:decorationLods.marker??0,triangles:decorationTriangles,budget,lods:decorationLods,shownIds:decorationAnchors.map(a=>a.ownerId),byKind:Object.fromEntries(DECORATION_KINDS.map(k=>[k,{enabled:decorationFilter==='all'||decorationFilter===k,eligible:rows.filter(r=>r.kind===k&&r.status==='eligible').length,shown:decorationAnchors.filter(a=>a.motif===k).length}]))};
 const threadSummary=buildAcousticThreads(layer,anchors,{enabled:threads,selected,mode,triangleBudget:threadBudget,surface:r=>garden?meshPlanarHeight(r[0],r[2],segments,rings,pos):(meshSurfaceRadius(r,segments,rings,pos)??(R+dir*field(r).height)),emit:(a,b,c,color,q)=>tris.push({p:[a,b,c],color,id:null,role:'acoustic-thread',edge:[q.a,q.b]})});
 return {version:MESH_VERSION,threadSummary,terrainDiagnostics:supportIndex.stats(),scaleSeconds:layer.scaleSeconds,mode,detail,radius:garden?EXTENT:R,segments,rings,terrain:{positions:pos,colors,indices,heights,supports},objects:tris,anchors,decorationAnchors,decorationSummary,stereoOwners,macroFamilies,geometryMeaning:garden?'editorial planar garden projection, same-scale supports, no acoustic distance inferred':'editorial 3D scene, supported same-scale observations; neutral sphere elsewhere; no acoustic distance inferred'};
}
