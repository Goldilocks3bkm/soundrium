// Exact bounded M6/R3 terrain consumer transport. One global owner registry,
// not per-page heightfield composition. No raw motion/PCM, no full graph.
// Float64 fields preserve existing kernel arithmetic; metadata and maps
// preserve identity/order. Decoded object is only a terrain input facade.
import {terrainOwnerWriter} from './terrain-owner-writer.mjs';
import {M6_MACRO_VERSION} from '../../m6-macro-landscape.mjs';
import {visualRecipe,SCENE_INTENT_VERSION} from '../../scene-intent.mjs';
import {shaStream} from './streaming-fingerprint.mjs';
export const TERRAIN_INPUT_VERSION='soundrium.single-world.m11.terrain-input.v1';
const MAX_BYTES=16*1024*1024,MAX_ROWS=7200,STRIDE=25,MAX_BANDS=32,MAX_NEAR=8,F=Number.isFinite,I=Number.isSafeInteger,HEX=/^[0-9a-f]{64}$/;
const keys=['forest','snow','crystal','shore'],zones=[null,'ground','horizon','sky'],enc=new TextEncoder(),assert=(x,m)=>{if(!x)throw Error(m)};
const arrayNames=['ownerIndices','scalar','bands','flags','neighborIndices','neighborValues','memberRefs','groupRefs'];
const byteView=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
const val=x=>F(x)?x:NaN,maybe=x=>F(x)?x:null;
const mask=(f,b)=>!!(f&(1<<b));
function packetDigest(meta,arrays){return shaStream((function*(){yield JSON.stringify(meta);for(const k of arrayNames)yield byteView(arrays[k]);})());}
function payloadBytes(meta,arrays){return enc.encode(JSON.stringify(meta)).byteLength+arrayNames.reduce((n,k)=>n+arrays[k].byteLength,0);}
function putMacro(plan,allIds,byId){
 if(!plan)return {macroVersion:null,regionalIntents:[],arrangementIntents:[],groupStrings:[],memberRefs:new Int32Array(),groupRefs:new Int32Array()};
 const regionalIntents=structuredClone(plan.regionalIntents),arrangementIntents=structuredClone(plan.arrangementIntents),ri=new Map(plan.regionalIntents.map((x,i)=>[x,i])),ai=new Map(plan.arrangementIntents.map((x,i)=>[x,i]));
 const memberRefs=new Int32Array(plan.byMemberId.size*3);let k=0;
 for(const [id,w] of plan.byMemberId){assert(byId.has(id)&&(!w.region||ri.has(w.region))&&(!w.arrangement||ai.has(w.arrangement)),'macro member reference mismatch');memberRefs[k++]=byId.get(id);memberRefs[k++]=w.region?ri.get(w.region):-1;memberRefs[k++]=w.arrangement?ai.get(w.arrangement):-1;}
 const groupStrings=[],gi=new Map(),groupRefs=new Int32Array(plan.acousticGroupIdById.size*2);k=0;
 for(const [id,g] of plan.acousticGroupIdById){assert(byId.has(id)&&typeof g==='string','macro acoustic reference mismatch');if(!gi.has(g)){gi.set(g,groupStrings.length);groupStrings.push(g);}groupRefs[k++]=byId.get(id);groupRefs[k++]=gi.get(g);}
 return {macroVersion:plan.version,regionalIntents,arrangementIntents,groupStrings,memberRefs,groupRefs};
}
/** Generate one bounded exact transfer from all visible owners. Each internal
 * batch reads full global index context; topology is irrelevant to terrain.
 * Minimal per-owner exact writer caches individual affinities, never copies
 * full Motion trajectories or creates full M7 sceneIntent for this input. */
