import test from 'node:test';
import assert from 'node:assert/strict';
import {compileSpecimenIntents,SPECIMEN_KINDS,SPECIMEN_VERSION} from '../m12-beta/m12/specimen-intent.mjs';
import {drawSpecimen,specimenCost} from '../m12-beta/m12/specimen-geometry.mjs';
import {observeShape,observeMotion,observeMorphology} from '../m12-beta/observer-motion.mjs';
const rate=48000,win=3072,hop=768,count=Math.floor((rate-win)/hop)+1;
const hash='a'.repeat(64),id=hash+':0:'+rate,S=a=>a.reduce((s,x)=>s+x,0),distribution=(indices)=>Array.from({length:32},(_,i)=>indices.includes(i)?1/indices.length:0),p=distribution([3,4,5,7,9,10,12,14,17,19,21,24,27]);
function make(detail=p,frames=Array.from({length:count},()=>detail)){
 const shape=observeShape([new Float64Array(rate).fill(.2)],rate);
 const motion=observeMotion(frames,win,hop,rate);
 const lin=Array.from({length:count},()=>Array.from({length:128},(_,i)=>i===35?1:0));
 const morphology=observeMorphology(lin,win,hop,win,rate);
 return {id,sourceHash:hash,comparisonDomain:'test-exact-native-D',startFrame:0,endFrame:rate,start:0,end:1,valid:true,notComparable:false,x:0,y:0,z:0,zone:'ground',coarse:Array.from({length:8},(_,i)=>S(detail.slice(4*i,4*i+4))),detail:[...detail],observers:{shape,motion,morphology}};
}
const scene={id,form:{radius:1,rise:1}};
const row=(n,i,scale=1)=>compileSpecimenIntents(n,scene,scale)[i];
test('exact ERB32 supports graduated fern without using material family or ACF',()=>{
 const n=make(),before=JSON.stringify(n),r=row(n,0);
 assert.equal(r.version,SPECIMEN_VERSION);assert.equal(r.status,'eligible');assert.deepEqual(r.parameters.tiers,p);
 assert.equal(JSON.stringify(n),before);assert.equal(row(make(distribution(Array.from({length:32},(_,i)=>i))),0).status,'below-threshold');
 assert.equal(row(make(distribution([2])),0).status,'below-threshold');
});
test('branch requires real complete signed spectral trajectory; not a physical echo',()=>{
 const a=distribution([2]),b=distribution([27]),n=make(p,Array.from({length:count},(_,i)=>i%2?a:b)),r=row(n,1);
 assert.equal(r.status,'eligible');assert.equal(r.evidence.physicalEcho,false);assert.equal(r.evidence.activeBlocks,8);assert.equal(r.evidence.meanTV,1);
 assert.equal(row(make(),1).status,'below-threshold');
 const damaged=structuredClone(n);damaged.observers.motion.trajectory[2].delta[0]=.5;assert.equal(row(damaged,1).status,'unavailable');
 const gap=make(p,Array.from({length:count},(_,i)=>i===20?new Array(32).fill(0):i%2?a:b));
 assert.equal(row(gap,1).status,'below-threshold');
});
test('cup requires independent H, concentrated peaks and stable spectral motion; no ACF requirement',()=>{
 const n=make(distribution([2,10,18,26])),r=row(n,2);
 assert.equal(r.status,'eligible');assert.equal(r.parameters.peaks.length,4);assert.equal(r.evidence.periodicityInferred,false);
 const noH=structuredClone(n);noH.observers.morphology=null;assert.equal(row(noH,2).status,'unavailable');
 const noisy=structuredClone(n);Object.assign(noisy.observers.morphology,{H:.1,P:.1,R:.8});assert.equal(row(noisy,2).status,'below-threshold');
});
test('unobserved, preview compact, macro, mismatched and sky support states',()=>{
 assert.ok(compileSpecimenIntents({...make(),previewCompact:true},scene,1).every(x=>x.status==='unavailable'));
 assert.ok(compileSpecimenIntents({...make(),numericOnly:true},scene,1).every(x=>x.status==='unavailable'));
 assert.ok(compileSpecimenIntents(make(),scene,5).every(x=>x.status==='unavailable'));
 assert.equal(row({...make(),zone:'sky'},0).status,'sky-owner');
 assert.equal(row({...make(),notComparable:true},0).status,'no-anchor');
 const broken=make();broken.detail[0]=.5;assert.equal(row(broken,0).status,'unavailable');
});
test('geometry is bounded, finite, stable, distinct at every LOD',()=>{
 const a=distribution([2]),b=distribution([27]),rows=[row(make(),0),row(make(p,Array.from({length:count},(_,i)=>i%2?a:b)),1),row(make(distribution([2,10,18,26])),2)];
 for(const detail of ['marker','compact','low','medium','full']){
  const signatures=[];
  for(const r of rows){
   assert.equal(r.status,'eligible');const out=[];
   const run=()=>drawSpecimen({kind:r.kind,parameters:r.parameters,detail,local:(...v)=>v,emit:(...v)=>out.push(v)});
   const count=run();assert.ok(count>0&&count<=specimenCost(r.kind,detail),r.kind+' '+detail+': '+count);
   assert.equal(count,out.length);assert.ok(out.flat(3).every(Number.isFinite));const sig=JSON.stringify(out);signatures.push(sig);out.length=0;run();assert.equal(JSON.stringify(out),sig);
  }
  assert.equal(new Set(signatures).size,SPECIMEN_KINDS.length);
 }
});
