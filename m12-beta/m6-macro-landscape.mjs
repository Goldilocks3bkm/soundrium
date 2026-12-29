// M6 W6: read-only interpretation of completed source-aligned macro observations.
// No distance/graph, raw-record, placement, base terrain or topology changes.
import {MACRO_VERSION} from './macro-observer.mjs';
export const M6_MACRO_VERSION='soundrium.macro-landscape.v0';
// Frozen before comparisons. Candidate selection: smallest nonzero κ for which
// high-trait interior Δ/H >= .02, boundary and absent support exactly 0, overlap
// bound and reversal invariants pass. δ=0 (presentation never moves anchors).
export const M6_MACRO_RULES=Object.freeze({kappaCandidates:Object.freeze([0,.12,.30]),kappa:.12,delta:0,overlapAux:.20,spreadScale:.2887});
const finite=Number.isFinite,integer=Number.isSafeInteger,unit=x=>finite(x)&&x>=0&&x<=1;
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>x*x*(3-2*x);
const str=x=>typeof x==='string'&&x.length>0;
const idSort=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
const source=n=>n?.sourceHash;
const domain=n=>n?.comparisonDomain;
const nullReason=(v,r)=>v===null?r:null;
const validNode=n=>n?.valid===true&&!n?.notComparable&&finite(n?.x)&&finite(n?.y)&&finite(n?.z);
const spanMatches=(row,w,i)=>row&&source(row)===w.sourceHash&&domain(row)===w.support.domain&&
 row.startFrame===w.startFrame+i*w.support.sourceRate&&row.endFrame===row.startFrame+w.support.sourceRate&&
 (row.numericOnly===true)===w.numericOnly&&!row.partial&&!row.missing&&!row.gapWithin&&!row.deviceMuted;
function sameSupport(s,w){
 return s&&s.sourceHash===w.sourceHash&&s.domain===w.support.domain&&s.sourceRate===w.support.sourceRate&&
 s.scaleSeconds===w.scaleSeconds&&s.startFrame===w.startFrame&&s.endFrame===w.endFrame&&
 Array.isArray(s.memberIds)&&s.memberIds.length===w.scaleSeconds&&s.memberIds.every((id,i)=>id===w.support.memberIds[i]);
}
function longSupport(o,w){
 const s=o?.support;
 return o?.valid===true&&o.version==='soundrium.structure.v1'&&s?.source===w.sourceHash&&s.domain===w.support.domain&&
 s.scaleSeconds===w.scaleSeconds&&s.actualStartFrame===w.startFrame&&s.actualEndFrame===w.endFrame;
}
function completeWindow(w,rows){
 const s=w?.support,k=w?.scaleSeconds;
 if(!w||![5,30].includes(k)||!str(w.id)||!str(w.sourceHash)||typeof w.numericOnly!=='boolean'||
 !s||s.sourceHash!==w.sourceHash||s.numericOnly!==w.numericOnly||!str(s.domain)||s.scaleSeconds!==k||s.sourceMetadataMismatch||
 !integer(s.sourceRate)||s.sourceRate<=0||!integer(w.startFrame)||w.startFrame<0||!integer(w.endFrame)||
 w.endFrame-w.startFrame!==k*s.sourceRate||w.startFrame%(k*s.sourceRate)!==0||s.startFrame!==w.startFrame||s.endFrame!==w.endFrame||
 !Array.isArray(s.memberIds)||s.memberIds.length!==k||new Set(s.memberIds).size!==k||!s.memberIds.every(str))return false;
 return s.memberIds.every((id,i)=>spanMatches(rows.get(id),w,i)&&!(i>0&&(rows.get(id)?.gapBefore||rows.get(s.memberIds[i-1])?.gapAfter)));
}
function recurrence(w){
 const r=w.structure?.recurrence,s=r?.support;
 if(!longSupport(r,w)||r.observer!=='recurrence-long'||s.validFrames!==w.scaleSeconds||s.segments!==1||s.hopSeconds!==1||!unit(r.RR))
   return {RR:null,DET:null,LAM:null,reason:r?.reason??'incomplete recurrence support'};
 return {RR:r.RR,DET:w.scaleSeconds===30&&unit(r.DET)?r.DET:null,LAM:w.scaleSeconds===30&&unit(r.LAM)?r.LAM:null,reason:null};
}
function shape(w){
 const o=w.shape;
 if(o?.valid!==true||o.version!==MACRO_VERSION||o.type!=='shape'||!sameSupport(o.support,w)||!unit(o.contrast)||!finite(o.temporalSpread)||o.temporalSpread<0||o.temporalSpread>.5)return null;
 return {contrast:o.contrast,temporalSpread:o.temporalSpread,angularity:(o.contrast+clamp(o.temporalSpread/M6_MACRO_RULES.spreadScale))*.5};
}
function rhythm(w){
 const r=w.structure?.rhythm,s=r?.support;
 if(!longSupport(r,w)||r.observer!=='rhythm'||s.samples!==w.scaleSeconds*20||s.envelopeHz!==20)
  return {state:'unknown',periodSeconds:null,acf:null,cycles:null,spacing:null,reason:r?.reason??'incomplete rhythm support'};
 const q=r.strongest;
 if(q===null)return {state:'nonperiodic',periodSeconds:null,acf:null,cycles:null,spacing:null,reason:'periodic candidate not detected; illustrative nonperiodic arrangement'};
 if(!q||!finite(q.periodSeconds)||q.periodSeconds<=0||!unit(q.acf)||!finite(q.cycles)||q.cycles<3||Math.abs(q.cycles-w.scaleSeconds/q.periodSeconds)>1e-7)
  return {state:'unknown',periodSeconds:null,acf:null,cycles:null,spacing:null,reason:'invalid periodic-candidate witness'};
 // Bounded display factor from measured period ratio only: not a physical
 // spacing, not the phase of the source. RR never enters this property.
 return {state:'periodic',periodSeconds:q.periodSeconds,acf:q.acf,cycles:q.cycles,spacing:.16+.58*clamp(q.periodSeconds/(w.scaleSeconds/3)),reason:null};
}
const witness=w=>({windowId:w.id,sourceHash:w.sourceHash,domain:w.support.domain,numericOnly:w.numericOnly,scaleSeconds:w.scaleSeconds,startFrame:w.startFrame,endFrame:w.endFrame,memberIds:[...w.support.memberIds]});
/** Read-only canonical derived plan. allFragments supplies complete original
 * support even for hidden source layers; world contains only visible nodes.
 * In a standalone full world omit allFragments. No foreign or incomplete
 * member is recovered from projection or another calibration domain. */
