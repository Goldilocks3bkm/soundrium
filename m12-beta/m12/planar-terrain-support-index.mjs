// Render-only conservative spatial index for the planar garden projection.
// Exact owner order and kernel remain unchanged from full scans.
export function createPlanarTerrainSupportIndex(owners,{radius=34,cellSize=8,enabled=true}={}){
 const cells=new Map(),key=(x,z)=>x+','+z,at=x=>Math.floor(x/cellSize);
 let memberships=0,checks=0,samples=0;
 if(enabled)for(const o of owners){const x=o.node.position[0],z=o.node.position[2],r=radius*Math.tan(o.macro?.maxAngular??o.angular)+1e-9;
  for(let i=at(x-r);i<=at(x+r);i++)for(let j=at(z-r);j<=at(z+r);j++){const k=key(i,j),v=cells.get(k)??[];v.push(o);cells.set(k,v);memberships++;}
 }
 return {candidates(x,z){const a=enabled?(cells.get(key(at(x),at(z)))??[]):owners;samples++;checks+=a.length;return a;},stats:()=>({active:enabled,owners:owners.length,cells:cells.size,memberships,samples,checks,fullScanChecks:samples*owners.length})};
}
