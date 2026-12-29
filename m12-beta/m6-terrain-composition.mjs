// M6 W3: recorded support/individual peak inputs, no new observer or distance.
// The production comparison candidate is fixed at B=.7 before field tests.
// B=0,.35,.7,1.5 / LSE(tau=1, cap=.7) / gLambda(lambda=1,2) are comparison-only.
export const TERRAIN_COMPOSITION_VERSION='soundrium.terrain-composition.v0';
export const TERRAIN_COMPOSITION_RULES=Object.freeze({kind:'bounded',B:.7,tau:1,cap:.7,lambda:1});
const validNonNegative=x=>Number.isFinite(x)&&x>=0;

export function kernelContribution(w,p){
 if(!validNonNegative(w)||w>1||!validNonNegative(p))throw new TypeError('Invalid terrain kernel');
 const e=.95*w*(p+.35*Math.min(2,Math.log1p(w)));
 if(!Number.isFinite(e))throw new TypeError('Nonfinite terrain contribution');
 return e;
}

// This same pure function is called by the actual terrain raster. A lone
// contribution is exactly itself, irrespective of B; B=0 is the max limit.
export function boundedTerrainRise(max,total,B=TERRAIN_COMPOSITION_RULES.B){
 if(!validNonNegative(max)||!validNonNegative(total)||total<max||!validNonNegative(B))throw new TypeError('Invalid terrain sum');
 if(B===0||total===max)return max;
 return max-B*Math.expm1(-(total-max)/B);
}
function gLambda(e,lambda){return -e*Math.expm1(-e/lambda)}

/** Same e_i values across all candidates. Sort before arithmetic so input
 * order cannot affect floating point summation. Ignore zero-contribution
 * rows: an unsupported/zero row must not raise an LSE surface. For gLambda,
 * attenuate each *non-max* contribution independently then apply the same
 * bounded sum to its auxiliary mass; the max itself is never attenuated.
 * The formula and parameters must be frozen before comparing field samples.
 */
export function composeTerrainRise(contributions,{kind='bounded',B=.7,tau=1,cap=.7,lambda=1}={}){
 if(!['bounded','lse','gLambda'].includes(kind)||!validNonNegative(B)||!Number.isFinite(tau)||tau<=0||!validNonNegative(cap)||!Number.isFinite(lambda)||lambda<=0)throw new TypeError('Invalid terrain composition candidate');
 if(!(Array.isArray(contributions)||ArrayBuffer.isView(contributions)))throw new TypeError('Invalid terrain contribution array');
 const terms=Array.from(contributions);
 if(terms.some(x=>!validNonNegative(x)))throw new TypeError('Invalid terrain contribution');
 const sorted=terms.filter(x=>x>0).sort((a,b)=>a-b);
 if(!sorted.length)return 0;
 const max=sorted.at(-1),rest=sorted.slice(0,-1);
 if(!rest.length)return max;
 if(kind==='lse'){
  const others=rest.reduce((s,e)=>s+Math.exp((e-max)/tau),0);
  return max+Math.min(cap,tau*Math.log1p(others));
 }
 if(kind==='gLambda')return boundedTerrainRise(max,max+rest.reduce((s,e)=>s+gLambda(e,lambda),0),B);
 return boundedTerrainRise(max,sorted.reduce((s,e)=>s+e,0),B);
}
