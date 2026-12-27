// M9.8 world guide: read-only evidence adapter.
// It reads values the world has already used for its own shapes and restates them.
// Nothing here chooses a shape, moves a point, analyses audio, or writes storage.
// Where a stored result keeps only its scores (the 20-step envelope witness), the
// same exported function is called again and the numbers are shown only if kind,
// version, support and scores agree with the stored ones. `match` says whether the
// scores were bit-identical or only within the 1e-12 tolerance.
import {SILHOUETTE_KINDS,SILHOUETTE_RULES,SILHOUETTE_VERSION,shapeForSilhouette,silhouetteScores} from './m6-silhouette.mjs';
import {M7_SHAPE_RULES} from './m7-silhouette.mjs';
import {M6_W2_RULES} from './m6-visual-affinity.mjs';
import {localMorphology,localPigment,localSkyPlaced} from './m6-sky-objects.mjs';
import {skyMosaicWitness} from './sky-mosaic.mjs';

export const GUIDE_EVIDENCE_VERSION='soundrium.world-guide-evidence/3';
export const GUIDE_STATUSES=Object.freeze(['measured','derived-display','rule-value','recorded-other-view','not-measured','unsupported','not-comparable','pending','hidden','hypothetical','unknown','not-applicable']);
export const REGION_STATUSES=Object.freeze(['accepted','conflict-hidden','height-exceeded','support-unavailable','low-direction-variation','unproved']);
const finite=Number.isFinite,list=x=>Array.isArray(x)?x:[];
const num=x=>finite(x)?x:null;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;

/** One evidence row. Values keep their status so that 0, "not measured" and
 * "not established" can never collapse into the same blank. A value without a status
 * of its own takes the row's, so a sample, a hidden layer or a drawing decision can
 * never be read back as a measurement. */
const ABSENT=new Set(['unsupported','not-comparable','pending','hidden','unknown','not-applicable']);
function row(id,ruleId,status,{target=null,support=null,values=[],reason=null,data=null}={}){
 if(!GUIDE_STATUSES.includes(status))throw new TypeError('Unknown guide status: '+status);
 return {evidenceId:id,ruleId,status,target,support,values:values.filter(Boolean).map(v=>v.status?v:{...v,status:v.value===null?(ABSENT.has(status)?status:'not-measured'):status}),reason,data};
}
const value=(key,v,unit=null,status=null)=>({key,value:v===undefined?null:v,unit,status:v===null||v===undefined?ABSENT.has(status)?status:null:status});
const ruled=(key,v,unit=null)=>value(key,v,unit,'rule-value');
const sameJson=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

function spanOf(n,scaleMs,known=null){
 const rate=finite(known)?known:finite(n?.sourceRate)?n.sourceRate:n&&finite(n.startFrame)&&n.start>0?n.startFrame/n.start:n&&finite(n.endFrame)&&n.end>0?n.endFrame/n.end:null;
 return {scaleMs,startSeconds:num(n?.start),endSeconds:num(n?.end),startFrame:num(n?.startFrame),endFrame:num(n?.endFrame),sourceRate:rate===null?null:Math.round(rate)};
}

/** The envelope the silhouette rule read, with the counts it derived. shapeForSilhouette()
 * is the drawing's own gate for the 1 s / 20 window support. */
export function envelopeWitness(node,topology){
 const {shape,reason}=shapeForSilhouette(node);
 if(!shape)return {ok:false,reason:reason??'shape-unmeasured'};
 const again=silhouetteScores(shape);
 const same=topology?.version===SILHOUETTE_VERSION&&topology.scores&&again.kind===topology.kind&&SILHOUETTE_KINDS.every(k=>Object.is(again.scores[k],topology.scores[k])||Math.abs(again.scores[k]-topology.scores[k])<1e-12);
 const exact=same&&SILHOUETTE_KINDS.every(k=>Object.is(again.scores[k],topology.scores[k]));
 if(topology&&!same)return {ok:false,reason:'stored-scores-not-reproduced'};
 const a=shape.relativeRms,t=SILHOUETTE_RULES.threshold,runs=[];
 a.forEach((v,i)=>{if(v>=t){const r=runs.at(-1);if(r&&r.end===i)r.end=i+1;else runs.push({start:i,end:i+1});}});
 const up=runs.reduce((s,r)=>s+r.end-r.start,0);
 return {ok:true,reason:null,match:topology?exact?'exact':'within-1e-12':null,bars:a.slice(),threshold:t,runs,rises:runs.length,heldSteps:up,steps:a.length,heldShare:up/a.length,
  contrast:shape.contrast,spread:shape.temporalSpread,edgeLevel:Math.min(mean(a.slice(0,5)),mean(a.slice(15))),middleLevel:mean(a.slice(5,15))};
}