export function prepareTerrainInput(index,{hiddenSourceHashes=[],seed=177,macroPlan=null,rootToken,candidateToken,batchSize=192}={}){
 assert(I(batchSize)&&batchSize>=1&&batchSize<=384&&index.rows.length<=MAX_ROWS&&HEX.test(rootToken)&&HEX.test(candidateToken),'invalid terrain input scope');
 const hidden=new Set(hiddenSourceHashes),allIds=index.rows.map(r=>r.id),byId=new Map(allIds.map((id,i)=>[id,i])),visible=index.rows.filter(r=>!hidden.has(r.sourceHash)).map(r=>r.id),n=visible.length;
 const ownerIndices=new Int32Array(n),scalar=new Float64Array(n*STRIDE).fill(NaN),bands=new Float64Array(n*MAX_BANDS).fill(NaN),flags=new Uint16Array(n*3),neighborIndices=new Int32Array(n*MAX_NEAR).fill(-1),neighborValues=new Float64Array(n*MAX_NEAR*2).fill(NaN),variants=Array(n).fill(null);
 let row=0;const writeOwner=terrainOwnerWriter(index,seed);
 for(let start=0;start<n;start+=batchSize){
  const ids=visible.slice(start,start+batchSize);
  for(const id of ids){const node=writeOwner(id);
   assert(node.id===visible[row],'terrain owner order mismatch');ownerIndices[row]=byId.get(node.id);
   const r=visualRecipe(node),a=r?.m6?.affinity,sh=node.observers?.shape,g=node.geometry,coarse=index.lens==='coarse'?node.coarse:node.detail;
   let f=0;for(const [bit,yes] of [[0,node.valid===true],[1,node.notComparable===true],[2,!!g],[3,!!sh],[4,!!r?.m6],[5,!!a?.individual],[6,!!a?.contextual],[7,!!r?.micro],[8,!!r?.mosaic]])if(yes)f|=1<<bit;
   const ar=[node.x,node.y,node.z,node.palette,g?.spectralEntropy,g?.spectralCentroid,g?.spectralSpread,sh?.contrast,sh?.earlyLate,sh?.temporalSpread,r?.entropy,r?.spread,...keys.map(k=>a?.individual?.[k]),...keys.map(k=>a?.contextual?.[k]),a?.contextMix,r?.micro?.H,r?.micro?.P,r?.micro?.R,r?.mosaic?.evidence?.meanTV];
   assert(ar.length===STRIDE,'terrain scalar schema mismatch');scalar.set(ar.map(val),row*STRIDE);
   let bl=0;if((Array.isArray(coarse)||ArrayBuffer.isView(coarse))&&[8,32].includes(coarse.length)&&Array.from(coarse).every(x=>F(x)&&x>=0)){bl=coarse.length;bands.set(coarse,row*MAX_BANDS);}
   const near=a?.usedNeighbors??[];assert(Array.isArray(near)&&near.length<=MAX_NEAR,'terrain contextual witness bound');
   near.forEach((e,j)=>{assert(byId.has(e.id)&&F(e.d)&&e.d>=0&&e.d<=1&&F(e.influence)&&e.influence>0&&e.influence<=1,'terrain contextual witness');const k=row*MAX_NEAR+j;neighborIndices[k]=byId.get(e.id);neighborValues[2*k]=e.d;neighborValues[2*k+1]=e.influence;});
   flags[row*3]=f;const zone=zones.indexOf(node.zone??null);assert(zone>=0,'terrain zone');flags[row*3+1]=zone;flags[row*3+2]=bl|(near.length<<6);variants[row]=r?.mosaic?.variant??null;row++;
  }
 }
 assert(row===n,'terrain owner coverage incomplete');
 const macro=putMacro(macroPlan,allIds,byId),{memberRefs,groupRefs,...macroMeta}=macro;
 const meta={version:TERRAIN_INPUT_VERSION,rootToken,candidateToken,lens:index.lens,seed,totalOwners:n,allIds,variants,...macroMeta};
 const arrays={ownerIndices,scalar,bands,flags,neighborIndices,neighborValues,memberRefs,groupRefs},bytes=payloadBytes(meta,arrays);
 assert(bytes<=MAX_BYTES,'terrain typed transfer budget exceeded');
 return {meta,arrays,payloadBytes:bytes,digest:packetDigest(meta,arrays)};
}
const typed=(v,C,n)=>v instanceof C&&v.length===n&&v.buffer instanceof ArrayBuffer&&v.byteOffset===0&&v.byteLength===v.buffer.byteLength;
export function terrainTransferables(packet){const a=packet?.arrays;assert(a&&arrayNames.every(k=>ArrayBuffer.isView(a[k])&&a[k].buffer instanceof ArrayBuffer&&a[k].byteOffset===0&&a[k].byteLength===a[k].buffer.byteLength),'terrain transfer buffers');const buffers=arrayNames.map(k=>a[k].buffer);assert(new Set(buffers).size===buffers.length,'aliased terrain transfer buffers');return buffers;}
function unpackMacro(meta,arrays){
 if(meta.macroVersion===null){assert(!arrays.memberRefs.length&&!arrays.groupRefs.length&&!meta.regionalIntents.length&&!meta.arrangementIntents.length,'empty macro mismatch');return null;}
 const byMemberId=new Map(),acousticGroupIdById=new Map(),ids=meta.allIds,region=meta.regionalIntents,arrangement=meta.arrangementIntents;
 for(let i=0;i<arrays.memberRefs.length;i+=3){const [id,r,a]=arrays.memberRefs.subarray(i,i+3);assert(id>=0&&id<ids.length&&!byMemberId.has(ids[id])&&r>=-1&&r<region.length&&a>=-1&&a<arrangement.length&&(r>=0||a>=0),'macro member mapping');byMemberId.set(ids[id],{...(r>=0?{region:region[r]}:{}),...(a>=0?{arrangement:arrangement[a]}:{})});}
 for(let i=0;i<arrays.groupRefs.length;i+=2){const [id,g]=arrays.groupRefs.subarray(i,i+2);assert(id>=0&&id<ids.length&&!acousticGroupIdById.has(ids[id])&&g>=0&&g<meta.groupStrings.length,'macro acoustic mapping');acousticGroupIdById.set(ids[id],meta.groupStrings[g]);}
 return {version:meta.macroVersion,regionalIntents:region,arrangementIntents:arrangement,byMemberId,acousticGroupIdById};
}
/** Receiver checks version, expected pinned view, count/length/resource budget,
 * exact transfer digest and bounds. Digest detects accidental corruption, not
 * external data authenticity. The returned facade must only feed buildTerrain. */
