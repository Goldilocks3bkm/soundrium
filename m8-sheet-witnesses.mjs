// Detached M8 review adapter. Frozen X3/R1/X5 compiler is delegated to
// byte-for-byte unchanged. Only enrich a validated measured-low direction
// reject for R2+ display; never change observer, shape or geometry admission.
import {compileM7SheetWitnesses} from './m7-terrain-sheets-plan.mjs';
import {deriveFiveSecondMotion} from './m7-motion-covariance.mjs';

export function compileM8SheetWitnesses(world,ledger,{allFragments=world?.nodes??[]}={}){
 const original=compileM7SheetWitnesses(world,ledger,{allFragments});
 if(!world?.m7R2Stage||!original.rejected.some(r=>r.reason==='below-active-step-floor'))return original;
 const rows=new Map(),duplicates=new Set();for(const r of allFragments){if(rows.has(r.id))duplicates.add(r.id);else rows.set(r.id,r);}
 const windows=new Map(),duplicateWindows=new Set();for(const w of ledger?.windows??[]){if(windows.has(w.id))duplicateWindows.add(w.id);else windows.set(w.id,w);}
 const visible=new Map((world.nodes??[]).map(n=>[n.id,n])),rejected=[];
 for(const r of original.rejected){
  if(r.reason!=='below-active-step-floor'){rejected.push(r);continue;}
  // Original compiler's exact windowRows and overlap/duplicate gate already
  // certified this reason. Re-read only original numeric witness support and
  // recompute the SAME frozen derivation for the missing display evidence.
  const w=windows.get(r.windowId),ids=w?.support?.memberIds;
  const invalid=reason=>({...r,reason,ownerId:null});
  if(!w||duplicateWindows.has(w.id)||w.scaleSeconds!==5||!Array.isArray(ids)||ids.length!==5||ids.some(id=>duplicates.has(id)||!rows.has(id))){rejected.push(invalid('incomplete-or-conflicted-window'));continue;}
  const members=ids.map(id=>rows.get(id)),m=deriveFiveSecondMotion(members),d=m.direction;
  if(!m.valid||d.valid||d.reason!==r.reason){rejected.push(invalid('incomplete-or-conflicted-window'));continue;}
  if(!ids.some(id=>visible.has(id)))continue;
  if(ids.some(id=>!visible.has(id))){rejected.push(invalid('partially-visible-window'));continue;}
  const owner=members.map(f=>visible.get(f.id)).find((n,i)=>n?.valid===true&&!n.notComparable&&!n.visualUnsupported&&['ground','horizon'].includes(n.zone)&&n.sourceHash===members[i].sourceHash&&n.comparisonDomain===members[i].comparisonDomain&&n.startFrame===members[i].startFrame&&n.endFrame===members[i].endFrame&&!!n.numericOnly===!!members[i].numericOnly);
  rejected.push({...r,ownerId:owner?.id??null,source:{...w.support,memberIds:ids.slice()},distances:m.distances.slice(),
   directionProof:{defined:false,supportComplete:true,activeSteps:d.activeSteps,expectedSteps:d.expectedSteps,minActiveSteps:m.rules.minActiveSteps,deadband:m.rules.directionDeadband,totalVariation:d.totalVariation,activeVariation:d.activeVariation,netChange:d.netChange}});
 }
 return {...original,rejected};
}
