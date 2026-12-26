// W8: local visual sky observation, independent of broad sky weave and
// of the old material family. Each local marker points to its own source ID.
// H/P/R are presentation roles: film / brief glints / mist, not real weather,
// count, additional observation, or acoustic relation.
import * as THREE from './vendor/three.module.min.js';
import {skyMosaicWitness,m6SkyPigment} from './sky-mosaic.mjs';
export const M6_LOCAL_SKY_VERSION='soundrium.local-sky-object.v0';
const finite=Number.isFinite, unit=x=>finite(x)&&x>=0&&x<=1,C=x=>Math.max(0,Math.min(1,x));
export function localMorphology(n){
 const m=n?.observers?.morphology;
 if(!m||![m.H,m.P,m.R].every(unit)||Math.abs(m.H+m.P+m.R-1)>1e-5)return null;
 if(!n.numericOnly&&!(m.version==='soundrium.shape-motion-hpr.local.v1'&&Number.isInteger(m.cells)&&m.cells>0&&m.scope==='complete centered supports only'&&m.centerCropFrames===4&&m.centerCropBins===4))return null;
 return {H:m.H,P:m.P,R:m.R};
}
export function localShape(n){
 const q=n?.observers?.shape, a=q?.relativeRms;
 if(!Array.isArray(a)||a.length!==20||!a.every(unit)||Math.abs(Math.max(...a)-1)>1e-5||!finite(n.start)||!finite(n.end)||Math.abs(n.end-n.start-1)>1e-6)return null;
 if(!n.numericOnly&&(q.supportSeconds!==1||q.windowCount!==20||q.windowSeconds!==.05||!finite(q.contrast)||Math.abs(q.contrast-(1-a.reduce((s,x)=>s+x,0)/20))>1e-5))return null;
 return {relativeRms:a,contrast:C(1-a.reduce((s,x)=>s+x,0)/20)};
}
export function localMotion(n){
 const m=n?.observers?.motion,seq=m?.trajectory;
 if(!m||!unit(m.meanTV)||!Array.isArray(seq)||seq.length<2||seq.some((s,i)=>!finite(s?.t)||s.t<0||i>0&&s.t<=seq[i-1].t||s.centroid!==null&&!unit(s.centroid)||s.tv!==null&&!unit(s.tv)))return null;
 if(!n.numericOnly&&(m.supportSeconds!==1||!Number.isInteger(m.validPairs)||m.validPairs<2||!finite(m.windowFrames)||m.windowFrames<=0||!finite(m.hopFrames)||m.hopFrames<=0))return null;
 return m;
}
export function localPigment(r){
 const c=m6SkyPigment(r);
 if(!c||![c.h,c.s,c.l].every(unit))return {h:0,s:0,l:.70,peaks:[]};
 const peaks=c.s>0&&Array.isArray(c.peaks)?c.peaks.filter(p=>finite(p?.band)&&p.band>=0&&p.band<=31&&unit(p.h)&&unit(p.height)&&p.height>0&&unit(p.prominence)&&p.prominence>0).slice(0,4):[];
 return {h:c.h,s:c.s,l:c.l,peaks};
}
export function localSkyPlaced(n){return n?.zone==='sky'&&n.valid===true&&!n.notComparable&&[n.x,n.y,n.z].every(finite)&&n.y>3;}
// Clamp only unsupported animation channels in the new local sky glyph.
// A validated zero TV is still observed: it must not introduce bend.
export function m6SkyState(n,r,st){
 if(!r?.m6||n?.zone!=='sky'||st?.localSkyState===true)return st;
 const supported=localSkyPlaced(n)&&skyMosaicWitness(n),shape=supported?localShape(n):null,motion=supported?localMotion(n):null;
 const prior=motion?.trajectory.find(q=>unit(q.centroid))?.centroid;
 const active=motion&&unit(st.tv)&&unit(st.centroid)&&finite(st.motionSupportEnd)&&finite(prior);
 const bend=active&&st.tv>0?Math.max(-.72,Math.min(.72,(st.centroid-prior)*2.2)):0;
 return {...st,localSkyState:true,...(!shape?{open:1,growthScale:1}:{}),bend,spread:active?st.spread:0,bandDelta:active?st.bandDelta:null,glow:supported?st.glow:0};
}
export function m6SkyObjectParts(n,r){
 if(!r?.m6||n?.zone!=='sky')return null;
 if(!localSkyPlaced(n))return {anchorY:0,parts:[],localSky:{version:M6_LOCAL_SKY_VERSION,sourceId:n.id,support:false,reason:'sky-placement-unavailable',ratios:null,peaks:[],roles:[]}};
 const size=r.scale;
 if(!finite(size)||size<=0)throw new TypeError('Invalid local sky scale');
 const support=skyMosaicWitness(n),pig=support?localPigment(r):{h:0,s:0,l:.70,peaks:[]},m=support?localMorphology(n):null,parts=[];
 const shade=(h=pig.h,dl=0)=>new THREE.Color().setHSL(h,pig.s,C(pig.l+dl),THREE.SRGBColorSpace);
 const add=(type,x,y,z,sx,sy,sz,role,opts={})=>parts.push({type,x,y,z,sx,sy,sz,c:shade(),role,...opts});
 // Stable central source anchor: exactly one selectable part. Other parts
 // are illustrative, and may be filtered by LOD without replacing source.
 add('gem',0,0,0,size*.11,size*.16,size*.11,'local-sky-anchor',{light:!!support,c:shade(pig.h,.04)});
 if(support&&m){
   // Distinct ratios control local structure continuously; never a single
   // winning type. Nonzero terms get a bounded ornament, exact zero none.
   if(m.H>0)for(let j=0;j<2;j++){
    const sign=j?1:-1;
    add('fold',sign*size*.35,0,0,size*(.16+.46*m.H),size*(.14+.38*m.H),size*.28,'local-sky-H-film',{rz:sign*.72,bloom:true,light:true,selectable:false,c:shade(pig.h,.01)});
   }
   if(m.P>0)for(let j=0;j<3;j++){
    const a=(-1+j)*.92;
    add('rayglass',Math.sin(a)*size*.51,Math.cos(a)*size*.41,0,size*(.023+.043*m.P),size*(.08+.29*m.P),size*.025,'local-sky-P-glint',{rz:-a,bloom:true,light:true,selectable:false,c:shade(pig.h,.06)});
   }
   if(m.R>0)for(let j=0;j<3;j++){
    const x=(j-1)*size*.36;
    add('mistglass',x,-size*(.22+.07*Math.abs(j-1)),j===1?size*.06:0,size*(.10+.38*m.R),size*(.035+.12*m.R),size*(.06+.22*m.R),'local-sky-R-mist',{bloom:true,light:true,selectable:false,c:shade(pig.h,-.01)});
   }
 }
 if(support)for(const p of pig.peaks){
   const t=p.band/31,a=-Math.PI*.8+t*Math.PI*1.6;
   add('gem',Math.sin(a)*size*.73,Math.cos(a)*size*.73,0,size*(.045+.085*p.height),size*(.055+.14*p.height),size*.045,'local-sky-detail32-peak',{rz:-a,light:true,bloom:true,selectable:false,c:shade(p.h,.03)});
 }
 return {anchorY:0,parts,localSky:{version:M6_LOCAL_SKY_VERSION,sourceId:n.id,support:!!support,reason:!support?'sky-support-unavailable':!m?'hpr-unmeasured':null,ratios:m,peaks:pig.peaks.map(p=>p.band),roles:[...new Set(parts.map(p=>p.role))]}};
}
