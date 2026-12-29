// Conservative Cartesian cell index for positive spherical terrain supports.
// Exact support kernels still decide inclusion; order of accumulation stays
// the original stable ground owner order. No approximation or geometry change.
const C=(v,a,b)=>Math.max(a,Math.min(b,v)),F=Number.isFinite;
export function createTerrainSupportIndex(owners,{cells=8,enabled=true}={}){
 if(!Array.isArray(owners)||!Number.isInteger(cells)||cells<2||cells>24)throw Error('terrain index parameters');
 const N=cells,cell=v=>C(Math.floor((v+1)*N/2),0,N-1),key=(x,y,z)=>(x*N+y)*N+z,grid=new Map();
 let memberships=0,samples=0,checks=0;
 const active=enabled&&owners.length>=24;
 if(active)for(const o of owners){
  const v=o.frame.radial,a=o.macro?.maxAngular??o.angular;
  if(!v?.length||!v.every(F)||!F(a)||a<0||a>Math.PI)throw Error('terrain angular support');
  // Unit-vector chord implies EVERY coordinate differs by at most this.
  // Pad floating normalization/rounding at tangencies and bin boundaries.
  const r=2*Math.sin(a/2)+1e-9,lo=v.map(x=>cell(x-r)),hi=v.map(x=>cell(x+r));
  for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++){
   const k=key(x,y,z),list=grid.get(k)??[];list.push(o);grid.set(k,list);memberships++;
  }
 }
 const empty=[];
 return {candidates(v){const a=active?grid.get(key(cell(v[0]),cell(v[1]),cell(v[2])))??empty:owners;samples++;checks+=a.length;return a;},stats:()=>({active,owners:owners.length,cells:active?grid.size:0,memberships,samples,checks,fullScanChecks:samples*owners.length})};
}
