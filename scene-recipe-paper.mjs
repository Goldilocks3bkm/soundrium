// Observation to visual recipe: distinct writers per property. No synthesized audio, no source inference.
const C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
export const RECIPE_VERSION='soundrium.world-recipe.m1.6-paper-sea';
export const FAMILY_LABEL={swirl:'一巻き花',bell:'釣鐘花',reed:'風の穂',tree:'枝葉の樹',shelf:'茸の棚',crystal:'鉱石花',cloud:'綿雲',ribbon:'流れ雲',star:'星の結晶',rain:'光の粒',veil:'薄い光幕',foldleaf:'折り葉の扇',shell:'重ね貝の花',spire:'硝子の塔',geode:'空洞の鉱花',rosette:'紙の蓮',fern:'羽根の林',kite:'空の折り紙',lantern:'吊り灯籠',crescent:'薄月の環',lattice:'透かし星籠'};
const safe=(v,d)=>Number.isFinite(v)?v:d;
// Canonical eight-band contour: derived from the already archived distribution.
// No observation means no measured ornament. Fixed eight parts are bands, not source counts.
function vector(v){return (Array.isArray(v)||ArrayBuffer.isView(v))?Array.from(v):null}
export function bandProfile(n){
 const detail=vector(n.detail),coarse=vector(n.coarse);
 let p=(detail?.length===32&&detail.every(v=>Number.isFinite(v)&&v>=0))?Array.from({length:8},(_,i)=>detail.slice(i*4,i*4+4).reduce((a,b)=>a+b,0)):coarse;
 if(p?.length!==8||p.some(v=>!Number.isFinite(v)||v<0))return null;
 const sum=p.reduce((a,b)=>a+b,0);if(!Number.isFinite(sum)||sum<=0||Math.abs(sum-1)>1e-5)return null;
 p=p.map(v=>v/sum);
 return p.map((mass,i)=>({band:i,mass,width:.22+.55*Math.sqrt(8*mass/(1+8*mass)),length:.35+.55*Math.sqrt(mass),relief:Math.sqrt(mass)}));
}
export function signedBands(v){
 const d=vector(v);if(!d||![8,32].includes(d.length)||d.some(x=>!Number.isFinite(x)||Math.abs(x)>1)||Math.abs(d.reduce((a,b)=>a+b,0))>1e-5)return null;
 return Array.from({length:8},(_,i)=>d.slice(i*d.length/8,(i+1)*d.length/8).reduce((a,b)=>a+b,0));
}
// New local silhouette proposals, all engineering mappings of existing valid measurements.
// H/P/R remains surface-only; no species inference, no new metric or coordinate.
export function paperForm(n,bands){
 const g=n.geometry??{},shape=n.observers?.shape,motion=n.observers?.motion;
 if(!bands||!shape||![g.spectralCentroid,g.spectralEntropy,shape.contrast,shape.temporalCentroid,shape.earlyLate,shape.temporalSpread].every(Number.isFinite))return null;
 const c=g.spectralCentroid,e=g.spectralEntropy,k=shape.contrast,tc=shape.temporalCentroid,bal=shape.earlyLate,ts=shape.temporalSpread;
 const mass=bands.map(b=>b.mass),peak=Math.max(...mass),low=mass.slice(0,3).reduce((a,b)=>a+b,0),high=mass.slice(5).reduce((a,b)=>a+b,0),mid=mass[3]+mass[4];
 const gap=low>=.25&&high>=.25&&mid<=.18;
 const motionOk=Number.isFinite(motion?.meanTV)&&Number.isFinite(motion?.netCentroidChange)&&Number.isFinite(motion?.validPairs)&&motion.validPairs>=2;
 const tv=motionOk?motion.meanTV:null,net=motionOk?motion.netCentroidChange:null;
 const candidate=(family,rule)=>({family,rule,version:'paper-form-v1',witness:{centroid:c,entropy:e,contrast:k,temporalCentroid:tc,earlyLate:bal,temporalSpread:ts,maxBandMass:peak,lowMass:low,highMass:high,midMass:mid,meanTV:tv,netCentroidChange:net}});
 if(n.zone==='sky'){
  if(gap&&k<.35)return candidate('lattice','上空・離れた低高域に各25%以上、中央18%以下、包絡対比<.35');
  if(motionOk&&tv>.115&&Math.abs(net)>.16)return candidate('kite','上空・帯域TV>.115かつ符号付き重心変化|Δ|>.16');
  if(tc>.60&&bal>.23&&k>.25)return candidate('lantern','上空・時間重心>.60、後半優勢>.23、対比>.25');
  if(motionOk&&tv<.07&&peak>.40&&c<.45&&k<.28)return candidate('crescent','上空・集中帯域>.40、低域寄り、低対比/低TV');
  return null;
 }
 if(gap&&k<.50)return candidate('geode','低高域に各25%以上、中央18%以下の比率・対比<.5');
 if(motionOk&&k>.50&&tv>.16)return candidate('fern','包絡対比>.5、帯域TV>.16');
 if(motionOk&&peak>.52&&c>=.52&&k<.35&&tv<.10)return candidate('spire','集中帯域>.52、高域寄り、低対比/低TV');
 if(bal>.22&&tc>=.55&&k<.55)return candidate('foldleaf','時間重心>=.55、後半優勢>.22、対比<.55');
 if(bal<-.22&&tc<.45&&k<.55)return candidate('shell','時間重心<.45、前半優勢、対比<.55');
 if(peak<.22&&c>.30&&c<.70&&k<.27&&ts>.22)return candidate('rosette','8帯域が分散、低対比、時間的広がり>.22');
 return null;
}
export function sceneRecipe(n){
 const tex=n.geometry||{}, centroid=C(safe(tex.spectralCentroid,.5)),entropy=C(safe(tex.spectralEntropy,.5)),spread=C(safe(tex.spectralSpread,.25)*2);
 const shape=n.observers?.shape??null,motion=n.observers?.motion??null,morph=n.observers?.morphology??null;
 const contrast=C(safe(shape?.contrast,0)),timeSpread=C(safe(shape?.temporalSpread,.29)*3),direction=safe(shape?.earlyLate,0),meanMotion=C(safe(motion?.meanTV,0));
 let family='swirl',rule='Shape未定義の基本意匠';
 // Explicit rule precedence; Texture and Shape define silhouette together. HPR never classifies the source or silhouette.
 if(n.zone==='sky'){
  if(!shape){family='cloud';rule='Shape未定義の雲'}
  else if(contrast>.44){family='rain';rule='上空・包絡対比が0.44超'}
  else if(meanMotion>.115){family='ribbon';rule='上空・帯域変化TVが0.115超'}
  else if(centroid>.55&&entropy<.83){family='star';rule='上空・高域寄りかつ帯域集中'}
  else if(entropy>.79){family='veil';rule='上空・広帯域'}
  else{family='cloud';rule='上空・持続的な音の形'}
 }else if(shape){
  if(contrast>.40&&centroid>.43){family='crystal';rule='包絡対比が大きく・重心が高い'}
  else if(contrast>.40){family='bell';rule='包絡対比が大きく・重心が低い'}
  else if(centroid<.31&&entropy<.79){family='tree';rule='低域寄り・帯域集中'}
  else if(meanMotion>.10||centroid>.67){family='reed';rule='帯域変化が大きい、または高域寄り'}
  else if(entropy>.79){family='shelf';rule='広帯域・持続した包絡'}
  else{family='swirl';rule='中域・安定した包絡'}
 }
 const scale=1.2+.95*entropy, height=scale*(1.18+.55*timeSpread+.35*Math.abs(direction));
 const bands=bandProfile(n),newForm=paperForm(n,bands);
 if(newForm){family=newForm.family;rule=newForm.rule;}
 const temporalCentroid=Number.isFinite(shape?.temporalCentroid)?C(shape.temporalCentroid):null;
 const temporalBalance=Number.isFinite(shape?.earlyLate)?C(shape.earlyLate,-1,1):null;
 const crownCenter=temporalCentroid===null?null:.72+.48*temporalCentroid;
 // H/P/R depth is a continuous display property; fixed 12-mark allocation still partitions roles.
 const shapeFields={temporalCentroid,temporalBalance,crownCenter};
 const span=Number.isFinite(n.start)&&Number.isFinite(n.end)&&n.end>n.start?n.end-n.start:null;
 const localSupportSeconds=span??(Number.isFinite(shape?.supportSeconds)&&shape.supportSeconds>0?shape.supportSeconds:1);
 const biome=centroid<.27?'stone':centroid>.67?'glass':entropy>.78?'meadow':'moss';
 // H/P/R allocation. No unsupported value replaced by a pseudo-measurement.
 const micro=morph&&[morph.H,morph.P,morph.R].every(v=>Number.isFinite(v)&&v>=0)&&Math.abs(morph.H+morph.P+morph.R-1)<1e-5?{H:C(morph.H),P:C(morph.P),R:C(morph.R)}:null;
 const microCounts=micro?allocateMarks(micro):null;
 return {version:RECIPE_VERSION,id:n.id,family,rule,biome,centroid,entropy,spread,contrast,scale,height,
  sourceKind:n.numericOnly?'hypothetical-numeric':'recorded-observation', localSupportSeconds,
  texture:{centroid,entropy,spread,baseHue:.075+.76*centroid},bands,shapeFields,formWitness:newForm?.witness??null,formRuleVersion:newForm?.version??'legacy-family-v1',ornamentVersion:'m1.5.band-profile.v1',motion:motion?{meanTV:meanMotion}:null,micro,microCounts,
  level:Number.isFinite(n.rmsDb)?C((n.rmsDb+65)/60):null,shape,motionData:motion};
}
// Same 12 marks on both renderers. Largest-remainder partition, not an
// estimate of source count: H/P/R are static morphology diagnostics.
export const MARK_COLORS={H:'#fcf3ba',P:'#bfe9ef',R:'#e9afe2'};
export function allocateMarks(micro){
 const v=[micro.H,micro.P,micro.R],sum=v.reduce((a,b)=>a+b,0);
 if(!Number.isFinite(sum)||sum<=0)return null;
 const want=v.map(q=>12*q/sum),counts=want.map(Math.floor);
 while(counts.reduce((a,b)=>a+b,0)<12){const j=want.map((q,i)=>q-counts[i]).reduce((m,q,i,arr)=>q>arr[m]?i:m,0);counts[j]++;}
 return counts;
}
// Separate visual writers: Texture owns the seed pigment; Motion owns a
// temporary accent. Shape owns local-scale opening/extension, not color.
// The returned HSL values are an editorial palette, not sound semantics.
export function paintAt(recipe,state=null,abstract=false){
 const tex=recipe.texture??{baseHue:.075+.76*recipe.centroid,entropy:recipe.entropy};
 const base={h:C(tex.baseHue),s:C((abstract?.62:.56)+.20*(1-tex.entropy)),l:C((abstract?.62:.51)+.11*tex.entropy)};
 const d=state?.centroid===null||!Number.isFinite(state?.centroid)?null:state.centroid-recipe.centroid;
 const accent=d===null?null:{h:(base.h+C(d*.67,-.20,.20)+1)%1,s:C(base.s+.10*state.spread),l:C(base.l+.05)};
 return {base,accent,mix:d===null?0:C(Math.abs(d)*2.8+state.spread*.25,0,.72)};
}
// The display time is the already captured local one-second interval.
// At a phase, use completed 50ms envelope bins and complete STFT support.
// Extension is cumulative observed relative energy, not physical botany,
// long-term revisit growth, history prediction, or synthesized sound.
export function stateAt(recipe,phase){
 const u=C(Number.isFinite(phase)?phase:0), vals=recipe.shape?.relativeRms;
 const validEnvelope=Array.isArray(vals)&&vals.length>0&&vals.every(x=>Number.isFinite(x)&&x>=0)&&vals.some(x=>x>0);
 let envelope=null,growth=null,completedBins=0;
 if(validEnvelope){
  const count=vals.length;completedBins=Math.min(count,Math.floor(u*count+1e-9));
  const power=vals.map(x=>C(x)**2),total=power.reduce((a,b)=>a+b,0);
  const observed=power.slice(0,completedBins).reduce((a,b)=>a+b,0);
  growth=total>0?C(observed/total):null;
  envelope=completedBins?C(vals[completedBins-1]):null;
 }
 const seq=recipe.motionData?.trajectory;let centroid=null,tv=null,direction=null,motionSupportEnd=null,bandDelta=null;
 if(seq?.length){
  // observeMotion timestamps are frame centers; the first center is the
  // half-window support for recorded M1. Demo timestamps remain hypothetical.
  const half=Number.isFinite(seq[0]?.t)?Math.max(0,seq[0].t):0;
  const elapsed=u*(Number.isFinite(recipe.localSupportSeconds)?recipe.localSupportSeconds:1);
  let p=null;for(const row of seq){if(!Number.isFinite(row.t)||row.t+half>elapsed+1e-8)break;p=row;}
  if(p){centroid=Number.isFinite(p.centroid)?C(p.centroid):null;tv=Number.isFinite(p.tv)?C(p.tv):null;direction=Number.isFinite(p.direction)?p.direction:null;motionSupportEnd=p.t+half;bandDelta=signedBands(p.delta);}
 }
 const open=validEnvelope?(envelope===null?.28:.28+.72*envelope):1;
 const growthScale=growth===null?1:.24+.76*Math.sqrt(growth);
 const bend=centroid===null?0:C((centroid-recipe.centroid)*2.2,-.72,.72);
 const spread=tv===null?0:C(tv*2.5);
 const glow=!Number.isFinite(recipe.level)?0:recipe.level*(validEnvelope?(envelope===null?0:.20+.8*envelope):1);
 return {open,envelope,growth,growthScale,completedBins,bend,spread,glow,direction,centroid,tv,motionSupportEnd,bandDelta,
  supported:validEnvelope||centroid!==null,sourceKind:recipe.sourceKind};
}
export function attachRecipes(world){const counts={};for(const n of world.nodes){if(n.notComparable)continue;n.recipe=sceneRecipe(n);counts[n.recipe.family]=(counts[n.recipe.family]||0)+1}world.sceneStats={recipeVersion:RECIPE_VERSION,families:counts};return world}