export function compileM6MacroLandscape(world,ledger,{allFragments=world?.nodes??[],acousticWorld=world}={}){
 const rows=new Map(),duplicates=new Set();
 for(const row of allFragments){if(rows.has(row.id))duplicates.add(row.id);else rows.set(row.id,row);}
 for(const id of duplicates)rows.delete(id);
 const visible=new Map((world?.nodes??[]).filter(validNode).map(n=>[n.id,n]));
 const regionalIntents=[],arrangementIntents=[],byMemberId=new Map();
 if(ledger?.version!==MACRO_VERSION)return {version:M6_MACRO_VERSION,regionalIntents,arrangementIntents,byMemberId,acousticGroupIdById:acousticGroupIds(acousticWorld,{allFragments})};
 const windows=[...(ledger.windows??[])].sort(idSort),seen=new Set(),membership=new Map();
 // Conflicting scale membership doesn't arbitrarily select one witness.
 for(const w of windows){if(!completeWindow(w,rows))continue;for(const id of w.support.memberIds){const key=w.scaleSeconds+'|'+id;membership.set(key,(membership.get(key)??0)+1);}}
 for(const w of windows){
  if(!completeWindow(w,rows)||seen.has(w.id)||w.support.memberIds.some(id=>membership.get(w.scaleSeconds+'|'+id)!==1))continue;
  seen.add(w.id);
  const r=recurrence(w),members=w.support.memberIds.filter(id=>{const n=visible.get(id);return n&&source(n)===w.sourceHash&&domain(n)===w.support.domain&&n.startFrame===rows.get(id).startFrame&&n.endFrame===rows.get(id).endFrame&&(n.numericOnly===true)===w.numericOnly;});
  if(w.scaleSeconds===30){
   const s=shape(w),ridgeContinuity=r.DET,terraceHold=r.LAM,angularity=s?.angularity??null,
    land=members.filter(id=>['ground','horizon'].includes(visible.get(id).zone));
   if(!land.length||[ridgeContinuity,terraceHold,angularity].every(v=>v===null))continue;
   const intent={version:M6_MACRO_VERSION,...witness(w),visibleMemberIds:land,ridgeContinuity,terraceHold,angularity,
    nullReasons:{ridgeContinuity:nullReason(ridgeContinuity,r.reason??'DET undefined'),terraceHold:nullReason(terraceHold,r.reason??'LAM undefined'),angularity:nullReason(angularity,w.shape?.reason??'Shape undefined')},
    supportPolicy:'union of original member footprints; no added support, no geographic inference'};
   regionalIntents.push(intent);for(const id of land){const old=byMemberId.get(id)??{};byMemberId.set(id,{...old,region:intent});}
  }else{
   // Measured no candidate is not equivalent to unknown, and unknown has no
   // spacing rule. Preserve old arrangement under wholly unavailable Rhythm.
   const y=rhythm(w),intent={version:M6_MACRO_VERSION,...witness(w),visibleMemberIds:members,rhythmState:y.state,
    rhythm:y,spacing:y.spacing,phaseKnown:false,visualOffset:0,RR:r.RR,repeatOrnament:r.RR===null?null:r.RR>0,
    supportPolicy:'local object decoration only; original positions and pick unchanged'};
   if(!members.length)continue;
   arrangementIntents.push(intent);for(const id of members){const old=byMemberId.get(id)??{};byMemberId.set(id,{...old,arrangement:intent});}
  }
 }
 return {version:M6_MACRO_VERSION,regionalIntents,arrangementIntents,byMemberId,acousticGroupIdById:acousticGroupIds(acousticWorld,{allFragments})};
}
/** A continuous local factor on the ORIGINAL landscapeAt sample. This is not
 * an added support kernel. Angular choice is a fixed illustration grammar.
 * Every measured field controls its own continuous term; null contributes no
 * term and is not renormalized into an stronger value for another witness. */
