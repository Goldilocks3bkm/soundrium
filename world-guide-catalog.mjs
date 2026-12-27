// M9.8 world guide: the rule catalogue and Duet先生's words.
// Input is evidence from world-guide-evidence.mjs only. Every sentence carries a
// nature: 'fact' (measured in this recording), 'choice' (how the artwork decided to
// draw it) or 'open' (not known from here). Same evidence, same words.
import {SILHOUETTE_LABELS} from './m6-silhouette.mjs';

export const GUIDE_CATALOG_VERSION='soundrium.world-guide-catalog/3';
export const NATURES=Object.freeze({fact:'測ったこと',choice:'造形のきまり',open:'まだ言えないこと'});
export const STATUS_WORDS=Object.freeze({measured:'測定値','derived-display':'測定値から決めた表示','rule-value':'きまりの値','recorded-other-view':'当時の見え方で得た記録','not-measured':'未測定',unsupported:'条件に足りず不成立','not-comparable':'比較できない',pending:'計算中',hidden:'非表示',hypothetical:'仮想の数値',unknown:'不明','not-applicable':'対象外'});
const rule=(title,meaning,limits=[],version=1)=>Object.freeze({version,title,meaning,limits:Object.freeze(limits)});
/** One entry per rule the guide can cite. The version rises when the words change meaning. */
export const GUIDE_RULES=Object.freeze({
 census:rule('かけらの数え方','録音を同じ長さに切り分け、区間を一つずつ数える。',['「表示中」は、録音の層を表示にしている数。画面のどこからでも見える、という意味ではない。','音色を比べられた数は別に示す。'],2),
 position:rule('位置','帯域ごとの割合の平方根を、最初の観測で決めて固定した三つの向きへ写す。',['画面上の距離は音の距離そのものではない。','庭の外へ出る座標は端に留める。留める前の値は別に示す。','比べられるかけらが1個だけのあいだは仮の向きで、2個めが来たときに一度だけ決め直す。','実際の場所や方角ではない。','別の定規で測った録音どうしは比べられない。'],2),
 'position-temporary':rule('一時の別配置','選んだ別の定規で、一時的に並べ直した位置。違いのよく出る順に、左右・奥行き・上下へ当てる。',['もとの音色の地図とは座標の意味が違う。','帯域の数や重みは、この位置の説明には使えない。','近さのしきい値はなく、近い順だけが分かる。'],2),
 zones:rule('空・地平・大地','画面へ写した上下の座標が3より上なら空、−3より下なら大地、あいだは地平。座標は、全帯域の平方根に正と負の重みをかけて足した合計。',['空の音が高い音とは限らない。','ひとつの帯域が増えれば必ず上がる、とは言えない。割合の合計は決まっているので、ほかの帯域が同時に減る。','標高や天気ではない。'],2),
 relations:rule('音色の関係','帯域の割合どうしのHellinger距離が、最初の観測から決めたしきい値以下なら線で結ぶ。',['しきい値は暫定で、聴こえ方との対応はまだ確かめていない。']),
 silhouette:rule('四つの形','1秒を20に割った強さの並びから四つの点数を出し、いちばん高い形を選ぶ。',['音の正体を当てているのではない。','ひとつの特徴だけで形が決まるのではなく、点数の比べ合いで決まる。'],2),
 'form-generic':rule('この造形版の形','選んでいる造形版のきまりで、測定値から形を選ぶ。',['音の正体を当てているのではない。']),
 'form-short':rule('短い音の粒','短い区間のための別のきまりで、粒の形を選ぶ。',['1秒の四つの形とは比べられない。']),
 'form-unsupported':rule('描けない区間','この造形版では描く条件がそろわない。',['音がなかったという意味ではない。']),
 'sky-form':rule('空の形','続く響きは膜、短く立つ音は光、残りは霧として、割合の大きさで描く。',['天気でも、音の来た方角でもない。','測れていても、描く条件がそろわなければ足さない。'],2),
 'shape-writers':rule('細かい姿','腕の数・曲がり・ずれ・幅・伸びを、それぞれ別の測定から決める。',['音源の数ではない。','「大きめ」「中くらい」などの区切りは、説明のために付けたもの。造形は連続した値を使う。'],2),
 color:rule('色','細かく分けた32帯域の重心を、橙から桃色までの色へ写す。',['音に色があるわけではない。']),
 'color-generic':rule('色','選んでいる造形版の配色で塗る。',['音に色があるわけではない。']),
 ground:rule('足もとの地面','帯域のまとまり方と音の動きから、葉・雪・光鉱・岸辺の混ぜ方と山の形を決める。',['本物の植物や雪ではない。','高さは画面の単位で、標高ではない。']),
 structures:rule('その場で組み上がる造形','条件がそろったかけらだけ、棚や壁などを足す。',['成立しなければ足さない。測定値はどちらでも残る。','成立した数であって、いまの場所から見えている数ではない。'],2),
 regions:rule('5秒の地層','続いた5秒の変わり方から、板の重なりや縁を組む。',['ぶつかって出さないものと、条件が足りないものは別に数える。','成立した数であって、いまの場所から見えている数ではない。'],2),
 synthesis:rule('地形の音','録音1本を1つの声にまとめ、測定値と画面の位置から音を作り直す。',['元の録音の再生ではない。']),
 'time-structure':rule('くり返しの候補','1秒の強さの並びに、同じ間隔のくり返しがあるかを見る。',['テンポの判定ではない。']),
 history:rule('追加の記録','録音を足したときに、確定した結果だけを年輪へ残す。',['記録のない昔のことは作らない。']),
 'history-changes':rule('足した前後の比較','足す直前と直後を、同じ見え方のまま比べられたときだけ、変わったかけらを数える。数は、比べた当時の見え方のもの。',['記録は、いつも音色の地図の上で作る。','このページを開いているあいだの記録。','以前からある造形の記録で比べている。いまの造形版の、すべての描画の違いを確かめたものではない。','定規や支えが合わず、比べるのを保留したかけらは別に数える。'],2),
 beyond:rule('まだ案内できない観測','観測室では見られるが、このガイドが言葉にしていない観測。支えのそろった数だけを示す。',['数があることと、くり返しや意味があることは別。']),
 'absent-source':rule('何の音か','音の正体は判定していない。'),'absent-place':rule('どこの音か','場所・方角・距離は測っていない。'),
 'absent-meaning':rule('意味','言葉や気持ちは読み取っていない。'),'absent-rarity':rule('珍しさ','珍しい音かどうかは決めていない。'),'absent-stereo':rule('左右の差','左右の音はまだ測っていない。観測室から測れる。')
});
export const STRUCTURE_WORDS=Object.freeze({
 'alternating-layer-shelf':['交互に重なる棚','層の板が互い違いに重なります。重なりの深さは、帯域どうしが一緒に動いたか、入れ替わるように動いたかで決まります。'],
 'vertical-woven-wall':['縦の織り壁','音の重心が上がった、下がった、という順番をそのまま縦の織り目にします。'],
 'layered-strata':['重なる地層','続いた5秒を5枚の板にして重ねます。となりの1秒と音色が違うほど、重なりは浅くなります。'],
 'open-rim':['開いた縁','5秒の音色の道のりが、出発点の近くへ戻るほど、輪が閉じていきます。'],
 'draped-dune':['斜面の砂丘','続いた5秒の強さの広がり方を、地面に沿った丘にします。'],
 'draped-shelf':['斜面の棚','続いた5秒の強さの広がり方を、地面に沿った棚にします。'],
 'draped-rim':['地面に沿う縁','5秒の音色の道のりが、出発点の近くへ戻るほど、輪が閉じていきます。'],
 'draped-bank':['斜面の岸','続いた5秒の強さの広がり方を、地面に沿う岸にします。'],
 'column-row':['柱列','何度も立ち上がる音のうち、帯域どうしがそろって動いたものを、柱の列にします。'],
 'open-arch':['洞門','真ん中が深くくぼんだ音を、くぐれそうな門の形にします。'],
 'membrane':['膜','一度だけ立ち上がり、帯域が広く散らばった音を、薄い膜でつなぎます。'],
 'finite-sector-fan':['扇','一度だけ立ち上がり、帯域がそろって動いた音を、扇に並べます。'],
 'multi-panel-crown':['膜の冠','薄い膜が何枚も成立したものです。'],'ribbon':['リボン','膜が細く成立したものです。'],
 'crystal-cluster':['結晶群','帯域の山がはっきり立った音に、結晶を足します。'],'sky-particle-cluster':['空の粒群','空の音の帯域の動きを、粒のならびにします。'],
 'strata-tower':['重層の塔','板の重なりが上へ伸びたものです。'],'tower':['層の塔','板の重なりが上へ伸びたものです。'],'folded-layer':['折り層','続いた時間の変わり方を、折れた板にします。'],
 'folded-bank':['折れ岸','続いた5秒の強さの広がり方を、折れた岸にします。'],'basin':['水盤','5秒の道のりが閉じたものです。'],'shelf':['棚','続いた5秒の強さの広がり方を、棚にします。'],'dune':['砂丘','続いた5秒の強さの広がり方を、丘にします。']
});
export const REGION_WORDS=Object.freeze({accepted:'成立','conflict-hidden':'ほかの造形とぶつかるので非表示','height-exceeded':'高さの上限を超えたので不成立','support-unavailable':'支えになる観測や地面が足りず不成立','low-direction-variation':'測れたが、向きを決めるほど変わらなかった',unproved:'立体として成り立つか確かめられず不成立'});
const REASONS=Object.freeze({
 'placement-unavailable':'この並べ方に使う測定が、この区間ではそろっていません。音色のほうは測れています。',
 'layer-hidden':'この録音の層は、いま隠してあります。',silence:'この区間は無音でした。強さがまったくないと、帯域の割合を計算できません。','no-band-energy':'測る帯域のなかに、音のエネルギーがありませんでした。','too-short':'区間が短すぎて、音色までは測れませんでした。強さだけ残しています。','texture-undefined':'帯域の割合が決まらず、ほかの音と比べられません。',
 'shape-unmeasured':'1秒の強さの並びが測れていないので、四つの形を選べません。','appearance-cannot-draw':'この造形版では、このかけらを描く条件がそろいません。','sky-support-unavailable':'空の形を描く条件がそろっていません。目印の粒だけを置いて、膜も光も霧も足していません。','morphology-unmeasured':'響き・立ち上がり・残りの割合が測れていないので、膜も光も霧も足していません。','stored-scores-not-reproduced':'形の点数と強さの並びの対応を、いま確かめられませんでした。並びは出さずにおきます。'
});
export const reasonText=r=>REASONS[r]??null;
/** Two sentences: what was observed, then what the artwork decided. Never one mixed sentence. */
const KIND_LEAD={
 radial:w=>[w.rises===1?'この1秒は、音の山が一度だけ立ち上がり、短いあいだに集まっていました。':`この1秒は、音の強さが、短いあいだに集まっていました。立ち上がりは${w.rises}回です。`,'一度だけ、短く鳴る特徴は「放射の結晶」の点になります。この音では、その点がいちばん高くなりました。'],
 branch:w=>[`この1秒のなかで、音が${w.rises}回、立ち上がっています。`,'何度も立ち上がる特徴は「枝の樹」の点になります。この音では、その点がいちばん高くなりました。'],
 layer:w=>[w.heldShare>=.7?`この1秒は、${w.heldShare>.99?'始めから終わりまで':pct(w.heldShare)+'のあいだ'}、音の強さが高いまま続いていました。`:`この1秒は、いちばん強いところの半分より上が、${w.rises>1?'合わせて':''}${pct(w.heldShare)}のあいだ続いていました。`,'長く続く特徴は「層の岩棚」の点になります。この音では、その点がいちばん高くなりました。'],
 shell:w=>[w.edgeLevel>w.middleLevel?'この1秒は、始めと終わりが強くて、真ん中がくぼんでいました。':'この1秒は、真ん中のくぼみが、はっきりとは出ていませんでした。','真ん中のくぼむ特徴は「殻の環」の点になります。この音では、その点がいちばん高くなりました。']};
