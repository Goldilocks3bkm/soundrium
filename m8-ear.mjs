// Optional, blind comparison of existing measured source intervals. No media I/O,
// no network, no ProjectStore access, no change to engineering distance rules.
import {CONTRADICTION_LENSES,MARGIN_VERSION} from './contradiction.mjs';
import {M8_RELATIONS_VERSION,M8_RELATION_LENSES} from './m8-relations.mjs';
export const M8_EAR_VERSION='soundrium.m8-ear.v1';
export const M8_EAR_DB='soundrium-m8-ear-v1';
export const M8_EAR_MAX_RECORDS=500;
const choices=['A','B','same','both-different','unknown'];
const F=Number.isFinite,I=Number.isSafeInteger,sha=/^[0-9a-f]{64}$/;
const validText=(x,n)=>typeof x==='string'&&x.length>0&&x.length<=n;
function draw(random){const n=random();if(!F(n)||n<0||n>=1)throw RangeError('Invalid random draw');return n;}
function reference(id,s){
 if(s?.kind!=='recorded'||!sha.test(s.sourceHash)||!I(s.rate)||s.rate<1000||s.rate>192000||s.scaleSeconds!==1||!I(s.startFrame)||s.startFrame<0||s.startFrame%s.rate!==0||!I(s.endFrame)||s.endFrame-s.startFrame!==s.rate||id!==`${s.sourceHash}:${s.startFrame}:${s.endFrame}`||!validText(s.sourceDomain,4096))return null;
 return {id,sourceHash:s.sourceHash,startFrame:s.startFrame,endFrame:s.endFrame,rate:s.rate,scaleSeconds:1,sourceDomain:s.sourceDomain};
}
function witness(row,lens){const x=row?.lenses?.find(z=>z.lens===lens);if(!x||!F(x.distance)||x.distance<0||x.distance>1+1e-12||!I(x.rank)||x.rank<1||!validText(x.domain,4096)||!validText(x.observerVersion,256))return null;
 return {lens,distance:x.distance,rank:x.rank,domain:x.domain,observerVersion:x.observerVersion};}
const marginFor=id=>CONTRADICTION_LENSES.find(x=>x.id===id)?.margin;
function reversal(a,b){
 const c=M8_RELATION_LENSES.map(id=>{const x=a.find(z=>z.lens===id),y=b.find(z=>z.lens===id);if(!x||!y||x.domain!==y.domain||x.observerVersion!==y.observerVersion)return null;
  const delta=x.distance-y.distance,margin=marginFor(id),guard=1e-12*Math.max(1,Math.abs(x.distance),Math.abs(y.distance));return {lens:id,margin,delta,qualifies:Math.abs(delta)>margin+guard};});
 if(c.some(x=>!x)||!c.some(x=>x.qualifies&&x.delta>0)||!c.some(x=>x.qualifies&&x.delta<0))return null;return c;
}
/** A trial is chosen from strictly supported and visible recorded references.
 * `available(ref)` MUST verify exact range is currently available in caller's
 * verified original-source store. It may not use mere geometry or a filename.
 * Returns null if no qualifying pair. Random draws reservoir-sample pair and
 * independently assign A/B labels; no lens result needs to appear until answer.
 */
