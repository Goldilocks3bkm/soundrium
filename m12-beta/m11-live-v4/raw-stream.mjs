// Exact R10 FIPS SHA implementation copied into isolated research module.
const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
const K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const rotr=(x,n)=>(x>>>n)|(x<<(32-n));
class SHA256{
 constructor(){this.h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);this.w=new Uint32Array(64);this.buf=new Uint8Array(64);this.used=0;this.total=0;}
 block(bytes,off){const w=this.w,s=this.h;
  for(let i=0;i<16;i++){let j=off+4*i;w[i]=(bytes[j]<<24)|(bytes[j+1]<<16)|(bytes[j+2]<<8)|bytes[j+3];}
  for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(rotr(x,7)^rotr(x,18)^(x>>>3))+w[i-7]+(rotr(y,17)^rotr(y,19)^(y>>>10)))>>>0;}
  let [a,b,c,d,e,f,g,h]=s;
  for(let i=0;i<64;i++){const t1=(h+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0,t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c)))>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
  s[0]+=a;s[1]+=b;s[2]+=c;s[3]+=d;s[4]+=e;s[5]+=f;s[6]+=g;s[7]+=h;
 }
 update(bytes){this.total+=bytes.length;let i=0;if(this.used){const n=Math.min(64-this.used,bytes.length);this.buf.set(bytes.subarray(0,n),this.used);this.used+=n;i=n;if(this.used===64){this.block(this.buf,0);this.used=0;}}
  for(;i+64<=bytes.length;i+=64)this.block(bytes,i);if(i<bytes.length){this.buf.set(bytes.subarray(i),0);this.used=bytes.length-i;}}
 finish(){const bits=this.total*8,tail=new Uint8Array(this.used<56?64:128);tail.set(this.buf.subarray(0,this.used));tail[this.used]=128;const dv=new DataView(tail.buffer);dv.setUint32(tail.length-8,Math.floor(bits/0x100000000));dv.setUint32(tail.length-4,bits>>>0);for(let i=0;i<tail.length;i+=64)this.block(tail,i);const out=new Uint8Array(32),v=new DataView(out.buffer);this.h.forEach((x,i)=>v.setUint32(i*4,x));return out;}
}

export const PART_BYTES=4*1024*1024;
export async function streamRawReceipt({length,read},{signal,onPart,expected}={}){
 if(!Number.isSafeInteger(length)||length<=0||typeof read!=='function')throw Error('invalid raw source');
 if(expected&&(expected.algorithm!=='sha256-parts-v1'||expected.length!==length||expected.chunkBytes!==PART_BYTES||expected.hashes.length!==Math.ceil(length/PART_BYTES)))throw Error('raw receipt shape mismatch');
 const sha=new SHA256(),hashes=[];let maxReadBytes=0;
 for(let start=0,index=0;start<length;start+=PART_BYTES,index++){
  if(signal?.aborted)throw Object.assign(Error('raw verification aborted'),{name:'AbortError'});
  const end=Math.min(start+PART_BYTES,length),value=await read(start,end),bytes=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):null;
  if(!bytes||bytes.byteLength!==end-start)throw Error('raw range missing');
  if(signal?.aborted)throw Object.assign(Error('raw verification aborted'),{name:'AbortError'});
  maxReadBytes=Math.max(maxReadBytes,bytes.byteLength);
  for(let i=0;i<bytes.length;i+=256*1024)sha.update(bytes.subarray(i,Math.min(bytes.length,i+256*1024)));
  const partHash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
  if(expected&&partHash!==expected.hashes[index])throw Error('raw part digest mismatch');
  hashes.push(partHash);await onPart?.({index,start,end,hash:partHash,bytes});
 }
 const hash=hex(sha.finish());if(expected&&hash!==expected.hash)throw Error('whole raw SHA mismatch');
 return {algorithm:'sha256-parts-v1',hash,chunkBytes:PART_BYTES,length,hashes,maxReadBytes};
}
