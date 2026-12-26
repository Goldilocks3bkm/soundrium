// Pure validation/append of existing source interval IDs. Does not read, play,
// create or alter audio, and does not mutate input score/asset/observations.
export const MAX_SCORE=720;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8;
const validHash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const fail=(message,code='invalid-macro')=>{throw Object.assign(new Error(message),{code})};
const macroId=(source,domain,scale,a,b)=>source+":macro-block:"+scale+"s:"+a+":"+b+":"+encodeURIComponent(domain)+":observed";
// 'asset' must come from the verified project asset registry (whose original
// bytes already passed SHA-256 checks). This synchronous process validates
// identity bindings, not the cryptographic digest of file bytes a second time.
export function appendMacroToScore(score,macro,asset,{maxScore=MAX_SCORE}={}){
 if(!Array.isArray(score)||!score.every(id=>typeof id==='string'&&id.length>0)||!int(maxScore)||maxScore>MAX_SCORE)fail('譜面の形式が不正です。');
 const s=macro?.support,scale=macro?.scaleSeconds,hash=macro?.sourceHash,rate=s?.sourceRate,start=macro?.startFrame,end=macro?.endFrame;
 if(![5,30].includes(scale)||macro?.numericOnly!==false||s?.numericOnly!==false||!validHash(hash)||!int(rate)||rate<1||
   !int(start)||!int(end)||!int(scale*rate)||start%(scale*rate)!==0||end-start!==scale*rate||
   !close(macro.start,start/rate)||!close(macro.end,end/rate)||
   s.sourceHash!==hash||s.scaleSeconds!==scale||s.startFrame!==start||s.endFrame!==end||
   s.sourceMetadataMismatch!==false||typeof s.domain!=='string'||!s.domain||
   macro.id!==macroId(hash,s.domain,scale,start,end)||
   !Array.isArray(s.memberIds)||s.memberIds.length!==scale||new Set(s.memberIds).size!==scale)
   fail('完全な実録音の5秒・30秒窓を選んでください。');
 if(score.length+scale>maxScore)fail('譜面の上限を超えるため追加できません。','score-limit');
 const a=asset?.analysis,blob=asset?.file,l=a?.layout;
 if(!asset||asset.hash!==hash||a?.hash!==hash||a.sampleRate!==rate||!int(a.frameCount)||end>a.frameCount||
   !Array.isArray(a.fragments)||!blob||typeof blob.slice!=='function'||!int(blob.size)||!l||
   !int(l.blockAlign)||l.blockAlign<1||!int(l.dataOffset)||!int(l.fmtOffset)||!int(l.fmtLength)||l.fmtLength<16||
   l.dataOffset<20||l.fmtOffset<20||!(int(l.dataOffset+a.frameCount*l.blockAlign))||
   l.dataOffset+a.frameCount*l.blockAlign>blob.size||l.fmtOffset+l.fmtLength>blob.size||
   (l.fmtOffset<l.dataOffset+a.frameCount*l.blockAlign&&l.dataOffset<l.fmtOffset+l.fmtLength)
   ||(a.sourceByteLength!==undefined&&a.sourceByteLength!==blob.size)
   ||(a.manifest?.sourceRate!==undefined&&a.manifest.sourceRate!==rate)
   ||(a.manifest?.comparisonDomain!==undefined&&a.manifest.comparisonDomain!==s.domain))
   fail('元録音のSHA・保存範囲を確認できません。','source-unavailable');
 const byId=new Map(),duplicates=new Set();
 for(const f of a.fragments){if(!f||typeof f.id!=='string')continue;if(byId.has(f.id))duplicates.add(f.id);else byId.set(f.id,f);}
 const ids=[];
 for(let i=0;i<scale;i++){
  const x=start+i*rate,y=x+rate,id=hash+':'+x+':'+y,f=byId.get(id);
  if(s.memberIds[i]!==id||!f||duplicates.has(id)||f.numericOnly===true||f.shortOnly===true||
    (f.sourceHash!==undefined&&f.sourceHash!==hash)||f.startFrame!==x||f.endFrame!==y||
    !close(f.start,x/rate)||!close(f.end,y/rate)||f.comparisonDomain!==s.domain||
    (i>0&&f.gapBefore)||(i<scale-1&&f.gapAfter))
   fail('録音の連続した1秒区間が揃っていません。','incomplete-support');
  ids.push(id);
 }
 // Silence or an undefined spectral observation is still an existing,
 // recorded one-second interval; do not substitute or drop it.
 return [...score,...ids];
}
