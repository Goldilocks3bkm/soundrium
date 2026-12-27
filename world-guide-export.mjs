// M9.8 world guide: the observation slip people can take away.
// Built only on an explicit press. It leaves out names, notes, places, dates,
// paths, audio and original hashes, and replaces every id with a pseudonym that
// is stable inside one file. Numbers in the JSON are the stored numbers, never
// rounded: frames, rates and revisions must lead back to the same interval. Only the
// Markdown and the page shorten decimals for reading.
import {evidenceRows} from './world-guide-evidence.mjs';
import {GUIDE_RULES,GUIDE_CATALOG_VERSION,STATUS_WORDS,NATURES,STRUCTURE_WORDS,REGION_WORDS,summarizeRow} from './world-guide-catalog.mjs';

export const GUIDE_EXPORT_SCHEMA='soundrium.world-guide-slip/3';
export const GUIDE_EXCLUDED=Object.freeze(['音声そのもの','録音の名前','メモ帳の内容','場所の情報','録った日時','ファイルの場所','元の音声の照合番号']);
const finite=Number.isFinite;
const VALUE_WORDS={recordings:'録音',recordingsShown:'表示中の録音',fragments:'かけら',fragmentsShown:'表示中の層のかけら',comparableAll:'比べられるかけら（隠した層も含む）',timbreComparable:'音色を比べられるかけら（表示中）',placed:'この並べ方に置けたかけら（表示中）',notPlaced:'この並べ方に置けないかけら（表示中）',placedAll:'この並べ方に置けたかけら（隠した層も含む）',features:'並べるのに使った値の数',directions:'使えた向きの数','beyond:base':'もとにしたかけら',skyDrawn:'空の形を描けたかけら',rawHeight:'上下（端に留める前）',comparable:'比べられるかけら',notComparable:'比べられないかけら',bands:'帯域の数',axes:'向きの数',referenceCount:'定規を決めたかけら',displayClamped:'端に留めたかけら',rulers:'定規の数',sky:'空',horizon:'地平',ground:'大地',upBand:'上向きの重みがいちばん強い帯域',downBand:'下向きの重みがいちばん強い帯域',relations:'音色の関係',threshold:'近いとみなすしきい値',undetermined:'形を決められなかったかけら',centroidMin:'重心の最小',centroidMax:'重心の最大',colouredFragments:'色を決めたかけら',voicesFrom:'声にまとめた録音',usedFragments:'使ったかけら',unusedFragments:'使わなかったかけら',start:'始まり',end:'終わり',level:'音の強さ',x:'左右',y:'上下',z:'奥行き',zone:'置き場所',clamped:'端に留めたか',family:'形の名前',rule:'きまりの名前',harmonic:'続く響き',transient:'短く立つ音',residual:'残り',peaks:'帯域の山',margin:'二番めとの差',rises:'立ち上がり',heldShare:'高いまま続いた割合',contrast:'強弱の差',spread:'時間の広がり',edgeLevel:'両端の強さ',middleLevel:'真ん中の強さ',rank:'音色の変わり方の数（実効ランク）',direction:'重心の向きの偏り',correlation:'帯域どうしの動きのそろい方',entropy:'帯域の散らばり',extension:'強さの時間の中心',slotsComplete:'そろった本数',slotsVisible:'見えている本数',centroid:'帯域の重心',hue:'色相',saturation:'彩度',lightness:'明るさ',fromNeighbours:'近い音からもらった色の割合',concentration:'帯域のまとまり',count:'数',reversals:'向きが変わった回数',longestRun:'同じ向きが続いた長さ',nearestDistance:'いちばん近い音までの距離',repeatPeriod:'くり返しの候補の間隔',earlierLikeThis:'先の録音に近い観測があるか',records:'年輪の記録',revision:'世界の版',added:'加わったもの',addedAtThisScale:'いまの尺度で加わったかけら',addedShown:'そのうち、いま開けるもの',addedHidden:'そのうち、隠した層にいるもの',addedUndrawn:'そのうち、景色に置いていないもの',heldBack:'比べるのを保留したかけら','beyond:recurrence':'音のなかの再訪を調べられるかけら','beyond:predictability':'つぎの1秒の予想を調べられるかけら','beyond:archive':'先の録音と照らし合わせられるかけら','beyond:five':'5秒の窓','beyond:thirty':'30秒の窓','beyond:stereo':'左右の音を測った録音',bridges:'つなぐ観測',regional:'30秒の窓',rulerChanges:'定規の決め直し',changed:'姿が変わったかけら',unsupported:'置けなかったかけら'};
const SCORE_WORDS={'score:radial':'点数・放射の結晶','score:branch':'点数・枝の樹','score:layer':'点数・層の岩棚','score:shell':'点数・殻の環','form:radial':'放射の結晶','form:branch':'枝の樹','form:layer':'層の岩棚','form:shell':'殻の環','material:forest':'葉','material:snow':'雪','material:crystal':'光鉱','material:shore':'岸辺'};
export const valueWord=k=>VALUE_WORDS[k]??SCORE_WORDS[k]??(k.startsWith('form:')?k.slice(5):k.startsWith('structure:')?(STRUCTURE_WORDS[k.slice(10)]?.[0]??k.slice(10)):k.startsWith('window:')?'5秒の窓・'+(REGION_WORDS[k.slice(7)]??k.slice(7)):k.startsWith('step:')?'となりの1秒との距離 '+k.slice(5):k);
export const valueText=v=>v.value===null?STATUS_WORDS[v.status]??'未測定':typeof v.value==='boolean'?(v.value?'はい':'いいえ'):typeof v.value==='number'?(Number.isInteger(v.value)?String(v.value):v.value.toFixed(3))+(!v.unit?'':/^[0-9]|割合|相対|座標|距離/.test(v.unit)?'（'+v.unit+'）':/^[a-zA-Z]/.test(v.unit)?' '+v.unit:v.unit):({sky:'空',ground:'大地',horizon:'地平'}[v.value]??String(v.value));

