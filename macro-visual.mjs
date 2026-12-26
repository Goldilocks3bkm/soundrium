import * as THREE from './vendor/three.module.min.js';
import {growthFrontVisible,growthTerrainVisible} from './growth-markers.mjs';
export const MACRO_VISUAL_VERSION='soundrium.macro-visual.v1';
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite,unit=x=>finite(x)&&x>=0&&x<=1;
const V=(x,y,z)=>new THREE.Vector3(x,y,z),key=(x)=>JSON.stringify(x);
// Windows are existing retrospective 5/30s observers on one-second members.
// No read of acoustic edges, no coordinates are generated here, no new visit.
export function macroRecipe(world,selectedId,scale){
 if(![5,30].includes(scale)||typeof selectedId!=='string'||world?.stats?.shortWorldVersion)return null;
 const node=world.nodes?.find(n=>n.id===selectedId&&n.valid&&!n.notComparable);
 if(!node)return null;
 const candidates=(node.structure?.longWindows??[]).filter(w=>w.scaleSeconds===scale&&w.nonoverlap===true&&typeof w.id==='string'&&Array.isArray(w.memberIds)&&w.memberIds.length===scale&&new Set(w.memberIds).size===scale&&w.memberIds.includes(node.id)&&typeof w.source==='string'&&typeof w.domain==='string');
 // Ambiguous membership is not arbitrarily resolved.
 if(candidates.length!==1)return null;
 const w=candidates[0],source=w.source,domain=w.domain,matching=s=>s?.scaleSeconds===scale&&s.source===source&&s.domain===domain&&Number.isSafeInteger(s.actualStartFrame)&&Number.isSafeInteger(s.actualEndFrame)&&s.actualEndFrame>s.actualStartFrame;
 const rr=w.recurrence,ry=w.rhythm;
 let recurrence=null,rhythm=null,rhythmState='undefined';
 if(rr?.valid===true&&rr.observer==='recurrence-long'&&matching(rr.support)&&rr.support.validFrames===scale&&unit(rr.RR)&&rr.support.segments===1&&rr.support.hopSeconds===1){
  recurrence={RR:rr.RR,DET:scale===30&&unit(rr.DET)?rr.DET:null,LAM:scale===30&&unit(rr.LAM)?rr.LAM:null,support:{...rr.support}};
 }
 if(ry?.valid===true&&ry.observer==='rhythm'&&matching(ry.support)&&ry.support.samples===scale*20&&ry.support.envelopeHz===20){
  const c=ry.strongest;
  if(c&&finite(c.periodSeconds)&&c.periodSeconds>0&&unit(c.acf)&&finite(c.cycles)&&c.cycles>=3&&Math.abs(c.cycles-scale/c.periodSeconds)<1e-7){
   rhythm={periodSeconds:c.periodSeconds,acf:c.acf,cycles:c.cycles,phaseKnown:false,support:{...ry.support}};rhythmState='candidate';
  }else if(!c)rhythmState='candidate-absent';
 }
 // No valid shape support = no decorative geometry. RR=0 is supported zero;
 // measured no-rhythm-candidate alone does not justify an invented crest.
 if(!recurrence&&!rhythm)return null;
 if(recurrence&&rhythm&&(recurrence.support.actualStartFrame!==rhythm.support.actualStartFrame||recurrence.support.actualEndFrame!==rhythm.support.actualEndFrame))return null;
 const support=recurrence?.support??rhythm.support;
 const allIds=new Set(world.nodes.filter(n=>n.valid&&!n.notComparable).map(n=>n.id));
 return {version:MACRO_VISUAL_VERSION,windowId:w.id,anchorId:node.id,source,domain,scaleSeconds:scale,memberIds:[...w.memberIds],visibleMemberCount:w.memberIds.filter(i=>allIds.has(i)).length,
  support:{actualStartFrame:support.actualStartFrame,actualEndFrame:support.actualEndFrame},recurrence,rhythm,rhythmState,
  visualFamily:scale===5?'time-strata':'time-canopy',numericOnly:node.numericOnly===true,
  interpretation:'completed recorded window, local nonmetric ornament; no physical direction or new acoustic relation'};
}
// Retrospective aggregate does not become a causal partial estimate by
// scrubbing. Optional cursor is actual time in this window, while artistic
// reveal is a separate explicitly indicated display property.
export function macroState(recipe,{sourceElapsedSeconds=null,artReveal=1}={}){
 if(recipe?.version!==MACRO_VISUAL_VERSION)return null;
 const cursor=finite(sourceElapsedSeconds)&&sourceElapsedSeconds>=0&&sourceElapsedSeconds<=recipe.scaleSeconds?sourceElapsedSeconds/recipe.scaleSeconds:null;
 return {recurrence:recipe.recurrence,rhythm:recipe.rhythm,cursor,artReveal:C(finite(artReveal)?artReveal:1),retrospective:true,sourceSeconds:cursor===null?null:sourceElapsedSeconds};
}
const PAL={page:'#a7c4af',edge:'#d9d29e',leaf:'#84b7b1',lam:'#d0b4d9',det:'#e4c695',ink:'#638f8b',wave:'#8cb6cd'};
function tri(out,p,c){out.push({p,c})}
function quad(out,a,b,c,d,col){tri(out,[a,b,c],col);tri(out,[a,c,d],col);}
function ring(out,y,r,w,col,scallop=null,start=0,end=Math.PI*2){
 const count=Math.max(3,Math.ceil((end-start)/Math.PI*12)),S=(t)=>scallop?1+scallop.amp*Math.cos(t*scallop.crests):1;
 for(let i=0;i<count;i++){const a=start+(end-start)*i/count,b=start+(end-start)*(i+1)/count,rad=(t,e)=>V(Math.cos(t)*(r+e)*S(t),y,Math.sin(t)*(r+e)*S(t));
  quad(out,rad(a,-w*.5),rad(b,-w*.5),rad(b,w*.5),rad(a,w*.5),col);
 }
}
function sheet(out,y,r,col,scallop=null){
 const count=24,center=V(0,y+.035,0),S=t=>scallop?1+scallop.amp*Math.cos(t*scallop.crests):1;
 for(let i=0;i<count;i++){const a=i/count*Math.PI*2,b=(i+1)/count*Math.PI*2;
  const x=V(Math.cos(a)*r*S(a),y,Math.sin(a)*r*S(a)),z=V(Math.cos(b)*r*S(b),y,Math.sin(b)*r*S(b));
  tri(out,[center,x,z],col);
 }
}
function branch(out,a,b,width,col){
 // Thin rectangular 3D ribbon, not a new edge between observations.
 const d=b.clone().sub(a),side=V(d.z,0,-d.x);if(side.lengthSq()<1e-8)side.set(1,0,0);side.normalize().multiplyScalar(width);
 quad(out,a.clone().sub(side),b.clone().sub(side),b.clone().add(side),a.clone().add(side),col);
}
function leaf(out,p,r,h,t,col){
 const d=V(Math.cos(t),0,Math.sin(t)),side=V(-Math.sin(t),0,Math.cos(t));
 const a=p.clone().addScaledVector(d,-r*.54),b=p.clone().addScaledVector(d,r),l=p.clone().addScaledVector(side,r*.34).add(V(0,h,0)),q=p.clone().addScaledVector(side,-r*.34).add(V(0,h,0)),c=p.clone().add(V(0,h*.64,0));
 tri(out,[a,l,c],col);tri(out,[l,b,c],col);tri(out,[b,q,c],col);tri(out,[q,a,c],col);
}
// Shared explicit 3D form, bounded triangle count. Scallop count is a bounded
// editor mapping of period ratio; not literal measured source cycle count.
export function macroGeometry(recipe){
 if(recipe?.version!==MACRO_VISUAL_VERSION)return null;
 const out=[],r=recipe.recurrence,y=recipe.rhythm,rr=r?.RR??null;
 const scallop=y?{crests:Math.max(3,Math.min(12,Math.round(3+Math.log2(y.cycles/3)*1.8))),amp:.025+.18*y.acf}:null;
 if(recipe.scaleSeconds===5){
  // One small base presentation contour even with supported RR=0; no repeat
  // shelves when RR=0, and no Rhythm crest if it was not measured.
  sheet(out,.12,.58+(rr??0)*.22,PAL.page,null);
  ring(out,.132,.63+(rr??0)*.22,.04,PAL.edge,scallop);
  if(rr!==null&&rr>0){const layers=Math.ceil(5*rr);for(let j=0;j<layers;j++){
   const u=(j+1)/(layers+1),h=.16+u*(.18+.66*rr),rad=(.54+.30*rr)*(1-.35*u);
   sheet(out,h,rad,j%2?PAL.page:PAL.leaf,scallop);ring(out,h+.015,rad,.025,PAL.edge,scallop);
  }}
 }else{
  // Canopy spans independent structural traits. Equal branch directions are
  // ornamental. DET/LAM omitted entirely if undefined.
  const R=.72+(rr??0)*.28;
  sheet(out,.14,.47,PAL.page,null);ring(out,.15,.54,.034,PAL.edge,scallop);
  if(rr!==null&&rr>0){const count=Math.ceil(8*rr);for(let i=0;i<count;i++){
   const t=i/count*Math.PI*2,rad=R*(.57+.30*i/Math.max(1,count-1));leaf(out,V(Math.cos(t)*rad,.53+.27*rr,Math.sin(t)*rad),.24+.14*rr,.10,t,PAL.leaf);
  }}
  if(r?.DET!==null&&r?.DET!==undefined&&r.DET>0){for(let j=0;j<6;j++){const t=j*Math.PI/3,length=.16+.60*r.DET,top=V(Math.cos(t)*length,.25+.66*r.DET,Math.sin(t)*length);branch(out,V(0,.15,0),top,.022+.036*r.DET,PAL.det);}}
  if(r?.LAM!==null&&r?.LAM!==undefined&&r.LAM>0){const count=Math.ceil(4*r.LAM),thick=.045+.10*r.LAM;
   for(let j=0;j<count;j++){const h=.20+j*.13,rad=.32+.18*r.LAM+j*.04;ring(out,h,rad,thick,PAL.lam);}}
  if(scallop)ring(out,.84,R,.035,PAL.wave,scallop);
 }
 return {triangles:out,traits:{repeatLayers:rr===null?null:rr===0?0:Math.ceil((recipe.scaleSeconds===5?5:8)*rr),rhythmCrests:scallop?.crests??null,rhythmAmplitude:scallop?.amp??null,branchContinuity:r?.DET??null,shelfThickness:r?.LAM??null}};
}
const hidden=(reason,recipe=null)=>({visible:false,reason,windowId:recipe?.windowId??null,anchorId:recipe?.anchorId??null,scaleSeconds:recipe?.scaleSeconds??null});
function project(v,c,w,h){const d=-v.clone().applyMatrix4(c.matrixWorldInverse).z,q=v.clone().project(c);if(d<=Math.max(.08,c.near)||d>=c.far||![q.x,q.y,q.z].every(finite)||q.z< -1||q.z>1)return null;return {x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h,d,z:q.z};}
function guard(anchor,camera,options){
 if(!growthFrontVisible(anchor,camera,options.sphereMode??'off',options.sphereRadius??34))return false;
 if((options.sphereMode??'off')==='off'&&options.view!=='map'&&!growthTerrainVisible(anchor,camera,options.terrain))return false;
 if(options.sphereMode==='inside'&&options.terrain?.userData?.heightAt&&options.terrain?.userData?.supportAt){const H=options.terrain.userData.heightAt,S=options.terrain.userData.supportAt,R=options.sphereRadius??34,E=options.mapExtent??43;for(let i=1;i<=16;i++){const q=camera.position.clone().lerp(anchor,i/17),r=q.length();if(r<1e-5)continue;const x=Math.atan2(q.x,q.z)/Math.PI*E,z=Math.asin(C(q.y/r,-1,1))/(Math.PI/2)*E;if(S(x,z)>.008&&r>R-H(x,z)*.80+.30)return false;}}
 return typeof options.isOccluded!=='function'||options.isOccluded(anchor)===false;
}
export function macroLayout(state,camera,positionOf,opts={}){
 const recipe=state?.recipe;
 if(state?.enabled!==true)return hidden('off',recipe);
 if(!recipe||state.selectedId!==recipe.anchorId)return hidden('stale-or-invalid',recipe);
 const w=opts.width,h=opts.height;
 if(!camera||!(w>0&&h>0)||!positionOf)return hidden('no-camera',recipe);
 camera.updateMatrixWorld(true);
 const anchor=typeof positionOf==='function'?positionOf(recipe.anchorId):positionOf.get?.(recipe.anchorId);
 if(!anchor?.isVector3||!guard(anchor,camera,opts))return hidden('occluded-or-behind',recipe);
 const p=project(anchor,camera,w,h);if(!p||p.x<70||p.x>w-70||p.y<100||p.y>h-40)return hidden('offscreen',recipe);
 const m=macroGeometry(recipe),st=macroState(recipe,state);if(!m||!st)return hidden('invalid',recipe);
 const q=camera.getWorldQuaternion(new THREE.Quaternion()),right=V(1,0,0).applyQuaternion(q),up=V(0,1,0).applyQuaternion(q),toward=V(0,0,1).applyQuaternion(q);
 const px=V((p.x+48)/w*2-1,1-p.y/h*2,p.z).unproject(camera).distanceTo(anchor);
 // A local 3D ornament, projected next to the real anchor. Distances in the
 // glyph's coordinate system are fixed visual size, not measured distances.
 const origin=anchor.clone().addScaledVector(up,px*.25);
 // Tilt chosen for a legible view of the sculptural strata/canopy.
 const normal=up.clone().multiplyScalar(.90).addScaledVector(toward,.435).normalize(),depth=up.clone().multiplyScalar(.435).addScaledVector(toward,-.90).normalize();
 const offset=st.artReveal; // aesthetic reveal only, not partial observation.
 const worldPoint=v=>origin.clone().addScaledVector(right,v.x*px).addScaledVector(normal,v.y*px*offset).addScaledVector(depth,v.z*px*.62);
 const triangles=m.triangles.map(f=>({p:f.p.map(worldPoint),c:f.c}));
 const cursorTriangle=st.cursor===null?null:(()=>{const a=st.cursor*Math.PI*2-Math.PI/2,rad=.97;const center=V(Math.cos(a)*rad,.06,Math.sin(a)*rad),right=V(-Math.sin(a),0,Math.cos(a)),inward=V(-Math.cos(a),0,-Math.sin(a));return {p:[center.clone().addScaledVector(right,-.06),center.clone().addScaledVector(right,.06),center.clone().addScaledVector(inward,.12)].map(worldPoint),c:'#e4a45e',role:'source-time-cursor'};})();
 return {visible:true,reason:null,windowId:recipe.windowId,anchorId:recipe.anchorId,scaleSeconds:recipe.scaleSeconds,recipe,traits:m.traits,triangles,cursorTriangle,center:p,cursor:st.cursor};
}
export function drawMacro2D(ctx,state,camera,positionOf,opts={}){
 const l=macroLayout(state,camera,positionOf,opts);if(!l.visible)return l;
 const {width:w,height:h}=opts,faces=(l.cursorTriangle?[...l.triangles,l.cursorTriangle]:l.triangles).map(f=>({p:f.p.map(v=>project(v,camera,w,h)),c:f.c})).filter(f=>f.p.every(Boolean)).sort((a,b)=>b.p.reduce((s,p)=>s+p.d,0)-a.p.reduce((s,p)=>s+p.d,0));
 ctx.save();ctx.globalAlpha=.84;
 for(const f of faces){ctx.beginPath();ctx.moveTo(f.p[0].x,f.p[0].y);ctx.lineTo(f.p[1].x,f.p[1].y);ctx.lineTo(f.p[2].x,f.p[2].y);ctx.closePath();ctx.fillStyle=f.c;ctx.fill();}
 ctx.restore();return {...l,projectedFaces:faces.length};
}
export function createMacroLayer(){
 const group=new THREE.Group(),geo=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.84,depthTest:true,depthWrite:false,toneMapped:false});
 const mesh=new THREE.Mesh(geo,mat);mesh.frustumCulled=false;mesh.raycast=()=>{};mesh.renderOrder=11;mesh.userData={role:'local-retrospective-window',evidence:false,selectable:false};group.add(mesh);group.visible=false;
 let disposed=false,lastTopology=null;
 function update(state,camera,positionOf,opts={}){
  if(disposed)return hidden('disposed');const l=macroLayout(state,camera,positionOf,opts);group.visible=l.visible;if(!l.visible)return l;
  const faces=(l.cursorTriangle?[...l.triangles,l.cursorTriangle]:[...l.triangles]).map(f=>({f,d:f.p.reduce((s,p)=>s-p.clone().applyMatrix4(camera.matrixWorldInverse).z,0)})).sort((a,b)=>b.d-a.d).map(e=>e.f);const count=faces.length*3,p=geo.getAttribute('position'),c=geo.getAttribute('color'),topology=key([l.windowId,l.traits,count]);
  if(!p||p.count!==count){geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage));geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(count*3),3));lastTopology=null;}
  const pa=geo.getAttribute('position'),ca=geo.getAttribute('color');let i=0;for(const f of faces){const c=new THREE.Color(f.c);for(const v of f.p){pa.setXYZ(i,v.x,v.y,v.z);ca.setXYZ(i,c.r,c.g,c.b);i++;}}
  pa.needsUpdate=true;ca.needsUpdate=true;lastTopology=topology;return l;
 }
 function dispose(){if(disposed)return;disposed=true;group.visible=false;group.remove(mesh);geo.dispose();mat.dispose();}
 group.userData={role:'local-retrospective-window',evidence:false,selectable:false,update,clear:()=>{group.visible=false},dispose};return group;
}
