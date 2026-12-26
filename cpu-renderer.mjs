import {createNearestEdgeCache} from './render-stability.mjs';
import {createM7SheetCpuMerge} from './m7-terrain-sheets-visual.mjs';
import {visualRecipe} from './scene-intent.mjs';
import {planMosaicObject,mosaicAnchorPose} from './objects-mosaic.mjs';
import {usesM7X5LocalReveal} from './m7-x5-local-plan.mjs';
import {filterM7X5CpuPlan} from './m7-x5-render-plan.mjs';
import {m7PrefixPlan} from './m7-topology-parts.mjs';
import {localSkyPlaced} from './m6-sky-objects.mjs';
import {createRootsCpuLayer} from './roots-and-knots.mjs';
import {planWorldLod} from './world-lod.mjs';
import {drawLodGroup} from './world-lod-visual.mjs';
import {createLandformsCpuLayer} from './landforms-weave.mjs';
import {createSkyWeaveCpuLayer} from './sky-weave.mjs';
import {createGroundCoverCpuLayer} from './ground-cover-mosaic.mjs';
import {stateAt as mosaicStateAt,paintAt as mosaicPaintAt,RECIPE_VERSION as MOSAIC_RECIPE_VERSION} from './scene-recipe-mosaic.mjs';
import {drawMosaicPlant,drawMosaicSky,mosaicAnchor} from './mosaic-objects-cpu.mjs';
import {isMosaicWorld} from './cpu-landscape-mosaic.mjs';
import {drawPhenomena2D as drawMosaicPhenomena2D} from './phenomena-mosaic.mjs';
import {createStereoWorldCpuLayer} from './stereo-world.mjs';
import {drawMacroAccents2D} from './macro-accent.mjs';
import {grainAnchor,drawGrain,grainStateAt,GRAIN_VISUAL_VERSION} from './grain-visual.mjs';
import {SHORT_WORLD_VERSION} from './short-world.mjs';
import {chooseGrowthMarkers,drawGrowthBadge2D,growthOpacity} from './growth-markers.mjs';
import {drawPhenomena2D} from './phenomena.mjs';
import {drawPhenomena2D as drawRichPhenomena2D} from './phenomena-rich.mjs';
import {drawPhenomena2D as drawPaperPhenomena2D} from './phenomena-paper.mjs';
import {stateAt as paperStateAt,paintAt as paperPaintAt,RECIPE_VERSION as PAPER_RECIPE_VERSION} from './scene-recipe-paper.mjs';
import {isPaperWorld,paperTerrainCells,createPaperLayer,drawPaperSky} from './cpu-landscape-paper.mjs';
import {sceneRecipe,stateAt,paintAt,MARK_COLORS} from './scene-recipe.mjs';
import {stateAt as richStateAt,paintAt as richPaintAt,RECIPE_VERSION as RICH_RECIPE_VERSION} from './scene-recipe-rich.mjs';
import * as THREE from './vendor/three.module.min.js';

// Canvas2D alternative projection. Uses the same world and real camera; it
// is not a WebGL renderer and has deliberately simplified lighting/glyphs.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const fin=n=>n&&n.valid===true&&!n.notComparable&&[n.x,n.y,n.z].every(Number.isFinite);
const styles={garden:{top:'#8fb3c7',mid:'#f2dfd0',bottom:'#e4e3c8',water:'#afcfc4',far:'#dbe5cb',ink:'#547761'},abstract:{top:'#313f68',mid:'#c3b2d4',bottom:'#e5dcec',water:'#a5bad5',far:'#ded9e8',ink:'#646b9b'}};
export const drawRecipePhenomena2D=(ctx,world,...args)=>(isMosaicWorld(world)?drawMosaicPhenomena2D:isPaperWorld(world)?drawPaperPhenomena2D:world?.sceneStats?.recipeVersion===RICH_RECIPE_VERSION?drawRichPhenomena2D:drawPhenomena2D)(ctx,world,...args);
export const isGrainWorld=world=>world?.stats?.shortWorldVersion===SHORT_WORLD_VERSION;
export const recipeStateAt=(recipe,phase)=>recipe?.version===GRAIN_VISUAL_VERSION?grainStateAt(recipe,phase):recipe?.version===MOSAIC_RECIPE_VERSION?mosaicStateAt(recipe,phase):recipe?.version===PAPER_RECIPE_VERSION?paperStateAt(recipe,phase):recipe?.version===RICH_RECIPE_VERSION?richStateAt(recipe,phase):stateAt(recipe,phase);
const recipePaintAt=(recipe,st,abstract)=>recipe?.version===MOSAIC_RECIPE_VERSION?mosaicPaintAt(recipe,st,abstract):recipe?.version===PAPER_RECIPE_VERSION?paperPaintAt(recipe,st,abstract):recipe?.version===RICH_RECIPE_VERSION?richPaintAt(recipe,st,abstract):paintAt(recipe,st,abstract);
const asColor=(h)=>new THREE.Color().setHSL(h.h,h.s,h.l,THREE.SRGBColorSpace);
function hue(n,abstract){const recipe=visualRecipe(n,sceneRecipe);return recipe?asColor(recipePaintAt(recipe,null,abstract).base):null}
function localPaint(recipe,st,abstract){const p=recipePaintAt(recipe,st,abstract),c=asColor(p.base);return p.accent?c.lerp(asColor(p.accent),p.mix):c;}
const css=c=>`#${c.getHexString()}`;
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
function toCamera(p,camera){return p.clone().applyMatrix4(camera.matrixWorldInverse)}
function visibleProjection(p,camera,w,h){const z=-toCamera(p,camera).z;if(z<=Math.max(camera.near,.08)||z>camera.far)return null;const v=p.clone().project(camera);if(!Number.isFinite(v.x)||!Number.isFinite(v.y))return null;return {x:(v.x*.5+.5)*w,y:(.5-v.y*.5)*h,d:z};}
function nearClip(poly,camera){const n=Math.max(camera.near,.12),out=[];for(let i=0;i<poly.length;i++){
 const a=poly[i],b=poly[(i+1)%poly.length],az=-toCamera(a,camera).z,bz=-toCamera(b,camera).z,ain=az>=n,bin=bz>=n;
 if(ain)out.push(a);if(ain!==bin){const t=clamp((n-az)/(bz-az),0,1);out.push(a.clone().lerp(b,t));}}
 return out;}
function polyProjection(poly,camera,w,h){const clipped=nearClip(poly,camera);if(clipped.length<3)return null;const out=clipped.map(p=>{const v=p.clone().project(camera);return {x:(v.x*.5+.5)*w,y:(.5-v.y*.5)*h,d:-toCamera(p,camera).z}});
 if(out.every(p=>p.x<-3)||out.every(p=>p.x>w+3)||out.every(p=>p.y<-3)||out.every(p=>p.y>h+3))return null;
 return out.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))?out:null;}
