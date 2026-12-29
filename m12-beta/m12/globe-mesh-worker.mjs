// Presentation-only worker. Never reads or writes recording/observation data.
import {buildObservedGlobe} from './observed-scene-mesh.mjs';
self.onmessage=({data:{id,layer,mode,decorations,selected,decorationFilter,threads}})=>{
 try{
  const owners=layer.scene.nodes.filter(n=>n.form).length;
  const options=owners>550?{segments:40,rings:20,detail:'low'}:owners>180?{segments:48,rings:24,detail:'medium'}:{segments:64,rings:32,detail:'full'};
  self.postMessage({id,mesh:buildObservedGlobe(layer,{...options,mode:['inside','garden'].includes(mode)?mode:'outside',decorations:decorations===true,selected,decorationFilter,threads:threads===true})});
 }catch(e){self.postMessage({id,error:String(e.message??e)});}
};
