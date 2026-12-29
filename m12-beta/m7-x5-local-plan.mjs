// X5 detached local/sky structural grammar candidate A. All shape changes
// remain part plans of an existing owner. No audio, observed edges, source or
// coordinate records are produced or modified.
import * as T from './vendor/three.module.min.js';
import {shapeForSilhouette} from './m6-silhouette.mjs';
import {detailWitness,detailPeaks} from './m6-visual-affinity.mjs';
import {validateSupportedSecond,deriveMotionCovariance,MOTION_COVARIANCE_VERSION} from './m7-motion-covariance.mjs';
import {M7_SILHOUETTE_VERSION,slotSchedule,usesM7LocalReveal} from './m7-silhouette.mjs';
import {localSkyPlaced,localPigment} from './m6-sky-objects.mjs';
import {skyMosaicWitness} from './sky-mosaic.mjs';
import {paintM6Plan} from './swirl-parts.mjs';
import {completeLocalPose,posePoint,actualBounds,actualRigidVertices,localBudget,membraneMesh,membraneGeometryWitness,columnGeometryWitness,archGeometryWitness,crystalGeometryWitness,skyParticleGeometryWitness,fanGeometryWitness} from './m7-x5-local-mesh.mjs';
export const M7_X5_LOCAL_VERSION='soundrium.structure-grammar.v0a';
export const M7_X5_LOCAL_RULE_VERSION='soundrium.structure-grammar.v0a1';
export const M7_X5_LOCAL_RULES=Object.freeze({
 columnLow:.15,columnSpan:.65,fanLow:.15,fanSpan:.65,fanAngles:Object.freeze([0,-Math.PI/3,Math.PI/3,-Math.PI/6,Math.PI/6,Math.PI/12]),archLow:.65,archSpan:.25,membraneLow:.55,membraneSpan:.35,peakLow:.08,peakSpan:.42,
 columnRoots:Object.freeze([-.85,.85,-.51,.51,-.17,.17]),skySites:Object.freeze([[.60,0,.36],[-.60,0,.36],[0,.53,-.40],[0,-.53,-.40],[.35,.35,.70],[-.35,.35,.70]].map(Object.freeze))
});
const R=M7_X5_LOCAL_RULES,Y=new T.Vector3(0,1,0),C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),F=Number.isFinite;
const V=a=>new T.Vector3(...a),smooth=x=>{x=C(x);return x*x*(3-2*x)},sum=a=>a.reduce((s,x)=>s+x,0);
const validVal=(w,k)=>w?.[k]?.valid&&F(w[k].value)?w[k].value:null;
const unsupported=(reason,kind=null)=>({version:M7_X5_LOCAL_VERSION,ruleVersion:M7_X5_LOCAL_RULE_VERSION,featureVersion:MOTION_COVARIANCE_VERSION,valid:false,reason,kind,slots:null,writers:null,candidates:null});
/** Only detached witness fields here. Unsupported new structure leaves the
 * exact prior X2/W8 plan available. Sky reveal eligibility uses parent
 * support, not derived suffix-dependent particle availability. */
