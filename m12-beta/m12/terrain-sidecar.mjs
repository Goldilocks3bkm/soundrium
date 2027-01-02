import {SKY_VERSION,compileSkyIntent,skySpanWitness,validSkyIntent} from './sky-intent.mjs';
// M13 independent presentation receipt. The v3 numerical packet and original
// observations are not modified by changing an appearance recipe.
import {compileTerrainIntent,TERRAIN_INTENT_VERSION} from './terrain-intent.mjs';
import {compileSpecimenIntents,SPECIMEN_VERSION,SPECIMEN_KINDS} from './specimen-intent.mjs';
import {MACRO_WORLD_VERSION} from '../macro-world.mjs';
import {compileMacroObservations,macroDistance} from '../m11-live-v4/m11-g1-structure-research/macro-observer-bounded.mjs';
import {checkAbort} from '../long-source-io.mjs';
export const TERRAIN_SIDECAR_VERSION='soundrium.m13.terrain-sidecar.v1';
export const MAX_TERRAIN_BYTES=24*1024*1024;
const hex=/^[0-9a-f]{64}$/,need=(v,m)=>{if(!v)throw Error(m)},cmp=(a,b)=>a<b?-1:a>b?1:0,keys=['grass','rock','sand','snow','ice','spring'];
const F=Number.isFinite,U=x=>F(x)&&x>=0&&x<=1;
const stable=x=>x===null||typeof x==='string'||typeof x==='boolean'?x:typeof x==='number'?(need(F(x),'non-finite terrain value'),Object.is(x,-0)?0:x):Array.isArray(x)?x.map(stable):(need(x&&typeof x==='object','unsupported terrain value'),Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])));
export const terrainBodyBytes=x=>new TextEncoder().encode(JSON.stringify(stable(x)));
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const binding=p=>p?.provisional===true?{revision:null,provisional:{originRoot:p.prefix.originRoot,root:p.prefix.root,analyzedFrames:p.prefix.analyzedFrames,previousRevision:p.previousRevision??null}}:{revision:p?.revisionHash??null,provisional:null};
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
function makeRow(n,scene,owner,s,skyWitness=null){
 const input={...n,id:owner.id,sourceHash:owner.sourceHash,notComparable:owner.comparable!==true,zone:owner.zone,position:owner.position,x:owner.position?.[0],y:owner.position?.[1],z:owner.position?.[2],comparable:owner.comparable};
 const terrain=compileTerrainIntent(input,scene,s),specimens=compileSpecimenIntents(input,scene,s);
 return {id:owner.id,sourceHash:owner.sourceHash??null,startFrame:owner.startFrame,endFrame:owner.endFrame,comparisonDomain:owner.comparisonDomain,terrain,specimens,...(owner.zone==='sky'&&owner.comparable===true?{sky:compileSkyIntent(input,scene,owner,s,skyWitness)}:{})};
}
function contextualize(rows,layer){
 // Material context uses the existing confirmed same-scale edges, no new
 // eligibility. Absent local evidence cannot become a measured value.
 const by=new Map(rows.map(r=>[r.id,r])),acc=new Map(rows.map(r=>[r.id,{total:0,valid:Object.fromEntries(keys.map(k=>[k,0])),sum:Object.fromEntries(keys.map(k=>[k,0]))}]));
 const add=(a,b,m)=>{const x=acc.get(a.id);x.total+=m;for(const k of keys){const v=b.terrain.scores[k];if(U(v)){x.valid[k]+=m;x.sum[k]+=m*v;}}};
 for(const e of [...layer.edges].sort((a,b)=>cmp(a.a,b.a)||cmp(a.b,b.b))){const a=by.get(e.a),b=by.get(e.b);if(!a||!b||a.id===b.id||a.comparisonDomain!==b.comparisonDomain||!U(e.d))continue;const m=1-e.d;add(a,b,m);add(b,a,m);}
 for(const r of rows){const a=acc.get(r.id),local=r.terrain.scores;const scores={};for(const k of keys){const v=local[k],t=a.valid[k],mix=t>0?Math.min(.35,t/(t+1.6)):0;
 // Ice and spring need local support and sufficient local eligibility;
 // nearby evidence cannot promote a weak candidate into a rare terrain.
 scores[k]=!U(v)||t===0||k==='ice'||k==='spring'?v:v*(1-mix)+mix*a.sum[k]/t;}
 r.terrain={...r.terrain,contextualScores:scores,contextMix:a.total>0?Math.min(.35,a.total/(a.total+1.6)):0};}
 return rows;
}
async function seal(packet,layers){const bind=binding(packet);need(bind.provisional||hex.test(bind.revision),'terrain revision binding');const body={version:TERRAIN_SIDECAR_VERSION,recipeVersion:TERRAIN_INTENT_VERSION,specimenVersion:SPECIMEN_VERSION,skyVersion:SKY_VERSION,worldRevision:bind.revision,provisional:bind.provisional,rawAudioIncluded:false,layers};const bytes=terrainBodyBytes(body);need(bytes.length<=MAX_TERRAIN_BYTES,'terrain presentation budget');return {version:TERRAIN_SIDECAR_VERSION,worldRevision:bind.revision,sha256:await sha(bytes),body};}
function bareOwner(owner,scene,s){return {id:owner.id,sourceHash:owner.sourceHash,notComparable:!owner.comparable,comparable:owner.comparable,zone:owner.zone,position:owner.position,coarse:null,detail:null};}
// New numeric reconstruction already holds independently verified selected
// inputs. This path avoids a second raw hash and does not mutate the packet.
export async function terrainFromResult(packet,result){
 const layers=[];for(const l of packet.layers){const source=result.layers.find(q=>q.scaleSeconds===l.scaleSeconds),by=new Map((source?.world?.nodes??[]).map(n=>[n.id,n])),scenes=new Map((l.scene?.nodes??[]).map(n=>[n.id,n]));
 const rows=l.nodes.map(o=>makeRow(by.get(o.id)??bareOwner(o,scenes.get(o.id),l.scaleSeconds),scenes.get(o.id),o,l.scaleSeconds,result.skyWitnessById?.[o.id]??null)).sort((a,b)=>cmp(a.id,b.id));layers.push({scaleSeconds:l.scaleSeconds,rows:contextualize(rows,l)});}
 return seal(packet,layers);
}
// Existing v3 without a terrain receipt: re-read verified D pages (not
// reanalyse raw PCM or remake positions/edges) and only compile pinned spans.
export async function terrainFromVerifiedPages(api,packet,{signal,onProgress}={}){
 const wanted=new Map(),compiled=new Map();for(const l of packet.layers){const sc=new Map((l.scene?.nodes??[]).map(x=>[x.id,x]));for(const owner of l.nodes){const list=wanted.get(owner.sourceHash)??[];list.push({...owner,scene:sc.get(owner.id),scale:l.scaleSeconds});wanted.set(owner.sourceHash,list);}}
 let seen=0,total=[...wanted.values()].reduce((a,b)=>a+b.length,0);
 for(const ev of packet.sourceEvidence){const target=(wanted.get(ev.sourceHash)??[]).sort((a,b)=>a.startFrame-b.startFrame||a.scale-b.scale);if(!target.length)continue;let cursor=0;
 for await(const page of api.verifiedPages(ev.sourceHash,ev.evidenceRoot,{signal})){checkAbort(signal);const from=page.startSecond*ev.rate,end=page.endSecond*ev.rate,rows=page.fragments,by=new Map(rows.map(r=>[r.id,r])),here=[];while(cursor<target.length&&target[cursor].startFrame<end){const o=target[cursor++];need(o.startFrame>=from&&o.endFrame<=end,'terrain source page boundary');here.push(o);}
 const scales=[...new Set(here.map(o=>o.scale).filter(s=>s>1))],macro=scales.length?compileMacroObservations(rows,{scales,sourceMetadataByHash:{[ev.sourceHash]:{hash:ev.sourceHash,sourceRate:ev.rate,frameCount:ev.frames}}}):null,mac=new Map((macro?.windows??[]).map(w=>[w.id,w]));
 for(const o of here){let n=by.get(o.id);if(o.scale!==1){const w=mac.get(o.id),q=w?.texture?.conditional;if(w&&q?.valid===true){n={id:o.id,sourceHash:w.sourceHash,start:w.start,end:w.end,startFrame:w.startFrame,endFrame:w.endFrame,coarse:q.coarse,detail:q.detail,macroVisual:{version:MACRO_WORLD_VERSION,durationSeconds:o.scale,sourceRange:[w.startFrame,w.endFrame],sourceRate:ev.rate,shape:macroDistance(w,w,'shape-envelope')===0?{bins:w.shape.relativeRms.map(relativeRms=>({relativeRms})),temporalCentroid:w.shape.temporalCentroid,temporalSpread:w.shape.temporalSpread,contrast:w.shape.contrast}:null,motion:{withinTV:macroDistance(w,w,'motion-within-TV')===0?w.motion.within.meanTV:null,betweenH:macroDistance(w,w,'motion-between-H')===0?w.motion.between.meanHellinger:null}},macroMotion:w.motion,macroMorphology:w.morphology,macroStructure:w.structure};}}
 if(o.comparable)need(n,'ground evidence absent from verified support');const children=[];if(o.zone==='sky')for(let f=o.startFrame;f<o.endFrame;f+=ev.rate){const child=by.get(o.sourceHash+':'+f+':'+(f+ev.rate));if(child)children.push(child);}
 const sw=o.zone==='sky'?skySpanWitness(children,{sourceHash:o.sourceHash,domain:children[0]?.comparisonDomain,rate:ev.rate,startFrame:o.startFrame,endFrame:o.endFrame,scaleSeconds:o.scale}):null;
 compiled.set(o.id,makeRow(n??bareOwner(o,o.scene,o.scale),o.scene,o,o.scale,sw));seen++;}onProgress?.({done:seen,total});}
 need(cursor===target.length,'terrain observed span missing');}
 const layers=packet.layers.map(l=>({scaleSeconds:l.scaleSeconds,rows:contextualize(l.nodes.map(o=>compiled.get(o.id)??makeRow(bareOwner(o,null,l.scaleSeconds),null,o,l.scaleSeconds)).sort((a,b)=>cmp(a.id,b.id)),l)}));checkAbort(signal);return seal(packet,layers);
}
function validTerrain(r,id,s){return r?.id===id&&r.scaleSeconds===s&&r.version===TERRAIN_INTENT_VERSION&&keys.every(k=>Object.hasOwn(r.scores??{},k)&&(r.scores[k]===null||U(r.scores[k]))&&Object.hasOwn(r.contextualScores??{},k)&&(r.contextualScores[k]===null||U(r.contextualScores[k]))&&(r.scores[k]===null)===(r.contextualScores[k]===null))&&(r.leafColor===null||Array.isArray(r.leafColor)&&r.leafColor.length===3&&r.leafColor.every(U))&&(r.roughness===null||U(r.roughness))&&U(r.contextMix)&&r.contextMix<=.35;}
export async function verifyTerrainSidecar(packet,receipt){try{if(!packet||receipt?.version!==TERRAIN_SIDECAR_VERSION||!hex.test(receipt.sha256))return false;const b=receipt.body,bind=binding(packet);if(b?.version!==TERRAIN_SIDECAR_VERSION||b.recipeVersion!==TERRAIN_INTENT_VERSION||b.specimenVersion!==SPECIMEN_VERSION||(b.skyVersion!==undefined&&b.skyVersion!==SKY_VERSION)||b.worldRevision!==bind.revision||receipt.worldRevision!==bind.revision||!equal(b.provisional,bind.provisional)||b.rawAudioIncluded!==false||!Array.isArray(b.layers)||b.layers.length!==packet.layers.length)return false;const bytes=terrainBodyBytes(b);if(bytes.length>MAX_TERRAIN_BYTES||await sha(bytes)!==receipt.sha256)return false;
 for(const l of packet.layers){const matches=b.layers.filter(q=>q.scaleSeconds===l.scaleSeconds);if(matches.length!==1)return false;const rows=matches[0].rows,owners=new Map(l.nodes.map(n=>[n.id,n]));if(!Array.isArray(rows)||rows.length!==owners.size)return false;for(const r of rows){const o=owners.get(r.id);if(!o||r.sourceHash!==(o.sourceHash??null)||r.startFrame!==o.startFrame||r.endFrame!==o.endFrame||r.comparisonDomain!==o.comparisonDomain||(b.skyVersion===SKY_VERSION&&!validSkyIntent(r.sky??null,o,l.scaleSeconds))||(b.skyVersion===undefined&&r.sky!==undefined)||!validTerrain(r.terrain,r.id,l.scaleSeconds)||!Array.isArray(r.specimens)||r.specimens.some(k=>k.ownerId!==r.id||!SPECIMEN_KINDS.includes(k.kind)||!['eligible','below-threshold','unavailable','no-anchor','sky-owner'].includes(k.status))||new Set(r.specimens.map(k=>k.kind)).size!==r.specimens.length)return false;owners.delete(r.id);}if(owners.size)return false;}return true;}catch{return false;}}
// View associates validated immutable companion data without altering the v3
// object or changing its revision hash. Same receipt may be used by CPU/GPU.
const viewReceipts=new WeakMap();
export async function registerTerrainForView(packet,receipt){if(!packet||!receipt)return false;if(!await verifyTerrainSidecar(packet,receipt))return false;viewReceipts.set(packet,receipt);return true;}
export const hasCurrentSky=receipt=>receipt?.body?.skyVersion===SKY_VERSION;
export const terrainForView=p=>p?viewReceipts.get(p)??null:null;
export const terrainViewKey=p=>terrainForView(p)?.sha256??null;
export function terrainLayerForView(p,s){const rows=terrainForView(p)?.body.layers.find(l=>l.scaleSeconds===s)?.rows;return rows?{terrainIntent:rows.map(r=>({...r.terrain,scores:r.terrain.contextualScores??r.terrain.scores})),specimenIntent:rows.flatMap(r=>r.specimens),skyIntent:rows.flatMap(r=>r.sky?[r.sky]:[])}:{};}
