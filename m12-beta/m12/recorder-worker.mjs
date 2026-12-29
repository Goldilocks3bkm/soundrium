// Private M12 recorder: lightweight history read separated from world proof.
import {holdMessage} from '../m11-live-v4/hold-message.mjs';
import {trialCapacity} from '../m11-live-v4/committed-delta.mjs';
import {createLiveActions} from '../m11-live-v4/live-actions.mjs';
import {readRecordingHistory} from './recording-history.mjs';
const base=createLiveActions({factory:self.indexedDB,keyRange:self.IDBKeyRange,locks:self.navigator?.locks});
const api={...base,scan:()=>readRecordingHistory(self.indexedDB,self.IDBKeyRange)};let current=null;
self.onmessage=async({data:m})=>{if(m?.cmd==='cancel'){current?.abort();return;}
 const id=m?.id;if(!Number.isSafeInteger(id)||!Object.hasOwn(api,m?.cmd)){self.postMessage({id,ok:false,error:'未知の操作'});return;}
 if(current){self.postMessage({id,ok:false,error:'前の処理を待ってください。'});return;}
 const ac=new AbortController();current=ac;const opts={displayCapacity:trialCapacity(m.trialMobile===true),signal:ac.signal,onProgress:data=>self.postMessage({id,progress:data})};
 try{const args=m.args??{},noArgs=['snapshot','scan','resume','nextRecoveryPart','finishRecoveryExport','cancelRecoveryExport'].includes(m.cmd),r=await (noArgs?api[m.cmd](opts):api[m.cmd](args,opts));self.postMessage({id,ok:true,result:r});}
 catch(e){self.postMessage({id,ok:false,error:holdMessage(e),code:e?.code??e?.name??'Error'});}finally{current=null;}
};
