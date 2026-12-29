// Research-only private resident D row. Raw/full detail stays in verified
// page store. No observer version changes or invented missing values.
import {observeStructure} from '../../observer-structure.mjs';
import {compileWorld} from '../../world-field.mjs';
import {measurementDefinition} from '../m11-g2-long-research/measurement-page.mjs';
import {equal} from '../m11-g1-storage-bridge-research/manifest.mjs';
export const RESIDENT_VERSION='soundrium.g1.D.resident-witness.research.v1';
const assert=(c,m)=>{if(!c)throw Error(m)},I=Number.isSafeInteger,F=Number.isFinite,HEX=/^[a-f0-9]{64}$/;
const lenses=['coarse','detail'];
const shapeFields=['version','supportSeconds','windowCount','windowSeconds','relativeRms','peakRms','peakIndex','temporalCentroid','temporalSpread','contrast','earlyLate'];
const motionFields=['version','supportSeconds','windowFrames','hopFrames','validPairs','meanTV','netCentroidChange'];
const morphFields=['version','H','P','R'];
const rawFields=['id','comparisonDomain','startFrame','endFrame','start','end','rms','rmsDb','peak','referenceOverFraction','coarse','detail','valid','reason','centroid','support','gapBefore','gapAfter','gapWithin','partial','missing','deviceMuted','visitGroup','visitGroupConfirmed'];
const select=(o,keys)=>o==null?null:Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,structuredClone(o[k])]));
export function normalizedDetail(detail,source){
 const rate=source.header.sampleRate,hash=source.sourceHash;
 assert(detail&&HEX.test(hash)&&I(rate)&&rate>0&&detail.id===hash+':'+detail.startFrame+':'+detail.endFrame&&detail.numericOnly!==true&&detail.endFrame-detail.startFrame===rate&&detail.startFrame%rate===0&&detail.endFrame<=source.header.frameCount&&detail.start===detail.startFrame/rate&&detail.end===detail.endFrame/rate&&detail.comparisonDomain===source.domain&&source.domain===measurementDefinition(rate).comparisonDomain,'canonical full D detail mismatch');
 return {...detail,sourceHash:hash,numericOnly:false,sourceRate:rate,sampleRate:rate};
}
function positionOf(n){return {x:n.x,y:n.y,z:n.z,zone:n.zone,palette:n.palette,notComparable:n.notComparable,displayClamped:n.displayClamped,geometry:n.geometry?{seed:n.geometry.seed,spectralCentroid:n.geometry.spectralCentroid,spectralEntropy:n.geometry.spectralEntropy,spectralSpread:n.geometry.spectralSpread}:null};}
/** Compare independent exact persisted core to full detail and fixed ruler.
 * Only invoke with already verified page receipt/root. Equality is numeric
 * consistency, not raw PCM or independent authenticity verification. */
export function compactRecord(core,detail,source,rulers,{verifyPosition=true}={}){
 const full=normalizedDetail(detail,source),r=source.header.sampleRate,d=measurementDefinition(r);
 assert(core?.observationKind==='D'&&core.id===full.id&&core.sourceHash===source.sourceHash&&core.comparisonDomain===source.domain&&core.rulerHash===source.rulerHash&&core.startFrame===full.startFrame&&core.endFrame===full.endFrame&&core.valid===full.valid&&equal(core.coarse,full.coarse)&&equal(core.detail,full.detail)&&Object.is(core.rms,full.rms)&&Object.is(core.peak,full.peak),'core/detail evidence mismatch');
 assert(full.support?.windowFrames===d.windowFrames&&full.support?.hopFrames===d.hopFrames&&full.support?.frameCount===d.frameCount,'D support mismatch');
 if(full.valid)assert(!full.gapWithin&&!full.partial&&!full.missing&&!full.deviceMuted,'unavailable D cannot claim valid texture');
 const owner=select(full,rawFields);owner.sourceHash=source.sourceHash;owner.numericOnly=false;owner.sourceRate=r;owner.sampleRate=r;
 owner.observers={shape:select(full.observers?.shape,shapeFields),motion:select(full.observers?.motion,motionFields),morphology:select(full.observers?.morphology,morphFields)};
 owner.residentRepresentation=RESIDENT_VERSION;owner.fullDetailRef={sourceHash:source.sourceHash,startSecond:Math.floor((full.startFrame/r)/30)*30,id:full.id};
 owner.storedPositions=structuredClone(core.positions);owner.rulerHash=core.rulerHash;
 if(verifyPosition)for(const lens of lenses){const c=rulers[source.domain]?.[lens]??null;assert(!full.valid||c,'missing frozen ruler');const n=compileWorld([owner],{lens,calibration:c,seed:177}).nodes[0];assert(equal(positionOf(n),core.positions[lens]),'persisted fixed position mismatch');}
 // The full trajectory is used here, then released. These exact local output
 // witnesses are separate from the resident motion summary and source raw.
 const local=observeStructure(full);
 return {owner,local,full}; // caller must not retain full beyond bounded page
}
export function assertResidentMatchesFull(owner,detail,source){
 const full=normalizedDetail(detail,source);
 for(const k of rawFields)assert(Object.hasOwn(owner,k)===Object.hasOwn(full,k)&&equal(owner[k],full[k]),'resident/detail field changed: '+k);
 assert(owner.sourceHash===full.sourceHash&&owner.numericOnly===false&&equal(owner.observers.shape,select(full.observers?.shape,shapeFields))&&equal(owner.observers.motion,select(full.observers?.motion,motionFields))&&equal(owner.observers.morphology,select(full.observers?.morphology,morphFields)),'resident compact witness changed');
 return full;
}