/** The frozen vertical axis: signed weights on the square roots of the band shares.
 * `varied` is false when the reference fragments showed no variation along it; the
 * axis is still projected, so later fragments can land above or below. */
function verticalAxis(cal){
 const b=cal?.basis?.[1];if(!Array.isArray(b))return null;
 let up=0,down=0;b.forEach((v,i)=>{if(v>b[up])up=i;if(v<b[down])down=i;});
 return {bands:b.length,varied:cal.eigenvalues?.[1]>1e-12,referenceCount:num(cal.referenceCount),up:b[up]>0?up:null,down:b[down]<0?down:null,weights:b.slice()};
}
function domainFacts(domains){
 return list(domains).map(d=>{const m=/fs=(\d+)\|band=([\d.]+):([\d.]+)/.exec(d.domain??'');return {
  domain:d.domain??null,sampleRate:m?Number(m[1]):null,lowHz:m?Number(m[2]):null,highHz:m?Number(m[3]):null,
  total:num(d.totalNodes),shown:num(d.visibleNodes),comparable:num(d.all?.comparableNodes),comparableShown:num(d.visible?.comparableNodes),relations:num(d.visible?.nearPairs),relationsAll:num(d.all?.nearPairs),
  threshold:num(d.calibration?.threshold),referenceCount:num(d.calibration?.referenceCount),axis:verticalAxis(d.calibration)};});
}
/** A temporary placement has its own ruler: other features, another axis order and no
 * threshold. It is described in its own shape so that it can never be read as bands. */
function temporaryRulers(domains,stats){
 return list(domains).map(d=>{const c=d.calibration??{},used=list(c.basis).length;return {dimension:num(c.dimension)??list(c.center).length,rank:num(c.rank),referenceCount:num(c.referenceCount),placed:num(d.totalNodes),placedShown:num(d.visibleNodes),
  axes:[['x',1],['y',3],['z',2]].map(([screen,component])=>({screen,component,used:component<=used})),features:stats.featureBasis??null,distanceUnit:stats.metricUnits??null,threshold:null,relation:'rank-only'};});
}
const ownerSource=e=>{const s=e.source??null;return s&&finite(s.startFrame)&&finite(s.sourceRate)&&s.sourceRate>0?{scaleMs:finite(s.scaleSeconds)?s.scaleSeconds*1000:null,startSeconds:s.startFrame/s.sourceRate,endSeconds:s.endFrame/s.sourceRate,startFrame:s.startFrame,endFrame:s.endFrame,sourceRate:s.sourceRate,memberIds:list(s.memberIds).slice()}:null;};

/** `s` is a snapshot of references the page already holds. See guideSnapshot() in app.mjs. */
export function collectGuideEvidence(s){
 const nodes=list(s.world?.nodes),all=list(s.allNodes),scale=s.scaleMs??1000,shown=new Set(nodes.map(n=>n.id));
 const phase=s.pending?'pending':!all.length?(!s.demo&&s.recordings>0?'no-fragments':'empty'):s.demo?'hypothetical':'real';
 const as=st=>phase==='hypothetical'&&(st==='measured'||st==='derived-display')?'hypothetical':st;
 const recipeOf=s.recipeOf??(()=>null),view={
  state:phase,pendingReason:s.pending??null,revision:num(s.revision),scaleMs:scale,lens:s.lens??null,bands:s.lens==='detail'?32:8,
  placement:s.placement??null,appearanceVersion:s.appearanceVersion??null,appearanceLabel:s.appearanceLabel??null,
  m6:scale===1000&&s.m6===true,m7:scale===1000&&s.m7===true,structures:scale===1000&&s.structures===true,storage:s.storageMode??null,
  proof:!s.structures||scale!==1000?'not-applicable':s.proof??'unknown',scope:'current-view'};
 const evidence={version:GUIDE_EVIDENCE_VERSION,view,world:{},node:null,history:{}};
 if(phase==='pending')return evidence;
 evidence.world=worldEvidence(s,{nodes,all,shown,view,as,recipeOf});
 evidence.node=nodeEvidence(s,{nodes,all,shown,view,as,recipeOf});
 evidence.history=historyEvidence(s,{all,shown,view,as});
 return evidence;
}

