// Separate 50/250ms sound world. This adapter never inserts short fragments
// into the one-second world, never synthesizes sound, never implies physical
// position or distance shared across scale. Dependencies are injected so the
// existing one-second compiler remains unmodified.
export const SHORT_WORLD_VERSION='soundrium.short-world.v1';
const scales=[50,250],finite=Number.isFinite;
const lensOf=l=>l==='detail'||l==='texture-detail'||l==='texture'?'detail':l==='coarse'||l==='texture-coarse'?'coarse':null;
const intervalOf=r=>({sourceHash:r?.sourceHash??null,startFrame:r?.startFrame??null,endFrame:r?.endFrame??null,sourceRate:r?.support?.sourceRate??r?.sourceRate??null,start:r?.start??null,end:r?.end??null});
const validRange=r=>typeof r?.id==='string'&&r.id.length>0&&typeof r.sourceHash==='string'&&r.sourceHash.length>0&&Number.isSafeInteger(r.startFrame)&&Number.isSafeInteger(r.endFrame)&&r.startFrame>=0&&r.endFrame>r.startFrame;
function shortVisual(row,compare){
 const support=row.support,rate=support?.sourceRate;
 const duration=finite(rate)&&rate>0?(row.endFrame-row.startFrame)/rate:null;
 const shapeOK=compare(row,row,'shape-envelope')===0,motionOK=compare(row,row,'motion-tv')===0;
 const level=row.level;
 // Read true level or silence even when Texture is unavailable. These values
 // never produce a location or edge on their own.
 const levelOK=level?.valid===true&&finite(level.rms)&&level.rms>=0&&
 level.support?.startFrame===row.startFrame&&level.support?.endFrame===row.endFrame&&level.support?.sourceRate===rate&&
 level.support?.sourceHash===row.sourceHash&&level.silence===(level.rms===0);
 const shape=shapeOK?{
   sourceRange:[row.startFrame,row.endFrame],durationSeconds:duration,
   bins:row.shape.bins.map((b,i)=>({startFrame:b.startFrame,endFrame:b.endFrame,
     localStartSeconds:(b.startFrame-row.startFrame)/rate,localEndSeconds:(b.endFrame-row.startFrame)/rate,
     relativeRms:row.shape.relativeRms[i],rms:b.rms})),
   temporalCentroid:row.shape.temporalCentroid,temporalSpread:row.shape.temporalSpread,
   contrast:row.shape.contrast,peakRms:row.shape.peakRms
 }:null;
 const motion=motionOK?{
   supportSeconds:duration,meanTV:row.motion.meanTV,maxTV:row.motion.maxTV,
   netCentroidChangeHz:row.motion.netCentroidChangeHz,
   trajectory:row.motion.trajectory?.map(p=>({...p,localSeconds:p.t}))??null
 }:null;
 return {version:SHORT_WORLD_VERSION,scaleMs:row.scaleMs,durationSeconds:duration,sourceRange:[row.startFrame,row.endFrame],sourceRate:rate,
   level:levelOK?{rms:level.rms,rmsDb:level.rmsDb,silence:level.silence}:null,shape,motion,
   texture:row.texture?.valid===true?{centroidHz:row.texture.centroidHz,spectralSpreadHz:row.texture.spectralSpreadHz}:null,
   interpretation:'local source seconds and independent observed shape; no one-second presentation state'};
}
/** Optional local animation state: use actual seconds, not the one-second stateAt.
 * Bins are displayed only once their observed interval has completed. No
 * interpolation creates unmeasured values. Time can be stretched by the caller
 * for artwork, but measured timestamps stay in original source units.
 */