export function macroCharacterContribution(plan,nodeId,sample,{theta=0}={}){
 const r=plan?.version===M6_MACRO_VERSION?plan.byMemberId?.get(nodeId)?.region:null;
 if(!r||!unit(sample?.w)||sample.w===0||!unit(sample.radial)||sample.radial===1||!finite(theta))return null;
 const u=sample.radial,taper=sample.w*smooth(1-u);
 const ridge=(r.ridgeContinuity??0)*(.25+.75*Math.cos(2*theta)**2);
 const terrace=(r.terraceHold??0)*(.20+.80*(.5+.5*Math.cos(6*Math.PI*u))**2);
 const angle=(r.angularity??0)*(.18+.82*Math.abs(Math.cos(3*theta))**6);
 const parts={ridge:taper*ridge/3,terrace:taper*terrace/3,angularity:taper*angle/3};
 return {windowId:r.windowId,factor:clamp(parts.ridge+parts.terrace+parts.angularity),parts};
}
/** Distinct overlapping windows only. A single window may have many member
 * footprints: max, not a vote/count of seconds. Max plus bounded auxiliary
 * approaches but never exceeds κ*Hbase; guard and support gate are final. */
export function composeMacroCharacterRise(hBase,contributions,{support,guardCut=false,kappa=M6_MACRO_RULES.kappa}={}){
 if(!M6_MACRO_RULES.kappaCandidates.includes(kappa)||!finite(hBase)||hBase<0||!unit(support)||guardCut||support===0||hBase===0||kappa===0)return 0;
 const maxByWindow=new Map();for(const c of contributions??[]){if(!str(c?.windowId)||!unit(c.factor))continue;maxByWindow.set(c.windowId,Math.max(maxByWindow.get(c.windowId)??0,c.factor));}
 const xs=[...maxByWindow.values()].sort((a,b)=>a-b),max=xs.pop()??0;
 if(!max)return 0;
 const others=xs.reduce((a,b)=>a+b,0),F=max+(1-max)*M6_MACRO_RULES.overlapAux*(-Math.expm1(-others));
 return Math.min(kappa*hBase,kappa*hBase*F);
}
export function macroArrangementFor(plan,nodeId){
 return plan?.version===M6_MACRO_VERSION?plan.byMemberId?.get(nodeId)?.arrangement??null:null;
}
// Detached JSON-safe node Intent. Omit visible member list: visibility and
// camera choices belong to view state, but complete witness IDs stay intact.
export function macroSceneIntentFor(plan,nodeId){
 if(plan?.version!==M6_MACRO_VERSION)return null;
 const {region=null,arrangement=null}=plan.byMemberId?.get(nodeId)??{};
 const clean=x=>{if(!x)return null;const {visibleMemberIds,...body}=x;return structuredClone(body);};
 return {version:M6_MACRO_VERSION,region:clean(region),arrangement:clean(arrangement),
  acousticGroupId:plan.acousticGroupIdById?.get(nodeId)??null,visualOffset:0};
}
/** Local ordinal locations in object decoration. count is caller's existing
 * bounded ornament count, not source phase or measured cycle count. Unknown
 * preserves caller's positions; measured lack of a candidate is exemplary. */
