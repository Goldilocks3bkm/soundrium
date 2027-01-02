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
const rate=24000,seconds=96,PI=Math.PI;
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

const pairs=Object.entries(types); const raw=wav(t=>pairs[Math.min(pairs.length-1,Math.floor(t/6))][1](t%6));fs.writeFileSync(new URL('M15-Acoustic-Test.wav',import.meta.url),Buffer.from(raw));
const a0=await analyzeWav(raw),s0={id:a0.hash,rate,domain:a0.manifest.comparisonDomain,frames:a0.frameCount,knownSpans:[{start:0,end:a0.frameCount}],unknownTail:false};const rows=a0.fragments.map(n=>({...n,sourceHash:a0.hash,scaleMs:1000}));async function* pages(id){for(let i=0;i<seconds;i+=30)yield {startSecond:i,endSecond:Math.min(seconds,i+30),fragments:rows.slice(i,i+30)};}
const result=await reconstructObservedWorld({sources:[s0],readSourcePages:pages,budgets:{rows:200,pairs:18000,bytes:1e7}});const packet=await makeWorldRevisionPacket({result,sourceEvidence:[{sourceHash:a0.hash,evidenceRoot:'a'.repeat(64),frames:s0.frames,rate,unknownTail:false}],includeScene:true});const side=await terrainFromResult(packet,result);assert(await verifyTerrainSidecar(packet,side));const l=packet.layers[0],rs=side.body.layers[0].rows,skyIntent=rs.flatMap(r=>r.sky?[r.sky]:[]);console.log('TEST_WAV',l.nodes.length,skyIntent.length,Object.fromEntries(SKY_KINDS.map(k=>[k,skyIntent.filter(r=>r.candidates.some(c=>c.kind===k&&c.status==='eligible')).length])));const layer={...l,skyIntent,terrainIntent:rs.map(r=>({...r.terrain,scores:r.terrain.contextualScores})),specimenIntent:rs.flatMap(r=>r.specimens)};for(const mode of ['garden','inside','outside']){const mesh=buildObservedGlobe(layer,{mode,detail:'full',decorations:true});console.log(mode,JSON.stringify(mesh.skySummary));}
