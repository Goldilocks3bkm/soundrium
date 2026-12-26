// M6 W7: source-parented local ornament. Observations, relation edges, parent
// geometry/position and all terrain/visit state are inputs only. No audio I/O.
import * as THREE from './vendor/three.module.min.js';
import {MULTISCALE_VERSION,multiscaleDistance} from './multiscale-analysis.mjs';
import {MICRO_VISUAL_VERSION} from './micro-visual.mjs';
import {detailPeaks,M6_W2_RULES} from './m6-visual-affinity.mjs';
export const M6_MICRO_VERSION='soundrium.m6.micro-surface.v1';
export const MICRO_CACHE_LIMIT=20;
const finite=Number.isFinite,int=Number.isSafeInteger,C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),sum=a=>a.reduce((s,x)=>s+x,0),sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const close=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b));
const hue=bin=>(M6_W2_RULES.hueStart+M6_W2_RULES.hueSpan*bin/31)/360;
const expectedSpan=(h,a,b,r,ms,s)=>s?.sourceHash===h&&s.sourceRate===r&&s.rateDomain===r&&s.startFrame===a&&s.endFrame===b&&s.nominalScaleMs===ms&&close(s.durationSeconds,(b-a)/r)&&s.coverage==='complete nominal nonoverlapping window, no padding/resampling';
export function microObservationCacheKey(parent,asset,scale='both'){
 const a=asset?.analysis,hash=asset?.hash;
 if(!sha(hash)||!a||a.hash!==hash||parent?.sourceHash!==hash||!int(a.sampleRate)||a.sampleRate<1000||!int(parent.startFrame)||!int(parent.endFrame)||parent.startFrame%a.sampleRate!==0||parent.endFrame-parent.startFrame!==a.sampleRate||parent.endFrame>a.frameCount||parent.id!==hash+':'+parent.startFrame+':'+parent.endFrame||![50,250,'both'].includes(scale))return null;
 // Paired analyzer computes two distinct complete window scales in one result;
 // "both" unambiguously denotes [50,250], not a scale fusion.
 return JSON.stringify([MULTISCALE_VERSION,hash,parent.startFrame,parent.endFrame,a.sampleRate,a.channels,scale==='both'?[50,250]:[scale],parent.comparisonDomain??null]);
}
function measureLevel(o){const l=o?.level,s=o?.support,rate=s?.sourceRate,win=Math.round(rate*25/1000),hop=Math.round(rate*10/1000),fft=2**Math.ceil(Math.log2(win));
 const expectedDomain=MULTISCALE_VERSION+'|fs='+rate+'|scaleMs='+o.scaleMs+'|supportFrames='+(o.endFrame-o.startFrame)+'|band=20:'+Math.min(7000,rate/2)+'|w='+win+'|hop='+hop+'|fft='+fft+'|shapeBinMs=5';
 if(o.comparisonDomain!==expectedDomain||l?.valid!==true||l.version!==MULTISCALE_VERSION||l.reason!==null||l.domain!=='level|'+o.comparisonDomain||!expectedSpan(o.sourceHash,o.startFrame,o.endFrame,s?.sourceRate,o.scaleMs,l.support)||!finite(l.rms)||l.rms<0||!finite(l.peak)||l.peak<l.rms-1e-9||l.silence!==(l.rms===0)||!finite(l.referenceOverFraction)||l.referenceOverFraction<0||l.referenceOverFraction>1)return null;
 if(l.rms===0){if(l.rmsDb!==null||l.crest!==null)return null;return {rms:0,db:null,brightness:0,silence:true};}
 if(!close(l.rmsDb,20*Math.log10(l.rms))||!close(l.crest,l.peak/l.rms))return null;
 return {rms:l.rms,db:l.rmsDb,brightness:C((l.rmsDb+72)/72),silence:false};
}
function measureTexture(o){
 if(multiscaleDistance(o,o,'texture-coarse')!==0||multiscaleDistance(o,o,'texture-detail')!==0)return null;
 const detail=o.texture.detail.slice(),centroid=sum(detail.map((v,i)=>v*i));
 const entropy=-sum(detail.map(v=>v>0?v*Math.log(v)/Math.log(32):0));
 return {detail,centroid:centroid/31,h:hue(centroid),s:.42+.18*(1-C(entropy)),l:.65,peaks:detailPeaks(detail),
  domain:o.texture.domain,version:o.texture.version};
}
function measureShape(o){
 if(multiscaleDistance(o,o,'shape-envelope')!==0)return null;
 return {bins:o.shape.bins.map((b,i)=>({startFrame:b.startFrame,endFrame:b.endFrame,relative:o.shape.relativeRms[i],thickness:o.shape.relativeRms[i]})),domain:o.shape.domain,version:o.shape.version};
}
function measureMotion(o){
 if(multiscaleDistance(o,o,'motion-tv')!==0||!Array.isArray(o.motion.trajectory))return null;
 const bandWidth=o.texture?.support?.bandHz;
 if(!Array.isArray(bandWidth)||!finite(bandWidth[1]-bandWidth[0])||!(bandWidth[1]>bandWidth[0]))return null;
 return {tv:o.motion.meanTV,deltaHz:o.motion.netCentroidChangeHz,bandWidth:bandWidth[1]-bandWidth[0],trajectory:o.motion.trajectory.slice(1).map(t=>({endFrame:t.endFrame,tv:t.tv,deltaHz:t.centroidChangeHz})),domain:o.motion.domain,version:o.motion.version};
}
export function buildM6MicroMorphology(model,{parentId=model?.parentId}={}){
 const m=model,ms=m?.scale,rate=m?.sourceRate,h=m?.sourceHash,a=m?.startFrame,b=m?.endFrame;
 if(m?.version!==MICRO_VISUAL_VERSION||![50,250].includes(ms)||!sha(h)||!int(rate)||rate<1000||!int(a)||a<0||a%rate||b-a!==rate||parentId!==m.parentId||parentId!==h+':'+a+':'+b||!Array.isArray(m.rows)||m.rows.length!==1000/ms)throw Error('invalid parent micro model');
 const domains=new Set();
 const zones=m.rows.map((r,i)=>{
  const startFrame=a+Math.floor(i*rate*ms/1000),endFrame=a+Math.floor((i+1)*rate*ms/1000),base={i,startFrame,endFrame,arc:[i/(1000/ms),(i+1)/(1000/ms)],id:r?.id??null};
  if(!r||r.i!==i||r.startFrame!==startFrame||r.endFrame!==endFrame)throw Error('invalid micro zone lattice');
  if(r.state==='unavailable'&&r.id===null&&r.observation===null)return {...base,state:'unavailable',texture:null,shape:null,motion:null,level:null};
  const o=r.observation;
  if(!o||r.id!==h+':'+ms+'ms:'+startFrame+':'+endFrame||o.id!==r.id||o.sourceHash!==h||o.scaleMs!==ms||o.startFrame!==startFrame||o.endFrame!==endFrame||o.numericOnly!==false||o.levelOnly||o.gapWithin||o.partial||o.missing||o.deviceMuted||!expectedSpan(h,startFrame,endFrame,rate,ms,o.support)||!Array.isArray(o.parents)||o.parents.length!==1||o.parents[0].id!==parentId||o.parents[0].relation!=='contained-in-parent')throw Error('invalid micro child support');
  const level=measureLevel(o),texture=measureTexture(o),shape=measureShape(o),motion=measureMotion(o);
  if(level?.silence&&(shape||texture||motion))throw Error('silence conflicts with supported micro variation');
  if(typeof o.comparisonDomain==='string')domains.add(o.comparisonDomain);
  return {...base,state:level?.silence?'silence':texture||shape||motion||level?'observed':'undefined',texture,shape,motion,level};
 });
 return {version:M6_MICRO_VERSION,parentId,sourceHash:h,sourceRate:rate,startFrame:a,endFrame:b,scale:ms,zoneCount:1000/ms,zones,domains:[...domains].sort(),selectable:false,evidence:false,policy:'local surface atlas; one active scale; appearance only; no coordinate or relation edits'};
}
// Phase is the parent's original one second support normalized to [0,1].
// Shape bins and Motion pairs become visible only on their actual end frame.
// Texture/Level are full-window measurements, never used before completion.
export function sampleM6MicroZone(zone,frame){
 const complete=finite(frame)&&frame>=zone.endFrame;
 const bins=zone.shape?.bins.filter(b=>b.endFrame<=frame)??[];
 const pairs=zone.motion?.trajectory.filter(p=>p.endFrame<=frame)??[];
 const mot=zone.motion&&pairs.length?{tv:sum(pairs.map(p=>p.tv))/pairs.length,deltaHz:sum(pairs.map(p=>p.deltaHz)),shift:.16*C(sum(pairs.map(p=>p.deltaHz))/zone.motion.bandWidth,-1,1),pairs:pairs.length}:null;
 return {id:zone.id,state:zone.state,complete,texture:complete?zone.texture:null,level:complete?zone.level:null,thickness:bins.map(b=>b.thickness),motion:mot};
}
export function sampleM6MicroMorphology(m,phase=1){
 if(m?.version!==M6_MICRO_VERSION||!finite(phase))throw Error('invalid micro phase');
 const frame=m.startFrame+Math.floor(C(phase)*m.sourceRate+1e-9);
 return m.zones.map(z=>sampleM6MicroZone(z,frame));
}
// Actual primitive triangle attachment. Each local-time slot is assigned an
// ordered area slice. No random placement, borrowed parent color, topology
// edits or synthesized distance. Barycentric marks stay inside a face.
const area=([a,b,c])=>new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(c,a)).length()*.5;
export function collectM6MicroFaces(objectGroup,parentId){
 const out=[];
 if(!objectGroup?.children)return out;
 for(const mesh of objectGroup.children){
  if(!mesh.isInstancedMesh||!mesh.userData?.selectable||!Array.isArray(mesh.userData.nodeIds))continue;
  const attr=mesh.geometry?.attributes?.position,ind=mesh.geometry?.index;if(!attr)continue;
  const count=(ind?.count??attr.count)/3;
  for(let instance=0;instance<mesh.count;instance++)if(mesh.userData.nodeIds[instance]===parentId){
   for(let f=0;f<count;f++){
    const vertices=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(attr,ind?ind.getX(3*f+k):3*f+k)),weight=area(vertices);
    if(weight>1e-9&&finite(weight))out.push({mesh,instance,faceIndex:f,vertices,weight});
   }
  }
 }
 // Preserve a deterministic bound without reordering remaining face indices.
 if(out.length>8192){const stride=Math.ceil(out.length/8192);return out.filter((_,i)=>i%stride===0);}
 return out;
}
export function planM6MicroSurface(morphology,faces){
 if(morphology?.version!==M6_MICRO_VERSION||![4,20].includes(morphology.zoneCount)||!Array.isArray(faces))throw Error('invalid surface atlas inputs');
 const f=faces.filter(x=>finite(x?.weight)&&x.weight>0&&Array.isArray(x.vertices)&&x.vertices.length===3),total=sum(f.map(x=>x.weight));
 const zones=morphology.zones.map((zone,i)=>{
  if(!(total>0))return {zone,attachment:null};
  const lo=total*i/morphology.zoneCount,hi=total*(i+1)/morphology.zoneCount,mid=(lo+hi)/2;
  let start=0,face=null;for(let j=0;j<f.length;j++){face=f[j];if(mid<start+face.weight||j===f.length-1)break;start+=face.weight;}
  const u0=C((lo-start)/face.weight),u1=C((hi-start)/face.weight);
  // Shrink the patch within its own disjoint face-mass slice. In barycentric
  // coordinates u^2 corresponds to a triangle area fraction.
  return {zone,attachment:{face,u0:Math.sqrt(u0+.12*(u1-u0)),u1:Math.sqrt(u1-.12*(u1-u0))}};
 });
 return {version:M6_MICRO_VERSION,morphology,zones,selectable:false,evidence:false};
}
function point(f,u,v){const [a,b,c]=f.vertices;return a.clone().multiplyScalar(1-u).addScaledVector(b,u*(1-v)).addScaledVector(c,u*v);}
function geometryData(plan,phase=1,transform=null){
 const pts=[],rgb=[],patches=[];
 const samples=sampleM6MicroMorphology(plan.morphology,phase),matrix=new THREE.Matrix4();
 let vertices=0;
 function quad(face,u0,u1,v0,v1,col){
  if(!(u1>u0&&v1>v0))return;
  face.mesh?.getMatrixAt?.(face.instance,matrix);if(!face.mesh)matrix.identity();
  const a=point(face,u0,C(v0,.015,.985)),b=point(face,u1,C(v0,.015,.985)),c=point(face,u1,C(v1,.015,.985)),d=point(face,u0,C(v1,.015,.985));
  const vv=[a,b,c,a,c,d].map(v=>{const x=v.clone().applyMatrix4(matrix);if(face.mesh?.matrixWorld)x.applyMatrix4(face.mesh.matrixWorld);if(transform)x.applyMatrix4(transform);return x;});
  const color=new THREE.Color().setHSL(col.h,col.s,col.l,THREE.SRGBColorSpace);
  for(const v of vv){pts.push(v.x,v.y,v.z);rgb.push(color.r,color.g,color.b);}vertices+=6;
  patches.push({vertices:vv.slice(0,4).map((_,i)=>i===3?vv[5]:vv[i]),color:'#'+color.getHexString()});
 }
 for(const item of plan.zones){
  const {zone,attachment:at}=item,obs=samples[zone.i];
  if(!at||zone.state==='unavailable'||zone.state==='silence'||(!obs.texture&&!obs.thickness.length&&!obs.motion))continue;
  const {face,u0,u1}=at,du=u1-u0,shift=obs.motion?.shift??0;
  const base=obs.texture?{h:obs.texture.h,s:obs.texture.s,l:obs.texture.l}:{h:0,s:0,l:.70};
  // Level is solely temporary lightness. No alteration to topology, thickness,
  // count or Motion. An unavailable Level keeps lightness unchanged.
  const L=obs.level===null?0:.14*(obs.level.brightness-.5);
  const n=zone.shape?.bins.length??0;
  for(let j=0;j<obs.thickness.length;j++){
   const t=obs.thickness[j];if(!(t>0))continue;
   const ua=u0+du*j/n,ub=u0+du*(j+.83)/n;
   const width=.26*t;
   quad(face,ua,ub,.5+shift-width,.5+shift+width,{...base,l:C(base.l+L-.12)});
  }
  if(obs.texture){
   // A localized pigment stroke even when the spectrogram is flat, with up
   // to four measured peak veins. No band-count to object-count conversion.
   quad(face,u0+du*.10,u1-du*.10,.13+shift,.20+shift,{...base,l:C(base.l+L)});
   for(const p of obs.texture.peaks){
    const center=.25+.54*p.band/31+shift,w=.016+.027*Math.sqrt(p.height);
    const ul=u0+du*.21,uh=u1-du*.18;
    quad(face,ul,uh,C(center-w,.025,.96),C(center+w,.04,.975),{h:p.h,s:base.s,l:C(base.l+L+.08)});
    // Peak-local small particle impression, same measured hue; a surface patch.
    quad(face,u0+du*.075,u0+du*.16,C(center-w,.025,.96),C(center+w,.04,.975),{h:p.h,s:base.s,l:C(base.l+L+.14)});
   }
  }
  if(obs.motion&&!obs.texture&&!obs.thickness.length&&obs.motion.tv>0){
   quad(face,u0+du*.15,u1-du*.15,.5+shift-.025,.5+shift+.025,{h:0,s:0,l:C(.70+L)});
  }
 }
 return {positions:pts,colors:rgb,patches,vertices};
}
export function buildM6MicroSurfaceGeometry(plan,{phase=1,transform=null}={}){return geometryData(plan,phase,transform);}
// Overlay only. Caller selects one actual parent object group (flat or
// sphere's flat objects after worldrium matrices applied) each frame.
export function createM6MicroSurfaceLayer(){
 const group=new THREE.Group();group.name='M6 parent micro surface ornament';group.visible=false;
 const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 // 200 measured 5ms segments + max 20*(one base + four veins/particles) +
 // motion fallback; 2400 vertices covers both scales without reallocating.
 const geo=new THREE.BufferGeometry(),position=new THREE.BufferAttribute(new Float32Array(2400*3),3),color=new THREE.BufferAttribute(new Float32Array(2400*3),3);
 position.setUsage(THREE.DynamicDrawUsage);color.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('position',position);geo.setAttribute('color',color);geo.setDrawRange(0,0);
 const mesh=new THREE.Mesh(geo,material);mesh.raycast=()=>{};mesh.frustumCulled=false;mesh.renderOrder=8;mesh.userData={selectable:false,evidence:false};group.add(mesh);
 let model=null,source=null,atlas=null,disposed=false;
 function update(m,objectGroup,{phase=1,transform=null}={}){
  if(disposed||m?.version!==M6_MICRO_VERSION||!objectGroup){group.visible=false;return false;}
  if(m!==model||objectGroup!==source){model=m;source=objectGroup;atlas=planM6MicroSurface(m,collectM6MicroFaces(objectGroup,m.parentId));}
  const data=geometryData(atlas,phase,transform);
  if(data.vertices>position.count){group.visible=false;return false;}
  position.array.set(data.positions);color.array.set(data.colors);position.needsUpdate=true;color.needsUpdate=true;geo.setDrawRange(0,data.vertices);group.visible=data.vertices>0;
  group.userData.last={parentId:m.parentId,scale:m.scale,zones:m.zoneCount,vertices:data.vertices,attachedZones:atlas.zones.filter(z=>z.attachment!==null).length};
  return group.visible;
 }
 group.userData={role:'local parent surface ornament only',selectable:false,evidence:false,update,clear(){group.visible=false;atlas=null;model=null;source=null;},dispose(){disposed=true;mesh.geometry.dispose();material.dispose();group.clear();}};
 return group;
}
// CPU uses the same measured surface recipe, projection only, no replacement
// anchor. Caller may pass a visibility function that rejects occluded patches.
export function drawM6MicroSurface2D(ctx,plan,{phase=1,transform=null,project,visibility=()=>true,faceVisibility=()=>true}={}){
 if(typeof project!=='function')return 0;
 const {patches}=geometryData(plan,phase,transform);let count=0;
 for(const p of patches){if(!faceVisibility(p.vertices)||!p.vertices.every(visibility))continue;const q=p.vertices.map(project);if(q.some(v=>!v||!finite(v.x)||!finite(v.y)))continue;
  ctx.beginPath();q.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.closePath();ctx.fillStyle=p.color;ctx.fill();count++;
 }return count;
}