export function compileM7X5LocalProjection(n,r){
 if(!r?.m6||!n||n.notComparable||n.visualUnsupported||n.valid!==true||validateSupportedSecond(n).reason!==null)return unsupported('unsupported-parent');
 const d=detailWitness(n),sh=shapeForSilhouette(n);
 if(!d.detail||!sh.shape)return unsupported('missing-shape-or-detail');
 const E=C(-sum(d.detail.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(32)),v=sh.shape.relativeRms,
  dip=Math.max(0,Math.min(sum(v.slice(0,5))/5,sum(v.slice(15))/5)-sum(v.slice(5,15))/10);
 const pp=v.map(x=>x*x),t=sum(pp.map((v,i)=>v*(i+.5)/20))/sum(pp);
 if(n.zone==='sky'){
  const placed={...n,sceneIntent:{version:'soundrium.scene-intent.v0',projection:r}};
  if(!localSkyPlaced(n)||!skyMosaicWitness(placed))return unsupported('upper-placement-or-pigment-support-unavailable','sky');
  const m=deriveMotionCovariance(n),rank=m.valid&&m.cumulative.valid?m.cumulative.effectiveRank:null,corr=m.valid&&m.pair.valid?m.pair.aggregateCorrelation:null,
   dir=m.valid&&m.direction.valid?m.direction.signedPersistence:null,slots=slotSchedule('radial',rank);
  return {version:M7_X5_LOCAL_VERSION,ruleVersion:M7_X5_LOCAL_RULE_VERSION,featureVersion:MOTION_COVARIANCE_VERSION,valid:true,reason:null,kind:'sky',slots,writers:{rank,correlation:corr,direction:dir,entropy:E,extension:t,dip:null,peakTaper:null},
   candidates:{skyParticles:F(rank)&&F(corr)&&slots.completeCount>=4?1:0},diagnostics:{motionReason:m.reason??null}};
 }
 if(!['ground','horizon'].includes(n.zone)||!r.m7?.valid||r.m7.version!==M7_SILHOUETTE_VERSION)return unsupported('prior-x2-support-unavailable');
 const kind=r.m7.kind,w=r.m7.writers,rank=validVal(w,'rank'),corr=validVal(w,'correlation'),dir=validVal(w,'direction'),entropy=validVal(w,'entropy'),extension=validVal(w,'extension');
 const max=Math.max(...d.detail),pks=detailPeaks(d.detail).map(p=>({band:p.band,prominence:p.prominence,ratio:p.prominence/max,lambda:smooth((p.prominence/max-R.peakLow)/R.peakSpan)}));
 return {version:M7_X5_LOCAL_VERSION,ruleVersion:M7_X5_LOCAL_RULE_VERSION,featureVersion:MOTION_COVARIANCE_VERSION,valid:true,reason:null,kind,slots:structuredClone(r.m7.slots),
  writers:{rank,correlation:corr,direction:dir,entropy,extension,dip,peakTaper:pks},
  candidates:{column:kind==='branch'&&rank!==null&&corr!==null?smooth((corr-R.columnLow)/R.columnSpan):0,arch:kind==='shell'?smooth((dip-R.archLow)/R.archSpan):0,
   membrane:kind==='radial'&&rank!==null&&entropy!==null?smooth((entropy-R.membraneLow)/R.membraneSpan):0,fanLayout:kind==='radial'&&rank!==null&&corr!==null?smooth((corr-R.fanLow)/R.fanSpan):0,
   crystal:kind==='radial'&&rank!==null?pks.map(p=>p.lambda):[]},
  margins:{column:corr===null?null:corr-R.columnLow,arch:dip-R.archLow,membrane:entropy===null?null:entropy-R.membraneLow}};
}
export function usesM7X5LocalReveal(n,r){
 return usesM7LocalReveal(n,r)||n?.zone==='sky'&&r?.m7x5?.version===M7_X5_LOCAL_VERSION&&r.m7x5.valid===true;
}
const copyPart=p=>({...p,c:p.c.clone(),...(p.q?{q:p.q.clone()}:{})});
const scalePart=(p,a)=>({...copyPart(p),x:p.x*a,y:p.y*a,z:p.z*a,sx:p.sx*a,sy:p.sy*a,sz:p.sz*a});
const witness=(kind,m,partIds=[])=>({kind,valid:!!m.valid,reason:m.reason??null,partIds,metrics:m});
/** New shared primitive/indexed plan. Returns null only for exact old shape;
 * caller records unsupported reasons separately when a candidate is rejected. */
export function planM7X5LocalObject(n,r,abstract=false,previous,{disableFan=false}={}){
 const m=r?.m7x5;
 if(!previous||m?.version!==M7_X5_LOCAL_VERSION||!m.valid)return null;
 const s=r.scale,h=r.height,kind=m.kind,cs=m.candidates??{},writers=m.writers,slots=m.slots?.slots??[],pose=completeLocalPose(n,r);
 if(!(F(s)&&s>0&&F(h)&&h>0))return null;
 const selected=previous.parts.filter(p=>!p.mark),marks=previous.parts.filter(p=>p.mark);
 const indexedMeshes=[],parts=[],structureWitnesses=[],sites=[],newConnections=[],partIds=[];
 const color=(previous.parts[0]?.c?.clone()??new T.Color('#c5d8c6'));
 const add=(type,point,sx,sy,sz,role,id,opts={})=>{
  if(!(sx>0&&sy>0&&sz>0))return null;const [x,y,z]=point;
  const p={type,x,y,z,sx,sy,sz,c:color.clone(),role,partId:id,x5Structural:true,ownerId:n.id,...opts};parts.push(p);partIds.push(id);return p;
 };
 const segment=(a,b,width,depth,role,id,opts={})=>{
  const d=V(b).sub(V(a)),len=d.length();if(!(len>0&&width>0&&depth>0))return null;
  const m=V(a).addScaledVector(d,.5),q=new T.Quaternion().setFromUnitVectors(Y,d.normalize());
  const {type='stem',...rest}=opts;return add(type,m.toArray(),width,len,depth,role,id,{q,...rest});
 };
 const connect=(a,b)=>newConnections.push([a,b]);
 const w=r.m7?.dependent??{area:.55+.45*writers.entropy,extend:.80+.20*writers.extension};
 const bend=writers.direction??0;
 const shift=(a)=>[a[0]+.14*s*bend*C(a[1]/h)**2,a[1],a[2]];
 const centerScale=(a,x)=>a.map(v=>v*x);
 let anchorY=previous.anchorY,mode=null,transition=false;
 const reject=reason=>({...previous,localX5Fallback:{version:M7_X5_LOCAL_VERSION,ruleVersion:M7_X5_LOCAL_RULE_VERSION,mode,reason},structureWitnesses:[],indexedMeshes:[]});
 if(kind==='branch'&&cs.column>0){
  const l=cs.column;mode='column';transition=l<1;
  if(l<1)for(const p of previous.parts)parts.push(scalePart(p,1-l));
  const baseP=add('prism',[0,.03*h*l,0],.99*s*l,.06*h*l,.18*s*l,'m7x5-column-plinth','x5-column-plinth');
  for(const slot of slots){const j=slot.ordinal,a=slot.activation,rt=(R.columnRoots[j])*s,root=[rt,.05*h*Math.sqrt(a),0],top=shift([rt,root[1]+h*(.68+.12*writers.extension)*a,0]);
   const foot=add('prism',centerScale([rt,.03*h*Math.sqrt(a),0],l),.11*s*Math.sqrt(a)*l,.06*h*Math.sqrt(a)*l,.11*s*Math.sqrt(a)*l,'m7x5-column-foot','x5-column-foot-'+j,{slotOrdinal:j,slotComplete:slot.complete});
   const p=segment(centerScale(root,l),centerScale(top,l),.075*s*w.area*Math.sqrt(a)*l,.075*s*w.area*Math.sqrt(a)*l,'m7x5-column','x5-column-'+j,{slotOrdinal:j,slotComplete:slot.complete});
   if(p&&foot){connect('x5-column-plinth',foot.partId);connect(foot.partId,p.partId);if(slot.complete)sites.push(centerScale(top,l));}
  }
  anchorY=previous.anchorY*(1-l)+h*.82*l;
  if(l===1){const q=columnGeometryWitness(parts,s,h,pose);structureWitnesses.push(witness('column-row',q,partIds.slice()));if(!q.valid&&m.slots.completeCount>=3)return reject(q.reason);}
 }else if(kind==='shell'&&cs.arch>0){
  const l=cs.arch;mode='arch';transition=l<1;
  if(l<1)for(const p of previous.parts)parts.push(scalePart(p,1-l));
  const points=Array.from({length:9},(_,j)=>{const t=j*Math.PI/8;return shift([Math.cos(t)*.63*s,w.extend*h*(.30+.54*Math.sin(t)),0]);}).map(a=>centerScale(a,l));
  const width=.075*s*w.area*l,depth=.08*s*l;
  for(const j of [0,8]){const x=(j===0?.63:-.63)*s*l,foot=[x,.03*h*l,0],id=j===0?'right':'left';
   add('prism',foot,.14*s*l,.06*h*l,.14*s*l,'m7x5-arch-foot','x5-arch-foot-'+id);
   segment(foot,points[j],width,depth,'m7x5-arch-leg','x5-arch-leg-'+id);
   connect('x5-arch-foot-'+id,'x5-arch-leg-'+id);connect('x5-arch-leg-'+id,'x5-arch-joint-'+j);
  }
  for(let j=0;j<9;j++){add('gem',points[j],width,width,depth,'m7x5-arch-joint','x5-arch-joint-'+j);
   if(j<8){segment(points[j],points[j+1],width,depth,'m7x5-arch-roof','x5-arch-segment-'+j);connect('x5-arch-joint-'+j,'x5-arch-segment-'+j);connect('x5-arch-segment-'+j,'x5-arch-joint-'+(j+1));}}
  for(const slot of slots){const j=slot.ordinal,a=slot.activation,k=[2,6,3,5][j],angle=k*Math.PI/8,p=points[k],e=[p[0]+Math.cos(angle)*.14*s*a*l,p[1]+Math.sin(angle)*.14*s*a*l,0];
   if(segment(p,e,width*.72*Math.sqrt(a),depth*.72*Math.sqrt(a),'m7x5-arch-rib','x5-arch-rib-'+j,{slotOrdinal:j,slotComplete:slot.complete,type:'prism'}))connect('x5-arch-joint-'+k,'x5-arch-rib-'+j);
  }
  // Exterior upper roof sites only; no ornament may fill the opening.
  sites.push(...[2,3,4,5,6].map(j=>[points[j][0],points[j][1]+width*.9,points[j][2]]));
  anchorY=previous.anchorY*(1-l)+h*.87*w.extend*l;
  if(l===1){const q=archGeometryWitness(parts,s,h,pose);if(!q.valid)return reject(q.reason);structureWitnesses.push(witness('open-arch',q,partIds.slice()));}
 }else if(kind==='radial'&&(cs.membrane>0||cs.crystal?.some(v=>v>0))){
  mode='radial-elaboration';
  const localBySlot=new Map(previous.topology?.slotsGeometry?.map(g=>[g.ordinal,g])??[]);
  if(!localBySlot.size)return reject('missing-x2-slot-geometry');
  const crystal=cs.crystal??[],peakBySlot=j=>crystal[j]??0;
  // A1: C is still one layout writer. It interpolates the existing X2
  // layout into fixed finite sector slot directions, never changes count or
  // membership. Apply identical transform to support, rail, and tip.
  const fan=disableFan?0:(cs.membrane>0?cs.fanLayout??0:0),oldHub=selected.find(p=>p.role==='radial-hub'),root=oldHub?V([oldHub.x,oldHub.y,oldHub.z]):null,rotations=new Map();
  if(fan>0&&root)for(const [j,g] of localBySlot){
   const d=V(g.points[2]).sub(root),angle=Math.atan2(d.z,d.x),target=R.fanAngles[j],diff=Math.atan2(Math.sin(target-angle),Math.cos(target-angle))*fan;
   const q=new T.Quaternion().setFromAxisAngle(Y,-diff);rotations.set(j,q);
   localBySlot.set(j,{...g,points:g.points.map(a=>V(a).sub(root).applyQuaternion(q).add(root).toArray())});
  }
  // Only one active primary slot. New crystal fades in as its old structural
  // panel fades out. Membrane width is subordinate to the same slot occupancy.
  const radialSlotId=p=>{const x=String(p.partId??'').match(/^panel-(\d+)[ab]$|^panel-joint-(\d+)$/);return x?Number(x[1]??x[2]):null;};
  for(const p of selected){const j=radialSlotId(p),l=j===null?0:peakBySlot(j);if(l<1){
   let original=copyPart(p);if(rotations.has(j)){const turn=rotations.get(j),at=V([p.x,p.y,p.z]).sub(root).applyQuaternion(turn).add(root);original={...original,x:at.x,y:at.y,z:at.z,q:turn.clone().multiply(p.q??new T.Quaternion().setFromEuler(new T.Euler(p.rx??0,p.ry??0,p.rz??0)))};}
   const q=scalePart(original,1-l);if(j!==null&&cs.membrane>0){q.sx*=1-.35*cs.membrane;q.sz*=1-.35*cs.membrane;q.x5Structural=true;partIds.push(q.partId);}parts.push(q);}}
  // Ground/root and hub remain as exact common owner attachment.
  const hub=parts.find(p=>p.role==='radial-hub'),hubCenter=hub?[hub.x,hub.y,hub.z]:null;
  if(!hubCenter)return reject('missing-x2-root-hub');
  for(const slot of slots){
   const j=slot.ordinal,a=slot.activation,lg=peakBySlot(j),g=localBySlot.get(j),lm=(cs.membrane??0)*(1-lg);
   if(!g?.points||g.points.length!==3)continue;
   if(lm>0){
    const width=(.04+.30*w.area)*s*Math.sqrt(a)*lm,thickness=.012*s*lm*Math.sqrt(a),pts=g.points.map(v=>centerScale(v,1-lg)),mesh=membraneMesh({points:pts,activation:a,width,thickness,ownerId:n.id,key:'x5-membrane-'+j,color,slotOrdinal:j});
    if(mesh){const q=membraneGeometryWitness(mesh,s);if(q.valid){indexedMeshes.push(mesh);sites.push(g.points[2]);structureWitnesses.push(witness(q.ribbon?'ribbon':'membrane',slot.complete&&lm===1?q:{...q,valid:false,reason:'partial-structure'},[mesh.key]));}}
   }
   if(lg>0){
    const d=V(g.points[2]).sub(V(g.points[0])),len=Math.hypot(d.x,d.z);if(!(len>0))continue;
    const dir=[d.x/len,d.z/len],center=[dir[0]*.46*s,.42*h*w.extend,dir[1]*.46*s];
    const apex=.30*h*w.extend*a,rx=.14*s*w.area*Math.sqrt(a),base=hubCenter,stemEnd=[center[0],center[1]-.55*apex,center[2]];
    // Shrinking about the owner root is continuous at peak prominence
    // boundary. Stem ends inside the crystal solid, not a floating tip.
    const p=add('gem',centerScale(center,lg),rx*lg,apex*lg,rx*lg,'m7x5-crystal-solid','x5-crystal-'+j,{slotOrdinal:j,slotComplete:slot.complete&&lg===1});
    const st=segment(centerScale(base,lg),centerScale(stemEnd,lg),.065*s*Math.sqrt(a)*lg,.065*s*Math.sqrt(a)*lg,'m7x5-crystal-stem','x5-crystal-stem-'+j,{slotOrdinal:j,slotComplete:slot.complete&&lg===1});
    if(p&&st){connect('hub',st.partId);connect(st.partId,p.partId);sites.push([p.x,p.y+p.sy*.95,p.z]);}
   }
  }
  const completeCrystals=parts.filter(p=>p.role==='m7x5-crystal-solid'&&p.slotComplete).length;
  if(completeCrystals>=2){const q=crystalGeometryWitness(parts,s,h,pose);if(!q.valid)return reject(q.reason);structureWitnesses.push(witness('crystal-cluster',q,partIds.slice()));}
  const fullMembranes=indexedMeshes.filter(mesh=>slots.find(x=>x.ordinal===mesh.slotOrdinal)?.complete&&cs.membrane===1&&peakBySlot(mesh.slotOrdinal)===0);
  if(fullMembranes.length>=3){
   const q=fanGeometryWitness(parts,fullMembranes,s,pose);
   if(q.valid&&fan>0)structureWitnesses.push(witness('finite-sector-fan',q,fullMembranes.map(x=>x.key)));
   else if(fan===1&&!disableFan){
    const alt=planM7X5LocalObject(n,r,abstract,previous,{disableFan:true});
    return alt?.localX5?{...alt,localX5:{...alt.localX5,fanRejected:q.reason??'finite-sector-not-realized'}}:reject(q.reason??'finite-sector-not-realized');
   }else {const crown=fanGeometryWitness(parts,fullMembranes,s,pose,{allowCrown:true});if(!crown.valid)return reject(crown.reason);structureWitnesses.push(witness('multi-panel-crown',{...crown,connectedRoot:hubCenter.slice()},fullMembranes.map(x=>x.key)));}
  }
  if(!indexedMeshes.length&&!completeCrystals&&!partIds.length)return null;
 }else if(kind==='sky'&&cs.skyParticles===1){
  mode='sky-particles';for(const p of previous.parts)parts.push(copyPart(p));
  const c=(writers.correlation+1)/2;
  for(const slot of slots){const j=slot.ordinal,a=slot.activation,site=R.skySites[j],sign=j%2?-1:1,rad=s*(.11+.05*writers.entropy)*Math.sqrt(a);
   add('sphere',[s*(site[0]+sign*.04*(1-c)),s*site[1],s*(site[2]-sign*.04*(1-c))],rad,rad,rad,'m7x5-sky-particle','x5-sky-particle-'+j,{slotOrdinal:j,slotComplete:slot.complete,selectable:false,light:false,bloom:false});
  }
  const q=skyParticleGeometryWitness(parts,s,pose);if(!q.valid)return reject(q.reason);
  // Conservative sphere vs W8 ornament actual bounding-radius audit. Never
  // remove existing H/P/R/peak ornaments just to make new particles visible.
  const extras=parts.filter(p=>p.role==='m7x5-sky-particle');
  for(const p of extras)for(const other of previous.parts.filter(p=>p.role!=='local-sky-anchor')){
   const vv=actualRigidVertices(other);if(!vv)return reject('upper-w8-ornament-geometry-unavailable');
   const maxR=Math.max(...vv.map(v=>Math.hypot(v[0]-other.x,v[1]-other.y,v[2]-other.z)));
   if(Math.hypot(p.x-other.x,p.y-other.y,p.z-other.z)<p.sx+maxR-1e-8)return reject('upper-w8-ornament-interference');
  }
  const rad=27-(n.y-3)*1.24;
  for(const p of extras)for(const v of actualRigidVertices(p)??[]){const x=posePoint(v,pose),len=Math.hypot(.82*x[0],rad-.82*x[1],.82*x[2]);if(len<12||len>34.1)return reject('upper-sphere-ring-budget');}
  const newBounds=actualBounds(extras,[],pose);if(!localBudget(newBounds,s,h,{sky:true}))return reject('upper-local-budget');
  structureWitnesses.push(witness('sky-particle-cluster',q,partIds.slice()));
  return {...previous,parts:[...parts.slice(0,previous.parts.length),...paintM6Plan(r,{parts:parts.slice(previous.parts.length),anchorY}).parts],anchorY,indexedMeshes:[],structureWitnesses,primaryPartIds:partIds,localX5:{version:M7_X5_LOCAL_VERSION,ruleVersion:M7_X5_LOCAL_RULE_VERSION,mode,transition:false,bounds:newBounds}};
 }else return null;
 // Preserve independent surface-morphology roles on supported exterior sites.
 // Never let marks enter primitive structural predicates or arch opening.
 if(sites.length&&(mode==='radial-elaboration'||!transition)){
  const mk=marks.map(copyPart);for(let i=0;i<mk.length;i++){const p=mk[i],q=sites[i%sites.length];p.x=q[0];p.y=q[1];p.z=q[2];p.selectable=false;const b=actualBounds([p],[],pose);if(localBudget(b,s,h))parts.push(p);}
 }
 const local=actualBounds(parts,indexedMeshes,{angle:0,growthScale:1,shiftX:0}),final=actualBounds(parts,indexedMeshes,pose);
 if(!localBudget(local,s,h)||!localBudget(final,s,h)){if(kind==='radial'&&!disableFan&&cs.fanLayout>0){const alt=planM7X5LocalObject(n,r,abstract,previous,{disableFan:true});return alt?.localX5?{...alt,localX5:{...alt.localX5,fanRejected:'local-or-final-budget'}}:reject('local-or-final-budget');}return reject('local-or-final-budget');}
 // Verify opening after markers have been reattached.
 if(mode==='arch'&&!transition&&!archGeometryWitness(parts,s,h,pose).valid)return reject('exterior-ornament-occluded-opening');
 for(const p of parts)if(!p.mark&&p.partId!==undefined){p.x5Structural=true;if(!partIds.includes(p.partId))partIds.push(p.partId);}
 const activeIds=new Set(parts.filter(p=>!p.mark&&p.partId!==undefined).map(p=>p.partId));
 const liveConnections=[...(previous.topology?.connections??[]),...newConnections].filter(e=>activeIds.has(e[0])&&activeIds.has(e[1]));
 const archWitness=structureWitnesses.find(x=>x.kind==='open-arch'&&x.valid);
 const topology={...previous.topology,kind:previous.topology?.kind??kind,version:previous.topology?.version??M7_SILHOUETTE_VERSION,localStructureVersion:M7_X5_LOCAL_VERSION,newConnections,connections:liveConnections,
  ...(archWitness?{openingCount:1,aperture:{openBottom:true,center:[0,.30*h*w.extend,0],openingWidth:archWitness.metrics.openingWidth,openingHeight:archWitness.metrics.openingHeight}}:{})};
 const drawnMarks=parts.filter(p=>p.mark).length;
 const markLedger={requested:marks.length,drawn:drawnMarks,unsupported:Math.max(0,marks.length-drawnMarks)};
 return {...previous,...paintM6Plan(r,{parts,anchorY,topology}),indexedMeshes,structureWitnesses,primaryPartIds:partIds,localX5:{version:M7_X5_LOCAL_VERSION,ruleVersion:M7_X5_LOCAL_RULE_VERSION,mode,transition,bounds:local,finalBounds:final,markLedger,missingNewKind:structureWitnesses.length===0}};
}
