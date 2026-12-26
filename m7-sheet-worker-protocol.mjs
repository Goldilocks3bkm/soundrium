// Only derived, cloneable observation data. No recordings, storage, or UI.
export const SHEET_WORKER_PROTOCOL='soundrium.m7-region-worker.v1';
export function sheetWorkerModel(world){
 // The unchanged planners consume these fields; the original graph/ledger is
 // not sent (allEdges can be quadratic). Preserve typed arrays, Maps, and Sets.
 const {nodes,stats,m6MacroPlan,m7SheetWitnesses,m7X5RegionWitnesses,m7X5Version,m7R2Stage}=world;
 return {nodes,stats:{lens:stats?.lens},m6MacroPlan,m7SheetWitnesses,m7X5RegionWitnesses,m7X5Version,m7R2Stage};
}
export async function sheetTerrainDigest(terrain){
 const t=terrain?.userData,c=t?.terrainComposition,g=t?.supportedGroundMesh?.geometry;
 const entries=[g?.attributes?.position?.array,g?.index?.array,c?.meshHeights,c?.postGuardSupport,c?.cutMask];
 if(!t||!ArrayBuffer.isView(entries[0])||!ArrayBuffer.isView(entries[1])||!Number.isFinite(t.waterLevel)||!globalThis.crypto?.subtle)throw Error('sheet-terrain-digest-unavailable');
 const bytes=entries.map(a=>a?new Uint8Array(a.buffer,a.byteOffset,a.byteLength):new Uint8Array());
 const header=new TextEncoder().encode(JSON.stringify([SHEET_WORKER_PROTOCOL,t.waterLevel,t.style,c?.version??null,c?.grid??null,c?.bedY??null,entries.map(a=>a?[a.constructor.name,a.length]:null)]));
 const all=new Uint8Array(header.length+bytes.reduce((n,a)=>n+a.length,0));all.set(header);let i=header.length;for(const b of bytes){all.set(b,i);i+=b.length;}
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',all)),x=>x.toString(16).padStart(2,'0')).join('');
}