const SLOT_NAME={radial:'腕',branch:'枝',layer:'板',shell:'環の骨'};
const MATERIAL={forest:'葉',snow:'雪',crystal:'光鉱',shore:'岸辺'};
const pct=x=>Math.round(100*x)+'%';
export const fixed=(x,d=2)=>Number.isFinite(x)?x.toFixed(d):'未定義';
const signed=x=>fixed(x).replace('-','−');
export const bandName=(i,n)=>i===0?'いちばん低い帯域':i===n-1?'いちばん高い帯域':`低いほうから${i+1}番めの帯域`;
export const valueOf=(row,key)=>row?.values?.find(v=>v.key===key)?.value??null;
const fact=text=>({nature:'fact',text}),choice=text=>({nature:'choice',text}),open=text=>({nature:'open',text});
const scaleWords=ms=>ms===1000?'1秒':ms+'ミリ秒';
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
export const spanWords=s=>!s||!Number.isFinite(s.startSeconds)?'':s.scaleMs===1000?clock(s.startSeconds)+'〜'+clock(s.endSeconds):s.startSeconds.toFixed(3)+'〜'+s.endSeconds.toFixed(3)+'秒';

export function narrateGuide(e){
 const v=e.view;
 return {version:GUIDE_CATALOG_VERSION,state:v.state,world:worldWords(e),node:nodeWords(e),history:historyWords(e)};
}
function worldWords(e){
 const v=e.view,w=e.world;
 if(v.state==='pending')return {lead:['いま、音の観測と保存を進めているところです。','終わったら、確定した結果で案内します。途中の数を読み上げると、あとで二人とも困りますので。'],action:'wait',cards:[],chips:[]};
 if(v.state==='empty')return {lead:['まだ音がひとつもないので、世界もまだありません。','音をひとつ置くと、その音を測って、ここに空と大地ができます。録音は端末の外へは送りません。'],action:'add',cards:[],chips:[]};
 if(v.state==='no-fragments')return {lead:[`${scaleWords(v.scaleMs)}の尺度には、かけらがまだありません。`,v.scaleMs===1000?'いまの録音は、どれも1秒に足りない長さでした。短い尺度のほうには、いるかもしれません。':'短い尺度に入るのは、録音の終わりのような、1秒に足りなかった区間です。いまの録音には、この長さのものがありませんでした。'],action:'scale',cards:[],chips:[]};
 const n=k=>valueOf(w.census,k),zones=w.zones,base=n('comparableAll'),hypo=v.state==='hypothetical';
 const total=n('fragments'),shown=n('fragmentsShown'),s=scaleWords(v.scaleMs),lead=[];
 if(hypo)lead.push(`これは仮想の数値で作った見本です。録音から生まれたものではありません。${total}個のかけらの数字は、説明のために用意したものです。`);
 else lead.push(`録音${n('recordings')}本を${s}ずつに切り分けて、${total}個のかけらを観測しました。${shown<total?`いま表示している層にあるのは${shown}個です。`:''}`);
 lead.push(v.placement?`いまは「${v.placement}」という、一時の別配置で見ています。もとの音色の地図とは、位置の意味が違います。${n('placed')===0?'この並べ方に使える測定が、どのかけらにもそろっていないので、いまは何も置けていません。':''}`:hypo?'並べ方は、本物の録音のときと同じです。高さの違う音の混ざり方が似ているものを、なるべく近くに置いています。':base===0?'ただ、どのかけらも、音色を比べる条件がそろいませんでした。無音の区間だと、混ざり方の割合が決められません。それで、景色にはまだ何も置いていません。録音は残っています。':'かけらごとに、高さの違う音がどんな割合で混ざっているかを測って、似た混ざり方がなるべく近くに来るように置いています。');
 if(v.placement?n('placed')!==0:base!==0||hypo)lead.push(v.m6?'木になるか岩棚になるかは、1秒のあいだの音の強さの移り変わりで決まります。':v.scaleMs!==1000?'短いかけらには、短い音のためのきまりで、粒の形を選んでいます。':'形は、いま選んでいる造形版のきまりで、測った数から選んでいます。');
 const chips=[
  hypo?['見本のかけら',total+'個']:['録音',n('recordingsShown')<n('recordings')?`${n('recordingsShown')} / ${n('recordings')}本`:n('recordings')+'本'],
  hypo?null:['かけら',shown<total?`${shown} / ${total}個`:total+'個'],['ひとつの長さ',s],
  ['空・地平・大地',[valueOf(zones,'sky'),valueOf(zones,'horizon'),valueOf(zones,'ground')].join('・')],
  ['音色の関係',w.relations.status==='not-applicable'?'もとの地図で見る':w.relations.status==='unsupported'?'まだ引けない':valueOf(w.relations,'relations')+'本'],
  n('notComparable')?['比べられない',n('notComparable')+'個']:null,n('notPlaced')?['この並べ方に置けない',n('notPlaced')+'個']:null].filter(Boolean);
 return {lead,action:hypo?'demo':shown?'explore':'show-layers',chips,cards:[positionCard(e),zoneCard(e),formCard(e),v.m6?colorCard(e):null,regionCard(e),soundCard(e),beyondCard(e),absentCard(e)].filter(Boolean)};
}
function positionCard(e){
 const v=e.view,p=e.world.position,rulers=valueOf(p,'rulers'),d=(p.data.domains??[]).filter(x=>x.referenceCount>0),single=d.filter(x=>x.referenceCount===1).length,blocks=[],more=[];
 if(v.placement){blocks.push(choice(`いまは「${v.placement}」のために、かけらを並べ直しています。これは一時の地図で、もとの位置は残っています。`),open('この配置で隣にいる音が、音色も似ているとは限りません。'));
  if(p.data.temporaryRulers.some(x=>x.referenceCount===1))blocks.push(open('この並べ方で比べられるかけらがまだ1個の定規があるので、向きは仮のものです。'));}
 else if(!rulers)blocks.push(open('比べられるかけらが、まだひとつもありません。割合が決まらないので、位置も決めていません。強さのある音がひとつ来ると、最初の場所ができます。'));
 else{
  blocks.push(choice('似た音色は、近くに置かれやすくなっています。'),open('近いかどうかを確かめられるのは、同じ定規で測った音どうしだけです。画面で見える距離は、音の距離とは別のものです。'));
  if(rulers>1)blocks.push(choice(`録音の条件が${rulers}通りあるので、定規も${rulers}本あります。定規の違う音は、同じ庭に重ねてあるだけで、隣に見えても近い音とは言えません。`));
  more.push(fact(`音を、低いほうから高いほうまで${v.bands}つの帯域に分けて、どの帯域にどれだけ入っているかを割合で測りました。`));
  const all1=single===d.length;
  (all1?blocks:more).push(choice(all1?(rulers===1?'違いがよく出る三つの向きを選んで、左右・上下・奥行きに当てるのですが、比べられるかけらがまだ1個なので、いまの向きは仮のものです。2個めが来たときに、一度だけ決め直します。そのときは、最初の音も動くことがあります。':'どの定規にも、比べられるかけらがまだ1個ずつです。向きは仮のもので、それぞれ2個めが来たときに、一度だけ決め直します。'):`${v.bands}個の割合をそのまま置ける場所はないので、違いがよく出る三つの向きを選んで、左右・上下・奥行きに当てています。向きは最初に観測した音で決めて、そのあとは動かしません。あとから音を足しても、先にいた音は引っ越さずに済みます。${single?`ただし、かけらが1個だけの定規が${single}本あって、そこは2個めが来たときに一度だけ決め直します。`:''}`));
  blocks.push(open('録った場所や方角は、位置には入っていません。'));
 }
 return {id:'position',title:'位置はどう決めた？',blocks,more,evidence:[p.evidenceId]};
}
function zoneCard(e){
 const z=e.world.zones,a=valueOf(z,'sky'),h=valueOf(z,'horizon'),g=valueOf(z,'ground'),up=valueOf(z,'upBand'),down=valueOf(z,'downBand'),n=z.data.axis?.bands,now=`表示中の層では、空${a}・地平${h}・大地${g}です。`,blocks=[],more=[];
 if(e.view.placement)blocks.push(choice(`一時の別配置でも、上に寄ったかけらを空、下に寄ったかけらを大地に描きます。${now}`),z.data.flat?open('この並べ方には、上下に使える三つめの向きがありません。それで、高さの違いは付いていません。'):open('上下の意味は、もとの音色の地図とは違います。'));
 else if(!z.data.rulers)blocks.push(open('比べられるかけらがまだないので、空も大地も決まっていません。'));
 else{
  blocks.push(choice(`画面へ写したときの上のほうを空、下のほうを大地、あいだを地平として描きます。${now}`));
  if(z.data.rulers>1)blocks.push(choice('上下の意味は定規ごとに違います。空にいる音どうしでも、定規が違えば比べられません。'));
  else if(z.data.axis?.referenceCount===1)blocks.push(open('比べられるかけらが1個だけなので、上下の向きはまだ仮のものです。'));
  else{
   blocks.push(open('高い音が空、低い音が大地、と決まっているわけではありません。最初に観測した音で決めた定規しだいです。'));
   if(up&&down)more.push(choice(`この世界の定規では、${bandName(up-1,n)}に上向きの重み、${bandName(down-1,n)}に下向きの重みが、いちばん強くかかっています。上か下かは、${n}つの帯域を全部足し合わせて決まります。`),open(`ひとつの帯域が増えたから上がる、とは言い切れません。割合なので、どれかが増えると、ほかが減ります。${up>down?'':'この世界で上向きの重みがいちばん強いのは、低めの帯域のほうです。最初の音で決まるので、こういうこともあります。'}`));
   if(z.data.axis&&!z.data.axis.varied)more.push(open('定規を決めた最初の音どうしには、この向きの違いが見つかりませんでした。それでも、あとから来た音は、上や下へ置かれることがあります。'));
  }
 }
 return {id:'zones',title:'なぜ空や大地ができる？',blocks,more,evidence:[z.evidenceId]};
}
function formCard(e){
 const f=e.world.forms,v=e.view,blocks=[],d=f.data;
 if(f.status==='not-applicable')return null;
 if(v.m6){
  blocks.push(fact('1秒を20に割って、音の強さの並びを見ます。'),choice('一度だけ短く立ち上がる特徴は放射の結晶、何度も立ち上がる特徴は枝の樹、長く続く特徴は層の岩棚、真ん中のくぼむ特徴は殻の環の点になります。四つともに点数をつけて、いちばん高いものを描きます。'));
  if(d.sky)blocks.push(choice(`空の音は別のきまりです。続く響きは薄い膜、短く立つ音は光の筋、どちらでもない残りは霧になります。表示中の層に${d.sky}個います。${d.skyDrawn<d.sky?`そのうち${d.sky-d.skyDrawn}個は、描く条件がそろわず、目印の粒だけです。`:''}`));
  blocks.push(open('木の音がしたから木になる、のではありません。何の音かは、この形からは分かりません。'));
 }else if(v.scaleMs!==1000)blocks.push(choice(`${scaleWords(v.scaleMs)}では、1秒のときの四つの形を決められません。短い音のためのきまりで、粒の形を選んでいます。`),open('1秒の庭の形とは、別の話として見てください。'));
 else blocks.push(choice(`いまの造形版は「${v.appearanceLabel??'以前の版'}」です。この版のきまりで、測った数から形を選んでいます。`),open('新しい版の「四つの形の点数」は、この版では使っていないので出していません。'));
 if(d.undetermined)blocks.push(open(`形を決められなかったかけらが${d.undetermined}個あります。0点だったのではなく、点をつけられませんでした。`));
 return {id:'forms',title:'形はどう決めた？',blocks,forms:d.forms.map(x=>({...x,label:v.m6?SILHOUETTE_LABELS[x.kind]:x.kind})),denominator:d.denominator,evidence:[f.evidenceId]};
}
function colorCard(e){
 const c=e.world.color;if(c.status==='not-applicable')return null;
 const blocks=c.status==='unsupported'?[open('色を決めるための細かい帯域が測れていないので、いまは中立の色です。')]:[
  fact('32に細かく分けた帯域の、割合の重心を見ます。低いほうへ寄っているか、高いほうへ寄っているか、です。'),
  choice('低い寄りは橙、そこから黄、緑、青、紫と移って、高い寄りは桃色になります。'),
  choice(`地面の色だけは、定規の上で近い音からも少しもらいます。多くても${pct(c.data.contextCap)}まで。形のほうは、まわりに影響されません。`)];
 return {id:'color',title:'色はどう決めた？',blocks,scale:c.status!=='unsupported',evidence:[c.evidenceId]};
}
export function structureTitle(k){return STRUCTURE_WORDS[k]?.[0]??'その他の造形';}
function regionCard(e){
 const r=e.world.regions,d=r.data,blocks=[];
 if(r.status==='not-applicable')return null;
 if(r.status==='pending')blocks.push(open('棚や壁や地層が立体として成り立つか、いま確かめているところです。土台の景色は先に見えています。終わったら、ここに結果が出ます。'));
 else if(r.status==='unknown')blocks.push(open('棚や壁や地層の確認が終わっていません。土台の景色と測定値には、影響はありません。'));
 else{
  blocks.push(choice('条件がそろったところにだけ、棚・壁・地層などの大きな造形を足します。'));
  if(!d.kinds.length)blocks.push(fact('いまの音では、どれも条件がそろいませんでした。足りないものを、それらしく描くことはしていません。'));
  else blocks.push(open('数は、立体として成り立った数です。立つ場所によっては、地面や手前の形に隠れて見えません。'));
  const w=d.entries.length;
  if(w){const c=d.counts,parts=[c.accepted?`成立${c.accepted}`:null,c['conflict-hidden']?`ぶつかるので非表示${c['conflict-hidden']}`:null,c['height-exceeded']+c['support-unavailable']+c['low-direction-variation']+c.unproved?`条件に足りず${c['height-exceeded']+c['support-unavailable']+c['low-direction-variation']+c.unproved}`:null].filter(Boolean);blocks.push(fact(`続いた5秒のまとまりを${w}つ調べました。${parts.join('、')}です。`));}
 }
 return {id:'regions',title:'大きな棚や壁は？',blocks,structures:d.kinds.map(k=>({...k,label:structureTitle(k.kind),text:STRUCTURE_WORDS[k.kind]?.[1]??null})),entries:d.entries,evidence:[r.evidenceId]};
}
function soundCard(e){
 const s=e.world.sound,blocks=[];
 if(s.status==='unsupported')blocks.push(open(s.reason==='no-recording'?'見本には録音がないので、「地形の音」は鳴りません。静かな庭です。':'表示中の層のかけらからは、「地形の音」を作れません。'));
 else{const k=valueOf(s,'voicesFrom');blocks.push(choice(`「地形の音」は、録音の再生ではありません。録音1本をひとつの声にまとめて、測った重心や動き、画面のなかの近さから、音を作り直しています。${k>s.data.limit?`声は${s.data.limit}つまでなので、${k}本の録音が相乗りしています。`:`いまは${k}つの声です。`}`),{nature:'aside',text:'もとの録音は、かけらを選んで「聴く」を押すと、その区間がそのまま聴けます。'});}
 return {id:'sound',title:'この世界を聴くと？',blocks,evidence:[s.evidenceId]};
}
/** Observers the page already has, listed with their support, and where to read them. */
function beyondCard(e){
 const b=e.world.beyond;if(!b||b.status==='not-applicable')return null;
 const v=k=>valueOf(b,k),n=v('beyond:base'),lines=[];
 if(b.data.oneSecond)lines.push(['音のなかの再訪',`${n}個のうち${v('beyond:recurrence')}個で、調べる支えがそろっています。`],['つぎの1秒の予想と外れ',`${n}個のうち${v('beyond:predictability')}個で、比べる手前の音がそろっています。`],['先に来た録音との照らし合わせ',`${n}個のうち${v('beyond:archive')}個で、比べる相手がいます。`],['5秒と30秒のまとまり',`そろった窓は、5秒が${v('beyond:five')}個、30秒が${v('beyond:thirty')}個です。`]);
 if(v('beyond:stereo')!==null)lines.push(['右と左の違い',`録音${v('recordings')}本のうち、${v('beyond:stereo')}本を測ってあります。`]);
 lines.push(['山の高さの細かい内訳、遠くの省略、揺れ方','きまりはあるのですが、ここではまだ言葉にしていません。']);
 return {id:'beyond',title:'このガイドでまだ読めないものは？',blocks:[open('観測室にはあるのに、わたしがまだ案内できていないものです。数は、支えのそろった数で、見つかった数ではありません。')],lines,links:e.view.state==='real'?['inspect','macro','stereo']:['inspect'],evidence:[b.evidenceId]};
}
function absentCard(e){
 const k=e.world.absent.map(x=>x.ruleId),items=[['absent-source','何の音か'],['absent-place','どこで鳴ったか'],['absent-meaning','どんな意味か'],['absent-rarity','珍しい音かどうか'],['absent-stereo','右と左の違い']].filter(([id])=>k.includes(id)).map(x=>x[1]);
 return {id:'absent',title:'ここに出ていないものは？',blocks:[open(`${items.join('、')}。このあたりは、測っていないか、まだ決められないので、景色にも入れていません。${k.includes('absent-stereo')?'右と左の違いは、観測室から測れます。':''}`),{nature:'aside',text:'わからないことは、わたしにもわかりません。つまり、わかりません。そういうことです。'}],evidence:e.world.absent.map(x=>x.evidenceId)};
}

