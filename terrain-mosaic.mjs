import {M6_MACRO_RULES,macroCharacterContribution,composeMacroCharacterRise,geometryGroupIds} from './m6-macro-landscape.mjs';
import {visualRecipe} from './scene-intent.mjs';
import {TERRAIN_COMPOSITION_VERSION,TERRAIN_COMPOSITION_RULES,kernelContribution,boundedTerrainRise} from './m6-terrain-composition.mjs';
import * as THREE from './vendor/three.module.min.js';

// The surface is an interpretation of finite observed ground footprints,
// not a graph of acoustic relations or a geographic elevation survey.
// All materials/geometries are owned by this group and may be disposed safely.
export const MOSAIC_TERRAIN_VERSION='soundrium.terrain-mosaic.v1';
export const MOSAIC_RECIPE_VERSION='soundrium.world-recipe.m2.2-mosaic-v1';
const EXTENT = 43;
const CELLS = 100;
const SIDE = CELLS + 1;
const DELTA = (2 * EXTENT) / CELLS;
const WATER_Y = -0.08;
const BED_Y = -0.47;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;

const STYLES = {
  garden: {
    base: '#a0c5bb', seaNear: '#afd4d2', seaFar: '#e9e3c7', edge: '#d2d9ba',
    pigments: ['#73916e','#9aac78','#b9c69a','#d7cba2','#a88b91','#7897a6'],
    summit: '#f0e8c7', shadow: '#748c7a', glow: '#a4b79f',
  },
  abstract: {
    base: '#a4b4d1', seaNear: '#adcbd9', seaFar: '#e5d9ec', edge: '#c4d1e1',
    pigments: ['#627ca5','#83afbc','#a3c9bb','#d0c7dc','#b89bbd','#737baf'],
    summit: '#ece8f5', shadow: '#74819c', glow: '#a4b2cb',
  },
};
function pigment(palette, t, out) {
  const u = clamp(t,0,1)*(palette.length-1);
  const k = Math.min(palette.length-2,Math.floor(u));
  return out.copy(palette[k]).lerp(palette[k+1],u-k);
}
function finite(n) {
  return Number.isFinite(n.x) && Number.isFinite(n.z) &&
    (n.y === undefined || Number.isFinite(n.y));
}
const unit = (v, fallback) => Number.isFinite(v)?clamp(v,0,1):fallback;
const angleWrap = a => ((a/(Math.PI*2))%1+1)%1;
const smooth = t => t*t*(3-2*t);
function bandContour(node, lens) {
  // An angular glyph of the measured Texture distribution, not an azimuth estimate.
  // Detailed distributions are grouped to 8 contiguous bands; existing coarse lens
  // is already 8 bands. Never interpret a spectrum as physical bearings.
  let src = lens==='coarse' ? node.coarse : node.detail;
  if ((!Array.isArray(src)&&!ArrayBuffer.isView(src)) || ![8,32].includes(src.length) ||
      !Array.from(src).every(v=>Number.isFinite(v)&&v>=0)) return null;
  const max=Math.max(...src);if(max<=0)return null;
  const b=Array(8).fill(0),stride=src.length/8;
  for(let i=0;i<src.length;i++)b[Math.floor(i/stride)]+=src[i]/max;
  const hi=Math.max(...b);return b.map(v=>Math.sqrt(v/hi));
}
function contourAt(bands,angle) {
  if(!bands)return .5;
  const u=angleWrap(angle)*bands.length,i=Math.floor(u);
  return mix(bands[i],bands[(i+1)%bands.length],smooth(u-i));
}

const MATERIALS=['forest','snow','crystal','shore','neutral'];
const SWATCHES={
 garden:{forest:['#3f7452','#83b45b','#cce5a1'],snow:['#547a9f','#a4c9e0','#ffffff'],crystal:['#67509a','#65bccb','#ffe095'],shore:['#3d8197','#78ccbe','#f2d49b']},
 abstract:{forest:['#407d77','#79b4a0','#d1e7ad'],snow:['#637eac','#b5d5ed','#fff9f4'],crystal:['#674bb0','#85bff3','#ffe0a5'],shore:['#478da9','#9fd3d7','#eed3c7']}
};
const gates=(a,b,t)=>{const q=clamp((t-a)/(b-a),0,1);return smooth(q)};
/** Only consume the recipe's exact validated measurement-derived weights.
 * Missing/foreign recipes stay on neutral original-paper appearance. */
