// Explicit, read-only legacy-to-corpus source copying. Never import old
// analysis/coordinates as a new measurement, never mutate the old project.
// Caller owns the shared M12 storage lease for the whole transfer.
import {hashRawSource} from '../m11-live-v4/raw-reader.mjs';
import {checkAbort} from '../long-source-io.mjs';
const sha=/^[a-f0-9]{64}$/;
const need=(v,m)=>{if(!v)throw Error(m);};
const equal=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
function rowsOf(snapshot){
 const {meta,assets}=snapshot??{};
 need(Number.isSafeInteger(meta?.revision)&&meta.revision>0&&Array.isArray(meta.assetOrder)&&Array.isArray(assets),'従来の世界の台帳が確認できません。');
 need(equal(assets.map(a=>a?.hash),meta.assetOrder)&&new Set(meta.assetOrder).size===assets.length,'従来の原音と台帳が一致しません。');
 for(const a of assets)need(sha.test(a.hash)&&a.file instanceof Blob&&a.file.size>=12&&typeof a.name==='string'&&a.name.trim(),'従来の原音形式が不明です。');
 return assets;
}
function sameRevision(snapshot,r){return r?.revision===snapshot.meta.revision&&equal(r.assetOrder,snapshot.meta.assetOrder);}
export function planLegacySourceCopy(snapshot,catalog){
 const rows=rowsOf(snapshot),existing=new Map((catalog?.sources??[]).map(s=>[s.sourceHash,s]));
 const files=rows.map(a=>{const seen=existing.get(a.hash);if(seen)need(seen.sourceBytes===a.file.size,'同じ原音のサイズが一致しません。');return {sourceHash:a.hash,label:a.name,bytes:a.file.size,copyNeeded:!seen};});
 return {legacyRevision:snapshot.meta.revision,files,copyBytes:files.reduce((n,x)=>n+(x.copyNeeded?x.bytes:0),0),copyCount:files.filter(x=>x.copyNeeded).length,existingCount:files.filter(x=>!x.copyNeeded).length};
}
export async function copyLegacySources({snapshot,confirmed=false,expectedRevision,readLegacyRevision,corpus,signal,onProgress=()=>{}}){
 need(confirmed===true&&typeof readLegacyRevision==='function'&&corpus,'旧世界の原音を追加するには明示的な操作が必要です。');
 const rows=rowsOf(snapshot);need(expectedRevision===snapshot.meta.revision,'確認した従来世界の版が異なります。');
 const current=async()=>{checkAbort(signal);need(sameRevision(snapshot,await readLegacyRevision()),'従来の世界が変更されました。再確認してください。');checkAbort(signal);};
 const progress=(x)=>{try{onProgress(x);}catch{}};
 await current();
 // Verify ALL old source identities before any new archive write. No false
 // evidence if a loader supplied an invalid old file or mixed revision.
 for(let i=0;i<rows.length;i++){const a=rows[i];progress({stage:'verify',index:i+1,total:rows.length,sourceHash:a.hash});need(await hashRawSource(a.file,{signal})===a.hash,'従来の原音SHA-256が一致しません。');}
 await current();
 const copied=[],existing=[];
 try{
  for(let i=0;i<rows.length;i++){
   const a=rows[i];await current();const catalog=await corpus.catalog(),prior=catalog.sources.find(s=>s.sourceHash===a.hash);
   if(prior){const v=await corpus.verifyPreservedOriginal(a.hash,{signal});need(v.sourceHash===a.hash&&v.sourceBytes===a.file.size,'保存済み原音の照合ができません。');existing.push(a.hash);}
   else{
    const r=await corpus.registerRaw(a.file,{occurrenceId:'legacy-m11-'+a.hash,label:a.name.slice(0,512),signal,replayOccurrence:true});
    need(r.sourceHash===a.hash,'新しい台帳の原音SHA-256が一致しません。');copied.push(a.hash);
   }
   progress({stage:'archive',index:i+1,total:rows.length,copied:copied.length,existing:existing.length,sourceHash:a.hash});await current();
  }
  return {state:'complete',legacyRevision:expectedRevision,copied,existing,oldWorldChanged:false,numericWorldChanged:false};
 }catch(error){
  // Earlier transactions may already have succeeded. Never delete them as
  // rollback or falsely assert the failed operation did not commit.
  const e=Error('従来の世界は変更せずに保持します。追加済みの原音は新しい台帳で再照合してください：'+error.message,{cause:error});
  e.legacyCopy={state:'incomplete',legacyRevision:expectedRevision,copied,existing,needsReconcile:true};throw e;
 }
}