const LISTEN_WORDS={sample:'見本なので、聴ける録音はありません。','source-missing':'もとの録音が、いまは手元に見つかりません。',capturing:'録音しているあいだは、聴けません。'};
const listenWords=n=>n.canListen?null:LISTEN_WORDS[n.listenReason]??'この区間の録音は、いまは聴けません。';
function nodeWords(e){
 const n=e.node;if(!n)return e.view.state==='pending'?{pending:true,lead:['いまは観測と保存の途中です。形の理由は、結果が確定してから話します。']}:null;
 const E=n.evidence,id=E.identity,where=spanWords(id.support),hypo=id.data?.hypothetical;
 const head={title:n.label??'測れなかったかけら',where,zone:{sky:'空',ground:'大地',horizon:'地平'}[n.zone]??null,hypothetical:!!hypo,canListen:n.canListen,listen:listenWords(n)};
 if(!n.explainable)return {...head,title:id.status==='hidden'?'いま隠れているかけら':'形にならなかったかけら',lead:[reasonText(id.reason)??'この区間は、景色にする条件がそろいませんでした。',id.status==='hidden'?'測定値は残っています。「音・保存」の「録音の層」から表示に戻せます。':id.reason==='silence'?'強さは0でした。音色のほうは、0ではなくて「決められない」です。景色には置いていませんが、録音は残っています。'+(n.canListen?'聴けば、何も鳴らないことを確かめられます。':''):'「0だった」ではなく「決められなかった」なので、景色には置いていません。録音そのものは残っています。'],sections:[]};
 const f=E.form,lead=[],sections=[],pre=hypo?'仮想の数値の見本です。':'';
 if(f.ruleId==='silhouette'){
  const w=E.envelope;
  if(f.status==='unsupported')lead.push(pre+(reasonText(f.reason)??'四つの形を決めるための、1秒の強さの並びがそろっていません。')+'いまは既定の形で描いています。');
  else if(!w||w.reason)lead.push(pre+`四つの形のうち、いちばん点数が高かったのが「${SILHOUETTE_LABELS[n.kind]}」でした。`,reasonText(w?.reason)??'');
  else {const [seen,drawn]=KIND_LEAD[n.kind]({rises:valueOf(w,'rises'),heldShare:valueOf(w,'heldShare'),edgeLevel:valueOf(w,'edgeLevel'),middleLevel:valueOf(w,'middleLevel')});lead.push(pre+seen,drawn);}
  if(f.data?.near)lead.push(`二番めの「${SILHOUETTE_LABELS[f.data.ranked[1]]}」とは${fixed(valueOf(f,'margin'))}点差で、ほとんど並んでいました。`);
 }else if(f.ruleId==='sky-form'){
  if(f.status==='unsupported')lead.push(pre+reasonText(f.reason));
  else{const parts=[['続く響き（膜）',valueOf(f,'harmonic')],['短く立つ音（光の筋）',valueOf(f,'transient')],['残り（霧）',valueOf(f,'residual')]].sort((a,b)=>b[1]-a[1]);
   lead.push(pre+`空の音は、木や岩にはなりません。この1秒は${parts.map(([k,x])=>k+pct(x)).join('、')}で、いちばん大きいのは${parts[0][0].replace(/（.*/,'')}でした。`);
   const p=valueOf(f,'peaks');if(p)lead.push(`まわりの小さな粒は、帯域のなかで飛び出していた山で、高いほうから4つまで描きます。ここには${p}つあります。`);}
 }else if(f.ruleId==='form-short')lead.push(pre+(f.status==='unsupported'?'この短い区間は、粒の形を選ぶ条件がそろいませんでした。':`${scaleWords(e.view.scaleMs)}だけのかけらなので、短い音のためのきまりで「${valueOf(f,'family')}」になりました。きまりの名前は「${valueOf(f,'rule')}」です。`));
 else lead.push(pre+(f.status==='unsupported'?reasonText(f.reason)??'この造形版では、形を選べませんでした。':`いまの造形版のきまりで「${valueOf(f,'family')}」になりました。きまりの名前は「${valueOf(f,'rule')??'未記録'}」です。`));

 const d=E.details;
 if(d?.status!=='unsupported'&&d){
  const part=SLOT_NAME[d.data.kind],done=valueOf(d,'slotsComplete'),vis=valueOf(d,'slotsVisible'),lines=[];
  if(valueOf(d,'rank')!==null&&(done||vis))lines.push([`${part}の数`,`${done}本${vis>done?`と、育ちかけが${vis-done}本`:''}。音色の変わり方が、だいたい${fixed(valueOf(d,'rank'),1)}通りに数えられたからです。`]);
  const c=valueOf(d,'correlation');if(c!==null)lines.push(['左右のずれ',c<0?'大きめ。ある帯域が増えると別の帯域が減る、入れ替わりが目立ちました。':'小さめ。帯域どうしが、そろって増えたり減ったりしていました。']);
  const t=valueOf(d,'direction');if(t!==null)lines.push(['曲がり',Math.abs(t)<.1?'ほとんどなし。音の重心は、行ったり来たりでした。':`${Math.abs(t)<.35?'少し':'大きめ'}。音の重心が、${t>0?'高い':'低い'}ほうへ動く分が多かったからです。`]);
  const b=valueOf(d,'entropy');if(b!==null)lines.push(['幅',b>.7?'広め。音が、たくさんの帯域に散らばっていました。':b>.4?'中くらい。音の散らばり方も、中くらいでした。':'細め。音が、少ない帯域に集まっていました。']);
  const x=valueOf(d,'extension');if(x!==null)lines.push(['伸び',x>.55?'高め。1秒の後ろのほうに、強さが残っていました。':x<.45?'低め。強さが、1秒の前のほうに寄っていました。':'中くらい。強さの中心が、1秒の真ん中あたりでした。']);
  if(lines.length)sections.push({id:'details',title:n.sameForm?`同じ形がほかに${n.sameForm}個。それでも同じ姿にならない理由`:'もう少し細かい姿の理由',lines,note:'本数は音源の数ではありません。「大きめ」「中くらい」などの区切りは説明のためのもので、造形は連続した値を使っています。',evidence:[d.evidenceId]});
 }
 const st=E.structures;
 if(st){
  if(st.status==='pending')sections.push({id:'structures',title:'足された造形',blocks:[open('棚や壁が成り立つか、いま確かめています。')],evidence:[st.evidenceId]});
  else if(st.status!=='unknown'&&st.data.kinds.length)sections.push({id:'structures',title:'足された造形',lines:st.data.kinds.map(k=>[structureTitle(k),(STRUCTURE_WORDS[k]?.[1]??'条件がそろったので足しています。')+(k==='vertical-woven-wall'&&valueOf(st,'reversals')!==null?`この1秒では、向きが${valueOf(st,'reversals')}回変わりました。`:'')]),evidence:[st.evidenceId]});
 }
 if(E.regions){const g=E.regions.data.entries;sections.push({id:'regions',title:'このかけらが支える5秒の地層',lines:g.map(x=>[x.span?spanWords({...x.span,scaleMs:1000}):'続いた5秒',(x.status==='accepted'?structureTitle(x.structure)+'が':'')+REGION_WORDS[x.status]+'。']),evidence:[E.regions.evidenceId]});}
 const c=E.color;
 if(c){const u=valueOf(c,'centroid');sections.push({id:'color',title:'色の理由',swatch:c.status==='unsupported'?null:{h:valueOf(c,'hue'),s:valueOf(c,'saturation'),l:valueOf(c,'lightness')},blocks:c.status==='unsupported'?[open('細かい帯域が測れていないので、中立の色です。')]:[fact(`音の重心は${fixed(u)}。0がいちばん低いほう、1がいちばん高いほうです。`),choice(u<.34?'低い寄りなので、橙から緑のあいだの色になります。':u<.67?'真ん中寄りなので、緑から青のあいだの色になります。':'高い寄りなので、青紫から桃色のあいだの色になります。')],evidence:[c.evidenceId]});}
 const p=E.position,l=p.data.lift,zoneName=head.zone;
 {const blocks=[],more=[];
  if(p.data.placement)blocks.push(choice(`いまは「${p.data.placement}」の一時配置なので、もとの地図とは別の場所にいます。`));
  else{
   blocks.push(choice(`画面へ写した上下の座標は${signed(valueOf(p,'y'))}で、${zoneName}です。3より上が空、−3より下が大地です。`));
   if(l){const push=[l.up!==null?`${bandName(l.up,l.bands)}が上向きに`:null,l.down!==null?`${bandName(l.down,l.bands)}が下向きに`:null].filter(Boolean);
    if(push.length)more.push(fact(`定規の真ん中と比べた${l.bands}つの帯域の内訳では、${push.join('、')}、いちばん大きく働いていました。座標は、${l.bands}つを全部足した合計です。`));
    if(!l.varied)more.push(open('この上下の向きは、最初の音どうしでは違いが見つからなかった向きです。あとから来た音だけが、差を持つことがあります。'));}
  }
  if(valueOf(p,'clamped'))blocks.push(choice(`計算した場所が庭の外だったので、端に留めてあります。${valueOf(p,'rawHeight')!==null&&Math.abs(valueOf(p,'rawHeight')-valueOf(p,'y'))>1e-9?`上下だけなら、留める前は${signed(valueOf(p,'rawHeight'))}でした。`:''}`));
  sections.push({id:'position',title:'ここにいる理由',blocks,more,evidence:[p.evidenceId]});}
 const g=E.ground;
 if(g&&g.status!=='unsupported')sections.push({id:'ground',title:'足もとの地面',blocks:[choice(`いちばん多く混ざっているのは${MATERIAL[g.data.main]}（${pct(valueOf(g,'material:'+g.data.main))}）です。音が少ない帯域に集まるほど、山は高く作ります。`),valueOf(g,'fromNeighbours')?fact(`色のうち${pct(valueOf(g,'fromNeighbours'))}は、近い音${g.data.neighbours}個からもらったものです。`):null].filter(Boolean),evidence:[g.evidenceId]});
 const r=E.relations;
 sections.push({id:'relations',title:'近い音',near:r.data.nearest,blocks:[r.status==='not-applicable'?open('一時の別配置では、音色の関係を読み替えません。もとの地図に戻すと見られます。'):r.status==='unsupported'?open('比べる相手がまだ足りないので、近さの線を引けません。'):fact(valueOf(r,'count')?`同じ定規で近いと確かめられた音が、${valueOf(r,'count')}個あります。`:'同じ定規のなかでは、近いと言える音がまだありません。いまのところ、ひとりです。'),r.status!=='not-applicable'&&r.status!=='unsupported'&&r.data.referenceCount?choice(`「近い」の境目は、定規を決めたときの${r.data.referenceCount}個のなかで決めた、仮のものです。`):null].filter(Boolean),evidence:[r.evidenceId]});
 if(E.time)sections.push({id:'time',title:'1秒のなかのくり返し',blocks:[E.time.status==='unsupported'?open('くり返しを調べるには、支えが足りませんでした。'):valueOf(E.time,'repeatPeriod')?fact(`およそ${fixed(valueOf(E.time,'repeatPeriod'))}秒ごとの、くり返しの候補が見つかりました。候補なので、拍だとは言い切りません。`):fact('同じ間隔のくり返しは、見つかりませんでした。探して、なかった、です。')],evidence:[E.time.evidenceId]});
 return {...head,lead:lead.filter(Boolean),sections,figure:f.ruleId==='silhouette'&&E.envelope?.data?'silhouette':f.ruleId==='sky-form'&&f.status!=='unsupported'?'sky':null};
}

