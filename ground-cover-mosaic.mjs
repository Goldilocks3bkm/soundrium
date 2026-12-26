import {visualRecipe} from './scene-intent.mjs';
import * as THREE from './vendor/three.module.min.js';
import {surfacePoint,sphereFrame,SPHERE_RADIUS} from './worldrium.mjs';
import {growthTerrainVisible} from './growth-markers.mjs';
export const GROUND_COVER_VERSION='soundrium.ground-cover-mosaic.v1';
export const GROUND_COVER_LIMIT=1200;
const CPU_CAP=720,EXTENT=43,STEP=1.15;
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite,V=(x,y,z)=>new THREE.Vector3(x,y,z);
const KEYS=['forest','snow','crystal','shore'];
const COLORS={garden:{forest:'#84ab71',snow:'#d9e9e7',crystal:'#b9a6d9',shore:'#c5c89c'},abstract:{forest:'#8eb7a8',snow:'#e6e8fa',crystal:'#aabde7',shore:'#b5d6db'}};
const U=(i,j,salt)=>{let h=(Math.imul(i+719,374761393)^Math.imul(j+919,668265263)^Math.imul(salt+11,1274126177))|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
const tri=(t,p,q,r,s)=>t.push({p:[p,q,r],shade:s});
function quad(t,p,q,r,s,shade){tri(t,p,q,r,shade);tri(t,p,r,s,shade);}
function petal(t,angle,len,width,baseY,shade){
 const d=V(Math.cos(angle),0,Math.sin(angle)),s=V(-Math.sin(angle),0,Math.cos(angle)),a=V(0,baseY,0),end=d.clone().multiplyScalar(len).add(V(0,baseY+len*.66,0)),c=d.clone().multiplyScalar(len*.43).add(V(0,baseY+len*.54,0)),l=c.clone().addScaledVector(s,width),r=c.clone().addScaledVector(s,-width),ridge=c.clone().add(V(0,width*.37,0));
 tri(t,a,l,ridge,shade*.82);tri(t,l,end,ridge,shade);tri(t,end,r,ridge,shade*.94);tri(t,r,a,ridge,shade*.72);
}
function leafTemplate(){const t=[];petal(t,0,.65,.22,.035,.99);petal(t,2.25,.48,.16,.035,.91);petal(t,4.22,.54,.18,.035,.95);return t;}
function frostTemplate(){const t=[];for(let i=0;i<6;i++){const a=i*Math.PI/3,d=V(Math.cos(a),0,Math.sin(a)),s=V(-Math.sin(a),0,Math.cos(a)),c=V(0,.13,0),end=d.clone().multiplyScalar(.40).add(V(0,.18,0)),l=d.clone().multiplyScalar(.17).addScaledVector(s,.065).add(V(0,.11,0)),r=d.clone().multiplyScalar(.17).addScaledVector(s,-.065).add(V(0,.11,0));tri(t,c,l,end,.94);tri(t,c,end,r,.82);}return t;}
function crystalTemplate(){const t=[],n=5,top=V(0,.82,0),bottom=V(0,.04,0);for(let i=0;i<n;i++){const a=i/n*2*Math.PI,b=(i+1)/n*2*Math.PI,l=V(Math.cos(a)*.22,.31,Math.sin(a)*.22),r=V(Math.cos(b)*.22,.31,Math.sin(b)*.22);tri(t,top,l,r,i%2?.78:1);tri(t,bottom,r,l,i%2?.60:.72);}return t;}
function pebbleTemplate(){const t=[],n=6,top=V(0,.20,0),bottom=V(0,.035,0);for(let i=0;i<n;i++){const a=i/n*2*Math.PI,b=(i+1)/n*2*Math.PI,l=V(Math.cos(a)*.36,.09,Math.sin(a)*.24),r=V(Math.cos(b)*.36,.09,Math.sin(b)*.24);tri(t,top,l,r,i%2?.88:1);tri(t,bottom,r,l,.69);}return t;}
function rippleTemplate(){const t=[],n=9;for(let i=0;i<n;i++){const a=i/n*2*Math.PI,b=(i+1)/n*2*Math.PI,P=(u,r)=>V(Math.cos(u)*r,.05,Math.sin(u)*r*.65);quad(t,P(a,.31),P(b,.31),P(b,.37),P(a,.37),i%2?.75:.99);}return t;}
export const COVER_TEMPLATES=Object.freeze({leaf:leafTemplate(),frost:frostTemplate(),crystal:crystalTemplate(),pebble:pebbleTemplate(),ripple:rippleTemplate()});
function localMix(t,x,z){
 const m=t?.userData?.materialAt?.(x,z);if(!m||!KEYS.every(k=>finite(m[k])&&m[k]>=0&&m[k]<=1)||!finite(m.neutral)||m.neutral>.96)return null;
 const s=KEYS.reduce((a,k)=>a+m[k],0);if(!(s>.04))return null;
 return Object.fromEntries(KEYS.map(k=>[k,m[k]/s]));
}
function materialKind(m,r){let t=0;for(const k of KEYS){t+=m[k];if(r<t+1e-12)return k;}return KEYS.at(-1);}
function detailFor(n,k){
 const recipe=visualRecipe(n);if(!recipe?.mosaic?.weights)return null;
 const bands=recipe.bands;
 const mass=Array.isArray(bands)&&bands.length===8&&bands.every(b=>finite(b.mass)&&b.mass>=0&&b.mass<=1)&&Math.abs(bands.reduce((s,b)=>s+b.mass,0)-1)<1e-6?bands[k].mass:null;
 const e=recipe.mosaic.evidence,sh=finite(e?.contrast)&&e.contrast>=0&&e.contrast<=1&&finite(e?.temporalSpread)&&e.temporalSpread>=0&&e.temporalSpread<=.5?{contrast:e.contrast,spread:e.temporalSpread}:null;
 const p=recipe.micro,micro=p&&['H','P','R'].every(k=>finite(p[k])&&p[k]>=0&&p[k]<=1)&&Math.abs(p.H+p.P+p.R-1)<1e-5?{H:p.H,P:p.P,R:p.R}:null;
 return {id:n.id,mass,shape:sh,micro};
}
// Fixed small grid indexing to avoid O(samples * all observations). Proximity
// used only for local decoration, never an acoustic metric. 1.6 is inside the
// conservative minimum radius of the original supported kernel.
function indexNodes(world){
 const cells=new Map(),s=2.5;
 for(const n of world?.nodes??[]){if(!n.valid||n.notComparable||!['ground','horizon'].includes(n.zone)||!finite(n.x)||!finite(n.z)||!visualRecipe(n)?.mosaic?.weights)continue;
  const key=Math.floor(n.x/s)+':'+Math.floor(n.z/s),arr=cells.get(key)??[];arr.push(n);cells.set(key,arr);}
 return (x,z)=>{const i=Math.floor(x/s),j=Math.floor(z/s);let best=null,d=1.6**2;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const n of cells.get((i+a)+':'+(j+b))??[]){
  const k=(n.x-x)**2+(n.z-z)**2;if(k<d||k===d&&String(n.id)<String(best?.id)){best=n;d=k;}}
  return best;};
}
function surfaceQ(H,S,x,z,yaw){
 const r=.23,ok=[[x-r,z],[x+r,z],[x,z-r],[x,z+r]].every(([a,b])=>S(a,b)>.05),dx=ok?C((H(x+r,z)-H(x-r,z))/(2*r),-1.4,1.4):0,dz=ok?C((H(x,z+r)-H(x,z-r))/(2*r),-1.4,1.4):0;
 const normal=V(-dx,1,-dz).normalize(),slope=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),normal),rot=new THREE.Quaternion().setFromAxisAngle(V(0,1,0),yaw);
 return slope.multiply(rot);
}
function colorFor(m,kind,style,detail,shade){
 const palette=COLORS[style]??COLORS.garden,c=new THREE.Color(0,0,0);
 for(const k of KEYS)c.add(new THREE.Color(palette[k]).multiplyScalar(m[k]));
 c.lerp(new THREE.Color(palette[kind]),.56);
 if(detail?.micro){const p=detail.micro;c.lerp(new THREE.Color('#f1e8bb'),p.H*.10+p.P*.18*shade);c.lerp(new THREE.Color('#7796a4'),p.R*.08);}
 c.multiplyScalar(.91+.16*shade);return c;
}
function validateFootprint(template,x,z,scale,quat,H,S,water){
 // Conservative all template vertices support test before instancing. Land
 // cover is not added to the support field. Include small raster margin.
 for(const f of template){const samples=[...f.p,f.p[0].clone().lerp(f.p[1],.5),f.p[1].clone().lerp(f.p[2],.5),f.p[2].clone().lerp(f.p[0],.5),f.p[0].clone().add(f.p[1]).add(f.p[2]).multiplyScalar(1/3)];for(const v of samples){const d=v.clone().multiply(scale).applyQuaternion(quat),xx=x+d.x,zz=z+d.z;if(S(xx,zz)<.010||H(xx,zz)<=water+.018)return false;}}
 return true;
}
export function buildGroundCoverPlan(world,terrain,style='garden',sphereMode='off',options={}){
 const H=terrain?.userData?.heightAt,S=terrain?.userData?.supportAt,water=terrain?.userData?.waterLevel??-.08,sphere=sphereMode!=='off',items=[];
 if(!H||!S||typeof terrain?.userData?.materialAt!=='function')return {version:GROUND_COVER_VERSION,style,sphereMode,items,stats:{candidates:0,rendered:0,faces:0},meaning:'no supported mosaic terrain'};
 const nearest=indexNodes(world),candidates=[];
 // Deterministic jitter independent of source count/order. A fixed rank cap
 // spreads dense regions across the whole land without false sample counts.
 const n=Math.floor(2*EXTENT/STEP);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=-EXTENT+(i+.18+.64*U(i,j,1))*STEP,z=-EXTENT+(j+.18+.64*U(i,j,2))*STEP,s=S(x,z),h=H(x,z);
  if(!(s>.075&&h>water+.045))continue;const mix=localMix(terrain,x,z);if(!mix)continue;
  if(U(i,j,3)>.38+.52*Math.sqrt(s))continue;
  candidates.push({i,j,x,z,h,s,mix,rank:U(i,j,4)});
 }
 candidates.sort((a,b)=>a.rank-b.rank||a.i-b.i||a.j-b.j);
 const limit=Math.min(GROUND_COVER_LIMIT,Math.max(0,Number.isInteger(options.limit)?options.limit:GROUND_COVER_LIMIT));
 for(const c of candidates){if(items.length>=limit)break;const {x,z,h,mix,i,j}=c,kind=materialKind(mix,U(i,j,5)),band=Math.floor(U(i,j,6)*8),detail=detailFor(nearest(x,z),band);
  const template=kind==='forest'?'leaf':kind==='snow'?'frost':kind==='crystal'?'crystal':U(i,j,7)<.24?'ripple':'pebble';
  // No source count: same fixed sampling rule, normalized measured-band
  // decoration width only. Undefined observer stays neutral.
  const width=detail?.mass===null||detail?.mass===undefined?1:.74+.45*Math.sqrt(8*detail.mass/(1+8*detail.mass));
  const shape=detail?.shape,height=shape?.contrast===undefined?1:.80+.40*shape.contrast,spread=shape?.spread===undefined?1:.86+.28*C(shape.spread*3);
  // Occasional larger clumps make the field legible at bird's-eye scale.
  // This decorative repeatable size variation never encodes source count.
  const clump=U(i,j,11)<.19?1.42:1;
  const baseSize=(kind==='forest'?.67:kind==='snow'?.58:kind==='crystal'?.52:.60)*(.73+.62*U(i,j,8))*(.84+.22*Math.sqrt(c.s))*clump;
  const scale=V(baseSize*width*spread,baseSize*height,baseSize*width),yaw=U(i,j,9)*2*Math.PI,localQ=surfaceQ(H,S,x,z,yaw);
  if(!validateFootprint(COVER_TEMPLATES[template],x,z,scale,localQ,H,S,water))continue;
  const pos=sphere?surfacePoint(x,z,h+.035):V(x,h+.035,z),quat=sphere?new THREE.Quaternion().setFromRotationMatrix(sphereFrame(x,z).basis).multiply(localQ):localQ;
  if(sphere)scale.multiplyScalar(.82);
  const matrix=new THREE.Matrix4().compose(pos,quat,scale),color=colorFor(mix,kind,style,detail,U(i,j,10));
  items.push({key:i+':'+j,x,z,kind,template,mix,detailId:detail?.id??null,scale,matrix,origin:pos,color,rank:c.rank});
 }
 return {version:GROUND_COVER_VERSION,style,sphereMode,items,stats:{candidates:candidates.length,rendered:items.length,faces:items.reduce((s,o)=>s+COVER_TEMPLATES[o.template].length,0)},meaning:'fixed sampled decorative ground-cover density; not counts of sound sources, geographic vegetation, or additional measurements'};
}
function geometryOf(template){const pos=[],colors=[];for(const f of template)for(const v of f.p){pos.push(v.x,v.y,v.z);colors.push(f.shade,f.shade,f.shade)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;}
export function buildGroundCoverLayer(plan){
 const root=new THREE.Group();root.name='Mosaic ground cover · decorative fixed-density plants and grains';const batches=new Map(),owned=[];
 for(const o of plan?.items??[]){const a=batches.get(o.template)??[];a.push(o);batches.set(o.template,a);}
 for(const [name,rows] of batches){
  const geo=geometryOf(COVER_TEMPLATES[name]),mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.9,depthTest:true,depthWrite:true,emissive:new THREE.Color(name==='crystal'?'#8080a8':'#000000'),emissiveIntensity:name==='crystal'?.11:0});
  const mesh=new THREE.InstancedMesh(geo,mat,rows.length);mesh.name='cover-'+name;mesh.raycast=()=>{};mesh.userData={role:'mosaic-ground-cover',selectable:false,evidence:false,nodeIds:[]};
  for(let i=0;i<rows.length;i++){mesh.setMatrixAt(i,rows[i].matrix);mesh.setColorAt(i,rows[i].color);}mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();root.add(mesh);owned.push({mesh,geo,mat});
 }
 root.visible=owned.length>0;root.userData={role:'mosaic-ground-cover',evidence:false,selectable:false,stats:plan?.stats,dispose(){root.visible=false;for(const {mesh,geo,mat} of owned.splice(0)){root.remove(mesh);mesh.dispose();geo.dispose();mat.dispose();}}};return root;
}
function projection(v,c,w,h){const d=-v.clone().applyMatrix4(c.matrixWorldInverse).z,q=v.clone().project(c);if(d<=Math.max(.08,c.near)||d>=c.far||![q.x,q.y,q.z].every(finite)||q.z< -1||q.z>1)return null;return {x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h,d};}
function insideVisible(v,c,t){const H=t?.userData?.heightAt,S=t?.userData?.supportAt;if(!H||!S)return true;for(let i=1;i<=10;i++){const q=c.position.clone().lerp(v,i/11),r=q.length();if(r<1e-5)continue;const x=Math.atan2(q.x,q.z)/Math.PI*43,z=Math.asin(C(q.y/r,-1,1))/(Math.PI/2)*43;if(S(x,z)>.008&&r>SPHERE_RADIUS-H(x,z)*.80+.22)return false;}return true;}
export function drawGroundCover2D(ctx,plan,camera,opts={}){
 const w=opts.width,h=opts.height,terrain=opts.terrain,mode=plan?.sphereMode??'off';if(!plan||!camera||!(w>0&&h>0)||opts.view==='map')return {items:0,faces:0,impostors:0};
 camera.updateMatrixWorld(true);const candidates=[],patches=[],dots=[];let count=0;
 for(const o of plan.items){
  const p=projection(o.origin,camera,w,h);if(!p||p.x<-10||p.x>w+10||p.y<-10||p.y>h+10)continue;
  const size=h*Math.max(o.scale.x,o.scale.y,o.scale.z)/(Math.max(1,p.d)*2*Math.tan(THREE.MathUtils.degToRad(camera.fov??60)/2));
  if(size<.55)continue;
  candidates.push({o,p,size});
 }
 // Rank with screen visibility then deterministic original spatial sampling;
 // never convert nearby positions to relation. Distant details use one pixel
 // silhouette at the same real origin, not additional points.
 candidates.sort((a,b)=>a.o.rank-b.o.rank);const cap=Math.min(CPU_CAP,Math.max(0,Number.isInteger(opts.maxItems)?opts.maxItems:CPU_CAP));
 for(const {o,p,size} of candidates.slice(0,cap)){
  if(mode==='off'&&!growthTerrainVisible(o.origin.clone().add(V(0,.12,0)),camera,terrain))continue;
  if(mode==='inside'&&!insideVisible(o.origin,camera,terrain))continue;
  if(typeof opts.isOccluded==='function'&&opts.isOccluded(o.origin)!==false)continue;
  count++;
  if(size<2.25){dots.push({p,r:Math.max(.55,size*.48),col:'#'+o.color.getHexString(),d:p.d});continue;}
  for(const f of COVER_TEMPLATES[o.template]){
   const ps=f.p.map(v=>v.clone().applyMatrix4(o.matrix)),pp=ps.map(v=>projection(v,camera,w,h));if(!pp.every(Boolean))continue;
   if(pp.every(q=>q.x<0)||pp.every(q=>q.x>w)||pp.every(q=>q.y<0)||pp.every(q=>q.y>h))continue;
   const norm=ps[1].clone().sub(ps[0]).cross(ps[2].clone().sub(ps[0])).normalize(),light=.82+.18*Math.abs(norm.dot(V(-.4,.8,.32).normalize())),c=o.color.clone().multiplyScalar(f.shade*light);
   patches.push({p:pp,col:'#'+c.getHexString(),d:pp.reduce((s,q)=>s+q.d,0)/3});
  }
 }
 const rows=[...patches,...dots].sort((a,b)=>b.d-a.d);ctx.save();for(const f of rows){ctx.beginPath();if(f.r)ctx.ellipse(f.p.x,f.p.y,f.r,f.r*.68,0,0,Math.PI*2);else{ctx.moveTo(f.p[0].x,f.p[0].y);ctx.lineTo(f.p[1].x,f.p[1].y);ctx.lineTo(f.p[2].x,f.p[2].y);ctx.closePath();}ctx.fillStyle=f.col;ctx.fill();}ctx.restore();
 return {items:count,faces:patches.length,impostors:dots.length};
}
export function createGroundCoverCpuLayer(makeCanvas=null){
 const factory=makeCanvas??(()=>typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):globalThis.document?.createElement?.('canvas')??null);
 let canvas=null,lastKey=null,lastPlan=null,lastStats=null;
 return {draw(ctx,plan,camera,opts={}){
  if(!plan||!camera||opts.view==='map')return {items:0,faces:0,impostors:0,cacheHit:false};
  if(typeof opts.isOccluded==='function')return {...drawGroundCover2D(ctx,plan,camera,opts),cacheHit:false};
  camera.updateMatrixWorld(true);const {width:w,height:h}=opts,dpr=opts.dpr??1;if(!(w>0&&h>0&&dpr>0))return {items:0,faces:0,impostors:0,cacheHit:false};
  const key=[w,h,dpr,opts.view,opts.maxItems,...camera.matrixWorld.elements,...camera.projectionMatrix.elements].join('|');
  if(canvas&&lastKey===key&&lastPlan===plan){ctx.drawImage(canvas,0,0,w,h);return {...lastStats,cacheHit:true};}
  if(!canvas)try{canvas=factory()}catch{canvas=null;}
  if(!canvas)return {...drawGroundCover2D(ctx,plan,camera,opts),cacheHit:false};
  const sub=canvas.getContext('2d',{alpha:true});if(!sub){canvas=null;return {...drawGroundCover2D(ctx,plan,camera,opts),cacheHit:false};}
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);sub.setTransform(dpr,0,0,dpr,0,0);lastStats=drawGroundCover2D(sub,plan,camera,opts);lastKey=key;lastPlan=plan;ctx.drawImage(canvas,0,0,w,h);return {...lastStats,cacheHit:false};
 },clear(){canvas=null;lastKey=null;lastPlan=null;lastStats=null;}};
}