function worldEvidence(s,{nodes,all,view,as,recipeOf}){
 const stats=s.world?.stats??{},zones=stats.zones??{ground:0,sky:0,horizon:0},temp=!!view.placement,domains=temp?[]:domainFacts(stats.domains),own=temp?temporaryRulers(stats.domains,stats):[],rulers=(temp?own:domains).filter(d=>d.referenceCount>0),comparableAll=temp?null:domains.reduce((a,d)=>a+(d.comparable??0),0),hidden=list(s.hiddenSources).length;
 const world={kind:'world',id:'world'},scale=view.scaleMs,out={};
 out.census=row('world.census','census',as('measured'),{target:world,support:{scaleMs:scale},values:[
  value('recordings',s.demo?0:num(s.recordings),'本'),value('recordingsShown',s.demo?0:num(s.recordings)===null?null:s.recordings-hidden,'本'),
  value('fragments',all.length,'個'),value('fragmentsShown',nodes.length,'個'),
  // "Comparable" always means timbre. Being placeable by another feature is counted apart.
  ...(temp?[value('timbreComparable',nodes.filter(n=>Array.isArray(n.textureCoordinates)).length,'個'),value('placed',num(stats.comparableNodes),'個'),value('notPlaced',num(stats.notComparableNodes),'個'),value('placedAll',own.reduce((a,d)=>a+(d.placed??0),0),'個')]
   :[value('comparable',num(stats.comparableNodes),'個'),value('notComparable',num(stats.notComparableNodes),'個'),value('comparableAll',comparableAll,'個')])],
  data:{hiddenRecordings:hidden}});
 const one=!temp&&rulers.length===1?rulers[0]:null;
 out.position=row('world.position',view.placement?'position-temporary':'position',nodes.length?as('derived-display'):'not-applicable',{target:world,support:{scaleMs:scale},values:[
  ...(temp?[rulers.length===1?ruled('features',rulers[0].dimension,'個の値'):null,rulers.length===1?ruled('directions',rulers[0].axes.filter(a=>a.used).length,'本'):null]:[ruled('bands',view.bands,'帯域'),ruled('axes',3)]),value('referenceCount',num(stats.referenceCount),'個'),value('displayClamped',num(stats.displayClampedNodes),'個'),value('rulers',rulers.length,'本')],data:temp?{placement:view.placement,temporaryRulers:own}:{domains,comparableAll,placement:null}});
 const axis=one?.axis??null;
 out.zones=row('world.zones','zones',nodes.length?as('derived-display'):'not-applicable',{target:world,support:{scaleMs:scale},values:[
  value('sky',num(zones.sky),'個'),value('horizon',num(zones.horizon),'個'),value('ground',num(zones.ground),'個'),
  axis?ruled('upBand',axis.up===null?null:axis.up+1,'番めの帯域'):null,axis?ruled('downBand',axis.down===null?null:axis.down+1,'番めの帯域'):null],data:{axis,rulers:rulers.length,referenceCount:num(stats.referenceCount),comparableAll,boundary:3,...(temp?{flat:own.length>0&&own.every(d=>!d.axes[1].used)}:{})}});
 out.relations=row('world.relations','relations',!nodes.length||view.placement?'not-applicable':domains.every(d=>d.threshold===null)?'unsupported':as('measured'),{target:world,support:{scaleMs:scale},values:[
  value('relations',temp?null:num(stats.nearPairs),'本'),one?ruled('threshold',one.threshold,'Hellinger距離'):null],reason:temp?'temporary-placement':domains.every(d=>d.threshold===null)?'ruler-needs-two':null,data:{domains}});

 // Shapes that are actually drawn now, plus deterministic representatives.
 const groups=new Map();let undetermined=0,sky=0,skyDrawn=0,unsupported=0;
 for(const n of nodes){
  if(n.notComparable||n.valid===false)continue;
  if(n.visualUnsupported){unsupported++;continue;}
  const r=recipeOf(n);
  if(view.m6){
   if(n.zone==='sky'){sky++;if(skySupport(n))skyDrawn++;continue;}
   const t=r?.m6?.topology;if(!t?.kind){undetermined++;continue;}
   if(!groups.has(t.kind))groups.set(t.kind,[]);groups.get(t.kind).push({id:n.id,margin:num(t.margin)??-1});
  }else{
   const label=s.familyName?.(n)??null;if(!label){undetermined++;continue;}
   if(!groups.has(label))groups.set(label,[]);groups.get(label).push({id:n.id,margin:0});
  }
 }
 const order=view.m6?SILHOUETTE_KINDS.filter(k=>groups.has(k)):[...groups.keys()].sort(cmp);
 const forms=order.map(k=>{const g=groups.get(k).sort((a,b)=>b.margin-a.margin||cmp(a.id,b.id));return {kind:k,count:g.length,representative:g[0].id,margin:view.m6?g[0].margin:null};});
 out.forms=row('world.forms',view.m6?'silhouette':scale===1000?'form-generic':'form-short',!nodes.length?'not-applicable':forms.length||sky?as('derived-display'):'unsupported',{target:world,support:{scaleMs:scale},
  values:[...forms.map(f=>value('form:'+f.kind,f.count,'個')),view.m6?value('sky',sky,'個'):null,view.m6?value('skyDrawn',skyDrawn,'個'):null,value('undetermined',undetermined,'個')],
  data:{forms,sky,skyDrawn,undetermined,unsupported,denominator:forms.reduce((a,f)=>a+f.count,0)}});
 const u=view.m6?nodes.map(n=>recipeOf(n)?.m6?.affinity?.u).filter(finite):[];
 out.color=row('world.color',view.m6?'color':'color-generic',!nodes.length?'not-applicable':view.m6?(u.length?as('derived-display'):'unsupported'):as('derived-display'),{target:world,support:{scaleMs:scale},
  values:view.m6&&u.length?[value('centroidMin',Math.min(...u),'0〜1',as('measured')),value('centroidMax',Math.max(...u),'0〜1',as('measured')),value('colouredFragments',u.length,'個')]:[],data:{contextCap:M6_W2_RULES.contextCap}});
 out.regions=regionEvidence(s,view,as,nodes);
 const y=s.synth;
 out.sound=row('world.sound','synthesis',s.demo||!y?.measured?'unsupported':'derived-display',{target:world,values:y?[value('voicesFrom',num(y.sourceCount),'本の録音'),value('usedFragments',num(y.measured),'個'),value('unusedFragments',num(y.excluded),'個')]:[],reason:s.demo?'no-recording':!y?.measured?'nothing-to-synthesise':null,data:{limit:8}});
 out.beyond=beyondEvidence(s,{nodes,view,as});
 out.absent=[
  ['source','unknown'],['place','unknown'],['meaning','unknown'],['rarity','unknown'],
  s.stereoMeasured>0?null:['stereo','not-measured']
 ].filter(Boolean).map(([k,st])=>row('world.absent.'+k,'absent-'+k,st,{target:world}));
 return out;
}

