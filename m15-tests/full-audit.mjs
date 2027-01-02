import {analyzeWav} from '../m12-beta/audio-analysis.mjs';
import {reconstructObservedWorld} from '../m12-beta/m12/adaptive-observed-world.mjs';
import {makeWorldRevisionPacket,verifyWorldRevisionPacket} from '../m12-beta/m12/world-revision-contract.mjs';
import {terrainFromResult,terrainFromVerifiedPages,verifyTerrainSidecar} from '../m12-beta/m12/terrain-sidecar.mjs';
import {decorationRows} from '../m12-beta/m12/acoustic-decoration-intent.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {SKY_KINDS} from '../m12-beta/m12/sky-intent.mjs';
import {buildObservedGlobe,globeFrame,meshSurfaceRadius,meshPlanarHeight} from '../m12-beta/m12/observed-scene-mesh.mjs';
import {compileLayeredWorld} from '../m12-beta/layered-world.mjs';
const rate=24000,seconds=30,PI=Math.PI;
let seed=73261;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**31-1;};
let lowNoise=0;
const osc=(f,t)=>Math.sin(2*PI*f*t),harm=(f,t)=>.55*osc(f,t)+.25*osc(2*f,t)+.12*osc(3*f,t)+.08*osc(5*f,t);
const types={
 'bass':t=>.4*osc(95,t),
 'mid':t=>.4*osc(660,t),
 'high':t=>.35*osc(3600,t),
 'harmonic-comb':t=>.48*harm(180,t),
 'broad-harmonic':t=>.22*(osc(240,t)+.60*osc(680,t)+.35*osc(1710,t)+.25*osc(3600,t)),
 'periodic-bursts':t=>.5*harm(310,t)*Math.exp(-12*(t%.25)),
 'slow-am':t=>.35*harm(410,t)*(.62+.35*Math.sin(2*PI*1.7*t)),
 'tremolo':t=>.35*osc(1100,t)*(.65+.34*Math.sin(2*PI*6*t)),
 'chirp':t=>.35*Math.sin(2*PI*(200*t+850*(t%1)**2/2))*(.55+.4*Math.sin(PI*(t%1))),
 'steps':t=>.35*osc([190,450,900,3500][Math.floor(t*4)%4],t),
 'noise':t=>.3*noise(),
 'low-noise':t=>{lowNoise=.94*lowNoise+.06*noise();return .9*lowNoise;},
 'sparse-attacks':t=>.45*(.7*osc(490,t)+.3*noise())*(t%1<.16?Math.exp(-22*(t%1)):0),
 'alternating':t=>.4*harm([210,210,210,820,820,210][Math.floor(t)%6],t),
 'mixed-evolving':t=>.22*harm(220,t)*(.6+.35*Math.sin(2*PI*.35*t))+.14*osc([430,1240,2580][Math.floor(t/5)%3],t)+.08*noise(),
 'silence':t=>0
};
function wav(fn){const b=new ArrayBuffer(44+rate*seconds*2),v=new DataView(b),str=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));str(0,'RIFF');str(8,'WAVE');str(12,'fmt ');str(36,'data');v.setUint32(4,b.byteLength-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,rate*seconds*2,true);for(let i=0;i<rate*seconds;i++)v.setInt16(44+2*i,Math.round(Math.max(-.99,Math.min(.99,fn(i/rate)))*32767),true);return b;}
const sources=[],data=new Map(),names={};
for(const [name,fn] of Object.entries(types)){
 const a=await analyzeWav(wav(fn)),rows=a.fragments.map(n=>({...n,sourceHash:a.hash,scaleMs:1000}));
 const source={id:a.hash,rate,domain:a.manifest.comparisonDomain,frames:a.frameCount,knownSpans:[{start:0,end:a.frameCount}],unknownTail:false};
 sources.push(source);data.set(a.hash,rows);names[a.hash]=name;console.log('analyzer',name,rows.length);
}
async function* pages(id){yield {startSecond:0,endSecond:seconds,fragments:data.get(id)};}
const F=Number.isFinite,round=x=>F(x)?Math.round(x*1e5)/1e5:null;
function metrics(n,scene,s){
 const e=scene?.evidence??{},raw=s===1?n.observers?.motion:n.macroMotion?.within,rawH=s===1?n.observers?.morphology:n.macroMorphology,expected=Math.floor((rate-Math.round(.064*rate))/Math.round(.016*rate))*s;
 const tv= s===1?(raw?.validPairs===expected?e.motion?.withinTV:null):(raw?.complete===true&&raw?.validPairs===expected?e.motion?.withinTV:null);
 const bv=s===1?null:n.macroMotion?.between?.complete===true?e.motion?.betweenH:null;
 const sh=e.shape?.bins,steps=sh?.slice(1).map((x,i)=>Math.max(x-sh[i],0)),P=scene?.form?.peaks??[];
 const valid=!!scene?.form&&n.notComparable===false;
 const members=data.get(n.sourceHash)?.filter(q=>q.startFrame>=n.startFrame&&q.endFrame<=n.endFrame)??[];
 const witnesses=members.map(q=>q.observers?.motion);
 const completeTrajectory=witnesses.length===s&&witnesses.every(q=>q?.validPairs===expected/s&&q.trajectory?.filter(z=>F(z.tv)).length===expected/s);
 const maxTV=completeTrajectory?Math.max(...witnesses.flatMap(q=>q.trajectory.filter(z=>F(z.tv)).map(z=>z.tv))):null;
 const abruptFraction=completeTrajectory?witnesses.flatMap(q=>q.trajectory.filter(z=>F(z.tv)).map(z=>z.tv)).filter(x=>x>=.45).length/expected:null;
 const mid=steps?.filter(x=>x>=.025&&x<=.35);
 return {name:names[n.sourceHash],start:n.start,scale:s,zone:n.zone,valid,x:round(n.x),y:round(n.y),z:round(n.z),height:round(scene?.form?.rise*2.4),entropy:round(n.geometry?.spectralEntropy),H:round(s===1||rawH?.complete===true?e.morphology?.H:null),P:round(e.morphology?.P),R:round(e.morphology?.R),TV:round(tv),maxTV:round(maxTV),abruptFraction:round(abruptFraction),B:round(bv),contrast:round(e.shape?.contrast),spread:round(e.shape?.spread),continuity:round(sh?.filter(x=>x>=.5).length/sh?.length),peakCount:P.length,peakMass:round(P.reduce((v,p)=>v+p.height,0)),maxRise:round(steps?Math.max(...steps):null),gentleFrac:round(mid?mid.length/steps.length:null),gentleMean:round(mid?.length?mid.reduce((a,b)=>a+b,0)/mid.length:null),rhythm:round(e.structure?.rhythm?.periodSeconds),acf:round(e.structure?.rhythm?.acf),RR:round(e.structure?.recurrence?.RR),DET:round(e.structure?.recurrence?.DET),LAM:round(e.structure?.recurrence?.LAM),previous:round(e.structure?.prediction?.previousError),median:round(e.structure?.prediction?.medianError),predictionSupport:e.structure?.prediction?.supportCount??null};
}
const profiles=[['local',{rows:500,pairs:130000,bytes:5e7}],['macro5',{rows:110,pairs:10000,bytes:5e7}],['macro30',{rows:22,pairs:400,bytes:5e7}]];
let output=[],calibrationAudit=[],geometryAudit=[];
for(const [profile,budgets] of profiles){
 const result=await reconstructObservedWorld({sources,readSourcePages:pages,budgets});
 const packet=await makeWorldRevisionPacket({result,sourceEvidence:sources.map(s=>({sourceHash:s.id,evidenceRoot:'a'.repeat(64),frames:s.frames,rate,unknownTail:false})),includeScene:true});
 if(!await verifyWorldRevisionPacket(packet))throw Error('packet invalid');
 const packetBefore=JSON.stringify(packet);
 const side=await terrainFromResult(packet,result);if(!await verifyTerrainSidecar(packet,side))throw Error('sidecar invalid');
 const readback=await terrainFromVerifiedPages({verifiedPages:pages},packet);
 assert.deepEqual(readback.body,side.body,'M15 readback parity '+profile);
 assert.equal(JSON.stringify(packet),packetBefore);
 for(const l of packet.layers){
  const rows=side.body.layers.find(x=>x.scaleSeconds===l.scaleSeconds).rows;
  const skyIntent=rows.flatMap(r=>r.sky?[r.sky]:[]);
  console.log('SKY_ACTUAL',profile,l.scaleSeconds,JSON.stringify(Object.fromEntries(SKY_KINDS.map(k=>[k,skyIntent.filter(r=>r.candidates.some(c=>c.kind===k&&c.status==='eligible')).length]))));
  const withSky={...l,skyIntent,terrainIntent:rows.map(r=>({...r.terrain,scores:r.terrain.contextualScores})),specimenIntent:rows.flatMap(r=>r.specimens)};
  for(const mode of ['inside','outside','garden']){
   const base=buildObservedGlobe({...withSky,skyIntent:[]},{mode,detail:'low',decorations:true}),mesh=buildObservedGlobe(withSky,{mode,detail:'low',decorations:true});
   assert.deepEqual(mesh.terrain,base.terrain);assert.deepEqual(mesh.anchors,base.anchors);
   assert.deepEqual(mesh.objects.filter(t=>!skyIntent.some(r=>r.ownerId===t.id)),base.objects.filter(t=>!skyIntent.some(r=>r.ownerId===t.id)));
   assert.ok(mesh.skySummary.triangles<=mesh.skySummary.budget);
   assert.ok(mesh.objects.filter(t=>t.role==='sky-habitat').every(t=>t.p.flat().every(Number.isFinite)&&skyIntent.some(r=>r.ownerId===t.id)));
   console.log('MESH',profile,mode,JSON.stringify(mesh.skySummary));
  }
 }
 for(const l of packet.layers){const scale=l.scaleSeconds,raw=result.layers.find(x=>x.scaleSeconds===scale).world.nodes,sc=new Map(l.scene.nodes.map(n=>[n.id,n])),deco=decorationRows(l),spec=side.body.layers.find(x=>x.scaleSeconds===scale).rows.flatMap(x=>x.specimens);
  const zone={};for(const n of raw){const k=n.zone??'unplaced';zone[k]=(zone[k]??0)+1;}
  const counts={};for(const r of [...deco,...spec]){const k=r.kind;counts[k]??={};counts[k][r.status]=(counts[k][r.status]??0)+1;}
  const rows=raw.map(n=>metrics(n,sc.get(n.id),scale));
  output.push({profile,scale,zone,counts,rows});
  for(const mode of ['inside','outside','garden']){
   const mesh=buildObservedGlobe(l,{mode,segments:64,rings:32,detail:'low',decorations:false});
   const map=new Map(l.nodes.map(n=>[n.id,n])),sky=mesh.anchors.filter(a=>a.zone==='sky'),clearances=[],extent=[];
   for(const a of sky){
    const o=map.get(a.id),fr=globeFrame(o.position[0],o.position[2]),garden=mode==='garden',dir=mode==='inside'?-1:1;
    // Conservative 1.7u horizontal-radius, 6u high proposed envelope. Existing mesh remains untouched.
    const samples=[[0,0],...Array.from({length:8},(_,i)=>[1.7*Math.cos(i*Math.PI/4),1.7*Math.sin(i*Math.PI/4)])];
    for(const [x,z] of samples){
     const base=garden?[a.position[0]+x,a.position[1],a.position[2]+z]:a.position.map((v,i)=>v+fr.east[i]*x+fr.north[i]*z);
     const norm=Math.hypot(...base),r=base.map(v=>v/norm),ground=garden?meshPlanarHeight(base[0],base[2],mesh.segments,mesh.rings,mesh.terrain.positions):meshSurfaceRadius(r,mesh.segments,mesh.rings,mesh.terrain.positions);
     if(F(ground))clearances.push(garden?base[1]-ground:dir*(norm-ground));
     if(!garden)extent.push(Math.hypot(...base.map((v,i)=>v+dir*fr.radial[i]*6)));
    }
   }
   geometryAudit.push({profile,scale,mode,sky:sky.length,sampleCount:clearances.length,expected:sky.length*9,minClearance:round(Math.min(...clearances)),belowEyeSamples:clearances.filter(x=>x<3).length,nearGroundSamples:clearances.filter(x=>x<.25).length,maxProposedExtent:extent.length?round(Math.max(...extent)):null,defaultFrameFraction:mode==='outside'?round(Math.max(...extent)/mesh.radius*.42):null,existingTriangles:mesh.objects.length+mesh.terrain.indices.length/3});
  }
  if(scale===1){
   for(const refNames of [['bass'],['bass','chirp','noise','slow-am'],['harmonic-comb','periodic-bursts','steps','mixed-evolving']]){
    const ref=raw.filter(n=>refNames.includes(names[n.sourceHash]));
    const fitted=compileLayeredWorld(ref,{lens:'detail'});
    // Strip previous placement-derived notComparable flags only for verified comparable rows.
    const world=compileLayeredWorld(raw,{lens:'detail',calibrationByDomain:fitted.calibrationByDomain}).world;
    const by=new Map(world.nodes.map(n=>[n.id,n]));
    const rz={};for(const n of world.nodes){const k=n.zone??'unplaced';rz[k]=(rz[k]??0)+1;}
    calibrationAudit.push({refs:refNames,referenceRank:fitted.world.stats.projectionRank,zones:rz,rows:rows.map((r,i)=>({...r,zone:by.get(raw[i].id).zone,x:round(by.get(raw[i].id).x),y:round(by.get(raw[i].id).y),z:round(by.get(raw[i].id).z)}))});
   }
  }
  console.log('PROFILE',profile,scale,JSON.stringify(zone),JSON.stringify(counts));
 }
}
fs.writeFileSync(new URL('audit-results.json',import.meta.url),JSON.stringify(output,null,2));
fs.writeFileSync(new URL('calibration-audit.json',import.meta.url),JSON.stringify(calibrationAudit,null,2));
fs.writeFileSync(new URL('geometry-audit.json',import.meta.url),JSON.stringify(geometryAudit,null,2));
