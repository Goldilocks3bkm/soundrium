// Presentation only. No audio synthesis, measurement, coordinates, inference or new record identities.
import {sceneRecipe as paperRecipe, bandProfile, paperForm, signedBands, allocateMarks, MARK_COLORS, FAMILY_LABEL as PAPER_LABEL, paintAt as paperPaint, stateAt as paperState} from './scene-recipe-paper.mjs';
export {bandProfile,paperForm,signedBands,allocateMarks,MARK_COLORS};
export const RECIPE_VERSION='soundrium.world-recipe.m2.2-mosaic-v1';
export const MOSAIC_VERSION='soundrium.mosaic-affinity.v1';
export const FAMILY_LABEL={...PAPER_LABEL,frostbranch:'霜枝',fernleaf:'ひらく葉',iceflower:'氷の花',lightseed:'灯の種',sunray:'光の扇',mist:'薄霧の羽'};
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const sum=a=>a.reduce((s,x)=>s+x,0);
const finite=(x,a=0,b=1)=>Number.isFinite(x)&&x>=a&&x<=b;
const keys=['forest','snow','crystal','shore'];
const arr=x=>Array.isArray(x)||ArrayBuffer.isView(x)?Array.from(x):null;
const validP=(x,n)=>x?.length===n&&x.every(v=>finite(v))&&Math.abs(sum(x)-1)<=1e-5;

