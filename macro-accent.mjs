import * as THREE from './vendor/three.module.min.js';
import {macroRecipe,MACRO_VISUAL_VERSION} from './macro-visual.mjs';
import {macroDistance,MACRO_VERSION} from './macro-observer.mjs';
import {nodeBase,surfacePoint,sphereFrame,SPHERE_RADIUS} from './worldrium.mjs';
import {growthTerrainVisible} from './growth-markers.mjs';
export const MACRO_ACCENT_VERSION='soundrium.macro-accent.v1';
export const MACRO_CAPS=Object.freeze({5:72,30:12});
const BANDS=['#777bb0','#5b8bc5','#479dba','#45ad96','#94b95a','#d2b44e','#dc9464','#c77497'];
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite,V=(x,y,z)=>new THREE.Vector3(x,y,z);
const COLORS={garden:{paper:'#a4c1a0',edge:'#d5ca8c',leaf:'#83b0a0',det:'#b8a77d',lam:'#c2a5bd',wave:'#87b2bc'},abstract:{paper:'#a7b6d8',edge:'#e0d6b2',leaf:'#7faebc',det:'#c3b49e',lam:'#c7b0dc',wave:'#9fb8e7'}};

const sourceOf=n=>n?.sourceHash??(typeof n?.id==='string'&&/^[a-f0-9]{64}:\d+:\d+$/.test(n.id)?n.id.split(':')[0]:null);
const get=(m,k)=>m instanceof Map?m.get(k):m&&Object.prototype.hasOwnProperty.call(m,k)?m[k]:undefined;
function macroAt(mapping,id,scale){
 const direct=get(mapping,id+'|'+scale);if(direct?.support)return direct;
 const nested=get(mapping,id);if(nested?.support)return nested.scaleSeconds===scale?nested:null;
 if(Array.isArray(nested))return nested.find(w=>w?.support&&w.scaleSeconds===scale)??null;
 return get(nested,scale)??null;
}
function sameMembers(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((id,i)=>id===b[i]);}
function aggregateRecipe(world,node,scale,w,base=null){
 const s=w?.support,frames=node.endFrame-node.startFrame;
 if(!w||!Number.isSafeInteger(frames)||frames<=0||!Number.isSafeInteger(w.startFrame)||w.startFrame<0||w.startFrame%(scale*frames)!==0||w.id!==w.sourceHash+':macro-block:'+scale+'s:'+w.startFrame+':'+w.endFrame+':'+encodeURIComponent(s?.domain)+':'+(w.numericOnly?'numeric':'observed')||!finite(w.start)||!finite(w.end)||Math.abs(w.start-w.startFrame/frames)>1e-8||Math.abs(w.end-w.endFrame/frames)>1e-8||w.scaleSeconds!==scale||!s||s.scaleSeconds!==scale||s.sourceMetadataMismatch===true||s.sourceRate!==frames||w.sourceHash!==sourceOf(node)||s.sourceHash!==w.sourceHash||s.domain!==node.comparisonDomain||w.startFrame!==node.startFrame||w.endFrame!==w.startFrame+scale*frames||s.startFrame!==w.startFrame||s.endFrame!==w.endFrame||!Array.isArray(s.memberIds)||s.memberIds.length!==scale||s.memberIds[0]!==node.id||new Set(s.memberIds).size!==scale||s.numericOnly!==w.numericOnly||w.numericOnly!==(node.numericOnly===true))return base;
 if(base&&(!sameMembers(base.memberIds,s.memberIds)||base.source!==s.sourceHash||base.domain!==s.domain||base.support.actualStartFrame!==s.startFrame||base.support.actualEndFrame!==s.endFrame))return base;
 const map=new Map(world.nodes.map(n=>[n.id,n]));for(let j=0;j<scale;j++){const n=map.get(s.memberIds[j]);if(n&&(sourceOf(n)!==s.sourceHash||n.comparisonDomain!==s.domain||n.startFrame!==s.startFrame+j*frames||n.endFrame!==s.startFrame+(j+1)*frames))return base;}
 const supportOf=q=>q?.version===MACRO_VERSION&&q.valid===true&&q.reason===null&&q.support?.sourceHash===s.sourceHash&&q.support?.domain===s.domain&&q.support?.sourceRate===frames&&q.support?.scaleSeconds===scale&&q.support?.startFrame===s.startFrame&&q.support?.endFrame===s.endFrame&&q.support?.numericOnly===s.numericOnly&&sameMembers(q.support?.memberIds,s.memberIds);
 let texture=null,shape=null,level=null;
 if(macroDistance(w,w,'texture-conditional-coarse')===0){const t=w.texture.conditional;texture={mass:[...t.coarse],nonzeroSeconds:t.nonzeroSeconds,zeroBandSeconds:t.zeroBandSeconds,interpretation:'equal-duration mean of nonzero normalized 1s PDFs, not absolute energy'};}
 if(macroDistance(w,w,'shape-envelope')===0){
  const o=w.shape,span=s.endFrame-s.startFrame,bins=o.bins,weights=bins.map((b,i)=>o.relativeRms[i]**2*(b.endFrame-b.startFrame)),total=weights.reduce((a,b)=>a+b,0),centers=bins.map(b=>(b.startFrame+b.endFrame-2*s.startFrame)/(2*span));
  const tc=weights.reduce((sum,z,i)=>sum+z*centers[i],0)/total,spread=Math.sqrt(weights.reduce((sum,z,i)=>sum+z*(centers[i]-tc)**2,0)/total),contrast=1-bins.reduce((sum,b,i)=>sum+o.relativeRms[i]*(b.endFrame-b.startFrame),0)/span;
  if([tc,spread,contrast].every(finite)&&Math.abs(tc-o.temporalCentroid)<1e-8&&Math.abs(spread-o.temporalSpread)<1e-8&&Math.abs(contrast-o.contrast)<1e-8)shape={temporalSpread:spread,contrast:C(contrast)};
 }
 const L=w.level;
 if(supportOf(L)&&L.type==='level'&&finite(L.rms)&&L.rms>=0&&L.silence===(L.rms===0)&&((L.rms===0&&L.rmsDb===null)||(L.rms>0&&finite(L.rmsDb)&&Math.abs(L.rmsDb-20*Math.log10(L.rms))<1e-8)))level={rmsDb:L.rmsDb,silence:L.silence,normalized:L.silence?0:C((L.rmsDb+72)/72),interpretation:'pooled complete sample RMS dBFS, illustrative size/pigment, not SPL'};
 if(!texture&&!shape&&!level)return base;
 const out=base??{version:MACRO_VISUAL_VERSION,windowId:w.id,anchorId:node.id,source:w.sourceHash,domain:s.domain,scaleSeconds:scale,memberIds:[...s.memberIds],support:{actualStartFrame:s.startFrame,actualEndFrame:s.endFrame},recurrence:null,rhythm:null,rhythmState:'undefined',numericOnly:w.numericOnly,visualFamily:scale===5?'time-strata':'time-canopy'};
 return {...out,aggregate:{compiledWindowId:w.id,texture,shape,level}};
}
function pigment(color,decor,band=null){if(!decor)return color;let c=new THREE.Color(color);if(decor.texture&&band!==null)c.lerp(new THREE.Color(BANDS[band]),.16+.44*Math.sqrt(decor.texture.mass[band]));if(decor.shape)c.lerp(new THREE.Color('#dfbb99'),decor.shape.contrast*.16);if(decor.level)c.lerp(new THREE.Color('#fff8db'),decor.level.normalized*.14);return '#'+c.getHexString();}
function massContour(decor,t){if(!decor?.texture)return 1;const u=((t/(Math.PI*2)%1+1)%1)*8,i=Math.floor(u),q=u-i,m=decor.texture.mass,a=Math.sqrt(m[i]),b=Math.sqrt(m[(i+1)%8]);return .82+.29*(a+(b-a)*q);}

