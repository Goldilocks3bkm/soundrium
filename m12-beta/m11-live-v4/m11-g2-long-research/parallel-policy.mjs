// Qualify only the ordinary Blob collection path. Unknown device budget,
// sealed raw references, small/short sources and higher sample rates stay serial.
// Device memory is advisory, never a storage or performance guarantee.
import {ordinaryBlob} from './long-page-pool.mjs';
export function selectLongRanges(blob,header,{hardwareConcurrency,deviceMemory}={}){
 if(!ordinaryBlob(blob)||!header||!Number.isFinite(blob.size)||blob.size<10*1024*1024||!Number.isInteger(header.sampleRate)||header.sampleRate<8000||header.sampleRate>48000||![1,2].includes(header.channels)||!Number.isSafeInteger(header.frameCount)||header.frameCount<header.sampleRate*60||!Number.isFinite(hardwareConcurrency)||hardwareConcurrency<8||!Number.isFinite(deviceMemory)||deviceMemory<8)return 1;
 return 2;
}
