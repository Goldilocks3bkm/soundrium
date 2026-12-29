// Detached research only: full detailed owner overlay from page reservoir. All-record graph coverage comes from the fixed
// ExactWorldIndex; no near-edge list / bidirectional graph is materialized.
// No official render/DB integration, new observer, or calibration change.
import {ExactWorldIndex} from '../m11-g1-graph-research/exact-index.mjs';
import {compileWorld} from '../../world-field.mjs';
import {sceneRecipe,mosaicAffinity,CONTEXT_VERSION,RECIPE_VERSION} from '../../scene-recipe-mosaic.mjs';
import {individualAffinity,compileM6Projection,M6_CANDIDATE,M6_MATERIALS,M6_W2_RULES} from '../../m6-visual-affinity.mjs';
import {attachSwirlForms} from '../../swirl-forms.mjs';
import {SCENE_INTENT_VERSION} from '../../scene-intent.mjs';
const keys=M6_MATERIALS,sum=a=>a.reduce((s,x)=>s+x,0),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const domain=n=>n.comparisonDomain??null;
function ensure(x,m){if(!x)throw Error(m);}
function validThreshold(t){return Number.isFinite(t)&&t>=0&&t<=1;}
const normalized=w=>{const z=sum(keys.map(k=>w[k]));return Number.isFinite(z)&&z>0?Object.fromEntries(keys.map(k=>[k,w[k]/z])):null;};
function contextMosaic(n,index,original){
 const base=original.get(n.id),d=domain(n),lens=index.lens;
 if(!base||!d)return null;
 const threshold=index.threshold(d);
 if(!validThreshold(threshold))return null;
 const summary=index.contextSummary(n.id);
 if(!summary.totalNeighbors)return null;
 const selected=summary.usedNeighbors.map(e=>({...e,weights:original.get(e.id)?.weights}));
 ensure(selected.length>0&&selected.length<=8&&selected.every(e=>e.weights&&Number.isFinite(e.influence)&&e.influence>0&&e.influence<=1),'invalid context summary');
 const total=sum(selected.map(x=>x.influence)),mix=clamp(total/(total+1.6),0,.82);
 const cw=Object.fromEntries(keys.map(k=>[k,sum(selected.map(x=>x.weights[k]*x.influence))/total]));
 const weights=Object.fromEntries(keys.map(k=>[k,(1-mix)*base.weights[k]+mix*cw[k]]));
 const ranked=keys.slice().sort((a,b)=>weights[b]-weights[a]||keys.indexOf(a)-keys.indexOf(b));
 const dominant=ranked[0],changed=dominant!==base.dominant&&weights[dominant]>=.41,sky=n.zone==='sky';
 const contextualFamily={forest:sky?'frostbranch':'fernleaf',snow:sky?'mist':'frostbranch',crystal:sky?'lightseed':'crystal',shore:sky?'sunray':'shell'}[dominant];
 return {...base,individualWeights:{...base.weights},individualDominant:base.dominant,weights,dominant,secondary:ranked[1],variant:changed?contextualFamily:base.variant,
  context:{version:CONTEXT_VERSION,lens,domain:d,scope:'all-record-supported-threshold-neighbors',threshold,totalNeighbors:summary.totalNeighbors,
   usedNeighbors:selected.map(({id,d,influence})=>({id,d,influence})),weights:cw,mix,changed,individualVariant:base.variant}};
}
function affinityContext(n,index,rows,cache,candidate){
 const base=individualAffinity(n,candidate),usedNeighbors=[];
 if(!base.individual)return {...base,contextual:null,contextMix:0,usedNeighbors};
 const c=n.recipe?.mosaic?.context,d=domain(n);
 if(c&&d&&c.domain===d&&c.lens===index.lens&&Number.isFinite(c.threshold)&&Array.isArray(c.usedNeighbors)){
  for(const e of c.usedNeighbors){
   const other=rows.get(e.id);
   ensure(other&&e.id!==n.id&&domain(other)===d&&!!other.numericOnly===!!n.numericOnly&&index.hasNear(index.lookup(n.id),index.lookup(e.id))&&Math.abs(index.distance(index.lookup(n.id),index.lookup(e.id))-e.d)<=1e-12&&e.d<=c.threshold+1e-12,'indexed context witness mismatch');
   if(!cache.has(e.id))cache.set(e.id,individualAffinity(other,candidate));
   const a=cache.get(e.id).individual;if(a)usedNeighbors.push({...e,weights:a});
  }
 }
 const total=sum(usedNeighbors.map(e=>e.influence)),contextMix=total===0?0:Math.min(M6_W2_RULES.contextCap,total/(total+M6_W2_RULES.contextDenominator));
 const contextual=contextMix===0?{...base.individual}:normalized(Object.fromEntries(keys.map(k=>[k,(1-contextMix)*base.individual[k]+contextMix*sum(usedNeighbors.map(e=>e.weights[k]*e.influence))/total])));
 return {...base,contextual,contextMix,usedNeighbors:usedNeighbors.map(({id,d,influence})=>({id,d,influence}))};
}
/** Read-only detached projection for selected visible rows. all-record
 * neighbors stay eligible even when the source is hidden or this view is a
 * page of a larger world. No one interprets omitted neighbor arrays as zero.
 * Exact degree is supplied; adjacency is an index query, not a JSON list.
 * Full sceneStats only when all visible rows requested. */
