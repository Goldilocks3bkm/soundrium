// A minimal deterministic ZIP32 store-only package with the *exact saved
// revision body* and an independent SHA. No original PCM, no external network,
// no automatic sending, no reserialization of the body.
import {decodeWorldRevisionBytes} from './world-revision-contract.mjs';
import {VERSION as SPECTRAL_VERSION,spectralSHA,MAX_BYTES as SPECTRAL_MAX} from './spectral-evidence.mjs';
import {VERSION as CHRONOLOGY_VERSION,MAX_BYTES as CHRONOLOGY_MAX} from './capture-chronology.mjs';
import {verifyTerrainSidecar,terrainBodyBytes} from './terrain-sidecar.mjs';
import {checkAbort} from '../long-source-io.mjs';
const enc=new TextEncoder(),MAX=0xffffffff,need=(v,m)=>{if(!v)throw Error(m)};
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
async function crc32(b,signal){let c=0xffffffff;for(let i=0;i<b.length;i++){c=crcTable[(c^b[i])&255]^(c>>>8);if(i>0&&i%1048576===0){checkAbort(signal);await new Promise(r=>setTimeout(r,0));}}return (c^0xffffffff)>>>0;}
function head(n){const bytes=new Uint8Array(n),v=new DataView(bytes.buffer);return {bytes,u16:(o,x)=>v.setUint16(o,x,true),u32:(o,x)=>v.setUint32(o,x,true)};}
async function zipStore(items,signal){
 const parts=[],central=[];let offset=0,size=0;
 for(const [name,b] of items){checkAbort(signal);need(/^[a-zA-Z0-9_.-]+$/.test(name)&&b instanceof Uint8Array&&b.length<MAX,'world export resource bound');
  const n=enc.encode(name),crc=await crc32(b,signal);need(offset+30+n.length+b.length<MAX,'ZIP32 bound');
  const l=head(30);l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0);l.u16(8,0);l.u16(12,33);l.u32(14,crc);l.u32(18,b.length);l.u32(22,b.length);l.u16(26,n.length);
  const c=head(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(12,0);c.u16(14,33);c.u32(16,crc);c.u32(20,b.length);c.u32(24,b.length);c.u16(28,n.length);c.u32(42,offset);
  parts.push(l.bytes,n,b);central.push(c.bytes,n);offset+=30+n.length+b.length;size+=46+n.length;
 }
 need(offset+size+22<MAX&&items.length<=65535,'ZIP32 total bound');const end=head(22);end.u32(0,0x06054b50);end.u16(8,items.length);end.u16(10,items.length);end.u32(12,size);end.u32(16,offset);
 return new Blob([...parts,...central,end.bytes],{type:'application/zip'});
}
export async function makeWorldExport({bodyBytes,revisionHash,version},{signal,spectral=null,chronology=null,terrain=null}={}){
 const p=await decodeWorldRevisionBytes(bodyBytes,revisionHash);need(p.version===version,'world export version mismatch');checkAbort(signal);
 const manifest={version:'soundrium.m12.world-export.v1',worldRevision:revisionHash,bodyVersion:version,bodyFile:'world.body.json',sha256File:'world.body.sha256',bodyBytes:bodyBytes.length,sourceCount:p.sourceEvidence.length,scaleSeconds:p.layers.map(l=>l.scaleSeconds),rawAudioIncluded:false,containsObservationMetadata:true,verification:'SHA-256 on exact world.body.json bytes before parsing; do not reserialize'};
 const items=[['world.body.json',bodyBytes],['world.body.sha256',enc.encode(revisionHash+'  world.body.json\n')]];
 if(spectral){need(spectral.version===SPECTRAL_VERSION&&spectral.worldRevision===revisionHash&&spectral.bodyBytes instanceof Uint8Array&&spectral.bodyBytes.length<=SPECTRAL_MAX&&await spectralSHA(spectral.bodyBytes)===spectral.sha256,'spectral export proof mismatch');
  const evidence=JSON.parse(new TextDecoder().decode(spectral.bodyBytes));need(evidence.version===SPECTRAL_VERSION&&evidence.worldRevision===revisionHash&&evidence.rawAudioIncluded===false,'spectral export revision mismatch');
  manifest.spectralEvidence={version:spectral.version,bodyFile:'spectral.body.json',sha256File:'spectral.body.sha256',sha256:spectral.sha256,bodyBytes:spectral.bodyBytes.length};
  items.push(['spectral.body.json',spectral.bodyBytes],['spectral.body.sha256',enc.encode(spectral.sha256+'  spectral.body.json\n')]);
 }
 if(chronology){need(chronology.version===CHRONOLOGY_VERSION&&chronology.worldRevision===revisionHash&&chronology.bodyBytes instanceof Uint8Array&&chronology.bodyBytes.length<=CHRONOLOGY_MAX&&await spectralSHA(chronology.bodyBytes)===chronology.sha256,'chronology export proof mismatch');
  const evidence=JSON.parse(new TextDecoder().decode(chronology.bodyBytes));need(evidence.version===CHRONOLOGY_VERSION&&evidence.worldRevision===revisionHash&&evidence.rawAudioIncluded===false,'chronology export revision mismatch');
  manifest.captureChronology={version:chronology.version,bodyFile:'chronology.body.json',sha256File:'chronology.body.sha256',sha256:chronology.sha256,bodyBytes:chronology.bodyBytes.length};
  items.push(['chronology.body.json',chronology.bodyBytes],['chronology.body.sha256',enc.encode(chronology.sha256+'  chronology.body.json\n')]);
 }
 if(terrain){need(await verifyTerrainSidecar(p,terrain),'terrain companion mismatch');const bytes=terrainBodyBytes(terrain.body);manifest.terrainIntent={version:terrain.version,...(terrain.body.skyVersion?{skyRecipeVersion:terrain.body.skyVersion}:{}),bodyFile:'terrain.body.json',sha256File:'terrain.body.sha256',sha256:terrain.sha256,bodyBytes:bytes.length};items.push(['terrain.body.json',bytes],['terrain.body.sha256',enc.encode(terrain.sha256+'  terrain.body.json\n')]);}
 items.push(['manifest.json',enc.encode(JSON.stringify(manifest,null,2)+'\n')]);const blob=await zipStore(items,signal);
 checkAbort(signal);return {revisionHash,filename:'Soundrium-world-'+revisionHash.slice(0,16)+'.zip',blob,manifest};
}