function tri(out,a,b,c,col){out.push({p:[a,b,c],c:col});}
function quad(out,a,b,c,d,col){tri(out,a,b,c,col);tri(out,a,c,d,col);}
function sheet(out,y,r,col,shape=null,decor=null){
 const N=decor?.texture?24:shape?Math.min(20,Math.max(12,shape.crests*2+2)):12,S=t=>(shape?1+shape.amplitude*Math.cos(t*shape.crests):1)*massContour(decor,t);
 for(let j=0;j<N;j++){const a=j/N*Math.PI*2,b=(j+1)/N*Math.PI*2;tri(out,V(0,y+.025,0),V(r*S(a)*Math.cos(a),y,r*S(a)*Math.sin(a)),V(r*S(b)*Math.cos(b),y,r*S(b)*Math.sin(b)),pigment(col,decor,Math.floor((j+.5)*8/N)));}
}
function ring(out,y,r,width,col,shape=null){
 // Need sufficient angular samples for the bounded scallop. Low-poly geometry
 // uses 2*crests+2 segments at most 20; exact cycle count is not encoded.
 const N=shape?Math.min(20,Math.max(12,shape.crests*2+2)):12,S=t=>shape?1+shape.amplitude*Math.cos(t*shape.crests):1,P=(t,w)=>V((r+w)*S(t)*Math.cos(t),y,(r+w)*S(t)*Math.sin(t));
 for(let j=0;j<N;j++){const a=j/N*Math.PI*2,b=(j+1)/N*Math.PI*2;quad(out,P(a,-width/2),P(b,-width/2),P(b,width/2),P(a,width/2),col)}
}
function leaf(out,a,b,width,height,col){
 const d=b.clone().sub(a),s=V(-d.z,0,d.x).normalize().multiplyScalar(width),m=a.clone().lerp(b,.52).add(V(0,height,0));
 tri(out,a,m.clone().add(s),b,col);tri(out,a,b,m.clone().sub(s),col);
}
function stem(out,a,b,width,col){const d=b.clone().sub(a),p=V(-d.z,0,d.x).normalize().multiplyScalar(width);quad(out,a.clone().sub(p),b.clone().sub(p),b.clone().add(p),a.clone().add(p),col);}
// Decoration grammar derived only from the completed window's valid fields.
// Coordinates and absolute dimensions are fixed art units, not physical size.
export function accentGeometry(recipe,style='garden'){
 if(!recipe||![5,30].includes(recipe.scaleSeconds))return null;
 const col=COLORS[style]??COLORS.garden,faces=[],R=recipe.recurrence,rr=R?.RR??null,ry=recipe.rhythm,decor=recipe.aggregate??null;
 const rimWidth=decor?.shape?1+.7*C(decor.shape.temporalSpread*2):1;
 const wave=ry?{crests:Math.min(8,Math.max(3,Math.round(3+Math.log2(ry.cycles/3)*1.2))),amplitude:.02+.16*ry.acf}:null;
 if(recipe.scaleSeconds===5){
   // Ground paper petals/terraced pages, visible true 3D from any camera.
   const r=.60+(rr??0)*.35;
   sheet(faces,.10,r,col.paper,null,decor);if(wave)ring(faces,.12,r+.025,.045*rimWidth,pigment(col.wave,decor),wave);
   if(rr!==null&&rr>0){const layers=Math.ceil(5*rr);for(let k=1;k<=layers;k++){const u=k/(layers+1),h=.13+u*(.24+.58*rr),rad=r*(1-.48*u);sheet(faces,h,rad,k%2?col.leaf:col.paper,wave,decor);}}
 }else{
   // Larger canopy at existing member, no added trunk edge to other members.
   const r=.72+(rr??0)*.40;sheet(faces,.10,.49,col.paper,null,decor);
   if(rr!==null&&rr>0){const n=Math.ceil(8*rr);for(let j=0;j<n;j++){const t=j/n*Math.PI*2,rad=r*(.65+.22*j/Math.max(n-1,1)),a=V(Math.cos(t)*rad*.28,.42,Math.sin(t)*rad*.28),b=V(Math.cos(t)*rad,.59+.22*rr,Math.sin(t)*rad);leaf(faces,a,b,(.15+.18*rr)*massContour(decor,t),.15,pigment(col.leaf,decor,Math.floor(j*8/n)));}}
   if(R?.DET!==null&&R?.DET!==undefined&&R.DET>0){for(let j=0;j<5;j++){const t=j/5*Math.PI*2,r=.14+.68*R.DET,b=V(Math.cos(t)*r,.20+.60*R.DET,Math.sin(t)*r);stem(faces,V(0,.12,0),b,.02+.025*R.DET,pigment(col.det,decor));}}
   if(R?.LAM!==null&&R?.LAM!==undefined&&R.LAM>0){const n=Math.ceil(3*R.LAM);for(let j=0;j<n;j++)ring(faces,.16+j*.14,.30+.18*R.LAM,.035+.10*R.LAM,pigment(col.lam,decor));}
   if(wave)ring(faces,.90,r,.045*rimWidth,pigment(col.wave,decor),wave);
 }
 if(decor?.shape&&!wave)ring(faces,.115,.53,.026*rimWidth,pigment(col.edge,decor));
 return {faces,traits:{repeatCount:rr===null?null:rr===0?0:Math.ceil((recipe.scaleSeconds===5?5:8)*rr),crestCount:wave?.crests??null,DET:R?.DET??null,LAM:R?.LAM??null}};
}
// The representative never jumps to another member: use the actual first
// member in the verified nonoverlapping window only. Hidden/invalid first
// member = temporarily no accent. Appending later windows does not reorder cap.
export function collectMacroAccents(world,scale,macroByMember=null){
 if(!MACRO_CAPS[scale]||world?.stats?.shortWorldVersion)return [];
 const byId=new Map((world?.nodes??[]).map(n=>[n.id,n])),seen=new Set(),items=[];
 for(const node of world.nodes??[]){
  if(!node.valid||node.notComparable)continue;
  for(const w of node.structure?.longWindows??[]){
   if(w.scaleSeconds!==scale||w.memberIds?.[0]!==node.id||seen.has(w.id))continue;
   seen.add(w.id);const recipe=macroRecipe(world,node.id,scale);
   if(!recipe||recipe.windowId!==w.id)continue;
   const enriched=macroByMember?aggregateRecipe(world,node,scale,macroAt(macroByMember,node.id,scale),recipe):recipe;
   items.push({recipe:enriched,node:byId.get(recipe.anchorId)});
   if(items.length>=MACRO_CAPS[scale])return items;
  }
  if(macroByMember&&!items.some(i=>i.node.id===node.id)){const w=macroAt(macroByMember,node.id,scale),recipe=aggregateRecipe(world,node,scale,w,null);if(recipe?.aggregate){items.push({recipe,node});if(items.length>=MACRO_CAPS[scale])return items;}}
 }return items;
}
function place(item,terrain,mode,style){
 const {node,recipe}=item,sky=node.zone==='sky',sphere=mode!=='off',H=terrain?.userData?.heightAt,S=terrain?.userData?.supportAt,water=terrain?.userData?.waterLevel??-.08;
 if(!sky&&(!H||!S||S(node.x,node.z)<=.008||H(node.x,node.z)<=water+.015))return null;
 if(![node.x,node.y,node.z].every(finite))return null;
 const origin=sphere?nodeBase(node,terrain).point:V(node.x,sky?node.y:H(node.x,node.z),node.z),frame=sphere?sphereFrame(node.x,node.z):null;
 const scale=(recipe.scaleSeconds===5?.78:1.20)*(recipe.aggregate?.level?.normalized===undefined?1:.85+.30*recipe.aggregate.level.normalized);
 const map=v=>{
  const dx=v.x*scale,dz=v.z*scale,dy=(v.y+.035)*scale;
  if(sky)return sphere?origin.clone().addScaledVector(frame.east,dx).addScaledVector(frame.inward,dy).addScaledVector(frame.north,dz):origin.clone().add(V(dx,dy,dz));
  const x=node.x+dx,z=node.z+dz;if(S(x,z)<=.008||H(x,z)<=water+.015)return null;
  const y=H(x,z)+dy;return sphere?surfacePoint(x,z,y):V(x,y,z);
 };
 const geometry=accentGeometry(recipe,style),faces=[];
 for(const f of geometry.faces){const p=f.p.map(map);if(p.every(Boolean)&&p.every(v=>v.toArray().every(finite)))faces.push({p,c:f.c});}
 if(!faces.length)return null;
 return {id:node.id,windowId:recipe.windowId,sourceKind:recipe.numericOnly?'hypothetical-numeric':'recorded-observation',scaleSeconds:recipe.scaleSeconds,origin,faces,traits:geometry.traits,recipe,zone:node.zone};
}
export function buildMacroAccentPlan(world,terrain,scale,style='garden',sphereMode='off',macroByMember=null){
 const candidates=collectMacroAccents(world,scale,macroByMember),accents=candidates.map(item=>place(item,terrain,sphereMode,style)).filter(Boolean);
 return {version:MACRO_ACCENT_VERSION,scaleSeconds:scale,style,sphereMode,accents,stats:{supportedWindows:candidates.length,renderedWindows:accents.length,faces:accents.reduce((n,a)=>n+a.faces.length,0)},meaning:'completed 5/30s window local world ornament on first observed member; nonmetric, no new terrain support'};
}
// One static batch; CPU projection shares every face and fixed world transform.
export function buildMacroAccentLayer(plan){
 const group=new THREE.Group();group.name='Completed temporal window accents | local decorative geometry';
 const p=[],c=[];for(const a of plan?.accents??[])for(const f of a.faces){const color=new THREE.Color(f.c);for(const v of f.p){p.push(v.x,v.y,v.z);c.push(color.r,color.g,color.b);}}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));geo.computeVertexNormals();
 const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.9,metalness:0,depthWrite:true,depthTest:true});
 const mesh=new THREE.Mesh(geo,mat);mesh.raycast=()=>{};mesh.userData={role:'completed-temporal-window-ornament',selectable:false,evidence:false,nodeIds:[]};group.add(mesh);group.visible=p.length>0;
 group.userData={role:'completed-temporal-window-ornament',selectable:false,evidence:false,scaleSeconds:plan?.scaleSeconds,stats:plan?.stats,dispose(){group.visible=false;group.remove(mesh);geo.dispose();mat.dispose();}};return group;
}
function projection(v,c,w,h){const z=-v.clone().applyMatrix4(c.matrixWorldInverse).z,q=v.clone().project(c);if(z<=Math.max(.08,c.near)||z>=c.far||![q.x,q.y,q.z].every(finite)||q.z< -1||q.z>1)return null;return {x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h,d:z};}
function insideVisible(v,c,terrain){const H=terrain?.userData?.heightAt,S=terrain?.userData?.supportAt;if(!H||!S)return true;
 for(let i=1;i<=12;i++){const q=c.position.clone().lerp(v,i/13),r=q.length();if(r<1e-5)continue;const x=Math.atan2(q.x,q.z)/Math.PI*43,z=Math.asin(C(q.y/r,-1,1))/(Math.PI/2)*43;if(S(x,z)>.008&&r>SPHERE_RADIUS-H(x,z)*.80+.24)return false;}return true;}
