// CPU glyphs use the same local part descriptors as GPU. Orthographic local
// illustration (not pixel-equivalent WebGL), projected at the actual anchor.
import * as THREE from './vendor/three.module.min.js';
import {mosaicParts,MOSAIC_OBJECT_VERSION,mosaicAnchor} from './mosaic-parts.mjs';
import {paintAt} from './scene-recipe-mosaic.mjs';
import {planMosaicObject,mosaicLeanAngle} from './objects-mosaic.mjs';
import {m6ColorLightness} from './swirl-parts.mjs';
import {m6SkyState} from './m6-sky-objects.mjs';
export function drawM7PrefixWitness(ctx,b,p,r,plan){
 if(!plan?.prefix||!plan.parts.length||!validP(p))return false;
 const origin=validP(b)?b:{x:p.x,y:p.y+Math.max(1,r*.12)};
 ctx.save();ctx.lineCap='round';ctx.strokeStyle='#b5b6b1';ctx.lineWidth=Math.max(.7,Math.min(3,r*.12));ctx.beginPath();ctx.moveTo(origin.x,origin.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.restore();return true;
}
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const validP=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
// A new topology's rigid prismatic/gem parts use their true local
// geometry, including quaternion rotation. The convex projected footprint
// gives slabs and radial panels their flat sides instead of a legacy diamond.
function projectedHull(points){
 const p=points.slice().sort((a,b)=>a.x-b.x||a.y-b.y);
 const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x),chain=[];
 for(const a of p){while(chain.length>1&&cross(chain.at(-2),chain.at(-1),a)<=0)chain.pop();chain.push(a);}
 const lo=chain.slice(0,-1);chain.length=0;
 for(const a of p.reverse()){while(chain.length>1&&cross(chain.at(-2),chain.at(-1),a)<=0)chain.pop();chain.push(a);}
 return [...lo,...chain.slice(0,-1)];
}
function topologyFootprint(e,map,loc,bl){
 const q=e.q??new THREE.Quaternion().setFromEuler(new THREE.Euler(e.rx??0,e.ry??0,e.rz??0)),v=[];
 if(e.type==='prism'){
  for(const y of [-.5,.5])for(let k=0;k<6;k++){const a=k*Math.PI/3;v.push(V(Math.sin(a),y,Math.cos(a)));}
 }else if(e.type==='gem')v.push(V(1,0,0),V(-1,0,0),V(0,1,0),V(0,-1,0),V(0,0,1),V(0,0,-1));
 else return null;
 for(const t of v)t.multiply(V(e.sx*loc*bl,e.sy*(e.bloom?.7+.3*bl:1),e.sz*loc*bl)).applyQuaternion(q).add(V(e.x,e.y,e.z));
 return projectedHull(v.map(map));
}
function render(ctx,b,p,r,abstract,recipe,st,sky,node=null,preparedPlan=null){
 if(preparedPlan?.prefix){drawM7PrefixWitness(ctx,b,p,r,preparedPlan);return true;}
 if(recipe.version!==MOSAIC_OBJECT_VERSION||!validP(p)||!Number.isFinite(r)||r<=0)return false;
 const n=node??{zone:sky?'sky':'ground'},m6=!!recipe.m6;
 if(sky&&m6)st=m6SkyState(n,recipe,st);
 const plan=m6?(preparedPlan??planMosaicObject(n,recipe,abstract)):mosaicParts({zone:sky?'sky':'ground'},recipe,abstract);if(!plan)return false;
 const grow=C(st.growthScale??1,.05,1.5),open=C(st.open??1,.0,1.5),gScale=Math.max(2,r*grow)/recipe.scale;
 const y0=b&&validP(b)?b.y:p.y+plan.anchorY*gScale,x0=b&&validP(b)?b.x:p.x;
 const origin=sky?p:{x:x0,y:y0},height=plan.anchorY;
 // Keep projected trunk base and actual anchor fixed, with slight visual local depth.
 const legacyMap=v=>sky?{x:origin.x+(v.x+.28*v.z)*gScale,y:origin.y+(-v.y+.13*v.z)*gScale}:{x:origin.x+(height>0?(p.x-origin.x)*v.y/height:0)+(v.x+.28*v.z)*gScale,y:origin.y+(height>0?(p.y-origin.y)*v.y/height:0)+.13*v.z*gScale};
 // For the new version, ground-local X is perpendicular to the base→head
 // projection of the same 3D anchor. Sky has no trunk, so rotate its local
 // plane around its real anchor by the shared lean + observed-motion angle.
 const dx=p.x-origin.x,dy=p.y-origin.y,length=Math.hypot(dx,dy),ux=length>1e-9?-dy/length:1,uy=length>1e-9?dx/length:0,angle=mosaicLeanAngle(recipe,st,n.zone);
 const map=!m6?legacyMap:sky?v=>{const xx=v.x*Math.cos(angle)-v.y*Math.sin(angle),yy=v.x*Math.sin(angle)+v.y*Math.cos(angle);return {x:origin.x+(xx+.28*v.z)*gScale,y:origin.y+(-yy+.13*v.z)*gScale};}:v=>({x:origin.x+(height>0?dx*v.y/height:0)+ux*(v.x+.28*v.z)*gScale-uy*.13*v.z*gScale,y:origin.y+(height>0?dy*v.y/height:0)+uy*(v.x+.28*v.z)*gScale+ux*.13*v.z*gScale});
 const paint=paintAt(recipe,st,abstract),accent=paint.accent?new THREE.Color().setHSL(paint.accent.h,paint.accent.s,paint.accent.l,THREE.SRGBColorSpace):null;
 ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
 const ordered=plan.parts.filter(e=>!e.groundRing).sort((a,b)=>a.z-b.z);
 for(const e of ordered){
  const c=e.c.clone();if(m6){if(e.light&&!e.mark)m6ColorLightness(c,C(st.glow??0)*.16,c);}else{if(e.bloom&&!e.mark&&accent)c.lerp(accent,paint.mix);if(e.light)c.lerp(new THREE.Color('#fff5c9'),C(st.glow??0)*.45);}
  const p0=map(V(e.x,e.y,e.z)),delta=Number.isInteger(e.band)&&st.bandDelta?st.bandDelta[e.band]:0,loc=1+.40*C(delta??0,-.7,.7),bl=e.bloom?open:1;
  const sx=Math.max(.4,e.sx*gScale*loc*bl),sy=Math.max(.4,e.sy*gScale*(e.bloom?.7+.3*bl:1)),col='#'+c.getHexString();
  ctx.save();ctx.translate(p0.x,p0.y);
  if(e.type==='stem'||m6&&e.type==='line'){
   const d=V(0,e.sy*.5,0).applyQuaternion(e.q??new THREE.Quaternion().setFromEuler(new THREE.Euler(e.rx??0,e.ry??0,e.rz??0))),a=map(V(e.x-d.x,e.y-d.y,e.z-d.z)),b=map(V(e.x+d.x,e.y+d.y,e.z+d.z));ctx.beginPath();ctx.moveTo(a.x-p0.x,a.y-p0.y);ctx.lineTo(b.x-p0.x,b.y-p0.y);ctx.strokeStyle=col;ctx.lineWidth=Math.max(.75,sx*2);ctx.stroke();
  }else{
   const footprint=plan.topology?.kind&&e.role?topologyFootprint(e,map,loc,bl):null;
   if(footprint&&footprint.length>=3){
    ctx.beginPath();ctx.moveTo(footprint[0].x-p0.x,footprint[0].y-p0.y);
    for(const p of footprint.slice(1))ctx.lineTo(p.x-p0.x,p.y-p0.y);
    ctx.closePath();ctx.fillStyle=col;ctx.fill();ctx.strokeStyle='#f9fff1';ctx.lineWidth=Math.max(.45,sx*.035);ctx.stroke();
    ctx.restore();continue;
   }
   const axis=V(0,1,0);if(plan.topology?.kind&&e.q)axis.applyQuaternion(e.q);else axis.applyEuler(new THREE.Euler(e.rx??0,e.ry??0,e.rz??0));const tip=map(V(e.x+axis.x,e.y+axis.y,e.z+axis.z));ctx.rotate(Math.atan2(tip.x-p0.x,-(tip.y-p0.y)));ctx.globalAlpha=e.type==='mistglass'?.27:e.type==='rayglass'?.62:['iceShard','seedglass'].includes(e.type)?.82:1;
   const grad=ctx.createLinearGradient(-sx,-sy,sx,sy);grad.addColorStop(0,'#'+(m6?m6ColorLightness(c,.11):c.clone().lerp(new THREE.Color('#fffdf1'),.55)).getHexString());grad.addColorStop(.56,col);grad.addColorStop(1,'#'+(m6?m6ColorLightness(c,-.13):c.clone().multiplyScalar(.67)).getHexString());
   ctx.fillStyle=grad;ctx.strokeStyle='#f9fff1';ctx.lineWidth=Math.max(.5,sx*.045);ctx.beginPath();
   if(e.type==='leafglass'||e.type==='seedglass'||m6&&['petal','fold'].includes(e.type)){ctx.moveTo(0,sy);ctx.bezierCurveTo(-sx*1.35,sy*.20,-sx*.77,-sy*.54,0,-sy);ctx.bezierCurveTo(sx*.83,-sy*.44,sx*1.25,sy*.15,0,sy);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(0,-sy*.82);ctx.lineTo(0,sy*.85);ctx.stroke();}
   else if(['iceShard','gem','rayglass'].includes(e.type)||m6&&['prism','drop'].includes(e.type)){ctx.moveTo(0,-sy);ctx.lineTo(sx,0);ctx.lineTo(0,sy);ctx.lineTo(-sx,0);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(0,-sy);ctx.lineTo(0,sy);ctx.stroke();}
   else if(e.type==='cone'&&(recipe.swirlForm||m6)){ctx.moveTo(-sx,-sy*.5);ctx.lineTo(sx,-sy*.5);ctx.lineTo(0,sy*.65);ctx.closePath();ctx.fill();ctx.stroke();}
   else if(e.type==='swirl'&&(recipe.swirlForm||m6)){ctx.moveTo(-sx*.55,sy*.10);ctx.bezierCurveTo(-sx*.85,-sy*.1,-sx*.28,-sy*.36,-sx*.15,-sy*.68);ctx.bezierCurveTo(-sx*.12,-sy*.86,sx*.05,-sy*.95,sx*.06,-sy);ctx.bezierCurveTo(sx*.42,-sy*.67,sx*.32,-sy*.37,sx*.62,-sy*.06);ctx.bezierCurveTo(sx*.70,sy*.20,-sx*.25,sy*.32,-sx*.55,sy*.10);ctx.closePath();ctx.fill();ctx.stroke();}
   else if(e.type==='spiral'&&(recipe.swirlForm||m6)){ctx.moveTo(-sx*.50,-sy*.06);ctx.quadraticCurveTo(0,sy*.10,sx*.40,-sy*.14);ctx.moveTo(-sx*.22,-sy*.39);ctx.quadraticCurveTo(0,-sy*.30,sx*.24,-sy*.45);ctx.strokeStyle='#fffbe8';ctx.stroke();}
   else if(m6&&e.type==='crescent'){ctx.moveTo(-sx,sy*.16);ctx.bezierCurveTo(-sx,-sy,sx,-sy,sx,sy*.16);ctx.bezierCurveTo(sx*.52,-sy*.42,-sx*.52,-sy*.42,-sx,sy*.16);ctx.closePath();ctx.fill();ctx.stroke();}
   else if(m6&&e.type==='cap'){ctx.moveTo(-sx,sy*.20);ctx.bezierCurveTo(-sx,-sy,sx,-sy,sx,sy*.20);ctx.quadraticCurveTo(0,sy*.48,-sx,sy*.20);ctx.closePath();ctx.fill();ctx.stroke();}
   else if(m6&&e.type==='bell'){ctx.moveTo(-sx*.25,-sy);ctx.quadraticCurveTo(-sx*.34,sy*.32,-sx,sy*.52);ctx.quadraticCurveTo(0,sy*.83,sx,sy*.52);ctx.quadraticCurveTo(sx*.34,sy*.32,sx*.25,-sy);ctx.closePath();ctx.fill();ctx.stroke();}
   else if(e.type==='ring'){ctx.ellipse(0,0,sx,Math.max(.5,sx*.38),0,0,Math.PI*2);ctx.strokeStyle=col;ctx.stroke();}
   else{ctx.ellipse(0,0,sx,sy,0,0,Math.PI*2);ctx.fill();}
  }
  ctx.restore();
 }
 ctx.restore();return true;
}
export function drawMosaicPlant(ctx,b,p,r,color,abstract,recipe,st,node=null,plan=null){return render(ctx,b,p,r,abstract,recipe,st,false,node,plan)}
export function drawMosaicSky(ctx,p,r,color,abstract,recipe,st,node=null,plan=null){return render(ctx,null,p,r,abstract,recipe,st,true,node,plan)}
export {mosaicAnchor};