export function terrainMaterialRecipe(n){
 const recipe=visualRecipe(n);
 // M6 has two separate writers. Relief consumes only the individual transfer
 // (plus the original individual geometry/Shape/Texture/Motion terms in
 // landscapeAt); pigments consume only the bounded contextual transfer.
 // Neither branch can recover a missing individual from old mixed weights.
 if(recipe?.m6){
  const m=recipe.m6;if(m.version!=='soundrium.visual-affinity.v0')throw new TypeError('Unsupported M6 visual affinity');
  const names=MATERIALS.slice(0,4),valid=w=>!!w&&names.every(k=>Number.isFinite(w[k])&&w[k]>=0&&w[k]<=1)&&Math.abs(names.reduce((s,k)=>s+w[k],0)-1)<1e-6;
  const neutral={forest:0,snow:0,crystal:0,shore:0,neutral:1},asWeights=w=>({...Object.fromEntries(names.map(k=>[k,w[k]])),neutral:0});
  const a=m.affinity,own=valid(a?.individual)?asWeights(a.individual):null;
  const mix=a?.contextMix, contextual=own&&valid(a?.contextual)&&Number.isFinite(mix)&&mix>=0&&mix<=.35?asWeights(a.contextual):null;
  const micro=recipe.micro&&['H','P','R'].every(k=>Number.isFinite(recipe.micro[k])&&recipe.micro[k]>=0&&recipe.micro[k]<=1)&&Math.abs(recipe.micro.H+recipe.micro.P+recipe.micro.R-1)<1e-5?{...recipe.micro}:null;
  // This is the existing *individual* Motion witness; never context averaged.
  const tv=recipe.mosaic?.evidence?.meanTV;
  return {m6:true,supported:!!own,pigmentSupported:!!contextual,individualWeights:own,
    reliefWeights:own??neutral,weights:contextual??neutral,visualWeights:contextual??neutral,
    context:contextual?{mix,usedNeighbors:a.usedNeighbors??[]}:null,variant:recipe.mosaic?.variant??null,
    micro,motionTV:Number.isFinite(tv)&&tv>=0&&tv<=1?tv:null};
 }
 const w=recipe?.version===MOSAIC_RECIPE_VERSION?recipe.mosaic?.weights:null;
 if(!w||!MATERIALS.slice(0,4).every(k=>Number.isFinite(w[k])&&w[k]>=0&&w[k]<=1)||Math.abs(MATERIALS.slice(0,4).reduce((a,k)=>a+w[k],0)-1)>1e-6)return {weights:{forest:0,snow:0,crystal:0,shore:0,neutral:1},visualWeights:{forest:0,snow:0,crystal:0,shore:0,neutral:1},supported:false};
 const names=MATERIALS.slice(0,4),raw=Object.fromEntries(names.map(k=>[k,w[k]]));
 // Engine weights are already contrast-shaped; consume them exactly, no
 // second affinity or hidden classifier. H/P/R are independent surface marks.
 const micro=recipe.micro&&['H','P','R'].every(k=>Number.isFinite(recipe.micro[k])&&recipe.micro[k]>=0&&recipe.micro[k]<=1)&&Math.abs(recipe.micro.H+recipe.micro.P+recipe.micro.R-1)<1e-5?{...recipe.micro}:null;
 const tv=recipe.mosaic.evidence?.meanTV,own=recipe.mosaic.individualWeights,context=recipe.mosaic.context;
 const individual=own&&names.every(k=>Number.isFinite(own[k])&&own[k]>=0&&own[k]<=1)&&Math.abs(names.reduce((s,k)=>s+own[k],0)-1)<1e-6?Object.fromEntries(names.map(k=>[k,own[k]])):{...raw};
 const witnesses=Array.isArray(context?.usedNeighbors)?context.usedNeighbors.filter(v=>v&&typeof v.id==='string'&&Number.isFinite(v.d)&&Number.isFinite(v.influence)).map(v=>({id:v.id,d:v.d,influence:v.influence})):[];
 return {individualWeights:individual,context:witnesses.length?{lens:context.lens,domain:context.domain,mix:context.mix,usedNeighbors:witnesses}:null,weights:{...raw,neutral:0},visualWeights:{...raw,neutral:0},supported:true,variant:recipe.mosaic.variant??null,micro,motionTV:Number.isFinite(tv)&&tv>=0&&tv<=1?tv:null};
}
function materialRelief(n,r,core,sector,stratum,theta,lamination){
 const W=n.material.reliefWeights??n.material.visualWeights;
 if(!n.material.supported)return 1;
 const broad=1-r,crest=.5+.5*Math.cos(theta*3+(n.centroid??.5)*3.2),line=lamination===null?.5:lamination;
 // Independent measured-combination weights, not geographic altitude/water.
 // Forest is a rounded rolling hill; snow steepens and raises the peak;
 // crystal adds angular ridges; shore lowers the centre into a wet bowl.
 const forest=.91+.10*Math.sin(Math.PI*r)+.045*sector;
 const snow=1.12+.46*Math.pow(broad,1.25)+.12*crest*Math.sin(Math.PI*r);
 const crystal=.98+.28*crest*Math.sin(Math.PI*r)+.18*line*stratum+(n.material.motionTV===null?0:.07*n.material.motionTV*crest*broad);
 const shore=.18+.50*gates(0,.68,r)+.11*Math.sin(Math.PI*r);
 return clamp(W.forest*forest+W.snow*snow+W.crystal*crystal+W.shore*shore+W.neutral,.16,1.62);
}
function materialPigment(n,sample,pal,out,old){
 // An absent M6 observer is a neutral paper pigment, not the legacy palette
 // inferred from an incomplete or missing four-way transfer.
 if(n.material.m6&&!n.material.pigmentSupported)return out.set('#d7d3c9');
 if(!n.material.supported)return out.copy(old);
 const W=n.material.visualWeights,{radial:r,sector,stratum,lamination}=sample;
 const summit=clamp(sample.w,0,1),c=new THREE.Color(),part=new THREE.Color();
 // Leaf greens: interlaced ridged moss. Snow is a true local summit cap
 // of the illustrative relief, not inferred snow, weather or temperature.
 part.copy(pal.forest[0]).lerp(pal.forest[1],.28+.45*stratum+.14*sector).lerp(pal.forest[2],.13*summit);
 c.copy(part).multiplyScalar(W.forest);
 const snowLine=.50-.20*W.snow+(n.contrast===null?0:.10*n.contrast);
 const snowCover=gates(snowLine,snowLine+.22,summit);
 part.copy(pal.snow[0]).lerp(pal.snow[1],.33+.30*sector).lerp(pal.snow[2],snowCover);
 c.add(part.multiplyScalar(W.snow));
 const vein=Math.pow(.5+.5*Math.cos(r*7*Math.PI*2),10)*(lamination??0);
 part.copy(pal.crystal[0]).lerp(pal.crystal[1],.25+.28*sector+.15*stratum).lerp(pal.crystal[2],clamp(.13+.60*vein+.38*summit*sector+(n.material.motionTV??0)*.10*sector,0,1));
 c.add(part.multiplyScalar(W.crystal));
 const shoreEdge=gates(.45,.95,r),shallow=1-gates(.15,.85,r);
 part.copy(pal.shore[0]).lerp(pal.shore[1],.35+.45*shallow).lerp(pal.shore[2],.75*shoreEdge);
 c.add(part.multiplyScalar(W.shore));
 // Optional H/P/R only on surface pigment; no unsupported component,
 // source count, extra support or cumulative aging. Continuous static marks.
 const hp=n.material.micro;
 if(hp){
   const continuity=Math.pow(.5+.5*Math.cos(r*5*Math.PI*2),7);
   const transient=Math.pow(.5+.5*Math.cos(r*9*Math.PI*2+sector*2.8),14);
   const grain=.5+.5*Math.sin(r*113+sector*27.2+stratum*4.6);
   c.lerp(pal.forest[2],.09*hp.H*continuity);
   c.lerp(pal.crystal[2],.13*hp.P*transient);
   c.lerp(pal.snow[0],.065*hp.R*grain);
 }
 out.copy(c).lerp(old,W.neutral);return out;
}

