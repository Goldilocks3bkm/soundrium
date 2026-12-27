// One provisional numerical + art job; owner controls cancellation/stale-job
// gate. No transferable source data, store calls, or partial adopted output.
import {compileWorldBaseAndArt} from './m10-world-art.mjs';

export function executeWorldArtJob(input){
 return compileWorldBaseAndArt(input,{measure:true});
}

if(typeof self!=='undefined')self.onmessage=({data})=>{
 try{self.postMessage({result:executeWorldArtJob(data)});}
 catch(error){self.postMessage({error:error?.message??'World art compilation failed'});}
};
