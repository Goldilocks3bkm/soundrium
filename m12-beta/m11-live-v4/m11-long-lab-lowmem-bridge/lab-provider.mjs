// Exact lab namespace, no QA DB or write path. Branded locally for the
// numerically identical v2 reservoir. Legacy evidence is bounded by its R10
// cap and its core is derived under the verified existing frozen ruler.
import {readLegacyRoot,readArchivedLegacy,inspectState,collectingPending} from '../m11-g2-long-storage-research/long-store.mjs';
import {readSnapshot} from '../lab-store.mjs';
import {consumeColdSnapshot} from './cold-snapshot.mjs';
import {assertHeaderPinned,expectedPublicationReceipts,readPinnedPage,assertPublicationChainPinned,assertRawBindingsPinned,readRawBindingPinned} from './pinned-read.mjs';
import {deriveCore} from '../m11-g2-long-storage-research/model.mjs';
import {measurementDefinition} from '../m11-g2-long-research/measurement-page.mjs';
import {digest,equal} from '../m11-g1-storage-bridge-research/manifest.mjs';
import {createRawLease} from './raw-lease.mjs';
const branded=new WeakSet();export const isG2Reservoir=p=>branded.has(p);
const assert=(x,m)=>{if(!x)throw Error(m)},HEX=/^[a-f0-9]{64}$/,I=Number.isSafeInteger;
export async function openLabProvider(factory,snapshot,{signal,timeout=30000,referenceJournal=null,onRawProgress,leaseMs,coldProof}={}){
 const opts={signal,timeout,referenceJournal},abort=()=>{if(signal?.aborted)throw Object.assign(Error('lab reservoir aborted'),{name:'AbortError'});};
 assert(snapshot&&I(snapshot.count)&&snapshot.count>0&&snapshot.count<=7200&&HEX.test(snapshot.root)&&collectingPending(snapshot.pending),'closed committed nonempty lab snapshot required');
 const expected={root:snapshot.root,oldRoot:structuredClone(snapshot.legacy.root),manifest:structuredClone(snapshot.manifest),rulers:structuredClone(snapshot.rulers),count:snapshot.count};
 abort();const cold=coldProof?consumeColdSnapshot(coldProof,snapshot,factory,referenceJournal):await readSnapshot(factory,opts),old=cold.legacy;abort();
 assert(equal(old.root,expected.oldRoot)&&collectingPending(cold.pending)&&equal(cold.manifest??null,expected.manifest)&&cold.root===expected.root&&cold.count===expected.count&&equal(cold.rulers,expected.rulers),'lab snapshot root or pending changed');
 if(cold.manifest)assert(equal(cold.manifest.legacy,old.root),'legacy anchor mismatch');
 const sources=[],pages=[],seen=new Set(),legacyByHash=new Map(),m=expected.manifest,rulers=expected.rulers;
 const lease=await createRawLease(factory,m,referenceJournal,{signal,timeout,onRawProgress,leaseMs});
 async function add(source,kind,pageSpans){
  const {sourceHash,domain,header,observations}=source;
  assert(HEX.test(sourceHash)&&!seen.has(sourceHash)&&I(header?.sampleRate)&&header.sampleRate>0&&I(header.frameCount)&&observations===Math.floor(header.frameCount/header.sampleRate)&&domain===measurementDefinition(header.sampleRate).comparisonDomain,'bad source identity or coverage');
  seen.add(sourceHash);const pair=rulers[domain];assert(pair&&['coarse','detail'].every(l=>Object.hasOwn(pair,l)),'missing frozen pair');
  const rulerHash=await digest(pair);if(kind==='long')assert(rulerHash===source.rulerHash,'long ruler hash');
  const spec={kind,sourceHash,domain,rulerHash,header:{sampleRate:header.sampleRate,frameCount:header.frameCount},observations};sources.push(spec);
  let next=0;for(const span of pageSpans){assert(span.startSecond===next&&next%30===0&&span.endSecond===Math.min(observations,next+30)&&span.endSecond>next,'exact page coverage');pages.push({kind,sourceHash,startSecond:next,endSecond:span.endSecond});next=span.endSecond;}
  assert(next===observations,'missing source coverage');return spec;
 }
 assert(equal(old.assets.map(a=>a.hash),old.root.assetOrder??[]),'verified legacy asset order');
 const oldCount=old.assets.reduce((n,a)=>n+a.analysis.fragments.length,0);assert(oldCount<=360,'old R10 capacity held');
 for(const a of old.assets){
  const {sampleRate,frameCount,fragments}=a.analysis,observations=fragments.length,domain=measurementDefinition(sampleRate).comparisonDomain;
  const spans=[];for(let p=0;p<observations;p+=30)spans.push({startSecond:p,endSecond:Math.min(p+30,observations)});
  const spec=await add({sourceHash:a.hash,domain,header:{sampleRate,frameCount},observations},'legacy',spans);
  assert(fragments.every((f,i)=>f.id===a.hash+':'+i*sampleRate+':'+(i+1)*sampleRate&&f.comparisonDomain===domain),'legacy exact ID/domain');
  // Keep existing bounded numeric legacy evidence; no raw Blob retained here.
  legacyByHash.set(a.hash,{spec,fragments});
 }
 for(const source of m?.sources??[])await add(source,'long',source.receipts.map(r=>r.detail));
 assert(sources.reduce((n,x)=>n+x.observations,0)===expected.count,'whole world observation count');
 const byPage=new Map(pages.map(p=>[p.sourceHash+':'+p.startSecond,p]));
 async function assertStrongPinned(){
  try{lease.assertActive();abort();const state=await inspectState(factory,opts);
  assert(collectingPending(state.pending)&&state.state===(m?'indexed':'empty')&&equal(state.manifest??null,m),'lab root or pending changed');
  if(!m)assert(equal(await readLegacyRoot(factory,opts),expected.oldRoot),'legacy root changed');
  await assertRawBindingsPinned(factory,m,opts);await lease.assertEpochs();abort();
  }catch(e){lease.invalidate();throw e;}
 }
 // No reference to old.assets or raw audio escapes the provider's creation;
 // closures retain only bounded legacy detail pages and root/meta.
 const publish=await expectedPublicationReceipts(m),longByHash=new Map((m?.sources??[]).map(s=>[s.sourceHash,s]));
 async function assertPinned(){try{lease.assertActive();abort();await assertHeaderPinned(factory,m,opts);abort();}catch(e){lease.invalidate();throw e;}}
 const descriptor={root:expected.root,rulers,sources,pages,legacy:expected.oldRoot,authority:'lab cold R10 verified evidence + G2 committed receipt chain; old core derived using frozen ruler'};
 await assertStrongPinned();
 const provider=Object.freeze({
  kind:'G2-verified-readonly-reservoir',root:expected.root,
  descriptor:()=>structuredClone(descriptor),assertPinned,assertStrongPinned,
  async assertAdoptionPinned(){try{await assertStrongPinned();if(m){const archive=await readArchivedLegacy(factory,m,opts);assert(equal(archive.root,expected.oldRoot),'legacy archive changed');}await assertPublicationChainPinned(factory,m,publish,opts);await lease.verifyForAdoption();await assertPublicationChainPinned(factory,m,publish,opts);await assertStrongPinned();return lease.status();}catch(e){lease.invalidate();throw e;}},
  leaseStatus:()=>lease.status(),close:()=>lease.invalidate(),
  async originalSpan(id,sourceHash,startFrame,endFrame){
   try{await assertStrongPinned();const source=longByHash.get(sourceHash);assert(source&&id===sourceHash+':'+startFrame+':'+endFrame&&Number.isSafeInteger(startFrame)&&startFrame>=0&&startFrame%source.header.sampleRate===0&&endFrame-startFrame===source.header.sampleRate&&endFrame<=source.header.frameCount,'selected complete D owner required');
    const receipt=source.receipts.find(r=>r.detail.startSecond===Math.floor(startFrame/source.header.sampleRate/30)*30),pair=await readPinnedPage(factory,m,source,receipt,publish.get(sourceHash),opts);assert(pair.detail.some(f=>f.id===id),'selected D owner missing');
    const blob=await lease.originalSpan(source,startFrame,endFrame);await assertStrongPinned();return blob;
   }catch(e){lease.invalidate();throw e;}
  },
  async readPage(p){
   try{const spec=byPage.get(p?.sourceHash+':'+p?.startSecond);assert(spec&&equal(p,spec),'foreign lab page');
   await assertPinned();let pair;
   if(spec.kind==='legacy'){
    const a=legacyByHash.get(spec.sourceHash),detail=a.fragments.slice(spec.startSecond,spec.endSecond);
    const core=await deriveCore({fragments:detail},a.spec,rulers);pair={core,detail:structuredClone(detail)};
   }else {const source=longByHash.get(spec.sourceHash),receipt=source?.receipts.find(r=>r.detail.startSecond===spec.startSecond);await lease.assertEpoch(source);pair=await readPinnedPage(factory,m,source,receipt,publish.get(spec.sourceHash),opts);await lease.assertEpoch(source);}
   assert(pair.core?.length===spec.endSecond-spec.startSecond&&pair.detail?.length===pair.core.length,'lab page coverage');
   // lab-store observedRow labels every verified full second explicitly.
   pair.detail=pair.detail.map(f=>({...f,scaleMs:1000}));
   await assertPinned();return pair;}catch(e){lease.invalidate();throw e;}
  }
 });branded.add(provider);return provider;
}