function path(ctx,points){ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.closePath();}
function line(ctx,a,b,color,width=1){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function ellipse(ctx,x,y,rx,ry,fill){ctx.beginPath();ctx.ellipse(x,y,Math.max(.4,rx),Math.max(.4,ry),0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
function radial(ctx,x,y,r,c0,c1){const g=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));g.addColorStop(0,c0);g.addColorStop(1,c1);return g;}
function terrainCells(terrain,style){if(!terrain?.userData?.heightAt)return [];const H=terrain.userData.heightAt,S=terrain.userData.supportAt??(()=>0),water=terrain.userData.waterLevel??-.08;
 const grid=34,extent=43,step=2*extent/grid,pts=[],out=[];const geo=terrain.userData.supportedGroundMesh?.geometry;
 const attr=geo?.attributes?.color,position=geo?.attributes?.position,side=position?Math.round(Math.sqrt(position.count)):0;
 const c=new THREE.Color(),fog=new THREE.Color(styles[style].far);
 function sampleColor(x,z){if(attr&&side>1){const i=clamp(Math.round((x+43)/86*(side-1)),0,side-1),j=clamp(Math.round((z+43)/86*(side-1)),0,side-1);c.fromBufferAttribute(attr,j*side+i);}else c.set(style==='abstract'?'#9ab2b9':'#a0b48a');return c.clone();}
 for(let j=0;j<=grid;j++)for(let i=0;i<=grid;i++){const x=-extent+i*step,z=-extent+j*step,y=H(x,z),support=S(x,z);pts.push({v:V(x,y,z),support,col:sampleColor(x,z)})}
 const stride=grid+1;
 for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){const a=j*stride+i,b=a+1,d=a+stride,e=d+1;for(const indices of [[a,d,b],[b,d,e]]){const pp=indices.map(k=>pts[k]);if(!pp.some(p=>p.support>.003&&p.v.y>water+.015))continue;
 const xyz=pp.map(p=>p.v),color=pp.reduce((sum,p)=>sum.add(p.col),new THREE.Color(0,0,0)).multiplyScalar(1/3);
 const n=xyz[1].clone().sub(xyz[0]).cross(xyz[2].clone().sub(xyz[0])).normalize();const sunlight=clamp(n.dot(V(-.38,.87,.31).normalize()),-.2,1);
 color.multiplyScalar(.85+.22*sunlight);out.push({p:xyz,color,center:xyz[0].clone().add(xyz[1]).add(xyz[2]).multiplyScalar(1/3)})}}
 return out;}
function anchor(n,terrain,abstract,view,phase){
 const recipe=visualRecipe(n,sceneRecipe);if(!recipe||recipe.m6&&n.zone==='sky'&&!localSkyPlaced(n))return null;
 if(view!=='map'&&usesM7X5LocalReveal(n,recipe)){
  const prefix=m7PrefixPlan(phase);
  if(prefix){if(!prefix.parts.length)return null;const y=n.zone==='sky'?n.y:terrain?.userData?.heightAt?.(n.x,n.z)??0;return {base:V(n.x,y,n.z),head:V(n.x,y+prefix.anchorY,n.z),size:prefix.prefix.neutralRadius,recipe,st:{growthScale:1},plan:prefix,prefix:true};}
 }
 const st=recipeStateAt(recipe,phase),size=recipe.scale;
 if(view==='map')return {base:V(n.x,n.y,n.z),head:V(n.x,n.y,n.z),size:.65,recipe,st};
 if(recipe.m6){
  const plan=planMosaicObject(n,recipe,abstract,terrain),y=n.zone==='sky'?n.y:terrain?.userData?.heightAt?.(n.x,n.z)??0;
  return {base:V(n.x,y,n.z),head:mosaicAnchorPose(n,recipe,st,y,plan.anchorY),size:n.zone==='sky'?size*.92:size,recipe,st,plan};
 }
 if(n.zone==='sky')return {base:V(n.x,n.y,n.z),head:V(n.x+st.bend*.7,n.y,n.z),size:size*.92,recipe,st};
 const y=terrain?.userData?.heightAt?.(n.x,n.z)??0, f=recipe.family,h=recipe.height;
 const paperAnchor={foldleaf:.90,shell:.50,spire:1.08,geode:.58,rosette:.48,fern:1.05};
 const mosaicMul=recipe.version===MOSAIC_RECIPE_VERSION?mosaicAnchor(recipe):null;const height=mosaicMul!==null?h*mosaicMul:(recipe.version===PAPER_RECIPE_VERSION||recipe.version===MOSAIC_RECIPE_VERSION)&&paperAnchor[f]?h*paperAnchor[f]:f==='swirl'?h*.82+size*.94:f==='tree'?h*1.32:f==='reed'?h*1.2:f==='shelf'?h*.82:f==='crystal'?h*.93:h*.98-size*.2;
 const angle=st.bend*.18,grow=st.growthScale;
 return {base:V(n.x,y,n.z),head:V(n.x-height*grow*Math.sin(angle),y+height*grow*Math.cos(angle),n.z),size,recipe,st};
}
function occluded(p,camera,terrain){if(!terrain?.userData?.heightAt)return false;const H=terrain.userData.heightAt,cp=camera.position;for(let i=1;i<10;i++){const q=cp.clone().lerp(p,i/10);if(H(q.x,q.z)>q.y+.19)return true;}return false;}
function drawCloud(ctx,x,y,r,color,abstract){if(abstract){const glow=radial(ctx,x,y,r*2.1,css(color)+'a0',css(color)+'00');ellipse(ctx,x,y,r*2.1,r*2.1,glow);ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r*.75,y-r*.12);ctx.lineTo(x,y+r*.88);ctx.lineTo(x-r*.75,y-r*.12);ctx.closePath();ctx.fillStyle=css(color);ctx.fill();line(ctx,{x:x,y:y-r},{x,y:y+r*.88},'#fff9dfaa',.8);}else{const col=css(color.clone().lerp(new THREE.Color('#fffaf0'),.58));ellipse(ctx,x-r*.52,y+r*.05,r*.88,r*.35,col+'a8');ellipse(ctx,x+r*.25,y-r*.18,r*.95,r*.47,col+'bb');ellipse(ctx,x+r*.76,y+r*.13,r*.63,r*.27,col+'a0');ellipse(ctx,x,y,r*.16,r*.16,'#fffbed');}}
function drawFlower(ctx,base,head,r,color,abstract,level,t){const x=head.x,y=head.y;const b=base??{x,y:y+r*2.1};
 if(abstract){const glow=radial(ctx,x,y,r*2.2,css(color)+'88',css(color)+'00');ellipse(ctx,x,y,r*2.2,r*2.2,glow);ctx.beginPath();ctx.moveTo(x,y-r*1.28);ctx.lineTo(x+r*.74,y);ctx.lineTo(x,y+r*1.2);ctx.lineTo(x-r*.68,y);ctx.closePath();ctx.fillStyle=css(color);ctx.fill();ctx.beginPath();ctx.moveTo(x,y-r*1.28);ctx.lineTo(x+r*.74,y);ctx.lineTo(x,y+r*1.2);ctx.closePath();ctx.fillStyle='#fff7e752';ctx.fill();line(ctx,{x,y:y-r*1.28},{x,y:y+r*1.2},'#fff5d9a0',.8);return;}
 // A small paper-painted stem, leaves, wafer cup and soft swirl corolla.
 ellipse(ctx,b.x,b.y,Math.max(3,r*.75),Math.max(1.5,r*.20),'#49634c30');
 ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.quadraticCurveTo(b.x-r*.28,(b.y+y)*.53,x,y+r*.58);ctx.strokeStyle='#577d5a';ctx.lineWidth=clamp(r*.19,1,6);ctx.lineCap='round';ctx.stroke();
 for(let i=0;i<2;i++){const yy=b.y+(y-b.y)*(.32+i*.22),xx=b.x+(x-b.x)*(.32+i*.22),dir=i?1:-1;ctx.beginPath();ctx.moveTo(xx,yy);ctx.quadraticCurveTo(xx+dir*r*.95,yy-r*.72,xx+dir*r*.9,yy-r*.14);ctx.quadraticCurveTo(xx+dir*r*.3,yy+r*.24,xx,yy);ctx.fillStyle=i?'#8dad78':'#7fa17a';ctx.fill();}
 ctx.beginPath();ctx.moveTo(x-r*.47,y+r*.22);ctx.lineTo(x+r*.47,y+r*.22);ctx.lineTo(x,y+r*.95);ctx.closePath();ctx.fillStyle='#c7aa7f';ctx.fill();ctx.strokeStyle='#b49a74';ctx.lineWidth=Math.max(.7,r*.05);ctx.stroke();
 const pale=css(color.clone().lerp(new THREE.Color('#fffbe0'),.24));let dark=css(color.clone().multiplyScalar(.79));
 const gr=ctx.createLinearGradient(x-r,y,x+r,y+r*.3);gr.addColorStop(0,dark);gr.addColorStop(.52,pale);gr.addColorStop(1,css(color));
 ctx.beginPath();ctx.moveTo(x-r*.55,y+r*.25);ctx.bezierCurveTo(x-r*.94,y+r*.06,x-r*.57,y-r*.12,x-r*.43,y-r*.26);ctx.bezierCurveTo(x-r*.64,y-r*.64,x-r*.13,y-r*.56,x-r*.18,y-r*.83);ctx.bezierCurveTo(x-r*.2,y-r*1.1,x+r*.09,y-r*1.14,x+r*.12,y-r*1.28);ctx.bezierCurveTo(x+r*.5,y-r*.91,x+r*.28,y-r*.62,x+r*.53,y-r*.36);ctx.bezierCurveTo(x+r*.64,y-r*.17,x+r*.48,y-r*.05,x+r*.73,y+r*.06);ctx.bezierCurveTo(x+r*.64,y+r*.37,x-r*.12,y+r*.42,x-r*.55,y+r*.25);ctx.fillStyle=gr;ctx.fill();
 ctx.strokeStyle='#fffbe7a0';ctx.lineWidth=clamp(r*.07,.7,2.8);for(let k=0;k<3;k++){const yy=y+r*(.10-k*.39),w=r*(.57-k*.12);ctx.beginPath();ctx.moveTo(x-w,yy+r*.07);ctx.quadraticCurveTo(x,yy+r*.2,x+w,yy-r*.07);ctx.stroke();}
 // A Level-inspired local glimmer is only a transient highlight.
 if(level>0){const rr=r*(.8+.13*Math.sin(t*1.5));ellipse(ctx,x,y-r*.25,rr,rr,radial(ctx,x,y-r*.25,rr,`rgba(255,249,201,${.14*level})`,'rgba(255,249,201,0)'));}
}
function poly(ctx,pts,col,stroke=null,width=1){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const p of pts.slice(1))ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fillStyle=col;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}}
function stem(ctx,b,x,y,r,ink='#557b65'){ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.quadraticCurveTo(b.x-r*.16,(b.y+y)*.54,x,y);ctx.strokeStyle=ink;ctx.lineCap='round';ctx.lineWidth=clamp(r*.17,1,7);ctx.stroke();}
function leafGlyph(ctx,x,y,r,angle,col){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-r*.55,-r*.55,-r*.43,-r*1.1,r*.1,-r*1.32);ctx.bezierCurveTo(r*.65,-r*.67,r*.4,-r*.16,0,0);ctx.fillStyle=col;ctx.fill();ctx.strokeStyle='#f2f3d878';ctx.lineWidth=Math.max(.6,r*.045);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(r*.1,-r*1.02);ctx.stroke();ctx.restore()}
const grad=(ctx,x,y,r,c)=>{const g=ctx.createLinearGradient(x-r,y-r,x+r,y+r);g.addColorStop(0,css(c.clone().lerp(new THREE.Color('#fff8dd'),.5)));g.addColorStop(.65,css(c));g.addColorStop(1,css(c.clone().multiplyScalar(.66)));return g}
function marks(ctx,x,y,r,recipe,c,profiled=false){if(!recipe.micro)return;const count=recipe.microCounts;if(!count)return;ctx.strokeStyle=MARK_COLORS.H+'dd';ctx.lineWidth=clamp(r*(profiled?.035+.035*recipe.micro.H:.045),.6,2);
 for(let i=0;i<count[0];i++){const t=(i+1)/(count[0]+1),yy=y+r*(t-.5)*.65;ctx.beginPath();ctx.moveTo(x-r*.37,yy);ctx.quadraticCurveTo(x,yy+r*.16,x+r*.37,yy-r*.08);ctx.stroke()}
 for(let i=0;i<count[1];i++){const t=(i+1)/(count[1]+1),xx=x+(t-.5)*r*.86;line(ctx,{x:xx,y:y-r*(profiled?.10+.30*recipe.micro.P:.28)},{x:xx,y:y+r*.05},MARK_COLORS.P+'dd',clamp(r*(profiled?.025+.065*recipe.micro.P:.05),.7,2))}
 for(let i=0;i<count[2];i++){const xx=x+Math.sin(i*2.4+1)*r*.44,yy=y+Math.cos(i*3.1)*r*.27;ellipse(ctx,xx,yy,r*(profiled?.02+.08*recipe.micro.R:.037),r*(profiled?.02+.08*recipe.micro.R:.037),MARK_COLORS.R+'e6')}
}