export function shortStateAt(visual,localSeconds){
 if(!visual||!finite(localSeconds)||!finite(visual.durationSeconds)||visual.durationSeconds<=0)return null;
 const t=Math.max(0,Math.min(visual.durationSeconds,localSeconds));
 const bins=visual.shape?.bins??[],done=bins.filter(b=>b.localEndSeconds<=t+1e-12),allEnergy=bins.reduce((s,b)=>s+b.rms**2*(b.endFrame-b.startFrame),0),energy=done.reduce((s,b)=>s+b.rms**2*(b.endFrame-b.startFrame),0);
 const trajectory=visual.motion?.trajectory??[];
 // FFT estimates available only once the full physical window is complete.
 const last=trajectory.filter(p=>p.endFrame<=visual.sourceRange?.[0]+t*visual.sourceRate+1e-9).at(-1)??null;
 return {elapsedSeconds:t,phase:t/visual.durationSeconds,completedBins:done.length,relativeRms:done.at(-1)?.relativeRms??null,
   completedEnergyFraction:allEnergy>0?energy/allEnergy:null,centroidHz:last?.centroidHz??null,tv:last?.tv??null};
}
export function compileShortWorld(rows,{scaleMs=50,lens='detail',calibrationByScale={},hiddenSourceHashes=[],compileLayeredWorld,multiscaleDistance,seed=177}={}){
 const kind=lensOf(lens);
 if(!Array.isArray(rows)||!scales.includes(scaleMs)||!kind||typeof compileLayeredWorld!=='function'||typeof multiscaleDistance!=='function')throw new TypeError('Short world requires 50/250ms rows, a texture lens and the versioned compiler/distance functions');
 const hidden=new Set(hiddenSourceHashes),seen=new Set(),fragments=[],ledger=[];
 for(const row of rows){
  if(!validRange(row))throw new TypeError('Short ledger row lacks stable source interval identity');
  if(seen.has(row.id))throw new TypeError('Duplicate short ledger ID: '+row.id);seen.add(row.id);
  const visible=!hidden.has(row.sourceHash),parentless=Array.isArray(row.parents)&&row.parents.length===0,selected=row.scaleMs===scaleMs&&parentless;
  const interval=intervalOf(row);
  if(!selected){
   // Include residual rows in inventory but never place them or compare them.
   ledger.push({id:row.id,...interval,scaleMs:row.scaleMs??null,visible,selected:false,
      status:scales.includes(row.scaleMs)?(parentless?'other-scale':'parented-observation'):(row.levelOnly===true&&row.level?.valid===true?'level-only-residual':'unobserved-residual'),reason:row.reason??null,parents:row.parents??[],level:row.levelOnly===true?row.level??null:null});
   continue;
  }
  const textureOK=multiscaleDistance(row,row,'texture-detail')===0&&multiscaleDistance(row,row,'texture-coarse')===0;
  const visual=shortVisual(row,multiscaleDistance);
  const state=textureOK?'located':visual.level?.silence===true?'observed-silence':'unavailable';
  // The imported measurement definition is already strict and is namespaced
  // again so even an errant caller cannot reuse one-second calibration.
  const domain=typeof row.texture?.domain==='string'&&row.texture.domain?JSON.stringify([SHORT_WORLD_VERSION,scaleMs,row.texture.domain]):JSON.stringify([SHORT_WORLD_VERSION,scaleMs,'undefined-texture']);
  const base={id:row.id,...interval,scaleMs,sourceName:row.sourceName??null,numericOnly:row.numericOnly===true,
    comparisonDomain:domain,measurementDomain:row.comparisonDomain??null,
    measurementId:row.id,parents:row.parents??[],shortVisual:visual,shortState:state,valid:textureOK,
    detail:textureOK?Array.from(row.texture.detail):null,coarse:textureOK?Array.from(row.texture.coarse):null,
    rmsDb:visual.level?.rmsDb??null,reason:textureOK?null:row.texture?.reason??'texture comparison undefined',
    shortOnly:true};
  fragments.push(base);
  ledger.push({id:row.id,...interval,scaleMs,visible,selected:true,status:state,reason:base.reason,parents:base.parents});
 }
 const cal=calibrationByScale?.[scaleMs]??{};
 const out=compileLayeredWorld(fragments,{lens:kind,calibrationByDomain:cal,hiddenSourceHashes,seed});
 const next={...calibrationByScale,[scaleMs]:out.calibrationByDomain};
 const world={...out.world,stats:{...out.world.stats,
  shortWorldVersion:SHORT_WORLD_VERSION,physicalScaleMs:scaleMs,oneSecondWorld:false,
  located:out.world.nodes.filter(n=>n.shortState==='located').length,
  observedSilence:out.world.nodes.filter(n=>n.shortState==='observed-silence').length,
  unavailable:out.world.nodes.filter(n=>n.shortState==='unavailable').length,
  projection:'independent fixed texture PCA for this short scale only; not one-second coordinates',
  unobservedResiduals:ledger.filter(r=>r.status==='unobserved-residual').length,levelOnlyResiduals:ledger.filter(r=>r.status==='level-only-residual').length}};
 return {version:SHORT_WORLD_VERSION,scaleMs,world,calibrationByScale:next,ledger};
}
