// Low-frequency, cancellable, read-only live scene preview worker.
// The capture gateway remains the exclusive raw writer.
import {existingResolver} from '../m11-live-v4/live-service.mjs';
import {createSourceCorpus} from './source-corpus-store.mjs';
import {previewObservedWorld} from './provisional-world.mjs';
import {createProvisionalCache} from './provisional-cache.mjs';
let active=null,cache=null,scope=null;
self.onmessage=async({data:m})=>{
 if(m?.kind==='cancel'){if(active?.id===m.id)active.controller.abort();return;}
 if(m?.kind==='clear'){if(active)active.controller.abort();scope=null;cache=null;return;}
 if(m?.kind!=='preview'||!Number.isSafeInteger(m.id)){return;}
 if(active){self.postMessage({id:m.id,kind:'error',message:'前の暫定解析を停止中です。'});return;}
 const controller=new AbortController(),id=m.id;active={id,controller};let ro,api;
 try{
  const key=JSON.stringify([m.sessionId,m.epoch,m.cacheBudget]);
  if(key!==scope){cache=createProvisionalCache({maxBytes:m.cacheBudget});scope=key;}
  const use=cache;ro=await existingResolver(self.indexedDB,self.IDBKeyRange);if(!ro)throw Error('録音台帳の保存確認を待ちます。');api=createSourceCorpus({factory:self.indexedDB,referenceJournal:ro});
  const result=await previewObservedWorld({api,journal:ro,sessionId:m.sessionId,epoch:m.epoch,budgets:m.budgets,signal:controller.signal,cache:use,onProgress:p=>self.postMessage({id,kind:'progress',progress:p})});
  if(controller.signal.aborted)throw Error('preview cancelled');
  self.postMessage({id,kind:'result',result});
 }catch(e){self.postMessage({id,kind:controller.signal.aborted?'cancelled':'error',message:controller.signal.aborted?'録音優先で暫定解析を一時停止しました。':String(e.message??e)});}
 finally{try{await api?.close()}catch{}try{await ro?.close()}catch{}if(active?.id===id)active=null;}
};
