import {compileLayeredWorld} from './layered-world.mjs'; // relocate to ./layered-world.mjs when integrated
import {gardenSnapshot,goalLength,memoryAlpha,sensitivity} from './experiment-garden.mjs';
export const VERSION='soundrium.living-display-branch.v1';
export const LIMITS={branches:8,events:24,bytes:6*1024*1024};
const finite=Number.isFinite,I=Number.isSafeInteger,sha=h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h);
const fail=msg=>{throw Error(msg)},need=(x,msg)=>{if(!x)fail(msg)};
const length=v=>Math.hypot(...v);
const pair=(a,b)=>JSON.stringify(a<b?[a,b]:[b,a]);
const encode=x=>new TextEncoder().encode(x);
const canon=x=>{if(x===null||typeof x==='string'||typeof x==='boolean'||finite(x))return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canon).join(',')+']';if(x&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x)))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';fail('non-JSON value')};
const clone=x=>JSON.parse(canon(x)),same=(a,b)=>canon(a)===canon(b);
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encode(canon(x)))),b=>b.toString(16).padStart(2,'0')).join('');
const pref=(a,b)=>a.length<=b.length&&a.every((x,i)=>x===b[i]);
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(x=>finite(x)&&Math.abs(x)<=1000);
const bound=(base,p,d)=>{const v=p.map((x,i)=>x-base[i]),n=length(v);return n>d?base.map((x,i)=>x+v[i]*d/n):p;};
export function livingSettings(s){const x={tau:s?.tau,gravity:s?.gravity,delta:s?.delta,elapsedDays:s?.elapsedDays,halfLife:s?.halfLife,seed:s?.seed,anchorId:s?.anchorId??null};
 need(finite(x.tau)&&x.tau>=0&&x.tau<=1&&finite(x.gravity)&&x.gravity>=0&&x.gravity<=1&&finite(x.delta)&&x.delta>=0&&x.delta<=12&&finite(x.elapsedDays)&&x.elapsedDays>=0&&x.elapsedDays<=365&&finite(x.halfLife)&&x.halfLife>=1&&x.halfLife<=365&&I(x.seed)&&x.seed>=0&&x.seed<=0xffffffff&&(x.anchorId===null||typeof x.anchorId==='string'),'設定範囲が不正です。');return x;
}
// Caller passes result of loadProject (full source SHA validation), not live UI.
// Recompute independent base using same saved fixed calibration and visibility.
export async function captureLivingBase(saved,domain){
 const {meta,assets}=saved??{};need(meta?.worldScale===1000&&I(meta.revision)&&meta.revision>0&&Array.isArray(assets)&&assets.length>0&&assets.length<=360&&typeof domain==='string','保存済み1秒世界が必要です。');
 need(same(meta.assetOrder,assets.map(a=>a.hash))&&new Set(meta.assetOrder).size===assets.length&&meta.assetOrder.every(sha),'録音順序不一致');
 const rows=[],sources=[];
 for(const a of assets){need(a.analysis?.hash===a.hash&&Array.isArray(a.analysis.fragments),'元分析不一致');sources.push({hash:a.hash,analysisToken:await hash(a.analysis)});rows.push(...a.analysis.fragments.map(f=>({...f,sourceHash:a.hash,numericOnly:false})))}
 need(rows.length<=360&&["detail","coarse"].includes(meta.lens),'対象範囲不正');
 const out=compileLayeredWorld(rows,{lens:meta.lens,calibrationByDomain:meta.calibrationByDomain,hiddenSourceHashes:meta.hiddenSourceHashes});
 need(same(out.calibrationByDomain,meta.calibrationByDomain),'校正が再計算されたため新しい枝も開始しません。');
 const s=gardenSnapshot(out.world,domain);
 const snapshot={...s,nodes:s.nodes.map(n=>({...n,sourceHash:n.id.split(':')[0]}))};
 const body={version:VERSION,revision:meta.revision,sourceOrder:meta.assetOrder.slice(),sources,domain,lens:meta.lens,calibrationToken:await hash(meta.calibrationByDomain[domain]),projectionVersion:meta.projectionVersion,hiddenSourceHashes:meta.hiddenSourceHashes.slice(),snapshot};
 return {...body,baseToken:await hash(body)};
}
export async function verifyLivingBase(base){try{const {baseToken,...body}=base;return body.version===VERSION&&sha(baseToken)&&await hash(body)===baseToken}catch{return false}}
function priorCompatible(last,base,kind){
 const old=last.base;need(old.domain===base.domain&&old.lens===base.lens&&old.calibrationToken===base.calibrationToken&&old.projectionVersion===base.projectionVersion&&same(old.hiddenSourceHashes,base.hiddenSourceHashes),'座標定規・表示層が変わりました。新しい枝を作ってください。');
 if(kind==='settings'){need(old.baseToken===base.baseToken,'保存世界が変わったため設定を保存できません。');return;}
 need(base.revision===old.revision+1&&base.sourceOrder.length===old.sourceOrder.length+1&&pref(old.sourceOrder,base.sourceOrder)&&same(old.sources,base.sources.slice(0,old.sources.length)),'一つの確定追加イベントだけ進められます。過去の順序を推測しません。新しい枝を作ってください。');
 const n=new Map(base.snapshot.nodes.map(n=>[n.id,n]));for(const a of old.snapshot.nodes)need(n.has(a.id)&&same(a,n.get(a.id)),'既存の元座標または参照が変わっています。');
 const oldIds=new Set(old.snapshot.nodes.map(n=>n.id)),oldEdges=old.snapshot.edges.map(e=>[pair(e.a,e.b),e.d]).sort(),newEdges=base.snapshot.edges.filter(e=>oldIds.has(e.a)&&oldIds.has(e.b)).map(e=>[pair(e.a,e.b),e.d]).sort();need(same(oldEdges,newEdges),'既存の確定辺が変わっています。');
}
function layout(base,settings,previous){
 const s=base.snapshot,byOld=new Map((previous?.nodes??[]).map(n=>[n.id,n])),day=(previous?.virtualDay??0)+settings.elapsedDays;
 const start=new Map(s.nodes.map(n=>[n.id,(byOld.get(n.id)?.displayPosition??n.position).slice()]));
 const pos=new Map([...start].map(([id,p])=>[id,p.slice()]));
 const active=sensitivity(s,settings.tau),degree=new Map(s.nodes.map(n=>[n.id,0]));
 active.edges.forEach(e=>{degree.set(e.a,degree.get(e.a)+1);degree.set(e.b,degree.get(e.b)+1)});
 if(settings.anchorId!==null)need(pos.has(settings.anchorId),'固定錨が現領域にありません。');
 for(let i=0;i<8&&settings.gravity>0&&settings.delta>0;i++){
  const acc=new Map(s.nodes.map(n=>[n.id,[0,0,0]]));
  for(const e of active.edges){const v=pos.get(e.b).map((x,j)=>x-pos.get(e.a)[j]),d=length(v),goal=goalLength(e.d);if(d<=goal||d===0)continue;
   for(const [id,sign] of [[e.a,1],[e.b,-1]]){if(id===settings.anchorId)continue;const a=acc.get(id);for(let j=0;j<3;j++)a[j]+=sign*v[j]/d*(d-goal)*settings.gravity*.18/Math.max(1,degree.get(id));}}
  for(const n of s.nodes){if(n.id===settings.anchorId)continue;pos.set(n.id,bound(start.get(n.id),pos.get(n.id).map((x,j)=>x+acc.get(n.id)[j]),settings.delta));}
 }
 return {virtualDay:day,nodes:s.nodes.map(n=>{const birth=byOld.get(n.id)?.birthDay??(previous?day:0),displayPosition=pos.get(n.id),displacement=length(displayPosition.map((x,i)=>x-start.get(n.id)[i]));return {id:n.id,displayPosition,birthDay:birth,ageDays:day-birth,alpha:memoryAlpha(day-birth,settings.halfLife),eventDisplacement:displacement};}),knownNear:active.knownNear,knownFar:active.knownFar,unknown:active.unknown,edges:active.edges};
}
async function event(base,settings,kind,prev){settings=livingSettings(settings);const l=layout(base,settings,prev),body={kind,base,settings,...l,previousToken:prev?.eventToken??null,echo:'unconfirmed-no-maturity'};return {...body,eventToken:await hash(body)};}
export async function startLivingBranch(base,settings){need(await verifyLivingBase(base),'元の版が確認できません。');const e=await event(base,settings,'start',null);return {version:VERSION,id:e.eventToken,events:[e]};}
export async function advanceLivingBranch(branch,base,settings,{kind='append'}={}){
 await validateLivingBranch(branch);need(await verifyLivingBase(base),'元の版が確認できません。');need(['append','settings'].includes(kind)&&branch.events.length<LIMITS.events,'枝の上限です。新しい枝を作ってください。');
 const last=branch.events.at(-1);priorCompatible(last,base,kind);return {...branch,events:[...branch.events,await event(base,settings,kind,last)]};
}
export async function validateLivingBranch(branch){
 need(branch?.version===VERSION&&sha(branch.id)&&Array.isArray(branch.events)&&branch.events.length>0&&branch.events.length<=LIMITS.events&&encode(canon(branch)).length<=LIMITS.bytes,'枝の台帳が不正です。');
 let prev=null;
 for(const e of branch.events){need(await verifyLivingBase(e.base)&&e.previousToken===(prev?.eventToken??null)&&sha(e.eventToken),'枝の証拠が不一致です。');if(prev)priorCompatible(prev,e.base,e.kind);else need(e.kind==='start'&&branch.id===e.eventToken,'枝の起点が不正です。');
 need(prev?['append','settings'].includes(e.kind):true,'不明イベント');const fresh=await event(e.base,e.settings,e.kind,prev);need(same(e,fresh),'保存された育ち方が再現できません。');prev=e;
 }
 return clone(branch);
}
export function livingScene(branch,{original=false}={}){
 const e=branch.events.at(-1),byId=new Map(e.nodes.map(n=>[n.id,n]));return {nodes:e.base.snapshot.nodes.map(n=>({...n,...byId.get(n.id),displayPosition:(original?n.position:byId.get(n.id).displayPosition).slice(),alpha:original?1:byId.get(n.id).alpha})),edges:original?e.base.snapshot.edges:e.edges,seed:e.settings.seed,anchorId:e.settings.anchorId,mode:original?'Survey comparison copy':'Living display branch',virtualDay:e.virtualDay};
}
