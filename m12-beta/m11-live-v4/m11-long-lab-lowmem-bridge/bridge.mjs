import {getOriginalSpan} from "../lab-store.mjs";
import {openLabProvider} from './lab-provider.mjs';
import {buildReservoirWorld} from './reservoir-world.mjs';
import {registryTransferables} from '../m11-g1-lowmem-reservoir-research/owner-registry.mjs';
import {terrainTransferables} from '../m11-g1-single-world-research/terrain-input.mjs';
export {decodeOwnerRegistry,registryTransferables} from '../m11-g1-lowmem-reservoir-research/owner-registry.mjs';
export {decodeTerrainInput,terrainTransferables} from '../m11-g1-single-world-research/terrain-input.mjs';
const assert=(x,m)=>{if(!x)throw Error(m)};
export const LAB_BRIDGE_VERSION='soundrium.m11.long.lab-lowmem-bridge.v1';
export async function openLowmemWorld(factory,snapshot,{lens='detail',hiddenSourceHashes=snapshot.legacy.meta?.hiddenSourceHashes??[],signal,timeout,onPage,detailCachePolicy,referenceJournal,onRawProgress,leaseMs,coldProof}={}){
 const p=await openLabProvider(factory,snapshot,{signal,timeout,referenceJournal,onRawProgress,leaseMs,coldProof}),h=await buildReservoirWorld(p,{lens,hiddenSourceHashes,signal,onPage,detailCachePolicy}),manifest=h.manifest(),token=manifest.candidateToken,rootToken=manifest.rootToken;
 assert(rootToken===snapshot.root&&manifest.totalRows===snapshot.count,'lowmem snapshot scope changed');
 await p.assertStrongPinned();
 const check=async t=>{assert(t===token,'stale or foreign lowmem view');await p.assertStrongPinned();};
 const summary=()=>({version:LAB_BRIDGE_VERSION,token,rootToken,lens,totalRows:manifest.totalRows,visibleRows:manifest.visibleRows,graph:structuredClone(manifest.graph),stats:structuredClone(manifest.baseStats),archive:structuredClone(manifest.archive),macro:structuredClone(manifest.macroStats),resident:structuredClone(manifest.resident),cache:h.detailCacheStats({token}),diagnosticOnly:true});
 return Object.freeze({summary,manifest:()=>h.manifest(),assertPinned:()=>p.assertStrongPinned(),
  async assertAdoption({token:t,rootToken:r}={}){assert(r===rootToken&&t===token,'stale or foreign lowmem root or token');const rawProof=await p.assertAdoptionPinned();return {token,rootToken,state:'strong-pinned',rawProof};},
  async renderPackets({token:t}={}){await check(t);const registry=h.ownerRegistry({token}),terrainPacket=h.terrainInput({token});await check(t);return {version:LAB_BRIDGE_VERSION,token,rootToken,registry,terrainPacket,summary:summary()};},
  async ownerRegistry({token:t}={}){await check(t);const data=h.ownerRegistry({token});await check(t);return data;},
  async terrainPacket({token:t}={}){await check(t);const data=h.terrainInput({token});await check(t);return data;},
  async nearPage({token:t,id,...q}={}){await check(t);const data=h.nearPage({token,id,...q});await check(t);return data;},
  async artPage({token:t,ids}={}){await check(t);const data=await h.artPage({token,ids});await check(t);return data;},
  async archivePage({token:t,...q}={}){await check(t);const data=h.archivePage({token,...q});await check(t);return data;},
  async macroPage({token:t,...q}={}){await check(t);const data=h.macroPage({token,...q});await check(t);return data;},
  leaseStatus:()=>p.leaseStatus(),close:()=>p.close(),
  async originalSpan({token:t,id,sourceHash,startFrame,endFrame}={}){await check(t);assert(p.leaseStatus().state==='raw-adoption-verified','raw adoption proof required before selected span');let blob;
   if(snapshot.legacy.assets.some(a=>a.hash===sourceHash))blob=await getOriginalSpan(factory,snapshot,{id,sourceHash,startFrame,endFrame},{signal,timeout,referenceJournal});
   else blob=await p.originalSpan(id,sourceHash,startFrame,endFrame);
   await check(t);return {token,rootToken,id,sourceHash,startFrame,endFrame,blob,scope:'selected-original-span-reverified'};
  },
  clearDetailCache:()=>h.clearDetailCache({token})
 });
}
export function renderTransferables(result){
 const list=[...registryTransferables(result.registry),...terrainTransferables(result.terrainPacket)];assert(new Set(list).size===list.length,'unexpected shared render buffer');return list;
}
