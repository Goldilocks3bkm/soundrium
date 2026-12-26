import {createM7SheetCpuMerge} from './m7-terrain-sheets-visual.mjs';
import {visualRecipe} from './scene-intent.mjs';
import {planMosaicObject,mosaicAnchorPose} from './objects-mosaic.mjs';
import {usesM7X5LocalReveal} from './m7-x5-local-plan.mjs';
import {filterM7X5CpuPlan} from './m7-x5-render-plan.mjs';
import {m7PrefixPlan} from './m7-topology-parts.mjs';
import {landingOnCells} from './exploration.mjs';
import {createRootsCpuLayer} from './roots-and-knots.mjs';
import {planWorldLod} from './world-lod.mjs';
import {drawLodGroup} from './world-lod-visual.mjs';
import {createLandformsCpuLayer} from './landforms-weave.mjs';
import {createSkyWeaveCpuLayer} from './sky-weave.mjs';
import {createGroundCoverCpuLayer} from './ground-cover-mosaic.mjs';
import {isMosaicWorld} from './cpu-landscape-mosaic.mjs';
import {createStereoWorldCpuLayer} from './stereo-world.mjs';
import {drawMacroAccents2D} from './macro-accent.mjs';
import {grainAnchor,drawGrain,grainStateAt} from './grain-visual.mjs';
import {chooseGrowthMarkers,drawGrowthBadge2D,growthFrontVisible,growthOpacity} from './growth-markers.mjs';
import * as THREE from './vendor/three.module.min.js';
import {surfacePoint,nodeBase,sphereAnchor,worldriumLayout,SPHERE_RADIUS,MAP_EXTENT} from './worldrium.mjs';
import {sceneRecipe} from './scene-recipe.mjs';
import {isPaperWorld,paperTerrainCells,createPaperLayer,drawPaperSky} from './cpu-landscape-paper.mjs';
import {drawPlant,drawSky,recipeStateAt,drawRecipePhenomena2D,drawComparisonRanks,isGrainWorld} from './cpu-renderer.mjs';
const C=(v,a,b)=>Math.min(b,Math.max(a,v)),V=(x,y,z)=>new THREE.Vector3(x,y,z),hex=c=>'#'+c.getHexString();
const colors=['#e2be81','#accb8c','#84b8a0','#91b5d5','#d59aba','#f0bd96'],lights=['#82d5d1','#8fa6df','#b7a5e4','#e7a2b8','#e0c38a'];
function tint(n,abstract){const v=abstract?lights:colors,u=C(n.palette??.5,0,1)*(v.length-1),i=Math.min(v.length-2,Math.floor(u));return new THREE.Color(v[i]).lerp(new THREE.Color(v[i+1]),u-i)}
function dep(p,c){return -p.clone().applyMatrix4(c.matrixWorldInverse).z}
function proj(p,c,w,h){const d=dep(p,c);if(d<.11||d>c.far)return null;const q=p.clone().project(c);return Number.isFinite(q.x)&&Number.isFinite(q.y)?{x:(q.x*.5+.5)*w,y:(.5-q.y*.5)*h,d}:null}
function polyProject(poly,c,w,h){const clip=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=dep(a,c),db=dep(b,c),ain=da>=.15,bin=db>=.15;if(ain)clip.push(a);if(ain!==bin)clip.push(a.clone().lerp(b,C((.15-da)/(db-da),0,1)))}
 if(clip.length<3)return null;const s=clip.map(p=>proj(p,c,w,h));if(s.some(v=>!v))return null;if(s.every(v=>v.x<0)||s.every(v=>v.x>w)||s.every(v=>v.y<0)||s.every(v=>v.y>h))return null;return s}
