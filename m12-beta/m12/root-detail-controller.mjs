// Optional old detailed D art for the original app's look. A dedicated
// read-only worker is disposable; cancel never touches the corpus writer.
// Auto detail is an editorial resource budget, not an observation ceiling.
export function createRootDetailController({makeWorker=()=>new Worker(new URL('./corpus-worker.mjs',import.meta.url),{type:'module'}),install=()=>{},onChange=()=>{},eligible=()=>true,delay=300,maxAutoOwners=360}={}){
 let preferred=true,timer=null,worker=null,generation=0,requestKey=null,completedKey=null,disposed=false,last=null,status='idle';
 const notify=()=>{try{onChange({preferred,status,requestKey,completedKey});}catch{}};
 function stop(){generation++;clearTimeout(timer);timer=null;if(worker){worker.terminate();worker=null;}requestKey=null;}
 function valid(p){return preferred&&!disposed&&eligible()&&p?.packet&&!p.packet.provisional&&p.scale===1&&p.owners<=maxAutoOwners&&p.meshState==='ready'&&p.packet.layers.some(l=>l.scaleSeconds===1&&l.kind==='D');}
 function offer(p){
  last=p;if(!valid(p)){stop();status='not-eligible';notify();return;}
  const key=p.packet.revisionHash;if(completedKey===key||requestKey===key)return;
  stop();requestKey=key;status='waiting';const stamp=generation;notify();
  timer=setTimeout(()=>{
   timer=null;if(stamp!==generation||!valid(last)||last.packet.revisionHash!==key)return;
   let w;try{w=makeWorker();}catch(e){requestKey=null;status='unavailable';notify();return;}worker=w;status='preparing';notify();
   w.onmessage=({data:m})=>{
    if(stamp!==generation||worker!==w||m?.id!==1||m.kind==='progress')return;
    w.terminate();worker=null;requestKey=null;
    if(m.kind!=='legacy-art'||m.revisionHash!==key||m.art?.revisionHash!==key||!valid(last)||last.packet.revisionHash!==key){status='unavailable';notify();return;}
    completedKey=key;status='ready';try{install(m.art,key);}catch{status='unavailable';}notify();
   };
   w.onerror=()=>{if(worker!==w)return;w.terminate();worker=null;requestKey=null;status='unavailable';notify();};
   try{w.postMessage({id:1,kind:'legacy-art',revisionHash:key});}catch{w.terminate();worker=null;requestKey=null;status='unavailable';notify();}
  },delay);
 }
 function cancel(){stop();status='held';notify();}
 function setPreferred(value){preferred=!!value;if(!preferred){stop();completedKey=null;status='light';install(null,null);notify();}else if(last)offer(last);}
 return {offer,cancel,setPreferred,snapshot:()=>({preferred,status,requestKey,completedKey}),dispose(){disposed=true;stop();notify();}};
}
