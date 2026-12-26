// Separate long-support map. Only validated existing macro observations.
// Does not generate, play or manipulate audio, or update the original worlds.
export const MACRO_WORLD_VERSION='soundrium.macro-world.v1';
const F=Number.isFinite,I=Number.isSafeInteger,H=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x),scales=[5,30],profiles=['conditional','energy'];
const lensKind=l=>['detail','texture-detail','texture'].includes(l)?'detail':['coarse','texture-coarse'].includes(l)?'coarse':null;
const distanceLens=(profile,lens)=>'texture-'+profile+'-'+lens;
function interval(r){return {id:r.id,sourceHash:r.sourceHash,startFrame:r.startFrame,endFrame:r.endFrame,start:r.start,end:r.end,sourceRate:r.support?.sourceRate,scaleSeconds:r.scaleSeconds,scaleMs:r.scaleSeconds*1000,memberIds:r.support?.memberIds?.slice()??[],sourceDomain:r.support?.domain??null};}
function baseSupport(r,allowNumeric){
 const s=r?.support,n=r?.scaleSeconds,rate=s?.sourceRate;
 if(!scales.includes(n)||typeof r.id!=='string'||!r.id||!I(rate)||rate<=0||!I(r.startFrame)||r.startFrame<0||
 r.startFrame%(rate*n)!==0||r.endFrame!==r.startFrame+rate*n||s.sourceHash!==r.sourceHash||s.scaleSeconds!==n||s.startFrame!==r.startFrame||s.endFrame!==r.endFrame||
 !F(r.start)||!F(r.end)||Math.abs(r.start-r.startFrame/rate)>1e-8||Math.abs(r.end-r.endFrame/rate)>1e-8||
 s.sourceMetadataMismatch!==false||s.extentKnown!==true||typeof s.domain!=='string'||!s.domain||
 !Array.isArray(s.memberIds)||s.memberIds.length!==n||new Set(s.memberIds).size!==n||
 typeof r.numericOnly!=='boolean'||s.numericOnly!==r.numericOnly)return false;
 if(r.numericOnly)return allowNumeric;
 if(!H(r.sourceHash))return false;
 return s.memberIds.every((id,j)=>id===r.sourceHash+':'+(r.startFrame+j*rate)+':'+(r.startFrame+(j+1)*rate));
}
function validateProfile(r,p,macroDistance){
 if(macroDistance(r,r,distanceLens(p,'detail'))!==0||macroDistance(r,r,distanceLens(p,'coarse'))!==0)return null;
 const o=p==='conditional'?r.texture?.conditional:r.texture?.energyWeighted;
 if(!o||typeof o.comparisonDomain!=='string'||!o.comparisonDomain||!Array.isArray(o.detail)||o.detail.length!==32||!Array.isArray(o.coarse)||o.coarse.length!==8)return null;
 return o;
}
function presentation(r,macroDistance){
 const rate=r.support.sourceRate,shape=macroDistance(r,r,'shape-envelope')===0?r.shape:null;
 const within=macroDistance(r,r,'motion-within-TV')===0?r.motion.within:null,between=macroDistance(r,r,'motion-between-H')===0?r.motion.between:null;
 return {version:MACRO_WORLD_VERSION,durationSeconds:r.scaleSeconds,sourceRange:[r.startFrame,r.endFrame],sourceRate:rate,
  level:r.level?.valid===true?{rms:r.level.rms,rmsDb:r.level.rmsDb,silence:r.level.silence===true}:null,
  shape:shape?{bins:shape.bins.map((b,i)=>({startFrame:b.startFrame,endFrame:b.endFrame,localStartSeconds:(b.startFrame-r.startFrame)/rate,localEndSeconds:(b.endFrame-r.startFrame)/rate,rms:b.rms,relativeRms:shape.relativeRms[i]})),contrast:shape.contrast,temporalCentroid:shape.temporalCentroid,temporalSpread:shape.temporalSpread}:null,
  motion:{withinTV:within?.meanTV??null,betweenH:between?.meanHellinger??null},
  interpretation:'complete long source block, RMS support in actual local seconds; not one-second animation or predicted growth'};
}
export function macroStateAt(visual,localSeconds){
 if(!visual||!F(visual.durationSeconds)||visual.durationSeconds<=0||!F(localSeconds))return null;
 const t=Math.max(0,Math.min(visual.durationSeconds,localSeconds)),bins=visual.shape?.bins??[],done=bins.filter(b=>b.localEndSeconds<=t+1e-12);
 const e=b=>b.rms*b.rms*(b.endFrame-b.startFrame),total=bins.reduce((s,b)=>s+e(b),0),sofar=done.reduce((s,b)=>s+e(b),0);
 return {elapsedSeconds:t,phase:t/visual.durationSeconds,completedBins:done.length,relativeRms:done.at(-1)?.relativeRms??null,completedEnergyFraction:total>0?sofar/total:null};
}
/** Macro ledger must come from compileMacroObservations. Only blocks with
 * verified source extent (source metadata was supplied) are eligible. Numeric
 * fixtures are explicitly opt-in and get separate domain; not source playback.
 */
