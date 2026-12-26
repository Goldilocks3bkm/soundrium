import {visualFamily} from './swirl-forms.mjs';
// Display-only record of a successful recording addition, not an acoustic measurement.
// IDs remain bound to source intervals. Do not compare between rule/lens/style changes.
export function recordGrowth(oldWorld,newWorld,newSourceHash,previous=null,now=0){
 const previousNodes=new Map((oldWorld?.nodes||[]).filter(n=>!n.numericOnly).map(n=>[n.id,n]));
 const added=[],changed=[],unsupported=[];
 for(const n of newWorld.nodes){
  if(n.sourceHash===newSourceHash){
   if(n.valid&&!n.notComparable)added.push(n.id);else unsupported.push(n.id);
   continue;
  }
  const p=previousNodes.get(n.id);
  if(!p||!p.valid||p.notComparable||!n.valid||n.notComparable)continue;
  const moved=Math.hypot(n.x-p.x,n.y-p.y,n.z-p.z)>0.01;
  if(moved||p.zone!==n.zone||visualFamily(p.recipe)!==visualFamily(n.recipe))changed.push(n.id);
 }
 const merge=(a,b)=>[...new Set([...(a||[]),...b])];
 const newAdded=merge(previous?.added,added);
 const allAdded=new Set(newAdded);
 return {added:newAdded,changed:merge(previous?.changed,changed).filter(id=>!allAdded.has(id)),unsupported:merge(previous?.unsupported,unsupported),sources:merge(previous?.sources,[newSourceHash]),created:now};
}
export function growthVisibility(record,world){
 const visible=new Set(world.nodes.filter(n=>n.valid&&!n.notComparable).map(n=>n.id));
 const ids=[...new Set([...(record?.added||[]),...(record?.changed||[])])];
 return {ids:ids.filter(id=>visible.has(id)),hidden:ids.filter(id=>!visible.has(id)),count:ids.length};
}
