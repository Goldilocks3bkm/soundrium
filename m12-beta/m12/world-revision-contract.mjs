// Portable, content-addressed numerical world packet, renderer-neutral.
// A renderer is not an observation authority; this packet doesn't certify the
// original bytes. Caller supplies the pinned evidence root(s) and receipts.
import {compileObservedScene,SCENE_VERSION} from './observed-scene-intent.mjs';
export const LEGACY_VERSION='soundrium.m12.world-revision-packet.v1';
export const VERSION='soundrium.m12.world-revision-packet.v2';
export const SCENE_PACKET_VERSION='soundrium.m12.world-revision-packet.v3';
const supportedVersion=v=>v===VERSION||v===LEGACY_VERSION||v===SCENE_PACKET_VERSION;
const check=(v,m)=>{if(!v)throw Error(m)},hex=/^[0-9a-f]{64}$/,F=Number.isFinite;
function stable(value){if(value===null||typeof value==='string'||typeof value==='boolean')return value;if(typeof value==='number'){check(F(value),'non-finite packet value');return Object.is(value,-0)?0:value;}if(Array.isArray(value))return value.map(stable);check(value&&typeof value==='object','undefined packet value');return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));}
function bodyBytes(x){return new TextEncoder().encode(JSON.stringify(stable(x)));}
async function shaBytes(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');}
async function digest(x){return shaBytes(bodyBytes(x));}
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export async function makeWorldRevisionPacket({result,sourceEvidence,previousRevision=null,includeScene=false}){
 check(result&&['numeric-reconstructed','numeric-partial'].includes(result.state)&&result.crossScaleMetric===false&&Array.isArray(result.layers), 'completed numeric reconstruction required');
 check(previousRevision===null||hex.test(previousRevision),'invalid prior revision');check(Array.isArray(sourceEvidence)&&sourceEvidence.length===result.plan.sourceCount,'complete source evidence set required');
 const sources=[...sourceEvidence].map(s=>{check(hex.test(s.sourceHash)&&hex.test(s.evidenceRoot)&&Number.isSafeInteger(s.frames)&&s.frames>=0&&Number.isSafeInteger(s.rate)&&s.rate>0,'invalid source evidence');return {sourceHash:s.sourceHash,evidenceRoot:s.evidenceRoot,frames:s.frames,rate:s.rate,unknownTail:s.unknownTail===true};}).sort((a,b)=>cmp(a.sourceHash,b.sourceHash));
 const bySource=new Map(sources.map(s=>[s.sourceHash,s]));check(bySource.size===sources.length,'duplicate source evidence');
 for(const p of result.plan.chosen.sources){const s=bySource.get(p.sourceId);check(s&&s.frames===p.sourceFrames&&s.rate===p.rate&&s.unknownTail===p.unknownTail,'source plan/evidence mismatch');}
 const support=result.supportLedger.map(s=>({...s})).sort((a,b)=>cmp(a.sourceHash,b.sourceHash)||a.startFrame-b.startFrame||a.scaleSeconds-b.scaleSeconds),supportById=new Map();for(const s of support){check(bySource.has(s.sourceHash)&&s.endFrame<=bySource.get(s.sourceHash).frames&&s.endFrame>s.startFrame,'unsupported source span');if(s.id!==null){check(!supportById.has(s.id),'duplicate observation identity');supportById.set(s.id,s);}}
 const layers=result.layers.map(l=>{const nodes=l.world.nodes.map(n=>{const s=supportById.get(n.id);check(s&&s.scaleSeconds===l.scaleSeconds&&s.sourceHash===n.sourceHash,'world node without source support');return {id:n.id,sourceHash:s.sourceHash,startFrame:s.startFrame,endFrame:s.endFrame,scaleSeconds:l.scaleSeconds,comparisonDomain:n.comparisonDomain,position:[n.x??null,n.y??null,n.z??null],zone:n.zone??null,comparable:n.notComparable===false,textureGeometry:n.geometry??null};}).sort((a,b)=>cmp(a.id,b.id));const map=new Map(nodes.map(n=>[n.id,n]));const edges=l.world.allEdges.map(e=>{const a=map.get(e.a),b=map.get(e.b);check(a&&b&&a.id!==b.id&&a.comparable&&b.comparable&&a.comparisonDomain===b.comparisonDomain&&F(e.d)&&e.d>=0,'invalid same-scale near witness');const ids=[a.id,b.id].sort(cmp);return {a:ids[0],b:ids[1],d:e.d};}).sort((a,b)=>cmp(a.a,b.a)||cmp(a.b,b.b));return {scaleSeconds:l.scaleSeconds,kind:l.kind,observer:l.observer,nodes,edges,edgeMeaning:'confirmed near edges only; absent edge is not a cross-domain distance',calibration:result.calibrationByScale[l.scaleSeconds]??{},...(includeScene?{scene:compileObservedScene(l)}:{})};}).sort((a,b)=>a.scaleSeconds-b.scaleSeconds);
 const coverage=result.plan.chosen.sources.map(s=>({sourceHash:s.sourceId,knownSpans:s.knownSpans,knownFrames:s.knownFrames,plannedFrames:s.plannedFrames,knownFringeFrames:s.knownFringeFrames,unobservedFrames:s.unobservedFrames,unknownTail:s.unknownTail})).sort((a,b)=>cmp(a.sourceHash,b.sourceHash));
 const body={version:includeScene?SCENE_PACKET_VERSION:VERSION,previousRevision,sourceEvidence:sources,coverage,calibrationByScale:result.calibrationByScale,policy:{sourceCoverage:'all planned known spans, explicit unknown and fringes',crossScaleMetric:false,numericOnly:true,canonicalGeometry:false,...(includeScene?{sceneIntentVersion:SCENE_VERSION,sceneIntentOnly:true}:{}),chosenScale:result.plan.chosen.scale},support,layers};return {...body,revisionHash:await digest(body)};
}
export async function verifyWorldRevisionPacket(packet){try{const {revisionHash,...body}=packet;return supportedVersion(body.version)&&hex.test(revisionHash)&&revisionHash===await digest(body);}catch{return false;}}

// Exact serialized body bytes are the portable representation. A native
// consumer hashes these bytes *before* parsing. It must not recreate bytes
// using a different JSON library (JS integer-like keys and number encoding
// order are not equivalent to arbitrary lexical key sorting). Receipt does not
// authenticate source data or replace separate verified raw/observation roots.
export const TRANSPORT_VERSION='soundrium.m12.world-revision-byte-transport.v1';
export async function encodeWorldRevisionPacket(packet){
 check(await verifyWorldRevisionPacket(packet),'revision receipt mismatch');
 const {revisionHash,...body}=packet,bytes=bodyBytes(body);
 check(await shaBytes(bytes)===revisionHash,'serialized body identity mismatch');
 return {version:TRANSPORT_VERSION,bodyBytes:bytes,revisionHash,encoding:'utf-8 JSON body, verify exact bytes before parsing'};
}
export async function decodeWorldRevisionBytes(bytes,expectedHash){
 check(bytes instanceof Uint8Array&&hex.test(expectedHash)&&await shaBytes(bytes)===expectedHash,'portable body byte receipt mismatch');
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('invalid portable body JSON');}
 check(body&&supportedVersion(body.version)&&body.policy?.crossScaleMetric===false&&Array.isArray(body.sourceEvidence)&&Array.isArray(body.support)&&Array.isArray(body.layers)&&!Object.hasOwn(body,'revisionHash'),'portable body contract mismatch');
 // The versioned writer emits these exact bytes. Reject equivalent but differently
 // serialized input, while native readers can verify the original bytes
 // without needing to implement JS serialization.
 check(await digest(body)===expectedHash,'body is not versioned writer serialization');
 return {...body,revisionHash:expectedHash};
}
