import {analyzeWavBlob} from './audio-analysis.mjs';
import {makeCapturedWav} from './capture-wav.mjs';
import {summarizeLiveFragment} from './live-garden.mjs';
let tail=Promise.resolve();
self.onmessage=({data:m})=>{tail=tail.then(async()=>{
 try{
  const file=makeCapturedWav({sampleRate:m.sampleRate,channels:m.channels,frames:m.sampleRate,chunks:[m.bytes]});
  const a=await analyzeWavBlob(file);
  if(a.fragments.length!==1)throw Error('Complete observation required');
  self.postMessage({seq:m.seq,summary:summarizeLiveFragment(a.fragments[0])});
 }catch(e){self.postMessage({seq:m.seq,error:String(e.message??e)});}
});};