export function macroArrangementSlots(intent,count){
 if(intent?.version!==M6_MACRO_VERSION||!integer(count)||count<1||count>64||intent.rhythmState==='unknown')return null;
 if(intent.rhythmState==='periodic'&&finite(intent.spacing)&&intent.spacing>=.16&&intent.spacing<=.7400000001){
  const span=.90*intent.spacing;return Array.from({length:count},(_,i)=>count===1?.5:.5-span*.5+i*span/(count-1));
 }
 if(intent.rhythmState!=='nonperiodic')return null;
 const weights=Array.from({length:count-1},(_,i)=>[1,.62,1.38,1.19,.81][i%5]),total=weights.reduce((a,b)=>a+b,0);
 let acc=0;return Array.from({length:count},(_,i)=>{if(i)acc+=weights[i-1];return count===1?.5:.05+.90*acc/total;});
}
/** Physical display component IDs only, computed from post-guard raster
 * triangle adjacency (right, down, b-c diagonal). IDs are grid indexes, not
 * acoustic IDs. Zero vertices and guards are never traversed. */
export function geometryGroupIds(supports,side,{guard=null}={}){
 if(!integer(side)||side<1||supports?.length!==side*side||guard&&guard.length!==supports.length)throw TypeError('invalid support raster');
 const out=new Int32Array(supports.length).fill(-1),parent=Int32Array.from(out,(_,i)=>i);
 const on=i=>i>=0&&i<supports.length&&!guard?.[i]&&finite(supports[i])&&supports[i]>0;
 const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const join=(a,b)=>{if(!on(a)||!on(b))return;const x=find(a),y=find(b);parent[Math.max(x,y)]=Math.min(x,y);};
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){const a=j*side+i;if(i+1<side)join(a,a+1);if(j+1<side)join(a,a+side);if(i+1<side&&j+1<side)join(a+1,a+side);}
 for(let i=0;i<out.length;i++)if(on(i))out[i]=find(i);
 return out;
}
/** Only existing confirmed-near edges enter acoustic group. Unconnected
 * individual has no acousticGroupId; a geometrically adjacent island is not
 * proof of acoustic membership. Domain/scale/numeric provenance stay apart. */
export function acousticGroupIds(world,{allFragments=world?.nodes??[]}={}){
 // Full original ledger metadata and the existing allEdges preserve grouping
 // when a source layer is hidden; those edges alone establish comparability.
 // No position is required and no distance is calculated here.
 const nodes=new Map(allFragments.filter(n=>n?.valid===true&&str(n.id)&&str(domain(n))).map(n=>[n.id,n])),roots=new Map([...nodes.keys()].map(id=>[id,id])),joined=new Set();
 const find=id=>{let r=id;while(roots.get(r)!==r)r=roots.get(r);while(roots.get(id)!==id){const old=id;id=roots.get(id);roots.set(old,r);}return r;};
 for(const e of world?.allEdges??world?.edges??[]){
  const a=nodes.get(e.a),b=nodes.get(e.b);
  if(!a||!b||a===b||domain(a)!==domain(b)||(a.numericOnly===true)!==(b.numericOnly===true)||(a.scaleMs??1000)!==(b.scaleMs??1000)||!finite(e.d)||e.d<0)continue;
  const x=find(a.id),y=find(b.id);roots.set(x<y?y:x,x<y?x:y);joined.add(a.id);joined.add(b.id);
 }
 const calibrationTag=d=>{
  const c=world?.stats?.domains?.find(x=>x.domain===d)?.calibration;
  if(!c)return 'existing-edge-ledger';
  return [c.version??'unknown',c.lens??'unknown',c.threshold??'undefined',c.referenceCount??'undefined'].join('|');
 };
 return new Map([...joined].sort().map(id=>{const n=nodes.get(id),d=domain(n);return [id,'acoustic:'+M6_MACRO_VERSION+':'+encodeURIComponent(world?.stats?.lens??'confirmed-near')+':'+encodeURIComponent(d)+':'+encodeURIComponent(calibrationTag(d))+':'+(n.scaleMs??1000)+':'+encodeURIComponent(find(id))];}));
}