export function decodeTerrainInput(packet,{token}={}){
 const {meta,arrays,payloadBytes:declared,digest}=packet??{};
 assert(meta?.version===TERRAIN_INPUT_VERSION&&HEX.test(meta.rootToken)&&meta.candidateToken===token&&HEX.test(token)&&['coarse','detail'].includes(meta.lens)&&I(meta.totalOwners)&&meta.totalOwners>=0&&meta.totalOwners<=MAX_ROWS&&arrays&&HEX.test(digest),'invalid/foreign terrain input');
 const n=meta.totalOwners,ids=meta.allIds,variants=meta.variants;
 assert(Array.isArray(ids)&&ids.length<=MAX_ROWS&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&id)&&Array.isArray(variants)&&variants.length===n&&variants.every(v=>v===null||typeof v==='string')&&n<=ids.length,'terrain metadata bounds');
 assert(meta.macroVersion===null||meta.macroVersion===M6_MACRO_VERSION,'unknown macro version');
 assert(Array.isArray(meta.regionalIntents)&&meta.regionalIntents.length<=240&&Array.isArray(meta.arrangementIntents)&&meta.arrangementIntents.length<=1440&&Array.isArray(meta.groupStrings)&&meta.groupStrings.length<=MAX_ROWS&&meta.groupStrings.every(x=>typeof x==='string'),'macro metadata bounds');
 assert(typed(arrays.ownerIndices,Int32Array,n)&&typed(arrays.scalar,Float64Array,n*STRIDE)&&typed(arrays.bands,Float64Array,n*MAX_BANDS)&&typed(arrays.flags,Uint16Array,n*3)&&typed(arrays.neighborIndices,Int32Array,n*MAX_NEAR)&&typed(arrays.neighborValues,Float64Array,n*MAX_NEAR*2)&&arrays.memberRefs instanceof Int32Array&&arrays.memberRefs.length%3===0&&arrays.memberRefs.length<=MAX_ROWS*3&&arrays.groupRefs instanceof Int32Array&&arrays.groupRefs.length%2===0&&arrays.groupRefs.length<=MAX_ROWS*2,'terrain typed lengths');
 terrainTransferables(packet);const actual=payloadBytes(meta,arrays);assert(actual===declared&&actual<=MAX_BYTES&&packetDigest(meta,arrays)===digest,'terrain transfer digest/budget mismatch');
 const seen=new Set(),nodes=[];
 for(let i=0;i<n;i++){
  const idIndex=arrays.ownerIndices[i],f=arrays.flags[i*3],z=arrays.flags[i*3+1],code=arrays.flags[i*3+2],len=code&63,nc=code>>6,v=arrays.scalar.subarray(i*STRIDE,(i+1)*STRIDE);
  assert(idIndex>=0&&idIndex<ids.length&&!seen.has(idIndex)&&z<zones.length&&!(f&~511)&&[0,8,32].includes(len)&&nc<=MAX_NEAR&&Array.from(v).every(x=>F(x)||Number.isNaN(x)),'terrain owner flags');seen.add(idIndex);
  const geom=mask(f,2)?{spectralEntropy:maybe(v[4]),spectralCentroid:maybe(v[5]),spectralSpread:maybe(v[6])}:null;
  const shape=mask(f,3)?{contrast:maybe(v[7]),earlyLate:maybe(v[8]),temporalSpread:maybe(v[9])}:null;
  const b=len?arrays.bands.slice(i*MAX_BANDS,i*MAX_BANDS+len):null;if(b)assert(Array.from(b).every(x=>F(x)&&x>=0),'terrain band payload');
  const node={id:ids[idIndex],x:maybe(v[0]),y:maybe(v[1]),z:maybe(v[2]),palette:maybe(v[3]),zone:zones[z],valid:mask(f,0),notComparable:mask(f,1),geometry:geom,observers:{shape},[meta.lens]:b};
  let projection=null;
  if(mask(f,4)){
   const weight=off=>Object.fromEntries(keys.map((k,j)=>[k,v[off+j]])),usedNeighbors=[];
   for(let j=0;j<nc;j++){const k=i*MAX_NEAR+j,id=arrays.neighborIndices[k],d=arrays.neighborValues[2*k],influence=arrays.neighborValues[2*k+1];assert(id>=0&&id<ids.length&&F(d)&&d>=0&&d<=1&&F(influence)&&influence>0&&influence<=1,'terrain neighbor payload');usedNeighbors.push({id:ids[id],d,influence});}
   projection={entropy:maybe(v[10]),spread:maybe(v[11]),m6:{version:'soundrium.visual-affinity.v0',affinity:{individual:mask(f,5)?weight(12):null,contextual:mask(f,6)?weight(16):null,contextMix:maybe(v[20]),usedNeighbors}},micro:mask(f,7)?{H:v[21],P:v[22],R:v[23]}:null,mosaic:mask(f,8)?{variant:variants[i],evidence:{meanTV:maybe(v[24])}}:null};
  }
  node.sceneIntent={version:SCENE_INTENT_VERSION,projection};nodes.push(node);
 }
 const m6MacroPlan=unpackMacro(meta,arrays);return {nodes,stats:{lens:meta.lens},...(m6MacroPlan?{m6MacroPlan}:{})};
}
