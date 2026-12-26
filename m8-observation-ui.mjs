// M8 read-only observation cards. Mount only on panel open / input change.
// No storage, microphone, audio or camera changes are performed here.
import {compareDerivedParents,compareCommonPhases,PHASES} from './m8-short-scales.mjs';
const F=Number.isFinite,cmp=(a,b)=>a<b?-1:a>b?1:0;
const fmt=v=>F(v)?v.toFixed(4):'比較不能',num=v=>Number.isSafeInteger(v)&&v>=0?String(v):'—';
const short=s=>typeof s==='string'?(s.length>30?s.slice(0,10)+'…'+s.slice(-13):s):'不明';
const keys=['equalMixture','energyMixture','alignedMean','grain'];
const names={equalMixture:'混合・等しい重み',energyMixture:'混合・帯域パワー重み',alignedMean:'時間配置・同じ位置',grain:'粒・相互最近傍'};
const metric=(r,k)=>k==='grain'?r?.grain?.distance:r?.[k];
const reasons={
 'below-active-step-floor':'方向を定義する変化不足（計測済み）','comparison-definition-changed-or-missing':'比較の定義が異なるか不明','comparison-domain-or-class-changed':'比較領域が異なる','old-observation-changed':'以前と観測値が異なる','old-set-not-subset':'以前の支持点が不足','distance-unavailable':'距離が未計測','invalid-or-over-budget-input':'入力未対応または計算上限','mixed-comparison-domain-or-class':'異なる比較領域','counterfactual-set-budget-exceeded':'反実仮想の計算上限','recording-unit-budget-exceeded':'録音単位の計算上限',
 invalid_parent_support:'親区間の支持が不足',invalid_parent_phase:'位相の支持が不足',missing_or_unequal_child_support:'子区間が不足・不連続',missing_or_invalid_child:'子区間が未計測・無効',child_parent_or_pooling_mismatch:'親区間または集約条件の不一致',child_domain_mismatch:'比較領域の不一致',level_envelope_mismatch:'包絡の支持が不一致',incompatible_derived_parent:'同じ尺度・比較領域ではないか、親が未計測',missing_or_incompatible_distribution:'分布が未計測・不一致',invalid_candidate_set:'比較候補の支持が不足','invalid-e1-subset':'E1の明示候補集合が不正','explicit-e1-subset-exclusion':'E1の明示候補集合に含めていない','no-explicit-e1-candidates':'E1の明示候補がありません'
};
const reason=r=>typeof r==='string'?(reasons[r]??r):'未確認';
const statusNames={complete:'条件成立', 'partial-support':'部分支持の範囲のみ',unsupported:'比較不能','no-old-observations':'以前の観測なし','no-new-observations':'追加の観測なし','no-old-support':'以前の支持なし','no-new-support':'追加の支持なし','insufficient-old-pairs':'以前の点の組が不足','old-observation-changed':'以前の観測が変化',current:'現在の比較記録',historical:'過去の追加時点の記録',ready:'履歴の照合済み',unverified:'現在の世界との照合が未確認',unavailable:'記録を読み取れません',stale:'現在の世界との照合が不成立',missing:'記録なし',blocked:'記録を確認できません'};
function textLabel(v,fallback){return typeof v==='string'&&v.trim()?v:fallback;}
function el(doc,tag,text,cls){const n=doc.createElement(tag);if(text!==undefined&&text!==null)n.textContent=String(text);if(cls)n.className=cls;if(tag==='small'){n.style.display='block';n.style.overflowWrap='anywhere';}return n;}
function note(doc,text){return el(doc,'p',text,'note');}
function card(doc,title){const c=el(doc,'section',null,'info-card m8-observation-card');c.append(el(doc,'b',title));return c;}
function action(doc,label,fn,disabled=false){
 const b=el(doc,'button',label,'m8-observation-action');b.type='button';b.disabled=!!disabled;b.style.minHeight='44px';b.style.maxWidth='100%';b.style.width='auto';b.style.margin='3px 3px 3px 0';b.style.padding='8px 12px';b.style.lineHeight='1.35';b.style.whiteSpace='normal';b.style.overflowWrap='anywhere';
 if(!disabled&&typeof fn==='function')b.addEventListener('click',fn);return b;
}
function nodeButton(doc,id,o){
 const label=textLabel(typeof o.nodeLabel==='function'?o.nodeLabel(id):null,short(id));
 const enabled=typeof id==='string'&&id.length>0&&typeof o.onSelectNode==='function'&&(typeof o.canSelectNode!=='function'||o.canSelectNode(id)===true);
 const b=enabled?action(doc,label,()=>o.onSelectNode(id)):el(doc,'span',label+(typeof o.onSelectNode==='function'?'（現在は選択できない）':''));
 b.title=typeof id==='string'?id:'';b.style.overflowWrap='anywhere';if(enabled)b.setAttribute('aria-label','観測点を選ぶ：'+label);return b;
}
function sourceName(unit,o){return textLabel(typeof o.sourceLabel==='function'?o.sourceLabel(unit):null,'録音 '+short(unit));}
function lineNodes(doc,ids,o){
 const wrap=el(doc,'div',null,'m8-observation-nodes');wrap.style.display='flex';wrap.style.flexWrap='wrap';wrap.style.gap='.3rem';
 for(const id of ids??[])wrap.append(nodeButton(doc,id,o));return wrap;
}
function lazyDetails(doc,title,make){
 const d=el(doc,'details'),s=el(doc,'summary',title);d.append(s);s.style.minHeight='44px';let made=false;
 d.addEventListener('toggle',()=>{if(d.open&&!made){made=true;make(d);}});return d;
}
// Incremental DOM materialisation, not an estimator. Actual available count
// is separate from evidence omitted by measurement/storage budgets.
function paged(doc,rows,render,chunk=6){
 const wrap=el(doc,'div'),list=el(doc,'div');let i=0;wrap.append(list);
 const more=action(doc,'さらに表示',add);function add(){const end=Math.min(rows.length,i+chunk);for(;i<end;i++)list.append(render(rows[i],i));more.hidden=i>=rows.length;more.textContent='さらに表示（残り '+(rows.length-i)+'件）';}
 wrap.append(more);add();return wrap;
}
function pathDetail(doc,p,o,title){
 const ids=Array.isArray(p?.ids)?p.ids:[],edges=Array.isArray(p?.edges)?p.edges:[];
 const d=lazyDetails(doc,title+' · '+num(edges.length)+'区間 · 最大 '+fmt(p?.bottleneck),body=>{
  if(!ids.length||edges.length!==ids.length-1){body.append(note(doc,'経路の証拠なし・未確認'));return;}
  const seq=el(doc,'ol');seq.style.paddingInlineStart='1.4rem';
  for(let i=0;i<ids.length;i++){const li=el(doc,'li');li.append(nodeButton(doc,ids[i],o));if(i)li.append(el(doc,'small',' ← 距離 '+fmt(edges[i-1]?.distance)));seq.append(li);}body.append(seq);
 });return d;
}
function counterfactualCard(doc,w,c,o){
 const d=el(doc,'div');if(!c?.valid){d.append(note(doc,'録音単位の反実仮想：比較不能（'+reason(c?.reason)+'）'));return d;}
 const row=(c.rows??[]).find(r=>r.a===w.a&&r.b===w.b||r.a===w.b&&r.b===w.a);
 if(!row){d.append(note(doc,'録音単位の反実仮想：この組の詳細は未提示。'));return d;}
 d.append(note(doc,'録音の一部だけを仮に追加／除外した時の定規上の比較。原因・必要な実録音の断定ではありません。'));
 const per=Array.isArray(row.perUnit)?row.perUnit:[];
 for(const x of per){const r=el(doc,'div');r.append(el(doc,'b',sourceName(x.unit,o)),el(doc,'small','単独 '+fmt(x.alone)+' / 除いた時 '+fmt(x.without)),el(doc,'p',[x.aloneSufficient===true?'単独で最終値に到達':null,x.necessaryForFinalBottleneck===true?'この試験内で除外すると最終値に届かない':null,x.necessaryForAnyImprovement===true?'除外すると改善が消える':null].filter(Boolean).join('・')||'この条件では上記の判定なし'));d.append(r);}
 for(const x of row.declaredSubsets??[]){const r=el(doc,'div');r.append(el(doc,'small',(x.units??[]).map(u=>sourceName(u,o)).join(' + ')+'：'+fmt(x.bottleneck)+(x.minimalAtTarget===true?'（この明示集合の単位除外試験では最小）':'')));for(const u of x.removals??[])r.append(el(doc,'small',sourceName(u.unit,o)+' を除外：'+fmt(u.bottleneck)));d.append(r);}
 if(row.alternativeSingletons?.length>1)d.append(note(doc,'同じ最終値に単独で届く別案：'+row.alternativeSingletons.map(u=>sourceName(u,o)).join('、')));
 d.append(note(doc,'評価したのは全追加集合・単独・単位除外・明示された部分集合のみ。全組合せを網羅したとは言えません。'));
 return d;
}
function stageCard(doc,s,o){
 const c=el(doc,'div',null,'m8-observation-stage');c.append(el(doc,'b','合流段階 · 最大距離 '+fmt(s.level)),el(doc,'p','以前の群 '+num(s.oldGroupCount??s.oldGroups?.length)+' → 現在の群 '+num(s.newComponentCount??s.newComponent?.length)+'点・改善した組 '+num(s.improvedPairCount)));
 if(Array.isArray(s.endpointPair))c.append(lineNodes(doc,s.endpointPair,o));
 const status=s.pathWitnessStatus;
 c.append(note(doc,status==='verified'?'代表経路の証拠あり':status==='omitted-by-display-budget'?'代表経路は詳細の上限で省略（合流数は集計済み）':status==='omitted-by-storage-budget'?'代表経路は記録容量の上限で省略（合流数は集計済み）':'代表経路の証拠状態が不明'));
 if(Array.isArray(s.oldGroups)||Array.isArray(s.newComponent))c.append(lazyDetails(doc,'合流した観測点',body=>{
  for(const [i,g] of (s.oldGroups??[]).entries()){body.append(el(doc,'small','以前の群 '+(i+1)),lineNodes(doc,g,o));}
  if(Array.isArray(s.newComponent))body.append(el(doc,'small','現在の群'),lineNodes(doc,s.newComponent,o));
  if(s.membersOmitted||s.memberOmitted)body.append(note(doc,'詳細の一部が記録上限で省略されています。'));
 }));
 return c;
}
// The journal has verified the receipt digest. This additionally validates
// the actually presented path shape before giving it to a visual callback;
// never construct a substitute direct A→B link for absent/malformed paths.
function checkedPath(p,w,value){
 if(!F(value)||value<0||!Array.isArray(p?.ids)||p.ids.length<2||p.ids.length>360||p.ids.some(id=>typeof id!=='string'||!id)||new Set(p.ids).size!==p.ids.length||p.ids[0]!==w.a||p.ids.at(-1)!==w.b||!Array.isArray(p.edges)||p.edges.length!==p.ids.length-1)return null;
 if(p.edges.some((e,i)=>e?.a!==p.ids[i]||e?.b!==p.ids[i+1]||!F(e.distance)||e.distance<0)||p.bottleneck!==value||Math.max(...p.edges.map(e=>e.distance))!==value)return null;
 return {ids:p.ids.slice(),edges:p.edges.map(e=>({a:e.a,b:e.b,distance:e.distance}))};
}
function witnessCard(doc,w,c,o){
 const r=el(doc,'section',null,'m8-observation-witness');r.append(lineNodes(doc,[w.a,w.b],o),el(doc,'b',fmt(w.before)+' → '+fmt(w.after)),el(doc,'small','最大の一歩の差 '+fmt(w.reduction)+(w.stageRepresentative?' · 合流の代表':'')));
 if(w.oldPath)r.append(pathDetail(doc,w.oldPath,o,'以前の実経路'));else r.append(note(doc,'以前の経路は未提示。'));
 if(w.newPath)r.append(pathDetail(doc,w.newPath,o,'追加後の実経路'));else r.append(note(doc,'追加後の経路は未提示。'));
 if(typeof o.onShowPath==='function'&&!o.historical){
  const path=checkedPath(w.newPath,w,w.after),old=checkedPath(w.oldPath,w,w.before),valid=path&&old&&w.before>w.after;
  const available=()=>!!valid&&path.ids.every(id=>typeof o.canSelectNode!=='function'||o.canSelectNode(id)===true);
  const b=action(doc,'橋を世界に映す',()=>{if(available())o.onShowPath({kind:'m8-bridge',a:w.a,b:w.b,ids:path.ids.slice(),edges:path.edges.map(e=>({...e})),before:w.before,after:w.after,reduction:w.reduction,receiptRevision:o.receiptRevision??null});},!available());
  r.append(b);if(!valid)r.append(note(doc,'実経路の支持を確認できません。橋を代わりに作ることはありません。'));else if(!available())r.append(note(doc,'現在の表示・選択で経路上のいずれかの点が利用できないため、橋を映せません。'));
 }
 if(Array.isArray(w.sourceReferences)&&w.sourceReferences.length)r.append(lazyDetails(doc,'経路の原録音・観測区間',body=>body.append(paged(doc,w.sourceReferences,x=>{
  const a=el(doc,'div');a.append(nodeButton(doc,x.id,o),el(doc,'small',sourceName(x.sourceHash,o)+' · 原録音フレーム '+num(x.startFrame)+'〜'+num(x.endFrame)));return a;
 },8))));
 r.append(lazyDetails(doc,'録音単位の反実仮想',body=>body.append(counterfactualCard(doc,w,c,o))));
 return r;
}
function bridgeDomain(doc,d,o){
 const c=card(doc,'比較領域 '+short(d.domain));c.title=typeof d.domain==='string'?d.domain:'';
 c.append(el(doc,'p',statusNames[d.status]??reason(d.status)));
 const k=d.counts??{};c.append(el(doc,'small','以前 '+num(k.oldEligible)+' / '+num(k.oldTotal)+'点・追加 '+num(k.addedEligible)+' / '+num(k.addedTotal)+'点'));
 if(k.unavailableOld!==undefined||k.unavailableAdded!==undefined)c.append(el(doc,'small','比較不能：以前 '+num(k.unavailableOld)+'・追加 '+num(k.unavailableAdded)));
 if(Array.isArray(d.unavailable)&&d.unavailable.length)c.append(lazyDetails(doc,'比較不能の内訳',body=>{for(const x of d.unavailable)body.append(el(doc,'p',reason(x.reason)+'：以前 '+num(x.old)+'・追加 '+num(x.added)));}));
 if(Array.isArray(d.unavailableRows)&&d.unavailableRows.length)c.append(lazyDetails(doc,'比較不能の観測点 '+d.unavailableRows.length+'件',body=>body.append(paged(doc,d.unavailableRows,x=>{
  const a=el(doc,'div');a.append(nodeButton(doc,x.id,o),el(doc,'small',sourceName(x.sourceHash,o)+' · '+reason(x.reason)));return a;
 },8))));
 if(F(d.unavailableRowsOmitted)&&d.unavailableRowsOmitted>0)c.append(note(doc,'比較不能の点の詳細 '+num(d.unavailableRowsOmitted)+'件は上限で省略。'));
 const r=d.result;
 if(!r||r.valid===false||!['complete','partial-support'].includes(d.status)){if(d.reason||r?.reason)c.append(note(doc,reason(d.reason??r?.reason)));c.append(note(doc,'この領域の合流・改善を判断できません。比較不能を距離0や遠い点に置換しません。'));return c;}
 if(d.status==='partial-support')c.append(note(doc,'以下は支持がそろった点だけの集計です。比較不能な点を含む世界全体については判断できません。'));
 c.append(el(doc,'p','改善した以前の組 '+num(r.improvedCount)+' / '+num(r.oldPairsCount??r.pairs?.length)+'、最大の減少 '+fmt(r.maxReduction)));
 if(r.improvedCount===0)c.append(note(doc,'対象の組では最大の一歩が小さくなった例はありません。支持外の組については不明です。'));
 const stages=Array.isArray(r.stages)?r.stages:[],witnesses=Array.isArray(r.witnesses)?r.witnesses:[];
 if(stages.length)c.append(el(doc,'b','合流の段階 '+num(r.stageCount??stages.length)+'件（詳細 '+stages.length+'件）'),paged(doc,stages,s=>stageCard(doc,s,o)));
 if(witnesses.length)c.append(el(doc,'b','実際に確かめた代表の組 '+witnesses.length+'件'),paged(doc,witnesses,w=>witnessCard(doc,w,r.counterfactuals,o),4));
 const omitted=r.witnessOmitted;if(F(omitted)&&omitted>0)c.append(note(doc,'詳細経路が省略された改善組 '+num(omitted)+'件。全組の改善数と代表経路の件数は別です。'));
 if(F(r.stageOmitted)&&r.stageOmitted>0)c.append(note(doc,'段階の詳細が省略された '+num(r.stageOmitted)+'件。'));
 c.append(note(doc,'実際の音色定規上で観測点をたどる経路です。地理的な道・聴こえ方の尺度・音源の因果を表しません。'));return c;
}
function currentReceiptCard(doc,r,o){
 const wrap=el(doc,'div');
 if(r.evidenceOmittedByStorageBudget>0)wrap.append(note(doc,'記録容量の上限による代表経路の省略 '+num(r.evidenceOmittedByStorageBudget)+'件。'));
 if(!Array.isArray(r.domains)||!r.domains.length)wrap.append(note(doc,'比較可能な領域の記録がありません。'));
 else wrap.append(paged(doc,r.domains,d=>bridgeDomain(doc,d,{...o,receiptRevision:r.afterRevision}),3));
 return wrap;
}
function historyCard(doc,h,current,o){
 if(!h)return null;const panel=card(doc,'過去の追加記録');
 panel.append(note(doc,'追加した当時の観測による履歴です。現在の比較結果ではなく、現在の世界に過去の橋を投影しません。'));
 if(h.status!=='ready'){panel.append(note(doc,statusNames[h.status]??'過去の記録を確認できません'));return panel;}
 const rows=(Array.isArray(h.receipts)?h.receipts:[]).filter(x=>x?.status==='historical'&&x.receipt&&(!current?.id||x.receipt.id!==current.id));
 if(!rows.length){panel.append(note(doc,'確認済みの過去の追加記録はありません。'));return panel;}
 panel.append(lazyDetails(doc,'過去の記録 '+rows.length+'件',body=>body.append(paged(doc,rows,x=>{
  const r=x.receipt;return lazyDetails(doc,'過去の記録 '+num(r.beforeRevision)+' → '+num(r.afterRevision)+(r.sourceHash?' · '+sourceName(r.sourceHash,o):''),d=>{
   d.append(note(doc,'過去の比較（現在の成立・距離ではありません）'),currentReceiptCard(doc,r,{...o,historical:true,onShowPath:undefined}));
  });
 },3))));return panel;
}
/** Accept journal.readLatest() state; only verified current receipt used.
 * Dedicated mount container, synchronous DOM only, no autoplay. */
