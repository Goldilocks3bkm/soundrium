// A read-only accounting projection. Each support belongs to its own scale;
// counts do not add observations together or reinterpret unknowns as silence.
export function summarizeWorldCoverage(packet){
 const scales=new Map(),rates=new Map((packet?.sourceEvidence??[]).map(s=>[s.sourceHash,s.rate]));
 for(const row of packet?.support??[]){
  const group=scales.get(row.scaleSeconds)??{scale:row.scaleSeconds,observed:0,unobserved:0,observedSeconds:0,unobservedSeconds:0};
  const rate=rates.get(row.sourceHash),seconds=(row.endFrame-row.startFrame)/rate;
  if(!Number.isFinite(seconds)||seconds<=0)continue;
  if(row.state==='observed'){group.observed++;group.observedSeconds+=seconds;}
  else{group.unobserved++;group.unobservedSeconds+=seconds;}
  scales.set(row.scaleSeconds,group);
 }
 let knownSeconds=0,fringeSeconds=0,gapSeconds=0,unknownTails=0;
 for(const s of packet?.coverage??[]){
  const rate=rates.get(s.sourceHash);if(!Number.isFinite(rate)||rate<=0)continue;
  knownSeconds+=Number(s.knownFrames)/rate;fringeSeconds+=Number(s.knownFringeFrames)/rate;gapSeconds+=Number(s.unobservedFrames)/rate;if(s.unknownTail)unknownTails++;
 }
 return {scales:[...scales.values()].sort((a,b)=>a.scale-b.scale),knownSeconds,fringeSeconds,gapSeconds,unknownTails};
}
