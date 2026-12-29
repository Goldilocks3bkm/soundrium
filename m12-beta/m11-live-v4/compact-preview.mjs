// Optional tiny C observation evidence; never projected/display coordinates or D.
// Construct only from an acknowledged, validated C store row. No raw read,
// PCM, FFT, extra persistence or graph computation in this display path.
const H=/^[0-9a-f]{64}$/,num=x=>Number.isFinite(x)&&x>=0,integer=Number.isSafeInteger;
export function packetFromAck(ack){
 const m=ack?.meta,r=ack?.record,f=r?.row,receipt=r?.receipt;
 if(!m||!r||ack.replayed||!f||f.kind!=='native-live-compact-second'||r.root!==m.root||!H.test(m.root)||r.seq!==m.count-1||f.sessionId!==m.rawOrigin.sessionId||f.epoch!==m.rawOrigin.epoch||f.endFrame!==m.analyzedThroughFrame||f.startFrame+m.rawOrigin.sampleRate!==f.endFrame||!H.test(receipt?.root)||!H.test(f.rowDigest)||!integer(receipt.verifiedFrames)||receipt.verifiedFrames<f.endFrame)return null;
 const shape=f.shape?.sumSquares,texture=f.texture?.detail;
 if(!num(f.level?.rms)||!num(f.level?.peak)||!Array.isArray(shape)||shape.length!==20||!shape.every(num)||!(texture===null||Array.isArray(texture)&&texture.length===32&&texture.every(num))||!(f.texture.centroidHz===null||num(f.texture.centroidHz)))return null;
 return {version:'soundrium.m11.live-preview.C-evidence.v1',kind:'C',provisional:true,geometryAdmitted:false,officialWorldAdmitted:false,sessionId:f.sessionId,epoch:f.epoch,occurrenceId:f.occurrenceId,Croot:m.root,rawOriginRoot:m.rawOrigin.originRoot,rawReceiptRoot:receipt.root,rawReceiptFrames:receipt.verifiedFrames,seq:r.seq,startFrame:f.startFrame,endFrame:f.endFrame,sampleRate:f.sampleRate,domain:f.measurementDomain,rowDigest:f.rowDigest,rms:f.level.rms,peak:f.level.peak,shapeEnergy:shape.slice(),texture: texture?.slice()??null,centroidHz:f.texture.centroidHz};
}
export function admissiblePacket(packet,status){
 const p=packet,s=status;if(!p||!s||p.version!=='soundrium.m11.live-preview.C-evidence.v1'||p.kind!=='C'||p.provisional!==true||p.geometryAdmitted!==false||p.officialWorldAdmitted!==false||s.geometryAdmitted!==false||s.officialWorldAdmitted!==false||s.phase!=='running'||s.pressure?.admissionAllowed!==true)return null;
 if(p.sessionId!==s.sessionId||p.epoch!==s.epoch||p.Croot!==s.C?.root||p.seq!==s.C.count-1||p.endFrame!==s.C.throughFrame||p.sampleRate!==s.sampleRate||p.startFrame+p.sampleRate!==p.endFrame||p.rawReceiptFrames<p.endFrame||p.rawReceiptFrames>s.raw?.verifiedFrames||!H.test(p.rawReceiptRoot)||!H.test(p.rowDigest)||!H.test(p.rawOriginRoot)||!num(p.rms)||!num(p.peak)||typeof p.occurrenceId!=='string'||typeof p.domain!=='string'||!(p.centroidHz===null||num(p.centroidHz))||!Array.isArray(p.shapeEnergy)||p.shapeEnergy.length!==20||!p.shapeEnergy.every(num)||!(p.texture===null||Array.isArray(p.texture)&&p.texture.length===32&&p.texture.every(num)))return null;
 // Explicit whitelist; no raw PCM, D identity, arbitrary metadata.
 return {version:p.version,kind:'C',provisional:true,geometryAdmitted:false,officialWorldAdmitted:false,sessionId:p.sessionId,epoch:p.epoch,occurrenceId:p.occurrenceId,Croot:p.Croot,rawOriginRoot:p.rawOriginRoot,rawReceiptRoot:p.rawReceiptRoot,rawReceiptFrames:p.rawReceiptFrames,seq:p.seq,startFrame:p.startFrame,endFrame:p.endFrame,sampleRate:p.sampleRate,domain:p.domain,rowDigest:p.rowDigest,rms:p.rms,peak:p.peak,shapeEnergy:p.shapeEnergy.slice(),texture:p.texture?.slice()??null,centroidHz:p.centroidHz};
}
export function createPacketThrottle({now=()=>performance.now(),minimumMs=1000,enabled=false}={}){
 let latest=null,last=-Infinity;
 return {ack(a){if(enabled)try{latest=packetFromAck(a)}catch{latest=null;}return a},take(status){try{if(!enabled||now()-last<minimumMs)return null;const p=admissiblePacket(latest,status);if(p){last=now();latest=null;}return p}catch{latest=null;return null;}},clear(){latest=null;}};
}