function line(ctx,a,b,color,width=1){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
function polygon(ctx,pts,c){ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.closePath();ctx.fillStyle=c;ctx.fill()}
function circle(ctx,x,y,r,c){ctx.beginPath();ctx.arc(x,y,Math.max(.2,r),0,Math.PI*2);ctx.fillStyle=c;ctx.fill()}
function radial(ctx,x,y,r,cols){const gr=ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));for(const [p,c] of cols)gr.addColorStop(p,c);return gr}
function cellsOf(terrain){
 const H=terrain.userData.heightAt,S=terrain.userData.supportAt,g=terrain.userData.supportedGroundMesh.geometry,p=g.attributes.position,col=g.attributes.color,side=Math.round(Math.sqrt(p.count));
 const count=52,step=2*MAP_EXTENT/count,rows=[],points=[];
 for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){const x=-MAP_EXTENT+i*step,z=-MAP_EXTENT+j*step,h=H(x,z),a=Math.round((x+MAP_EXTENT)/(2*MAP_EXTENT)*(side-1)),b=Math.round((z+MAP_EXTENT)/(2*MAP_EXTENT)*(side-1));points.push({x,z,p:surfacePoint(x,z,h),support:S(x,z),h,c:new THREE.Color().fromBufferAttribute(col,b*side+a)})}
 for(let j=0;j<count;j++)for(let i=0;i<count;i++){const a=j*(count+1)+i,b=a+1,c=a+count+1,d=c+1;for(const ids of [[a,b,c],[b,d,c]]){
  const raw=ids.map(k=>points[k]),score=q=>Math.min(q.support-.008,(q.h-terrain.userData.waterLevel-.02)*.35),ps=[];
  // Clip the coastline at interpolated support, rather than drawing a complete empty triangle.
  for(let k=0;k<3;k++){const a=raw[k],b=raw[(k+1)%3],va=score(a),vb=score(b);if(va>=0)ps.push(a);if((va>=0)!==(vb>=0)){const t=va/(va-vb),x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,h=a.h+(b.h-a.h)*t;ps.push({p:surfacePoint(x,z,h),c:a.c.clone().lerp(b.c,t)})}}
  if(ps.length<3)continue;
  const mid=ps.reduce((v,q)=>v.add(q.p),V(0,0,0)).multiplyScalar(1/ps.length),color=ps.reduce((v,q)=>v.add(q.c),new THREE.Color(0,0,0)).multiplyScalar(1/ps.length);
  const normal=ps[1].p.clone().sub(ps[0].p).cross(ps[2].p.clone().sub(ps[0].p)).normalize();color.multiplyScalar(.8+.30*Math.abs(normal.dot(V(-.4,.8,.3).normalize())));
  rows.push({p:ps.map(q=>q.p),mid,c:color});
 }}return rows;
}
function skyPoints(){let s=1224;const r=()=>((s=Math.imul(1664525,s)+1013904223|0)>>>0)/4294967296;return Array.from({length:400},()=>({x:r(),y:r(),r:.4+r()*1.15,a:.1+r()*.5}))}
const stars=skyPoints();
function graticule(){const lines=[];for(const lat of [-60,-30,0,30,60])for(let i=0;i<96;i++)lines.push([surfacePoint(-MAP_EXTENT+i*2*MAP_EXTENT/96,lat/90*MAP_EXTENT),surfacePoint(-MAP_EXTENT+(i+1)*2*MAP_EXTENT/96,lat/90*MAP_EXTENT)]);for(let j=0;j<12;j++)for(let i=0;i<48;i++)lines.push([surfacePoint(-MAP_EXTENT+j*2*MAP_EXTENT/12,-MAP_EXTENT+i*2*MAP_EXTENT/48),surfacePoint(-MAP_EXTENT+j*2*MAP_EXTENT/12,-MAP_EXTENT+(i+1)*2*MAP_EXTENT/48)]);return lines}
const guide=graticule();
export function createSphereCpuRenderer(canvas){
 const paperLayer=createPaperLayer(),m7SheetMerge=createM7SheetCpuMerge();
 const ctx=canvas.getContext('2d',{alpha:false});let w=1,h=1,dpr=1,cache=null,cachePaper=null,cells=[],layout=null,picks=[],activeAnchors=new Map();
 function resize(ww,hh){w=ww;h=hh;dpr=Math.min(1.6,globalThis.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
 let lodWorld=null,lodView=null,lodDetail=new Set();
 const stereoCpuLayer=createStereoWorldCpuLayer(),groundCoverCpuLayer=createGroundCoverCpuLayer(),skyWeaveCpuLayer=createSkyWeaveCpuLayer(),landformsCpuLayer=createLandformsCpuLayer(),rootsCpuLayer=createRootsCpuLayer();
 function render(world,terrain,camera,style,mode,selected,phase,flatPositions,growth=null,comparison=null,macroAccentPlan=null,stereoPlan=null,groundCoverPlan=null,skyWeavePlan=null,landformsPlan=null,lodOptions=null,rootsPlan=null,m7SheetPlan=null){
  if(!world||!terrain){activeAnchors.clear();picks=[];return;}
  const inside=mode==='inside',abstract=style==='abstract',outer=!inside,grain=isGrainWorld(world),mosaic=!grain&&isMosaicWorld(world),paper=!grain&&(isPaperWorld(world)||mosaic);
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.globalAlpha=1;camera.updateMatrixWorld(true);picks=[];activeAnchors.clear();
  const center=proj(V(0,0,0),camera,w,h),dd=camera.position.length(),rad=outer?h*.5*Math.tan(Math.asin(Math.min(.999,SPHERE_RADIUS/dd)))/Math.tan(THREE.MathUtils.degToRad(camera.fov)/2):0;
  const bg=ctx.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,outer?(abstract?'#22263f':'#172f42'):(abstract?'#343957':'#87aab9'));bg.addColorStop(1,outer?'#3f656e':(abstract?'#9a9dca':'#8ebbb1'));ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  if(outer&&center){
   for(const s of stars){ctx.globalAlpha=s.a;circle(ctx,w*s.x,h*s.y,s.r,'#edf3d5')}ctx.globalAlpha=1;
   circle(ctx,center.x,center.y,rad*1.12,radial(ctx,center.x,center.y,rad*1.12,[[0,'#c9f0db12'],[.82,'#99d9d43c'],[1,'#8bced600']]));
   ctx.save();ctx.beginPath();ctx.arc(center.x,center.y,rad,0,Math.PI*2);ctx.clip();
   const ocean=ctx.createLinearGradient(center.x,center.y-rad,center.x,center.y+rad);ocean.addColorStop(0,abstract?'#655e91':'#527981');ocean.addColorStop(.55,abstract?'#b0a6c9':'#91bdaf');ocean.addColorStop(1,abstract?'#333e75':'#315965');circle(ctx,center.x,center.y,rad,ocean);
   for(const [a,b] of guide){const x=proj(a,camera,w,h),y=proj(b,camera,w,h);if(x&&y)line(ctx,x,y,a.dot(camera.position)>0?'#c4e6df27':'#e1f0d941',.8)}
  }
  if(paper)drawPaperSky(ctx,world,n=>{const v=nodeBase(n,terrain).point;return outer&&!growthFrontVisible(v,camera,mode,SPHERE_RADIUS)?null:proj(v,camera,w,h)},w,h,style,phase,recipeStateAt,{outer,mosaic});
  else if(inside&&!grain){ // colour wash from sky observations; sea background is presentation only.
   for(const n of world.nodes){if(n.notComparable||n.zone!=='sky')continue;const q=proj(nodeBase(n,terrain).point,camera,w,h);if(!q||q.x<-w||q.x>2*w||q.y<-h||q.y>2*h)continue;const c=hex(tint(n,abstract)),r=Math.min(w,h)*.44;circle(ctx,q.x,q.y,r,radial(ctx,q.x,q.y,r,[[0,c+'66'],[1,c+'00']]))}
  }
  if(skyWeavePlan)skyWeaveCpuLayer.draw(ctx,skyWeavePlan,camera,phase,{width:w,height:h,dpr,view:'walk'});
  if(cache!==terrain||cachePaper!==paper){cells=paper?paperTerrainCells(terrain,surfacePoint):cellsOf(terrain);layout=worldriumLayout(world,terrain,flatPositions);cache=terrain;cachePaper=paper}
  let m7SheetStats=null;if(paper){const merged=m7SheetMerge.merge(cells,m7SheetPlan,camera,phase,true,style);m7SheetStats=merged.stats;paperLayer.draw(ctx,merged.cells,camera,w,h,dpr,p=>polyProject(p,camera,w,h),p=>proj(p,camera,w,h),style,outer,mosaic);}
  else {
  const patches=[];for(const cell of cells){const pts=polyProject(cell.p,camera,w,h);if(!pts)continue;patches.push({pts,cell,d:pts.reduce((s,p)=>s+p.d,0)/pts.length})}
  patches.sort((a,b)=>b.d-a.d);
  for(const {pts,cell} of patches){
   const front=outer&&cell.mid.dot(camera.position)>SPHERE_RADIUS*SPHERE_RADIUS;
   ctx.globalAlpha=outer?(front?.30:.91):1;
   const color=cell.c.clone().lerp(new THREE.Color(outer?'#b8d4b9':'#cee2c9'),outer?.08:.16);
   polygon(ctx,pts,hex(color));ctx.strokeStyle=hex(color);ctx.lineWidth=.6;ctx.stroke();
  }ctx.globalAlpha=1;}
  if(landformsPlan)landformsCpuLayer.draw(ctx,landformsPlan,camera,phase,{width:w,height:h,dpr,view:'walk'});
  if(rootsPlan)rootsCpuLayer.draw(ctx,rootsPlan,camera,{width:w,height:h,dpr,view:'walk'});
  if(groundCoverPlan)groundCoverCpuLayer.draw(ctx,groundCoverPlan,camera,{width:w,height:h,dpr,terrain,view:'walk'});
  if(!grain){ctx.save();ctx.globalAlpha=outer?.64:1;drawRecipePhenomena2D(ctx,world,terrain,camera,style,phase,p=>proj(p,camera,w,h),(id,p)=>{const t=layout.transforms.get(id);return t?p.clone().applyMatrix4(t):p.clone()});ctx.restore();}
  if(macroAccentPlan)drawMacroAccents2D(ctx,macroAccentPlan,camera,{width:w,height:h,terrain,view:'walk'});
  if(stereoPlan)stereoCpuLayer.draw(ctx,stereoPlan,camera,{width:w,height:h,dpr,terrain,view:'walk'});
  const render=[];
  for(const n of world.nodes){if(n.notComparable||!n.valid)continue;const short=grain?grainAnchor(n,terrain,phase):null;if(grain&&!short)continue;const recipe=grain?short.recipe:visualRecipe(n,sceneRecipe);if(!recipe)continue;const prefix=usesM7X5LocalReveal(n,recipe)?m7PrefixPlan(phase):null;if(prefix&&!prefix.parts.length)continue;
   const st=prefix?{growthScale:1}:grain?grainStateAt(recipe,phase):recipeStateAt(recipe,phase),b=nodeBase(n,terrain),origin=b.point;
   const plan=prefix??(recipe.m6?planMosaicObject(n,recipe,abstract,terrain):null);
   if(plan?.localSky?.reason==='sky-placement-unavailable')continue;
   const local=prefix?V(n.x,b.flatY+prefix.anchorY,n.z):grain?V(...short.head):flatPositions?.get(n.id)??(plan?mosaicAnchorPose(n,recipe,st,b.flatY,plan.anchorY):null),anchor=sphereAnchor(n,terrain,local);
   const p=proj(anchor,camera,w,h),base=proj(origin,camera,w,h);if(!p||p.x<-100||p.x>w+100||p.y<-100||p.y>h+100)continue;
   const size=prefix?prefix.prefix.neutralRadius:recipe.scale;
   const q=proj(anchor.clone().addScaledVector(b.frame.east,size*.82),camera,w,h),q2=proj(anchor.clone().addScaledVector(b.frame.north,size*.82),camera,w,h);
   const raw=Math.max(q?Math.hypot(q.x-p.x,q.y-p.y):0,q2?Math.hypot(q2.x-p.x,q2.y-p.y):0),r=C(raw*.64,outer?3:4,outer?38:80);
   render.push({n,recipe,st,p,base,r,anchor,plan,prefix:!!prefix,rawRadius:raw*.64});
  }
  render.sort((a,b)=>b.p.d-a.p.d);for(const r of render)if(!r.prefix)activeAnchors.set(r.n.id,r.anchor.clone());
  const lookup=new Map(render.filter(v=>!v.prefix).map(v=>[v.n.id,v])),id=selected?.id??selected;
  if(id&&lookup.has(id)){if(!drawComparisonRanks(ctx,comparison,id,lookup,w,h,q=>!outer||center&&Math.hypot(q.p.x-center.x,q.p.y-center.y)<rad&&growthFrontVisible(q.anchor,camera,mode,SPHERE_RADIUS)))for(const e of world.edges.filter(x=>x.a===id||x.b===id).slice(0,8)){const a=lookup.get(e.a),b=lookup.get(e.b);if(a&&b)line(ctx,a.p,b.p,'#fff2b5b0',1.05)}}
  let lod=null;const byMember=new Map();
  if(lodOptions?.enabled){
   if(lodWorld!==world||lodView!==mode){lodDetail=new Set();lodWorld=world;lodView=mode;}
   const projected=new Map(render.filter(v=>!v.prefix).map(({n,anchor,p,rawRadius})=>[n.id,{anchor:anchor.toArray(),x:p.x,y:p.y,depth:p.d,radius:Math.max(0,rawRadius),visible:true,hemisphere:outer?(growthFrontVisible(anchor,camera,mode,SPHERE_RADIUS)?'front':'rear'):'inside'}]));
   const pins=new Set(lodOptions.pinIds||[]);if(id)pins.add(id);for(const o of m7SheetPlan?.localWitnesses??[])if(o.cpuPrimitiveAccepted||o.indexedAccepted)pins.add(o.ownerId);
   lod=planWorldLod(world,projected,{enabled:true,view:mode,pinIds:pins,prevDetail:lodDetail,enterPx:13,exitPx:10});
   lodDetail=new Set(lod.detailIds);for(const g of lod.groups)for(const member of g.memberIds)byMember.set(member,g);
  }else{lodWorld=null;lodView=null;lodDetail.clear();}
  for(const {n,recipe,st,p,base,r,anchor,plan,prefix} of render){
   const group=byMember.get(n.id);if(group){if(group.representativeId===n.id){const radius=drawLodGroup(ctx,group);if(!outer||center&&Math.hypot(p.x-center.x,p.y-center.y)<rad)picks.push({id:group.groupId,group,x:p.x,y:p.y,r:radius,depth:p.d});}continue;}
   const col=grain||prefix?null:tint(n,abstract);
   if(grain)drawGrain(ctx,p,r,recipe,phase,style);else if(n.zone==='sky'||!base){drawSky(ctx,p,r,col,abstract,recipe,st,n,filterM7X5CpuPlan(plan,n.id,m7SheetPlan))}
   else{
    const dx=base.x-p.x,dy=base.y-p.y,L=Math.max(4,Math.hypot(dx,dy)),a=Math.atan2(-dx,dy);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(a);drawPlant(ctx,{x:0,y:L},{x:0,y:0},r,col,abstract,recipe,st,n,filterM7X5CpuPlan(plan,n.id,m7SheetPlan));ctx.restore();
   }
   if(prefix)continue;
   if(n.id===id){ctx.beginPath();ctx.arc(p.x,p.y,r*1.45+4,0,Math.PI*2);ctx.strokeStyle='#fff2bc';ctx.lineWidth=2;ctx.stroke()}
   picks.push({id:n.id,x:p.x,y:p.y,r:Math.max(14,r*1.55),depth:p.d})
  }
  if(outer&&center){ctx.restore();const rim=radial(ctx,center.x,center.y,rad,[[0,'#d4f4e200'],[.75,'#a6e6dc05'],[.93,'#d2f2dd32'],[1,'#d8f9f1a0']]);circle(ctx,center.x,center.y,rad,rim);
   ctx.beginPath();ctx.arc(center.x,center.y,rad,0,Math.PI*2);ctx.strokeStyle='#c8e3d6b5';ctx.lineWidth=1.8;ctx.stroke();
   // two glass reflections: presentation only; do not obscure observed anchors
   ctx.beginPath();ctx.arc(center.x,center.y,rad*.95,Math.PI*.89,Math.PI*1.49);ctx.strokeStyle='#f6ffe5ac';ctx.lineWidth=2.1;ctx.stroke();
   ctx.beginPath();ctx.arc(center.x,center.y,rad*.91,Math.PI*1.08,Math.PI*1.29);ctx.strokeStyle='#ecf7dd80';ctx.lineWidth=4.2;ctx.stroke();
  }
  // Show arrival marks only at genuinely visible projected positions.
  // Rear-side through-glass illustrations do not become foreground badges.
  const candidates=growthOpacity(growth)?render.filter(({anchor,prefix})=>!prefix&&growthFrontVisible(anchor,camera,mode,SPHERE_RADIUS)).map(({n,p,r,st})=>({id:n.id,x:p.x,y:p.y,depth:p.d,radius:C(r*(st.growthScale??1)*1.22+5,15,30)})).filter(v=>!outer||center&&Math.hypot(v.x-center.x,v.y-center.y)+v.radius+7<rad):[];
  const growthView=chooseGrowthMarkers(candidates,growth,w,h);
  for(const mark of growthView.markers)drawGrowthBadge2D(ctx,mark,growthView.alpha);
  ctx.font='11px sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom';ctx.fillStyle=outer?'#c4d6d0':'#4c6b68';ctx.fillText((grain?'粒の庭 '+world.stats.physicalScaleMs+'ms · ':'')+'球面投影 · 2D軽量表示',w-9,h-9);
  return {...(m7SheetPlan?{m7SheetStats}:{}),total:growthView.total,eligible:growthView.eligible,rendered:growthView.markers.length,hidden:growthView.hidden,lod:lod?{...lod.stats,groupRows:lod.groups}:null};
 }
 function pick(x,y){let best=null,dist=Infinity;for(const p of picks){const d=Math.hypot(x-p.x,y-p.y)/p.r;if(d<=1&&(d<dist-1e-5||Math.abs(d-dist)<1e-5&&p.depth<best?.depth)){dist=d;best=p}}return best?.group??best?.id??null}
 return {render,resize,pick,landRay:ray=>landingOnCells(ray,cells),clearWeaveCaches:()=>{skyWeaveCpuLayer.clear();landformsCpuLayer.clear();rootsCpuLayer.clear();},anchorOf:id=>activeAnchors.get(id)||null};
}
