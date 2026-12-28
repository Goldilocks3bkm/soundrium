import {analyzeWavVerifiedRange} from './m10-audio-analysis.mjs';
self.onmessage=async({data:{id,blob,options}})=>{
 try{self.postMessage({id,result:await analyzeWavVerifiedRange(blob,options)});}
 catch(e){self.postMessage({id,error:e.message});}
};
