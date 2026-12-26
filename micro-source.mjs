// Original-source microscope validation. No synthesis or missing sample repair.
import {buildMicroModel} from './micro-visual.mjs';
import {MULTISCALE_VERSION} from './multiscale-analysis.mjs';
import {makeExcerpt} from './score-player.mjs';
export function verifyMicroResult(asset,parent,result){
 const a=asset?.analysis,canonical=a?.fragments?.find(x=>x.id===parent?.id);
 if(!canonical||parent.sourceHash!==asset.hash||canonical.startFrame!==parent.startFrame||canonical.endFrame!==parent.endFrame||
    result?.version!==MULTISCALE_VERSION||result.hash!==asset.hash||result.manifest?.originalSha256!==asset.hash||result.sourceRate!==a.sampleRate||
    result.channels!==a.channels||result.frameCount!==a.frameCount||!result.manifest?.complete||result.manifest.wholeSource||
    result.manifest.requestedRangeFrames?.[0]!==canonical.startFrame||result.manifest.requestedRangeFrames?.[1]!==canonical.endFrame)throw Error('元録音または観測区間の整合性が確認できません。');
 const models=[50,250].map(scale=>buildMicroModel(result,parent.id,scale));
 if(models.some(m=>m.measuredCount!==m.rows.length))throw Error('短窓の未確定区間があります。結果は保存しません。');
 return models;
}
export function makeMicroExcerpt(asset,parent,result,childId){
 const models=verifyMicroResult(asset,parent,result),child=models.flatMap(m=>m.rows).find(r=>r.id===childId)?.observation;
 if(!child)throw Error('選んだ短窓の元録音区間がありません。');
 // Existing makeExcerpt checks the exact validated sample interval and RIFF
 // bounds. Supply the measured (not inferred) child as a transient ledger;
 // neither original source nor stored parent analysis is edited.
 const temporary={...asset,analysis:{...asset.analysis,fragments:[child]}};
 return makeExcerpt(temporary,child);
}
