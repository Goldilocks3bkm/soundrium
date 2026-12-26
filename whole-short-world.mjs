// M3.7 candidate, pure range planning / validation / independent map.
// No source mutation, no synthetic observations, no audio output.
export const WHOLE_SHORT_VERSION='soundrium.whole-short-world.v1';
export const MAX_MAP_POINTS=360, MAX_PAGE_POINTS=120, MAX_RESIDENT_PAGES=4;
const scales=[50,250], isInt=Number.isSafeInteger;
const assert=(condition,message)=>{if(!condition)throw new Error(message)};
const hashOK=h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h);
const key=(h,s,a,b)=>h+':'+s+'ms:'+a+':'+b;
const count=(rate,frames,ms)=>Math.floor(frames*1000/(rate*ms));
const bound=(rate,ms,i)=>Math.floor(i*rate*ms/1000);
function source(asset,ms){
 const a=asset?.analysis;
 assert(scales.includes(ms)&&a&&hashOK(asset.hash)&&a.hash===asset.hash&&isInt(a.sampleRate)&&a.sampleRate>0&&isInt(a.frameCount)&&a.frameCount>0,'Invalid source or scale');
 return {hash:asset.hash,rate:a.sampleRate,frames:a.frameCount,channels:a.channels,windows:count(a.sampleRate,a.frameCount,ms)};
}
// Entire project index: exact support addresses, not estimates/numeric measurements.
// All missing rows are unknown. The sub-50 residual belongs to existing short ledger.
export function inventory(assets,ms,{measurements=new Map()}={}){
 const seen=new Set(),out=[];
 for(const asset of assets){
  const s=source(asset,ms);assert(!seen.has(s.hash),'Duplicate source');seen.add(s.hash);
  const stored=new Map((asset.analysis.shortLedger?.scales?.[ms]?.observations??[]).map(r=>[r.id,r]));
  for(let i=0;i<s.windows;i++){
   const startFrame=bound(s.rate,ms,i),endFrame=bound(s.rate,ms,i+1),id=key(s.hash,ms,startFrame,endFrame),row=stored.get(id)??measurements.get(id);
   out.push({id,sourceHash:s.hash,scaleMs:ms,index:i,startFrame,endFrame,sourceRate:s.rate,parented:endFrame<=Math.floor(s.frames/s.rate)*s.rate,status:row?'measured':'unknown',persisted:stored.has(id)});
  }
 }
 return out;
}
// Pages align to original source windows rather than arbitrary range edges.
export function planPages(asset,ms,{first=0,last=null,pageSize=MAX_PAGE_POINTS}={}){
 const s=source(asset,ms);last=last??s.windows;
 assert([first,last,pageSize].every(isInt)&&first>=0&&last>=first&&last<=s.windows&&pageSize>0&&pageSize<=MAX_PAGE_POINTS,'Invalid page bounds');
 const pages=[];
 for(let i=first;i<last;i+=pageSize){
  const j=Math.min(i+pageSize,last);
  pages.push({sourceHash:s.hash,scaleMs:ms,first:i,last:j,count:j-i,range:{startFrame:bound(s.rate,ms,i),endFrame:bound(s.rate,ms,j)}});
 }
 return pages;
}
export function verifyPage(asset,page,result,{observerVersion}={}){
 const s=source(asset,page.scaleMs),m=result?.manifest,rows=result?.scales?.[page.scaleMs]?.observations;
 assert(page.sourceHash===s.hash&&page.count===page.last-page.first&&page.count<=MAX_PAGE_POINTS&&page.first>=0&&page.last<=s.windows&&page.first<page.last,'Page identity mismatch');
 assert(page.range.startFrame===bound(s.rate,page.scaleMs,page.first)&&page.range.endFrame===bound(s.rate,page.scaleMs,page.last),'Page support mismatch');
 assert(result.version===observerVersion&&result.hash===s.hash&&result.sourceRate===s.rate&&result.frameCount===s.frames&&result.channels===s.channels&&m?.originalSha256===s.hash&&m?.complete===true&&m.wholeSource===false&&m.requestedRangeFrames?.[0]===page.range.startFrame&&m.requestedRangeFrames?.[1]===page.range.endFrame&&m.scales?.length===1&&m.scales[0]===page.scaleMs&&rows?.length===page.count,'Unverified analysis result');
 const known=new Set(asset.analysis.fragments.map(r=>r.id));
 return rows.map((row,i)=>{
  const start=bound(s.rate,page.scaleMs,page.first+i),end=bound(s.rate,page.scaleMs,page.first+i+1);
  const parentId=end<=Math.floor(s.frames/s.rate)*s.rate?s.hash+':'+Math.floor(start/s.rate)*s.rate+':'+(Math.floor(start/s.rate)+1)*s.rate:null;
  assert(row.id===key(s.hash,page.scaleMs,start,end)&&row.sourceHash===s.hash&&row.scaleMs===page.scaleMs&&row.startFrame===start&&row.endFrame===end&&row.numericOnly===false&&row.support?.startFrame===start&&row.support?.endFrame===end&&row.support?.sourceRate===s.rate&&row.support?.nominalScaleMs===page.scaleMs&&row.support?.sourceHash===s.hash,'Incomplete/foreign short observation');
  assert(Array.isArray(row.parents)&&(parentId?known.has(parentId)&&row.parents.length===1&&row.parents[0].id===parentId&&row.parents[0].relation==='contained-in-parent':row.parents.length===0),'Invalid parent membership');
  return row;
 });
}
// Strict measured rows only. Fixed calibrations supplied separately from legacy short-world.
// Caller MUST pass rows selected by explicit range (not a quiet downsample).
// Unknown rows are returned only in ledger status; never turned into positions/edges.
export function compileSelection(selection,measurements,{scaleMs,lens='detail',calibrationByDomain={},hiddenSourceHashes=[],compileLayeredWorld,multiscaleDistance,seed=177}={}){
 assert(Array.isArray(selection)&&selection.length<=MAX_MAP_POINTS&&scales.includes(scaleMs)&&measurements instanceof Map&&typeof compileLayeredWorld==='function'&&typeof multiscaleDistance==='function','Invalid or over-budget selection');
 const fragments=[],coverage=[],ids=new Set();
 for(const slot of selection){
  assert(slot.scaleMs===scaleMs&&!ids.has(slot.id),'Mixed scale/duplicate');ids.add(slot.id);
  const row=measurements.get(slot.id);
  if(!row){coverage.push({...slot,status:'unknown',reason:'not measured or not resident'});continue}
  assert(row.id===slot.id&&row.sourceHash===slot.sourceHash&&row.startFrame===slot.startFrame&&row.endFrame===slot.endFrame&&row.scaleMs===scaleMs&&row.numericOnly===false,'Foreign measurement');
  const valid=multiscaleDistance(row,row,'texture-detail')===0&&multiscaleDistance(row,row,'texture-coarse')===0;
  const status=valid?'located':row.level?.valid===true&&row.level?.silence===true?'observed-silence':'unavailable';
  coverage.push({...slot,status,reason:valid?null:row.texture?.reason??'undefined comparison'});
  const domain=JSON.stringify([WHOLE_SHORT_VERSION,scaleMs,row.texture?.domain??'undefined-texture']);
  fragments.push({id:row.id,sourceHash:row.sourceHash,scaleMs,startFrame:row.startFrame,endFrame:row.endFrame,start:row.start,end:row.end,sourceRate:row.support.sourceRate,parents:row.parents,measurementId:row.id,numericOnly:false,comparisonDomain:domain,measurementDomain:row.comparisonDomain,valid,detail:valid?row.texture.detail:null,coarse:valid?row.texture.coarse:null,rmsDb:row.level?.rmsDb??null,shortState:status,shortOnly:true});
 }
 const result=compileLayeredWorld(fragments,{lens,calibrationByDomain,hiddenSourceHashes,seed});
 return {...result,coverage,stats:{selected:selection.length,measured:fragments.length,unknown:selection.length-fragments.length,located:coverage.filter(s=>s.status==='located').length,
  maxPairsPerLens:selection.length*(selection.length-1)/2,scope:'selection only; all outside pairs not evaluated',projection:'independent range map, distinct from stored parentless map and 1s'}};
}
