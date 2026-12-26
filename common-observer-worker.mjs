import {observeCommon,VERSION} from './common-observer.mjs';
import {compareExplicitReobservation} from './common-receipt-store.mjs';
self.onmessage=async ({data:d})=>{
 try{
  const {blob,sourceHash,startTargetFrame,scaleMs,expectedMetadata,receipt}=d.request;
  let supplement=null;const onSupplement=x=>{supplement=x;};
  if(!expectedMetadata)throw Error('保存済み元WAVのヘッダ情報がありません。');
  if(receipt){
   if(receipt.sourceHash!==sourceHash||receipt.startTargetFrame!==startTargetFrame||receipt.scaleMs!==scaleMs)throw Error('証書と指定元区間が一致しません。');
   const checked=await compareExplicitReobservation(receipt,blob,expectedMetadata,{onSupplement});
   self.postMessage({id:d.id,version:VERSION,result:checked.observation,verificationStatus:checked.status,receiptId:receipt.id,supplement:checked.status==='matched-fresh-observation'?supplement:null});return;
  }
  const result=await observeCommon(blob,{sourceHash,startTargetFrame,scaleMs,expectedMetadata,conditionId:'source-only:'+sourceHash,onSupplement});
  self.postMessage({id:d.id,version:VERSION,result,supplement});
 }catch(e){self.postMessage({id:d.id,version:VERSION,error:e.message||'観測に失敗しました。'});}
};
