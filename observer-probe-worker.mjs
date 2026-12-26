import {runObserverProbe} from './observer-probe.mjs';
self.onmessage=async ({data:d})=>{try{const result=await runObserverProbe(d.request,{onProgress:progress=>self.postMessage({id:d.id,progress})});self.postMessage({id:d.id,result});}
catch(e){self.postMessage({id:d.id,error:e.message||'観測失敗'});}};