/** Observers the page has but this guide does not explain yet: how many fragments
 * have support, out of how many. */
function beyondEvidence(s,{nodes,view,as}){
 const base=nodes.filter(n=>view.placement?n.textureValid!==false:n.valid!==false&&!n.notComparable),with1=base.filter(n=>n.structure),ok=k=>with1.filter(n=>n.structure[k]?.valid===true).length;
 const windows=new Map();for(const n of with1)for(const w of list(n.structure.longWindows))if(w?.id)windows.set(w.id,w.scaleSeconds);
 const long=sec=>[...windows.values()].filter(x=>x===sec).length,seen=view.scaleMs===1000&&with1.length>0;
 return row('world.beyond','beyond',!nodes.length?'not-applicable':as('measured'),{target:{kind:'world',id:'world'},support:{scaleMs:view.scaleMs},values:[
  value('beyond:base',base.length,'個'),
  ...['recurrence','predictability','archive'].map(k=>value('beyond:'+k,seen?ok(k):null,'個',seen?null:'not-applicable')),
  value('beyond:five',seen?long(5):null,'窓',seen?null:'not-applicable'),value('beyond:thirty',seen?long(30):null,'窓',seen?null:'not-applicable'),
  value('beyond:stereo',s.demo?null:num(s.stereoMeasured),'本',s.demo?'not-applicable':null),value('recordings',s.demo?0:num(s.recordings),'本')],data:{oneSecond:seen}});
}
/** The drawing's own gates for a sky glyph: placement, scope, version, sums, mosaic support. */
const skySupport=n=>localSkyPlaced(n)&&!!skyMosaicWitness(n);

