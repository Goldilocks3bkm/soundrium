// M4.5 display-only append evidence, no original/measurement/calibration write.
import {visualFamily} from './swirl-forms.mjs';
import {paintAt as paintLegacy,RECIPE_VERSION as LEGACY} from './scene-recipe.mjs';
import {paintAt as paintRich,RECIPE_VERSION as RICH} from './scene-recipe-rich.mjs';
import {paintAt as paintPaper,RECIPE_VERSION as PAPER} from './scene-recipe-paper.mjs';
import {paintAt as paintMosaic,RECIPE_VERSION as MOSAIC} from './scene-recipe-mosaic.mjs';
export const GROWTH_WITNESS_VERSION='soundrium.growth-witness.v1';
const names=['forest','snow','crystal','shore'],morph=['H','P','R'],F=Number.isFinite,H=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const canon=x=>x===undefined?null:Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const same=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const copy=x=>x==null?null:JSON.parse(JSON.stringify(x));
const near=(a,b)=>Math.abs(a-b)<=1e-10;
const delta=(a,b)=>a==null||b==null?a!==b:!near(a,b);
const key=(a,b)=>JSON.stringify(a<b?[a,b]:[b,a]);
const valid=n=>n&&n.numericOnly===false&&n.valid===true&&!n.notComparable&&[n.x,n.y,n.z].every(F);
const cFor=(w,d)=>w?.stats?.domains?.find(x=>x.domain===d)?.calibration??(w?.calibration?.comparisonDomain===d?w.calibration:null);
const paints=new Map([[LEGACY,paintLegacy],[RICH,paintRich],[PAPER,paintPaper],[MOSAIC,paintMosaic]]);
export function witnessView({appearanceVersion,projectionVersion,style,lens,scaleMs,hiddenSources=[]}={}){
 if(![appearanceVersion,projectionVersion,style,lens].every(x=>typeof x==='string'&&x))return null;
 if(![50,250,1000].includes(scaleMs)||!Array.isArray(hiddenSources))return null;
 return {appearanceVersion,projectionVersion,style,lens,scaleMs,hiddenSources:[...hiddenSources].sort()};
}
function canonicalID(n,ms){
 return H(n.sourceHash)&&Number.isSafeInteger(n.startFrame)&&Number.isSafeInteger(n.endFrame)&&n.startFrame>=0&&n.endFrame>n.startFrame
 &&n.id===(ms===1000?n.sourceHash+':'+n.startFrame+':'+n.endFrame:n.sourceHash+':'+ms+'ms:'+n.startFrame+':'+n.endFrame);
}
function graph(w){
 const g=new Map();for(const e of w?.allEdges??w?.edges??[]){if(!e||e.a===e.b||!F(e.d))continue;const k=key(e.a,e.b);if(g.has(k)&&g.get(k)!==e.d)g.set(k,null);else g.set(k,e.d);}return g;
}
function weights(v){return v&&names.every(k=>F(v[k])&&v[k]>=0&&v[k]<=1)&&Math.abs(names.reduce((a,k)=>a+v[k],0)-1)<1e-6?Object.fromEntries(names.map(k=>[k,v[k]])):null;}
function context(n,g,c){
 const v=n.recipe?.mosaic?.context;
 if(!v)return null;
 if(v.domain!==n.comparisonDomain||!F(v.threshold)||!F(c?.threshold)||!near(v.threshold,c.threshold)||!Array.isArray(v.usedNeighbors))return {valid:false,reason:'context evidence unavailable'};
 const ids=new Set(),used=[];
 for(const e of v.usedNeighbors){const d=g.get(key(n.id,e.id));if(typeof e.id!=='string'||e.id===n.id||ids.has(e.id)||!F(d)||!F(e.d)||!near(d,e.d)||d>v.threshold+1e-12||!F(e.influence)||e.influence<0)return {valid:false,reason:'context neighbour is not a confirmed edge'};ids.add(e.id);used.push({id:e.id,d:e.d,influence:e.influence});}
 return {valid:true,version:v.version,scope:v.scope,threshold:v.threshold,mix:F(v.mix)?v.mix:null,used,weights:weights(v.weights)};
}
function staticPaint(n,style){
 const p=paints.get(n.recipe?.version);
 if(!p||!n.recipe?.texture)return null;
 const c=p(n.recipe,null,style==='abstract')?.base;
 return c&&['h','s','l'].every(k=>F(c[k])&&c[k]>=0&&c[k]<=1)?{h:c.h,s:c.s,l:c.l}:null;
}
function state(n,g,c,style){
 const r=n.recipe??{},a=r.micro,m=n.observers?.morphology;
 const hpr=a&&m&&morph.every(k=>F(a[k])&&F(m[k])&&near(a[k],m[k]))&&Math.abs(morph.reduce((s,k)=>s+a[k],0)-1)<1e-5?
  {shares:{H:a.H,P:a.P,R:a.R},marks:Array.isArray(r.microCounts)&&r.microCounts.length===3&&r.microCounts.every(x=>Number.isInteger(x)&&x>=0)?r.microCounts.slice():null,observerVersion:m.version??null}:null;
 const swirl=r.swirlForm?{version:r.swirlForm.version,shape:r.swirlForm.shape,softness:r.swirlForm.softness,
  tiers:r.swirlForm.layers?.map(q=>[q.width,q.height,q.tilt,q.hueMix])??null}:null;
 return {position:[n.x,n.y,n.z],zone:n.zone,family:visualFamily(r)??null,recipeVersion:r.version??null,
  scale:F(r.scale)?r.scale:null,height:F(r.height)?r.height:null,basePaint:staticPaint(n,style),weights:weights(r.mosaic?.weights),
  ownWeights:weights(r.mosaic?.individualWeights??r.mosaic?.weights),context:context(n,g,c),hpr,swirl};
}
function sameObserved(a,b,ms){
 if(a.sourceHash!==b.sourceHash||a.startFrame!==b.startFrame||a.endFrame!==b.endFrame||!canonicalID(a,ms)||!canonicalID(b,ms))return false;
 if(ms===1000&&(!Array.isArray(a.detail)||!Array.isArray(a.coarse)||!Array.isArray(b.detail)||!Array.isArray(b.coarse)))return false;
 return ['detail','coarse','observers','rms','rmsDb','peak','referenceOverFraction','support'].every(k=>same(a[k],b[k]));
}
function differences(a,b){
 const out=[];
 if(Math.hypot(...b.position.map((x,i)=>x-a.position[i]))>.01||a.zone!==b.zone)out.push('placement');
 if(a.family!==b.family)out.push('family');
 if(delta(a.scale,b.scale)||delta(a.height,b.height)||!same(a.swirl,b.swirl))out.push('shape');
 if(a.basePaint&&b.basePaint&&['h','s','l'].some(k=>{const d=Math.abs(a.basePaint[k]-b.basePaint[k]);return (k==='h'?Math.min(d,1-d):d)>1e-6;}))out.push('pigment');
 if(a.weights&&b.weights&&names.some(k=>Math.abs(a.weights[k]-b.weights[k])>1e-6))out.push('mosaic');
 // Shares are pinned to the old observation; detect *only* a display mark allocation
 // change. Family/shape change with an unchanged HPR witness is noted as relief context,
 // not a newly measured HPR. No numeric HPR changes are asserted.
 if(a.hpr&&b.hpr&&same(a.hpr.shares,b.hpr.shares)&&!same(a.hpr.marks,b.hpr.marks))out.push('relief-marks');
 return out;
}
export function inspectGrowth(oldWorld,newWorld,addedSource,view,{oldView=view}={}){
 const changed=[],unknown=[],contextOnly=[];
 if(!oldWorld||!newWorld||!view||!same(view,oldView)||oldWorld.stats?.lens!==view.lens||newWorld.stats?.lens!==view.lens)return {changed,unknown,contextOnly,comparisonStatus:'not-comparable-or-no-prior-view'};
 const prev=new Map(oldWorld.nodes.map(n=>[n.id,n])),g0=graph(oldWorld),g1=graph(newWorld);
 for(const n of newWorld.nodes){
  if(n.sourceHash===addedSource||!valid(n))continue;
  const p=prev.get(n.id);if(!valid(p))continue;
  const c0=cFor(oldWorld,p.comparisonDomain),c1=cFor(newWorld,n.comparisonDomain);
  if(p.comparisonDomain!==n.comparisonDomain||!c0||!c1||!same(c0,c1)){unknown.push({id:n.id,reason:'comparison calibration differs'});continue;}
  if(!sameObserved(p,n,view.scaleMs)||p.recipe?.version!==n.recipe?.version){unknown.push({id:n.id,reason:'original observation or recipe version differs'});continue;}
  const before=state(p,g0,c0,view.style),after=state(n,g1,c1,view.style);
  if(before.context?.valid===false||after.context?.valid===false){unknown.push({id:n.id,reason:'context edge support unavailable'});continue;}
  // Do not attribute changes to append if no actual recipe support.
  if(before.hpr&&after.hpr&&!same(before.hpr.shares,after.hpr.shares)){unknown.push({id:n.id,reason:'HPR witness inconsistent'});continue;}
  const kinds=differences(before,after),ctxChanged=!same(before.context,after.context);
  if(kinds.includes('mosaic')&&(!same(before.ownWeights,after.ownWeights)||!(before.context?.valid||after.context?.valid))){unknown.push({id:n.id,reason:'mixed recipe change without verified context'});continue;}
  const rec={id:n.id,sourceHash:n.sourceHash,startFrame:n.startFrame,endFrame:n.endFrame,addedSource,domain:n.comparisonDomain,view:copy(view),before,after,kinds,contextChanged:ctxChanged,
   interpretation:'display recipe difference under same observation and calibration; not an observed signal change'};
  if(kinds.length)changed.push(rec);else if(ctxChanged)contextOnly.push(rec);
 }
 return {changed,unknown,contextOnly,comparisonStatus:'compared-same-view'};
}
export function recordGrowth(oldWorld,newWorld,newSourceHash,previous=null,now=0,view=null){
 const added=[],unsupported=[];
 for(const n of newWorld.nodes){if(n.sourceHash!==newSourceHash)continue;if(n.valid&&!n.notComparable)added.push(n.id);else unsupported.push(n.id);}
 const r=inspectGrowth(oldWorld,newWorld,newSourceHash,view);
 const prev=previous&&same(previous.view,view)?previous:null;
 const merge=(a,b)=>[...new Set([...(a||[]),...(b||[])])];
 const newAdded=merge(prev?.added,added),allAdded=new Set(newAdded);
 // latest committed addition witness per ID, never make a synthetic before/after
 const map=new Map((prev?.witnesses??[]).map(w=>[w.id,w]));
 for(const w of r.changed)map.set(w.id,w);
 return {version:GROWTH_WITNESS_VERSION,added:newAdded,changed:merge(prev?.changed,r.changed.map(w=>w.id)).filter(id=>!allAdded.has(id)),
  unsupported:merge(prev?.unsupported,unsupported),sources:merge(prev?.sources,[newSourceHash]),created:now,view:copy(view),comparisonStatus:r.comparisonStatus,
  witnesses:[...map.values()],unknown:merge(prev?.unknown?.map(x=>x.id),r.unknown.map(x=>x.id)).map(id=>r.unknown.find(x=>x.id===id)??prev.unknown.find(x=>x.id===id)),
  contextOnlyCount:(prev?.contextOnlyCount??0)+r.contextOnly.length};
}
