// X2 M7 candidate local geometry. No source, distance, placement, or history writes.
// One shared CPU/GPU plan; legal only through explicit sil.v1 projection.
import * as T from './vendor/three.module.min.js';
import {m6TopologyParts} from './m6-topology-parts.mjs';
import {paintM6Plan} from './swirl-parts.mjs';
import {MARK_COLORS} from './scene-recipe-mosaic.mjs';
import {macroObjectOrnamentSites} from './m6-macro-landscape.mjs';
import {M7_SILHOUETTE_VERSION,M7_SHAPE_RULE_VERSION,M7_SHAPE_RULES,m7RevealPhase} from './m7-silhouette.mjs';
const R=M7_SHAPE_RULES,TAU=2*Math.PI,Y=new T.Vector3(0,1,0),V=a=>new T.Vector3(...a);
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite,unit=x=>finite(x)&&x>=0&&x<=1;
const seedColor='#d7d6ce';
const radialOrder=[0,3,1,4,2,5],branchOrder=[0,2,4,1,3,5];
const unitGeometry={prism:()=>new T.CylinderGeometry(1,1,1,6),stem:low=>new T.CylinderGeometry(.68,1,1,low?5:7),gem:()=>new T.OctahedronGeometry(1,0),cap:low=>new T.SphereGeometry(1,low?12:16,low?6:8,0,TAU,0,Math.PI/2),sphere:low=>new T.SphereGeometry(1,low?8:11,low?6:8)};
const positionsCache=new Map();
function unitPositions(type){
 if(!unitGeometry[type])throw TypeError('Unverified X2 primitive '+type);
 if(!positionsCache.has(type)){
  const a=[];for(const low of [false,true]){const g=unitGeometry[type](low),p=g.attributes.position;
   for(let i=0;i<p.count;i++)a.push([p.getX(i),p.getY(i),p.getZ(i)]);g.dispose();}
  positionsCache.set(type,a);
 }return positionsCache.get(type);
}
/** Actual standard and low tessellation transformed vertices, not part-center
 * limits. Verify all active local geometry before accepting an X2 plan. */
// Research-only bounded memo of exact per-part transformed vertex bounds.
// No recipe/paint/terrain/plan object or mutable Three geometry is reused.
const BOUND_CAP=8192,boundsCache=new Map();
let hits=0,misses=0,bypasses=0;
export const boundMemoStats=()=>({hits,misses,bypasses,size:boundsCache.size});
export function resetBoundMemo(){boundsCache.clear();hits=misses=bypasses=0;}
const nkey=v=>Object.is(v,-0)?'-0':String(v);
function cachedPartBounds(p,q){
 const values=[p.x,p.y,p.z,p.sx,p.sy,p.sz,q.x,q.y,q.z,q.w];
 const plain=Object.getPrototypeOf(p)===Object.prototype&&['type','x','y','z','sx','sy','sz'].every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(p,k)??{},'value'));
 const key=plain&&typeof p.type==='string'&&Object.getPrototypeOf(q)===T.Quaternion.prototype&&values.every(finite)
  ?JSON.stringify([p.type,...values.map(nkey)]):null;
 if(key!==null&&boundsCache.has(key)){const old=boundsCache.get(key);boundsCache.delete(key);boundsCache.set(key,old);hits++;return old;}
 if(key===null)bypasses++;else misses++;
 let radius=0,minY=Infinity,maxY=-Infinity,vertices=0;
 for(const a of unitPositions(p.type)){
  const v=V(a).multiply(V([p.sx,p.sy,p.sz])).applyQuaternion(q).add(V([p.x,p.y,p.z]));
  if(!v.toArray().every(finite))return null;vertices++;
  radius=Math.max(radius,Math.hypot(v.x,v.z));minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y);
 }
 const val={radius,minY,maxY,vertices};
 if(key!==null){boundsCache.set(key,val);if(boundsCache.size>BOUND_CAP)boundsCache.delete(boundsCache.keys().next().value);}
 return val;
}
export function m7LocalBounds(parts){
 let radius=0,minY=Infinity,maxY=-Infinity,vertices=0;
 for(const p of parts){
  if(![p.x,p.y,p.z,p.sx,p.sy,p.sz].every(finite)||!(p.sx>0&&p.sy>0&&p.sz>0))return null;
  const q=p.q??new T.Quaternion().setFromEuler(new T.Euler(p.rx??0,p.ry??0,p.rz??0));
  if(!finite(q.lengthSq())||Math.abs(q.lengthSq()-1)>1e-6)return null;
  const b=cachedPartBounds(p,q);if(!b)return null;
  radius=Math.max(radius,b.radius);minY=Math.min(minY,b.minY);maxY=Math.max(maxY,b.maxY);vertices+=b.vertices;
 }
 return parts.length?{radius,minY,maxY,vertices}:null;
}
export function m7InBudget(bounds,s,h){
 return !!bounds&&bounds.radius<=R.budgetRadius*s+R.geometryTolerance&&bounds.minY>=-R.geometryTolerance&&bounds.maxY<=R.budgetHeight*h+R.geometryTolerance;
}
const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
/** This returns null on unsupported initial M7 grammar; invocation of the
 * legacy plan is exactly the existing code, not a reconstruction. */