function regionEvidence(s,view,as,nodes){
 const target={kind:'world',id:'world'},none=(status,reason)=>row('world.regions','regions',status,{target,reason,data:{kinds:[],entries:[],counts:{}}});
 if(view.scaleMs!==1000)return none('not-applicable','one-second-only');
 if(!view.structures)return none('not-applicable','appearance-without-structures');
 if(view.proof==='pending')return none('pending','proof-running');
 if(view.proof==='failed')return none('unknown','proof-unavailable');
 const p=s.formPlan;if(!p)return none(nodes.length?'unknown':'not-applicable','no-plan');
 const byId=new Map(nodes.map(n=>[n.id,n]));
 const entries=list(p.r2Evidence).map((e,i)=>({index:i,status:REGION_STATUSES.includes(e.status)?e.status:'unproved',structure:e.structure??'layered-strata',ownerId:byId.has(e.ownerId)?e.ownerId:null,
  span:ownerSource(e),distances:list(e.distances??e.centerline?.distances).filter(finite),reason:e.reason??null}));
 const counts=Object.fromEntries(REGION_STATUSES.map(k=>[k,entries.filter(e=>e.status===k).length]));
 const kinds=Object.entries(p.stats?.kinds??{}).filter(([,v])=>v>0).sort(([a],[b])=>cmp(a,b)).map(([kind,count])=>({kind,count}));
 const examples=new Map();
 for(const w of list(p.localWitnesses).slice().sort((a,b)=>cmp(a.ownerId,b.ownerId)))for(const k of list(w.acceptedStructures))if(!examples.has(k)&&byId.has(w.ownerId))examples.set(k,w.ownerId);
 for(const e of entries)if(e.status==='accepted'&&e.ownerId&&!examples.has(e.structure))examples.set(e.structure,e.ownerId);
 for(const c of list(p.components))if(c.structure&&c.geometryKind&&byId.has(c.ownerId)&&!examples.has(c.geometryKind))examples.set(c.geometryKind,c.ownerId);
 const secondary=Object.entries(p.stats?.structureCounts?.secondaryDescriptors??{}).filter(([,v])=>v>0).map(([kind,count])=>({kind,count}));
 return row('world.regions','regions',kinds.length?as('derived-display'):'unsupported',{target,support:{scaleMs:5000},values:[...kinds.map(k=>value('structure:'+k.kind,k.count,'か所')),...REGION_STATUSES.map(k=>value('window:'+k,counts[k],'窓'))],
  reason:kinds.length?null:'no-structure-established',data:{kinds:kinds.map(k=>({...k,example:examples.get(k.kind)??null})),secondary,entries,counts}});
}

