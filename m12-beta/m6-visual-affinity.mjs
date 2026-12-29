// W2 presentation version; does not change acoustic observers or the old recipe.
// Candidate B is fixed here for testing, not a claim of superiority in field data.
import {mosaicAffinity,sceneRecipe} from './scene-recipe-mosaic.mjs';
import {swirlProfile} from './swirl-forms.mjs';
import {silhouetteFor} from './m6-silhouette.mjs';
export const M6_APPEARANCE='soundrium.world-recipe.m6-w2-individual';
export const VISUAL_AFFINITY_VERSION='soundrium.visual-affinity.v0';
export const M6_CANDIDATE='B';
export const M6_MATERIALS=Object.freeze(['forest','snow','crystal','shore']);
export const M6_W2_RULES=Object.freeze({contextCap:.35,contextDenominator:1.6,hueStart:25,hueSpan:300,peakSpacing:3,peakHeightRatio:.25,peakProminenceRatio:.08,peakCap:4,weightMin:.7,weightMax:1.3,defaultS:.42,defaultL:.70});
const finite=Number.isFinite, sum=a=>a.reduce((s,v)=>s+v,0), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const vector=x=>Array.isArray(x)||ArrayBuffer.isView(x)?Array.from(x):null;
const prob=(v,n)=>v?.length===n&&v.every(x=>finite(x)&&x>=0&&x<=1)&&Math.abs(sum(v)-1)<=1e-5;
const normalize=w=>{const z=sum(M6_MATERIALS.map(k=>w[k]));return finite(z)&&z>0?Object.fromEntries(M6_MATERIALS.map(k=>[k,w[k]/z])):null;};
const hue=u=>(M6_W2_RULES.hueStart+M6_W2_RULES.hueSpan*u)/360;

export function detailWitness(n){
 if(!n||n.valid===false||n.notComparable)return {detail:null,u:null,reason:'texture-not-comparable'};
 const d=vector(n.detail),c=vector(n.coarse);
 if(d===null)return {detail:null,u:null,reason:'detail32-unmeasured'};
 if(!prob(d,32)||c!==null&&(!prob(c,8)||c.some((x,i)=>Math.abs(x-sum(d.slice(i*4,i*4+4)))>1e-5)))return {detail:null,u:null,reason:'detail32-invalid-or-inconsistent'};
 const p=d.map(x=>x/sum(d)),u=clamp(sum(p.map((x,i)=>x*i/31)),0,1);
 return {detail:p,u,reason:null};
}

// The original four squared normalized weights preserve the original raw
// ratios. sqrt followed by L1 is exactly raw-first-power normalization.
export function individualAffinity(n,candidate=M6_CANDIDATE){
 if(!['A','B'].includes(candidate))throw new TypeError('Unknown affinity candidate');
 const witness=detailWitness(n),m=mosaicAffinity(n);
 if(!m)return {individual:null,u:witness.u,reason:'individual-affinity-unmeasured',candidate};
 const a=normalize(Object.fromEntries(M6_MATERIALS.map(k=>[k,Math.sqrt(m.weights[k])])));
 if(!a)return {individual:null,u:witness.u,reason:'individual-affinity-unmeasured',candidate};
 const u=witness.u;if(candidate==='A'||u===null)return {individual:a,u,reason:null,candidate};
 const factor=x=>.7+.6*x;
 return {individual:normalize({forest:a.forest*factor(1-u),snow:a.snow*factor(u),crystal:a.crystal*factor(u),shore:a.shore*factor(1-Math.abs(2*u-1))}),u,reason:null,candidate};
}

// Fixed finite-domain topographic prominence. An endpoint may be a peak
// from its measured side only; an entirely flat distribution has no peak.
// A plateau contributes its midpoint once. No ID/record time enters the rule.
export function detailPeaks(p){
 if(!prob(p,32))return [];
 const max=Math.max(...p),candidates=[];
 for(let i=0;i<p.length;){
  let j=i;while(j+1<p.length&&p[j+1]===p[i])j++;
  const h=p[i],left=i>0,right=j<p.length-1;
  if((left||right)&&(!left||p[i-1]<h)&&(!right||p[j+1]<h)&&h>=M6_W2_RULES.peakHeightRatio*max){
    const basin=(start,step)=>{let bottom=h;for(let k=start;k>=0&&k<p.length;k+=step){if(p[k]>h)break;bottom=Math.min(bottom,p[k]);}return bottom;};
    const l=left?basin(i-1,-1):null,r=right?basin(j+1,1):null;
    const prominence=h-(l===null?r:r===null?l:Math.max(l,r));
    if(prominence>=M6_W2_RULES.peakProminenceRatio*max){const band=(i+j)/2;candidates.push({band,height:h,prominence,h:hue(band/31)});}
  }
  i=j+1;
 }
 candidates.sort((a,b)=>b.height-a.height||b.prominence-a.prominence||a.band-b.band);
 const chosen=[];for(const p of candidates){if(chosen.every(x=>Math.abs(x.band-p.band)>=M6_W2_RULES.peakSpacing))chosen.push(p);if(chosen.length===M6_W2_RULES.peakCap)break;}
 return chosen;
}
const PIGMENT_SL=Object.freeze({forest:Object.freeze([.52,.67]),snow:Object.freeze([.42,.75]),crystal:Object.freeze([.62,.68]),shore:Object.freeze([.47,.72])});
export function individualColor(n,affinity){
 const w=detailWitness(n);
 if(w.u===null)return {h:0,s:0,l:.7,peaks:[],reason:w.reason};
 const a=affinity?.individual;
 return {h:hue(w.u),s:a?sum(M6_MATERIALS.map(k=>a[k]*PIGMENT_SL[k][0])):M6_W2_RULES.defaultS,l:a?sum(M6_MATERIALS.map(k=>a[k]*PIGMENT_SL[k][1])):M6_W2_RULES.defaultL,
  peaks:detailPeaks(w.detail),reason:a?null:'individual-affinity-unmeasured-default-sl'};
}
export function individualLean(n){
 const shape=n?.observers?.shape,a=vector(shape?.relativeRms);
 if(!n||n.valid===false||!a||a.length!==20||a.some(x=>!finite(x)||x<0||x>1)||Math.abs(Math.max(...a)-1)>1e-5)return null;
 if(!n.numericOnly&&(shape.supportSeconds!==1||shape.windowCount!==20||shape.windowSeconds!==.05))return null;
 const e=sum(a.slice(10))/10-sum(a.slice(0,10))/10,pp=a.map(x=>x*x),t=sum(pp.map((x,i)=>x*(i+.5)/20))/sum(pp);
 if(!n.numericOnly&&(!finite(shape.earlyLate)||!finite(shape.temporalCentroid)||Math.abs(shape.earlyLate-e)>1e-5||Math.abs(shape.temporalCentroid-t)>1e-5))return null;
 return clamp(.5*e+.5*(2*t-1),-1,1);
}