// M1.5 measured band ornament. Fixed orientation is an illustration choice,
// not a measured direction; eight parts are bands, not eight sound sources.
function validBands(recipe){
 const b=recipe?.bands;
 return Array.isArray(b)&&b.length===8&&b.every((q,i)=>q?.band===i&&[q.mass,q.width,q.length,q.relief].every(Number.isFinite)&&q.mass>=0&&q.mass<=1&&q.width>0&&q.width<=1&&q.length>0&&q.length<=1&&q.relief>=0&&q.relief<=1)&&Math.abs(b.reduce((v,q)=>v+q.mass,0)-1)<1e-5?b:null;
}
function bandMotion(st,j){return 1+.4*clamp(Number.isFinite(st.bandDelta?.[j])?st.bandDelta[j]:0,-.7,.7)}
function pairMass(b,j){return b[j*2].mass+b[j*2+1].mass}
function bandPigment(color,mass,j){return css(color.clone().lerp(new THREE.Color('#fff6dc'),.14+.4*mass+.09*(j%2)))}
function profiledPetal(ctx,x,y,rx,ry,angle,fill){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();ctx.moveTo(0,ry*.27);
 ctx.bezierCurveTo(-rx*.87,ry*.1,-rx,-ry*.65,0,-ry);
 ctx.bezierCurveTo(rx,-ry*.65,rx*.87,ry*.1,0,ry*.27);ctx.fillStyle=fill;ctx.fill();
 ctx.beginPath();ctx.moveTo(0,ry*.13);ctx.lineTo(0,-ry*.79);ctx.strokeStyle='#fef7ce9c';ctx.lineWidth=Math.max(.5,rx*.075);ctx.stroke();ctx.restore();
}
function bandCrown(ctx,x,y,r,color,recipe,st,bands){
 const center=recipe.shapeFields?.crownCenter,bal=recipe.shapeFields?.temporalBalance;
 for(const q of bands){const t=q.band*Math.PI/4, d=bandMotion(st,q.band);
  const radius=r*(.82+.22*q.length),yy=(Number.isFinite(center)?(center-.96)*r*.25:0)+(Number.isFinite(bal)?bal*Math.cos(t)*r*.14:0);
  profiledPetal(ctx,x+radius*Math.cos(t),y+radius*Math.sin(t)*.57+yy,r*q.width*.38*d,r*q.length*.69*d,t+Math.PI/2,bandPigment(color,q.mass,q.band));
 }
}

