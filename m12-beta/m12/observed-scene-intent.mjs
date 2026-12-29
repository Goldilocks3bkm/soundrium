// M12 renderer-neutral observed scene candidate. Rendering parameters are
// editorial transformations, not geographic, material or source predictions.
// A comparison scale owns its own geometry and contextual graph.
import {individualAffinity,individualColor} from '../m6-visual-affinity.mjs';
import {sceneRecipe} from '../scene-recipe-mosaic.mjs';
export const SCENE_VERSION='soundrium.m12.observed-scene-intent.v1';
const F=Number.isFinite,U=x=>F(x)&&x>=0&&x<=1?x:null,C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),cmp=(a,b)=>a<b?-1:a>b?1:0,sum=a=>a.reduce((s,v)=>s+v,0);
const keys=['forest','snow','crystal','shore'];
const norm=o=>{const z=sum(keys.map(k=>o[k]));return z>0?Object.fromEntries(keys.map(k=>[k,o[k]/z])):null;};
const finite=x=>F(x)?x:null;
function structure(n,s){
 const x=s===1?n.localStructure:n.macroStructure,ry=x?.rhythm,rr=x?.recurrence,p=s===1?x?.predictability:x?.prediction;
 const candidate=ry?.valid===true?ry.strongest:null;
 return {rhythm:candidate&&F(candidate.periodSeconds)&&candidate.periodSeconds>0&&U(candidate.acf)!==null?{periodSeconds:candidate.periodSeconds,acf:candidate.acf}:null,
 recurrence:rr?.valid===true&&U(rr.RR)!==null?{RR:rr.RR,DET:U(rr.DET),LAM:U(rr.LAM)}:null,
 prediction:p?.valid===true?{previousError:U(s===1?p.previousError:p.meanPreviousError),medianError:U(s===1?p.medianError:p.meanMedianError),supportCount:s===1?1:p.validSeconds}:null};
}
function local(n,s){
 const macro=s!==1,shape=macro?n.macroVisual?.shape:n.observers?.shape,motion=macro?n.macroVisual?.motion:n.observers?.motion,level=macro?n.macroVisual?.level:{rms:n.rms,rmsDb:n.rmsDb},m=macro?n.macroMorphology:n.observers?.morphology;
 const envelope=macro?shape?.bins?.map(b=>b.relativeRms):shape?.relativeRms;
 const bins=Array.isArray(envelope)&&envelope.length===s*20&&envelope.every(v=>U(v)!==null)?[...envelope]:null;
 const centroid=U(shape?.temporalCentroid),spread=U(shape?.temporalSpread),contrast=U(shape?.contrast);
 const shapeEvidence=bins&&centroid!==null&&spread!==null&&contrast!==null?{bins,centroid,spread,contrast,binSeconds:.05}:null;
 const morphology=m&&(!macro||m.valid===true)&&[m.H,m.P,m.R].every(v=>U(v)!==null)&&Math.abs(m.H+m.P+m.R-1)<1e-5?{H:m.H,P:m.P,R:m.R,complete:macro?m.complete===true:true}:null;
 return {level:F(level?.rms)&&level.rms>=0?{rms:level.rms,rmsDb:finite(level.rmsDb)}:null,shape:shapeEvidence,
 motion:{withinTV:U(macro?motion?.withinTV:motion?.meanTV),betweenH:macro?U(motion?.betweenH):null},
 morphology,structure:structure(n,s),stereo:null};
}
function macroAffinity(n,e){
 const p=n.coarse,d=n.detail,g=n.geometry,sh=e.shape;
 if(!sh||!(p?.length===8&&d?.length===32)||!p.every(x=>U(x)!==null)||!d.every(x=>U(x)!==null)||Math.abs(sum(p)-1)>1e-5||Math.abs(sum(d)-1)>1e-5||p.some((x,i)=>Math.abs(x-sum(d.slice(i*4,i*4+4)))>1e-5))return null;
 const low=sum(p.slice(0,3)),mid=p[3]+p[4],high=sum(p.slice(5)),focus=C((Math.max(...p)-.125)/.875),u=sum(d.map((x,i)=>x*i/31)),diffuse=C(-sum(p.filter(x=>x>0).map(x=>x*Math.log(x)))/Math.log(8)),stationary=1-sh.contrast,spread=C(sh.spread/.29),factor=x=>.7+.6*x;
 const a=sh.bins,k=Math.floor(a.length/2),balance=sum(a.slice(a.length-k))/k-sum(a.slice(0,k))/k; 
 // Macro envelope retains actual 50ms RMS supports over 5/30s.
 // Same artistic pigment family, separately versioned transfer function.
 return norm({forest:(low+.65*mid)*(.30+.70*stationary)*(.40+.60*spread)*(1-.35*diffuse)*factor(1-u),snow:(high+.32*mid)*(.15+.85*diffuse)*(.35+.65*stationary)*factor(u),crystal:(.12*low+.28*mid+high)*(.20+.80*focus)*(.28+.72*sh.contrast)*factor(u),shore:(.72*low+.85*mid+.22*high)*(.20+.80*diffuse)*(.35+.65*sh.contrast)*(.60+.40*Math.abs(balance))*factor(1-Math.abs(2*u-1))});
}
function pigment(n,s,e){
 const a=s===1?individualAffinity(n).individual:macroAffinity(n,e);
 if(!a)return null;
 const c=individualColor(n,{individual:a});if(c.reason)return null;
 return {weights:a,color:{h:c.h,s:c.s,l:c.l},peaks:c.peaks};
}
export function compileObservedScene(layer){
 const s=layer.scaleSeconds,w=layer.world;if(![1,5,30].includes(s)||!Array.isArray(w?.nodes)||!Array.isArray(w.allEdges))throw Error('independent scene scale required');
 const rows=[...w.nodes].sort((a,b)=>cmp(a.id,b.id)),map=new Map();
 for(const n of rows){const evidence=local(n,s),p=n.notComparable===false?pigment(n,s,evidence):null;map.set(n.id,{n,evidence,p,count:0,total:0,weighted:[0,0,0,0]});}
 // Canonical undirected order guarantees each node sees neighbours in the
 // same ascending ID order as the former per-node adjacency sort. Thus
 // even floating-point addition order is unchanged. Sort references only
 // when needed; never allocate two new edge objects per relation.
 const first=e=>cmp(e.a,e.b)<=0?e.a:e.b,last=e=>cmp(e.a,e.b)<=0?e.b:e.a;
 const order=(a,b)=>cmp(first(a),first(b))||cmp(last(a),last(b));
 let ordered=w.allEdges;for(let i=1;i<ordered.length;i++)if(order(ordered[i-1],ordered[i])>0){ordered=ordered.slice().sort(order);break;}
 for(const edge of ordered){
  const a=map.get(edge.a),b=map.get(edge.b);if(!a||!b||a.n.id===b.n.id||a.n.comparisonDomain!==b.n.comparisonDomain||U(edge.d)===null)throw Error('invalid same-scale scene context');
  if(a.p&&b.p){const mass=1-edge.d;a.count++;b.count++;a.total+=mass;b.total+=mass;for(let i=0;i<keys.length;i++){const k=keys[i];a.weighted[i]+=b.p.weights[k]*mass;b.weighted[i]+=a.p.weights[k]*mass;}}
 }
 return {version:SCENE_VERSION,scaleSeconds:s,definition:s===1?'D observed local shape; existing pigment and family rules':'conditional D macro texture, actual 50ms envelope and 1s motion supports; separate transfer',nodes:rows.map(n=>{
  const {p,evidence:e,count,total,weighted}=map.get(n.id);if(!p||!e.shape)return {id:n.id,evidence:e,form:null,reason:'supported texture and envelope required'};
  const mix=total>0?Math.min(.35,total/(total+1.6)):0;
  const context=total>0?norm(Object.fromEntries(keys.map((k,i)=>[k,p.weights[k]*(1-mix)+mix*weighted[i]/total]))):p.weights;
 const dominant=keys.slice().sort((a,b)=>p.weights[b]-p.weights[a]||keys.indexOf(a)-keys.indexOf(b))[0];
  const old=s===1?sceneRecipe(n):null;
  const rr=e.structure.recurrence,shape=e.shape;
  // All supported traits remain independent. Missing motion/structure does
  // not become a measured zero, and only supported shape sets the base form.
  return {id:n.id,evidence:e,reason:null,form:{family:s===1?old.family:({forest:'canopy',snow:'snow-shelf',crystal:'crystal-ridge',shore:'terrace'})[dominant],
   dominant,individual:p.weights,contextual:context,contextMix:mix,contextCount:count,color:p.color,peaks:p.peaks,
   legacyLocal:s===1?{family:old.family,height:finite(old.height),scale:finite(old.scale)}:null,
   radius:.30+.75*C(shape.spread/.29),rise:.20+.95*shape.contrast,lean:2*shape.centroid-1,
   variation:e.motion.withinTV,betweenVariation:e.motion.betweenH,surface:e.morphology,
   repetitions:rr?Math.ceil(rr.RR*(s===1?12:8)):null,continuity:rr?.DET??null,shelves:rr?.LAM===null||rr?.LAM===undefined?null:Math.ceil(rr.LAM*5),
   rhythm:e.structure.rhythm,prediction:e.structure.prediction,luminosity:e.level?.rmsDb===null||!e.level?null:C((e.level.rmsDb+60)/60)}};
 })};
}