function nodeTerrain(n,lens) {
  const geo=n.geometry??{},shape=n.observers?.shape??null,recipe=visualRecipe(n);
  // Keep missing Shape distinguishable: only measured fields modulate asymmetry.
  const entropy=unit(geo.spectralEntropy,unit(recipe?.entropy,.5));
  const centroid=unit(geo.spectralCentroid,unit(n.palette,.5));
  const spread=unit(Number.isFinite(geo.spectralSpread)?2*geo.spectralSpread:recipe?.spread,.5);
  const contrast=Number.isFinite(shape?.contrast)?unit(shape.contrast,0):null;
  const balance=Number.isFinite(shape?.earlyLate)?clamp(shape.earlyLate,-1,1):null;
  const tSpread=Number.isFinite(shape?.temporalSpread)?clamp(shape.temporalSpread*3,0,1):null;
  const horizon=n.zone==='horizon';
  const bands=bandContour(n,lens);
  // Fixed bounded footprint. Texture specifies contour and proportions; shape
  // modulates only local relief. Rotation is a chosen mapping, never direction.
  const maxR=Math.min(EXTENT-35-.20,(horizon?7.1:5.8)*(1+.23*spread));
  const angle=centroid*Math.PI*2; 
  const peak=(horizon?clamp(2.65+n.y*.13,2.0,3.2):clamp(2.45+n.y*.065,1.65,2.55))
      * (1.15+1.60*(1-entropy)+.65*centroid);
  return {x:clamp(n.x,-35,35),z:clamp(n.z,-35,35),y:clamp(n.y??0,-12,12),horizon,
    id:String(n.id??''),entropy,centroid,spread,contrast,balance,tSpread,bands,maxR,angle,peak,material:terrainMaterialRecipe(n)};
}
function landscapeAt(n,dx,dz) {
  const ca=Math.cos(n.angle),sa=Math.sin(n.angle);
  const u=dx*ca+dz*sa,v=-dx*sa+dz*ca,theta=Math.atan2(v,u);
  const sector=contourAt(n.bands,theta);
  // All modulations contract the bounded radius; no extra islands or links.
  const aspect=.73+.26*n.spread;
  const ellipse=1/Math.sqrt(Math.cos(theta)**2+Math.sin(theta)**2/(aspect*aspect));
  const lobes=.67+.33*sector;
  const asym=n.balance===null?1:1-.10*Math.abs(n.balance)*(1-Math.sign(n.balance)*Math.cos(theta));
  const outer=n.maxR*ellipse*lobes*asym;
  const r=Math.hypot(dx,dz)/outer;
  if(r>=1)return null;
  const steepness=1.35+1.4*(1-n.entropy)+.38*(n.contrast??0);
  const core=Math.pow(1-r*r,steepness);
  // Contrast: a measured envelope-dependent ridge vs gentle plateau. No dBFS
  // becomes geographic altitude, and these normalized weights are not elevation.
  const sharp=(1-n.entropy)*(.7+.3*n.centroid);
  const ridge=1+.20*sharp*Math.cos(theta*2)*(1-r)*r;
  const terrFreq=2+4*n.entropy+2*n.centroid;
  const bands=.5+.5*Math.cos(2*Math.PI*terrFreq*r+1.4*sector);
  // Canonical band distribution also gives the local cross-section thin paper layers.
  // The radial ordering is a display choice; not a geological history or an angle measurement.
  const radialIndex=clamp(r,0,1)*7,ri=Math.floor(radialIndex),rf=radialIndex-ri;
  const lamination=n.bands?mix(n.bands[ri],n.bands[Math.min(7,ri+1)],smooth(rf)):null;
  const laminaCue=lamination===null?0:.065*(lamination-.5)*Math.sin(Math.PI*r);
  const terr=1+(.09+.13*n.entropy)*((bands-.5)*2)*Math.sin(Math.PI*r)+laminaCue;
  const shoulder=1+.19*(n.tSpread??0)*Math.sin(Math.PI*r)*(.4+.6*Math.cos(theta));
  return {w:core,peak:n.peak*ridge*terr*shoulder*materialRelief(n,r,core,sector,bands,theta,lamination),sector,radial:r,stratum:bands,lamination};
}
function noise2(x,z,salt) {
  // Smooth, deterministic brush texture; never adds support or large relief.
  return (Math.sin(5.13*x + 3.71*z + salt) +
          .52*Math.sin(9.17*x - 7.2*z + salt*.61)) / 1.52;
}
function meshFromGrid(heights, colors) {
  const positions = new Float32Array(SIDE*SIDE*3);
  const indices = new Uint16Array(CELLS*CELLS*6);
  let p=0, k=0;
  for(let j=0;j<SIDE;j++) {
    for(let i=0;i<SIDE;i++) {
      positions[p++]=-EXTENT+i*DELTA;
      positions[p++]=heights[j*SIDE+i];
      positions[p++]=-EXTENT+j*DELTA;
    }
  }
  for(let j=0;j<CELLS;j++) for(let i=0;i<CELLS;i++) {
    const a=j*SIDE+i,b=a+1,c=a+SIDE,d=c+1;
    indices[k++]=a;indices[k++]=c;indices[k++]=b;
    indices[k++]=b;indices[k++]=c;indices[k++]=d;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geo.setIndex(new THREE.BufferAttribute(indices,1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
function contextWater(style) {
  // Background, not evidence. Its size and palette have no node dependency.
  const extent=110, c=40, n=c+1;
  const pos=new Float32Array(n*n*3), clr=new Float32Array(n*n*3), idx=new Uint16Array(c*c*6);
  const near=new THREE.Color(style.seaNear), far=new THREE.Color(style.seaFar), col=new THREE.Color();
  let p=0,k=0;
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const x=-extent+2*extent*i/c, z=-extent+2*extent*j/c;
    pos[p]=x;pos[p+1]=WATER_Y;pos[p+2]=z;
    const t=clamp(Math.hypot(x,z)/extent,0,1);
    // Background gradients cue the horizon without implying data coverage.
    col.copy(near).lerp(far,t*.87);
    // Neutral paper-sea wash, constant across recordings and never interpreted as observations.
    const wash=.5+.5*Math.sin(z*.115+.55*Math.sin(x*.072))*.8;
    col.lerp(far,.08*wash);
    col.r=clamp(col.r+.014*Math.sin(x*.28+z*.07),0,1);
    col.g=clamp(col.g+.012*Math.sin(x*.28+z*.07),0,1);
    col.b=clamp(col.b+.018*Math.sin(x*.28+z*.07),0,1);
    clr[p++]=col.r;clr[p++]=col.g;clr[p++]=col.b;
  }
  for(let j=0;j<c;j++)for(let i=0;i<c;i++) {
    const a=j*n+i,b=a+1,u=a+n,d=u+1;
    idx[k++]=a;idx[k++]=u;idx[k++]=b;idx[k++]=b;idx[k++]=u;idx[k++]=d;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('color',new THREE.BufferAttribute(clr,3));geo.setIndex(new THREE.BufferAttribute(idx,1));
  geo.computeBoundingSphere();
  const material=new THREE.MeshBasicMaterial({vertexColors:true,fog:true,toneMapped:false});
  const mesh=new THREE.Mesh(geo,material);
  mesh.name='non-observed horizon water';
  mesh.userData={evidence:false,kind:'context-water',presentation:'paper-sea-wash-v1'};
  return mesh;
}

/** Build locally supported organic terrain, retaining no references to caller data. */
export function buildTerrain(world,style='garden',{macroEnabled=true}={}) {
  const mode=style==='abstract'?'abstract':'garden';
  const s=STYLES[mode];
  const g=new THREE.Group();g.name=`terrain:${mode}`;
  const lens=world?.stats?.lens??'detail';
  const worldNodes=Array.isArray(world?.nodes)?world.nodes:[];
  // New M6 appearance only. Existing saved appearance recipes continue to
  // run the exact old average. Empty geometry stays neutral in either mode.
  // An upper-only M6 observation also selects the new empty composition.
  const m6=worldNodes.some(n=>!!visualRecipe(n)?.m6);
  if(m6){
    const ids=new Set();
    for(const n of worldNodes){
      if(!n||n.id==null||ids.has(String(n.id)))throw new TypeError('Invalid or duplicate M6 observation ID');
      ids.add(String(n.id));
    }
  }
  const nodes=worldNodes
    .filter(n=>n&&finite(n)&&n.valid!==false&&n.valid!==0&&n.valid!==null&&!n.notComparable&&
      (n.zone==='ground'||n.zone==='horizon'))
    .map(n=>nodeTerrain(n,lens))
    .sort((a,b)=>a.x-b.x||a.z-b.z||a.y-b.y||Number(a.horizon)-Number(b.horizon)||
      a.centroid-b.centroid||a.entropy-b.entropy||a.spread-b.spread||
      (m6?(a.id<b.id?-1:a.id>b.id?1:0):a.id.localeCompare(b.id)));
  const count=SIDE*SIDE, weights=new Float64Array(count), product=new Float64Array(count).fill(1),
    elevations=new Float64Array(count), rgb=new Float64Array(count*3), heights=new Float32Array(count),
    colors=new Float32Array(count*3), materialAccum=MATERIALS.map(()=>new Float64Array(count)), materialGrid=MATERIALS.map(()=>new Float32Array(count)), owner=new Int32Array(count).fill(-1);
  const kernelMax=m6?new Float64Array(count):null,kernelTotal=m6?new Float64Array(count):null;
  const macroPlan=m6&&macroEnabled?world.m6MacroPlan:null,macroCells=macroPlan?.regionalIntents?.length?new Array(count):null;
  const parent=Int32Array.from(nodes,(_,i)=>i);
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i};
  const unite=(a,b)=>{a=root(a);b=root(b);if(a!==b)parent[Math.max(a,b)]=Math.min(a,b)};
  const pigments=s.pigments.map(p=>new THREE.Color(p)), c=new THREE.Color();
  const mosaicPal=Object.fromEntries(Object.entries(SWATCHES[mode]).map(([k,v])=>[k,v.map(x=>new THREE.Color(x))]));
  const layerTop=new THREE.Color(s.summit), layerEdge=new THREE.Color(s.edge), layerDark=new THREE.Color(s.shadow);
  for(let ni=0;ni<nodes.length;ni++) {
    const n=nodes[ni], r=n.maxR;
    const minI=clamp(Math.floor((n.x-r+EXTENT)/DELTA),0,CELLS),maxI=clamp(Math.ceil((n.x+r+EXTENT)/DELTA),0,CELLS),
      minJ=clamp(Math.floor((n.z-r+EXTENT)/DELTA),0,CELLS),maxJ=clamp(Math.ceil((n.z+r+EXTENT)/DELTA),0,CELLS);
    for(let j=minJ;j<=maxJ;j++)for(let i=minI;i<=maxI;i++) {
      const x=-EXTENT+i*DELTA,z=-EXTENT+j*DELTA;
      const sample=landscapeAt(n,x-n.x,z-n.z);
      if(!sample||sample.w<=1e-12)continue;
      const {w,peak,sector,radial,stratum,lamination}=sample,ix=j*SIDE+i;
      if(owner[ix]>=0)unite(ni,owner[ix]);else owner[ix]=ni;
      weights[ix]+=w;product[ix]*=1-.95*w;elevations[ix]+=w*peak;
      if(m6){
        const e=kernelContribution(w,peak);
        kernelMax[ix]=Math.max(kernelMax[ix],e);
        kernelTotal[ix]+=e;
        if(macroCells){const f=macroCharacterContribution(macroPlan,n.id,sample,{theta:Math.atan2(z-n.z,x-n.x)-n.angle});if(f?.factor>0){const byWindow=macroCells[ix]??=new Map();byWindow.set(f.windowId,Math.max(byWindow.get(f.windowId)??0,f.factor));}}
      }
      // Locally varying pigments are drawn only where this observation supports
      // terrain. Hue comes from the selected Texture's spectral centroid.
      pigment(pigments,clamp(n.centroid+.18*(sector-.5)+.08*(stratum-.5),0,1),c);
      c.lerp(layerTop,.17*(1-radial)*stratum);
      if(lamination!==null){
        // A sharper paper cut edge in pigment only. Physical mesh and support remain identical.
        const layerLine=Math.pow(.5+.5*Math.cos(radial*7*Math.PI*2),11);
        c.lerp(layerTop,.14*lamination*Math.sin(Math.PI*radial));
        c.lerp(layerDark,.10*layerLine*lamination*radial);
      }
      c.lerp(layerDark,.10*(1-stratum)*Math.sin(Math.PI*radial));
      c.lerp(layerEdge,.36*Math.pow(radial,3));
      materialPigment(n,sample,mosaicPal,c,c.clone());
      for(let k=0;k<MATERIALS.length;k++)materialAccum[k][ix]+=w*n.material.visualWeights[MATERIALS[k]];
      rgb[3*ix]+=w*c.r;rgb[3*ix+1]+=w*c.g;rgb[3*ix+2]+=w*c.b;
    }
  }
  // Record the underlying pre-guard rise and support independently of any
  // later raster/contact cut. These are local render diagnostics, not acoustic
  // measurements or a claim that the final guarded mesh is monotone.
  const preGuardRise=m6?Float64Array.from(kernelMax,(max,i)=>boundedTerrainRise(max,kernelTotal[i])):null;
  const preGuardSupport=m6?Float64Array.from(product,v=>1-v):null;
  const postGuardRise=m6?preGuardRise.slice():null;
  // The continuous footprints can be spatially disjoint while raster triangles
  // join two adjacent positive vertices. Conservatively cut a bed vertex on
  // such edges unless the footprints share a sampled support vertex. Thus a
  // triangle cannot turn a projection-near location into a fabricated bridge.
  const gap=new Uint8Array(count);
  function guardEdge(a,b){
    if(owner[a]<0||owner[b]<0||root(owner[a])===root(owner[b]))return;
    const wa=1-product[a],wb=1-product[b];
    gap[wa<wb?a:wb<wa?b:Math.max(a,b)]=1;
  }
  for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++){
    const a=j*SIDE+i;
    if(i<CELLS)guardEdge(a,a+1);
    if(j<CELLS)guardEdge(a,a+SIDE);
    if(i<CELLS&&j<CELLS)guardEdge(a+1,a+SIDE);
  }
  let contactGuardCuts=0;
  for(let i=0;i<count;i++)if(gap[i]){weights[i]=0;product[i]=1;elevations[i]=0;owner[i]=-1;if(m6)postGuardRise[i]=0;contactGuardCuts++;}
  // Separate character layer is only written after original W3 guard cuts.
  // Keep the postGuardRise array as untouched base for audit and toggle.
  const macroRise=m6?new Float64Array(count):null;
  if(macroCells)for(let i=0;i<count;i++){
    if(!macroCells[i]||gap[i]||weights[i]<1e-12)continue;
    macroRise[i]=composeMacroCharacterRise(postGuardRise[i],[...macroCells[i]].map(([windowId,factor])=>({windowId,factor})),{support:1-product[i],guardCut:!!gap[i]});
  }
  const base=new THREE.Color(s.base), edge=new THREE.Color(s.edge), top=new THREE.Color(s.summit), shadow=new THREE.Color(s.shadow);
  const col=new THREE.Color();
  for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++) {
    const ix=j*SIDE+i, w=weights[ix], support=1-product[ix], x=-EXTENT+i*DELTA,z=-EXTENT+j*DELTA;
    if(w<1e-12) {
      heights[ix]=BED_Y;
      col.copy(base);
    } else {
      const core=elevations[ix]/w;
      // Saturating union of local kernels: clustered sites get modestly
      // higher relief but never add a long fabricated relation.
      const rise=m6?postGuardRise[ix]:support*(core+.35*clamp(Math.log1p(w),0,2));
      heights[ix]=BED_Y+rise+(m6?macroRise[ix]:0);
      for(let k=0;k<MATERIALS.length;k++)materialGrid[k][ix]=materialAccum[k][ix]/w;
      col.setRGB(rgb[3*ix]/w,rgb[3*ix+1]/w,rgb[3*ix+2]/w);
      // Edge wash and restrained top highlights reminiscent of paper gouache.
      col.lerp(edge,.34*Math.pow(1-support,1.4));
      col.lerp(top,.16*clamp(rise/5.0,0,1));
      col.lerp(shadow,.05+.035*noise2(x,z,mode==='garden'?13:31));
      const brush=.018*noise2(x,z,mode==='garden'?6:17);
      col.r=clamp(col.r+brush,0,1);col.g=clamp(col.g+brush,0,1);col.b=clamp(col.b+brush,0,1);
    }
    colors[ix*3]=col.r;colors[ix*3+1]=col.g;colors[ix*3+2]=col.b;
  }
  const surface=new THREE.Mesh(meshFromGrid(heights,colors),new THREE.MeshLambertMaterial({
    vertexColors:true,emissive:new THREE.Color(s.glow),emissiveIntensity:.095,fog:true,
  }));
  surface.name='locally-supported interpretation';
  surface.userData={evidence:true,kind:'ground-footprints',sourceNodeCount:nodes.length,physicalElevation:false,terrainRecipe:'texture-contour-v5-mosaic-pigment',contactGuardCuts};
  surface.receiveShadow=true;
  g.add(contextWater(s),surface);

  // Match the piecewise-linear triangle mesh itself (not the continuous
  // kernel approximation) and context water top, so object bases never sink.
  const interpolate=(x,z,arr)=>{
    if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>EXTENT||Math.abs(z)>EXTENT)return null;
    const xx=clamp((x+EXTENT)/DELTA,0,CELLS),zz=clamp((z+EXTENT)/DELTA,0,CELLS);
    const i=Math.min(CELLS-1,Math.floor(xx)),j=Math.min(CELLS-1,Math.floor(zz));
    const u=xx-i,v=zz-j,a=j*SIDE+i,b=a+1,c=a+SIDE,d=c+1;
    return u+v<=1 ? arr[a]*(1-u-v)+arr[b]*u+arr[c]*v : arr[d]*(u+v-1)+arr[b]*(1-v)+arr[c]*(1-u);
  };
  const supports=new Float32Array(count);
  for(let i=0;i<count;i++)supports[i]=1-product[i];
  const materialAt=(x,z)=>{
    const support=interpolate(x,z,supports)??0;
    if(support<=.003)return null;
    const values=materialGrid.map(a=>Math.max(0,interpolate(x,z,a)??0)),sum=values.reduce((a,b)=>a+b,0);
    return sum>0?Object.fromEntries(MATERIALS.map((k,i)=>[k,values[i]/sum])):null;
  };
  const footprintById=new Map(nodes.map(n=>[n.id,n]));
  g.userData={
    localFootprintSupportAt:(id,x,z)=>{const n=footprintById.get(id);return n&&Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=EXTENT&&Math.abs(z)<=EXTENT?(landscapeAt(n,x-n.x,z-n.z)?.w??0):0;},
    guardAt:(x,z)=>m6?(interpolate(x,z,gap)??1):null,
    mosaicVersion:MOSAIC_TERRAIN_VERSION,materialAt,materialProfileById:new Map(nodes.map(n=>[n.id,n.material])),
    heightAt:(x,z)=>Math.max(WATER_Y,interpolate(x,z,heights)??BED_Y),
    supportAt:(x,z)=>interpolate(x,z,supports)??0,
    waterLevel:WATER_Y,worldHalfExtent:35,footprintNodeCount:nodes.length,
    supportedGroundMesh:surface,evidenceMeaning:'illustrative local footprint geometry, not acoustic graph',
    style:mode,waterPresentation:'paper-sea-wash-v1',terrainRecipe:'texture-contour-v5-mosaic-pigment',contactGuardCuts,
  };
  if(m6){
    // No renderer or measurement reads these diagnostics. Keep raw mesh height,
    // pre/post support, boundary cuts and the water-plane clamp distinct.
    const diagnostic={
      version:TERRAIN_COMPOSITION_VERSION,kind:TERRAIN_COMPOSITION_RULES.kind,B:TERRAIN_COMPOSITION_RULES.B,
      bedY:BED_Y,waterY:WATER_Y,grid:{side:SIDE,extent:EXTENT,delta:DELTA},
      preGuardRise,preGuardSupport,postGuardRise,
      postGuardSupport:Float64Array.from(product,v=>1-v),
      macroRise,macroKappa:M6_MACRO_RULES.kappa,
      cutMask:gap.slice(),waterClampMask:Uint8Array.from(heights,h=>Number(h<WATER_Y)),
      meshHeights:heights.slice(),maxContribution:kernelMax,totalContribution:kernelTotal
    };
    g.userData.terrainComposition=diagnostic;
    if(world.m6MacroPlan){
      const groups=geometryGroupIds(supports,SIDE,{guard:gap});
      const groupAt=(x,z)=>{
        if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>EXTENT||Math.abs(z)>EXTENT)return null;
        const i=Math.round((x+EXTENT)/DELTA),j=Math.round((z+EXTENT)/DELTA),id=groups[j*SIDE+i];
        return id>=0&&(interpolate(x,z,supports)??0)>0&&(interpolate(x,z,gap)??1)===0?id:null;
      };
      g.userData.macroLandscape={version:world.m6MacroPlan.version,enabled:macroEnabled,regionCount:world.m6MacroPlan.regionalIntents.length,
        geometryGroups:groups,geometryGroupIdAt:groupAt,acousticGroupIdById:world.m6MacroPlan.acousticGroupIdById};
    }
    surface.userData.terrainRecipe=g.userData.terrainRecipe=TERRAIN_COMPOSITION_VERSION;
  }
  return g;
}

