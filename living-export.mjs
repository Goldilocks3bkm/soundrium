// Read-only portable Living ledger evidence. No audio, import or restore API.
import {VERSION,LIMITS,validateLivingBranch} from './living-branch.mjs';
export const LIVING_PACK_VERSION='soundrium.living-display-export.v1';
export const MAX_LIVING_PACK_BYTES=LIMITS.bytes+4096;
const enc=new TextEncoder(),finite=Number.isFinite,int=Number.isSafeInteger,sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const fail=()=>{throw Error('Living表示枝の台帳を照合できません。書き出しません。')};
const need=x=>{if(!x)fail()};
const plain=x=>x!==null&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const shape=(x,keys)=>need(plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)));
function canon(x){if(x===null||typeof x==='string'||typeof x==='boolean'||finite(x))return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canon).join(',')+']';if(plain(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';fail();}
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(canon(x)))),b=>b.toString(16).padStart(2,'0')).join('');
const boundedString=x=>typeof x==='string'&&x.length>0&&x.length<=4096;
const v3=x=>Array.isArray(x)&&x.length===3&&x.every(finite);
const unit=x=>finite(x)&&x>=0&&x<=1+1e-12;
const count=x=>int(x)&&x>=0;
function edges(rows,ids){need(Array.isArray(rows)&&rows.length<=360*359/2);const seen=new Set();for(const e of rows){shape(e,['a','b','d']);need(ids.has(e.a)&&ids.has(e.b)&&e.a!==e.b&&unit(e.d));const p=JSON.stringify([e.a,e.b].sort());need(!seen.has(p));seen.add(p);}}
function validateBase(b){
 shape(b,['version','revision','sourceOrder','sources','domain','lens','calibrationToken','projectionVersion','hiddenSourceHashes','snapshot','baseToken']);
 need(b.version===VERSION&&int(b.revision)&&b.revision>0&&Array.isArray(b.sourceOrder)&&b.sourceOrder.length>0&&b.sourceOrder.length<=360&&b.sourceOrder.every(sha)&&new Set(b.sourceOrder).size===b.sourceOrder.length&&sha(b.calibrationToken)&&sha(b.baseToken)&&boundedString(b.domain)&&['coarse','detail'].includes(b.lens)&&boundedString(b.projectionVersion));
 need(Array.isArray(b.sources)&&b.sources.length===b.sourceOrder.length);for(let i=0;i<b.sources.length;i++){const x=b.sources[i];shape(x,['hash','analysisToken']);need(x.hash===b.sourceOrder[i]&&sha(x.analysisToken))}
 need(Array.isArray(b.hiddenSourceHashes)&&new Set(b.hiddenSourceHashes).size===b.hiddenSourceHashes.length&&b.hiddenSourceHashes.every(h=>b.sourceOrder.includes(h)));
 const s=b.snapshot;shape(s,['version','domain','lens','nodes','edges','baseThreshold','coverage','totalPairs','anchorId','unknownAge']);
 need(s.version==='soundrium.experiment-garden.v1'&&s.domain===b.domain&&s.lens===b.lens&&Array.isArray(s.nodes)&&s.nodes.length>0&&s.nodes.length<=360&&s.totalPairs===s.nodes.length*(s.nodes.length-1)/2&&(s.baseThreshold===null||unit(s.baseThreshold))&&typeof s.coverage==='boolean'&&s.unknownAge===true);
 const ids=new Set();for(const n of s.nodes){shape(n,['id','domain','position','zone','palette','sourceHash']);need(sha(n.sourceHash)&&b.sourceOrder.includes(n.sourceHash)&&!b.hiddenSourceHashes.includes(n.sourceHash)&&n.domain===b.domain&&v3(n.position)&&(n.palette===null||unit(n.palette))&&['sky','ground','horizon'].includes(n.zone)&&typeof n.id==='string'&&n.id.startsWith(n.sourceHash+':')&&/^\d+:\d+$/.test(n.id.slice(65))&&!ids.has(n.id));ids.add(n.id)}need(s.anchorId===null||ids.has(s.anchorId));edges(s.edges,ids);return ids;
}
async function checkedLedger(raw){
 // Bound before expensive canonical hashing, then validate every event against
 // the actual Living implementation, with a closed schema (no hidden payloads).
 const json=JSON.stringify(raw);need(typeof json==='string'&&enc.encode(json).length<=LIMITS.bytes);
 canon(raw);const x=JSON.parse(json);shape(x,['version','generation','branches']);
 need(x.version===VERSION&&count(x.generation)&&Array.isArray(x.branches)&&x.branches.length>0&&x.branches.length<=LIMITS.branches&&new Set(x.branches.map(b=>b.id)).size===x.branches.length);
 let eventCount=0;
 for(const branch of x.branches){shape(branch,['version','id','events']);need(branch.version===VERSION&&sha(branch.id)&&Array.isArray(branch.events)&&branch.events.length>0&&branch.events.length<=LIMITS.events);eventCount+=branch.events.length;
  for(const e of branch.events){shape(e,['kind','base','settings','virtualDay','nodes','knownNear','knownFar','unknown','edges','previousToken','echo','eventToken']);need(['start','settings','append'].includes(e.kind)&&sha(e.eventToken)&&(e.previousToken===null||sha(e.previousToken))&&e.echo==='unconfirmed-no-maturity'&&finite(e.virtualDay)&&e.virtualDay>=0);
   const ids=validateBase(e.base);shape(e.settings,['tau','gravity','delta','elapsedDays','halfLife','seed','anchorId']);
   need(count(e.knownNear)&&count(e.knownFar)&&count(e.unknown)&&e.knownNear+e.knownFar+e.unknown===e.base.snapshot.totalPairs&&Array.isArray(e.nodes)&&e.nodes.length===ids.size);
   const done=new Set();for(const n of e.nodes){shape(n,['id','displayPosition','birthDay','ageDays','alpha','eventDisplacement']);need(ids.has(n.id)&&!done.has(n.id)&&v3(n.displayPosition)&&finite(n.birthDay)&&finite(n.ageDays)&&n.birthDay>=0&&n.ageDays>=0&&unit(n.alpha)&&finite(n.eventDisplacement)&&n.eventDisplacement>=0);done.add(n.id)}edges(e.edges,ids);
  }
  await validateLivingBranch(branch);
 }
 need(eventCount===x.generation); // store has no deletion/eviction and every commit adds exactly one event
 return x;
}
export async function createLivingExport(ledger,{exportedAt=new Date().toISOString()}={}){
 const x=await checkedLedger(ledger);need(typeof exportedAt==='string'&&exportedAt.length<=40&&Number.isFinite(Date.parse(exportedAt))&&new Date(exportedAt).toISOString()===exportedAt);
 const body={kind:LIVING_PACK_VERSION,scope:'read-only-display-evidence-no-audio-no-restore',exportedAt,ledger:x};
 const p={...body,digest:await digest(body)};need(enc.encode(JSON.stringify(p)).length<=MAX_LIVING_PACK_BYTES);return p;
}
// Offline integrity verification only, explicitly not a local DB restoration.
export async function verifyLivingExport(text){need(typeof text==='string'&&text.length<=MAX_LIVING_PACK_BYTES&&enc.encode(text).length<=MAX_LIVING_PACK_BYTES);let p;try{p=JSON.parse(text)}catch{fail()};shape(p,['kind','scope','exportedAt','ledger','digest']);need(p.kind===LIVING_PACK_VERSION&&p.scope==='read-only-display-evidence-no-audio-no-restore'&&sha(p.digest));
 const rebuilt=await createLivingExport(p.ledger,{exportedAt:p.exportedAt});need(rebuilt.digest===p.digest);return rebuilt;}
