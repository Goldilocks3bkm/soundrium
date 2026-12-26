// Optional M3.1 art transfer only, all nodes keep old evidence and position.
import {mosaicAffinity} from './scene-recipe-mosaic.mjs';
export const SWIRL_VERSION='soundrium.swirl-form.v1';
export const SWIRL_APPEARANCE='soundrium.world-recipe.m3.2-swirl-garden';
export const SWIRL_LABEL={'swirl-soft':'一巻き花・新意匠','layered-soft':'柔らかな層花'};
export function visualFamily(r){return r?.swirlForm?.version===SWIRL_VERSION&&['swirl','layered'].includes(r.swirlForm.shape)?r.swirlForm.shape+'-soft':r?.family;}

const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), sum=a=>a.reduce((s,v)=>s+v,0),finite=x=>Number.isFinite(x),names=['forest','snow','crystal','shore'];
export function swirlProfile(n){
 const r=n?.recipe,m=r?.mosaic,w=m?.weights;
 if(!n||!['ground','horizon'].includes(n.zone)||n.valid!==true||n.notComparable||!r||!w||!names.every(k=>finite(w[k])&&w[k]>=0&&w[k]<=1)||Math.abs(sum(names.map(k=>w[k]))-1)>1e-6)return null;
 const own=mosaicAffinity(n,r.bands);if(!own||!m.evidence||!Array.isArray(r.bands)||r.bands.length!==8)return null;
 const e=own.evidence,p=e.bandMass,rr=n.observers.shape.relativeRms;
 // Eligibility only a part of the existing flora; never recast sky or strong ice/crystal form.
 const body=e.midMass+.35*(p[2]+p[5]), gentle=1-e.contrast, softness=.58*w.forest+.82*w.shore+.28*w.snow+.05*w.crystal;
 const eligible=['swirl','bell','fernleaf','rosette','shelf','shell'].includes(r.family);
 const score=.52*body+.30*gentle+.18*softness;
 if(!eligible||w.crystal>.45||w.snow>.68||body<.21||score<.44)return null;
 const layered=e.contrast>.29||e.entropy>.87||w.shore>.36;
 const shape=layered?'layered':'swirl';
 // Four completed-window envelope averages, paired with four measured bands.
 // No additional time series, no source count. Tier and material weights independent.
 const layers=Array.from({length:4},(_,j)=>{
  const q=p[2*j]+p[2*j+1],energy=sum(rr.slice(5*j,5*j+5).map(x=>x*x))/5,asym=p[2*j+1]-p[2*j];
  const taper=1-.175*j;
  return {pair:j,mass:q,energy,width:taper*(.69+.21*Math.sqrt(q)+.10*Math.sqrt(energy)),height:.22+.09*Math.sqrt(energy)+.13*Math.sqrt(q),tilt:C(asym,-.65,.65)*.31,
  hueMix:C(.20+.57*Math.sqrt(q)+.11*j+.10*e.earlyLate)};
 });
 return {version:SWIRL_VERSION,shape,score,body,gentle,softness,layers,baseFamily:r.family,
  pigment:{...w},witness:{bandMass:p.slice(),envelope:Array.from(rr),shapeContrast:e.contrast,temporalSpread:e.temporalSpread,contextNeighborIds:m.context?.usedNeighbors?.map(x=>x.id)??[]}};
}
export function attachSwirlForms(world){
 let count=0;const families={};
 for(const n of world.nodes){const form=swirlProfile(n);if(!form){if(n.recipe?.swirlForm){const {swirlForm,...rest}=n.recipe;n.recipe=rest;}continue;}
 n.recipe={...n.recipe,swirlForm:form};count++;families[form.shape]=(families[form.shape]??0)+1;
 }
 const visualFamilies={};for(const n of world.nodes){const f=visualFamily(n.recipe);if(f)visualFamilies[f]=(visualFamilies[f]??0)+1;}
 world.sceneStats={...world.sceneStats,visualFamilies,swirlForms:{version:SWIRL_VERSION,count,families}};
 return world;
}