function drawPaperPlantForm(ctx,b,p,r,color,recipe,st,bands){
 const x=p.x,y=p.y,f=recipe.family,ink='#7d9c82',edge='#f5eac7',g=grad(ctx,x,y,r,color);
 if(f==='foldleaf'||f==='rosette'||f==='fern'||f==='shell')stem(ctx,b,x,y+r*.32,r,ink);
 for(const q of bands){const i=q.band,t=i*Math.PI/4,d=bandMotion(st,i),w=r*(.10+.41*q.width)*d,h=r*(.25+.94*q.length)*d,col=bandPigment(color,q.mass,i);
  if(f==='foldleaf'||f==='fern'){
   const a=f==='foldleaf'?(-1.28+i*.36):((i%2?1:-1)*(.65+(i>>1)*.18)),xx=f==='foldleaf'?x:x+(i%2?1:-1)*r*(.12+.18*(i>>1)),yy=f==='foldleaf'?y+r*.25:y+r*(.73-.39*(i>>1));
   ctx.save();ctx.translate(xx,yy);ctx.rotate(a);poly(ctx,[[0,0],[-w,-h*.55],[0,-h],[w,-h*.57]],col,edge+'bb',.7);poly(ctx,[[0,0],[0,-h],[w,-h*.57]],'#fff8da70');ctx.restore();
  }else if(f==='shell'){
   const xx=x+(i-3.5)*r*.17,yy=y+r*(.35-.08*i),size=r*(.38+.32*q.length);
   ctx.beginPath();ctx.arc(xx,yy,size,Math.PI*1.07,Math.PI*1.94);ctx.lineWidth=Math.max(.7,w*.66);ctx.strokeStyle=col;ctx.stroke();
   ctx.beginPath();ctx.arc(xx,yy,size*.94,Math.PI*1.08,Math.PI*1.93);ctx.strokeStyle=edge+'99';ctx.lineWidth=.8;ctx.stroke();
  }else if(f==='spire'){
   const xx=x+(i-3.5)*r*.22,yy=y+r*.57,hh=h*1.55;
   poly(ctx,[[xx-w*.7,yy],[xx-w*.7,yy-hh*.76],[xx,yy-hh],[xx+w*.7,yy-hh*.76],[xx+w*.7,yy]],col,edge+'aa',.75);
   line(ctx,{x:xx,y:yy-hh},{x:xx,y:yy},edge+'99',.8);
  }else if(f==='geode'){
   const r0=r*.44,r1=r*(.55+.62*q.length),a=t-.26,b=t+.26;
   poly(ctx,[[x+Math.cos(a)*r0,y+Math.sin(a)*r0],[x+Math.cos(t)*r1,y+Math.sin(t)*r1],[x+Math.cos(b)*r0,y+Math.sin(b)*r0],[x+Math.cos(t)*r*.69,y+Math.sin(t)*r*.69]],col,edge+'dd',1);
  }else{
   const rad=r*(.22+.27*q.length);profiledPetal(ctx,x+Math.cos(t)*rad,y+Math.sin(t)*rad,w*.88,h*.88,t+Math.PI/2,col);
   profiledPetal(ctx,x+Math.cos(t+.27)*rad*.54,y+Math.sin(t+.27)*rad*.54,w*.59,h*.50,t+Math.PI/2,col);
  }
 }
 if(f==='geode')ellipse(ctx,x,y,r*.37,r*.24,radial(ctx,x,y,r*.37,'#344c5377','#344c5300'));
 if(f==='rosette')ellipse(ctx,x,y,r*.21,r*.19,'#f7dca6');
}
function drawPaperSkyForm(ctx,p,r,color,recipe,st,bands){
 const x=p.x,y=p.y,f=recipe.family,edge='#f4eacb';const g=grad(ctx,x,y,r,color);
 if(f==='kite')poly(ctx,[[x,y-r],[x+r*.72,y-r*.1],[x,y+r*.7],[x-r*.82,y-r*.10]],g,edge+'cc',.9);
 if(f==='lantern'){ellipse(ctx,x,y-r*.63,r*.48,r*.12,'#d1b386');line(ctx,{x,y:y-r*.78},{x,y:y-r*1.65},edge+'bb',1);ellipse(ctx,x,y,r*.75,r*.86,g);}
 if(f==='crescent'){ctx.beginPath();ctx.arc(x,y,r*.87,-1.36,2.15);ctx.lineWidth=r*.22;ctx.strokeStyle=css(color.clone().lerp(new THREE.Color('#fff5d4'),.5));ctx.stroke();}
 if(f==='lattice')poly(ctx,[[x,y-r],[x+r*.84,y],[x,y+r],[x-r*.84,y]],'#fff4de15',edge+'b8',1);
 for(const q of bands){const t=q.band*Math.PI/4,d=bandMotion(st,q.band),w=r*(.08+.23*q.width)*d,h=r*(.12+.53*q.length)*d,col=bandPigment(color,q.mass,q.band);
  if(f==='kite'){const rad=r*(.32+.21*q.length),xx=x+Math.cos(t)*rad,yy=y+Math.sin(t)*rad;poly(ctx,[[x,y],[xx-w,yy],[xx,yy-h],[xx+w,yy]],col+'cc',edge+'66',.6);}
  else if(f==='lantern'){const xx=x+(q.band-3.5)*r*.17;line(ctx,{x:xx,y:y-r*.55},{x:xx,y:y+r*.45+h*.5},col,Math.max(.7,w*.44));}
  else if(f==='crescent'){const a=-1.35+q.band*.48,xx=x+Math.cos(a)*r*.84,yy=y+Math.sin(a)*r*.84;ellipse(ctx,xx,yy,w,h*.48,col);}
  else{const xx=x+Math.cos(t)*r*(.61+.22*q.length),yy=y+Math.sin(t)*r*(.61+.22*q.length);line(ctx,{x,y}, {x:xx,y:yy},edge+'80',.8);poly(ctx,[[xx,yy-h],[xx+w,yy],[xx,yy+h],[xx-w,yy]],col,edge+'c0',.7);}
 }
}

