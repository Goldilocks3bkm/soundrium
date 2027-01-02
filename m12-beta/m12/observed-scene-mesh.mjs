import {buildSkyHabitats} from './sky-geometry.mjs';
// Renderer-neutral M12 globe mesh candidate. Real 3D Cartesian triangles,
// generated from fixed acoustic display coordinates and scene intent. Neither
// physical terrain nor the legacy M7 mesh; exact acoustic graph never changes.
import {createTerrainSupportIndex} from './terrain-support-index.mjs';
import {createPlanarTerrainSupportIndex} from './planar-terrain-support-index.mjs';
import {macroTerrainParameters,macroTerrainSample} from './macro-terrain-field.mjs';
import {drawMacroForm} from './macro-globe-forms.mjs';
import {boundedTerrainRise} from '../m6-terrain-composition.mjs';
import {SCENE_VERSION} from './observed-scene-intent.mjs';
import {TERRAIN_INTENT_VERSION,TERRAIN_MATERIALS} from './terrain-intent.mjs';
import {SPECIMEN_VERSION,SPECIMEN_KINDS} from './specimen-intent.mjs';
import {drawSpecimen,specimenCost} from './specimen-geometry.mjs';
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
// M13 ground materials are display-only observations. They neither imply
// actual landscape/source type nor replace the original height and support.
// Each score is independent; null never enters either numerator or denominator.
export const GROUND_MATERIAL_KEYS=TERRAIN_MATERIALS;
const GROUND_PALETTE=Object.freeze({
 grass:[.37,.59,.38],rock:[.52,.52,.55],sand:[.86,.70,.42],
 snow:[.94,.95,.98],ice:[.47,.77,.87],spring:[.26,.63,.74]
});
const scoreOK=x=>F(x)&&x>=0&&x<=1,rgbOK=x=>Array.isArray(x)&&x.length===3&&x.every(scoreOK);
function groundRows(layer){
 const map=new Map(),duplicates=new Set();
 for(const row of Array.isArray(layer.terrainIntent)?layer.terrainIntent:[]){
  if(!row||typeof row.id!=='string'||row.scaleSeconds!==layer.scaleSeconds||row.version!==TERRAIN_INTENT_VERSION||!row.scores)continue;
  if(map.has(row.id)){map.delete(row.id);duplicates.add(row.id);continue;}
  if(!duplicates.has(row.id))map.set(row.id,row);
 }
 return map;
}
export function newGroundAccumulator(){
 return {support:0,numerator:[0,0,0,0,0,0],valid:[0,0,0,0,0,0],leaf:[0,0,0],leafWeight:0,roughNumerator:0,roughValid:0};
}
// Caller supplies the very same accepted kernel weight used for terrain
// height/tint, not a second neighborhood or a renderer-dependent selection.
export function accumulateGroundMaterial(a,w,row){
 if(!F(w)||w<0||w>1)throw Error('invalid ground material support');
 a.support+=w;if(!row||w===0)return;
 for(let i=0;i<GROUND_MATERIAL_KEYS.length;i++){const v=row.scores?.[GROUND_MATERIAL_KEYS[i]];if(scoreOK(v)){a.numerator[i]+=w*v;a.valid[i]+=w;}}
 const grass=row.scores?.grass;
 if(scoreOK(grass)&&grass>0&&rgbOK(row.leafColor)){const q=w*grass;a.leafWeight+=q;for(let k=0;k<3;k++)a.leaf[k]+=row.leafColor[k]*q;}
 if(scoreOK(row.roughness)){a.roughNumerator+=w*row.roughness;a.roughValid+=w;}
}
function resetGroundAccumulator(a){
 a.support=0;a.numerator.fill(0);a.valid.fill(0);a.leaf.fill(0);a.leafWeight=0;a.roughNumerator=0;a.roughValid=0;return a;
}
export function finishGroundMaterial(a){
 const score=(n,v)=>v>0?C(n/v):null,coverage=v=>a.support>0?C(v/a.support):0;
 return {scores:a.valid.map((v,i)=>score(a.numerator[i],v)),coverage:a.valid.map(coverage),
   leafColor:a.leafWeight>0?a.leaf.map(v=>C(v/a.leafWeight)):null,
   roughness:score(a.roughNumerator,a.roughValid),roughnessCoverage:coverage(a.roughValid),support:a.support};
}
// Compact temporary field for the second (paint-only) pass. Double precision
// retains the exact support arithmetic. Diagnostic objects are opt-in.
const GROUND_SAMPLE_WIDTH=18;
function storeGroundSample(out,k,a){
 const i=k*GROUND_SAMPLE_WIDTH;
 out.set(a.numerator,i);out.set(a.valid,i+6);out.set(a.leaf,i+12);
 out[i+15]=a.leafWeight;out[i+16]=a.roughNumerator;out[i+17]=a.roughValid;
}
function readGroundSample(buf,k,support,a){
 const i=k*GROUND_SAMPLE_WIDTH;
 a.support=support;
 for(let q=0;q<6;q++){a.numerator[q]=buf[i+q];a.valid[q]=buf[i+6+q];}
 for(let q=0;q<3;q++)a.leaf[q]=buf[i+12+q];
 a.leafWeight=buf[i+15];a.roughNumerator=buf[i+16];a.roughValid=buf[i+17];
 return finishGroundMaterial(a);
}
const smooth=(a,b,x)=>{const t=C((x-a)/(b-a));return t*t*(3-2*t);};
function surfacePattern(k,[x,y,z],roughness){
 // Spatial phase is fixed in world coordinates, including seam/poles, and
 // independent of row order, screen zoom, and time. These are material
 // drawing marks, not measured additional evidence or a physical normal.
 const s=(a,b,c)=>Math.sin(a*x+b*y+c*z),fine=s(1.41,1.17,1.23),grain=s(.89,-1.23,1.49)*fine;
 if(k==='grass')return .045*fine+.038*grain;
 if(k==='rock')return .09*s(.6,.77,1.11)+.09*grain*(.55+.45*(roughness??.5));
 if(k==='sand')return .075*s(.47,.33,.72)+.025*fine;
 if(k==='snow')return .025*fine+.015*grain;
 if(k==='ice')return .055*s(.42,.84,1.27)+.075*Math.pow(Math.max(0,s(.4,1.12,.62)),5);
 return .08*s(.23,.48,.76)+.13*Math.pow(Math.max(0,s(.81,.54,-.61)),7);
}
export function paintGroundMaterial(base,m,point,{slope=0}={}){
 if(!m||m.support<=0)return {color:base,effective:[0,0,0,0,0,0]};
 const relative=m.scores.map((v,i)=>v===null?0:v*m.coverage[i]);
 // Suppress visible water sheen on steep surfaces; score and support remain
 // available in diagnostics. No global sea-level, excavation or displacement.
 relative[5]*=1-smooth(.10,.40,slope);
 const total=relative.reduce((a,v)=>a+v,0),support=C(m.support),effective=relative.map(v=>v*support);
 // The diagnostic contribution includes bounded geometric support; it is
 // independent of artistic color enhancement used for legibility.
 if(total<=0)return {color:base,effective};
 const peak=Math.max(...relative),mix=support*C(peak*1.28,0,.95),roughness=m.roughness===null?null:m.roughness*m.roughnessCoverage;
 let tint=[0,0,0];
 for(let i=0;i<GROUND_MATERIAL_KEYS.length;i++){
  if(relative[i]===0)continue;
  const k=GROUND_MATERIAL_KEYS[i];let col=GROUND_PALETTE[k];
  if(k==='grass'&&m.leafColor)col=add(mul(col,.32),mul(m.leafColor,.68));
  const pattern=surfacePattern(k,point,roughness),shade=1+pattern;
  // Soft chromatic transitions; no global rank or forced exclusive biome.
  tint=add(tint,mul(col.map(v=>C(v*shade)),relative[i]/total));
 }
 return {color:add(mul(base,1-mix),mul(tint,mix)),effective};
}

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
export function buildObservedGlobe(layer,{segments=64,rings=32,mode='outside',detail='full',decorations=false,selected=null,decorationBudget=null,decorationFilter='all',specimenBudget=null,skyBudget=undefined,threads=false,threadBudget=2600,terrainIndex=true,terrainDiagnosticsRows=false}={}){
 if(layer?.scene?.version!==SCENE_VERSION||layer.scene.scaleSeconds!==layer.scaleSeconds||!Number.isInteger(segments)||segments<16||segments>128||!Number.isInteger(rings)||rings<8||rings>64||!['outside','inside','garden'].includes(mode)||!['full','medium','low'].includes(detail))throw Error('invalid globe mesh parameters or scene intent');
 const garden=mode==='garden',dir=mode==='inside'?-1:1,forms=new Map(layer.scene.nodes.map(n=>[n.id,n.form])),owners=[],terrainRows=groundRows(layer),hasTerrainIntent=Array.isArray(layer.terrainIntent);
 for(const n of [...layer.nodes].sort((a,b)=>cmp(a.id,b.id))){
  const f=forms.get(n.id);if(!f||!n.comparable||!n.position.every(F))continue;
  const frame=globeFrame(n.position[0],n.position[2]);
  const macro=layer.scaleSeconds===1?null:macroTerrainParameters(f,layer.scaleSeconds),base=tint(f),paint=macro?add(mul(base,.66),mul(hsl(f.color),.34)):base;
  owners.push({id:n.id,node:n,frame,form:f,color:paint,angular:.055+.12*f.radius,cosAngular:Math.cos(.055+.12*f.radius),macro,terrain:terrainRows.get(n.id)??null});
 }
 const sharedMaterial=hasTerrainIntent?newGroundAccumulator():null;
 const ground=owners.filter(o=>o.node.zone!=='sky'),supportIndex=garden?createPlanarTerrainSupportIndex(ground,{radius:R,enabled:terrainIndex}):createTerrainSupportIndex(ground,{enabled:terrainIndex});
 function field(radial,includeMaterials=false){
  let max=0,total=0,wSum=0,col=[0,0,0];const material=sharedMaterial&&includeMaterials?resetGroundAccumulator(sharedMaterial):null;
  const candidates=garden?supportIndex.candidates(radial[0],radial[2]):supportIndex.candidates(radial);
  for(const o of candidates){let w,term;const sample=garden?normalize([radial[0]-o.node.position[0],R,radial[2]-o.node.position[2]]):radial,frame=garden?{radial:[0,1,0],east:[1,0,0],north:[0,0,1]}:o.frame;if(o.macro){const q=macroTerrainSample(frame,o.macro,sample);if(!q)continue;({w,term}=q);}else{const cosine=C(dot(frame.radial,sample),-1,1);if(cosine<o.cosAngular)continue;const angle=Math.acos(cosine);if(angle>=o.angular)continue;w=(1-(angle/o.angular)**2)**2;term=w*o.form.rise*1.9;}max=Math.max(max,term);total+=term;wSum+=w;col=add(col,mul(o.color,w));if(material)accumulateGroundMaterial(material,w,o.terrain);}
  const h=boundedTerrainRise(max,total),mix=C(wSum,0,1);
  let color=wSum>0?add(mul(BED,1-mix),mul(col,mix/wSum)):BED;
  if(layer.scaleSeconds!==1&&wSum>0){const snow=C(h/5)*.16; color=add(mul(color,1-snow),mul([.94,.95,.91],snow));}
  return {height:h,support:wSum,color,material};
 }
 const pos=[],colors=[],indices=[],heights=[],supports=[],sampleCount=(segments+1)*(rings+1),materialSamples=hasTerrainIntent?new Float64Array(sampleCount*GROUND_SAMPLE_WIDTH):null;
 for(let j=0;j<=rings;j++){const z=(j/rings*2-1)*EXTENT;for(let i=0;i<=segments;i++){const x=(i/segments*2-1)*EXTENT,v=garden?[x,0,z]:globeFrame(x,z).radial,f=field(v,true);pos.push(...(garden?[x,f.height,z]:mul(v,R+dir*f.height)));colors.push(...f.color);heights.push(f.height);supports.push(f.support);if(materialSamples)storeGroundSample(materialSamples,j*(segments+1)+i,f.material);}}
 // Existing height, topology, support and owner anchors remain byte-for-byte
 // identical. The second pass affects paint only, using the displayed slope.
 const terrainMaterials=hasTerrainIntent?{keys:GROUND_MATERIAL_KEYS.slice(),...(terrainDiagnosticsRows?{rows:[]}:{ }),summary:null}:null;
 if(terrainMaterials){
  const stride=segments+1,summary=Object.fromEntries(GROUND_MATERIAL_KEYS.map(k=>[k,{valid:0,coverageSum:0,displayContribution:0,dominant:0,pure:0}]));let supported=0,measured=0;
  const vertex=(i,j)=>C(j,0,rings)*stride+(garden?C(i,0,segments):((i%segments)+segments)%segments);
  const sourcePoint=(i,j)=>{const x=(i/segments*2-1)*EXTENT,z=(j/rings*2-1)*EXTENT;return garden?[x,0,z]:mul(globeFrame(x,z).radial,R);};
  for(let j=0;j<=rings;j++)for(let i=0;i<=segments;i++){
   const k=j*stride+i,m=readGroundSample(materialSamples,k,supports[k],sharedMaterial),p=sourcePoint(i,j);let slope=0;
   if(m.scores[5]>0&&m.coverage[5]>0)for(const [di,dj] of [[-1,0],[1,0],[0,-1],[0,1]]){const v=vertex(i+di,j+dj),vj=Math.floor(v/stride),vi=v%stride,q=sourcePoint(vi,vj),d=Math.hypot(...p.map((x,l)=>x-q[l]));if(d>1e-6)slope=Math.max(slope,Math.abs(heights[k]-heights[v])/d);}
   const painted=paintGroundMaterial(colors.slice(k*3,k*3+3),m,p,{slope});for(let q=0;q<3;q++)colors[k*3+q]=painted.color[q];
   if(terrainDiagnosticsRows)terrainMaterials.rows.push({scores:m.scores,coverage:m.coverage,leafColor:m.leafColor,roughness:m.roughness,roughnessCoverage:m.roughnessCoverage,effective:painted.effective});
   if(m.support<=0)continue;supported++;if(m.scores.some(v=>v!==null))measured++;
   const peak=Math.max(...painted.effective);for(let q=0;q<6;q++){const a=summary[GROUND_MATERIAL_KEYS[q]],v=painted.effective[q];if(m.scores[q]!==null)a.valid++;a.coverageSum+=m.coverage[q];a.displayContribution+=v;if(v>=.65)a.pure++;if(v>0&&v===peak)a.dominant++;}
  }
  terrainMaterials.summary={supportedSamples:supported,measuredSamples:measured,sampleCount,byMaterial:summary,meaning:'display grid samples, not area or physical terrain estimates; effective contribution=score×valid coverage×bounded geometric support (spring additionally slope-gated); dominant ties may overlap'};
 }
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
 // Three independent blue botanical studies share the appearance toggle and
 // filter, but have their own triangle allowance/reports. Preserve existing
 // decorations, acoustic anchors and owner IDs. No cross-scale plant inference.
 const knownSpecimens=new Map(),duplicateSpecimens=new Set();let refusedSpecimens=0;
 for(const d of Array.isArray(layer.specimenIntent)?layer.specimenIntent:[]){
  if(layer.scaleSeconds!==1||d?.scaleSeconds!==layer.scaleSeconds||d?.version!==SPECIMEN_VERSION||!SPECIMEN_KINDS.includes(d?.kind)||d.status!=='eligible')continue;
  const o=byOwner.get(d.ownerId),e=d.evidence?.support;
  if(!o||o.node.zone==='sky'||d.sourceHash!==o.node.sourceHash||!e||e.sourceHash!==o.node.sourceHash||e.startFrame!==o.node.startFrame||e.endFrame!==o.node.endFrame||e.comparisonDomain!==o.node.comparisonDomain){refusedSpecimens++;continue;}
  const key=JSON.stringify([d.ownerId,d.kind]);if(knownSpecimens.has(key)){knownSpecimens.delete(key);duplicateSpecimens.add(key);refusedSpecimens++;continue;}
  if(!duplicateSpecimens.has(key))knownSpecimens.set(key,d);
 }
 const specimenRows=[...knownSpecimens.values()],activeSpecimens=specimenRows.filter(d=>decorationFilter==='all'||d.kind===decorationFilter),specimenAllowance=specimenBudget??Math.min(budget,SPECIMEN_KINDS.includes(decorationFilter)?budget:detail==='full'?3200:detail==='medium'?1800:900);
 const specimenChoice=planDecorationLod(activeSpecimens,selected,decorations?specimenAllowance:0,detail,specimenCost,'marker'),specimenAnchors=[],specimenLods={};let specimenTriangles=0;
 for(const {row:d,detail:ornamentDetail} of specimenChoice.shown){
  const o=byOwner.get(d.ownerId),p=d.parameters; if(!p||!F(p.width)||p.width<=0||p.width>3||!F(p.height)||p.height<=0||p.height>3){refusedSpecimens++;continue;}
  const {radial,east,north}=garden?{radial:[0,1,0],east:[1,0,0],north:[0,0,1]}:o.frame,angle=stableAngle(o.id)+(SPECIMEN_KINDS.indexOf(d.kind)+.5)*2*PI/5,distance=o.form.radius*.9*1.6+p.width/2+.22,offset=add(mul(east,Math.cos(angle)*distance),mul(north,Math.sin(angle)*distance));
  const rr=garden?[0,1,0]:normalize(add(mul(radial,R),offset)),heading=garden?[1,0,0]:normalize(add(east,mul(rr,-dot(east,rr)))),across=garden?[0,0,1]:normalize(cross(rr,heading)),surface=garden?null:(meshSurfaceRadius(rr,segments,rings,pos)??(R+dir*field(rr).height));
  const dx=garden?C(o.node.position[0]+offset[0],-EXTENT,EXTENT):0,dz=garden?C(o.node.position[2]+offset[2],-EXTENT,EXTENT):0,base=garden?[dx,meshPlanarHeight(dx,dz,segments,rings,pos)+.012,dz]:mul(rr,surface+dir*.012);
  const local=(x,y,z)=>add(base,add(add(mul(heading,x),mul(across,z)),mul(rr,dir*y))),emitted=[];
  // One refused/malformed exhibit cannot damage the rest of the world.
  try{drawSpecimen({kind:d.kind,parameters:p,detail:ornamentDetail,local,emit:(a,b,c,color)=>emitted.push({p:[a,b,c],color,id:o.id,role:'acoustic-decoration',motif:d.kind})});}
  catch{refusedSpecimens++;continue;}
  if(!emitted.length||emitted.some(t=>!t.p.every(v=>v.every(F))||!rgbOK(t.color))){refusedSpecimens++;continue;}
  for(const t of emitted)tris.push(t);specimenTriangles+=emitted.length;specimenLods[ornamentDetail]=(specimenLods[ornamentDetail]??0)+1;
  const anchor={ownerId:o.id,motif:d.kind,detail:ornamentDetail,position:base,pickPosition:local(0,ornamentDetail==='marker'?.055:p.height*.55,0),radial:rr};
  specimenAnchors.push(anchor);decorationAnchors.push(anchor);
 }
 const specimenSummary={enabled:!!decorations,eligible:specimenChoice.eligible,eligibleAll:specimenRows.length,filter:decorationFilter,shown:specimenAnchors.length,markers:specimenLods.marker??0,triangles:specimenTriangles,budget:specimenAllowance,lods:specimenLods,refused:refusedSpecimens,byKind:Object.fromEntries(SPECIMEN_KINDS.map(k=>[k,{eligible:specimenRows.filter(r=>r.kind===k).length,shown:specimenAnchors.filter(a=>a.motif===k).length}]))};
 const groundMax=Math.max(...heights);
 const surfaceClearance=p=>{
  if(garden){if(Math.abs(p[0])>EXTENT||Math.abs(p[2])>EXTENT)return null;return p[1]-meshPlanarHeight(p[0],p[2],segments,rings,pos);}
  const len=Math.hypot(...p);if(!(len>0&&F(len)))return null;const r=p.map(x=>x/len);
  // Sufficient global bound; subtract margin for faceted sphere if outside.
  const safe=dir===-1?R-groundMax-len-.22:len-R-groundMax;
  if(safe>=.25)return safe;
  const v=meshSurfaceRadius(r,segments,rings,pos);
  return F(v)?dir*(len-v):null;
 };
 const sky=buildSkyHabitats({layer,owners,anchors,mode,detail,enabled:decorations,filter:decorationFilter,selected,budget:skyBudget,surfaceClearance});
 // Replace only visible old main sky glyphs. Exact owner anchors, stereo
 // overlays, acoustic threads and all ground mesh remain unchanged.
 const skyShown=new Set(sky.anchors.map(a=>a.ownerId));
 if(skyShown.size){let index=0;for(const t of tris){if(skyShown.has(t.id)&&(!t.role||t.role==='macro-form'))continue;tris[index++]=t;}tris.length=index;tris.push(...sky.objects);decorationAnchors.push(...sky.anchors);}
 const threadSummary=buildAcousticThreads(layer,anchors,{enabled:threads,selected,mode,triangleBudget:threadBudget,surface:r=>garden?meshPlanarHeight(r[0],r[2],segments,rings,pos):(meshSurfaceRadius(r,segments,rings,pos)??(R+dir*field(r).height)),emit:(a,b,c,color,q)=>tris.push({p:[a,b,c],color,id:null,role:'acoustic-thread',edge:[q.a,q.b]})});
 return {version:MESH_VERSION,threadSummary,terrainDiagnostics:supportIndex.stats(),scaleSeconds:layer.scaleSeconds,mode,detail,radius:garden?EXTENT:R,segments,rings,terrain:{positions:pos,colors,indices,heights,supports,...(terrainMaterials?{materials:terrainMaterials}:{})},objects:tris,anchors,decorationAnchors,decorationSummary,specimenAnchors,specimenSummary,skyAnchors:sky.anchors,skySummary:sky.summary,skyExtent:sky.extent,stereoOwners,macroFamilies,geometryMeaning:garden?'editorial planar garden projection, same-scale supports, no acoustic distance inferred':'editorial 3D scene, supported same-scale observations; neutral sphere elsewhere; no acoustic distance inferred'};
}