export function m7TopologyParts(n,r,abstract=false){
 const m=r?.m7;
 if(!m||!['ground','horizon'].includes(n?.zone))return null;
 if(m.version!==M7_SILHOUETTE_VERSION||m.ruleVersion!==M7_SHAPE_RULE_VERSION)throw TypeError('Unsupported M7 shape grammar');
 if(!m.valid||!r?.m6?.topology||m.kind!==r.m6.topology.kind)return m6TopologyParts(n,r,abstract);
 const s=r.scale,h=r.height,k=m.kind,st=m.slots,d=m.dependent;
 if(!finite(s)||s<=0||!finite(h)||h<=0||!st?.slots||!unit(d?.area)||!unit(d?.extend)||!finite(d?.bend)||Math.abs(d.bend)>1||d.alternate!==null&&!unit(d.alternate))throw TypeError('Invalid M7 shape parameters');
 const parts=[],connections=[],sites=[],sampleSlots=[];
 const topo={version:M7_SILHOUETTE_VERSION,kind:k,legacyVersion:r.m6.topology.version,connections,openingCount:0,branches:0,roles:[],
  sourceReason:null,slots:st,writerValues:m.writers,aperture:null,localGeometryBudget:{radius:s*R.budgetRadius,minY:0,maxY:h*R.budgetHeight}};
 const warp=a=>{
  const y=a[1]*d.extend,u=C(y/h*(k==='layer'?R.layerCurveHeightFactor:1)),t=k==='shell'?0:(k==='layer'?R.layerTwistRadians:R.twistRadians)*d.bend*u;
  const co=Math.cos(t),si=Math.sin(t);
  return [a[0]*co-a[2]*si+(k==='layer'?R.layerBendX:R.bendX)*s*d.bend*u*u,y,a[2]*co+a[0]*si];
 };
 const add=(type,a,sx,sy,sz,role,id,opts={})=>{
  if(!(sx>0&&sy>0&&sz>0))return null;
  const [x,y,z]=a;
  const p={type,x,y,z,sx,sy,sz,role,partId:id,c:new T.Color(seedColor),...opts};parts.push(p);return p;
 };
 const connect=(a,b)=>connections.push([a,b]);
 const segment=(a,b,width,depth,role,id,opts={})=>{
  const va=V(a),delta=V(b).sub(va),len=delta.length();if(!(len>0&&width>0&&depth>0))return null;
  const mid=va.addScaledVector(delta,.5),q=new T.Quaternion().setFromUnitVectors(Y,delta.normalize());
  const {type='stem',...rest}=opts;
  return add(type,mid.toArray(),width,len,depth,role,id,{q,...rest});
 };
 const bands=Array.isArray(r.bands)&&r.bands.length===8&&r.bands.every((q,i)=>q.band===i&&unit(q.width)&&unit(q.length)&&unit(q.mass))&&Math.abs(r.bands.reduce((a,q)=>a+q.mass,0)-1)<1e-5?r.bands:null;
 const band=i=>bands?.[i%8]??null; // static auxiliary dimensions only
 const alternate=d.alternate??0,angleOffset=j=>(j%2?1:-1)*R.alternateAngle*alternate;
 let anchorY=0;
 if(k==='radial'){
  add('prism',warp([0,.12*h,0]),.38*s,.24*h*d.extend,.38*s,'radial-root','root');
  add('prism',warp([0,.27*h,0]),.29*s,.27*h*d.extend,.29*s,'radial-hub','hub');connect('root','hub');
  topo.radialArms=st.visibleCount;anchorY=.78*h*d.extend;
  for(const slot of st.slots){
   const j=slot.ordinal,q=band(j),a=slot.activation,theta=(radialOrder[j]+.5)*TAU/6+angleOffset(j),dx=Math.cos(theta),dz=Math.sin(theta);
   const base=[dx*.12*s,.27*h,dz*.12*s],tip=[dx*s*(.78+.20*(q?.length??.5)),h*(.60+.14*(q?.length??.5)),dz*s*(.78+.20*(q?.length??.5))];
   const end=mix(base,tip,a),mid=mix(base,end,.50),b=warp(base),m0=warp(mid),e=warp(end);
   const width=s*(.115+.055*(q?.width??.5))*d.area*Math.sqrt(a),depth=.085*s*Math.sqrt(a);
   // A bend split has a common endpoint; small ball joint fills the
   // otherwise open curved miter without growing into another branch.
   segment(b,m0,width,depth,'radial-panel','panel-'+j+'a',{type:'prism'});
   segment(m0,e,width,depth,'radial-panel','panel-'+j+'b',{type:'prism'});
   add('gem',m0,width*.91,Math.min(width,depth)*.94,depth*.91,'radial-joint','panel-joint-'+j);
   connect('hub','panel-'+j+'a');connect('panel-'+j+'a','panel-joint-'+j);connect('panel-joint-'+j,'panel-'+j+'b');
   if(slot.complete)sites.push(warp(mix(base,tip,.83)));
   sampleSlots.push({ordinal:j,activation:a,points:[b,m0,e]});
  }
 }else if(k==='branch'){
  const junction=[0,.42*h,0],junc=warp(junction),base=warp([0,.06*h,0]);
  add('prism',[0,.04*h*d.extend,0],.13*s,.08*h*d.extend,.13*s,'branch-root','root');
  segment(base,junc,.11*s,.11*s,'branch-trunk','trunk');connect('root','trunk');
  add('gem',junc,.11*s,.065*s,.11*s,'branch-junction','junction');connect('trunk','junction');
  topo.branches=st.visibleCount;anchorY=h*d.extend;
  for(const slot of st.slots){
   const j=slot.ordinal,a=slot.activation,q=band(j*2),theta=.24+branchOrder[j]*TAU/6+angleOffset(j),dx=Math.cos(theta),dz=Math.sin(theta),len=q?.length??.5,w=q?.width??.5;
   const elbow=mix(junction,[dx*s*(.34+.10*len),.65*h,dz*s*(.34+.10*len)],a);
   const crown=mix(junction,[dx*s*(.60+.12*len),.84*h,dz*s*(.60+.12*len)],a);
   const e=warp(elbow),c=warp(crown),w0=.065*s*Math.sqrt(a),w1=.045*s*Math.sqrt(a);
   segment(junc,e,w0,w0,'branch-primary','branch-'+j+'a');
   add('gem',e,w0,.95*w0,w0,'branch-joint','branch-joint-'+j);
   segment(e,c,w1,w1,'branch-primary','branch-'+j+'b');
   const capWidth=s*(.25+.11*w)*d.area*Math.sqrt(a),capHeight=h*.15*d.extend*a;
   add('cap',c,capWidth,capHeight,capWidth*.85,'branch-crown','crown-'+j,{ry:theta});
   add('gem',[c[0],c[1]+capHeight*.96,c[2]],s*.10*Math.sqrt(a),h*.09*d.extend*a,s*.10*Math.sqrt(a),'branch-crown-tip','crown-tip-'+j);
   connect('junction','branch-'+j+'a');connect('branch-'+j+'a','branch-joint-'+j);connect('branch-joint-'+j,'branch-'+j+'b');connect('branch-'+j+'b','crown-'+j);connect('crown-'+j,'crown-tip-'+j);
   if(slot.complete)sites.push([c[0],c[1]+capHeight,c[2]]);
   sampleSlots.push({ordinal:j,activation:a,points:[junc,e,c]});
  }
 }else if(k==='layer'){
  topo.layers=st.visibleCount;anchorY=(.16+.13*Math.max(0,st.value-1))*h*d.extend;let previousCenter=null;
  for(const slot of st.slots){
   const j=slot.ordinal,a=slot.activation,q=band(j),width=q?.width??.5,len=q?.length??.5;
   const rate=1-.096*j;
   const x=(j%2?-.045:.045)*s*j/6+(j%2?1:-1)*R.layerOffset*s*alternate*(j?1:0),
    z=(j%3-1)*s*.042*j/6+(j%2?-1:1)*R.layerDepthOffset*s*alternate*(j?1:0);
   const y=((j===0?0:.16+.13*(j-1))+.08*a-(j===0?0:.03*a))*h;
   const center=warp([x,y,z]);if(previousCenter&&a<1){center[0]=previousCenter[0]+(center[0]-previousCenter[0])*a;center[2]=previousCenter[2]+(center[2]-previousCenter[2])*a;}previousCenter=center;const sx=s*rate*(.83+.12*width)*d.area*Math.sqrt(a),sz=s*rate*(.71+.10*len)*Math.sqrt(a),sy=.16*h*d.extend*a;
   const ry=.10*j+R.layerTwistRadians*d.bend*C(y*d.extend/h*R.layerCurveHeightFactor);
   // Partial board starts at previous board's upper face. The tiny overlap
   // increases with activation; all full adjacency remains stable as a board
   // is born. Keep X2 local layer stack distinct from X3 regional tower.
   add('prism',center,sx,sy,sz,'layer-slab','slab-'+j,{ry});
   if(j>0)connect('slab-'+(j-1),'slab-'+j);
   if(slot.complete)sites.push([center[0]+sx*.65,center[1]+sy*.5,center[2]+sz*.22]);
   sampleSlots.push({ordinal:j,activation:a,center,halfDepth:sz,halfWidth:sx,halfHeight:sy/2});
  }
 }else if(k==='shell'){
  const N=14,cy=.54*h,rx=.72*s,ry=.37*h,rimW=.11*s*d.area,rimDepth=.12*s;
  const basePoints=Array.from({length:N},(_,j)=>{const a=-Math.PI/2+j*TAU/N;return [rx*Math.cos(a),cy+ry*Math.sin(a),0]});
  const points=basePoints.map(warp),center=warp([0,cy,0]);anchorY=.94*h*d.extend;topo.openingCount=1;topo.ribs=st.visibleCount;
  topo.aperture={center,radii:[rx,ry*d.extend],normal:[0,0,1],rimWidth:rimW,rimDepth,points};
  const footTop=points[0][1];
  add('prism',[points[0][0]*.5,footTop*.5,0],.18*s,footTop,.16*s,'shell-foot','foot');
  connect('foot','rim-joint-0');
  for(let j=0;j<N;j++){
   const a=points[j],b=points[(j+1)%N],theta=-Math.PI/2+j*TAU/N;
   segment(a,b,rimW,rimDepth,'shell-rim','rim-edge-'+j);
   add('gem',a,rimW*1.06,rimW*1.06,rimDepth,'shell-joint','rim-joint-'+j);
   connect('rim-joint-'+j,'rim-edge-'+j);connect('rim-edge-'+j,'rim-joint-'+((j+1)%N));
   if(j!==0&&j!==1&&j!==N-1)sites.push([a[0]+Math.cos(theta)*s*.16,a[1]+Math.sin(theta)*s*.16,0]);
  }
  // Added ribs emerge outwards only; closed aperture is never filled.
  for(const slot of st.slots){
   const j=slot.ordinal,a=slot.activation,idx=[3,10,5,9][j],theta=-Math.PI/2+idx*TAU/N,
    root=points[idx],out=[root[0]+Math.cos(theta)*.23*s*a,root[1]+Math.sin(theta)*.16*s*a,(j%2?1:-1)*.075*s*alternate*a];
   if(segment(root,out,.055*s*Math.sqrt(a),.045*s*Math.sqrt(a),'shell-rib','rib-'+j,{type:'prism'})){
    connect('rim-joint-'+idx,'rib-'+j);sampleSlots.push({ordinal:j,activation:a,points:[root,out]});
   }
  }
 }
 // Unsupported tiny geometry that cannot be represented or budget-checked
 // falls back without changing any observed or placement identity.
 topo.slotsGeometry=sampleSlots;
 const bound=m7LocalBounds(parts);
 if(!m7InBudget(bound,s,h))return m6Fallback(n,r,abstract,'new-structure-outside-fixed-budget',bound);
 topo.bounds=bound;
 // Surface witnesses follow supported exterior sample sites. They never
 // write primary geometry, connectivity or selection identity.
 const markLedger={requests:0,drawn:0,unsupported:[]};
 const addSafeMark=(type,at,sx,sy,sz,role,id,opts={})=>{
  markLedger.requests++;const unavailable=reason=>{markLedger.unsupported.push({partId:id,role,reason});};
  const q={type,x:at[0],y:at[1],z:at[2],sx,sy,sz};const geom=m7LocalBounds([q]);if(!m7InBudget(geom,s,h)){unavailable('mark-outside-local-budget');return;}
  if(k==='shell'){
    const a=topo.aperture,[cx,cy]=a.center,[rx,ry]=a.radii;
    if(Math.hypot((at[0]-cx)/rx,(at[1]-cy)/ry)-Math.max(sx,sy,sz)/Math.min(rx,ry)<.98){unavailable('shell-aperture-clearance');return;}
  }
  if(add(type,at,sx,sy,sz,role,id,{mark:true,selectable:false,...opts}))markLedger.drawn++;else unavailable('degenerate-mark');
 };
 const msites=macroObjectOrnamentSites(r.m6.macro?.arrangement,sites,{kind:k,scale:s,height:h,aperture:topo.aperture});
 for(const q of msites)addSafeMark(q.role==='macro-repeat-ornament'?'sphere':'gem',q.center,q.radius,q.radius,q.radius,q.role,q.partId,{c:new T.Color(q.role==='macro-repeat-ornament'?'#786e99':Number(q.partId.slice(-1))%2===0?'#477c74':'#eee3bd'),macroOrdinal:q.ordinal});
 const mc=r.micro,counts=r.microCounts;
 if(mc&&['H','P','R'].every(key=>unit(mc[key]))&&Math.abs(mc.H+mc.P+mc.R-1)<1e-5&&Array.isArray(counts)&&counts.length===3&&counts.every(x=>Number.isInteger(x)&&x>=0)&&counts.reduce((a,b)=>a+b,0)===12&&sites.length){
  let pos=0;for(let i=0;i<3;i++)for(let j=0;j<counts[i];j++){
   const key=['H','P','R'][i],site=sites[pos++%sites.length];
   addSafeMark(i===1?'gem':i===0?'prism':'sphere',site,.026*s,(i===1?.055+.04*mc.P:.04)*s,.025*s,'surface-'+key,'mark-'+key+'-'+j,{c:new T.Color(MARK_COLORS[key])});
  }
 }
 topo.roles=[...new Set(parts.filter(p=>!p.mark).map(p=>p.role))];topo.totalBounds=m7LocalBounds(parts);topo.markLedger=markLedger;
 return paintM6Plan(r,{parts,anchorY,topology:topo,textureAux:bands?'observed-band-size':'unmeasured-default-size'});
}
function m6Fallback(n,r,abstract,reason,bounds){
 const original=m6TopologyParts(n,r,abstract);
 return original?{...original,m7Fallback:{reason,bounds}}:null;
}
/** Fixed neutral marker in local coordinates, not scalable by full recipe.
 * Render integration must make either this marker or the completed plan
 * visible (never pick an invisible completed instance through prefix). */
export function m7PrefixPlan(phase,opts={}){
 const v=m7RevealPhase(phase,opts);
 if(v.revealComplete)return null;
 const parts=v.completedBins?[{type:'stem',x:0,y:v.neutralHeight*.5,z:0,sx:v.neutralRadius,sy:v.neutralHeight,sz:v.neutralRadius,c:new T.Color('#b5b6b1'),role:'m7-prefix-witness',partId:'prefix',mark:true,selectable:false}]:[];
 return {parts,anchorY:v.neutralHeight,topology:{version:M7_SILHOUETTE_VERSION,kind:null,sourceReason:'incomplete-local-prefix'},prefix:v};
}