// Each mass is acoustic evidence; these affinities are artistic transfer
// functions only. They do not classify recordings, infer climate or describe
// physical material, and are independent of coordinate and comparison lens.
export function mosaicAffinity(n,bands=bandProfile(n)){
 if(n.notComparable||n.valid===false||!bands)return null;
 const d=arr(n.detail),coarse=arr(n.coarse);
 // If two stored representations exist, verify their correspondence; never
 // select a convenient one from contradicted evidence.
 if(d!==null&&!validP(d,32)||coarse!==null&&!validP(coarse,8))return null;
 if(!d&&!coarse)return null;
 if(d&&coarse&&coarse.some((v,i)=>Math.abs(v-sum(d.slice(i*4,i*4+4)))>1e-5))return null;
 const p=bands.map(b=>b.mass);
 if(!validP(p,8))return null;
 const shape=n.observers?.shape,r=arr(shape?.relativeRms);
 if(!r||r.length!==20||!r.every(v=>finite(v))||Math.abs(Math.max(...r)-1)>1e-5)return null;
 if(!(Number.isFinite(n.start)&&Number.isFinite(n.end)&&Math.abs(n.end-n.start-1)<1e-6))return null;
 if(!n.numericOnly&&(!finite(shape?.supportSeconds,1,1)||shape.windowCount!==20||!finite(shape.windowSeconds,.05,.05)))return null;
 const power=r.map(x=>x*x),total=sum(power),tc=sum(power.map((x,i)=>x*(i+.5)/20))/total;
 const ts=Math.sqrt(sum(power.map((x,i)=>x*((i+.5)/20-tc)**2))/total);
 const contrast=C(1-sum(r)/20),balance=sum(r.slice(10))/10-sum(r.slice(0,10))/10;
 // Derived from valid relative envelope, including numeric-demo rows whose
 // stored draft summaries need not match measured observer arithmetic.
 // Recorded rows must match their observer. Never silently mask inconsistency.
 if(!n.numericOnly&&(!finite(shape.peakRms,Number.MIN_VALUE,Infinity)||
   ![ [shape.temporalCentroid,tc],[shape.temporalSpread,ts],[shape.contrast,contrast],[shape.earlyLate,balance] ].every(([a,b])=>Number.isFinite(a)&&Math.abs(a-b)<1e-5)))return null;
 const low=sum(p.slice(0,3)),mid=p[3]+p[4],high=sum(p.slice(5)),peak=Math.max(...p);
 const centroid=sum(p.map((x,i)=>x*i/7)),entropy=-sum(p.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(8);
 const stationary=1-contrast,diffuse=C(entropy),focus=C((peak-.125)/.875),spread=C(ts/.29);
 // Four continuous independent affinity fields, L1-normalized after a
 // squared response to keep distinct regions visible. A zero raw affinity is
 // genuinely no contribution to that styling field, not an absent observation.
 const raw={
   forest:(low+.65*mid)*(.30+.70*stationary)*(.40+.60*spread)*(1-.35*diffuse),
   snow:(high+.32*mid)*(.15+.85*diffuse)*(.35+.65*stationary),
   crystal:(.12*low+.28*mid+high)*(.20+.80*focus)*(.28+.72*contrast),
   shore:(.72*low+.85*mid+.22*high)*(.20+.80*diffuse)*(.35+.65*contrast)*(.60+.40*Math.abs(balance))
 };
 const z=sum(keys.map(k=>raw[k]**2));if(!Number.isFinite(z)||z<=0)return null;
 const weights=Object.fromEntries(keys.map(k=>[k,raw[k]**2/z]));
 const ranked=keys.slice().sort((a,b)=>weights[b]-weights[a]||keys.indexOf(a)-keys.indexOf(b));
 return {version:MOSAIC_VERSION,weights,dominant:ranked[0],secondary:ranked[1],evidence:{bandMass:p,lowMass:low,midMass:mid,highMass:high,centroid,entropy,maxBandMass:peak,contrast,temporalCentroid:tc,temporalSpread:ts,earlyLate:balance,supportSeconds:1,numericOnly:!!n.numericOnly}};
}
export function sceneRecipe(n){
 const rec=paperRecipe(n);
 const mosaic=mosaicAffinity(n,rec.bands);
 if(!mosaic)return {...rec,version:RECIPE_VERSION,mosaic:null};
 const {weights:w,evidence:e,dominant:k}=mosaic;
 const motion=n.observers?.motion;
 const motionOK=finite(motion?.meanTV)&&((n.numericOnly&&Array.isArray(motion.trajectory)&&motion.trajectory.length>=2)||(!n.numericOnly&&motion.supportSeconds===1&&Number.isInteger(motion.validPairs)&&motion.validPairs>=2));
 const tv=motionOK?motion.meanTV:null;
 let variant=rec.family;
 // Preserve paper family diversity in mixed regions. New families are
 // constrained by measured acoustic affinity and the current display zone.
 if(k==='forest'&&w.forest>=.39){
  variant=n.zone==='sky'?(w.snow>.20?'frostbranch':rec.family):(e.highMass>.18?'fernleaf':rec.family==='tree'?'tree':'fernleaf');
 }else if(k==='snow'&&w.snow>=.39){
  variant=n.zone==='sky'?(e.contrast>.32?'lightseed':'mist'):(e.maxBandMass>.40?'frostbranch':'iceflower');
 }else if(k==='crystal'&&w.crystal>=.39){
  variant=n.zone==='sky'?(e.maxBandMass>.52?'lightseed':'sunray'):(e.contrast>.28?'lightseed':'crystal');
 }else if(k==='shore'&&w.shore>=.39){
  variant=n.zone==='sky'?(tv!==null&&tv>.12?'sunray':'mist'):(e.earlyLate>.12?'fernleaf':e.earlyLate<-.12?'shell':'rosette');
 }
 // Fine object components stay sourced from existing measurements.
 // H/P/R remains surface-only and Level remains temporary luminosity.
 mosaic.variant=variant;
 mosaic.evidence.meanTV=tv;
 mosaic.ornament={branchSpread:.24+.62*e.temporalSpread/.29,foldDirection:e.earlyLate,
  rayFocus:e.maxBandMass,petalMass:e.bandMass.slice(),motionSwing:tv===null?null:C(tv*2.5),glow:rec.level};
 const rule=variant===rec.family?rec.rule:'観測配分・'+({forest:'森',snow:'雪',crystal:'結晶',shore:'岸'}[k])+'の造形（実景の推定ではない）';
 return {...rec,version:RECIPE_VERSION,family:variant,rule,mosaic};
}
/** Local pigments are an artistic map of the effective measured-affinity
 * recipe. The underlying acoustic bands remain untouched, and Motion still
 * supplies the temporal accent (not a new measured color). */
export function paintAt(recipe,state=null,abstract=false){
 if(recipe?.m6){
  const m=recipe.m6;if(m.version!=='soundrium.visual-affinity.v0')throw new TypeError('Unsupported M6 visual affinity');
  const c=m.color,valid=['h','s','l'].every(k=>finite(c?.[k]));
  const base=valid?{h:c.h,s:c.s,l:c.l}:{h:0,s:0,l:.70};
  // Frozen W2 palette: only measured detail32 peaks can supply a static
  // accent. State (Motion, Shape, temporary Level) never writes hue/mix.
  // The strongest validated peak is selected by mass, prominence, then band.
  const peaks=valid&&base.s>0&&Array.isArray(c.peaks)?c.peaks.filter(p=>finite(p?.band,0,31)&&finite(p?.height,Number.MIN_VALUE,1)&&finite(p?.prominence,Number.MIN_VALUE,1)&&finite(p?.h)):[];
  const p=peaks.slice().sort((a,b)=>b.height-a.height||b.prominence-a.prominence||a.band-b.band)[0];
  return {base,accent:p?{h:p.h,s:base.s,l:base.l}:null,mix:p?C(.18*p.height,0,.18):0};
 }
 const original=paperPaint(recipe,state,abstract),w=recipe?.mosaic?.weights;
 if(!w||!['forest','snow','crystal','shore'].every(k=>Number.isFinite(w[k])&&w[k]>=0))return original;
 const shades={forest:[.30,.56,.53],snow:[.55,.39,.78],crystal:[.74,.65,.61],shore:[.115,.55,.68]};
 let x=.36*Math.cos(original.base.h*2*Math.PI),y=.36*Math.sin(original.base.h*2*Math.PI),s=.36*original.base.s,l=.36*original.base.l;
 for(const k of Object.keys(shades)){const q=w[k]*.64,[h,ss,ll]=shades[k];x+=q*Math.cos(h*2*Math.PI);y+=q*Math.sin(h*2*Math.PI);s+=q*ss;l+=q*ll;}
 const h=(Math.atan2(y,x)/(2*Math.PI)+1)%1,base={h,s:C(s+(abstract?.08:0)),l:C(l+(abstract?.025:0))};
 const accent=original.accent?{...original.accent,h:(base.h+original.accent.h-original.base.h+1)%1,s:C(base.s+original.accent.s-original.base.s),l:C(base.l+.05)}:null;
 return {base,accent,mix:original.mix};
}
export const stateAt=paperState;
export const CONTEXT_VERSION='soundrium.mosaic-context.v1';
// Existing observed acoustic threshold graph only, full-record scope when supplied. No new
// edge, proximity claim, location claim, or revisitation/memory evidence.
// The effective mix is a presentation value, not a new distance or observer.
export function contextualMosaic(n,world,byId,original,adjacency=null){
 const base=original.get(n.id);
 if(!base)return null;
 const domain=n.comparisonDomain??null;
 const lens=world.stats?.lens??null;
 const cal=world.stats?.domains?.find(x=>x.domain===domain)?.calibration??world.calibration;
 const threshold=cal?.threshold;
 if(!['coarse','detail'].includes(lens)||!finite(threshold)||!domain)return null;
 const neighbors=[],seen=new Set();
 for(const e of (adjacency?adjacency.get(n.id):n.neighborDistances)??[]){
  if(e.id===n.id||seen.has(e.id)||!finite(e.d,0,threshold+1e-12))continue;
  const other=byId.get(e.id),m=original.get(e.id);
  if(!other||!m||(other.comparisonDomain??null)!==domain||!!other.numericOnly!==!!n.numericOnly)continue;
  if(other.sourceHash&&other.sourceHash===n.sourceHash&&other.startFrame===n.startFrame&&other.endFrame===n.endFrame)continue;
  // Confirm symmetry in the authoritative existing graph.
  if(!adjacency&&!other.neighborDistances?.some(b=>b.id===n.id&&Math.abs(b.d-e.d)<=1e-12))continue;
  seen.add(e.id);neighbors.push({id:e.id,d:e.d,weights:m.weights});
 }
 neighbors.sort((a,b)=>a.d-b.d||(String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0));
 if(!neighbors.length)return null;
 // Bound the influence of extremely dense recordings and use at most
 // eight closest supported neighbours so a far unrelated layer cannot
 // swamp a local seed. Distance exactly zero remains eligible.
 const spans=new Set(),selected=[];
 for(const x of neighbors){
  const other=byId.get(x.id);
  const span=other.sourceHash&&Number.isInteger(other.startFrame)&&Number.isInteger(other.endFrame)?JSON.stringify([other.sourceHash,other.startFrame,other.endFrame]):null;
  if(span&&spans.has(span))continue;
  if(span)spans.add(span);
  selected.push({...x,influence:threshold===0?1:.25+.75*(1-C(x.d/threshold))});
  if(selected.length===8)break;
 }
 const total=sum(selected.map(x=>x.influence)),a=C(total/(total+1.6),0,.82);
 const contextWeights=Object.fromEntries(keys.map(k=>[k,sum(selected.map(x=>x.weights[k]*x.influence))/total]));
 const weights=Object.fromEntries(keys.map(k=>[k,(1-a)*base.weights[k]+a*contextWeights[k]]));
 const ranked=keys.slice().sort((a,b)=>weights[b]-weights[a]||keys.indexOf(a)-keys.indexOf(b));
 // The seed keeps its intrinsic anatomy and pigment; sufficiently strong
 // contextual affinity can genuinely change a whole rendered family.
 const dominant=ranked[0],changed=dominant!==base.dominant&&weights[dominant]>=.41;
 const e=base.evidence,sky=n.zone==='sky';
 const contextualFamily={forest:sky?'frostbranch':'fernleaf',snow:sky?'mist':'frostbranch',
   crystal:sky?'lightseed':'crystal',shore:sky?'sunray':'shell'}[dominant];
 return {...base,individualWeights:{...base.weights},individualDominant:base.dominant,weights,dominant,secondary:ranked[1],
  variant:changed?contextualFamily:base.variant,
  context:{version:CONTEXT_VERSION,lens,domain,scope:adjacency?'all-record-supported-threshold-neighbors':'visible-supported-threshold-neighbors',threshold,
   totalNeighbors:neighbors.length,usedNeighbors:selected.map(({id,d,influence})=>({id,d,influence})),
   weights:contextWeights,mix:a,changed,individualVariant:base.variant}};
}
export function attachRecipes(world,{allFragments=null}={}){
 const families={},affinityCounts={},weightTotals={forest:0,snow:0,crystal:0,shore:0};
 let measured=0,undefinedCount=0,contextual=0,changed=0;
 const byId=new Map(world.nodes.map(n=>[n.id,n])),original=new Map();
 let adjacency=null;
 // Full-record context requires an explicit authoritative fragment set and
 // allEdges from the existing graph compiler. Missing data yields no full
 // graph claim; callers should pass the original project fragments.
 if(Array.isArray(allFragments)&&Array.isArray(world.allEdges)){
  for(const f of allFragments){
   const id=f?.id??f?.fragmentId;if(id===undefined||id===null||byId.has(id))continue;
   byId.set(id,f);
   original.set(id,mosaicAffinity(f));
  }
  adjacency=new Map();
  const add=(a,b,d)=>{if(!adjacency.has(a))adjacency.set(a,[]);adjacency.get(a).push({id:b,d});};
  for(const e of world.allEdges){
   if(!e||e.a===e.b||!byId.has(e.a)||!byId.has(e.b)||!finite(e.d))continue;
   add(e.a,e.b,e.d);add(e.b,e.a,e.d);
  }
 }
 for(const n of world.nodes)if(!n.notComparable){
  n.recipe=sceneRecipe(n);original.set(n.id,n.recipe.mosaic);
 }
 for(const n of world.nodes){
  if(n.notComparable)continue;
  let r=n.recipe;
  const contextualized=contextualMosaic(n,world,byId,original,adjacency);
  if(contextualized){
   contextual++;if(contextualized.context.changed)changed++;
   r=n.recipe={...r,mosaic:contextualized,family:contextualized.variant,
    rule:contextualized.context.changed?r.rule+'／近傍の観測関係で意匠を変化':r.rule};
  }
  families[r.family]=(families[r.family]??0)+1;
  if(r.mosaic){
   measured++;
   affinityCounts[r.mosaic.dominant]=(affinityCounts[r.mosaic.dominant]??0)+1;
   for(const k of keys)weightTotals[k]+=r.mosaic.weights[k];
  }else undefinedCount++;
 }
 world.sceneStats={recipeVersion:RECIPE_VERSION,families,mosaic:{measured,undefined:undefinedCount,contextual,changed,affinityCounts,weightTotals}};
 return world;
}