function nodeEvidence(s,{nodes,all,shown,view,as,recipeOf}){
 const id=s.selectedId;if(!id)return null;
 const n=nodes.find(x=>x.id===id)??all.find(x=>x.id===id);if(!n)return null;
 const target={kind:'observation',id},support=spanOf(n,view.scaleMs,s.rateOf?.(n)),out={id,evidence:{}},E=out.evidence;
 const put=(key,rule,status,o={})=>E[key]=row('node.'+key,rule,status,{target,support,...o});
 const comparable=n.valid!==false&&!n.notComparable,isShown=shown.has(id),sky=n.zone==='sky';
 out.zone=n.zone??null;out.kind=null;
 put('identity','census',!isShown?'hidden':!comparable?'not-comparable':as('measured'),{values:[value('start',num(n.start),'秒',isShown?as('measured'):null),value('end',num(n.end),'秒',isShown?as('measured'):null),value('level',num(n.rmsDb),'dBFS',isShown&&finite(n.rmsDb)?as('measured'):null)],
  reason:!isShown?'layer-hidden':!comparable?view.placement&&n.textureValid!==false?'placement-unavailable':(n.reason==='undefined zero'||n.level?.silence?'silence':n.reason==='zero band energy'?'no-band-energy':n.levelOnly?'too-short':'texture-undefined'):null,data:{silent:n.reason==='undefined zero'||n.rmsDb===null&&comparable===false,hypothetical:n.numericOnly===true}});
 // Whether the original can be heard is a separate question from whether it can be compared.
 out.canListen=s.canListen===true;out.listenReason=out.canListen?null:s.listenReason??(n.numericOnly?'sample':'source-missing');
 if(!comparable||!isShown){out.explainable=false;return out;}
 out.explainable=true;
 const r=recipeOf(n),label=s.familyName?.(n)??null,bands=list(view.lens==='detail'?n.detail??n.texture?.detail:n.coarse??n.texture?.coarse);
 out.label=label;
 const cal=view.placement?null:list(s.world?.stats?.domains).find(d=>(d.domain??null)===(n.comparisonDomain??null))?.calibration??null;
 const lift=liftOf(bands,cal);
 put('position',view.placement?'position-temporary':'position',as('derived-display'),{values:[value('x',num(n.x),'表示座標'),value('y',num(n.y),'表示座標'),value('z',num(n.z),'表示座標'),value('rawHeight',view.placement?null:num(lift?.total),'表示座標',view.placement?'not-applicable':null),value('zone',n.zone),value('clamped',n.displayClamped===true)],
  data:{bands:view.placement?null:bands.slice(),lift:view.placement?null:lift,placement:view.placement}});

 // The form itself.
 if(view.scaleMs!==1000||n.shortOnly){
  put('form','form-short',r?.family?as('derived-display'):'unsupported',{values:[value('family',label),value('rule',r?.rule??null)],reason:r?.family?null:'no-short-recipe'});
 }else if(!view.m6||!r?.m6){
  put('form',n.visualUnsupported?'form-unsupported':'form-generic',n.visualUnsupported||!label?'unsupported':as('derived-display'),{values:[value('family',label),value('rule',r?.rule??null)],reason:n.visualUnsupported?'appearance-cannot-draw':null});
 }else if(sky){
  const drawn=skySupport(n),m=drawn?localMorphology(n):null,peaks=drawn?localPigment(r).peaks:[];
  put('form','sky-form',m?as('derived-display'):'unsupported',{values:[value('harmonic',m?m.H:null,'割合',m?as('measured'):null),value('transient',m?m.P:null,'割合',m?as('measured'):null),value('residual',m?m.R:null,'割合',m?as('measured'):null),value('peaks',drawn?peaks.length:null,'個')],reason:!drawn?'sky-support-unavailable':m?null:'morphology-unmeasured',data:{drawn,peaks:peaks.map(p=>p.band)}});
 }else{
  const t=r.m6.topology,w=t?.kind?envelopeWitness(n,t):{ok:false,reason:t?.reason??'shape-unmeasured'};
  out.kind=t?.kind??null;
  const ranked=t?.scores?SILHOUETTE_KINDS.slice().sort((a,b)=>t.scores[b]-t.scores[a]||SILHOUETTE_KINDS.indexOf(a)-SILHOUETTE_KINDS.indexOf(b)):[];
  put('form','silhouette',t?.kind?as('derived-display'):'unsupported',{values:t?.scores?[...SILHOUETTE_KINDS.map(k=>value('score:'+k,t.scores[k],'点')),value('margin',num(t.margin),'点')]:[],reason:t?.kind?null:t?.reason??'shape-unmeasured',
   data:{kind:t?.kind??null,ranked,near:finite(t?.margin)&&t.margin<SILHOUETTE_RULES.marginReport}});
  put('envelope','silhouette',w.ok?as('measured'):w.reason==='stored-scores-not-reproduced'?'unknown':'not-measured',{values:w.ok?[value('rises',w.rises,'回'),value('heldShare',w.heldShare,'割合'),value('contrast',w.contrast,'0〜1'),value('spread',w.spread,'0〜0.5'),value('edgeLevel',w.edgeLevel,'相対'),value('middleLevel',w.middleLevel,'相対')]:[],reason:w.reason,data:w.ok?{match:w.match,bars:w.bars,threshold:w.threshold,runs:w.runs,steps:w.steps}:null});
  const m7=view.m7?r.m7:null;
  if(m7)put('details','shape-writers',m7.valid?as('derived-display'):'unsupported',{values:m7.valid?[
    ...['rank','direction','correlation','entropy','extension'].map(k=>value(k,m7.writers[k]?.valid?m7.writers[k].value:null,null,m7.writers[k]?.valid?as('measured'):'unsupported')),
    value('slotsComplete',num(m7.slots?.completeCount),'本'),value('slotsVisible',num(m7.slots?.visibleCount),'本')]:[],reason:m7.reason,data:m7.valid?{kind:m7.kind,limits:list(M7_SHAPE_RULES.slotRanges[m7.kind]).slice(),reasons:Object.fromEntries(Object.entries(m7.writers).map(([k,v])=>[k,v.valid?null:v.reason]))}:null});
 }
 const colour=view.m6&&!(sky&&!skySupport(n))?r?.m6?.color:null,aff=r?.m6?.affinity;
 if(view.m6)put('color','color',colour&&finite(aff?.u)?as('derived-display'):'unsupported',{values:colour&&finite(aff?.u)?[value('centroid',aff.u,'0〜1',as('measured')),value('hue',num(colour.h)===null?null:colour.h*360,'度'),value('saturation',num(colour.s),'0〜1'),value('lightness',num(colour.l),'0〜1')]:[],reason:colour?.reason??aff?.reason??null});
 if(view.m6&&!sky){const g=aff?.contextual??aff?.individual,o=g?['forest','snow','crystal','shore'].sort((a,b)=>g[b]-g[a]):[];
  put('ground','ground',g?as('derived-display'):'unsupported',{values:[...o.map(k=>value('material:'+k,g[k],'割合')),value('fromNeighbours',num(aff?.contextMix),'割合'),value('concentration',finite(n.geometry?.spectralEntropy)?1-n.geometry.spectralEntropy:null,'0〜1',as('measured'))],data:{main:o[0]??null,neighbours:list(aff?.usedNeighbors).length}});}
 // Structures added on top of the individual form.
 if(view.structures){
  const plan=s.formPlan,w=list(plan?.localWitnesses).find(x=>x.ownerId===id),status=view.proof==='pending'?'pending':view.proof==='failed'||!plan?'unknown':null;
  const kinds=list(w?.acceptedStructures).slice(),seq=r?.m7x5?.directionSequence;
  const step=(k,t)=>t?{kind:k,status:t.status??null,reason:t.reason??null}:null;
  put('structures','structures',status??(kinds.length?as('derived-display'):'unsupported'),{values:[value('count',status?null:kinds.length,'種'),...kinds.map(k=>value('structure:'+k,true)),...(kinds.includes('vertical-woven-wall')&&seq?.valid?[value('reversals',num(seq.reversalCount),'回',as('measured')),value('longestRun',num(seq.longestRun),'歩',as('measured'))]:[])],reason:status?status==='pending'?'proof-running':'proof-unavailable':kinds.length?null:w?.fallback??'no-supported-new-structure',
   data:{kinds,steps:[step('r1',w?.r1LocalTransition),step('shelf',w?.r2LayerTransition),step('wall',w?.r3WallTransition)].filter(Boolean)}});
  const regs=status?[]:list(plan?.r2Evidence).filter(e=>e.ownerId===id).map(e=>({status:REGION_STATUSES.includes(e.status)?e.status:'unproved',structure:e.structure??'layered-strata',span:ownerSource(e),distances:list(e.distances??e.centerline?.distances).filter(finite)}));
  if(regs.length)put('regions','regions',regs.some(x=>x.status==='accepted')?as('derived-display'):regs.some(x=>x.status==='conflict-hidden')?'hidden':'unsupported',{values:regs.flatMap((x,i)=>x.distances.map((d,j)=>value('step:'+(i+1)+'.'+(j+1),d,'Hellinger距離',as('measured')))),reason:regs.some(x=>x.status==='accepted')?null:regs[0].status,data:{entries:regs}});
 }
 const near=list(n.neighborDistances),threshold=num(cal?.threshold);
 put('relations','relations',threshold===null&&!view.placement?'unsupported':view.placement?'not-applicable':as('measured'),{values:[value('count',view.placement?null:near.length,'本'),near[0]?value('nearestDistance',num(near[0].d),'Hellinger距離'):null,ruled('threshold',threshold,'Hellinger距離')],reason:threshold===null?'ruler-needs-two':null,data:{referenceCount:num(cal?.referenceCount),nearest:near.slice(0,3).map(e=>({id:e.id,d:e.d}))}});
 if(n.structure){const h=n.structure.rhythm,a=n.structure.archive;
  put('time','time-structure',h?.valid?as('measured'):'unsupported',{values:[value('repeatPeriod',h?.valid&&h.strongest?num(h.strongest.periodSeconds):null,'秒',h?.valid?h.strongest?as('measured'):'not-applicable':'unsupported'),value('earlierLikeThis',a?.state==='exists-in-comparable-prefix'?true:a?.state==='absent-in-comparable-prefix'?false:null,null,/^(exists|absent)-in-comparable-prefix$/.test(a?.state)?as('measured'):'unsupported')],reason:h?.valid?h.strongest?null:'no-repeat-candidate':h?.reason??'rhythm-unsupported'});}
 out.sameForm=out.kind?nodes.filter(x=>x.id!==id&&!x.notComparable&&recipeOf(x)?.m6?.topology?.kind===out.kind).length:null;
 return out;
}
/** Contribution of each band to the vertical coordinate before it is held inside the
 * garden, in the frozen ruler's own terms. The total equals the projection, also on
 * an axis the reference did not vary along. */
