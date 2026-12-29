// sil.v0: presentation topology, not classification/recovered sound source.
// The score is determined by one supported one-second Shape observation.
export const SILHOUETTE_VERSION='soundrium.silhouette.v0';
export const SILHOUETTE_KINDS=Object.freeze(['radial','branch','layer','shell']);
export const SILHOUETTE_LABELS=Object.freeze({radial:'放射の結晶',branch:'枝の樹',layer:'層の岩棚',shell:'殻の環'});
export const SILHOUETTE_RULES=Object.freeze({threshold:.5,spreadNorm:.2887,branchNorm:3,dipNorm:.5,marginReport:.05});
const sum=a=>a.reduce((s,v)=>s+v,0),clamp=x=>Math.max(0,Math.min(1,x));
const finite=Number.isFinite;
const no=reason=>({version:SILHOUETTE_VERSION,kind:null,scores:null,margin:null,reason});
export function shapeForSilhouette(node){
 if(!node||node.valid===false||node.notComparable||node.visualUnsupported)return {shape:null,reason:'observation-not-comparable'};
 const sh=node.observers?.shape;
 if(sh==null)return {shape:null,reason:'shape-unmeasured'};
 const a=Array.isArray(sh.relativeRms)||ArrayBuffer.isView(sh.relativeRms)?Array.from(sh.relativeRms):null;
 if(!a||a.length!==20||a.some(v=>!finite(v)||v<0||v>1)||Math.abs(Math.max(...a)-1)>1e-5)return {shape:null,reason:'shape-invalid'};
 if(!finite(node.start)||!finite(node.end)||Math.abs(node.end-node.start-1)>1e-6||(!node.numericOnly&&(sh.supportSeconds!==1||sh.windowCount!==20||sh.windowSeconds!==.05)))return {shape:null,reason:'shape-support-unavailable'};
 // Numeric-only demonstrations can recompute summary fields from their
 // explicitly hypothetical envelope. Measured rows must agree with the
 // saved Shape summary; malformed records never gain a new classification.
 const c=clamp(1-sum(a)/20),pp=a.map(v=>v*v),m=sum(pp);
 const center=sum(pp.map((v,i)=>v*(i+.5)/20))/m,s=Math.sqrt(sum(pp.map((v,i)=>v*((i+.5)/20-center)**2))/m);
 if(!node.numericOnly&&(!finite(sh.contrast)||!finite(sh.temporalSpread)||
    Math.abs(c-sh.contrast)>1e-5||Math.abs(s-sh.temporalSpread)>1e-5))return {shape:null,reason:'shape-summary-inconsistent'};
 return {shape:{relativeRms:a,contrast:c,temporalSpread:s},reason:null};
}
/** Exact v0 arithmetic. threshold argument is exposed solely for the
 * prespecified ±.02 sensitivity report; the actual compiler always uses .5.
 */
export function silhouetteScores(shape,threshold=SILHOUETTE_RULES.threshold){
 const {relativeRms:a,contrast:c,temporalSpread:s}=shape;
 if(!Array.isArray(a)||a.length!==20||a.some(v=>!finite(v)||v<0||v>1)||Math.abs(Math.max(...a)-1)>1e-5||
    !finite(c)||c<0||c>1||!finite(s)||s<0||s>.5||!finite(threshold)||threshold<0||threshold>1)throw new TypeError('Invalid silhouette observation');
 let np=0,sus=0,prior=false;
 for(const v of a){const up=v>=threshold;if(up&&!prior)np++;if(up)sus++;prior=up;}
 sus/=a.length;
 const dip=Math.max(0,Math.min(sum(a.slice(0,5))/5,sum(a.slice(15))/5)-sum(a.slice(5,15))/10);
 const sn=Math.min(1,s/SILHOUETTE_RULES.spreadNorm);
 const scores={radial:np===1?c*(1-sn):0,branch:clamp((np-1)/SILHOUETTE_RULES.branchNorm)*(1-.5*sus),layer:sus*(1-c),shell:clamp(dip/SILHOUETTE_RULES.dipNorm)};
 // Immutable rule-order tiebreaker. No ID/time/material/context is read.
 const ranked=SILHOUETTE_KINDS.slice().sort((a,b)=>scores[b]-scores[a]||SILHOUETTE_KINDS.indexOf(a)-SILHOUETTE_KINDS.indexOf(b));
 return {kind:ranked[0],scores,margin:scores[ranked[0]]-scores[ranked[1]]};
}
export function silhouetteFor(node){
 if(node?.zone==='sky')return no('sky-deferred-w8');
 if(node?.zone!=='ground'&&node?.zone!=='horizon')return no('unsupported-zone');
 const {shape,reason}=shapeForSilhouette(node);
 if(!shape)return no(reason);
 return {version:SILHOUETTE_VERSION,...silhouetteScores(shape),reason:null};
}