export function mountM8BridgePanel(container,o={}){
 if(!container?.ownerDocument)throw new TypeError('M8 bridge container required');
 const doc=container.ownerDocument,root=el(doc,'section',null,'m8-observation-panel');root.setAttribute('aria-label','録音追加による音の合流');
 const head=card(doc,'音の川幅・合流の記録');head.append(note(doc,'以前の点どうしをつなぐ「最大の一歩」が、新しい観測点が加わることで小さくなるかを、同じ音色定規で確かめます。以前の距離や観測座標は書き換えません。'));root.append(head);
 const j=o.journal;if(j?.status!=='current'||!j.receipt){head.append(el(doc,'p',statusNames[j?.status]??'現在の比較記録を確認できません'),note(doc,'現在の記録が確認できないため、合流・改善は未計測／比較不能です。過去の記録を現在の結果として表示しません。'));if(j?.reason)head.append(note(doc,reason(j.reason)));const h=historyCard(doc,o.history,null,o);if(h)root.append(h);container.replaceChildren(root);return root;}
 const r=j.receipt;head.append(el(doc,'small','追加の記録 '+num(r.beforeRevision)+' → '+num(r.afterRevision)));
 if(r.sourceHash)head.append(el(doc,'small','追加録音：'+sourceName(r.sourceHash,o)));
 root.append(currentReceiptCard(doc,r,o));const h=historyCard(doc,o.history,r,o);if(h)root.append(h);
 head.append(note(doc,'この追加記録は端末内の独立した記録です。既存の世界バックアップには含まれません。'));
 container.replaceChildren(root);return root;
}
// Ranking model is prepared once on panel open/input change. Equal numerical
// ties use competition rank; stable lexical display only, no fake tie break.
function ranks(rows,k,value=r=>metric(r.result,k)){
 const sorted=rows.filter(r=>F(value(r))).slice().sort((a,b)=>value(a)-value(b)||cmp(a.id,b.id)),ranks=new Map();let prev,rank=0;
 sorted.forEach((r,i)=>{const v=value(r);if(i===0||v!==prev)rank=i+1;prev=v;ranks.set(r.id,rank);});return ranks;
}
const identity=r=>typeof r?.id==='string'&&r.id.length>0;
const unsupported=x=>({valid:false,reason:x??'missing_or_invalid_child'});
function deriveRow(anchor,r,parentId,scaleMs){
 if(anchor?.parentId!==parentId||anchor?.childScaleMs!==scaleMs||anchor?.phaseMs!==0||!anchor.valid)return unsupported(anchor?.reason??'invalid_parent_support');
 const candidate=r?.derived;
 if(candidate?.parentId!==r.id||candidate?.childScaleMs!==scaleMs||candidate?.phaseMs!==0||!candidate.valid)return unsupported(candidate?.reason??r?.reason??'missing_or_invalid_child');
 return compareDerivedParents(anchor,candidate);
}
const phasesOf=(x,id,scaleMs)=>({id,phases:(Array.isArray(x?.phases)?x.phases:[]).filter(r=>r?.childScaleMs===scaleMs&&r.parentId===id)});
/** Explicit verified derived objects, not source rows or PCM.
 * candidates: [{id: canonicalParentId, derived: derivedObject|null, reason?}]
 * phaseAnchor/candidates: {id, phases:[derivedObject,...]} all same IDs.
 * Missing members remain rows. Caller can pass previously fetched sidecar
 * state; comparison is numeric only and never reads audio or storage. */
