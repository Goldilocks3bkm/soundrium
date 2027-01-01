import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTerrainIntent,TERRAIN_INTENT_VERSION,TERRAIN_MATERIALS} from '../m12-beta/m12/terrain-intent.mjs';
import {OBSERVER_VERSION} from '../m12-beta/observer-motion.mjs';
import {MACRO_WORLD_VERSION} from '../m12-beta/macro-world.mjs';
import {MACRO_VERSION} from '../m12-beta/m11-live-v4/m11-g1-structure-research/macro-observer-bounded.mjs';
const norm=p=>p.map(v=>v/p.reduce((a,b)=>a+b,0));
const shape=(bins)=>{let w=bins.map(v=>v*v),total=w.reduce((a,b)=>a+b,0),ct=w.reduce((a,b,i)=>a+b*(i+.5)/bins.length,0)/total;
 return {contrast:1-bins.reduce((a,b)=>a+b,0)/bins.length,temporalCentroid:ct,temporalSpread:Math.sqrt(w.reduce((a,b,i)=>a+b*Math.pow((i+.5)/bins.length-ct,2),0)/total)};};
const fixture=({coarse,bins=Array(20).fill(1),T=.015,H=.83,P=.05,R=.12})=>{
 coarse=norm(coarse);let detail=coarse.flatMap(x=>Array(4).fill(x/4));
 const n={id:'owner',sourceHash:'a'.repeat(64),zone:'ground',notComparable:false,start:0,end:1,startFrame:0,endFrame:24000,coarse,detail,
 observers:{shape:{version:OBSERVER_VERSION,supportSeconds:1,windowCount:20,windowSeconds:.05,peakRms:1,relativeRms:bins,...shape(bins)},
 motion:{version:OBSERVER_VERSION,supportSeconds:1,windowFrames:1536,hopFrames:384,validPairs:58,meanTV:T},
 morphology:{version:OBSERVER_VERSION,H,P,R,cells:1024,medianTimeFrames:9,medianFrequencyBins:9}}};
 const scene={id:n.id,form:{color:{h:.82,s:.63,l:.52},peaks:[]}};return {n,scene};
};
const cases={
 bass:fixture({coarse:[1,0,0,0,0,0,0,0]}),
 high:fixture({coarse:[0,0,0,0,0,0,0,1]}),
 snow:fixture({coarse:[0,0,0,0,0,1,1,1],H:.18,P:.06,R:.76}),
 sand:fixture({coarse:Array(8).fill(1),H:.12,P:.08,R:.8,T:.07}),
 rock:fixture({coarse:[1,0,0,0,0,0,0,0],bins:[1,1,.3,...Array(17).fill(.01)],T:.31,H:.05,P:.88,R:.07}),
 spring:fixture({coarse:[0,0,.12,.36,.32,.12,.08,0],T:.04}),
};
const compile=(q,s=1)=>compileTerrainIntent(q.n,q.scene,s);
test('independent absolute scores, bounded and directional, no quota or normalization',()=>{
 let o=Object.fromEntries(Object.entries(cases).map(([k,q])=>[k,compile(q)]));
 for(let x of Object.values(o)){assert.equal(x.version,TERRAIN_INTENT_VERSION);assert.equal(x.reason,null);for(let v of Object.values(x.scores))assert.ok(v>=0&&v<=1);assert.ok(x.roughness>=0&&x.roughness<=1);}
 assert.ok(o.bass.scores.grass>.75);assert.equal(o.bass.scores.spring,0);
 assert.ok(o.high.scores.ice>.20&&o.high.scores.ice<.26);assert.equal(o.high.scores.spring,0);
 assert.ok(o.snow.scores.snow>.50);assert.ok(o.snow.scores.ice<.4);
 assert.ok(o.sand.scores.sand>.75);assert.ok(o.rock.scores.rock>.75);
 assert.ok(o.rock.scores.grass<.2);
 assert.ok(o.spring.scores.spring>.35);
 assert.notEqual(Object.values(o.spring.scores).reduce((a,b)=>a+b,0),1);
});
test('missing vs supported zero: no false calm, no invalid texture, no sky terrain',()=>{
 let a=structuredClone(cases.bass);delete a.n.observers.motion;let x=compile(a);
 assert.equal(x.scores.spring,null);assert.equal(x.scores.grass,null);assert.equal(x.roughness,null);assert.ok(x.leafColor);
 a=structuredClone(cases.high);a.n.observers.motion.validPairs=57;assert.equal(compile(a).scores.ice,null);
 a=structuredClone(cases.rock);delete a.n.observers.motion;
 assert.ok(compile(a).scores.rock>.75);assert.equal(compile(a).roughness,null);assert.equal(compile(a).evidence.rockSupport,'supported-lower-bound-without-within-TV');
 a=structuredClone(cases.snow);a.n.detail[0]=.1;assert.deepEqual(Object.values(compile(a).scores),Array(6).fill(null));
 a=structuredClone(cases.bass);a.n.zone='sky';assert.deepEqual(Object.values(compile(a).scores),Array(6).fill(null));
 a=structuredClone(cases.bass);a.n.observers.shape.contrast=.45;assert.deepEqual(Object.values(compile(a).scores),Array(6).fill(null));
});
test('complete macro support, within and between evidence are distinct, 5s needs no DET/LAM',()=>{
 let a=structuredClone(cases.spring),n=a.n;n.end=5;n.endFrame=120000;n.macroVisual={version:MACRO_WORLD_VERSION,durationSeconds:5,sourceRange:[0,120000],sourceRate:24000,
  shape:{bins:Array.from({length:100},()=>({relativeRms:1})),...shape(Array(100).fill(1))},motion:{withinTV:.04,betweenH:.04}};
 const support={scaleSeconds:5,sourceHash:n.sourceHash,startFrame:0,endFrame:120000,sourceRate:24000};
 n.macroMotion={version:MACRO_VERSION,support,within:{valid:true,complete:true,validPairs:290,expectedPairs:290,motionVersion:OBSERVER_VERSION,meanTV:.04},between:{valid:true,complete:true,validPairs:4,expectedPairs:4,meanHellinger:.04}};
 n.macroMorphology={version:MACRO_VERSION,valid:true,complete:true,validSeconds:5,zeroBandSeconds:0,unknownSeconds:0,H:.83,P:.05,R:.12,support};
 let x=compile(a,5);assert.ok(x.scores.spring>.35);assert.equal(x.evidence.betweenH.value,.04);
 n.macroMotion.between.complete=false;x=compile(a,5);assert.equal(x.scores.spring,null);assert.equal(x.scores.snow,null);assert.ok(x.scores.rock>=0);
 n.macroMorphology.unknownSeconds=1;n.macroMorphology.complete=false;assert.equal(compile(a,5).scores.rock,null);
});
test('pure and independent of id, time (aligned), other owners, affinity, and level; non-green hue remains',()=>{
 let a=structuredClone(cases.spring),before=structuredClone(a),x=compile(a);assert.deepEqual(a,before);
 a.n.id=a.scene.id='different';a.n.start=10;a.n.end=11;a.n.startFrame=240000;a.n.endFrame=264000;
 a.n.rms=900;a.scene.form.contextual={forest:1,snow:0,crystal:0,shore:0};let y=compile(a);
 assert.deepEqual(x.scores,y.scores);assert.deepEqual(x.leafColor,y.leafColor);assert.ok(y.leafColor[0]>y.leafColor[1]);
 assert.deepEqual(Object.keys(y.scores),TERRAIN_MATERIALS);
});