export function compileReservoirPageContext(index,{hiddenSourceHashes=[],selectedIds=[],detailRowsById,seed=177,candidate=M6_CANDIDATE,topology=true,m6=true}={}){
 ensure(index instanceof ExactWorldIndex,'exact fixed index required');
 ensure(Array.isArray(selectedIds)&&selectedIds.length<=128&&detailRowsById instanceof Map&&selectedIds.every(id=>detailRowsById.has(id)),'verified full detail for each selected owner required');
 const hidden=new Set(hiddenSourceHashes),selection=selectedIds===null?null:new Set(selectedIds);
 if(selection)for(const id of selection)index.lookup(id);
 const nodes=[],rows=new Map(index.rows.map(r=>[r.id,r])),original=new Map(),hiddenIndices=[];
 for(let i=0;i<index.rows.length;i++)if(hidden.has(index.rows[i].sourceHash))hiddenIndices.push(i);
 // Original weights independent of coordinates; visible base recipe later
 // replaces this with the exact oracle's individual variant/ornament.
 for(const row of index.rows)original.set(row.id,mosaicAffinity(row));
 for(let i=0;i<index.rows.length;i++){
  const raw=index.rows[i];if(hidden.has(raw.sourceHash)||selection&&!selection.has(raw.id))continue;
  const d=domain(raw),cal=index.cals[d===null?'':d]?.[index.lens]??null;
  // One-row compile invokes existing exact fixed projection and spectral
  // geometry. It creates zero pair edges, regardless of world size.
  const full=detailRowsById.get(raw.id);ensure(full&&full.id===raw.id&&full.sourceHash===raw.sourceHash&&full.startFrame===raw.startFrame&&full.endFrame===raw.endFrame&&full.comparisonDomain===raw.comparisonDomain,'full owner overlay identity');
  const n=compileWorld([structuredClone(full)],{lens:index.lens,calibration:cal,seed}).nodes[0];
  ensure(!n.notComparable===!!index.valid[i],'coordinate/graph eligibility mismatch');
  delete n.neighbors;delete n.neighborDistances;
  n.allDegree=index.degree[i];if(n.geometry){let degree=n.allDegree;for(const h of hiddenIndices)if(index.hasNear(i,h))degree--;n.geometry.degree=degree;}
  if(!n.notComparable){n.recipe=sceneRecipe(n);original.set(n.id,n.recipe.mosaic);}
  nodes.push(n);rows.set(n.id,n);
 }
 const families={},affinityCounts={},weightTotals={forest:0,snow:0,crystal:0,shore:0};
 let measured=0,undefinedCount=0,contextual=0,changed=0;
 for(const n of nodes){
  if(n.notComparable)continue;
  const c=contextMosaic(n,index,original);
  if(c){contextual++;if(c.context.changed)changed++;
   const r=n.recipe;n.recipe={...r,mosaic:c,family:c.variant,rule:c.context.changed?r.rule+'／近傍の観測関係で意匠を変化':r.rule};
  }
  const r=n.recipe;families[r.family]=(families[r.family]??0)+1;
  if(r.mosaic){measured++;affinityCounts[r.mosaic.dominant]=(affinityCounts[r.mosaic.dominant]??0)+1;for(const k of keys)weightTotals[k]+=r.mosaic.weights[k];}
  else undefinedCount++;
 }
 const world={nodes,sceneStats:{recipeVersion:RECIPE_VERSION,families,mosaic:{measured,undefined:undefinedCount,contextual,changed,affinityCounts,weightTotals}},sceneStatsScope:selection?'selected-visible-pages':'all-visible',adjacencyMaterialized:false};
 // Existing swirl compiler consumes only local recipe and shape.
 if(m6){attachSwirlForms(world);const cache=new Map(),records=nodes.map(n=>({version:SCENE_INTENT_VERSION,projection:compileM6Projection(n,affinityContext(n,index,rows,cache,candidate),{topology})}));nodes.forEach((n,i)=>n.sceneIntent=records[i]);}
 return world;
}