export function makeEarTrial(ledger,{random=Math.random,available,uuid=()=>crypto.randomUUID(),criterion='overall',revisionToken=null}={}){
 if(ledger?.version!==M8_RELATIONS_VERSION||!ledger.anchorVisible||typeof available!=='function'||criterion!=='overall'||!Array.isArray(ledger.commonCandidates)||ledger.commonCandidates.length>360)return null;
 const X=reference(ledger.anchorId,ledger.anchorSupport);if(!X||available(X)!==true)return null;
 const candidates=[];for(const row of ledger.commonCandidates){if(!row.visible)continue;const ref=reference(row.id,row.support),w=M8_RELATION_LENSES.map(id=>witness(row,id));if(ref&&ref.sourceDomain===X.sourceDomain&&ref.rate===X.rate&&w.every(Boolean)&&available(ref)===true)candidates.push({ref,w});}
 let count=0,pair=null;for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
   const a=candidates[i],b=candidates[j];if(a.ref.id===b.ref.id||!reversal(a.w,b.w))continue;count++;if(draw(random)<1/count)pair=[a,b];
 }
 if(!pair)return null;if(draw(random)<.5)pair.reverse();const [a,b]=pair;
 const trial={version:M8_EAR_VERSION,trialId:uuid(),criterion,ledgerVersion:M8_RELATIONS_VERSION,marginVersion:MARGIN_VERSION,revisionToken,commonCandidateIds:ledger.commonCandidates.map(r=>r.id).sort(),availableCandidateIds:candidates.map(r=>r.ref.id).sort(),anchor:X,A:a.ref,B:b.ref,
  witnessA:a.w,witnessB:b.w,qualifiedPairCount:count};
 return validateTrial(trial);
}
function checkedRef(x){const ref=reference(x?.id,{...x,kind:'recorded'});if(!ref)throw TypeError('Invalid exact audio reference');return ref;}
function checkedWitness(arr){if(!Array.isArray(arr)||arr.length!==3)throw TypeError('Invalid three-ruler evidence');return M8_RELATION_LENSES.map(l=>{const x=witness({lenses:arr},l);if(!x)throw TypeError('Invalid ruler evidence');return x;});}
function validateTrial(t){
 if(t?.version!==M8_EAR_VERSION||t.ledgerVersion!==M8_RELATIONS_VERSION||t.marginVersion!==MARGIN_VERSION||!(t.revisionToken===null||validText(t.revisionToken,256))||t.criterion!=='overall'||!validText(t.trialId,128)||!I(t.qualifiedPairCount)||t.qualifiedPairCount<1||t.qualifiedPairCount>64620)throw TypeError('Invalid blind trial');
 const anchor=checkedRef(t.anchor),A=checkedRef(t.A),B=checkedRef(t.B),witnessA=checkedWitness(t.witnessA),witnessB=checkedWitness(t.witnessB);
 if(new Set([anchor.id,A.id,B.id]).size!==3||[A,B].some(x=>x.sourceDomain!==anchor.sourceDomain||x.rate!==anchor.rate)||!reversal(witnessA,witnessB))throw TypeError('Invalid shared-domain reversal');
 const checkedIds=ids=>{if(!Array.isArray(ids)||ids.length>360||ids.some(x=>!validText(x,256))||new Set(ids).size!==ids.length)throw TypeError('Invalid trial candidate membership');return ids.slice().sort();};
 const commonCandidateIds=checkedIds(t.commonCandidateIds),availableCandidateIds=checkedIds(t.availableCandidateIds),common=new Set(commonCandidateIds);if(common.has(anchor.id)||!availableCandidateIds.every(x=>common.has(x))||![A.id,B.id].every(x=>availableCandidateIds.includes(x)))throw TypeError('Inconsistent trial candidate membership');
 return {version:M8_EAR_VERSION,trialId:t.trialId,criterion:'overall',ledgerVersion:M8_RELATIONS_VERSION,marginVersion:MARGIN_VERSION,revisionToken:t.revisionToken,commonCandidateIds,availableCandidateIds,anchor,A,B,witnessA,witnessB,qualifiedPairCount:t.qualifiedPairCount};
}
export function makeEarAnswer(trial,choice,{presentation=[],answeredAt=Date.now()}={}){
 const t=validateTrial(trial);if(!choices.includes(choice)||!I(answeredAt)||answeredAt<0||!Array.isArray(presentation)||presentation.length>128||!presentation.every(x=>['X','A','B','X-A-X-B'].includes(x)))throw TypeError('Invalid explicit answer or presentation requests');
 return {...t,choice,presentation:presentation.slice(),answeredAt};
}
function checkedAnswer(r){if(!Array.isArray(r?.presentation)||!I(r?.answeredAt))throw TypeError('Missing answer provenance');return makeEarAnswer(r,r.choice,{presentation:r.presentation,answeredAt:r.answeredAt});}
/** Separate, append-only bounded sidecar; transaction counts + unique add are
 * atomic. A duplicate ID, quota, malformed record or cap fails closed. */
