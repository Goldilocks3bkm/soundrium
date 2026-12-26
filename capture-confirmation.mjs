// Ephemeral UI confirmation bound to exactly one verified recovery draft.
// Core / journal records are never changed here.
function signature(s){
 const m=s?.snapshot?.m,v=s?.snapshot?.verified;
 if(!m||!v||m.epoch!==v.epoch||m.root!==v.root||!Number.isSafeInteger(m.generation)||!['open','complete','interrupted'].includes(m.state))return null;
 return JSON.stringify([m.epoch,m.root,m.generation,m.state,s.phase,!!s.busy,!!s.active,!!s.ready]);
}
const admissible=(kind,s)=>!!signature(s)&&s.ready&&!s.busy&&!s.active&&
 (kind==='seal'?s.snapshot.m.state==='open':kind==='discard'?s.snapshot.m.state!=='open':false);
export function createCaptureConfirmation(){
 let prior=null;const tokens=new Map();
 return {
  update(s){const next=signature(s);if(next!==prior){tokens.clear();prior=next;return true;}return false;},
  clear(){tokens.clear();prior=null;},
  bind(kind,s,checked){tokens.delete(kind);if(checked&&admissible(kind,s)){tokens.set(kind,signature(s));return true;}return false;},
  allowed(kind,s,checked){return !!checked&&admissible(kind,s)&&tokens.get(kind)===signature(s);},
  consume(kind,s,checked){const ok=!!checked&&admissible(kind,s)&&tokens.get(kind)===signature(s);tokens.clear();return ok;}
 };
}