/** Evidence a reader needs to walk from a sentence back to its reason. Every field is
 * named here on purpose: anything not listed never reaches the file. */
const SPAN_KEYS=['scaleMs','startSeconds','endSeconds','startFrame','endFrame','sampleRate','sourceRate','revision'];
const pick=(o,keys)=>o?Object.fromEntries(keys.filter(k=>o[k]!==null&&o[k]!==undefined).map(k=>[k,o[k]])):null;
const region=(e,nameOf)=>({status:e.status,structure:e.structure,reason:e.reason??null,owner:nameOf(e.ownerId??null),support:pick(e.span,SPAN_KEYS),members:(e.span?.memberIds??[]).map(nameOf),distances:e.distances??[]});
function grounds(r,nameOf,sourceOf){
 const d=r.data;if(!d)return null;
 switch(r.ruleId){
  case 'position-temporary':
   // Another ruler altogether: no bands, no timbre weights, no threshold.
   return {placement:d.placement??null,...(d.temporaryRulers?{temporaryRulers:d.temporaryRulers.map(x=>({...pick(x,['dimension','rank','referenceCount','placed','placedShown','features','distanceUnit','relation']),threshold:null,axes:x.axes.map(a=>pick(a,['screen','component','used']))}))}:{})};
  case 'position':
   if(Array.isArray(d.domains))return {rulers:d.domains.map(x=>({...pick(x,['sampleRate','lowHz','highHz','total','shown','comparable','comparableShown','relations','relationsAll','threshold','referenceCount']),thresholdMeasured:x.threshold!==null,vertical:pick(x.axis,['varied','up','down','weights'])})),placement:d.placement??null};
   return {bandShares:d.bands,vertical:d.lift?pick(d.lift,['varied','parts','total','up','down']):null,placement:d.placement??null};
  case 'zones':return {boundary:d.boundary,...(d.flat===undefined?{}:{noVerticalDirection:d.flat}),vertical:pick(d.axis,['varied','referenceCount','up','down','weights'])};
  case 'silhouette':return d.bars?{...pick(d,['match','threshold','steps']),runs:d.runs.map(x=>pick(x,['start','end']))}:d.forms?{forms:d.forms.map(f=>({kind:f.kind,count:f.count,representative:nameOf(f.representative),margin:f.margin})),...pick(d,['sky','skyDrawn','undetermined','unsupported'])}:pick(d,['kind','ranked','near']);
  case 'sky-form':return pick(d,['drawn','peaks']);
  case 'shape-writers':return pick(d,['kind','limits','reasons']);
  case 'ground':return pick(d,['main','neighbours']);
  case 'structures':return pick(d,['kinds','steps']);
  case 'regions':return {...(d.kinds?{kinds:d.kinds.map(k=>({kind:k.kind,count:k.count,example:nameOf(k.example)}))}:{}),...(d.counts?{counts:d.counts}:{}),entries:(d.entries??[]).map(e=>region(e,nameOf))};
  case 'relations':return pick(d,['referenceCount']);
  case 'history':return {...pick(d,['kinds','current','sameForm','hiddenLayers','transformVersion','gaps','omitted']),openable:(d.addedIds??[]).map(nameOf)};
  case 'history-changes':return {comparison:d.comparison,sameView:d.sameView,differs:d.differs,conditions:d.conditions?{...pick(d.conditions,['appearanceVersion','projectionVersion','style','bands','scaleMs','map']),hiddenRecordings:d.conditions.hiddenSources.map(sourceOf)}:null};
  default:return null;
 }
}
/** scope: 'selected' | 'world'. order: source hashes in ledger order. */
export function buildGuideSlip(evidence,{scope='world',order=[],nodes=[]}={}){
 const sources=new Map(order.map((h,i)=>[h,'録音'+(i+1)])),counts=new Map(),names=new Map();
 for(const n of nodes){const src=n.numericOnly?'見本':sources.get(n.sourceHash)??'録音不明',k=(counts.get(src)??0)+1;counts.set(src,k);names.set(n.id,src+'・'+k+'番め');}
 const nameOf=id=>id==null?null:names.get(id)??'対応するかけらなし',sourceOf=h=>sources.get(h)??'録音不明';
 const rows=evidenceRows(evidence).filter(r=>scope==='world'?!r.evidenceId.startsWith('node.'):r.evidenceId.startsWith('node.'));
 const v=evidence.view,out={
  schema:GUIDE_EXPORT_SCHEMA,catalog:GUIDE_CATALOG_VERSION,scope,
  view:{state:v.state,revision:v.revision,scaleMs:v.scaleMs,lens:v.lens,bands:v.placement?null:v.bands,appearance:v.appearanceVersion,placement:v.placement,structureCheck:v.proof},
  subject:scope==='selected'?nameOf(evidence.node?.id):'表示中の層の世界',
  excluded:GUIDE_EXCLUDED.slice(),
  rows:rows.map(r=>{const rule=GUIDE_RULES[r.ruleId];return {id:r.evidenceId,rule:r.ruleId,ruleVersion:rule?.version??null,status:r.status,reason:r.reason??null,
   target:r.target?.kind==='observation'?nameOf(r.target.id):r.target?.kind??null,
   support:r.support?Object.fromEntries(Object.entries(r.support).filter(([k,x])=>SPAN_KEYS.includes(k)&&x!==null)):null,
   values:r.values.map(x=>({name:x.key,label:valueWord(x.key),value:x.value,unit:x.unit,status:x.status})),
   ...(r.data?.bars?{envelope:r.data.bars.slice()}:{}),
   ...(r.data?.nearest?{nearest:r.data.nearest.map(e=>({target:nameOf(e.id),distance:e.d}))}:{}),
   grounds:grounds(r,nameOf,sourceOf),
   summary:summarizeRow(r),limits:rule?[...rule.limits]:[]};})
 };
 assertSlipPrivate(out,{order,nodes});
 return out;
}
/** Last gate before anything leaves the page. */
export function assertSlipPrivate(slip,{order=[],nodes=[],names=[]}={}){
 const text=JSON.stringify(slip);
 if(/[0-9a-f]{32,}/i.test(text))throw Error('照合番号が混ざったため、観測票を作りませんでした。');
 for(const x of [...order,...new Set(nodes.map(n=>n.sourceName)),...names])if(typeof x==='string'&&x.length>=4&&text.includes(JSON.stringify(x).slice(1,-1)))throw Error('録音の名前などが混ざったため、観測票を作りませんでした。');
 if(/\b20\d\d-\d\d-\d\d|file:|blob:|https?:\/\//.test(text))throw Error('日時や場所の情報が混ざったため、観測票を作りませんでした。');
 return true;
}
const md=x=>String(x??'').replace(/[\r\n]+/g,' ').replace(/([\\`*_{}\[\]<>#|])/g,'\\$1');
const LOCAL_STEP={r1:'結晶・膜・扇・柱・門',shelf:'交互の棚',wall:'織り壁'};
/** The same grounds, shortened for reading. The full numbers are in the JSON. */
function groundLines(r){
 const g=r.grounds,L=[];if(!g)return L;
 for(const x of g.rulers??[])L.push(`- 定規：${x.sampleRate??'不明'} Hz、決めたかけら${x.referenceCount??0}個、しきい値${finite(x.threshold)?x.threshold.toFixed(4):'未定義'}、上下の向きの違い${!x.vertical?'は未定義':x.vertical.varied?'あり':'は最初の音では見つからず'}`);
 for(const x of g.temporaryRulers??[])L.push(`- 一時の定規：使った値${x.dimension}個、決めたかけら${x.referenceCount??0}個、使えた向き${x.axes.filter(a=>a.used).length}本、しきい値なし（近い順だけ）`);
 if(g.match)L.push(`- 保存してある点数との照らし合わせ：${g.match==='exact'?'完全に一致':'1兆分の1の幅のなかで一致'}`);
 for(const x of Array.isArray(g.steps)?g.steps:[])L.push(`- ${LOCAL_STEP[x.kind]??md(x.kind)}：${md(x.status??'記録なし')}${x.reason?`（${md(x.reason)}）`:''}`);
 for(const x of g.entries??[])L.push(`- 5秒の窓${x.support&&finite(x.support.startSeconds)?` ${x.support.startSeconds.toFixed(3)}〜${x.support.endSeconds.toFixed(3)} 秒`:''}：${REGION_WORDS[x.status]??md(x.status)}${x.reason?`（${md(x.reason)}）`:''}。支えるかけら：${x.members.length?x.members.map(md).join('、'):md(x.owner??'記録なし')}`);
 if(g.conditions){const c=g.conditions;L.push(`- 比べたときの条件：音色の地図、造形版 ${md(c.appearanceVersion)}、画風 ${md(c.style)}、${c.bands}帯域、${c.scaleMs}ミリ秒、隠していた録音 ${c.hiddenRecordings.length?c.hiddenRecordings.map(md).join('、'):'なし'}`,`- いまの見え方との対応：${g.sameView?'同じ':'違う'}`);}
 return L;
}
export function slipMarkdown(slip){
 const v=slip.view,L=['# サウンドリウムの観測票','','対象：'+md(slip.subject),'',`- ひとつの長さ：${v.scaleMs}ミリ秒`,`- 世界の版：${v.revision??'未記録'}`,`- 造形版：${md(v.appearance??'未記録')}`,v.placement?`- 一時の別配置：${md(v.placement)}`:null,v.state==='hypothetical'?'- これは仮想の数値の見本です。録音には由来しません。':null,'',`入っていないもの：${slip.excluded.map(md).join('、')}`,''].filter(x=>x!==null);
 for(const r of slip.rows){
  L.push('## '+md(r.summary.split('：')[0]),'',md(r.summary.slice(r.summary.indexOf('：')+1)),'');
  if(r.support&&finite(r.support.startSeconds))L.push(`- 録音のはじめから ${r.support.startSeconds.toFixed(3)}〜${r.support.endSeconds.toFixed(3)} 秒`);
  if(r.support&&finite(r.support.startFrame))L.push(`- 標本の番号：${r.support.startFrame}〜${r.support.endFrame}${r.support.sourceRate?`（1秒に${r.support.sourceRate}）`:''}`);
  for(const x of r.values)L.push(`- ${md(x.label)}：${md(valueText(x))}${x.value!==null&&x.status!==r.status?`［${STATUS_WORDS[x.status]}］`:''}`);
  L.push(...groundLines(r));
  if(r.envelope)L.push(`- 1秒を20に割った強さ：${r.envelope.map(x=>x.toFixed(2)).join(' ')}`);
  for(const x of r.nearest??[])L.push(`- 近い音：${md(x.target)}（距離 ${x.distance.toFixed(3)}）`);
  for(const x of r.limits)L.push(`- 添え書き：${md(x)}`);
  L.push('');
 }
 L.push(`状態の言葉：${Object.values(STATUS_WORDS).join('／')}`,`区別：${Object.values(NATURES).join('／')}`,'');
 return L.join('\n');
}
