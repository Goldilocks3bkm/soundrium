// M12 planning only. Does not claim measurement, graph completion, or admission.
// Dynamic *execution* budget, not a limit on source length/count, and no subset.
export const VERSION='soundrium.world-resolution-plan.v1';
const check=(v,m)=>{if(!v)throw new RangeError(m)};
const int=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>int(n)&&n>0;
const pair=n=>n*(n-1n)/2n;
const out=n=>n<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n):n.toString();
function budgetValue(x,name){if(x===null||x===undefined)return null;check((typeof x==='bigint'&&x>=0n)||int(x),`invalid ${name}`);return BigInt(x);}
function checkSources(sources){
 check(Array.isArray(sources),'sources required');const ids=new Set();
 for(const s of sources){check(typeof s.id==='string'&&s.id&&!ids.has(s.id)&&typeof s.domain==='string'&&s.domain&&positive(s.rate)&&int(s.frames)&&Array.isArray(s.knownSpans),'source version/span required');ids.add(s.id);let end=0;
 for(const x of s.knownSpans){check(int(x.start)&&int(x.end)&&x.start>=end&&x.end>x.start&&x.end<=s.frames,'overlapping or out-of-range source span');end=x.end;}}
}
// Canonical scale boundaries are aligned to the source frame clock. Fringes
// use smaller *supported* scales only. Sub-second and gaps remain explicit.
function profileCoverage(s,scales,profile,bytesByScale){
 const active=scales.filter(n=>n<=profile).sort((a,b)=>b-a), spans=[],totals=new Map();let covered=0n;
 for(const range of s.knownSpans){let t=Math.ceil(range.start/s.rate),end=Math.floor(range.end/s.rate);if(t>=end)continue;const runs=[];
  function add(scale,from,to){if(to<=from)return;const count=(to-from)/scale;check(int(count),'coverage alignment');runs.push({scale,startFrame:from*s.rate,endFrame:to*s.rate,windows:count});totals.set(scale,(totals.get(scale)??0n)+BigInt(count));covered+=BigInt(to-from)*BigInt(s.rate);}
  // At each scale, process prefix to first grid alignment then all complete
  // windows, then fringe. Small-scale recursion depth <= supported scales.
  function partition(from,to,i){if(to<=from)return;check(i<active.length,'missing complete-second scale');const k=active[i],a=Math.min(to,Math.ceil(from/k)*k),b=Math.floor(to/k)*k;
   if(a>=b){if(k===1)add(1,from,to);else partition(from,to,i+1);return;}
   partition(from,a,i+1);add(k,a,b);partition(b,to,i+1);
  }
  partition(t,end,0);spans.push(...runs);
 }
 const known=s.knownSpans.reduce((n,x)=>n+BigInt(x.end-x.start),0n);
 const rows=[...totals.values()].reduce((n,x)=>n+x,0n),bytes=[...totals].reduce((n,[k,v])=>n+BigInt(bytesByScale[k])*v,0n);
 return {sourceId:s.id,domain:s.domain,rate:s.rate,sourceFrames:s.frames,knownSpans:s.knownSpans.map(x=>({start:x.start,end:x.end})),scaleRuns:spans,knownFrames:out(known),plannedFrames:out(covered),knownFringeFrames:out(known-covered),unobservedFrames:out(BigInt(s.frames)-known),unknownTail:s.unknownTail===true,rows,bytes,totals};
}
export function planWorldResolution({sources,verifiedScales=[1],budgets={},bytesByScale={1:1024,5:1024,30:1024}}){
 checkSources(sources);check(Array.isArray(verifiedScales)&&verifiedScales.length>0&&verifiedScales[0]===1&&verifiedScales.every((k,i)=>positive(k)&&(i===0||k%verifiedScales[i-1]===0)),'ordered measured scale profiles required');
 for(const k of verifiedScales)check(positive(bytesByScale[k]),'per-profile resident byte estimate required');
 const rowBudget=budgetValue(budgets.rows,'row budget'),pairBudget=budgetValue(budgets.pairs,'pair budget'),byteBudget=budgetValue(budgets.bytes,'byte budget');
 check(rowBudget!==null||pairBudget!==null||byteBudget!==null,'at least one execution budget needed');
 const candidates=[];let chosen=null;
 for(const scale of verifiedScales){let rows=0n,bytes=0n,pairs=0n;const perDomainScale=new Map();const plan=sources.map(s=>profileCoverage(s,verifiedScales,scale,bytesByScale));
  for(const p of plan){rows+=p.rows;bytes+=p.bytes;for(const [k,v] of p.totals){const key=JSON.stringify([p.domain,k]);perDomainScale.set(key,(perDomainScale.get(key)??0n)+v);}}
  for(const n of perDomainScale.values())pairs+=pair(n); // candidate upper bound; eligibility exclusions reduce actual comparisons
  const reasons=[];if(rowBudget!==null&&rows>rowBudget)reasons.push('resident-rows');if(pairBudget!==null&&pairs>pairBudget)reasons.push('pair-work');if(byteBudget!==null&&bytes>byteBudget)reasons.push('resident-bytes');
  const c={scale,rows:out(rows),estimateBytes:out(bytes),pairUpperBound:out(pairs),fits:!reasons.length,reasons,comparisons:[...perDomainScale].map(([key,count])=>{const [domain,scale]=JSON.parse(key);return {domain,scale,rows:out(count),pairUpperBound:out(pair(count))};})};candidates.push(c);
  if(!chosen&&c.fits)chosen={...c,sources:plan.map(({rows,bytes,totals,...p})=>({...p,rows:out(rows)}))};
 }
 // Never hide a source to meet a budget. Last profile is an execution queue
 // if no active profile fits; even an all-short corpus is fully represented.
 if(!chosen){const scale=verifiedScales.at(-1);chosen={...candidates.at(-1),sources:sources.map(s=>{const {rows,bytes,totals,...p}=profileCoverage(s,verifiedScales,scale,bytesByScale);return {...p,rows:out(rows)};})};}
 return {version:VERSION,state:chosen.fits?'planned':'paged-computation-needed',measurementComplete:false,admission:false,chosen,candidates,sourceCount:sources.length,sourcePolicy:'all sources, no truncation',renderPolicy:'separate budget; no observation change',scalePolicy:'independent same-scale comparison domains; fringes remain explicitly smaller or unknown'};
}