function liftOf(p,cal){
 const b=cal?.basis?.[1],c=cal?.center;if(!Array.isArray(b)||!Array.isArray(c)||b.length!==p.length||!cal.bounds||!cal.worldLimits)return null;
 const sum=p.reduce((a,v)=>a+v,0);if(!(sum>0))return null;
 const k=cal.worldLimits[1]/cal.bounds[1],parts=p.map((v,i)=>b[i]*(Math.sqrt(v/sum)-c[i])*k);
 let up=0,down=0;parts.forEach((v,i)=>{if(v>parts[up])up=i;if(v<parts[down])down=i;});
 return {varied:cal.eigenvalues?.[1]>1e-12,parts,total:parts.reduce((a,v)=>a+v,0),up:parts[up]>0?up:null,down:parts[down]<0?down:null,bands:p.length};
}

function historyEvidence(s,{all,shown,view,as}){
 const target={kind:'history',id:'history'},out={},j=s.journal,rows=list(j?.records),last=rows.at(-1);
 if(s.demo||view.state==='empty'){out.latest=row('history.latest','history','not-applicable',{target,reason:s.demo?'hypothetical-world':'no-recording'});return out;}
 if(s.journalPending){out.latest=row('history.latest','history','pending',{target,reason:'sidecar-running'});return out;}
 if(s.journalIssue||!last){out.latest=row('history.latest','history','unknown',{target,reason:s.journalIssue?'journal-unconfirmed':'no-record'});}
 else{
  const ev=list(last.bundle?.events),byId=new Map(list(s.world?.nodes).map(n=>[n.id,n])),ids=new Map(all.map(n=>[n.id,n])),added=[...new Set(ev.filter(e=>e.kind==='A').flatMap(e=>list(e.affectedIds)))],known=added.filter(i=>ids.has(i)).sort(cmp),drawable=known.filter(i=>shown.has(i)&&!byId.get(i).notComparable&&byId.get(i).valid!==false),concealed=known.filter(i=>!shown.has(i)),undrawn=known.length-drawable.length-concealed.length;
  const current=last.bundle?.key?.coreRevision===view.revision,sameForm=!s.transformVersion||last.bundle?.key?.transformVersion===s.transformVersion;
  out.latest=row('history.latest','history','measured',{target,support:{revision:num(last.revision)},values:[value('records',rows.length,'件'),value('revision',num(last.bundle?.key?.coreRevision)),value('added',added.length,'個'),
   value('addedAtThisScale',known.length,'個'),value('addedShown',drawable.length,'個'),value('addedHidden',concealed.length,'個'),value('addedUndrawn',undrawn,'個'),value('bridges',ev.filter(e=>e.kind==='B').length,'件'),value('regional',new Set(ev.filter(e=>e.kind==='D').map(e=>e.evidence?.windowId)).size,'窓'),value('rulerChanges',ev.filter(e=>e.kind==='G'&&e.evidence?.scope==='calibration').length,'件')],
   data:{kinds:[...new Set(ev.map(e=>e.kind))].sort(),current,sameForm,addedIds:drawable,temporary:!!view.placement,hiddenLayers:new Set(concealed.map(i=>ids.get(i).sourceHash)).size,transformVersion:last.bundle?.key?.transformVersion??null,gaps:list(j.gaps).length,omitted:num(j.omitted?.count)??0}});
 }
 const g=s.growth;
 // The comparison belongs to the view it was made in. If the page looks different now,
 // the numbers stay as a record of that view and are not offered as "now". The record is
 // always made on the timbre map, so a temporary placement is another view as well.
 const compared=!!g&&/^compared/.test(g.comparisonStatus??'')&&!!g.view,same=compared&&!view.placement&&sameJson(g.view,s.growthView??null);
 const conditions=g?.view?{appearanceVersion:g.view.appearanceVersion??null,projectionVersion:g.view.projectionVersion??null,style:g.view.style??null,bands:g.view.lens==='detail'?32:8,scaleMs:num(g.view.scaleMs),hiddenSources:list(g.view.hiddenSources).slice(),map:'timbre'}:null;
 out.changes=row('history.changes','history-changes',!g?'not-measured':!compared?'not-comparable':same?as('measured'):'recorded-other-view',{target,values:g?[value('added',list(g.added).length,'個'),value('changed',compared?list(g.changed).length:null,'個'),value('heldBack',compared?list(g.unknown).length:null,'個'),value('unsupported',list(g.unsupported).length,'個')]:[],reason:!g?'only-while-open':!compared?'no-comparable-prior-view':same?null:'view-changed-since',data:g?{comparison:g.comparisonStatus??null,sameView:same,conditions,differs:compared&&!same?[...(view.placement?['placement']:[]),...viewDifferences(g.view,s.growthView)]:[]}:null});
 return out;
}
/** Which conditions of a recorded view differ from the present one. */
function viewDifferences(a,b){
 if(!b)return ['unknown'];
 return ['appearanceVersion','projectionVersion','style','lens','scaleMs','hiddenSources'].filter(k=>!sameJson(a[k]??null,b[k]??null));
}
/** Flat list of every row, in a stable order, for export and tests. */
export function evidenceRows(e){return [...Object.values(e.world??{}).flat(),...Object.values(e.node?.evidence??{}),...Object.values(e.history??{})].filter(x=>x?.evidenceId);}