function profiledPlant(ctx,b,p,r,color,abstract,recipe,st,bands){
 // Body silhouettes change by measured paired and individual mass. The
 // legacy drawing is untouched; these are bounded eight-band glyphs.
 const x=p.x,y=p.y,rr=r*(.37+.63*st.open),fam=recipe.family;
 const ink=abstract?'#7396b2':'#648e73',wood=abstract?'#98a0bf':'#90866b';
 ellipse(ctx,b.x,b.y,r*.9,r*.20,'#486e6036');
 const g=grad(ctx,x,y,rr,color);
 if((recipe.version===PAPER_RECIPE_VERSION||recipe.version===MOSAIC_RECIPE_VERSION)&&['foldleaf','shell','spire','geode','rosette','fern'].includes(fam)){drawPaperPlantForm(ctx,b,p,rr,color,recipe,st,bands);}
 else if(fam==='tree'||fam==='reed'){
  const tree=fam==='tree';
  if(tree)stem(ctx,b,x,y+r*.33,r,wood);
  for(let j=0;j<4;j++){
   const pair=pairMass(bands,j),xx=x+(j-1.5)*rr*(tree?.49:.4)*(1+.38*pair),yy=y+rr*((tree?.24:.36)*Math.abs(j-1.5)-.42*pair);
   const from=tree?{x:(b.x+x)*.5,y:b.y+(y-b.y)*.48}:b;
   stem(ctx,from,xx,yy,rr*(tree?.43:.34),tree?wood:ink);
   for(let k=0;k<2;k++){const q=bands[2*j+k],d=bandMotion(st,q.band),lx=xx+(k?-.16:.16)*rr,ly=yy+k*.22*rr;
    profiledPetal(ctx,lx,ly,rr*(tree?.29:.15)*(1+q.width)*d,rr*(tree?.43:.27)*(1+q.length)*d,(k?-.65:.65)+st.bend*.43,bandPigment(color,q.mass,q.band));}
  }
  if(tree)ellipse(ctx,x,y-r*.24,rr*.55,rr*.40,g);
 }else if(fam==='crystal'){
  for(const q of bands){const t=q.band*Math.PI/4, d=bandMotion(st,q.band),xx=x+Math.cos(t)*rr*(.54+.15*q.length),yy=y+Math.sin(t)*rr*.31;
   const w=rr*(.09+.29*q.width)*d,h=rr*(.28+.98*q.length)*d;
   poly(ctx,[[xx,yy-h],[xx+w,yy],[xx,yy+h*.42],[xx-w,yy]],bandPigment(color,q.mass,q.band),'#fff8e0b8',clamp(rr*.03,.6,1.4));
   poly(ctx,[[xx,yy-h],[xx+w,yy],[xx,yy+h*.42]],'#fff4d34a');
  }
  poly(ctx,[[x,y-r*.72],[x+rr*.24,y],[x,y+rr*.5],[x-rr*.24,y]],g,'#fff8e0c8',.8);
 }else{
  // For a swirl, bell or shelf retain the recognizable body but add actual
  // band contour petals around the crown before drawing the central form.
  bandCrown(ctx,x,y,rr*.93,color,recipe,st,bands);
  if(fam==='swirl')drawFlower(ctx,b,p,rr*.74,color,false,st.glow,0);
  else if(fam==='bell'){
   stem(ctx,b,x,y-rr*.35,r,ink);leafGlyph(ctx,(b.x+x)*.5,(b.y+y)*.5,r*.45,-.8,ink);
   ctx.beginPath();ctx.moveTo(x,y-rr*.68);ctx.bezierCurveTo(x-rr*.43,y-rr*.68,x-rr*.28,y+rr*.12,x-rr*.65,y+rr*.48);ctx.quadraticCurveTo(x,y+rr*.72,x+rr*.65,y+rr*.48);ctx.bezierCurveTo(x+rr*.28,y+rr*.12,x+rr*.43,y-rr*.68,x,y-rr*.68);ctx.fillStyle=g;ctx.fill();ellipse(ctx,x,y+rr*.5,rr*.53,rr*.10,'#688779a0');
  }else{
   for(let j=0;j<3;j++){const xx=b.x+(j-1)*rr*.62,yy=y+(2-j)*rr*.38,rs=rr*(.50+j*.07);stem(ctx,{x:xx,y:b.y},xx,yy,rs*.42,wood);ctx.beginPath();ctx.moveTo(xx-rs,yy);ctx.bezierCurveTo(xx-rs*.8,yy-rs,xx+rs*.8,yy-rs,xx+rs,yy);ctx.quadraticCurveTo(xx,yy+rs*.30,xx-rs,yy);ctx.fillStyle=g;ctx.fill();}
  }
 }
 marks(ctx,x,y,rr,recipe,color,true);
 if(st.glow>.12)ellipse(ctx,x,y,r*1.45,r*1.45,radial(ctx,x,y,r*1.45,'rgba(255,245,189,'+(st.glow*.31)+')','rgba(255,240,187,0)'));
}
function profiledSky(ctx,p,r,color,abstract,recipe,st,bands){
 const x=p.x,y=p.y,rr=r*(.48+.52*st.open),fam=recipe.family,c=css(color.clone().lerp(new THREE.Color('#fdf6df'),.44));
 if((recipe.version===PAPER_RECIPE_VERSION||recipe.version===MOSAIC_RECIPE_VERSION)&&['kite','lantern','crescent','lattice'].includes(fam)){drawPaperSkyForm(ctx,p,rr,color,recipe,st,bands);}
 else if(fam==='cloud'||fam==='veil'){
  for(let j=0;j<4;j++){const pair=pairMass(bands,j),xx=x+(j-1.5)*rr*.65,yy=y+Math.sin(j*1.3)*rr*.17;
   ellipse(ctx,xx,yy,rr*(.39+.72*pair),rr*(fam==='veil'?.16:.32)*(.8+.64*pair),bandPigment(color,pair,j)+'90');
   for(let k=0;k<2;k++){const q=bands[2*j+k],d=bandMotion(st,q.band),lx=xx+(k-.5)*rr*.36,ly=yy-(q.length-.35)*rr*.25;ellipse(ctx,lx,ly,rr*(.16+.28*q.width)*d,rr*(fam==='veil'?.07:.14)*(1+q.length)*d,bandPigment(color,q.mass,q.band)+'bd');}
   if(fam==='veil'){const len=rr*(.55+pair*1.4+st.spread*.40);line(ctx,{x:xx,y:yy},{x:xx+st.bend*rr*.4,y:yy+len},c+'95',clamp(rr*.09+pair*1.7,.7,5));}}
 }else if(fam==='ribbon'){
  for(const q of bands){const xx=x+(q.band-3.5)*rr*.38,yy=y+Math.sin(q.band*.72)*rr*(.24+.34*q.length),d=bandMotion(st,q.band);ellipse(ctx,xx,yy,rr*(.25+.42*q.width)*d,rr*(.08+.32*q.length)*d,bandPigment(color,q.mass,q.band)+'cf');}
 }else if(fam==='rain'){
  for(const q of bands){const xx=x+(q.band-3.5)*rr*.36,yy=y+Math.sin(q.band*2.31)*rr*.55+st.spread*rr*.52,d=bandMotion(st,q.band),w=rr*(.05+.13*q.width)*d,h=rr*(.12+.42*q.length)*d;poly(ctx,[[xx,yy-h],[xx+w,yy],[xx,yy+h],[xx-w,yy]],bandPigment(color,q.mass,q.band));}
 }else{
  for(const q of bands){const t=q.band*Math.PI/4,d=bandMotion(st,q.band),rad=rr*(.64+.38*q.length),xx=x+Math.cos(t)*rad,yy=y+Math.sin(t)*rad,w=rr*(.06+.16*q.width)*d,h=rr*(.10+.32*q.length)*d;poly(ctx,[[xx,yy-h],[xx+w,yy],[xx,yy+h],[xx-w,yy]],bandPigment(color,q.mass,q.band));}
  poly(ctx,[[x,y-rr*.62],[x+rr*.36,y],[x,y+rr*.60],[x-rr*.36,y]],c);
 }
 marks(ctx,x,y,rr,recipe,color,true);
 ellipse(ctx,x,y,rr*2.30,rr*2.30,radial(ctx,x,y,rr*2.30,'rgba(255,250,212,'+(.12+.22*st.glow)+')','rgba(255,250,212,0)'));
}

