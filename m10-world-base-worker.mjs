// M10 G1.1 numerical worker. One request is a complete provisional compile.
// Owner controls lifetime/cancellation, rejects results from stale jobs, and
// adopts only after the existing save/commit guards. No transfers: source
// observation data on the caller remains live until commit.
import {compileWorldBase} from './m10-world-base.mjs';

export function executeWorldBaseJob(input){
 return compileWorldBase(input,{measure:true});
}

if(typeof self!=='undefined')self.onmessage=({data})=>{
 try{self.postMessage({result:executeWorldBaseJob(data)});}
 catch(error){self.postMessage({error:error?.message??'World base compilation failed'});}
};