const idOf=n=>n?.id??n?.fragmentId;
export function buildAffinityContext(world,allFragments,candidate=M6_CANDIDATE){
 const fragments=new Map(),adj=new Map(),cache=new Map();
 if(Array.isArray(allFragments))for(const f of allFragments){const id=idOf(f);if(id!==undefined&&id!==null)fragments.set(id,f);}
 // Prefer the compiled row for a visible member, just as attachRecipes
 // does; hidden members retain the exact raw, supported observations.
 for(const n of world?.nodes??[])if(fragments.has(idOf(n)))fragments.set(idOf(n),n);
 if(Array.isArray(world?.allEdges))for(const e of world.allEdges){if(e.a===e.b||!finite(e.d))continue;for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){if(!adj.has(a))adj.set(a,new Map());adj.get(a).set(b,e.d);}}
 return function affinityOf(n){
  const base=individualAffinity(n,candidate),usedNeighbors=[];
  if(!base.individual)return {...base,contextual:null,contextMix:0,usedNeighbors};
  // The legacy compiler's validated neighborhood lists are the only eligible
  // inputs. Recheck recorded graph, same comparison domain and source kind.
  const c=n.recipe?.mosaic?.context,domain=n.comparisonDomain;
  const seen=new Set();
  if(c&&domain&&c.domain===domain&&c.lens===world.stats?.lens&&finite(c.threshold)&&Array.isArray(c.usedNeighbors)){
   for(const e of c.usedNeighbors){
    const f=fragments.get(e.id),distance=adj.get(n.id)?.get(e.id);
    if(!f||e.id===n.id||seen.has(e.id)||f.comparisonDomain!==domain||!!f.numericOnly!==!!n.numericOnly||
       !finite(distance)||!finite(e.d)||Math.abs(distance-e.d)>1e-12||distance>c.threshold+1e-12||!finite(e.influence)||e.influence<=0||e.influence>1)continue;
    seen.add(e.id);
    if(!cache.has(e.id))cache.set(e.id,individualAffinity(f,candidate));
    const a=cache.get(e.id).individual;if(a)usedNeighbors.push({...e,weights:a});
   }
  }
  const total=sum(usedNeighbors.map(x=>x.influence)),contextMix=total===0?0:Math.min(M6_W2_RULES.contextCap,total/(total+M6_W2_RULES.contextDenominator));
  const contextual=contextMix===0?{...base.individual}:normalize(Object.fromEntries(M6_MATERIALS.map(k=>[k,(1-contextMix)*base.individual[k]+contextMix*sum(usedNeighbors.map(e=>e.weights[k]*e.influence))/total])));
  return {...base,contextual,contextMix,usedNeighbors:usedNeighbors.map(({id,d,influence})=>({id,d,influence}))};
 };
}
export function compileM6Projection(n,affinity,{topology=true}={}){
 if(n.visualUnsupported||!n.recipe)return null;
 // Keep the old individual's family (and optional flower crown), not the
 // neighbor-reclassified family. The new affinity never chooses the family.
 const oldOwn=sceneRecipe(n),swirl=swirlProfile({...n,recipe:oldOwn});
 const p=structuredClone(oldOwn);
 if(swirl)p.swirlForm=structuredClone(swirl);
 // Persistent size writer is intentionally untouched in W2.
 p.scale=n.recipe.scale;p.height=n.recipe.height;
 const a=affinity.individual;
 if(a&&p.mosaic){
  const rank=M6_MATERIALS.slice().sort((x,y)=>a[y]-a[x]||M6_MATERIALS.indexOf(x)-M6_MATERIALS.indexOf(y));
  p.mosaic={...p.mosaic,weights:{...a},individualWeights:{...a},dominant:rank[0],individualDominant:rank[0],secondary:rank[1],context:null};
  if(p.swirlForm)p.swirlForm={...p.swirlForm,pigment:{...a}};
 }else{p.mosaic=null;delete p.swirlForm;}
 p.m6={version:VISUAL_AFFINITY_VERSION,affinity:structuredClone(affinity),color:individualColor(n,affinity),lean:individualLean(n),...(topology?{topology:silhouetteFor(n)}:{})};
 if(p.m6.topology?.kind!=null)delete p.swirlForm; // Crown remains in legacy appearance and n.recipe.
 return p;
}