/** W6 within-object group ornament. Inputs are existing W4 exterior sample
 * sites, not virtual world anchors. The short decorative row is attached to
 * an existing exterior site, never interpolated between disconnected limbs.
 * No case invents a surface when topology is unavailable. The new RR dot is
 * independent of the Rhythm slot positions, even when Rhythm is unknown. */
export function macroObjectOrnamentSites(intent,surface,{kind,scale,height,aperture=null}={}){
 if(intent?.version!==M6_MACRO_VERSION||!['radial','branch','layer','shell'].includes(kind)||!finite(scale)||scale<=0||!finite(height)||height<=0||!Array.isArray(surface))return [];
 if(kind==='shell'&&(!Array.isArray(aperture?.center)||aperture.center.length!==3||!aperture.center.every(finite)||!Array.isArray(aperture.radii)||aperture.radii.length!==2||!aperture.radii.every(x=>finite(x)&&x>0)))return [];
 const valid=surface.filter(a=>Array.isArray(a)&&a.length===3&&a.every(finite));
 if(!valid.length)return [];
 const normalSite=a=>{
  if(kind==='shell'){
   if(!Array.isArray(aperture?.center)||!Array.isArray(aperture.radii)||aperture.radii.length!==2||!aperture.radii.every(x=>finite(x)&&x>0))return null;
   const [cx,cy]=aperture.center,dx=a[0]-cx,dy=a[1]-cy,length=Math.hypot(dx,dy);
   return length>0?[-dy/length,dx/length,0]:null;
  }
  // Exterior tangent of the selected W4 point, not a source direction.
  const length=Math.hypot(a[0],a[2]);return length>0?[-a[2]/length,0,a[0]/length]:null;
 };
 const shellClear=(center,radius)=>{
  if(kind!=='shell')return true;
  const [cx,cy]=aperture.center,[rx,ry]=aperture.radii;
  return Math.hypot((center[0]-cx)/rx,(center[1]-cy)/ry)-radius/Math.min(rx,ry)>=1;
 };
 const result=[],slots=macroArrangementSlots(intent,4);
 if(slots){
  // Choose the first already-known exterior site that admits the complete
  // row (never change the count/spacing to fit an opening). Radius is small
  // enough for the minimum periodic interval and no added pickable part.
  const markerRadius=.026*scale;
  // Bounded decorative span, chosen before fixture comparison. Even the
  // smallest periodic spacing keeps neighbouring ornaments separate.
  const span=(intent.rhythmState==='periodic'?.18+.14*Math.max(0,Math.min(1,(intent.spacing-.16)/.58)):.32)*scale;
  const slotWidth=slots.at(-1)-slots[0];
  for(const a of valid){
   const t=normalSite(a);if(!t)continue;
   const centers=slots.map(u=>a.map((v,k)=>v+t[k]*((u-.5)/slotWidth)*span));
   if(centers.some(c=>!c.every(finite)||c[1]<markerRadius||!shellClear(c,markerRadius)))continue;
   for(let i=0;i<centers.length;i++)result.push({center:centers[i],radius:markerRadius,role:'macro-arrangement',partId:'macro-rhythm-'+i,ordinal:slots[i],selectable:false});
   break;
  }
 }
 if(intent.repeatOrnament===true){
  const radius=.040*scale;
  // Independent RR witness at a different original surface point, not an
  // additional periodic slot or an inference of RR spacings.
  const a=valid.slice().reverse().find(c=>c[1]>=radius&&(!result.length||result.every(q=>Math.hypot(...c.map((x,k)=>x-q.center[k]))>radius+q.radius))&&shellClear(c,radius));
  if(a)result.push({center:[...a],radius,role:'macro-repeat-ornament',partId:'macro-repeat',ordinal:null,selectable:false});
 }
 return result;
}