// M7 read-only owner-local datum. Same original M6 single-owner kernel and
// Float32 grid arithmetic as buildTerrain with no macroPlan. New adapter
// cannot mutate supports, colors, or the world's combined heightfield.
export function ownerTerrainSampler(node,lens='detail'){
 if(!node||!finite(node)||node.valid!==true||node.notComparable||
 !['ground','horizon'].includes(node.zone)||!visualRecipe(node)?.m6)return null;
 const n=nodeTerrain(node,lens),cache=new Map();
 function at(i,j){
  const key=j*SIDE+i;if(cache.has(key))return cache.get(key);
  const q=landscapeAt(n,-EXTENT+i*DELTA-n.x,-EXTENT+j*DELTA-n.z);
  const h=Math.fround(BED_Y+(q&&q.w>1e-12?kernelContribution(q.w,q.peak):0));cache.set(key,h);return h;
 }
 function heightAt(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>EXTENT||Math.abs(z)>EXTENT)return null;
  const u=(x+EXTENT)/DELTA,v=(z+EXTENT)/DELTA,i=Math.min(CELLS-1,Math.floor(u)),j=Math.min(CELLS-1,Math.floor(v)),a=u-i,b=v-j;
  const h=a+b<=1?at(i,j)*(1-a-b)+at(i+1,j)*a+at(i,j+1)*b:at(i+1,j+1)*(a+b-1)+at(i+1,j)*(1-b)+at(i,j+1)*(1-a);
  return Math.max(WATER_Y,h);
 }
 return {heightAt,rawVertexHeight:at,grid:{side:SIDE,extent:EXTENT,delta:DELTA}};
}
