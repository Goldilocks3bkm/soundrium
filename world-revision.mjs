/* Interpretation journal; observation and core ledger are read-only inputs. */
export const VERSION='soundrium.world-revision.v1';
export const LIMITS=Object.freeze({records:64,bytes:2*1024*1024,events:1200,ids:1200,gaps:64});
const SHA=/^[0-9a-f]{64}$/;
const isHash=x=>typeof x==='string'&&SHA.test(x),uint=x=>Number.isSafeInteger(x)&&x>=0;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const fail=code=>{throw Object.assign(Error(code),{code})},need=(x,code='invalid-world-revision')=>{if(!x)fail(code)};
const exact=(x,ks)=>obj(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const string=x=>typeof x==='string'&&x.length>0&&x.length<=512;
export function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string')return JSON.stringify(x);
 if(typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(obj(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 fail('invalid-canonical-value');
}
const clone=x=>JSON.parse(canonical(x));
const bytes=x=>new TextEncoder().encode(canonical(x));
export async function revisionHash(x){need(globalThis.crypto?.subtle,'hash-unavailable');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(x))),b=>b.toString(16).padStart(2,'0')).join('');}
export async function sourceOrderToken(sourceOrder){need(Array.isArray(sourceOrder)&&sourceOrder.every(isHash)&&new Set(sourceOrder).size===sourceOrder.length);return revisionHash(sourceOrder);}
const keyFields=['coreRevision','sourceOrderToken','transformVersion','observationToken','visitRevision'];
export async function makeRevisionKey({coreRevision,sourceOrder,transformVersion,observationToken,visitRevision=0}){
 return validateKey({coreRevision,sourceOrderToken:await sourceOrderToken(sourceOrder),transformVersion,observationToken,visitRevision});
}
function validateKey(k){need(exact(k,keyFields)&&uint(k.coreRevision)&&k.coreRevision>0&&isHash(k.sourceOrderToken)&&string(k.transformVersion)&&isHash(k.observationToken)&&uint(k.visitRevision));return clone(k);}
function idList(x){need(Array.isArray(x)&&x.length<=LIMITS.ids&&x.every(string)&&new Set(x).size===x.length);return [...x].sort();}
function spans(x){need(Array.isArray(x)&&x.length>0&&x.length<=LIMITS.ids);const seen=new Set();for(const p of x){need(exact(p,['id','sourceHash','startFrame','endFrame'])&&string(p.id)&&isHash(p.sourceHash)&&uint(p.startFrame)&&uint(p.endFrame)&&p.endFrame>p.startFrame&&!seen.has(p.id));seen.add(p.id)}return x.map(clone).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);}
function evidenceFor(kind,e,affected,witness){
 need(obj(e)&&['A','B','C','D','E','F','G'].includes(kind),'unsupported-event-kind');
 const refs=(ids,allowed)=>ids.every(x=>allowed.includes(x));
 const requiredSpans=(min=2)=>{const out=spans(e.spans);need(out.length>=min&&refs(out.map(p=>p.id),[...affected,...witness]));return out;};
 const support=()=>{need(string(e.supportMaskVersion)&&isHash(e.supportMaskToken));return {supportMaskVersion:e.supportMaskVersion,supportMaskToken:e.supportMaskToken};};
 switch(kind){
 case 'A':{need(exact(e,['spans']));const ss=requiredSpans(1);need(refs(affected,ss.map(x=>x.id))&&refs(witness,ss.map(x=>x.id)));return {spans:ss};}
 case 'B':{need(exact(e,['spans','edges']));const ss=requiredSpans(3);need(Array.isArray(e.edges)&&e.edges.length>=2&&e.edges.length<=LIMITS.ids);
  const edges=e.edges.map(q=>{need(exact(q,['id','a','b','state','comparisonDomain','scale','thresholdVersion'])&&string(q.id)&&string(q.a)&&string(q.b)&&q.a!==q.b&&q.state==='confirmed-near'&&string(q.comparisonDomain)&&uint(q.scale)&&q.scale>0&&string(q.thresholdVersion)&&witness.includes(q.id)&&refs([q.a,q.b],ss.map(x=>x.id)));return {...q,a:[q.a,q.b].sort()[0],b:[q.a,q.b].sort()[1]};});need(new Set(edges.map(x=>x.id)).size===edges.length&&new Set(edges.map(x=>canonical([x.a,x.b]))).size===edges.length);need(edges.some((x,i)=>edges.some((y,j)=>i!==j&&[x.a,x.b].some(z=>z===y.a||z===y.b)&&x.comparisonDomain===y.comparisonDomain&&x.scale===y.scale&&x.thresholdVersion===y.thresholdVersion)));return {spans:ss,edges:edges.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};}
 case 'C':need(exact(e,['spans','state','lowerBound','threshold','comparisonDomain','thresholdVersion','supportMaskVersion','supportMaskToken'])&&e.state==='confirmed-far'&&Number.isFinite(e.lowerBound)&&Number.isFinite(e.threshold)&&e.threshold>=0&&e.lowerBound>e.threshold&&string(e.comparisonDomain)&&string(e.thresholdVersion)&&witness.length>0);return {...clone(e),...support(),spans:requiredSpans()};
 case 'D':need(exact(e,['spans','windowId','durationMs','complete','metric','value','supportMaskVersion','supportMaskToken'])&&witness.includes(e.windowId)&&e.durationMs===30000&&e.complete===true&&['DET','LAM','contrast','temporalSpread'].includes(e.metric)&&Number.isFinite(e.value)&&e.value>=0&&e.value<=1);return {...clone(e),...support(),spans:requiredSpans(1)};
 case 'E':need(exact(e,['spans','pairId','proofToken','supportToken','visitRevision','state','K'])&&isHash(e.pairId)&&isHash(e.proofToken)&&isHash(e.supportToken)&&[e.pairId,e.proofToken,e.supportToken].every(x=>witness.includes(x))&&uint(e.visitRevision)&&e.visitRevision>0&&e.state==='supported'&&e.K===4);return {...clone(e),spans:requiredSpans()};
 case 'F':need(exact(e,['beforeToken','afterToken','reason'])&&isHash(e.beforeToken)&&isHash(e.afterToken)&&e.beforeToken!==e.afterToken&&string(e.reason)&&witness.includes(e.beforeToken)&&witness.includes(e.afterToken));return clone(e);
 case 'G':
  if(e.scope==='calibration'){need(exact(e,['scope','comparisonDomain','lens','fromToken','toToken'])&&string(e.comparisonDomain)&&['coarse','detail'].includes(e.lens)&&isHash(e.fromToken)&&isHash(e.toToken)&&e.fromToken!==e.toToken&&witness.includes(e.fromToken)&&witness.includes(e.toToken));return clone(e);}
  need(exact(e,['fromVersion','toVersion'])&&string(e.fromVersion)&&string(e.toVersion)&&e.fromVersion!==e.toVersion);return clone(e);
 }
}
async function makeEvent(e,beforeIntentToken,afterIntentToken,key){
 need(exact(e,['kind','affectedIds','witnessIds','evidence']));const affectedIds=idList(e.affectedIds),witnessIds=idList(e.witnessIds);
 need(e.kind==='G'||affectedIds.length>0&&witnessIds.length>0);
 const evidence=evidenceFor(e.kind,e.evidence,affectedIds,witnessIds);
 if(e.kind==='E')need(evidence.visitRevision===key.visitRevision);
 if(e.kind==='G'&&evidence.scope!=='calibration')need(evidence.toVersion===key.transformVersion);
 const event={kind:e.kind,affectedIds,witnessIds,beforeIntentToken,afterIntentToken,evidence};
 // Content ID intentionally excludes commit sequence; event provenance still binds full bundle.
 return {...event,eventId:await revisionHash({kind:event.kind,affectedIds,witnessIds,beforeIntentToken,afterIntentToken})};
}
export async function makeRevisionBundle({key,beforeIntentToken,afterIntentToken,evidence}){
 key=validateKey(key);need((beforeIntentToken===null||isHash(beforeIntentToken))&&isHash(afterIntentToken)&&Array.isArray(evidence)&&evidence.length>0&&evidence.length<=LIMITS.events);
 const events=await Promise.all(evidence.map(e=>makeEvent(e,beforeIntentToken,afterIntentToken,key)));
 events.sort((a,b)=>a.eventId<b.eventId?-1:a.eventId>b.eventId?1:0);
 need(new Set(events.map(x=>x.eventId)).size===events.length,'duplicate-event');
 const body={key,beforeIntentToken,afterIntentToken,events};return {...body,bundleId:await revisionHash(body)};
}
export async function validateRevisionBundle(bundle){
 need(exact(bundle,['key','beforeIntentToken','afterIntentToken','events','bundleId'])&&Array.isArray(bundle.events));
 const made=await makeRevisionBundle({key:bundle.key,beforeIntentToken:bundle.beforeIntentToken,afterIntentToken:bundle.afterIntentToken,evidence:bundle.events.map(e=>({kind:e.kind,affectedIds:e.affectedIds,witnessIds:e.witnessIds,evidence:e.evidence}))});
 need(canonical(bundle)===canonical(made),'damaged-bundle');return made;
}
async function seal(body){return {...body,token:await revisionHash(body)};}
export async function emptyJournal(){return seal({version:VERSION,revision:0,records:[],omitted:{count:0,throughRevision:0},gaps:[]});}
export async function validateJournal(j){
 need(exact(j,['version','revision','records','omitted','gaps','token'])&&j.version===VERSION&&uint(j.revision)&&Array.isArray(j.records)&&j.records.length<=LIMITS.records&&exact(j.omitted,['count','throughRevision'])&&uint(j.omitted.count)&&uint(j.omitted.throughRevision)&&j.omitted.throughRevision<=j.revision&&j.omitted.count<=j.omitted.throughRevision&&Array.isArray(j.gaps)&&j.gaps.length<=LIMITS.gaps&&isHash(j.token)&&bytes(j).length<=LIMITS.bytes,'damaged-journal');
 const records=[];let last=j.omitted.throughRevision;const events=new Set(),bundles=new Set();
 for(const rec of j.records){need(exact(rec,['revision','bundle'])&&uint(rec.revision)&&rec.revision>last&&rec.revision<=j.revision);const bundle=await validateRevisionBundle(rec.bundle);need(!bundles.has(bundle.bundleId));bundles.add(bundle.bundleId);for(const e of bundle.events){need(!events.has(e.eventId),'duplicate-event');events.add(e.eventId)}last=rec.revision;records.push({revision:rec.revision,bundle});}
 const gaps=[];last=0;for(const g of j.gaps){need(exact(g,['revision','key','reason'])&&uint(g.revision)&&g.revision>last&&g.revision<=j.revision&&string(g.reason));last=g.revision;gaps.push({...clone(g),key:validateKey(g.key)});}
 need(new Set([...records.map(x=>x.revision),...gaps.map(x=>x.revision)]).size===records.length+gaps.length);
 const clean=await seal({version:VERSION,revision:j.revision,records,omitted:clone(j.omitted),gaps});need(canonical(j)===canonical(clean),'damaged-journal');return clean;
}
function bodyOf(j){const {token,...body}=clone(j);return body;}
async function fit(body){
 while(body.records.length>LIMITS.records||body.gaps.length>LIMITS.gaps||bytes({...body,token:'0'.repeat(64)}).length>LIMITS.bytes){
  // Evict chronologically; a watermark explicitly says history is incomplete.
  const a=body.records[0],b=body.gaps[0];need(a||b,'journal-budget');
  const r=!b||a&&a.revision<b.revision?body.records.shift():body.gaps.shift();
  body.omitted.count++;body.omitted.throughRevision=Math.max(body.omitted.throughRevision,r.revision);
 }
 return seal(body);
}
export async function appendRevision(journal,bundle){
 const j=await validateJournal(journal),b=await validateRevisionBundle(bundle);
 if(j.records.some(r=>r.bundle.bundleId===b.bundleId))return {journal:j,duplicate:true};
 const stored=new Map(j.records.flatMap(r=>r.bundle.events.map(e=>[e.eventId,e])));const ids=new Set(stored.keys());
 for(const e of b.events){if(stored.has(e.eventId))need(canonical(stored.get(e.eventId))===canonical(e),'event-evidence-conflict');}
 if(b.events.every(e=>ids.has(e.eventId)))return {journal:j,duplicate:true};
 need(b.events.every(e=>!ids.has(e.eventId)),'overlapping-events');
 const previous=j.records.at(-1)?.bundle.key;
 // No accidental append to a reset world; explicit independent visit revisions are legal.
 if(previous){need(b.key.coreRevision>=previous.coreRevision&&b.key.visitRevision>=previous.visitRevision,'older-revision');if(b.key.coreRevision===previous.coreRevision)need(b.key.sourceOrderToken===previous.sourceOrderToken,'other-world');}
 // Old omitted receipts cannot prove idempotency after eviction; refuse historical retry.
 if(j.omitted.count&&previous&&b.key.coreRevision===previous.coreRevision&&b.key.visitRevision===previous.visitRevision)need(false,'omitted-retry-unknown');
 need(j.revision<Number.MAX_SAFE_INTEGER,'revision-limit');const body=bodyOf(j);body.revision++;body.records.push({revision:body.revision,bundle:b});
 const next=await fit(body);need(next.records.some(r=>r.bundle.bundleId===b.bundleId),'journal-budget');return {journal:next,duplicate:false};
}
export async function markRevisionGap(journal,key,reason='sidecar-commit-missing'){
 const j=await validateJournal(journal);key=validateKey(key);need(string(reason));if(j.gaps.some(g=>canonical(g.key)===canonical(key)&&g.reason===reason))return {journal:j,duplicate:true};
 need(j.revision<Number.MAX_SAFE_INTEGER,'revision-limit');const body=bodyOf(j);body.revision++;body.gaps.push({revision:body.revision,key,reason});const next=await fit(body);need(next.gaps.some(g=>g.revision===body.revision),'journal-budget');return {journal:next,duplicate:false};
}
