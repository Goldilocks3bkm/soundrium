import * as THREE from './vendor/three.module.min.js';

// The surface is an interpretation of finite observed ground footprints,
// not a graph of acoustic relations or a geographic elevation survey.
// All materials/geometries are owned by this group and may be disposed safely.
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
function nodeTerrain(n,lens) {
  const geo=n.geometry??{},shape=n.observers?.shape??null;
  // Keep missing Shape distinguishable: only measured fields modulate asymmetry.
  const entropy=unit(geo.spectralEntropy,unit(n.recipe?.entropy,.5));
  const centroid=unit(geo.spectralCentroid,unit(n.palette,.5));
  const spread=unit(Number.isFinite(geo.spectralSpread)?2*geo.spectralSpread:n.recipe?.spread,.5);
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
    id:String(n.id??''),entropy,centroid,spread,contrast,balance,tSpread,bands,maxR,angle,peak};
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
  return {w:core,peak:n.peak*ridge*terr*shoulder,sector,radial:r,stratum:bands,lamination};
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
export function buildTerrain(world,style='garden') {
  const mode=style==='abstract'?'abstract':'garden';
  const s=STYLES[mode];
  const g=new THREE.Group();g.name=`terrain:${mode}`;
  const lens=world?.stats?.lens??'detail';
  const nodes=(Array.isArray(world?.nodes)?world.nodes:[])
    .filter(n=>n&&finite(n)&&n.valid!==false&&n.valid!==0&&n.valid!==null&&!n.notComparable&&
      (n.zone==='ground'||n.zone==='horizon'))
    .map(n=>nodeTerrain(n,lens))
    .sort((a,b)=>a.x-b.x||a.z-b.z||a.y-b.y||Number(a.horizon)-Number(b.horizon)||
      a.centroid-b.centroid||a.entropy-b.entropy||a.spread-b.spread||a.id.localeCompare(b.id));
  const count=SIDE*SIDE, weights=new Float64Array(count), product=new Float64Array(count).fill(1),
    elevations=new Float64Array(count), rgb=new Float64Array(count*3), heights=new Float32Array(count),
    colors=new Float32Array(count*3), owner=new Int32Array(count).fill(-1);
  const parent=Int32Array.from(nodes,(_,i)=>i);
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i};
  const unite=(a,b)=>{a=root(a);b=root(b);if(a!==b)parent[Math.max(a,b)]=Math.min(a,b)};
  const pigments=s.pigments.map(p=>new THREE.Color(p)), c=new THREE.Color();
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
      rgb[3*ix]+=w*c.r;rgb[3*ix+1]+=w*c.g;rgb[3*ix+2]+=w*c.b;
    }
  }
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
  for(let i=0;i<count;i++)if(gap[i]){weights[i]=0;product[i]=1;elevations[i]=0;owner[i]=-1;contactGuardCuts++;}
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
      const rise=support*(core+.35*clamp(Math.log1p(w),0,2));
      heights[ix]=BED_Y+rise;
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
  surface.userData={evidence:true,kind:'ground-footprints',sourceNodeCount:nodes.length,physicalElevation:false,terrainRecipe:'texture-contour-v4-paper-pigment',contactGuardCuts};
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
  g.userData={
    heightAt:(x,z)=>Math.max(WATER_Y,interpolate(x,z,heights)??BED_Y),
    supportAt:(x,z)=>interpolate(x,z,supports)??0,
    waterLevel:WATER_Y,worldHalfExtent:35,footprintNodeCount:nodes.length,
    supportedGroundMesh:surface,evidenceMeaning:'illustrative local footprint geometry, not acoustic graph',
    style:mode,waterPresentation:'paper-sea-wash-v1',terrainRecipe:'texture-contour-v4-paper-pigment',contactGuardCuts,
  };
  return g;
}
