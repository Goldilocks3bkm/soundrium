// Detached exact preparation of static contours and source recipes; no Worker
// startup, no copying/resampling terrain, no source/renderer/store mutation.
import {buildLandformsPlanSteps} from './landforms-weave.mjs';
import {abortPreparation,runStagedPreparation} from './m10-staged-preparation.mjs';
function current(signal,isCurrent){abortPreparation(signal);if(!isCurrent()){const e=Error('地形装飾の準備世代が変わりました。');e.name='AbortError';throw e;}}
export async function prepareCooperativeLandformsCandidate(world,terrain,style,sphereMode,view,{signal,isCurrent=()=>true,onStage=()=>{},yieldFrame,yieldTask,now=()=>performance.now(),budgetMs=4}={}){
 current(signal,isCurrent);
 const data=terrain?.userData,surface=data?.supportedGroundMesh,geo=surface?.geometry,p=geo?.attributes?.position,index=geo?.index;
 if(data?.mosaicVersion!=='soundrium.terrain-mosaic.v1'||!p||!index||typeof data.materialAt!=='function')return null;
 const pv=p.version,iv=index.version,match=()=>terrain.userData===data&&data.supportedGroundMesh===surface&&surface.geometry===geo&&geo.attributes.position===p&&geo.index===index&&p.version===pv&&index.version===iv;
 if(!Number.isFinite(budgetMs)||budgetMs<=0||budgetMs>4)throw RangeError('invalid landforms preparation budget');
 const isSame=()=>isCurrent()&&match();
 const plan=await runStagedPreparation(buildLandformsPlanSteps(world,terrain,style,sphereMode,{cooperative:true,budgetMs,now}),{signal,isCurrent:isSame,onStage,yieldFrame,yieldTask,cooperativeBudgetMs:budgetMs,now});
 current(signal,isSame);let taken=false;
 return {take(w,t,s,m,v){if(taken||signal?.aborted||w!==world||t!==terrain||s!==style||m!==sphereMode||v!==view||!match())return null;taken=true;return plan;}};
}
