import {visualRecipe} from './scene-intent.mjs';
import {skyMosaicWitness} from './sky-mosaic.mjs';
import * as THREE from './vendor/three.module.min.js';
export const PAPER_VERSION='soundrium.world-recipe.m1.6-paper-sea';
export const isPaperWorld=world=>world?.sceneStats?.recipeVersion===PAPER_VERSION;
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const V=(x,y,z)=>new THREE.Vector3(x,y,z),css=c=>'#'+c.getHexString();
const finite=Number.isFinite;
function lerp(a,b,t){return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,h:a.h+(b.h-a.h)*t,support:a.support+(b.support-a.support)*t,c:a.c.clone().lerp(b.c,t),v:a.v+(b.v-a.v)*t};}
function cut(a,b,val,key='v'){const va=a[key],vb=b[key];if((va>=val)===(vb>=val))return null;return lerp(a,b,C((val-va)/(vb-va)));}
const line=(ctx,a,b,color,width)=>{ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
const path=(ctx,pts)=>{ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.closePath();};
function wash(ctx,x,y,rx,ry,color,alpha,middleAlpha='24'){ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color+alpha);g.addColorStop(.48,color+middleAlpha);g.addColorStop(1,color+'00');ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();ctx.restore();}
function mixColor(a,b,t){return a.clone().lerp(b,t)}
// Actual supported mesh grid, not new terrain. Clip shore within each original
// face. Contours are the existing illustrative height, not geological layers.
export function paperTerrainCells(terrain,map=(x,z,h)=>V(x,h,z)){
 const td=terrain?.userData,geo=td?.supportedGroundMesh?.geometry,p=geo?.attributes?.position,col=geo?.attributes?.color,idx=geo?.index?.array;
 if(!p||!col||!idx||!td.supportAt)return [];
 const water=td.waterLevel??-.08,pts=[],out=[];
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=p.getY(i),support=td.supportAt(x,z);pts.push({x,z,h,support,c:new THREE.Color().fromBufferAttribute(col,i),v:Math.min(support-.008,(h-water-.022)*.35)});}
 for(let t=0;t<idx.length;t+=3){const raw=[pts[idx[t]],pts[idx[t+1]],pts[idx[t+2]]];if(raw.some(a=>!finite(a.v)))continue;const polygon=[],shore=[];
  for(let i=0;i<3;i++){const a=raw[i],b=raw[(i+1)%3];if(a.v>=0)polygon.push(a);const q=cut(a,b,0);if(q){shore.push(q);polygon.push(q)}}
  if(polygon.length<3)continue;
  const q=polygon.map(a=>map(a.x,a.z,a.h)),mid=q.reduce((a,b)=>a.add(b),V(0,0,0)).multiplyScalar(1/q.length),c=polygon.reduce((a,b)=>a.add(b.c),new THREE.Color(0,0,0)).multiplyScalar(1/q.length);
  const n=q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(),sun=.83+.22*Math.abs(n.dot(V(-.4,.84,.3).normalize()));
  c.multiplyScalar(sun);
  const low=polygon.reduce((a,b)=>a.h<b.h?a:b),high=polygon.reduce((a,b)=>a.h>b.h?a:b);
  const lines=[],step=.64;
  for(let l=Math.ceil((low.h-water-.1)/step);l<=(high.h-water-.1)/step&&lines.length<3;l++){if(l<1)continue;const h=water+.1+l*step,seg=[];for(let k=0;k<polygon.length;k++){const v=cut(polygon[k],polygon[(k+1)%polygon.length],h,'h');if(v)seg.push(map(v.x,v.z,v.h));}if(seg.length===2)lines.push(seg)}
  out.push({p:q,mid,c,low:map(low.x,low.z,low.h),high:map(high.x,high.z,high.h),lowColor:low.c.clone().multiplyScalar(sun*.94),highColor:high.c.clone().multiplyScalar(sun*1.02),shore:shore.length===2?shore.map(s=>map(s.x,s.z,s.h)):null,lines});
 }
 return out;
}
export function drawPaperTerrain(ctx,cells,projectPoly,project,style,outer=false,camera=null,mosaic=false){
 const patches=[],fog=new THREE.Color(style==='abstract'?'#c4cbe2':'#dce5ca');let shoreline=0,strata=0,gradients=0;
 for(const cell of cells){const pts=projectPoly(cell.p);if(!pts)continue;const depth=pts.reduce((s,p)=>s+p.d,0)/pts.length;patches.push({pts,cell,depth});}
 patches.sort((a,b)=>b.depth-a.depth);
 // Canvas paint-order; near foliage remains in front. Use actual surface
 // color sampled at the original triangle vertices; small triangles flat.
 for(const {pts,cell,depth} of patches){
  const front=outer&&cell.mid.dot(camera.position)>34*34;ctx.globalAlpha=outer?(front?(mosaic?.48:.34):.92):1;
  const f=outer?(mosaic?.06:.10):mosaic?C(depth/235,0,.30):C(depth/150,0,.56),col=mixColor(cell.c,fog,f);path(ctx,pts);
  const a=project(cell.low),b=project(cell.high),span=a&&b?Math.hypot(b.x-a.x,b.y-a.y):0;
  if(span>5&&gradients<750){const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,css(mixColor(cell.lowColor,fog,f)));g.addColorStop(1,css(mixColor(cell.highColor,fog,f)));ctx.fillStyle=g;gradients++;}
  else ctx.fillStyle=css(col);
  ctx.fill();ctx.strokeStyle=css(col);ctx.lineWidth=.55;ctx.stroke();
  for(const [u,v] of cell.lines){const q=project(u),r=project(v);if(q&&r&&Math.hypot(q.x-r.x,q.y-r.y)>1.4&&strata<1600){line(ctx,q,r,style==='abstract'?'#e6e7ff58':'#f6efc55e',.8);strata++;}}
  if(cell.shore&&shoreline<1500){const q=project(cell.shore[0]),r=project(cell.shore[1]);if(q&&r){line(ctx,q,r,style==='abstract'?'#e0f3e3c8':'#f8edc7ce',1.15);shoreline++;}}
 }
 ctx.globalAlpha=1;
 return {cells:patches.length,shoreline,strata,gradients};
}
// Local projected atmospheric wash only. No sky observations => no effects.
// Band position is illustration convention; signed motion is not real wind.
export function drawPaperSky(ctx,world,project,w,h,style,phase,stateOf,options={}){
 const candidates=[];
 for(const n of world.nodes??[]){if(!n.valid||n.notComparable||n.zone!=='sky'||!visualRecipe(n)?.bands?.length)continue;if(options.mosaic&&!skyMosaicWitness(n))continue;const p=project(n);if(!p||p.x<-w*.3||p.x>w*1.3||p.y<-h*.5||p.y>h*1.5)continue;candidates.push({n,p});}
 candidates.sort((a,b)=>a.p.d-b.p.d||String(a.n.id).localeCompare(String(b.n.id)));
 let count=0,bands=0,tails=0,m6Count=0,membranes=0,lights=0,veils=0;
 for(const {n,p} of candidates.slice(0,12).reverse()){
  const recipe=visualRecipe(n),b=recipe.bands,st=stateOf(recipe,phase),pig=options.mosaic?skyMosaicWitness(n):null,base=pig?new THREE.Color().setRGB(...pig.rgb,THREE.SRGBColorSpace):new THREE.Color().setHSL(recipe.texture?.baseHue??.5,.51,style==='abstract'?.66:.67,THREE.SRGBColorSpace);
  const scale=C(Math.min(w,h)*(.18+recipe.entropy*.18)/(1+p.d*.008),24,155)*(options.outer?.6:1);
  if(pig?.m6){
   // Detail32 sets the base and peak pigments once. Spatial layers and
   // motion reuse these colors; no old eight-band warm tint is inferred.
   m6Count++;const brightness=1+.15*(finite(recipe.level)?C(recipe.level):0);
   const lamp=base.clone().multiplyScalar(brightness),open=finite(st?.open)?C(st.open):1;
   wash(ctx,p.x,p.y,scale*1.2,scale*.63*(.75+.25*open),css(lamp),'85');
   for(const peak of pig.pigment.peaks){
    const u=peak.band/31-.5,col=new THREE.Color().setHSL(peak.h,pig.pigment.s,pig.pigment.l,THREE.SRGBColorSpace).multiplyScalar(brightness);
    const size=.26+.74*Math.sqrt(peak.height);
    wash(ctx,p.x+u*scale*1.45,p.y,scale*size,scale*(.08+.24*open)*size,css(col),'38');bands++;
   }
   const micro=recipe.micro;
   if(micro&&[micro.H,micro.P,micro.R].every(x=>finite(x)&&x>=0&&x<=1)&&Math.abs(micro.H+micro.P+micro.R-1)<1e-5){
    const opacity=v=>Math.round(C(v)*105).toString(16).padStart(2,'0');
    if(micro.H>0){wash(ctx,p.x,p.y-scale*.1,scale*1.3,scale*(.065+.22*open),css(lamp),opacity(micro.H),opacity(micro.H*.4));membranes++;}
    if(micro.P>0){wash(ctx,p.x,p.y,scale*.2,scale*.2,css(lamp),opacity(micro.P),opacity(micro.P*.4));lights++;}
    if(micro.R>0){wash(ctx,p.x,p.y+scale*.12,scale,scale*.55,css(lamp),opacity(micro.R),opacity(micro.R*.4));veils++;}
   }
   if(finite(st.motionSupportEnd)&&finite(st.centroid)&&finite(st.tv)&&st.tv>.025){
    const direction=C(st.bend,-.72,.72),tail=scale*(.38+.92*st.spread);
    for(let k=0;k<3;k++){const dy=(k-1)*scale*.13;ctx.beginPath();ctx.moveTo(p.x-tail*.4,p.y+dy);ctx.bezierCurveTo(p.x-tail*.1,p.y+dy-direction*scale*.24,p.x+tail*.33,p.y+dy+direction*scale*.31,p.x+tail*.7,p.y+dy-direction*scale*.16);ctx.strokeStyle=css(lamp)+'92';ctx.lineWidth=.75+st.spread*1.4;ctx.stroke();tails++;}
   }
   count++;continue;
  }
  wash(ctx,p.x,p.y,scale*1.2,scale*.63,css(base),options.mosaic?'85':'54');
  for(const band of b){if(!finite(band.mass)||band.mass<=0)continue;const u=band.band/7-.5,rx=scale*(.25+.65*band.width),ry=scale*(.065+.22*band.length),col=css(base.clone().lerp(new THREE.Color('#fff7de'),.18+.38*band.mass));wash(ctx,p.x+u*scale*1.45,p.y+Math.sin(band.band*.72)*scale*.13,rx,ry,col,'38');bands++;}
  if(finite(st.motionSupportEnd)&&finite(st.centroid)&&finite(st.tv)&&st.tv>.025){const direction=C(st.bend,-.72,.72),tail=scale*(.38+.92*st.spread);
   for(let k=0;k<3;k++){const dy=(k-1)*scale*.13;ctx.beginPath();ctx.moveTo(p.x-tail*.4,p.y+dy);ctx.bezierCurveTo(p.x-tail*.1,p.y+dy-direction*scale*.24,p.x+tail*.33,p.y+dy+direction*scale*.31,p.x+tail*.7,p.y+dy-direction*scale*.16);ctx.strokeStyle=css(base.clone().lerp(new THREE.Color('#fff8dc'),.56))+'92';ctx.lineWidth=.75+st.spread*1.4;ctx.stroke();tails++;}
  }count++;
 }
 return {skyNodes:count,bandWashes:bands,tails,...(m6Count?{m6SkyNodes:m6Count,membranes,lights,veils}: {})};
}
// Terrain is static during phase animation. Retain the transparent projected
// layer only when the same actual camera/viewport/surface is still valid.
// No stale view on motion; Canvas fallback needs no extra browser capability.
export function createPaperLayer(makeCanvas=null){
 let layer=null,lastCells=null,lastKey=null,lastStats=null;
 const factory=makeCanvas??(()=>typeof OffscreenCanvas==='function'?new OffscreenCanvas(1,1):globalThis.document?.createElement?.('canvas')??null);
 return {draw(ctx,cells,camera,w,h,dpr,projectPoly,project,style,outer=false,mosaic=false){
  const key=[w,h,dpr,style,outer,mosaic,...camera.matrixWorld.elements,...camera.projectionMatrix.elements].join('|');
  if(layer&&cells===lastCells&&key===lastKey){ctx.drawImage(layer,0,0,w,h);return {...lastStats,cacheHit:true};}
  if(!layer)try{layer=factory()}catch{layer=null;}
  if(!layer)return {...drawPaperTerrain(ctx,cells,projectPoly,project,style,outer,camera,mosaic),cacheHit:false};
  const sub=layer.getContext('2d',{alpha:true});
  if(!sub){layer=null;return {...drawPaperTerrain(ctx,cells,projectPoly,project,style,outer,camera,mosaic),cacheHit:false};}
  layer.width=Math.max(1,Math.round(w*dpr));layer.height=Math.max(1,Math.round(h*dpr));sub.setTransform(dpr,0,0,dpr,0,0);
  lastStats=drawPaperTerrain(sub,cells,projectPoly,project,style,outer,camera,mosaic);lastCells=cells;lastKey=key;
  ctx.drawImage(layer,0,0,w,h);return {...lastStats,cacheHit:false};
 }};
}