export function drawMacroAccents2D(ctx,plan,camera,opts={}){
 const w=opts.width,h=opts.height,terrain=opts.terrain,mode=plan?.sphereMode??'off';if(!plan||!camera||!(w>0&&h>0))return {windows:0,faces:0};
 camera.updateMatrixWorld(true);const patches=[];let windows=0;
 for(const a of plan.accents){const center=projection(a.origin,camera,w,h);if(!center||center.x< -45||center.x>w+45||center.y< -45||center.y>h+45)continue;
  // Sub-pixel distant accents are omitted from CPU view only, never ledger.
  const size=h*(a.scaleSeconds===5?.78:1.20)/(Math.max(1,center.d)*2*Math.tan(THREE.MathUtils.degToRad(camera.fov??60)/2));if(size<1.5)continue;
  if(mode==='off'&&opts.view!=='map'&&!growthTerrainVisible(a.origin.clone().add(V(0,.12,0)),camera,terrain))continue;
  if(mode==='inside'&&!insideVisible(a.origin,camera,terrain))continue;
  if(typeof opts.isOccluded==='function'&&opts.isOccluded(a.origin)!==false)continue;
  let drawn=0;for(const f of a.faces){const p=f.p.map(v=>projection(v,camera,w,h));if(!p.every(Boolean))continue;
   if(p.every(q=>q.x<0)||p.every(q=>q.x>w)||p.every(q=>q.y<0)||p.every(q=>q.y>h))continue;
   const center=f.p[0].clone().add(f.p[1]).add(f.p[2]).multiplyScalar(1/3),n=f.p[1].clone().sub(f.p[0]).cross(f.p[2].clone().sub(f.p[0])).normalize();
   const light=.82+.18*Math.abs(n.dot(V(-.4,.8,.32).normalize())),col=new THREE.Color(f.c).multiplyScalar(light);
   patches.push({p,c:'#'+col.getHexString(),d:p.reduce((s,v)=>s+v.d,0)/3});drawn++;
  }if(drawn)windows++;
 }
 patches.sort((a,b)=>b.d-a.d);ctx.save();
 for(const f of patches){ctx.beginPath();ctx.moveTo(f.p[0].x,f.p[0].y);ctx.lineTo(f.p[1].x,f.p[1].y);ctx.lineTo(f.p[2].x,f.p[2].y);ctx.closePath();ctx.fillStyle=f.c;ctx.fill();}
 ctx.restore();return {windows,faces:patches.length};
}
