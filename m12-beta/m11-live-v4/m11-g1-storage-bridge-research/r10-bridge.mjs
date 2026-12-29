// Real archived validators, read-only. QA-only old DB name supplied by manifest.mjs.
import {validateWorldSnapshot,validateRecordedAsset,validateProjectMetadata,worldCompatibility} from '../../world-backup.mjs';
import {digest,prepareSource,canonicalDId,equal} from './manifest.mjs';
import {compileLayeredWorld} from '../../layered-world.mjs';
const assert=(x,m)=>{if(!x)throw Object.assign(Error(m),{code:'corrupt'})};
export async function verifyArchivedR10(snapshot){
 const {meta,rows}=snapshot;
 assert(meta&&Array.isArray(meta.assetOrder)&&Array.isArray(rows),'legacy schema');
 const map=new Map(rows.map(a=>[a.hash,a]));
 assert(map.size===rows.length&&meta.assetOrder.length===rows.length,'legacy asset keys');
 const ordered=meta.assetOrder.map(h=>{const a=map.get(h);assert(a,'legacy missing asset');return a});
 if(!ordered.length){validateProjectMetadata(meta,[]);return {assets:[],meta:structuredClone(meta)};}
 const normalized=await validateWorldSnapshot({meta,assets:ordered},{includeIntegrity:true});
 for(let i=0;i<ordered.length;i++){
  const a=ordered[i],b=normalized.assets[i];
  assert(a.hash===b.hash&&a.file.size===b.file.size&&equal(a.integrity,b.integrity),'R10 integrity mismatch');
  assert(equal(a.analysis,b.analysis),'R10 analysis normalization mismatch');
 }
 // Original raw meta stays available (no rewrite); normalized validated projection is separate.
 return {assets:normalized.assets,meta:normalized.meta,rawMeta:structuredClone(meta),compatibility:worldCompatibility(normalized.meta)};
}
export async function prepareR10Source(asset,{calibrationByDomain,occurrenceId}){
 const checked=await validateRecordedAsset(asset,{includeIntegrity:true});
 const a=checked.analysis;
 const rows=a.fragments.map(f=>({...f,sourceHash:checked.hash}));
 const domain=rows[0]?.comparisonDomain;
 assert(typeof domain==='string'&&rows.every(f=>f.comparisonDomain===domain),'D domain missing/mixed');
 assert(calibrationByDomain&&Object.hasOwn(calibrationByDomain,domain),'frozen R10 ruler required');
 const rulerHash=await digest(calibrationByDomain[domain]);
 const {world,calibrationByDomain:got}=compileLayeredWorld(rows,{lens:'detail',calibrationByDomain,seed:177});
 assert(equal(got[domain],calibrationByDomain[domain]),'calibration refit refused in bridge');
 const records=rows.map((f,i)=>{
  const n=world.nodes[i];assert(f.id===canonicalDId(checked.hash,f.startFrame,f.endFrame)&&f.id===n.id,'R10 canonical ID');
  return {...f,core:{x:n.x,y:n.y,z:n.z,notComparable:n.notComparable,distribution8:f.coarse,distribution32:f.detail,valid:f.valid}};
 });
 return prepareSource({file:checked.file,hash:checked.hash,rate:a.sampleRate,frames:a.frameCount,domain,rulerHash,observations:records,occurrenceId,observationKind:'D',metadata:{name:checked.name,analysisHeader:Object.fromEntries(Object.entries(a).filter(([k])=>k!=='fragments')),integrity:checked.integrity,provenance:checked.provenance??null}});
}
