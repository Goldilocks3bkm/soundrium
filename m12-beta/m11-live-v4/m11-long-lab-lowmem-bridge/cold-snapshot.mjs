// Worker-private, one-use brand emitted only by actual full readSnapshot.
// No caller-supplied data can mint a cold proof. The old archive is already
// bounded at <=360; freeze plain data in place without copying raw Blob bytes.
import {readSnapshot} from '../lab-store.mjs';
const proofs=new WeakMap();
function freeze(v,seen=new WeakSet()){
 if(!v||typeof v!=='object'||v instanceof Blob||seen.has(v))return v;
 if(!Array.isArray(v)&&![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw Error('unsupported mutable cold snapshot value');
 seen.add(v);for(const child of Object.values(v))freeze(child,seen);return Object.freeze(v);
}
export async function readColdSnapshot(factory,opts={}){
 const snapshot=freeze(await readSnapshot(factory,opts)),proof=Object.freeze({});
 proofs.set(proof,{snapshot,factory,journal:opts.referenceJournal??null});return {snapshot,proof};
}
export function consumeColdSnapshot(proof,snapshot,factory,journal){
 const v=proofs.get(proof);if(!v||v.snapshot!==snapshot||v.factory!==factory||v.journal!==(journal??null))throw Error('unverified or foreign cold snapshot proof');
 proofs.delete(proof);return v.snapshot;
}
