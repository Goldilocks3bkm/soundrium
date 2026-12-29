// Lossless compact page core: shared provenance, exact canonical IDs, Float64
// numeric values, explicit validity/null flags. No approximation or rounding.
import {digest,equal,canonicalDId} from '../m11-g1-storage-bridge-research/manifest.mjs';
const assert=(x,m)=>{if(!x)throw Error('packed D core: '+m)};
const zones=[null,'ground','horizon','sky'],lenses=['coarse','detail'];
export const PACK='soundrium.g2.D.core-packed.v1';
const typed=(v,T,n)=>v instanceof T&&v.length===n&&v.every(Number.isFinite);
export function packCore(rows){
 assert(Array.isArray(rows)&&rows.length>0&&rows.length<=30,'page count');
 const n=rows.length,{sourceHash,comparisonDomain,rulerHash}=rows[0];
 const ids=[],spans=new Float64Array(n*2),spectra=new Float64Array(n*40),levels=new Float64Array(n*2),valid=new Uint8Array(n),position=new Float64Array(n*16),flags=new Uint8Array(n*10);
 for(let i=0;i<n;i++){
  const r=rows[i];assert(r.observationKind==='D'&&r.sourceHash===sourceHash&&r.comparisonDomain===comparisonDomain&&r.rulerHash===rulerHash&&r.id===canonicalDId(sourceHash,r.startFrame,r.endFrame),'shared provenance');
  ids.push(r.id);spans.set([r.startFrame,r.endFrame],i*2);
  assert(r.coarse.length===8&&r.detail.length===32,'spectra');spectra.set(r.coarse,i*40);spectra.set(r.detail,i*40+8);
  levels.set([r.rms,r.peak],i*2);valid[i]=Number(r.valid);
  for(let lens=0;lens<2;lens++){
   const v=r.positions[lenses[lens]],k=i*16+lens*8,f=i*10+lens*5,coords=[v.x,v.y,v.z,v.palette];
   const nil=coords.every(x=>x===null);assert(nil||coords.every(Number.isFinite),'position null/finite tuple');
   assert(zones.includes(v.zone),'zone');position.set(nil?[0,0,0,0]:coords,k);
   flags.set([Number(nil),Number(v.notComparable),Number(v.displayClamped),zones.indexOf(v.zone),Number(v.geometry!==null)],f);
   if(v.geometry){const g=v.geometry;position.set([g.seed,g.spectralCentroid,g.spectralEntropy,g.spectralSpread],k+4);}
  }
 }
 const packed={format:PACK,count:n,sourceHash,comparisonDomain,rulerHash,ids,spans,spectra,levels,valid,position,flags};
 assert(equal(unpackCore(packed),rows),'roundtrip');return packed;
}
export function unpackCore(p){
 const n=p?.count;assert(p?.format===PACK&&Number.isSafeInteger(n)&&n>0&&n<=30&&Array.isArray(p.ids)&&p.ids.length===n&&new Set(p.ids).size===n,'shape');
 assert(typed(p.spans,Float64Array,n*2)&&typed(p.spectra,Float64Array,n*40)&&typed(p.levels,Float64Array,n*2)&&typed(p.valid,Uint8Array,n)&&typed(p.position,Float64Array,n*16)&&typed(p.flags,Uint8Array,n*10),'typed layouts');
 assert(/^[a-f0-9]{64}$/.test(p.sourceHash)&&typeof p.comparisonDomain==='string'&&/^[a-f0-9]{64}$/.test(p.rulerHash),'provenance');
 return Array.from({length:n},(_,i)=>{
  const startFrame=p.spans[i*2],endFrame=p.spans[i*2+1],id=p.ids[i],positions={};
  assert(Number.isSafeInteger(startFrame)&&Number.isSafeInteger(endFrame)&&startFrame>=0&&endFrame>startFrame&&id===canonicalDId(p.sourceHash,startFrame,endFrame)&&p.valid[i]<=1,'ID/span/valid');
  for(let lens=0;lens<2;lens++){
   const k=i*16+lens*8,f=i*10+lens*5,flag=p.flags.subarray(f,f+5);assert([flag[0],flag[1],flag[2],flag[4]].every(x=>x<=1)&&flag[3]<zones.length,'position flags');
   const q=p.position.subarray(k,k+8),nil=flag[0]===1;
   positions[lenses[lens]]={x:nil?null:q[0],y:nil?null:q[1],z:nil?null:q[2],zone:zones[flag[3]],palette:nil?null:q[3],notComparable:!!flag[1],displayClamped:!!flag[2],geometry:flag[4]?{seed:q[4],spectralCentroid:q[5],spectralEntropy:q[6],spectralSpread:q[7]}:null};
  }
  return {id,storageKey:JSON.stringify(['D',p.sourceHash,p.comparisonDomain,startFrame,endFrame]),observationKind:'D',sourceHash:p.sourceHash,comparisonDomain:p.comparisonDomain,startFrame,endFrame,rulerHash:p.rulerHash,coarse:Array.from(p.spectra.subarray(i*40,i*40+8)),detail:Array.from(p.spectra.subarray(i*40+8,(i+1)*40)),valid:!!p.valid[i],rms:p.levels[i*2],peak:p.levels[i*2+1],positions};
 });
}
export async function packedReceipt(p){
 const n=p.count;unpackCore(p);const {spans,spectra,levels,valid,position,flags,...meta}=p;
 const length=new TextEncoder().encode(JSON.stringify(meta)).byteLength+[spans,spectra,levels,valid,position,flags].reduce((s,x)=>s+x.byteLength,0);
 return {format:PACK,length,sha:await digest(p),count:n}; // logical packed bytes, not disk allocation
}
