// Numeric probability distributions only. No sound synthesized, loaded or stored.
function random(seed){let z=seed>>>0;return()=>{z=(1664525*z+1013904223)>>>0;return z/4294967296}}
export function makeDemo(){
 const r=random(1224),out=[];
 for(let i=0;i<32;i++){
  const g=i%6, center=[2.5,8,13,18,24,29][g]+(r()-.5)*3.0;
  const width=.8+4*r(),alt=(g*5+17)%32,spread=.1+.5*r();
  const d=Array.from({length:32},(_,k)=>.002+.025*r()+Math.exp(-.5*((k-center)/width)**2)+spread*Math.exp(-.5*((k-alt)/2.1)**2));
  const sum=d.reduce((a,b)=>a+b,0);const detail=d.map(v=>v/sum),coarse=Array.from({length:8},(_,k)=>detail.slice(k*4,k*4+4).reduce((a,b)=>a+b,0));
  // Purely hypothetical numeric series: not recorded or acoustically measured.
  const type=(i===21||i===31)?3:i%5,rel=Array.from({length:20},(_,k)=>type===0?.1+.9*Math.exp(-(((k-4)/2)**2)):type===1?.2+.8*Math.exp(-(((k-15)/3)**2)):type===2?.38+.62*(.5+.5*Math.sin(k*.9)):type===3?.76+.24*k/19:.88+.12*Math.cos(k*.24));
  const max=Math.max(...rel);const relativeRms=rel.map(v=>v/max),contrast=1-relativeRms.reduce((s,v)=>s+v,0)/20;
  const trajectory=Array.from({length:20},(_,k)=>({t:(k+.5)/20,centroid:Math.max(0,Math.min(1,center/31+(type===2?.13:.03)*Math.sin(k*.34+i))),tv:type===2?.19+.08*Math.sin(k*.5):.02+.01*Math.sin(k*.6),direction:(type===2?.12:.02)*Math.cos(k*.34+i)}));
  const dr=random(122400+i),hp=[.2+.7*dr(),.1+.65*dr(),.05+.5*dr()],hs=hp.reduce((a,b)=>a+b,0);
  const observers={shape:{relativeRms,contrast,temporalSpread:type<2?.12:.28,earlyLate:relativeRms.slice(10).reduce((a,b)=>a+b,0)/10-relativeRms.slice(0,10).reduce((a,b)=>a+b,0)/10},motion:{meanTV:type===2?.19:.024,trajectory},morphology:{H:hp[0]/hs,P:hp[1]/hs,R:hp[2]/hs}};
  out.push({observers,id:'numeric-'+i,start:i,end:i+1,rmsDb:-58+38*r(),valid:true,detail,coarse,comparisonDomain:'numeric-demo',numericOnly:true})
 }return out;
}
