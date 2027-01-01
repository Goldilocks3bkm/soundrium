import test from 'node:test';
import assert from 'node:assert/strict';
import {buildObservedGlobe,newGroundAccumulator,accumulateGroundMaterial,finishGroundMaterial,paintGroundMaterial,GROUND_MATERIAL_KEYS} from '../m12-beta/m12/observed-scene-mesh.mjs';
import {SCENE_VERSION} from '../m12-beta/m12/observed-scene-intent.mjs';
import {TERRAIN_INTENT_VERSION} from '../m12-beta/m12/terrain-intent.mjs';
const keys=GROUND_MATERIAL_KEYS;
const row=(id,v={},scaleSeconds=1,leafColor=null,roughness=null)=>({id,version:TERRAIN_INTENT_VERSION,scaleSeconds,scores:Object.fromEntries(keys.map(k=>[k,v[k]??null])),leafColor,roughness});
const f=()=>({family:'canopy',dominant:'forest',contextual:{forest:1,snow:0,crystal:0,shore:0},color:{h:.31,s:.50,l:.65},radius:1,rise:.2,lean:0,variation:.08,betweenVariation:null,peaks:[],surface:null,repetitions:null,shelves:null,luminosity:null,continuity:null,rhythm:null,prediction:null});
function make(scaleSeconds=1){
 const nodes=[{id:'a',zone:'ground',position:[0,0,0],comparable:true},{id:'b',zone:'ground',position:[2,0,0],comparable:true},{id:'c',zone:'sky',position:[15,2,0],comparable:true}];
 return {scaleSeconds,nodes,edges:[],scene:{version:SCENE_VERSION,scaleSeconds,nodes:nodes.map(n=>({id:n.id,form:f()}))}};
}
const opts={segments:64,rings:32,detail:'medium'};
const fixed=(a,b)=>{
 for(const k of ['positions','heights','supports','indices'])assert.deepEqual(a.terrain[k],b.terrain[k]);
 assert.deepEqual(a.anchors,b.anchors);assert.deepEqual(a.objects,b.objects);
};
test('independent scores use exact weighted support, null different from measured 0',()=>{
 const a=newGroundAccumulator();
 accumulateGroundMaterial(a,1,row('a',{grass:1,rock:0},1,[1,0,0],.7));
 accumulateGroundMaterial(a,.5,row('b',{grass:0,sand:1},1,[0,1,0],null));
 accumulateGroundMaterial(a,.5,null);
 const m=finishGroundMaterial(a);
 assert.equal(m.support,2);
 assert.equal(m.scores[0],2/3);assert.equal(m.coverage[0],.75);
 assert.equal(m.scores[1],0);assert.equal(m.coverage[1],.5);
 assert.equal(m.scores[2],1);assert.equal(m.coverage[2],.25);
 assert.equal(m.scores[3],null);assert.equal(m.coverage[3],0);
 assert.deepEqual(m.leafColor,[1,0,0]);assert.equal(m.roughness,.7);assert.equal(m.roughnessCoverage,.5);
});
test('all-null or unmeasured terrain is old paint; supported zero explicit',()=>{
 const a=make(),old=buildObservedGlobe(a,opts);
 a.terrainIntent=[row('a'),row('b'),row('c',{grass:1})];
 let mesh=buildObservedGlobe(a,opts);fixed(mesh,old);
 assert.deepEqual(mesh.terrain.colors,old.terrain.colors);
 assert.equal(mesh.terrain.materials.summary.measuredSamples,0);
 a.terrainIntent=[row('a',{grass:0})];mesh=buildObservedGlobe(a,opts);
 fixed(mesh,old);assert.deepEqual(mesh.terrain.colors,old.terrain.colors);
 assert.ok(mesh.terrain.materials.summary.byMaterial.grass.valid>0);
 assert.equal(mesh.terrain.materials.summary.byMaterial.grass.displayContribution,0);
});
test('each terrain family, leaf tint, and color variation survive paint without geometry change',()=>{
 for(const scaleSeconds of [1,5,30]){
  for(const mode of ['inside','outside','garden']){
   const a=make(scaleSeconds),old=buildObservedGlobe(a,{...opts,mode});
   a.terrainIntent=[row('a',{grass:1},scaleSeconds,[.94,.18,.23],.4),row('b',{sand:.85,ice:.7},scaleSeconds,null,.2)];
   const b=buildObservedGlobe(a,{...opts,mode});fixed(b,old);
   assert.notDeepEqual(b.terrain.colors,old.terrain.colors);
   assert.ok(b.terrain.materials.summary.byMaterial.grass.displayContribution>0);
   assert.ok(b.terrain.materials.summary.byMaterial.sand.displayContribution>0);
   assert.ok(b.terrain.materials.summary.byMaterial.ice.displayContribution>0);
   assert.ok(b.terrain.colors.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
   for(let k=0;k<b.terrain.supports.length;k++)if(b.terrain.supports[k]===0)assert.deepEqual(b.terrain.colors.slice(3*k,3*k+3),old.terrain.colors.slice(3*k,3*k+3));
  }
 }
});
test('independent paint has distinct materials, invariant deterministic marker pattern and leaf tint',()=>{
 const p=[2.1,0,3.2],base=[.5,.5,.5],colors=[];
 for(const k of keys){const a=newGroundAccumulator();accumulateGroundMaterial(a,1,row('a',{[k]:1},1,k==='grass'?[.93,.23,.25]:null,.5));
 const m=finishGroundMaterial(a),x=paintGroundMaterial(base,m,p);assert.deepEqual(x,paintGroundMaterial(base,m,p));colors.push(x.color.map(v=>v.toFixed(3)).join(','));}
 assert.equal(new Set(colors).size,keys.length);
 assert.ok(+colors[0].split(',')[0]>+colors[0].split(',')[1]);
});
test('spring sheen is a local material and not an excavation; steep slope gates display only',()=>{
 const a=newGroundAccumulator();accumulateGroundMaterial(a,1,row('a',{spring:1}));const m=finishGroundMaterial(a),base=[.5,.5,.5],p=[1.2,0,2.3];
 assert.equal(m.scores[5],1);assert.equal(paintGroundMaterial(base,m,p,{slope:0}).effective[5],1);assert.deepEqual(paintGroundMaterial(base,m,p,{slope:.5}).color,base);
 const l=make(),old=buildObservedGlobe(l,opts);l.terrainIntent=[row('a',{spring:1})];const mesh=buildObservedGlobe(l,opts);
 fixed(mesh,old);assert.notDeepEqual(mesh.terrain.colors,old.terrain.colors);assert.ok(mesh.terrain.materials.summary.byMaterial.spring.displayContribution>0);
});
test('row order / index independence, sky-only and incorrect scale/version excluded; duplicates not interpreted',()=>{
 const l=make();l.terrainIntent=[row('a',{grass:.8}),row('b',{ice:.95}),row('c',{sand:1})];
 const a=buildObservedGlobe(l,opts);l.nodes.reverse();l.scene.nodes.reverse();l.terrainIntent.reverse();
 const b=buildObservedGlobe(l,{...opts,terrainIndex:false});
 assert.deepEqual(a.terrain,b.terrain);assert.deepEqual(a.anchors,b.anchors);
 const plain=buildObservedGlobe(make(),opts),invalid=make();
 invalid.terrainIntent=[row('a',{sand:1},5),{...row('b',{grass:1}),version:'unknown'},row('c',{spring:1}),row('a',{grass:1}),row('a',{grass:0})];
 const q=buildObservedGlobe(invalid,opts);assert.deepEqual(q.terrain.colors,plain.terrain.colors);
});

import {SPECIMEN_VERSION} from '../m12-beta/m12/specimen-intent.mjs';
test('new specimens share the appearance toggle/filter, preserve owner support and fit display allowance',()=>{
 const a=make(),n=a.nodes[0];n.sourceHash='a'.repeat(64);n.startFrame=0;n.endFrame=24000;n.comparisonDomain='s';
 const witness={sourceHash:n.sourceHash,startFrame:0,endFrame:24000,comparisonDomain:'s'};
 a.specimenIntent=[{version:SPECIMEN_VERSION,kind:'pinnula-tacita',ownerId:'a',sourceHash:n.sourceHash,scaleSeconds:1,status:'eligible',evidence:{support:witness},parameters:{height:1.8,width:1.6,strength:.6,tiers:Array(32).fill(1/32)}}];
 const before=buildObservedGlobe(a,opts);assert.equal(before.specimenSummary.eligible,1);assert.equal(before.specimenSummary.shown,0);
 const b=buildObservedGlobe(a,{...opts,decorations:true,decorationFilter:'pinnula-tacita',specimenBudget:182});
 assert.equal(b.specimenSummary.shown,1);assert.ok(b.specimenSummary.triangles>0&&b.specimenSummary.triangles<=182);
 assert.equal(b.specimenAnchors[0].ownerId,'a');assert.ok(b.decorationAnchors.includes(b.specimenAnchors[0]));
 assert.deepEqual(before.terrain,b.terrain);assert.deepEqual(before.anchors,b.anchors);
 assert.ok(b.objects.filter(t=>t.motif==='pinnula-tacita').every(t=>t.id==='a'&&t.role==='acoustic-decoration'));
 const c=buildObservedGlobe(a,{...opts,decorations:true,decorationFilter:'bamboo-shoot'});
 assert.equal(c.specimenSummary.shown,0);
});

test('shared renderer parity fixture: null versus zero with kernel weights .2 and .3',()=>{
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);
 const base=[.5,.5,.5],p=[0,0,0];
 for(const second of [null,0]){
  const a=newGroundAccumulator();accumulateGroundMaterial(a,.2,row('a',{grass:1}));accumulateGroundMaterial(a,.3,row('b',{grass:second}));
  const m=finishGroundMaterial(a);
  near(m.scores[0],second===null?1:.4);near(m.coverage[0],second===null?.4:1);near(m.support,.5);
  near(paintGroundMaterial(base,m,p).effective[0],.2);
 }
 const a=newGroundAccumulator();accumulateGroundMaterial(a,.2,row('a'));accumulateGroundMaterial(a,.3,row('b'));
 const m=finishGroundMaterial(a);assert.equal(m.scores[0],null);assert.equal(m.coverage[0],0);
 assert.deepEqual(paintGroundMaterial(base,m,p).color,base);
});
test('mesh returns compact diagnostics by default, per-sample rows only explicit opt-in',()=>{
 const a=make();a.terrainIntent=[row('a',{grass:.8}),row('b',{snow:.9})];
 const x=buildObservedGlobe(a,opts),y=buildObservedGlobe(a,{...opts,terrainDiagnosticsRows:true});
 assert.equal(Object.hasOwn(x.terrain.materials,'rows'),false);assert.ok(Array.isArray(y.terrain.materials.rows));
 assert.equal(y.terrain.materials.rows.length,y.terrain.heights.length);
 assert.deepEqual(x.terrain.materials.summary,y.terrain.materials.summary);fixed(x,y);
 assert.deepEqual(x.terrain.colors,y.terrain.colors);
});
