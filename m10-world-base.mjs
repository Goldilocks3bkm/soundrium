// M10 G1.1 candidate numerical worker boundary.
// The order, calibrations, visibility semantics and actual compilers match the
// first three stages of M9.8's legacy prepareWorld. No render, DOM, save,
// synthetic observation, or calibration changes belong at this boundary.
import {compileLayeredWorld} from './layered-world.mjs';
import {compileShortWorld} from './short-world.mjs';
import {multiscaleDistance} from './multiscale-analysis.mjs';

export function compileWorldBase({
 fragments,calibration={},rows=[],shortCals:priorShort={},lens='coarse',scale=1000,
 hiddenSourceHashes=[],seed=177
}={}, {measure=false}={}){
 // Preserve exact caller order. Visibility is display-only in both compilers.
 const hidden=[...hiddenSourceHashes];
 const timings=[];
 const stage=(name,work)=>{
  if(!measure)return work();
  const started=performance.now(),value=work();
  timings.push({stage:name,durationMs:performance.now()-started});
  return value;
 };
 const {world:base,calibrationByDomain:cals}=stage('base',()=>compileLayeredWorld(fragments,{lens,calibrationByDomain:calibration,hiddenSourceHashes:hidden,seed}));
 let shortCals=priorShort,activeShort=null,ledger=[];
 for(const ms of [50,250]){
  const result=stage('short-'+ms,()=>compileShortWorld(rows,{scaleMs:ms,lens,calibrationByScale:shortCals,hiddenSourceHashes:hidden,compileLayeredWorld,multiscaleDistance,seed}));
  shortCals=result.calibrationByScale;
  if(scale===ms)activeShort=result;
  // Legacy returns the final (250ms compilation's) inventory even while the
  // 50ms view is active. Keep its separate activeShort.ledger as-is.
  ledger=result.ledger;
 }
 const result={base,cals,shortCals,activeShort,ledger};
 return measure?{...result,stageDurations:timings}:result;
}

// Structured-clone preserves internal references and numeric values but turns
// Object.create(null) maps into conventional objects. Restore the prototypes
// known to be produced by compileLayeredWorld, *without* copying objects or
// introducing aliases. This helper is for a trusted result of our own worker;
// it is not a validator of a third party's arbitrary message.
// Original input↔output aliases are intentionally severed at a worker boundary.
// If the 50ms intermediate holds an older 250ms map, its old prototype can
// optionally be preserved based on the caller's prior map as well.
export function restoreWorldBasePrototypes(result,{priorShortCals}={}){
 const restore=map=>{
  if(!map||typeof map!=='object'||Array.isArray(map))throw TypeError('World base calibration map missing');
  Object.setPrototypeOf(map,null);
 };
 restore(result.cals);
 restore(result.shortCals[50]);
 restore(result.shortCals[250]);
 const active=result.activeShort;
 if(active?.scaleMs===50){
  restore(active.calibrationByScale[50]);
  const prior=priorShortCals?.[250],intermediate=active.calibrationByScale[250];
  if(prior&&typeof prior==='object'&&Object.getPrototypeOf(prior)===null&&intermediate)restore(intermediate);
 }else if(active?.scaleMs===250){
  restore(active.calibrationByScale[50]);
  restore(active.calibrationByScale[250]);
 }
 return result;
}
