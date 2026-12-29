// Optional explicit local export. Only verified journal acquisition origin
// timestamps, never file mtime/import order or inferred revisits.
import {pageDigest} from '../m11-live-v4/m11-g2-long-research/paged-source.mjs';
import {checkAbort} from '../long-source-io.mjs';
import {spectralSHA} from './spectral-evidence.mjs';
export const VERSION='soundrium.m12.capture-chronology.v1',MAX_BYTES=16*1024*1024;
const need=(v,m)=>{if(!v)throw Error(m)},enc=new TextEncoder();
export async function buildCaptureChronology(api,{revisionHash,signal,onProgress,maxBytes=MAX_BYTES}={}){
 need(Number.isSafeInteger(maxBytes)&&maxBytes>0&&maxBytes<=MAX_BYTES,'chronology export bound');
 const packet=await api.readCurrentWorld(),cat=await api.catalog();need(packet?.revisionHash===revisionHash&&cat.head===revisionHash,'世界版が変わりました。');
 const world=new Map(packet.sourceEvidence.map(s=>[s.sourceHash,s])),sources=new Map(cat.sources.map(s=>[s.sourceHash,s])),entries=[];
 const occurrences=cat.occurrences.filter(o=>world.has(o.sourceHash));let bytes=0;for(let i=0;i<occurrences.length;i++){
  checkAbort(signal);const o=occurrences[i],ev=world.get(o.sourceHash),s=sources.get(o.sourceHash);need(s?.evidenceRoot===ev.evidenceRoot,'capture source evidence changed');
  const proof=await api.verifiedCaptureChronology(o,s,{signal});
  const row={occurrenceHash:(await pageDigest(['occurrence',o.key])).sha,sourceHash:o.sourceHash,evidenceRoot:ev.evidenceRoot,...proof,visitEvidence:false};
  bytes+=enc.encode(JSON.stringify(row)).length+1;need(bytes<=maxBytes,'録音日時の同梱容量を超えました。');entries.push(row);onProgress?.({done:i+1,total:occurrences.length});
 }
 entries.sort((a,b)=>a.occurrenceHash.localeCompare(b.occurrenceHash));
 const body={version:VERSION,worldRevision:revisionHash,catalogRevision:cat.revision,rawAudioIncluded:false,policy:'Verified journal acquisition start in Unix milliseconds, not a trusted wall-clock calibration. Imported recording time is unknown unless independently verified; no visit or chronology inferred from similarity, import order or duplicated source hash. Occurrences come from the export catalog revision, independently of numeric world state.',entries};
 const bodyBytes=enc.encode(JSON.stringify(body));need(bodyBytes.length<=maxBytes,'録音日時の同梱容量を超えました。');
 const sha256=await spectralSHA(bodyBytes),after=await api.catalog();checkAbort(signal);need(after.head===revisionHash&&after.revision===cat.revision,'録音の一覧または世界版が変わりました。');
 return {version:VERSION,worldRevision:revisionHash,bodyBytes,sha256};
}