export function drawPlant(ctx,b,p,r,color,abstract,recipe,st,node=null,plan=null){
 if(recipe.version===MOSAIC_RECIPE_VERSION&&drawMosaicPlant(ctx,b,p,r,color,abstract,recipe,st,node,plan))return;
 // CPU glyph scales from the same completed-bin development as WebGL.
 // Caller supplies mature radius; base/head are mapped separately.
 r=Math.max(2,r*(st.growthScale??1));color=localPaint(recipe,st,abstract);
 const bnd=validBands(recipe);if(bnd){profiledPlant(ctx,b??{x:p.x,y:p.y+r*2},p,r,color,abstract,recipe,st,bnd);return;}
 const fam=recipe.family, x=p.x,y=p.y,rr=r*(.37+.63*st.open),ink=abstract?'#6d88a8':'#5d8870',fol=abstract?'#8eb6c2':'#86ad83',b0=b??{x,y:y+r*2};ctx.lineJoin='round';ctx.lineCap='round';
 ellipse(ctx,b0.x,b0.y,r*.88,r*.22,'#486e6036');const g=grad(ctx,x,y,rr,color);
 // Texture-defined local surface; no extra observations are added.
 if(recipe.biome==='stone'||recipe.biome==='glass'){
   for(let j=0;j<3;j++){const tx=b0.x+(j-1)*r*.5,ty=b0.y+r*.04-(j%2)*r*.13;poly(ctx,[[tx-r*.18,ty],[tx,ty-r*.25],[tx+r*.24,ty],[tx+r*.16,ty+r*.09]],css(color.clone().multiplyScalar(.78)),'#e6ede17d',.65)}
 }else for(let j=0;j<3;j++)leafGlyph(ctx,b0.x+(j-1)*r*.36,b0.y,r*.25,(j-1)*.72,fol);
 if(fam==='swirl'){drawFlower(ctx,b0,p,rr,color,false,st.glow,0);if(abstract)ctx.globalAlpha=1;}
 else if(fam==='tree'){
   stem(ctx,b0,x,y+r*.28,r,abstract?'#819bb0':'#887e66');
   for(let j=0;j<4;j++){const t=(j-1.5)*.61,xx=x+t*r,yy=y+r*(.13+.37*Math.abs(t));stem(ctx,{x:(x+b0.x)/2,y:b0.y+(y-b0.y)*.52},xx,yy,r*.56, '#8c9476');ellipse(ctx,xx,yy,r*.61*st.open,r*.47*st.open,g);}
   ellipse(ctx,x,y-r*.2,r*.63*st.open,r*.58*st.open,g);marks(ctx,x,y-r*.2,r,recipe,color);
   for(let k=0;k<3;k++)leafGlyph(ctx,x+(k-1)*r*.38,y+r*.04,r*.43,(k-1)*.45,css(color.clone().lerp(new THREE.Color('#e8f1c8'),.35)));
 }else if(fam==='reed'){
   for(let j=0;j<4;j++){let xx=x+(j-1.5)*rr*.51,yy=y+rr*(.42*Math.abs(j-2)+(j%2)*.15);stem(ctx,b0,xx,yy,rr*.48,ink);
    for(let k=0;k<3;k++)leafGlyph(ctx,xx,yy+k*rr*.24,rr*.48,(k%2?-.75:.75)+st.bend*.5,css(color.clone().lerp(new THREE.Color('#f8eac0'),.37)));}
   marks(ctx,x,y+r*.2,r,recipe,color);
 }else if(fam==='bell'){
   stem(ctx,b0,x,y-r*.35,r,ink);leafGlyph(ctx,(b0.x+x)/2,(b0.y+y)/2,r*.66,-.8,fol);leafGlyph(ctx,(b0.x+x)/2,(b0.y+y)/2+r*.2,r*.62,.8,fol);
   ctx.beginPath();ctx.moveTo(x,y-r*.75);ctx.bezierCurveTo(x-r*.5,y-r*.70,x-r*.31,y+r*.16,x-rr*.78,y+rr*.44);ctx.quadraticCurveTo(x,y+rr*.80,x+rr*.78,y+rr*.44);ctx.bezierCurveTo(x+r*.32,y+r*.14,x+r*.50,y-r*.7,x,y-r*.75);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#718d807d';ctx.lineWidth=1;ctx.stroke();ellipse(ctx,x,y+r*.45,r*.65*st.open,r*.13,'#688779a0');ellipse(ctx,x,y+r*.61,r*.12,r*.21,'#eed399');marks(ctx,x,y,r,recipe,color);
 }else if(fam==='shelf'){
  for(let j=0;j<3;j++){const xx=b0.x+(j-1)*r*.66,yy=y+(2-j)*r*.44,rs=rr*(.68+j*.12);stem(ctx,{x:xx,y:b0.y},xx,yy,rs*.47,'#b19c7e');ctx.beginPath();ctx.moveTo(xx-rs,yy);ctx.bezierCurveTo(xx-rs*.8,yy-rs*1.03,xx+rs*.8,yy-rs*1.03,xx+rs,yy);ctx.quadraticCurveTo(xx,yy+rs*.32,xx-rs,yy);ctx.fillStyle=g;ctx.fill();ellipse(ctx,xx,yy,r*.50*(.7+j*.12),r*.075,'#f4e8c4');}
  marks(ctx,x,y+r*.15,r*.7,recipe,color);
 }else{
  for(let j=0;j<5;j++){const xx=x+(j-2)*rr*.36,yy=y+r*.27*Math.abs(j-2),ww=rr*.24+(j===2?.17*rr:0),ht=r*(j===2?1.10:.7);poly(ctx,[[xx,yy-ht],[xx+ww,yy],[xx,yy+ht*.55],[xx-ww,yy]],g,'#fff8e0b8',clamp(r*.035,.6,1.5));poly(ctx,[[xx,yy-ht],[xx+ww,yy],[xx,yy+ht*.55]],'#fff4d344');}
  marks(ctx,x,y,r*.8,recipe,color);
 }
 if(fam==='swirl')marks(ctx,x,y,rr,recipe,color);
 // Level times measured envelope. A small light remains tied to this fragment.
 if(st.glow>.12){const gr=radial(ctx,x,y,r*1.45,'rgba(255,245,189,'+(st.glow*.31)+')','rgba(255,240,187,0)');ellipse(ctx,x,y,r*1.45,r*1.45,gr)}
}
export function drawSky(ctx,p,r,color,abstract,recipe,st,node=null,plan=null){if(recipe.version===MOSAIC_RECIPE_VERSION&&drawMosaicSky(ctx,p,r,color,abstract,recipe,st,node,plan))return;color=localPaint(recipe,st,abstract);r=Math.max(2,r*(st.growthScale??1));const bnd=validBands(recipe);if(bnd){profiledSky(ctx,p,r,color,abstract,recipe,st,bnd);return;}const x=p.x,y=p.y,rr=r*(.48+.52*st.open),fam=recipe.family,c=css(color.clone().lerp(new THREE.Color('#fdf6df'),.44));
 if(fam==='cloud'||fam==='veil'){
  drawCloud(ctx,x,y,rr,color,false);
  if(fam==='veil')for(let j=0;j<6;j++){const xx=x+(j-2.5)*rr*.3,len=rr*(.85+st.spread*1.15)*(1-.15*Math.abs(j-2.5));line(ctx,{x:xx,y},{x:xx+st.bend*rr*.4,y:y+len},c+'76',clamp(rr*.10,1,4));}
 }else if(fam==='ribbon'){
   ctx.beginPath();ctx.moveTo(x-rr*1.8,y+rr*.2);ctx.bezierCurveTo(x-rr*.9,y-rr*.9,x+rr*.2,y+rr*.85,x+rr*1.8,y-rr*.32);ctx.strokeStyle=c+'b8';ctx.lineCap='round';ctx.lineWidth=clamp(rr*.34,2,12);ctx.stroke();ctx.lineWidth=clamp(rr*.09,.8,4);ctx.strokeStyle='#fff6d7dd';ctx.stroke();
 }else if(fam==='rain'){
  for(let j=0;j<7;j++){const xx=x+Math.sin(j*2.31)*rr*1.18,yy=y+(j%4)*rr*.40-rr*.62+st.spread*rr*.52;poly(ctx,[[xx,yy-rr*.24],[xx+rr*.11,yy],[xx,yy+rr*.24],[xx-rr*.11,yy]],c);}
 }else drawCloud(ctx,x,y,rr,color,true);
 const glow=radial(ctx,x,y,rr*2.30,'rgba(255,250,212,'+(.12+.22*st.glow)+')','rgba(255,250,212,0)');ellipse(ctx,x,y,rr*2.3,rr*2.3,glow)
}