const EVENT_WORDS={A:'録音の追加',B:'離れていた音をつなぐ観測',C:'確認できた遠さ',D:'30秒の地域性の観測',E:'同じ場所への再訪',F:'宣言の訂正',G:'造形版や定規の変更'};
const VIEW_WORDS={placement:'並べ方（いまは一時の別配置）',appearanceVersion:'造形版',projectionVersion:'並べ方の版',style:'画風',lens:'定規の細かさ',scaleMs:'音の尺度',hiddenSources:'隠している録音の層',unknown:'いまの見え方の記録がなく、確かめられないこと'};
function historyWords(e){
 const h=e.history,l=h.latest;if(!l)return {lead:['いまは追加した結果を確かめているところです。確定してから案内します。'],lines:[]};
 if(l.status==='not-applicable')return {lead:[l.reason==='hypothetical-world'?'見本の世界は、育った記録を残しません。最初の録音を足すと、そこから記録が始まります。':'まだ何も足していないので、変わったこともありません。これから音を足すと、ここで確かめられます。'],lines:[]};
 if(l.status==='pending')return {lead:['いちばん新しい追加を、年輪に書き込んでいるところです。書き終わったら案内します。'],lines:[]};
 const lead=[],lines=[];
 if(l.status==='unknown')lead.push(l.reason==='journal-unconfirmed'?'世界は保存できていますが、年輪の記録を確かめられませんでした。抜けた分を、あとから想像で埋めることはしません。':'追加の記録が、まだありません。記録のない昔のことは作らずに、これから足した分を残します。');
 else{
  const v=k=>valueOf(l,k),kinds=l.data.kinds;
  if(v('added')){lead.push(`いちばん新しい記録は「${EVENT_WORDS.A}」です。1秒と短い尺度を合わせて${v('added')}個の観測が加わり、いまの尺度では${v('addedAtThisScale')}個です。`);
   const rest=[v('addedHidden')?`${v('addedHidden')}個は、隠している録音の層（${l.data.hiddenLayers}つ）にいます`:null,v('addedUndrawn')?`${v('addedUndrawn')}個は、${l.data.temporary?'いまの並べ方に置けないので':'音色を比べられないので'}景色にはいません`:null].filter(Boolean);
   if(rest.length)lines.push(['いま開けるもの',`${v('addedShown')}個です。${rest.join('。')}。`]);}
  else lead.push(`いちばん新しい記録は「${kinds.map(k=>EVENT_WORDS[k]??'その他').join('・')}」です。`);
  if(v('bridges'))lines.push(['つながり',`離れていた音のまとまりをつなぐ観測が${v('bridges')}件ありました。`]);
  if(v('regional'))lines.push(['30秒の地域性',`${v('regional')}つの窓が、30秒ぶんそろいました。`]);
  lines.push(['定規',v('rulerChanges')?'この追加で、定規が決め直されました。前と後の位置を、そのまま見比べることはできません。':'この記録に、定規の決め直しはありません。']);
  if(!l.data.current)lines.push(['いまとの対応','この記録は、いまの世界より前の版のものです。']);
  if(!l.data.sameForm)lines.push(['見え方の版','記録したときと、いまの造形版が違います。見た目の違いを、音の違いとは言えません。']);
  if(l.data.gaps||l.data.omitted)lines.push(['抜け',`記録の抜けが${l.data.gaps}件、上限で省いたものが${l.data.omitted}件あります。`]);
 }
 const c=h.changes;
 if(c.status==='not-measured')lines.push(['前後の見比べ','このページを開いてからの追加がないので、見比べはまだしていません。']);
 else if(c.status==='not-comparable')lines.push(['前後の見比べ','足す直前と同じ見え方で比べられなかったので、もとからいた音が変わったかどうかは、判定していません。']);
 else{
  const n=k=>valueOf(c,k),past=c.status==='recorded-other-view';
  lines.push([past?'当時の見比べ':'前後の見比べ',`${past?'足したときの見え方のまま比べた記録です。':'同じ見え方で比べて、'}新しく現れたかけらが${n('added')}個、姿の変わったかけらが${n('changed')}個でした。${n('unsupported')?`置けなかったかけらが${n('unsupported')}個あります。`:''}姿は、以前からある造形の記録で比べています。いまの造形版の、すべての描画の違いを確かめたものではありません。`]);
  if(n('heldBack'))lines.push(['判定を保留',`${n('heldBack')}個は、定規や支えが合わず、変わったかどうかを決めていません。`]);
  if(past)lines.push(['いまの見え方との違い',`${c.data.differs.map(k=>VIEW_WORDS[k]??'見え方').join('・')}が、当時と違います。上の数は、いまの景色の話ではありません。`]);
 }
 return {lead,lines};
}
/** Plain one-line summary of a row, used by the detail list and the export. */
export function summarizeRow(r){
 const t=GUIDE_RULES[r.ruleId];
 return (t?.title??r.ruleId)+'：'+STATUS_WORDS[r.status]+(reasonText(r.reason)?'。'+reasonText(r.reason):'')+(t?'。'+t.meaning:'');
}
