// JSON-value binary TLV with exact Float64 and UTF-16 code units.
// No quantization or JSON round-trip; -0 and lone UTF-16 surrogates survive.
export const MAX_RECORD_BYTES=64*1024*1024;
const int=Number.isSafeInteger,finite=Number.isFinite,plain=x=>x!==null&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const fail=()=>{throw Error('Unsupported or excessive exact metadata value')};
const safeKey=k=>k!=='__proto__'&&k!=='constructor'&&k!=='prototype';
export function encodeExact(x){
 let count=0;const length=(v,depth)=>{if(++count>3e6||depth>48)fail();if(v===null||typeof v==='boolean')return 1;if(finite(v))return 9;if(typeof v==='string')return 5+2*v.length;if(Array.isArray(v))return 5+v.reduce((s,n)=>s+length(n,depth+1),0);if(plain(v)){let n=5;for(const k of Object.keys(v)){if(!safeKey(k))fail();n+=4+2*k.length+length(v[k],depth+1)}return n}fail()};
 const size=length(x,0);if(!int(size)||size>MAX_RECORD_BYTES)fail();
 const bytes=new Uint8Array(size),v=new DataView(bytes.buffer);let at=0;
 const u32=n=>{v.setUint32(at,n,true);at+=4};const str=s=>{u32(s.length);for(let i=0;i<s.length;i++){v.setUint16(at,s.charCodeAt(i),true);at+=2}};
 const write=o=>{if(o===null){bytes[at++]=0;return}if(typeof o==='boolean'){bytes[at++]=o?2:1;return}if(finite(o)){bytes[at++]=3;v.setFloat64(at,o,true);at+=8;return}if(typeof o==='string'){bytes[at++]=4;str(o);return}if(Array.isArray(o)){bytes[at++]=5;u32(o.length);for(const x of o)write(x);return}bytes[at++]=6;const keys=Object.keys(o);u32(keys.length);for(const k of keys){str(k);write(o[k])}};
 write(x);if(at!==size)fail();return bytes;
}
export function decodeExact(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>MAX_RECORD_BYTES)fail();const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let at=0,count=0;
 const ensure=n=>{if(!int(n)||n<0||at+n>bytes.length)fail()};const u32=()=>{ensure(4);const n=v.getUint32(at,true);at+=4;return n};
 const str=()=>{const n=u32();ensure(n*2);let s='';const buf=new Uint16Array(Math.min(n,4096));for(let i=0;i<n;){const m=Math.min(buf.length,n-i);for(let j=0;j<m;j++){buf[j]=v.getUint16(at,true);at+=2}i+=m;s+=String.fromCharCode(...buf.subarray(0,m))}return s};
 const read=d=>{if(++count>3e6||d>48)fail();ensure(1);const t=bytes[at++];if(t===0)return null;if(t===1)return false;if(t===2)return true;if(t===3){ensure(8);const n=v.getFloat64(at,true);at+=8;if(!finite(n))fail();return n}if(t===4)return str();if(t===5){const n=u32();if(n>3e6-count||n>bytes.length-at)fail();const out=[];for(let i=0;i<n;i++)out.push(read(d+1));return out}if(t===6){const n=u32();if(n>3e6-count||5*n>bytes.length-at)fail();const o={};for(let i=0;i<n;i++){const k=str();if(!safeKey(k)||Object.hasOwn(o,k))fail();o[k]=read(d+1)}return o}fail()};
 const out=read(0);if(at!==bytes.length)fail();return out;
}
export const equalExact=(a,b)=>{const x=encodeExact(a),y=encodeExact(b);return x.length===y.length&&x.every((n,i)=>n===y[i])};