export function drawComparisonRanks(ctx,comparison,selected,lookup,w,h,visible=()=>true){
 const id=selected?.id??selected;
 if(!comparison||comparison.anchorId!==id||!Array.isArray(comparison.rows))return false;
 const a=lookup.get(id),has=q=>q&&q.p&&q.p.x>=0&&q.p.x<=w&&q.p.y>=0&&q.p.y<=h&&q.p.d>0&&visible(q);
 if(!has(a))return true;
 const seen=new Set();
 ctx.save();ctx.font='10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 for(const row of comparison.rows.slice().filter(r=>r&&r.id!==id&&Number.isFinite(r.distance)&&r.distance>=0&&Number.isInteger(r.rank)&&r.rank>=1).sort((a,b)=>a.rank-b.rank||String(a.id).localeCompare(String(b.id))).slice(0,8)){
  if(seen.has(row.id))continue;seen.add(row.id);const b=lookup.get(row.id);if(!has(b))continue;
  line(ctx,a.p,b.p,'#d98945',1.25);
  const x=(a.p.x+b.p.x)*.5,y=(a.p.y+b.p.y)*.5;
  ellipse(ctx,x,y,7,7,'#fff3dcca');ctx.fillStyle='#986039';ctx.fillText(String(row.rank),x,y);
 }
 ctx.restore();return true;
}