export function compileMacroWorld(macroLedger,{scaleSeconds=5,profile='conditional',lens='detail',calibrationByView={},hiddenSourceHashes=[],compileLayeredWorld,macroDistance,allowNumeric=false,seed=177}={}){
 const kind=lensKind(lens);
 if(!macroLedger||!Array.isArray(macroLedger.windows)||!Array.isArray(macroLedger.unknownWindows)||!scales.includes(scaleSeconds)||!profiles.includes(profile)||!kind||typeof compileLayeredWorld!=='function'||typeof macroDistance!=='function')throw new TypeError('Macro world requires a complete ledger and independent profile');
 const hidden=new Set(hiddenSourceHashes),seen=new Set(),ledger=[],fragments=[];
 for(const r of macroLedger.windows){
  if(typeof r?.id!=='string'||!r.id||seen.has(r.id))throw new TypeError('Duplicate/missing macro observation ID');seen.add(r.id);
  const selected=r.scaleSeconds===scaleSeconds,visible=!hidden.has(r.sourceHash),supportOK=baseSupport(r,allowNumeric);
  const i=interval(r),o=supportOK&&selected?validateProfile(r,profile,macroDistance):null;
  const status=!selected?'other-scale':!supportOK?'unsupported-source':o?'located':r.level?.valid===true&&r.level.silence===true?'observed-silence':'profile-unavailable';
  ledger.push({...i,visible,selected,status,reason:status==='profile-unavailable'?(profile==='conditional'?r.texture?.conditional?.reason:r.texture?.energyWeighted?.reason)??'complete profile unavailable':status==='unsupported-source'?'verified complete source support required':null});
  if(!selected)continue;
  const visual=supportOK?presentation(r,macroDistance):null;
  // Compile only valid selected-scale observations into the corresponding
  // fixed independent profile domain. Missing observations have no coordinate.
  const domain=JSON.stringify([MACRO_WORLD_VERSION,scaleSeconds,profile,r.numericOnly?'numeric-only':'observed',o?.comparisonDomain??'undefined-profile']);
  fragments.push({...i,sourceName:r.sourceName??null,numericOnly:r.numericOnly===true,comparisonDomain:domain,measurementDomain:o?.comparisonDomain??null,
   detail:o?o.detail.slice():null,coarse:o?o.coarse.slice():null,valid:!!o,reason:o?null:status,
   rmsDb:visual?.level?.rmsDb??null,macroOnly:true,macroState:status,macroVisual:visual,macroProfile:profile});
 }
 for(const u of macroLedger.unknownWindows){if(typeof u?.id!=='string'||!u.id||seen.has(u.id))throw new TypeError('Duplicate/missing macro unknown window ID');seen.add(u.id);const s=u.support??{};
  ledger.push({id:u.id,sourceHash:s.sourceHash??null,sourceRate:s.sourceRate??null,startFrame:s.startFrame??null,endFrame:s.endFrame??null,scaleSeconds:s.scaleSeconds??null,scaleMs:(s.scaleSeconds??0)*1000,memberIds:s.memberIds?.slice()??[],visible:!hidden.has(s.sourceHash),selected:s.scaleSeconds===scaleSeconds,status:'unobserved-window',reason:u.reason??'source support incomplete'});
 }
 const viewKey=JSON.stringify([MACRO_WORLD_VERSION,scaleSeconds,profile]);
 const out=compileLayeredWorld(fragments,{lens:kind,calibrationByDomain:calibrationByView[viewKey]??{},hiddenSourceHashes,seed});
 return {version:MACRO_WORLD_VERSION,scaleSeconds,profile,world:{...out.world,stats:{...out.world.stats,
  macroWorldVersion:MACRO_WORLD_VERSION,scaleSeconds,physicalScaleMs:scaleSeconds*1000,macroProfile:profile,
  profileDefinition:profile==='conditional'?'equal time conditional nonzero 1s distributions; same nonzero mask':'1s spectral power mass weighted block; not continuous long FFT',
  located:out.world.nodes.filter(n=>n.macroState==='located').length,profileUnavailable:out.world.nodes.filter(n=>n.macroState!=='located').length,
  unobservedWindows:ledger.filter(n=>n.selected&&n.status==='unobserved-window').length,
  projection:'separate fixed macro texture PCA and provisional q15; no common metric coordinates with shorter scales'}},
  calibrationByView:{...calibrationByView,[viewKey]:out.calibrationByDomain},ledger};
}
/** Pure return to exact saved source intervals, no playback.
 * The caller passes the verified original asset registry entry and the
 * existing appendMacroToScore validator. Never selects guessed subwindows.
 */
export function resolveMacroSource(macroLedger,id,asset,{appendMacroToScore}={}){
 if(typeof appendMacroToScore!=='function')throw new TypeError('Exact source interval validator required');
 const r=macroLedger?.windows?.find(x=>x.id===id);
 if(!r||!baseSupport(r,false))return null;
 const memberIds=appendMacroToScore([],r,asset);
 return {id:r.id,sourceHash:r.sourceHash,startFrame:r.startFrame,endFrame:r.endFrame,scaleSeconds:r.scaleSeconds,memberIds,sourceRate:r.support.sourceRate,
  byteRange:[asset.analysis.layout.dataOffset+r.startFrame*asset.analysis.layout.blockAlign,asset.analysis.layout.dataOffset+r.endFrame*asset.analysis.layout.blockAlign],
  interpretation:'exact contiguous existing source span and explicit member IDs; no audio generated'};
}
