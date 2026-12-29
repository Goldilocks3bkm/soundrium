// Exact terrain-only M6 writer: old individual sceneRecipe + existing
// individualAffinity and complete global context summary. No full scene
// intent clone, no swirl/topology/structure/trajectory copies. The output
// is consumed immediately by the bounded terrain encoder, never a general
// scene/recipe export. Exact R10 terrain oracle establishes equivalence.
import {compileWorld} from '../../world-field.mjs';
import {sceneRecipe} from '../../scene-recipe-mosaic.mjs';
import {individualAffinity,M6_CANDIDATE,M6_W2_RULES,M6_MATERIALS} from '../../m6-visual-affinity.mjs';
import {SCENE_INTENT_VERSION} from '../../scene-intent.mjs';
const sum=a=>a.reduce((s,x)=>s+x,0),F=Number.isFinite,keys=M6_MATERIALS,assert=(x,m)=>{if(!x)throw Error(m)};
const normalized=w=>{const z=sum(keys.map(k=>w[k]));return F(z)&&z>0?Object.fromEntries(keys.map(k=>[k,w[k]/z])):null;};
export function terrainOwnerWriter(index,seed=177){
 const cache=new Map();
 function individual(id){if(!cache.has(id))cache.set(id,individualAffinity(index.rows[index.lookup(id)],M6_CANDIDATE));return cache.get(id);}
 return id=>{
  const i=index.lookup(id),raw=index.rows[i],d=raw.comparisonDomain??null,n=compileWorld([raw],{lens:index.lens,calibration:index.cals[d===null?'':d]?.[index.lens]??null,seed}).nodes[0];
  if(n.notComparable||n.visualUnsupported){n.sceneIntent={version:SCENE_INTENT_VERSION,projection:null};return n;}
  const r=sceneRecipe(n),base=individualAffinity(n,M6_CANDIDATE),used=[];
  if(base.individual&&r.mosaic&&d){
   const threshold=index.threshold(d);
   if(F(threshold)&&threshold>=0&&threshold<=1){
    for(const e of index.contextSummary(id).usedNeighbors){
     const j=index.lookup(e.id),f=index.rows[j];
     assert(i!==j&&f.comparisonDomain===d&&!!f.numericOnly===!!n.numericOnly&&index.hasNear(i,j)&&Math.abs(index.distance(i,j)-e.d)<=1e-12&&e.d<=threshold+1e-12&&F(e.influence)&&e.influence>0&&e.influence<=1,'terrain owner context witness mismatch');
     const a=individual(e.id).individual;if(a)used.push({...e,weights:a});
    }
   }
  }
  const total=sum(used.map(e=>e.influence)),contextMix=total===0?0:Math.min(M6_W2_RULES.contextCap,total/(total+M6_W2_RULES.contextDenominator));
  const contextual=!base.individual?null:contextMix===0?{...base.individual}:normalized(Object.fromEntries(keys.map(k=>[k,(1-contextMix)*base.individual[k]+contextMix*sum(used.map(e=>e.weights[k]*e.influence))/total])));
  n.sceneIntent={version:SCENE_INTENT_VERSION,projection:{entropy:r.entropy,spread:r.spread,micro:r.micro,mosaic:base.individual&&r.mosaic?r.mosaic:null,m6:{version:'soundrium.visual-affinity.v0',affinity:{individual:base.individual,contextual,contextMix,usedNeighbors:used.map(({id,d,influence})=>({id,d,influence}))}}}};
  return n;
 };
}
