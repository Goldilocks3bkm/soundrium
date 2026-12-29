// Read-only bridge to the established v1 Soundrium project. Opening a missing
// or incompatible database is ABORTED, never upgraded or initialized.
const DB='soundrium-local-project-v1',VERSION=1,sha=/^[a-f0-9]{64}$/;
const need=(v,m)=>{if(!v)throw Error(m);};
async function openExisting(factory,timeout=15000){
 need(factory?.open,'従来の保存領域を利用できません。');
 if(typeof factory.databases==='function'){
  let list;try{list=await factory.databases();}catch{}
  if(Array.isArray(list)&&!list.some(x=>x.name===DB&&x.version===VERSION))return null;
 }
 return new Promise((resolve,reject)=>{
  let req,done=false,missing=false;const timer=setTimeout(()=>finish(Error('従来の世界の応答がありません。')),timeout);
  function finish(e,db){if(done){db?.close?.();return;}done=true;clearTimeout(timer);e?reject(e):resolve(db);}
  try{req=factory.open(DB,VERSION);}catch(e){finish(e);return;}
  req.onupgradeneeded=()=>{missing=true;try{req.transaction.abort();}catch{}};
  req.onblocked=()=>finish(Error('従来の世界が他の画面で使用中です。'));
  req.onerror=()=>missing?finish(null,null):finish(req.error??Error('従来の世界が開けません。'));
  req.onsuccess=()=>{const db=req.result;if(missing||db.version!==VERSION){db.close();finish(Error('従来の世界の保存形式が異なります。'));return;}db.onversionchange=()=>db.close();finish(null,db);};
 });
}
async function read(factory,{full=false,timeout=15000}={}){
 const db=await openExisting(factory,timeout);if(!db)return null;
 try{
  need(['assets','meta'].every(n=>Array.from(db.objectStoreNames).includes(n)),'従来の世界の台帳が不完全です。');
  return await new Promise((resolve,reject)=>{
   let tx,done=false,meta,rows,err;const timer=setTimeout(()=>{finish(Error('従来の世界の読み取りが未確認です。'));try{tx?.abort();}catch{}},timeout);
   function finish(e,v){if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(v);}
   try{
    tx=db.transaction(['assets','meta'],'readonly');
    const a=tx.objectStore('assets'),m=tx.objectStore('meta'),mr=m.get('project'),ar=full?a.getAll():a.getAllKeys();
    mr.onsuccess=()=>{meta=mr.result};ar.onsuccess=()=>{rows=ar.result;};
    mr.onerror=()=>{err=mr.error};ar.onerror=()=>{err=ar.error};
    tx.onerror=()=>{err??=tx.error??Error('従来の台帳の読み取り失敗');};tx.onabort=()=>finish(err??tx.error??Error('従来の台帳の読み取り中断'));
    tx.oncomplete=()=>{try{
     need(!err&&Array.isArray(rows),'従来の録音が読み取れません。');
     if(meta===undefined){need(rows.length===0,'従来の原音が台帳と一致しません。');finish(null,null);return;}
     need(Number.isSafeInteger(meta.revision)&&meta.revision>0&&Array.isArray(meta.assetOrder)&&meta.assetOrder.every(x=>sha.test(x)),'従来の台帳の版が不明です。');
     const keys=rows.map(r=>full?r?.hash:r);need(new Set(keys).size===keys.length&&new Set(meta.assetOrder).size===meta.assetOrder.length&&keys.length===meta.assetOrder.length&&meta.assetOrder.every(x=>keys.includes(x)),'従来の録音と台帳が一致しません。');
     const revision={revision:meta.revision,assetOrder:[...meta.assetOrder]};if(!full){finish(null,revision);return;}
     const map=new Map(rows.map(r=>[r.hash,r]));
     finish(null,{meta:revision,assets:meta.assetOrder.map(hash=>{const a=map.get(hash);return {hash,name:a.name,file:a.file};})});
    }catch(e){finish(e);}};
   }catch(e){finish(e);}
  });
 }finally{db.close();}
}
export const readLegacyCopySnapshot=(factory,opts={})=>read(factory,{...opts,full:true});
export const readLegacyCopyRevision=(factory,opts={})=>read(factory,{...opts,full:false});
