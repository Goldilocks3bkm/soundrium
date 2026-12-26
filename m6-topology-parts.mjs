// M6 W4: four different connected shapes, not acoustic source categories.
// Topology is already selected by the Shape observer. The planner does not
// read material or affinity to choose connections or openings. Texture is
// auxiliary only: bounded panel lengths/widths, crown size, slab widths and
// tiny exterior ornament. All major geometry remains in recipe scale/height.
import * as THREE from './vendor/three.module.min.js';
import {paintM6Plan} from './swirl-parts.mjs';
import {MARK_COLORS} from './scene-recipe-mosaic.mjs';
import {macroObjectOrnamentSites} from './m6-macro-landscape.mjs';

const VERSION='soundrium.silhouette.v0';
const TAU=2*Math.PI,Y=new THREE.Vector3(0,1,0);
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const V=a=>new THREE.Vector3(...a);
const seedColor='#d7d6ce';

export function m6TopologyParts(n,r,abstract=false){
 const t=r?.m6?.topology;
 if(!t||!['ground','horizon'].includes(n?.zone))return null; // Sky belongs to W8.
 if(t.version!==VERSION||![null,'radial','branch','layer','shell'].includes(t.kind))throw new TypeError('Unsupported M6 topology');
 const s=r.scale,h=r.height;
 if(!Number.isFinite(s)||s<=0||!Number.isFinite(h)||h<=0)throw new TypeError('Invalid M6 topology size');
 const b=Array.isArray(r.bands)&&r.bands.length===8&&r.bands.every((q,i)=>q.band===i&&unit(q.width)&&unit(q.length)&&unit(q.mass))&&Math.abs(r.bands.reduce((a,q)=>a+q.mass,0)-1)<1e-5?r.bands:null;
 // Missing texture remains a constant illustration-size auxiliary, not a
 // substituted observation. Main connectivity and aperture are untouched.
 const band=i=>b?.[i%8]??null;
 const parts=[],connections=[];let anchorY=0;
 const textureAux=b?'observed-band-size':'unmeasured-default-size';
 const topo={version:VERSION,kind:t.kind,connections,openingCount:0,branches:0,roles:[],sourceReason:t.reason??null};
 const add=(type,x,y,z,sx,sy,sz,role,id,opts={})=>{
  parts.push({type,x,y,z,sx,sy,sz,c:new THREE.Color(seedColor),role,partId:id,...opts});return parts.at(-1);
 };
 const connect=(a,b)=>connections.push([a,b]);
 function segment(a,b,width,depth,role,id,opts={}){
  const va=V(a),delta=V(b).sub(va),length=delta.length();
  if(!(length>0))throw new TypeError('Degenerate topology connector');
  const mid=va.addScaledVector(delta,.5),q=new THREE.Quaternion().setFromUnitVectors(Y,delta.clone().normalize());
  // A unit stem/prism has unit Y length and the specified cross radii.
  const type=opts.type??'stem';const {type:ignored,...rest}=opts;
  return add(type,mid.x,mid.y,mid.z,width,length,depth,role,id,{q,...rest});
 }
 const ornament=(i,role,id,at)=>{
  const q=band(i);if(!q||q.mass<=0)return;
  add('gem',...at,s*(.025+.035*q.width),s*(.035+.05*q.length),s*.025,role,id,{band:q.band});
 };
 function observedMarks(samples){
  // Rhythm writes a separate row of nonselectable exterior ornaments.
  // RR only writes an independent repeat dot. H/P/R mark sites and original
  // W4 connected geometry do not move, and shell aperture is tested closed.
  for(const q of macroObjectOrnamentSites(r.m6.macro?.arrangement,samples,{kind:t.kind,scale:s,height:h,aperture:topo.aperture??null})){
   add(q.role==='macro-repeat-ornament'?'sphere':'gem',...q.center,q.radius,q.radius,q.radius,q.role,q.partId,
    {mark:true,selectable:false,c:new THREE.Color(q.role==='macro-repeat-ornament'?'#786e99':Number(q.partId.slice(-1))%2===0?'#477c74':'#eee3bd'),macroOrdinal:q.ordinal});
  }
  // Retain the independent H/P/R decorative witness, with the same total
  // bounded count, on the exterior of the chosen shape. These marks have no
  // topology role, no extra opening, no source or branch identity.
  const m=r.micro,c=r.microCounts;
  if(!m||!['H','P','R'].every(k=>unit(m[k]))||Math.abs(m.H+m.P+m.R-1)>1e-5||
     !Array.isArray(c)||c.length!==3||!c.every(x=>Number.isInteger(x)&&x>=0)||c.reduce((a,x)=>a+x,0)!==12||!samples.length)return;
  let slot=0;
  for(let k=0;k<3;k++)for(let i=0;i<c[k];i++){
   const key=['H','P','R'][k],a=samples[slot%samples.length],id='mark-'+key+'-'+i;
   const type=k===1?'gem':k===0?'prism':'sphere';
   add(type,...a,s*(k===0?.025:.027),s*(k===1?.055+.04*m.P:.04),s*.025,'surface-'+key,id,{mark:true,c:new THREE.Color(MARK_COLORS[key]),selectable:false});
   slot++;
  }
 }
 if(t.kind===null){
  // Explicit neutral marker rather than guessed flower anatomy when Shape
  // has no supported topology. It is one selectable source, not a class.
  anchorY=.23*h;
  add('gem',0,anchorY,0,s*.10,h*.12,s*.10,'unmeasured-marker','unknown',{mark:true,c:new THREE.Color('#b5b6b1')});
  topo.roles=['unmeasured-marker'];return {parts,anchorY,topology:topo,textureAux};
 }
 if(t.kind==='radial'){
  // A six-panel stone fan, horizontal/diagonal slabs rooted in a small hub.
  // Not rounded petals. Angular prisms remain distinct even in one pigment.
  add('prism',0,.12*h,0,s*.38,.24*h,s*.38,'radial-root','root');
  add('prism',0,.28*h,0,s*.30,.26*h,s*.30,'radial-hub','hub');
  connect('root','hub');topo.radialArms=6;anchorY=.78*h;
  const surface=[];
  for(let j=0;j<6;j++){
   const q=band(j),theta=(j+.5)*TAU/6,dx=Math.cos(theta),dz=Math.sin(theta);
   const length=q?.length??.5,width=q?.width??.5;
   const tip=[dx*s*(.79+.22*length),h*(.58+.15*length),dz*s*(.79+.22*length)];
   const base=[dx*s*.15,.29*h,dz*s*.15],id='panel-'+j;
   segment(base,tip,s*(.115+.055*width),s*.085,'radial-panel',id,{type:'prism',band:q?.band});
   connect('hub',id);surface.push([tip[0]*.86,tip[1]+s*.02,tip[2]*.86]);
   ornament(j,'radial-tip-detail','detail-'+j,[tip[0],tip[1]+s*.014,tip[2]]);
  }
  observedMarks(surface);
 }else if(t.kind==='branch'){
  // A visible trunk and three primary branches; each has one bend and one
  // crown. Foliage/Texture changes lengths and crown widths, not branch count.
  const junction=[0,.42*h,0],base=[0,0,0];topo.branches=3;anchorY=h;
  segment(base,junction,s*.11,s*.11,'branch-trunk','trunk');connect('root','junction');
  const surface=[];
  for(let j=0;j<3;j++){
   const q=band(j*2),a=j*TAU/3+.24,dx=Math.cos(a),dz=Math.sin(a),len=q?.length??.5,w=q?.width??.5;
   const elbow=[dx*s*(.34+.10*len),.65*h,dz*s*(.34+.10*len)];
   const crown=[dx*s*(.63+.14*len),.88*h,dz*s*(.63+.14*len)];
   segment(junction,elbow,s*.065,s*.065,'branch-primary','branch-'+j+'a');
   segment(elbow,crown,s*.045,s*.045,'branch-primary','branch-'+j+'b');
   connect('junction','elbow-'+j);connect('elbow-'+j,'crown-'+j);
   // A wide faceted crown shingle rather than a flower-on-a-stem.
   add('cap',...crown,s*(.29+.13*w),.15*h,s*(.25+.08*w),'branch-crown','crown-'+j,{band:q?.band,ry:a});
   add('gem',crown[0],crown[1]+h*.095,crown[2],s*.12,h*.10,s*.12,'branch-crown-tip','crown-tip-'+j,{band:q?.band});
   surface.push([crown[0],crown[1]+h*.10,crown[2]]);
   ornament(j*2,'branch-crown-detail','detail-'+j,[crown[0]+dx*s*.22,crown[1]+h*.08,crown[2]+dz*s*.22]);
  }
  observedMarks(surface);
 }else if(t.kind==='layer'){
  // Five overlapping, offset faceted slabs: a visibly broad stepped stack.
  // Adjacent layers overlap vertically by .02h and retain contact.
  const surface=[];topo.layers=5;anchorY=.82*h;
  for(let j=0;j<5;j++){
   const q=band(j),w=q?.width??.5,len=q?.length??.5,rate=1-.12*j;
   const x=(j%2?-.065:.055)*s*j/4,z=(j%3-1)*s*.065*j/4,y=(.088+.16*j)*h;
   const sx=s*rate*(.83+.12*w),sz=s*rate*(.68+.12*len);
   add('prism',x,y,z,sx,.18*h,sz,'layer-slab','slab-'+j,{band:q?.band,ry:j*.1});
   connect(j?'slab-'+(j-1):'root','slab-'+j);
   surface.push([x+.76*sx,y+.04*h,z+.23*sz]);
   ornament(j,'layer-edge-detail','detail-'+j,[x+.73*sx,y+.09*h,z+.20*sz]);
  }
  observedMarks(surface);
 }else if(t.kind==='shell'){
  // A real faceted ring in the vertical x-y plane, with no centre fill.
  // Closed polygon of 14 interconnected tube-like rim pieces, supported by
  // one small foot below the aperture. Fixed transverse depth is thin enough
  // that the open centre remains visible at oblique views. No measured band
  // modulates rim width/thickness; phase growth/lean moves the whole ring.
  const N=14,cx=0,cy=.49*h,rx=.72*s,ry=.42*h,rimW=.11*s,rimDepth=.13*s;
  const points=Array.from({length:N},(_,j)=>{const a=-Math.PI/2+j*TAU/N;return [cx+rx*Math.cos(a),cy+ry*Math.sin(a),0]});
  const surface=[];topo.openingCount=1;anchorY=.91*h;topo.aperture={center:[cx,cy,0],radii:[rx,ry],normal:[0,0,1],rimWidth:rimW,rimDepth,points};
  add('prism',0,.04*h,0,.21*s,.085*h,.18*s,'shell-foot','foot');connect('root','foot');connect('foot','rim-0');
  for(let j=0;j<N;j++){
   const a=points[j],b=points[(j+1)%N],q=band(j),theta=-Math.PI/2+j*TAU/N;
   segment(a,b,rimW,rimDepth,'shell-rim','rim-edge-'+j);
   add('gem',...a,rimW*1.06,rimW*1.06,rimDepth,'shell-joint','rim-joint-'+j);
   connect('rim-'+j,'rim-'+((j+1)%N));
   // Auxiliary decoration may only be on the OUTSIDE rim. Skip the foot
   // vicinity so that no decoration descends below the root plane.
   if(j!==0&&j!==1&&j!==N-1){
    const outside=[a[0]+Math.cos(theta)*s*.09,a[1]+Math.sin(theta)*s*.09,0];
    surface.push(outside);if(j%2===0)ornament(j,'shell-outer-detail','detail-'+j,outside);
   }
  }
  observedMarks(surface);
 }
 topo.roles=[...new Set(parts.filter(p=>!p.mark&&!p.role.endsWith('-detail')).map(p=>p.role))];
 return paintM6Plan(r,{parts,anchorY,topology:topo,textureAux});
}