export function createCpuRenderer(canvas){
 const paperLayer=createPaperLayer(),m7SheetMerge=createM7SheetCpuMerge(),nearestEdges=createNearestEdgeCache();
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas 2D unavailable');
 let w=1,h=1,dpr=1,cacheTerrain=null,cacheStyle=null,cachePaper=null,cells=[],picks=[],activeAnchors=new Map();
 function resize(width,height){w=Math.max(1,width||1);h=Math.max(1,height||1);dpr=Math.min(1.6,globalThis.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);}
 let lodWorld=null,lodView=null,lodDetail=new Set();
 const stereoCpuLayer=createStereoWorldCpuLayer(),groundCoverCpuLayer=createGroundCoverCpuLayer(),skyWeaveCpuLayer=createSkyWeaveCpuLayer(),landformsCpuLayer=createLandformsCpuLayer(),rootsCpuLayer=createRootsCpuLayer();
 function render(world,terrain,camera,style='garden',view='walk',selected=null,t=0,growth=null,comparison=null,macroAccentPlan=null,stereoPlan=null,groundCoverPlan=null,skyWeavePlan=null,landformsPlan=null,lodOptions=null,rootsPlan=null,m7SheetPlan=null){
  const mode=style==='abstract'?'abstract':'garden',abstract=mode==='abstract',s=styles[mode],grain=isGrainWorld(world),mosaic=!grain&&isMosaicWorld(world),paper=!grain&&(isPaperWorld(world)||mosaic);
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);camera.updateMatrixWorld(true);picks=[];activeAnchors.clear();
  const selId=selected&&typeof selected==='object'?selected.id:selected;let m7SheetStats=null;
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,view==='map'?'#e3e9eb':s.top);sky.addColorStop(.60,view==='map'?'#f4f1ea':s.mid);sky.addColorStop(1,view==='map'?'#e4e2d4':s.bottom);ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const nodes=(world?.nodes||[]).filter(fin);
  if(view!=='map'&&paper)drawPaperSky(ctx,world,n=>visibleProjection(V(n.x,n.y,n.z),camera,w,h),w,h,mode,t,recipeStateAt,{mosaic});
  else if(view!=='map'&&!grain){for(const n of nodes.filter(n=>n.zone==='sky')){const v=visibleProjection(V(n.x,n.y,n.z),camera,w,h);if(!v||v.x<-w||v.x>2*w||v.y<-h||v.y>h)continue;const color=hue(n,abstract);if(!color)continue;const col=css(color);const radius=Math.min(w,h)*.26;ellipse(ctx,v.x,v.y,radius,radius*.68,radial(ctx,v.x,v.y,radius,col+'32',col+'00'));}}
  if(skyWeavePlan&&view!=='map')skyWeaveCpuLayer.draw(ctx,skyWeavePlan,camera,t,{width:w,height:h,dpr,view});
  if(view==='map'){
   // The grid and all lines are projected at actual coordinates. No visual
   // neighborhood can create an acoustic relation.
   for(let a=-36;a<=36;a+=6){for(const ends of [[V(a,0,-36),V(a,0,36)],[V(-36,0,a),V(36,0,a)]]){const p=visibleProjection(ends[0],camera,w,h),q=visibleProjection(ends[1],camera,w,h);if(p&&q)line(ctx,p,q,'#8fa4a646',1);}}
   const mp=new Map(nodes.map(n=>[n.id,{n,p:visibleProjection(V(n.x,n.y,n.z),camera,w,h)}]));
   const edges=nearestEdges(world?.edges);
   for(const e of edges){const a=mp.get(e.a)?.p,b=mp.get(e.b)?.p;if(a&&b)line(ctx,a,b,'#739b9e88',.9);}
  }else{
   // Water/context plane reaches the horizon in the same camera.
   const y=terrain?.userData?.waterLevel??-.08;
   const water=polyProjection([V(-110,y,-110),V(-110,y,110),V(110,y,110),V(110,y,-110)],camera,w,h);
   if(water){const grad=ctx.createLinearGradient(0,h*.36,0,h);grad.addColorStop(0,s.far);grad.addColorStop(1,s.water);path(ctx,water);ctx.fillStyle=grad;ctx.fill();}
   if(cacheTerrain!==terrain||cacheStyle!==mode||cachePaper!==paper){cells=paper?paperTerrainCells(terrain):terrainCells(terrain,mode);cacheTerrain=terrain;cacheStyle=mode;cachePaper=paper;}
   if(paper){const merged=m7SheetMerge.merge(cells,m7SheetPlan,camera,t,false,mode);m7SheetStats=merged.stats;paperLayer.draw(ctx,merged.cells,camera,w,h,dpr,p=>polyProjection(p,camera,w,h),p=>visibleProjection(p,camera,w,h),mode,false,mosaic);}
   else {
   // Painter's algorithm for lightweight shaded facets. The glyphs below are
   // separate projected illustrations, not meshes or added terrain evidence.
   const projected=[];
   for(const cell of cells){const pp=polyProjection(cell.p,camera,w,h);if(!pp)continue;const depth=pp.reduce((z,p)=>z+p.d,0)/pp.length;projected.push({pp,depth,col:cell.color});}
   projected.sort((a,b)=>b.depth-a.depth);
   const fog=new THREE.Color(s.far);
   for(const cell of projected){const col=cell.col.clone().lerp(fog,clamp(cell.depth/145,0,.63));path(ctx,cell.pp);ctx.fillStyle=css(col);ctx.fill();ctx.strokeStyle=css(col);ctx.lineWidth=.7;ctx.stroke();}
   // Sky node glyphs (light/cloud) are actual sky anchors only.
   }
  }
  if(landformsPlan&&view!=='map')landformsCpuLayer.draw(ctx,landformsPlan,camera,t,{width:w,height:h,dpr,view});
  if(rootsPlan&&view!=='map')rootsCpuLayer.draw(ctx,rootsPlan,camera,{width:w,height:h,dpr,view});
  if(groundCoverPlan&&view!=='map')groundCoverCpuLayer.draw(ctx,groundCoverPlan,camera,{width:w,height:h,dpr,terrain,view});
  if(view!=='map'&&!grain)drawRecipePhenomena2D(ctx,world,terrain,camera,style,t,p=>visibleProjection(p,camera,w,h));
  if(macroAccentPlan&&view!=='map')drawMacroAccents2D(ctx,macroAccentPlan,camera,{width:w,height:h,terrain,view});
  if(stereoPlan&&view!=='map')stereoCpuLayer.draw(ctx,stereoPlan,camera,{width:w,height:h,dpr,terrain,view});
  const rendered=[];
  for(const n of nodes){const short=grain?grainAnchor(n,terrain,t,view):null;if(grain&&!short)continue;const a=grain?{...short,base:V(...short.base),head:V(...short.head)}:anchor(n,terrain,abstract,view,t);if(!a)continue;const p=visibleProjection(a.head,camera,w,h);if(!p||p.x<-120||p.x>w+120||p.y<-120||p.y>h+120)continue;if(view!=='map'&&occluded(a.head,camera,terrain))continue;
   const q=visibleProjection(a.head.clone().add(V(0,a.size,0)),camera,w,h);const raw=q?Math.hypot(q.x-p.x,q.y-p.y):w*.02;const r=clamp(raw*(view==='map'?.48:n.zone==='sky'?.56:.64),view==='map'?3:5,view==='map'?12:72);
   rendered.push({n,a,p,base:visibleProjection(a.base,camera,w,h),r,rawRadius:raw*(view==='map'?.48:n.zone==='sky'?.56:.64)});}
  rendered.sort((a,b)=>b.p.d-a.p.d);for(const r of rendered)if(!r.a.prefix)activeAnchors.set(r.n.id,r.a.head.clone());
  const selectedItem=rendered.find(o=>!o.a.prefix&&o.n.id===selId);
  if(selectedItem){const lookup=new Map(rendered.filter(o=>!o.a.prefix).map(o=>[o.n.id,o]));if(!drawComparisonRanks(ctx,comparison,selId,lookup,w,h))for(const e of (world?.edges||[]).filter(e=>e.a===selId||e.b===selId).sort((a,b)=>a.d-b.d).slice(0,8)){const other=lookup.get(e.a===selId?e.b:e.a);if(other)line(ctx,selectedItem.p,other.p,view==='map'?'#a79362bb':'#fff1bccc',1.4);}}
  let lod=null;const byMember=new Map();
  if(lodOptions?.enabled&&view!=='map'){
   if(lodWorld!==world||lodView!==view){lodDetail=new Set();lodWorld=world;lodView=view;}
   const projected=new Map(rendered.filter(({a})=>!a.prefix).map(({n,a,p,rawRadius})=>[n.id,{anchor:a.head.toArray(),x:p.x,y:p.y,depth:p.d,radius:Math.max(0,rawRadius),visible:true}]));
   const pins=new Set(lodOptions.pinIds||[]);if(selId)pins.add(selId);for(const o of m7SheetPlan?.localWitnesses??[])if(o.cpuPrimitiveAccepted||o.indexedAccepted)pins.add(o.ownerId);
   lod=planWorldLod(world,projected,{enabled:true,view,pinIds:pins,prevDetail:lodDetail,enterPx:13,exitPx:10});
   lodDetail=new Set(lod.detailIds);for(const g of lod.groups)for(const id of g.memberIds)byMember.set(id,g);
  }else{lodWorld=null;lodView=null;lodDetail.clear();}
  for(const {n,a,p,base,r} of rendered){const group=byMember.get(n.id);if(group){if(group.representativeId===n.id){const radius=drawLodGroup(ctx,group);picks.push({id:group.groupId,group,x:p.x,y:p.y,r:radius,depth:p.d});}continue;}const color=grain||a.prefix?null:hue(n,abstract);if(grain)drawGrain(ctx,p,r,a.recipe,t,mode);else if(view==='map'){ellipse(ctx,p.x,p.y,r+2,r+2,'#ffffff70');ellipse(ctx,p.x,p.y,r,r,n.zone==='sky'?'#efcd91':n.zone==='ground'?'#83b0a1':'#ada7d2');}
   else if(n.zone==='sky')drawSky(ctx,p,r,color,abstract,a.recipe,a.st,n,filterM7X5CpuPlan(a.plan,n.id,m7SheetPlan));
   else drawPlant(ctx,base,p,r,color,abstract,a.recipe,a.st,n,filterM7X5CpuPlan(a.plan,n.id,m7SheetPlan));
   if(a.prefix)continue;
   if(n.id===selId){ctx.beginPath();ctx.ellipse(p.x,p.y,r*1.52+3,r*1.40+3,0,0,Math.PI*2);ctx.lineWidth=2.2;ctx.strokeStyle=view==='map'?'#a38a4b':'#fff6b8';ctx.stroke();}
   picks.push({id:n.id,x:p.x,y:p.y,r:Math.max(15,r*1.7),depth:p.d,base:!grain&&base&&n.zone!=='sky'&&view!=='map'?base:null});}
  // Arrival badges are navigation-only. Reuse the already projected,
  // terrain-checked glyph list, and never add them to selection hit regions.
  const growthView=chooseGrowthMarkers(growthOpacity(growth)?rendered.filter(({a})=>!a.prefix).map(({n,a,p,r})=>({id:n.id,x:p.x,y:p.y,depth:p.d,radius:Math.max(15,r*(view==='map'?1:a.st.growthScale??1)*1.22+5)})):[],growth,w,h);
  for(const mark of growthView.markers)drawGrowthBadge2D(ctx,mark,growthView.alpha);
  // This text is in-canvas so the alternative cannot be mistaken for WebGL.
  ctx.font='10px sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom';ctx.fillStyle=view==='map'?'#647478':'#50686a';ctx.fillText((nodes.length&&nodes.every(n=>n.numericOnly)?'仮想数値例・':'')+(grain?'粒の庭 '+world.stats.physicalScaleMs+'ms · ':'')+'2D投影・CPU代替表示',w-8,h-8);
  return {...(m7SheetPlan?{m7SheetStats}:{}),total:growthView.total,eligible:growthView.eligible,rendered:growthView.markers.length,hidden:growthView.hidden,lod:lod?{...lod.stats,groupRows:lod.groups}:null};
 }
 function pick(x,y){let best=null,min=Infinity;for(const p of picks){const d=Math.hypot(x-p.x,y-p.y);let k=d/p.r;if(p.base){const vx=p.base.x-p.x,vy=p.base.y-p.y,den=vx*vx+vy*vy,u=den?clamp(((x-p.x)*vx+(y-p.y)*vy)/den,0,1):0;const stem=Math.hypot(x-(p.x+u*vx),y-(p.y+u*vy));k=Math.min(k,stem/Math.max(8,p.r*.48));}if(k<=1&&(k<min-1e-6||(Math.abs(k-min)<1e-6&&p.depth<best?.depth))){min=k;best=p;}}return best?.group??best?.id??null;}
 return {resize,render,pick,clearWeaveCaches:()=>{skyWeaveCpuLayer.clear();landformsCpuLayer.clear();rootsCpuLayer.clear();},anchorOf:id=>activeAnchors.get(id)||null,kind:'cpu-2d-camera-projection'};
}
