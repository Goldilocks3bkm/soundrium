// Renderer-only projection of already versioned observations.
// Never writes the v3 packet, comparison graph, original source or world coordinates.
export const VERSION='soundrium.m12.acoustic-decoration-intent.v1';
export const BAMBOO_THRESHOLD=.50; // editorial growth gate, not a scientific onset classifier
export const BAMBOO_QUIET_BEFORE=.15;
export const BAMBOO_MACRO_DOMINANCE=1.5; // within a broad support, a standout rather than repeated attacks
const U=x=>Number.isFinite(x)&&x>=0&&x<=1,C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export function bambooIntent(owner,sceneNode,scale){
 const base={version:VERSION,kind:'bamboo-shoot',ownerId:owner?.id??null,sourceHash:owner?.sourceHash??null,scaleSeconds:scale};
 const state=(status,reason,evidence=null,parameters=null)=>({...base,status,reason,evidence,parameters});
 const shape=sceneNode?.evidence?.shape;
 if(![1,5,30].includes(scale)||owner?.id!==sceneNode?.id||!shape||shape.binSeconds!==.05||!Array.isArray(shape.bins)||shape.bins.length!==scale*20||!shape.bins.every(U))return state('unavailable','complete relative RMS bins required');
 const diffs=shape.bins.slice(1).map((b,i)=>Math.max(0,b-shape.bins[i]));
 let rise=0,at=null,growthRise=0,growthAt=null,runnerUp=0,qualifying=0;
 for(let i=0;i<diffs.length;i++){
  if(diffs[i]>rise){rise=diffs[i];at=i;}
  // A large *relative* rise must start from a quiet bin inside the same
  // acquired window. No synthetic predecessor, gain comparison or gap join.
  if(shape.bins[i]<BAMBOO_QUIET_BEFORE&&diffs[i]>=BAMBOO_THRESHOLD){qualifying++;if(diffs[i]>growthRise){runnerUp=growthRise;growthRise=diffs[i];growthAt=i;}else runnerUp=Math.max(runnerUp,diffs[i]);}
 }
 let run=0;if(growthAt!==null){let a=growthAt,b=growthAt;while(a>0&&diffs[a-1]>0)a--;while(b+1<diffs.length&&diffs[b+1]>0)b++;run=b-a+1;}
 const evidence={maxPositiveRelativeRmsStep:rise,firstStrongestTransitionBin:at===null?null:at+1,growthStep:growthAt===null?null:growthRise,growthTransitionBin:growthAt===null?null:growthAt+1,growthStartRms:growthAt===null?null:shape.bins[growthAt],growthEndRms:growthAt===null?null:shape.bins[growthAt+1],qualifyingTransitionCount:qualifying,runnerUpGrowthStep:qualifying>=2?runnerUp:null,macroDominanceRatio:qualifying>=2?growthRise/runnerUp:null,consecutivePositiveSteps:run,binSeconds:.05,normalization:'within-support peak-relative RMS',growthGate:{beforeLessThan:BAMBOO_QUIET_BEFORE,positiveStepAtLeast:BAMBOO_THRESHOLD,macroMinimumDominance:BAMBOO_MACRO_DOMINANCE,version:'quiet-rise-v2'},physicalOnsetDetection:false};
 if(rise===0)return state('zero','measured no positive transition',evidence);
 if(growthAt===null)return state('below-threshold','no quiet-to-large relative rise; editorial gate, not missing evidence',evidence);
 if(scale>1&&qualifying>=2&&growthRise<BAMBOO_MACRO_DOMINANCE*runnerUp)return state('repeated-rise','macro support has multiple comparable large rises; not a standout',evidence);
 const parameters={height:.84+1.69*C(growthRise),width:1.04+.46*Math.min(run,6)/6,sheathCount:6};
 // Maximum one shoot per exact selected observation support; other
 // qualified transitions remain explicitly counted, not extra owners.
 if(!owner.comparable||!Array.isArray(owner.position)||!owner.position.every(Number.isFinite)||!sceneNode.form)return state('no-anchor','no comparable supported owner',evidence,parameters);
 if(owner.zone==='sky')return state('sky-owner','ground ornament not drawn for sky anchor',evidence,parameters);
 return state('eligible',null,evidence,parameters);
}
export function bambooRows(layer){
 const owners=layer?.nodes??[],map=new Map((layer?.scene?.nodes??[]).map(n=>[n.id,n]));
 return [...owners].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(n=>bambooIntent(n,map.get(n.id),layer.scaleSeconds));
}
export function rhythmIntent(owner,sceneNode,scale){
 const base={version:VERSION,kind:'rhythm-chimes',ownerId:owner?.id??null,sourceHash:owner?.sourceHash??null,scaleSeconds:scale};
 const state=(status,reason,evidence=null,parameters=null)=>({...base,status,reason,evidence,parameters});
 const c=sceneNode?.evidence?.structure?.rhythm;
 if(![1,5,30].includes(scale)||owner?.id!==sceneNode?.id||!c||!Number.isFinite(c.periodSeconds)||c.periodSeconds<.15-1e-9||Math.abs(c.periodSeconds*20-Math.round(c.periodSeconds*20))>1e-8||c.periodSeconds*3>scale+1e-8||!U(c.acf)||c.acf<.55)return state('unavailable','supported strongest ACF candidate required');
 const evidence={periodSeconds:c.periodSeconds,acf:c.acf,candidateOnly:true,phaseKnown:false};
 const spacing=.52+.44*C(Math.log1p(c.periodSeconds/.15)/Math.log1p(10/.15));
 const parameters={spacing,height:2.21,width:spacing*2+.65,bellCount:3,clarity:c.acf};
 if(!owner.comparable||!Array.isArray(owner.position)||!owner.position.every(Number.isFinite)||!sceneNode.form)return state('no-anchor','no comparable supported owner',evidence,parameters);
 if(owner.zone==='sky')return state('sky-owner','ground ornament not drawn for sky anchor',evidence,parameters);
 return state('eligible',null,evidence,parameters);
}
export function recurrenceIntent(owner,sceneNode,scale){
 const base={version:VERSION,kind:'return-weave',ownerId:owner?.id??null,sourceHash:owner?.sourceHash??null,scaleSeconds:scale};
 const state=(status,reason,evidence=null,parameters=null)=>({...base,status,reason,evidence,parameters});
 const q=sceneNode?.evidence?.structure?.recurrence;
 if(![1,5,30].includes(scale)||owner?.id!==sceneNode?.id||!q||!U(q.RR))return state('unavailable','supported RR required');
 const evidence={RR:q.RR,DET:U(q.DET)?q.DET:null,LAM:U(q.LAM)?q.LAM:null};
 if(q.RR===0)return state('zero','measured no recurrence cells',evidence);
 const parameters={width:2.92,height:2,apertures:2+Math.round(4*q.RR),braidSteps:evidence.DET===null?null:Math.round(4*evidence.DET),shelfSteps:evidence.LAM===null?null:Math.round(4*evidence.LAM)};
 if(!owner.comparable||!Array.isArray(owner.position)||!owner.position.every(Number.isFinite)||!sceneNode.form)return state('no-anchor','no comparable supported owner',evidence,parameters);
 if(owner.zone==='sky')return state('sky-owner','ground ornament not drawn for sky anchor',evidence,parameters);
 return state('eligible',null,evidence,parameters);
}
function supportedGround(owner,node){return owner?.comparable===true&&Array.isArray(owner.position)&&owner.position.length===3&&owner.position.every(Number.isFinite)&&!!node?.form;}
function groundResult(owner,node,state,evidence,parameters){if(!supportedGround(owner,node))return state('no-anchor','no comparable supported owner',evidence,parameters);if(owner.zone==='sky')return state('sky-owner','ground ornament not drawn for sky anchor',evidence,parameters);return state('eligible',null,evidence,parameters);}
export function predictionIntent(owner,sceneNode,scale){
 const base={version:VERSION,kind:'prediction-fork',ownerId:owner?.id??null,sourceHash:owner?.sourceHash??null,scaleSeconds:scale},state=(status,reason,evidence=null,parameters=null)=>({...base,status,reason,evidence,parameters});
 const p=sceneNode?.evidence?.structure?.prediction;
 if(![1,5,30].includes(scale)||owner?.id!==sceneNode?.id||!p||!Number.isSafeInteger(p.supportCount)||p.supportCount<1||p.supportCount>scale)return state('unavailable','supported comparison-error history required');
 const previousError=U(p.previousError)?p.previousError:null,medianError=U(p.medianError)?p.medianError:null;
 if(previousError===null&&medianError===null)return state('unavailable','both comparison errors unavailable');
 const evidence={previousError,medianError,supportCount:p.supportCount,futurePrediction:false},parameters={width:2.8,height:2.21,previousError,medianError};
 return groundResult(owner,sceneNode,state,evidence,parameters);
}
export function motionIntent(owner,sceneNode,scale){
 const base={version:VERSION,kind:'motion-strata',ownerId:owner?.id??null,sourceHash:owner?.sourceHash??null,scaleSeconds:scale},state=(status,reason,evidence=null,parameters=null)=>({...base,status,reason,evidence,parameters});
 const m=sceneNode?.evidence?.motion;if(![1,5,30].includes(scale)||owner?.id!==sceneNode?.id||!m)return state('unavailable','supported motion measurement required');
 const withinTV=U(m.withinTV)?m.withinTV:null,betweenH=scale!==1&&U(m.betweenH)?m.betweenH:null;
 if(withinTV===null&&betweenH===null)return state('unavailable','neither motion measurement available');
 const evidence={withinTV,betweenH,physicalMotion:false},parameters={width:2.95,height:1.6,withinTV,betweenH};
 return groundResult(owner,sceneNode,state,evidence,parameters);
}
export const DECORATION_KINDS=['bamboo-shoot','rhythm-chimes','return-weave','prediction-fork','motion-strata'];
export const DECORATION_NAMES={'bamboo-shoot':'タケノコ','rhythm-chimes':'小鐘','return-weave':'織り壁','prediction-fork':'予想芽','motion-strata':'揺らぎの地層'};
export function ownerDecorationRows(owner,node,scale){return [bambooIntent(owner,node,scale),rhythmIntent(owner,node,scale),recurrenceIntent(owner,node,scale),predictionIntent(owner,node,scale),motionIntent(owner,node,scale)];}
export function decorationRows(layer){const owners=layer?.nodes??[],map=new Map((layer?.scene?.nodes??[]).map(n=>[n.id,n]));return [...owners].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).flatMap(n=>ownerDecorationRows(n,map.get(n.id),layer.scaleSeconds));}
function hash(id){let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
function stableRank(a,b){const x=a.ownerId+'|'+(a.kind??''),y=b.ownerId+'|'+(b.kind??'');return hash(x)-hash(y)||(x<y?-1:x>y?1:0);}
// Selection first, then exact source groups round-robin, interleaving hashed
// owner order. A display allowance must not favor one file simply because its
// SHA sorts first. If there are more sources than slots, omission is explicit.
export function rankedDecorations(rows,selected){
 const eligible=rows.filter(r=>r.status==='eligible'),first=eligible.filter(r=>r.ownerId===selected).sort(stableRank),groups=new Map(),key=r=>JSON.stringify([r.sourceHash??'unknown-source',r.kind??'unknown-kind']);
 for(const r of eligible){if(r.ownerId===selected)continue;const k=key(r),g=groups.get(k)??[];g.push(r);groups.set(k,g);}
 const firstGroups=new Set(first.map(key));const ks=[...groups.keys()].sort((a,b)=>firstGroups.has(a)-firstGroups.has(b)||hash(a)-hash(b)||(a<b?-1:a>b?1:0));for(const g of groups.values())g.sort(stableRank);
 const out=[...first];let active=ks.map(k=>({g:groups.get(k),i:0}));
 while(active.length){const next=[];for(const e of active){out.push(e.g[e.i++]);if(e.i<e.g.length)next.push(e);}active=next;}
 return out;
}
export function prioritizeDecorations(rows,selected,budget,cost){
 if(!Number.isFinite(budget)||budget<0||!Number.isFinite(cost)||cost<=0)throw Error('display-only budget required');
 const eligible=rankedDecorations(rows,selected),shown=eligible.slice(0,Math.floor(budget/cost));
 return {eligible:eligible.length,shown,shownIds:shown.map(r=>r.ownerId),budget,estimatedTriangles:shown.length*cost};
}
export function planDecorationLod(rows,selected,budget,maxDetail,cost,minDetail='compact'){
 if(!Number.isFinite(budget)||budget<0)throw Error('display-only budget required');
 const ordered=['marker','compact','low','medium','full'],levels=ordered.slice(ordered.indexOf(minDetail),ordered.indexOf(maxDetail)+1);if(!levels.length||!ordered.includes(minDetail)||!ordered.includes(maxDetail))throw Error('invalid decoration detail');
 const ranked=rankedDecorations(rows,selected),shown=[];let left=budget;
 for(const row of ranked){const c=cost(row.kind,minDetail);if(!Number.isFinite(c)||c<=0)throw Error('invalid decoration cost');if(c<=left){shown.push({row,detail:minDetail});left-=c;}}
 for(const entry of shown.filter(x=>x.row.ownerId===selected))for(const d of levels.slice(1)){const delta=cost(entry.row.kind,d)-cost(entry.row.kind,entry.detail);if(delta<=left){left-=delta;entry.detail=d;}else break;}
 for(let i=1;i<levels.length;i++)for(const e of shown){if(e.detail!==levels[i-1])continue;const delta=cost(e.row.kind,levels[i])-cost(e.row.kind,e.detail);if(delta<=left){left-=delta;e.detail=levels[i];}}
 return {eligible:ranked.length,shown,shownIds:shown.map(x=>x.row.ownerId),budget,estimatedTriangles:budget-left};
}
export const planBambooLod=(rows,selected,budget,maxDetail,cost)=>planDecorationLod(rows,selected,budget,maxDetail,(_,detail)=>cost(detail));
export function describeRhythm(r){
 if(!r)return '';if(!r.evidence)return '時の小鐘：有効な周期候補なし／未対応。';
 return '時の小鐘：周期候補 '+r.evidence.periodSeconds.toFixed(2)+'秒、ACF '+r.evidence.acf.toFixed(3)+'（拍子や位相ではない）'+(r.status==='eligible'?'。':'／接地造形なし。');
}
export function describeBamboo(r){
 if(!r)return '';
 if(!r.evidence)return 'タケノコ：50msの相対RMS観測が未対応。';
 const e=r.evidence,reason={zero:'正の変化なし（測定済み）','below-threshold':'直前<0.15かつ正差≥0.50の条件なし','repeated-rise':'広域尺度で同程度の反復立ち上がり（芽なし）','no-anchor':'対応する観測地点なし','sky-owner':'空の観測地点なので地面の造形を省略',eligible:'芽の造形候補'}[r.status]??'未対応';
 return 'タケノコ：相対RMSの最大正差 '+e.maxPositiveRelativeRmsStep.toFixed(3)+'、発芽条件に合う変化 '+e.qualifyingTransitionCount+'個'+(e.growthStep===null?'':'、最大合格差 '+e.growthStep.toFixed(3)+'、連続上昇 '+e.consecutivePositiveSteps+'段階')+'（50ms窓）／'+reason+'。';
}

export function describeRecurrence(r){
 if(!r)return '';if(!r.evidence)return '回帰の織り壁：未対応。';
 const e=r.evidence,fmt=x=>x===null?'未観測':x.toFixed(3),text='回帰の織り壁：RR '+fmt(e.RR)+'、DET '+fmt(e.DET)+'、LAM '+fmt(e.LAM);
 return text+(r.status==='zero'?'（回帰セルなし）':r.status==='eligible'?'（独立した三部位）':'（対応する接地造形なし）')+'。';
}

const obsFmt=x=>x===null?'未観測':x.toFixed(3);
export function describePrediction(r){if(!r?.evidence)return '予想芽：比較誤差未対応。';const e=r.evidence;return '予想芽：直前 '+obsFmt(e.previousError)+'、中央値 '+obsFmt(e.medianError)+'（比較誤差、未来予測ではない）'+(r.status==='eligible'?'。':'／接地造形なし。');}
export function describeMotion(r){if(!r?.evidence)return '揺らぎの地層：動きの観測未対応。';const e=r.evidence;return '揺らぎの地層：窓内TV '+obsFmt(e.withinTV)+'、秒間H '+obsFmt(e.betweenH)+'（物理的移動ではない）'+(r.status==='eligible'?'。':'／接地造形なし。');}
export function describeDecoration(r){return ({'bamboo-shoot':describeBamboo,'rhythm-chimes':describeRhythm,'return-weave':describeRecurrence,'prediction-fork':describePrediction,'motion-strata':describeMotion}[r?.kind]??(()=>''))(r);}
