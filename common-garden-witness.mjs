// Independent read-only comparison of currently validated, fresh common garden measurements.
import {GARDEN_VERSION} from './common-garden.mjs';
export const WITNESS_VERSION='soundrium.common-garden.paired-observer-witness.v1';
const EPS=1e-8,finite=Number.isFinite,sum=a=>a.reduce((s,x)=>s+x,0);
const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=EPS;
const prob=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(x=>finite(x)&&x>=0)&&near(sum(p),1);
const diff=(a,b)=>a.map((v,i)=>b[i]-v);
const H=(a,b)=>Math.sqrt(sum(a.map((x,i)=>(Math.sqrt(x)-Math.sqrt(b[i]))**2))/2);
const hpr=n=>n.hpr===null?null:['H','P','R'].map(k=>n.hpr?.[k]);
function checkNode(n,source,scale,rate){
 if(!n||!Number.isSafeInteger(n.start)||n.start<0||![50,250,1000,5000,30000].includes(scale)||!Number.isSafeInteger(rate)||rate<16000||rate>96000||n.start%(16*scale)!==0)return false;
 const len=16*scale,win=scale<1000?400:1024,hop=scale<1000?160:256,count=Math.floor((len-386-win)/hop)+1;
 const first=n.start+193,last=first+(count-1)*hop+win-1,r=Math.ceil(.012*rate);
 const support=[Math.floor(first*rate/16000)-r,Math.floor(last*rate/16000)+r+1];
 if(!Array.isArray(n.sourceSupport)||n.sourceSupport.length!==2||n.sourceSupport.some((v,i)=>v!==support[i]))return false;
 if(!n||n.sourceHash!==source||n.scaleMs!==scale||n.rate!==rate||!prob(n.p64,64)||!prob(n.p32,32)||!prob(n.p8,8)||
 n.p32.some((v,i)=>!near(v,n.p64[2*i]+n.p64[2*i+1]))||n.p8.some((v,i)=>!near(v,sum(n.p32.slice(i*4,i*4+4))))||
 n.hpr!==null&&!prob(hpr(n),3)||!(n.end>n.start)||n.end-n.start!==16*scale)return false;
 return true;
}
function verifiedPair(plan,a,b){
 const matches=plan.pairs.filter(p=>p.a===a.id&&p.b===b.id||p.a===b.id&&p.b===a.id);
 if(matches.length!==1)return null;
 const p=matches[0],v={h64:H(a.p64,b.p64),h32:H(a.p32,b.p32),h8:H(a.p8,b.p8)};
 if(!Object.entries(v).every(([k,x])=>near(x,p[k]))||v.h8>v.h32+EPS||v.h32>v.h64+EPS)return null;
 return v;
}
function moments(n){const m=n.moments;if(!m?.valid||!finite(m.centroidHz)||m.centroidHz<20||m.centroidHz>=7000||!finite(m.spreadHz)||m.spreadHz<0||m.spreadHz>3500||!finite(m.flatness)||m.flatness<0||m.flatness>1)return null;return [m.centroidHz,m.spreadHz,m.flatness];}
export function describeCommonWitness(plan,idA,idB){
 if(plan?.version!==GARDEN_VERSION||!Array.isArray(plan.nodes)||plan.nodes.length>24||!Array.isArray(plan.pairs)||plan.pairs.length>276||new Set(plan.nodes.map(n=>n?.id)).size!==plan.nodes.length||!plan.domain||idA===idB)return null;
 const a=plan.nodes.find(n=>n.id===idA),b=plan.nodes.find(n=>n.id===idB);
 if(!a||!b||!checkNode(a,a.sourceHash,a.scaleMs,a.rate)||!checkNode(b,a.sourceHash,a.scaleMs,a.rate))return null;
 const d=verifiedPair(plan,a,b);if(!d)return null;
 const delta64=diff(a.p64,b.p64),delta32=diff(a.p32,b.p32),delta8=diff(a.p8,b.p8);
 if(delta32.some((v,i)=>!near(v,delta64[2*i]+delta64[2*i+1]))||delta8.some((v,i)=>!near(v,sum(delta32.slice(i*4,i*4+4)))))return null;
 const ha=hpr(a),hb=hpr(b),mA=moments(a),mB=moments(b);
 let morphology=null,rank=null;
 if(ha&&hb){
  morphology={a:ha,b:hb,delta:diff(ha,hb),distance:H(ha,hb),metric:'composition Hellinger; separate direct HPR observer, uncalibrated'};
  const candidates=[];
  // Identical candidate set across both observers; missing HPR excluded, never infinite distance.
  for(const n of plan.nodes){if(n.id===a.id||!checkNode(n,a.sourceHash,a.scaleMs,a.rate)||!hpr(n))continue;
   const texture=verifiedPair(plan,a,n);if(!texture)continue;
   candidates.push({id:n.id,texture:texture.h64,morphology:H(ha,hpr(n))});
  }
  const c=candidates.find(n=>n.id===b.id);
  if(c){const place=k=>1+candidates.filter(q=>q[k]<c[k]-EPS).length;rank={eligible:candidates.length,excluded:plan.nodes.length-1-candidates.length,texture:place('texture'),morphology:place('morphology'),tieTolerance:EPS};}
 }
 return {version:WITNESS_VERSION,a:a.id,b:b.id,scaleMs:a.scaleMs,rate:a.rate,sourceHash:a.sourceHash,
 texture:{...d,delta64,delta32,delta8,loss64to32:Math.max(0,d.h64*d.h64-d.h32*d.h32),loss32to8:Math.max(0,d.h32*d.h32-d.h8*d.h8)},
 morphology,moments:mA&&mB?{a:mA,b:mB,delta:diff(mA,mB),units:['Hz','Hz','1']}:null,rank};
}
