import * as THREE from './vendor/three.module.min.js';
import {growthFrontVisible,growthTerrainVisible} from './growth-markers.mjs';
// Optional observation microscope. This is a local UI projection, never world
// coordinates, evidence edges, an extra visit, or an interactive sound source.
export const MICRO_WORLD_VERSION='soundrium.micro-world.v1';
export const MICRO_WORLD_COLORS=Object.freeze(['#777bb0','#5b8bc5','#479dba','#45ad96','#94b95a','#d2b44e','#dc9464','#c77497']);
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),finite=Number.isFinite;
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
function validModel(m){
 if(m?.version!=='soundrium.micro-visual.v1'||![50,250].includes(m.scale)||!Array.isArray(m.rows)||m.rows.length!==1000/m.scale||typeof m.parentId!=='string'||typeof m.sourceHash!=='string'||!Number.isSafeInteger(m.sourceRate)||m.sourceRate<=0)return false;
 const {sourceHash:hash,startFrame:a,endFrame:b,sourceRate:rate}=m;
 if(!/^[a-f0-9]{64}$/.test(hash)||m.parentId!==hash+':'+a+':'+b||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||a%rate||b-a!==rate)return false;
 return m.rows.every((r,i)=>r&&r.i===i&&r.startFrame===a+Math.floor(i*rate*m.scale/1000)&&r.endFrame===a+Math.floor((i+1)*rate*m.scale/1000)&&(
  r.state==='unavailable'?r.id===null:
  ['observed','silence'].includes(r.state)&&r.id===hash+':'+m.scale+'ms:'+r.startFrame+':'+r.endFrame&&r.observation?.sourceHash===hash
 ));
}
const massOf=r=>r?.texture?.state==='measured'&&Array.isArray(r.texture.mass)&&r.texture.mass.length===8&&r.texture.mass.every(x=>finite(x)&&x>=0&&x<=1)&&Math.abs(r.texture.mass.reduce((a,b)=>a+b,0)-1)<1e-6?r.texture.mass:null;
const shapeOf=r=>r?.shape?.state==='measured'&&Array.isArray(r.shape.relative)&&r.shape.relative.length>=2&&r.shape.relative.every(x=>finite(x)&&x>=0&&x<=1)?r.shape.relative:null;
function stateOf(r){if(r.state==='unavailable')return 'unavailable';if(r.state==='silence'&&r.level?.state==='measured'&&r.level.rms===0)return 'silence';return r.level?.state==='measured'&&finite(r.level.db)&&r.level.rms>0?'observed':'partial';}
function projection(p,c,w,h){const v=p.clone().applyMatrix4(c.matrixWorldInverse),depth=-v.z;if(depth<=Math.max(.08,c.near)||depth>=c.far)return null;const nd=p.clone().project(c);if(![nd.x,nd.y,nd.z].every(finite)||nd.z< -1||nd.z>1)return null;return {x:(nd.x*.5+.5)*w,y:(.5-nd.y*.5)*h,depth,ndz:nd.z};}
function sphereInsideVisible(p,camera,terrain,sphereRadius,mapExtent){
 const H=terrain?.userData?.heightAt,S=terrain?.userData?.supportAt;if(!H||!S)return true;
 // Sphere interior terrain is a radial surface; check actual supported relief.
 // Ocean/context is not a local occluder. Do not apply flat heightAt to globe xyz.
 for(let i=1;i<=18;i++){const q=camera.position.clone().lerp(p,i/19),r=q.length();if(r<1e-5)continue;
  const x=Math.atan2(q.x,q.z)/Math.PI*mapExtent,z=Math.asin(C(q.y/r,-1,1))/(Math.PI/2)*mapExtent;
  if(S(x,z)>.008&&r>sphereRadius-H(x,z)*.80+.30)return false;
 }return true;
}
function visibility(p,camera,opts){
 const mode=opts.sphereMode??'off',radius=opts.sphereRadius??34;
 if(!growthFrontVisible(p,camera,mode,radius))return false;
 if(mode==='inside'&&!sphereInsideVisible(p,camera,opts.terrain,radius,opts.mapExtent??43))return false;
 if(mode==='off'&&opts.view!=='map'&&!growthTerrainVisible(p,camera,opts.terrain))return false;
 return typeof opts.isOccluded!=='function'||opts.isOccluded(p)===false;
}
function pointAt(x,y,z,c,w,h){return V(x/w*2-1,1-y/h*2,z).unproject(c);}
const result=(reason,model=null)=>({visible:false,reason,total:model?.rows?.length??0,rendered:0,hidden:model?.rows?.length??0,parentId:model?.parentId??null,scale:model?.scale??null});
// Camera-facing illustration around one real anchor. 0ms at top and time
// increasing clockwise. A hidden slot stays a hidden slot: no reflow/reindex.
// When full microscope would leave the viewport, hide it, do not move anchor.
export function prepareMicroWorld(state,camera,positionOf,options={}){
 const m=state?.model,w=options.width,h=options.height;
 if(state?.enabled!==true)return result('off',m);
 if(!validModel(m))return result('invalid-model',m);
 if(state.selectedId!==m.parentId)return result('stale-selection',m);
 if(!camera||!(w>0&&h>0)||!positionOf)return result('no-camera',m);
 camera.updateMatrixWorld(true);
 const anchor=typeof positionOf==='function'?positionOf(m.parentId):positionOf.get?.(m.parentId);
 if(!anchor?.isVector3||!visibility(anchor,camera,options))return result('occluded-or-behind',m);
 const p=projection(anchor,camera,w,h);if(!p)return result('offscreen-anchor',m);
 const many=m.scale===50,radius=many?66:44,glyph=many?8.5:13,extent=Math.ceil(radius+glyph+19),count=m.rows.length;
 if(p.x-extent<0||p.x+extent>w||p.y-extent<0||p.y+extent>h)return result('offscreen-window',m);
 // Entire local plane is derived from the anchor's true projected depth.
 const slots=m.rows.map((row,i)=>{
  const t=i/count*Math.PI*2-Math.PI/2,x=radius*Math.cos(t),y=radius*Math.sin(t);
  const wp=pointAt(p.x+x,p.y+y,p.ndz,camera,w,h);
  const visible=visibility(wp,camera,options);
  return {row,i,x,y,point:wp,visible,kind:stateOf(row)};
 });
 const rendered=slots.filter(s=>s.visible).length;
 if(!rendered)return result('all-slots-occluded',m);
 return {visible:true,reason:null,parentId:m.parentId,scale:m.scale,total:count,rendered,hidden:count-rendered,anchor:anchor.clone(),center:p,radius,glyph,extent,slots,width:w,height:h};
}
function stroke(ctx,x1,y1,x2,y2,color,width=1){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function circle(ctx,x,y,r,fill,strokeColor=null){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill()}if(strokeColor){ctx.strokeStyle=strokeColor;ctx.lineWidth=.8;ctx.stroke()}}
function glyph(ctx,s,g){
 const {x,y,row,kind}=s;ctx.save();ctx.translate(x,y);
 // Missing interval is a cross, measured zero is a hollow ring with horizontal
 // line. Partial observer coverage never borrows a palette or RMS from parent.
 if(kind==='unavailable'){stroke(ctx,-g*.36,-g*.36,g*.36,g*.36,'#a9a8a6',1);stroke(ctx,g*.36,-g*.36,-g*.36,g*.36,'#a9a8a6',1);ctx.restore();return;}
 if(kind==='silence'){circle(ctx,0,0,g*.42,'#fcfcf2b0','#78959c');stroke(ctx,-g*.62,0,g*.62,0,'#78959c',.8);ctx.restore();return;}
 const mass=massOf(row),shape=shapeOf(row),level=kind==='observed'?C((row.level.db+72)/72):null,rad=g*(level===null?.65:.40+.60*level);
 circle(ctx,0,0,g*.94,'#fffbedba');
 if(mass){for(let j=0;j<8;j++){if(mass[j]<=0)continue;const t=j*Math.PI/4-Math.PI/2,len=rad*(.30+.70*Math.sqrt(mass[j])),ww=g*(.10+.31*Math.sqrt(mass[j])),xx=Math.cos(t),yy=Math.sin(t);
  ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(xx*len*.52-yy*ww,yy*len*.52+xx*ww,xx*len,yy*len);ctx.quadraticCurveTo(xx*len*.52+yy*ww,yy*len*.52-xx*ww,0,0);ctx.fillStyle=MICRO_WORLD_COLORS[j];ctx.globalAlpha=.3+.7*Math.sqrt(mass[j]);ctx.fill();}ctx.globalAlpha=1;}
 else {ctx.beginPath();ctx.arc(0,0,rad*.65,0,Math.PI*2);ctx.strokeStyle='#a4a99e';ctx.lineWidth=1;ctx.setLineDash([2,2]);ctx.stroke();ctx.setLineDash([]);}
 if(shape){ctx.beginPath();for(let i=0;i<shape.length;i++){const xx=-g*.74+i/(shape.length-1)*g*1.48,yy=g*(.96-.50*shape[i]);if(i)ctx.lineTo(xx,yy);else ctx.moveTo(xx,yy)}ctx.strokeStyle='#426d69';ctx.lineWidth=.8;ctx.stroke();}
 const mo=row.motion;
 if(mo?.state==='measured'&&finite(mo.tv)&&mo.tv>=0&&mo.tv<=1+1e-8&&finite(mo.deltaHz)){const h=C(mo.tv)*g*.74,dy=-Math.sign(mo.deltaHz)*C(Math.abs(mo.deltaHz)/1000)*g*.6;stroke(ctx,-h*.5,-g*.96,h*.5,-g*.96+dy,'#a678ad',.9);}
 circle(ctx,0,0,1.05,'#fff7d9','#748c80');
 if(kind==='partial')circle(ctx,g*.78,-g*.78,1.2,'#adb3aa');
 ctx.restore();
}
// Shared CPU/WebGL source painting in logical coordinates. No edges between
// intervals. Arc only a printed time ruler for one second's microscope.
export function paintMicroWorld(ctx,layout,x=layout.center?.x,y=layout.center?.y){
 if(!layout?.visible||!finite(x)||!finite(y))return;
 ctx.save();ctx.translate(x,y);ctx.lineCap='round';ctx.lineJoin='round';
 const {radius:r,glyph:g,slots}=layout;
 for(const s of slots){if(!s.visible)continue;ctx.beginPath();const a=s.i/layout.total*Math.PI*2-Math.PI/2;ctx.arc(0,0,r,a-.08,a+.08);ctx.strokeStyle='#fdf7d8aa';ctx.lineWidth=1.2;ctx.stroke();}
 for(const s of slots)if(s.visible)glyph(ctx,s,g);
 // Do not label hidden start as visible. Label states the display is a local
 // clock rather than a physical distance. No text on a missing overall window.
 ctx.font='10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff9e3e0';ctx.fillRect(-49,r+g+4,98,13);ctx.fillStyle='#476b65';ctx.fillText(layout.scale+'ms · 局所観測 ↻',0,r+g+10.5);
 if(slots[0]?.visible){ctx.fillStyle='#fff9e3e0';ctx.fillRect(-11,-r-g-13,22,10);ctx.fillStyle='#476b65';ctx.fillText('0ms',0,-r-g-8);}
 ctx.restore();
}
function stats(layout){const {visible,reason,parentId,scale,total,rendered,hidden}=layout;return {visible,reason,parentId,scale,total,rendered,hidden};}
export function drawMicroWorld2D(ctx,state,camera,positionOf,options={}){
 const layout=prepareMicroWorld(state,camera,positionOf,options);paintMicroWorld(ctx,layout);return stats(layout);
}
// WebGL billboard of the exact same window. Only one mesh, no child picking,
// no changes to layer root transform. Caller attaches to an identity scene root.
export function createMicroWorldLayer(makeCanvas=null){
 const group=new THREE.Group();group.name='Local time microscope — presentation only';
 group.visible=false;const geometry=new THREE.PlaneGeometry(1,1),material=new THREE.MeshBasicMaterial({transparent:true,depthTest:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide});
 const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=16;mesh.raycast=()=>{};mesh.userData={role:'local-observation-window',selectable:false,evidence:false};group.add(mesh);
 let canvas=null,ctx=null,texture=null,lastKey=null,disposed=false;
 const factory=makeCanvas??(()=>typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):globalThis.document?.createElement?.('canvas')??null);
 const hide=()=>{group.visible=false;lastKey=null;};
 function update(state,camera,positionOf,options={}){
  if(disposed)return result('disposed');
  const layout=prepareMicroWorld(state,camera,positionOf,options);if(!layout.visible){hide();return group.userData.last=stats(layout);}
  if(!canvas)try{canvas=factory();ctx=canvas?.getContext('2d',{alpha:true});if(ctx){texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;material.map=texture;material.needsUpdate=true;}}catch{canvas=null;ctx=null;}
  if(!ctx){hide();return group.userData.last=result('canvas-unavailable',state.model);}
  const key=JSON.stringify([state.model.parentId,state.model.scale,layout.slots.map(s=>[s.visible,s.kind,s.row.id,s.row.level,s.row.texture,s.row.shape,s.row.motion])]);
  const size=layout.extent*2;
  if(key!==lastKey){
   const pixels=size*2,resized=canvas.width!==pixels||canvas.height!==pixels;
   if(resized){canvas.width=pixels;canvas.height=pixels;}
   ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,size,size);paintMicroWorld(ctx,layout,size/2,size/2);
   // WebGL texture storage is sized on its first upload. A resized OffscreenCanvas
   // may retain the old GPU image even after needsUpdate. Replace only the
   // texture when dimensions change; keep the single billboard and geometry.
   if(resized){const previous=texture;texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;material.map=texture;material.needsUpdate=true;previous?.dispose();}
   texture.needsUpdate=true;lastKey=key;
  }
  const {center:p}=layout,edge=pointAt(p.x+size,p.y,p.ndz,camera,layout.width,layout.height),worldSize=edge.distanceTo(layout.anchor);
  // Same actual camera-facing plane as CPU slots, no arbitrary world displacement.
  mesh.position.copy(layout.anchor);camera.getWorldQuaternion(mesh.quaternion);mesh.scale.set(worldSize,worldSize,1);group.visible=true;
  return group.userData.last=stats(layout);
 }
 function dispose(){if(disposed)return;hide();disposed=true;geometry.dispose();texture?.dispose();material.dispose();canvas=null;ctx=null;group.remove(mesh);}
 group.userData={role:'local-observation-window',selectable:false,evidence:false,update,clear:hide,dispose,last:result('off')};return group;
}
