// Research content digest, not a formal terrain/geometric or acoustic proof.
// Uses the existing canonical feature grammar, preserving signed zero and
// exact serialized values. New immutable art candidates hash once per Worker;
// old candidate hashes are keyed on exact frozen object identity.
import {canonicalObservationData} from './m10-live-observation-store.mjs';
export const LIVE_ART_CONTENT_DIGEST_VERSION='soundrium.live-art-content-digest.v2';
const encoder=new TextEncoder(),assert=(x,m)=>{if(!x)throw Error(m)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
export function createLiveArtContentDigestCache({reuseImmutable=true}={}){
 const cache=new WeakMap();
 async function describe(art,head,{guard=()=>{}}={}){
  assert(art?.version==='soundrium.live-world-art.v1'&&art.projectionOnly===true&&Array.isArray(art.candidates)&&Array.isArray(art.occurrenceStates)&&head&&head.observationCount===art.occurrenceStates.length&&head.sessionId===art.sourceSupport.sessionId&&head.epoch===art.sourceSupport.epoch&&head.analyzedThroughFrame===art.sourceSupport.canonicalThroughFrame&&hash(head.root)&&hash(head.metadataDigest),'Invalid candidate content support');
  let hashedCandidates=0,reusedCandidates=0,newCanonicalCandidateBytes=0,totalCanonicalCandidateBytes=0;const refs=[];
  for(const candidate of art.candidates){
   guard();assert(candidate&&typeof candidate.occurrenceId==='string','Missing candidate identity');
   let h=reuseImmutable?cache.get(candidate):null;
   if(!h){
    if(reuseImmutable)assert(Object.isFrozen(candidate),'Expected immutable candidate for reusable digest');
    const bytes=encoder.encode(canonicalObservationData(candidate));h={digest:await digest(bytes),bytes:bytes.byteLength};guard();
    if(reuseImmutable)cache.set(candidate,h);hashedCandidates++;newCanonicalCandidateBytes+=h.bytes;
   }else reusedCandidates++;
   totalCanonicalCandidateBytes+=h.bytes;refs.push({occurrenceId:candidate.occurrenceId,...h});
  }
  const ids=art.occurrenceStates.filter(x=>x.status==='candidate').map(x=>x.occurrenceId);
  assert(refs.length===ids.length&&refs.every((r,i)=>r.occurrenceId===ids[i]),'Candidate digest membership mismatch');
  // Visual commit history (priorCount/added IDs) is deliberately excluded;
  // identical complete content under exact observation head has same digest.
  const value={version:LIVE_ART_CONTENT_DIGEST_VERSION,artVersion:art.version,sourceKey:art.sourceKey,lens:art.lens,appearance:art.appearance,scope:art.scope,observedHead:head,sourceSupport:art.sourceSupport,ruler:art.ruler,rulerStatus:art.rulerStatus,rank:art.rank,geometryEligible:art.geometryEligible,occurrenceStates:art.occurrenceStates,candidateRefs:refs,held:art.held};
  const candidateContentRoot=await digest(encoder.encode(canonicalObservationData(value)));guard();
  return {version:LIVE_ART_CONTENT_DIGEST_VERSION,candidateContentRoot,observedRoot:head.root,nativeJournalRoot:art.sourceSupport.verifiedRoot,hashedCandidates,reusedCandidates,newCanonicalCandidateBytes,totalCanonicalCandidateBytes,candidateCount:refs.length};
 }
 return {describe};
}