export function buildM8ShortScalePanelModel({parentId,scaleMs,anchor,candidates=[],phaseAnchor=null,phaseCandidates=[],phaseCandidateIds=null,phaseExcludedReasons={},status='current',reason:why=null}={}){
 const base={parentId,scaleMs,status,reason:why,rows:[],eligibleCount:0,phase:null,valid:false};
 if(status!=='current')return base;
 if(typeof parentId!=='string'||![50,250].includes(scaleMs)||!Array.isArray(candidates)||candidates.length>360||candidates.some(r=>!identity(r)||r.id===parentId)||new Set(candidates.map(r=>r.id)).size!==candidates.length)return {...base,reason:'invalid_candidate_set'};
 const rows=candidates.map(r=>{const result=deriveRow(anchor,r,parentId,scaleMs),eligible=result.valid===true&&keys.every(k=>F(metric(result,k)));return {id:r.id,result,eligible,reason:eligible?null:result.reason??'missing_or_incompatible_distribution',ranks:null};});
 const eligible=rows.filter(r=>r.eligible),maps=Object.fromEntries(keys.map(k=>[k,ranks(eligible,k)]));
 for(const r of eligible)r.ranks=Object.fromEntries(keys.map(k=>[k,maps[k].get(r.id)]));
 const pmap=new Map(),duplicates=new Set();for(const p of Array.isArray(phaseCandidates)?phaseCandidates:[]){if(pmap.has(p?.id))duplicates.add(p.id);else pmap.set(p?.id,p);}
 // E1 uses one explicit, disclosed candidate pool if supplied. It remains
 // fixed across every phase. Never silently drop edge or missing candidates.
 const allIds=candidates.map(r=>r.id),explicit=phaseCandidateIds!==null&&phaseCandidateIds!==undefined;
 const subsetValid=!explicit||Array.isArray(phaseCandidateIds)&&new Set(phaseCandidateIds).size===phaseCandidateIds.length&&phaseCandidateIds.every(id=>allIds.includes(id));
 const phaseIds=subsetValid?(explicit?phaseCandidateIds.slice():allIds):[],phaseSet=new Set(phaseIds);
 const exclusionReason=id=>phaseExcludedReasons instanceof Map?phaseExcludedReasons.get(id):phaseExcludedReasons?.[id];
 const excluded=allIds.filter(id=>!phaseSet.has(id)).map(id=>({id,reason:subsetValid?(typeof exclusionReason(id)==='string'?exclusionReason(id):'explicit-e1-subset-exclusion'):'invalid-e1-subset'}));
 const phaseMeta={explicitSubset:explicit,declaredCandidateIds:phaseIds,candidateCount:phaseIds.length,requestedCount:allIds.length,excluded};
 const phaseInput=phaseIds.map(id=>phasesOf(duplicates.has(id)?null:pmap.get(id),id,scaleMs));
 const phases=subsetValid&&phaseInput.length?compareCommonPhases(phasesOf(phaseAnchor,parentId,scaleMs),phaseInput):null;
 let phase=phases?{...phases,...phaseMeta}:explicit?{valid:false,reason:subsetValid?'no-explicit-e1-candidates':'invalid-e1-subset',commonMask:[],coverage:'none',rows:[],...phaseMeta}:null;
 if(Array.isArray(phases?.rows)){
  const mask=phases.commonMask??[],rankMaps=Object.fromEntries(mask.map(p=>[p,Object.fromEntries(keys.map(k=>[k,(phases.rows.every(r=>F(metric(r.phases.find(q=>q.phaseMs===p)?.result,k)))?ranks(phases.rows,k,r=>metric(r.phases.find(q=>q.phaseMs===p)?.result,k)):new Map())]))]));
  phase={...phases,...phaseMeta,rows:phases.rows.map(r=>({...r,ranks:Object.fromEntries(keys.map(k=>[k,PHASES.map(p=>mask.includes(p)?rankMaps[p][k].get(r.id)??null:null)]))}))};
 }
 const valid=anchor?.valid===true&&anchor.parentId===parentId&&anchor.childScaleMs===scaleMs&&anchor.phaseMs===0;
 return {...base,valid,reason:valid?null:anchor?.reason??'invalid_parent_support',rows,eligibleCount:eligible.length,phase};
}
function shortRow(doc,r,o,k){
 const row=el(doc,'div',null,'m8-observation-rank');const value=metric(r.result,k);row.append(nodeButton(doc,r.id,o),el(doc,'small',r.eligible?'順位 '+num(r.ranks?.[k])+' · 距離 '+fmt(value):'比較不能：'+reason(r.reason)));return row;
}
function phaseCard(doc,m,o){
 const c=card(doc,'E1 · 窓の開始位置による順位の変化');
 c.append(note(doc,'同じ親の開始点を −250ms / 0 / +250ms ずらし、同じ位相どうしだけで比べます。全候補で共通に支持された位相だけを順位に使います。'));
 const p=m.phase,mask=p?.commonMask??[];
 if(!p||!Array.isArray(p.rows)){c.append(note(doc,'E1は未計測／比較不能。欠測を補わず、順位は作りません。'));return c;}
 if(p.explicitSubset){
  c.append(el(doc,'p','E1の明示候補集合 '+num(p.candidateCount)+' / '+num(p.requestedCount)+'親。各位相で同じ集合を順位付けします。'));
  if(p.excluded?.length)c.append(lazyDetails(doc,'E1の集合外 '+p.excluded.length+'親',d=>d.append(paged(doc,p.excluded,r=>{const a=el(doc,'div');a.append(nodeButton(doc,r.id,o),el(doc,'small',reason(r.reason)));return a;}))));
  if(p.reason)c.append(note(doc,reason(p.reason)));
 }
 c.append(el(doc,'p','共通支持 '+mask.length+' / 3：'+(mask.length?mask.map(x=>(x>0?'+':'')+x+'ms').join('、'):'なし')));
 if(mask.length!==3)c.append(note(doc,'部分支持です。3位相での順位の持続を判断できません。共通支持外の順位は空欄です。'));
 c.append(paged(doc,p.rows,r=>{
  const d=el(doc,'div');d.append(nodeButton(doc,r.id,o));
  for(const k of keys){const values=r.ranks?.[k]??[null,null,null],available=values.filter(Number.isInteger);const persistence=mask.length===3&&available.length===3?(new Set(available).size===1?' · 3位相で同順位':' · 順位幅 '+(Math.max(...available)-Math.min(...available))):' · 持続は未確認';d.append(el(doc,'small',names[k]+'：'+values.map(v=>Number.isInteger(v)?v+'位':'—').join(' / ')+persistence));}
  const missing=(r.phases??[]).filter(q=>!q.result?.valid);if(missing.length)d.append(note(doc,'支持不足 '+missing.map(q=>q.phaseMs+'ms：'+reason(q.result?.reason)).join('、')));
  return d;
 },4));
 c.append(note(doc,'順位の変化は窓の切り方への感度です。音響的な不変性や物理距離を保証するものではありません。'));return c;
}
export function mountM8ShortScalePanel(container,o={}){
 if(!container?.ownerDocument)throw new TypeError('M8 short scale container required');
 const doc=container.ownerDocument,root=el(doc,'section',null,'m8-observation-panel');root.setAttribute('aria-label','短い尺度から音を比べる');const m=o.model??{},head=card(doc,'短い音のかけらから比べる');
 if(m.parentId)head.append(nodeButton(doc,m.parentId,o));
 for(const scale of [50,250]){const active=m.scaleMs===scale,b=action(doc,(active?'● ':'')+scale+'ms',()=>o.onScaleChange(scale),active||typeof o.onScaleChange!=='function');b.setAttribute('aria-pressed',String(active));head.append(b);}
 head.append(note(doc,'50ms×20 または 250ms×4 の既存の観測から、別版の1秒を作ります。元の1秒の観測・録音・地図は変更しません。'));root.append(head);
 if(m.status!=='current'||!m.valid){head.append(note(doc,'この親の派生観測は未計測／比較不能：'+(statusNames[m.status]??reason(m.reason??m.status))));if(m.rows?.length)head.append(el(doc,'p','候補 '+m.rows.length+'件、共同比較可能 0件'));if(m.phase)root.append(phaseCard(doc,m,o));container.replaceChildren(root);return root;}
 const rows=Array.isArray(m.rows)?m.rows:[];head.append(el(doc,'p','同じ条件で全方式を比べられる親 '+num(m.eligibleCount)+' / '+rows.length+'件'));
 const eligible=rows.filter(r=>r.eligible),missing=rows.filter(r=>!r.eligible);
 if(missing.length)head.append(lazyDetails(doc,'比較不能の親 '+missing.length+'件',d=>d.append(paged(doc,missing,r=>shortRow(doc,r,o,'equalMixture')))));
 const descriptions={equalMixture:'各子区間の正規化分布を等しい重みで混ぜたHellinger距離。',energyMixture:'測定された帯域内の平均パワー×完全STFTフレーム数で混ぜたHellinger距離。原PCMのRMSや直接1秒FFTではありません。',alignedMean:'同じ時刻順の子区間を比べたHellinger距離の平均。順序の違いを残します。',grain:'双方向の最も近い子区間の平均のうち大きい方。順位専用で、距離公理・地図配置には使いません。'};
 for(const group of [['混合',['equalMixture','energyMixture']],['時間配置',['alignedMean']],['粒',['grain']]]){
  const c=card(doc,group[0]);
  for(const k of group[1]){c.append(el(doc,'b',names[k]),note(doc,descriptions[k]));const sorted=eligible.slice().sort((a,b)=>a.ranks[k]-b.ranks[k]||cmp(a.id,b.id));if(sorted.length)c.append(paged(doc,sorted,r=>shortRow(doc,r,o,k)));else c.append(note(doc,'共通支持の親がありません。'));}
  root.append(c);
 }
 root.append(phaseCard(doc,m,o),note(doc,'5msの平均二乗包絡は別の観測です。高速な変調や折返し対策は未証明のため、周波数・粗さの判断には使いません。'));
 container.replaceChildren(root);return root;
}
