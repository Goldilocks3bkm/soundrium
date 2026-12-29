// Logical payload accounting from exact manifest/registry receipts. This is
// not the physical quota or database size; the origin estimate is separate.
export function logicalStorageUsage(snapshot){
 const all=[...(snapshot.manifest?.sources??[]),...(snapshot.pending?.phase==='collecting'?[snapshot.pending]:[]),...(snapshot.quarantine??[])];
 const result={sourceCount:all.length,ordinaryRawBytes:0,referenceBytes:0,quarantineRawBytes:0,quarantineReferenceBytes:0,detailJsonBytes:0,corePackedBytes:0,legacyArchiveJsonBytes:snapshot.manifest?snapshot.legacy.archiveJsonBytes??0:0,legacyOriginalReferenceBytes:(snapshot.legacy?.assets??[]).reduce((n,a)=>n+(a.size??a.file?.size??0),0)};
 for(const x of all){
  if(!Number.isSafeInteger(x.sourceBytes)||x.sourceBytes<0)throw Error('原音台帳の容量値が不正です。');
  const ref=!!(x.rawRef||x.legacyRef);
  if(ref){result.referenceBytes+=x.sourceBytes;if(x.phase==='quarantined')result.quarantineReferenceBytes+=x.sourceBytes;}
  else{result.ordinaryRawBytes+=x.sourceBytes;if(x.phase==='quarantined')result.quarantineRawBytes+=x.sourceBytes;}
  for(const p of x.receipts??[]){const d=p.detail?.length,c=p.core?.length;if(!Number.isSafeInteger(d)||d<0||!Number.isSafeInteger(c)||c<0)throw Error('観測台帳の容量値が不正です。');result.detailJsonBytes+=d;result.corePackedBytes+=c;}
 }
 return {...result,logicalPayloadBytes:result.ordinaryRawBytes+result.detailJsonBytes+result.corePackedBytes+result.legacyArchiveJsonBytes,meaning:'manifest-receipted-logical-payload-only'};
}