export function createM8EarStore({indexedDB=globalThis.indexedDB,dbName=M8_EAR_DB}={}){
 if(!indexedDB||dbName!==M8_EAR_DB)throw TypeError('Dedicated ear sidecar required');
 async function open(){return new Promise((resolve,reject)=>{let blocked=false;const req=indexedDB.open(dbName,1);req.onupgradeneeded=()=>req.result.createObjectStore('answers',{keyPath:'trialId'});req.onsuccess=()=>{if(blocked)req.result.close();else resolve(req.result);};req.onerror=()=>reject(req.error??Error('Ear sidecar open failed'));req.onblocked=()=>{blocked=true;reject(Error('Ear sidecar blocked'));};});}
 async function transaction(mode,action){const db=await open();try{return await new Promise((resolve,reject)=>{let result,error;const tx=db.transaction('answers',mode);const store=tx.objectStore('answers');tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error??tx.error??Error('Ear sidecar transaction aborted'));tx.onerror=()=>{};const fail=e=>{error=e;try{tx.abort();}catch{reject(e);}};try{action(store,x=>{result=x;},fail);}catch(e){fail(e);}});}finally{db.close();}}
 return {append(record){const clean=checkedAnswer(record);return transaction('readwrite',(store,done,fail)=>{const q=store.count();q.onerror=()=>fail(q.error);q.onsuccess=()=>{if(q.result>=M8_EAR_MAX_RECORDS){fail(Error('Ear sidecar full'));return;}const a=store.add(clean);a.onerror=()=>fail(a.error??Error('Ear answer add failed'));a.onsuccess=()=>done(clean);};});},
 list(){return transaction('readonly',(store,done,fail)=>{const q=store.getAll(null,M8_EAR_MAX_RECORDS+1);q.onerror=()=>fail(q.error);q.onsuccess=()=>{try{if(q.result.length>M8_EAR_MAX_RECORDS)throw Error('Ear sidecar capacity exceeded');done(q.result.map(checkedAnswer));}catch(e){fail(e);}};});}};
}
/** Caller owns exact-source playback and must honor AbortSignal; stop cancels
 * any prior playback. No implicit play, no default answer, no save on cancel.
 * onSave is called once per explicit attempt and must reject on failure. */
export function mountM8Ear(panel,{trial,playIds,stop,onSave}={}){
 const t=validateTrial(trial);if(!panel?.ownerDocument||typeof playIds!=='function'||typeof stop!=='function'||typeof onSave!=='function')throw TypeError('Missing ear UI callbacks');
 const doc=panel.ownerDocument,wrap=doc.createElement('section');panel.append(wrap);
 const add=(tag,text)=>{const e=doc.createElement(tag);e.textContent=text;wrap.append(e);return e;};
 add('p','目を閉じて、X と A・B を聴き比べてみよう。数値の答え合わせは回答を保存した後。正解・不正解はありません。');
 const status=add('p','試聴は手動。回答なしで閉じても記録しません。');
 const playback=[],responses=[],presentation=[];let active=true,busy=false,saved=false,controller=null;
 function silence(){controller?.abort();controller=null;try{stop();}catch{}}
 const disable=()=>{for(const b of [...playback,...responses])b.disabled=!active||busy||saved;cancel.disabled=busy;};
 function play(label,refs){if(!active||busy||saved)return;silence();if(presentation.length>=128){status.textContent='試聴回数上限です。新しい比較を開いてください。';return;}
   const c=new AbortController();controller=c;presentation.push(label);status.textContent=`${label} の試聴を要求しました。`;
   Promise.resolve().then(()=>{if(c.signal.aborted)return;return playIds(refs,{signal:c.signal});}).catch(()=>{if(active&&!c.signal.aborted)status.textContent='この元音区間を試聴できませんでした。';});
 }
 for(const [label,refs] of [['X',[t.anchor]],['A',[t.A]],['B',[t.B]],['X-A-X-B',[t.anchor,t.A,t.anchor,t.B]]]){const b=add('button',`${label} を聴く`);b.type='button';b.onclick=()=>play(label,refs);playback.push(b);}
 const stopButton=add('button','停止');stopButton.type='button';stopButton.onclick=silence;
 const labels={A:'A が近い',B:'B が近い',same:'同じくらい', 'both-different':'両方とも違う',unknown:'わからない'};
 for(const choice of choices){const b=add('button',labels[choice]);b.type='button';responses.push(b);b.onclick=async()=>{if(!active||busy||saved)return;busy=true;disable();silence();status.textContent='端末内に保存しています…';try{await onSave(makeEarAnswer(t,choice,{presentation}));saved=true;if(active){status.textContent='端末内に回答を保存しました。';add('p',`回答：${labels[choice]}`);for(const c of reversal(t.witnessA,t.witnessB)){add('p',`${c.lens}：A ${t.witnessA.find(x=>x.lens===c.lens).distance.toPrecision(4)} / B ${t.witnessB.find(x=>x.lens===c.lens).distance.toPrecision(4)}（工学的定規、聴感の正解ではない）`);}}}catch{if(active)status.textContent='保存できませんでした。回答は未確定です。再試行できます。';}finally{busy=false;disable();}};}
 const cancel=add('button','閉じる');cancel.type='button';const dispose=()=>{if(!active)return;active=false;silence();wrap.remove();};cancel.onclick=dispose;return {dispose};
}
