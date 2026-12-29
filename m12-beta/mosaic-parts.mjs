import {swirlAnchor,swirlParts,paintM6Plan} from './swirl-parts.mjs';
// Local illustrative forms. Eight decorative band parts are not eight sources.
import * as THREE from './vendor/three.module.min.js';
export const MOSAIC_OBJECT_VERSION='soundrium.world-recipe.m2.2-mosaic-v1';
export const MOSAIC_FAMILIES=new Set(['frostbranch','fernleaf','iceflower','lightseed','sunray','mist']);
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const finite=Number.isFinite;
const color=(s)=>new THREE.Color(s);
export function mosaicAnchor(recipe){return swirlAnchor(recipe)??({frostbranch:1.0,fernleaf:.98,iceflower:.72,lightseed:.85,sunray:0,mist:.48})[recipe?.family]??null}
export function mosaicParts(n,r,abstract=false){
 const soft=swirlParts(n,r,abstract);if(soft)return soft;
 if(r?.version!==MOSAIC_OBJECT_VERSION||!r.mosaic||!MOSAIC_FAMILIES.has(r.family)||!['sky','ground','horizon'].includes(n.zone)||!finite(r.scale)||r.scale<=0||!finite(r.height)||r.height<=0)return null;
 if(!Array.isArray(r.bands)||r.bands.length!==8||!r.bands.every((q,i)=>q.band===i&&[q.mass,q.width,q.length].every(x=>finite(x)&&x>=0&&x<=1))||Math.abs(r.bands.reduce((a,b)=>a+b.mass,0)-1)>1e-5)return null;
 const s=r.scale,h=r.height,sky=n.zone==='sky',f=r.family,parts=[],anchorY=sky?0:h*mosaicAnchor(r);
 const tex=r.texture,base=finite(tex?.baseHue)?new THREE.Color().setHSL(tex.baseHue,C(.42+.20*(1-r.entropy)),.61,THREE.SRGBColorSpace):null;if(!base)return null;
 const snow=color('#dceff7').lerp(base,.18),frost=color('#f7fcff').lerp(base,.09),plant=color(abstract?'#a2d2c8':'#85ae76').lerp(base,.27),pine=color('#5e8e83').lerp(base,.20),ice=color('#a0d8ea').lerp(base,.27),gold=color('#f7e8a6').lerp(base,.25),white=color('#fff8d9');
 const add=(type,x,y,z,sx,sy,sz,c,o={})=>parts.push({type,x,y,z,sx,sy,sz,c:c.clone(),...o});
 const branch=(a,b,w,c,o={})=>{const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)),m=new THREE.Vector3(...a).addScaledVector(v,.5);if(v.lengthSq()<1e-10)return;add('stem',m.x,m.y,m.z,w,v.length(),w,c,{q:new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.clone().normalize()),...o});};
 const band=(j)=>r.bands[j],opts=j=>({band:j,bloom:true});
 const center=sky?0:anchorY;
 if(f==='fernleaf'){
  branch([0,0,0],[0,center,0],s*.043,pine);
  // Four alternate frond levels, eight independently sized leaflets.
  for(let j=0;j<8;j++){
   const q=band(j),a=(j%2?Math.PI:0)+(Math.floor(j/2)%2?.32:-.27),x=Math.cos(a),z=Math.sin(a),y=center*(.12+.105*j),len=s*(.28+.87*q.length),rise=s*(.16+.15*q.mass);
   const b=[x*len,y+rise,z*len];branch([0,y,0],b,s*.021,pine);
   add('leafglass',x*len*.62,y+rise*.72,z*len*.62,s*(.11+.22*q.width),len*.51,s*.095,plant.clone().lerp(frost,.12+.36*q.mass),{ry:-a,rz:-1.09, ...opts(j)});
   add('leafglass',x*len*.96,y+rise,z*len*.96,s*(.07+.14*q.width),len*.23,s*.045,plant.clone().lerp(snow,.22),{ry:-a,rz:-1.05,...opts(j)});
  }
  add('gem',0,center,0,s*.105,s*.17,s*.105,frost,{light:true});
 }else if(f==='frostbranch'){
  const y0=sky?-s*.28:0,y1=sky?s*.36:center;
  branch([0,y0,0],[0,y1,0],s*.045,pine.clone().lerp(ice,.46));
  for(let j=0;j<8;j++){
   const q=band(j),a=(j%2?Math.PI:0)+(Math.floor(j/2)%3-1)*.68,yy=y0+(y1-y0)*(.24+.095*j),len=s*(.23+.64*q.length),dx=Math.cos(a),dz=Math.sin(a),tip=[dx*len,yy+s*.26,dz*len];
   branch([0,yy,0],tip,s*.023,ice);
   for(let k=0;k<2;k++){const t=.53+k*.27,mid=[tip[0]*t,yy+s*.26*t,tip[2]*t],twig=[mid[0]*1.10-dz*s*.12,mid[1]+s*(.12+.15*q.width),mid[2]*1.1+dx*s*.12];branch(mid,twig,s*.014,snow);}
   add('iceShard',...tip,s*(.065+.13*q.width),s*(.15+.24*q.length),s*.075,frost,{ry:a,rz:.36*Math.cos(a),...opts(j)});
  }
 }else if(f==='iceflower'){
  if(!sky){branch([0,0,0],[0,center,0],s*.058,pine.clone().lerp(ice,.5));}
  // Faceted eight petals below a second smaller crystal crown.
  for(let j=0;j<8;j++){
   const q=band(j),a=j*Math.PI/4,x=Math.cos(a),z=Math.sin(a),rad=s*(.30+.53*q.length);
   add('iceShard',x*rad,center+s*.12,z*rad,s*(.17+.32*q.width),s*(.35+.43*q.length),s*(.14+.16*q.width),ice.clone().lerp(frost,.30+.30*q.mass),{ry:-a,rz:.70*x,rx:.70*z,...opts(j)});
   add('gem',x*rad*.56,center+s*.40,z*rad*.56,s*.15,s*(.22+.46*q.mass),s*.15,frost,{ry:a,...opts(j)});
  }
  add('gem',0,center+s*.24,0,s*.27,s*.49,s*.27,white,{light:true,bloom:true});
 }else if(f==='lightseed'||f==='sunray'){
  if(!sky)branch([0,0,0],[0,center,0],s*.034,pine);
  for(let j=0;j<8;j++){
   const q=band(j),a=j*Math.PI/4,rad=s*(.28+.48*q.length),x=Math.cos(a),dy=Math.sin(a),z=sky?Math.sin(j*2)*s*.10:Math.sin(a)*rad;
   if(f==='sunray'){
    add('rayglass',x*rad,center+dy*rad,z,s*(.07+.12*q.width),s*(.24+.57*q.length),s*.036,gold.clone().lerp(white,.18+j/18),{rz:a-Math.PI/2,light:true,...opts(j)});
   }else add('seedglass',x*rad,center+(sky?dy*rad:s*.13*Math.sin(j*1.8)),z,s*(.14+.22*q.width),s*(.28+.35*q.length),s*.11,gold.clone().lerp(base,.20*q.mass),{rz:sky?a-Math.PI/2:.42*x,ry:sky?0:-a,light:true,...opts(j)});
  }
  add('gem',0,center,0,s*.20,s*.31,s*.20,white,{light:true,bloom:true});
 }else if(f==='mist'){
  // Layered translucent, finite ribbons. No predicted water/wind/direction.
  for(let j=0;j<8;j++){
   const q=band(j),x=(j-3.5)*s*.34,yy=center+s*(.12*Math.sin(j*.75)-.07),zz=s*(.19*Math.cos(j*1.2));
   add('mistglass',x,yy,zz,s*(.38+.54*q.width),s*(.09+.16*q.length),s*(.23+.27*q.mass),snow.clone().lerp(ice,.32),{rz:.09*Math.cos(j),light:true,...opts(j)});
  }
 }
 // H/P/R witnesses stay surface-only and bounded, drawn in both renderers.
 if(r.micro&&Array.isArray(r.microCounts)&&r.microCounts.length===3&&r.microCounts.every(x=>Number.isInteger(x)&&x>=0)&&r.microCounts.reduce((a,b)=>a+b,0)===12&&[r.micro.H,r.micro.P,r.micro.R].every(x=>finite(x)&&x>=0&&x<=1)){
  const [nh,np,nr]=r.microCounts;
  for(let j=0;j<nh;j++){const rad=s*(.26+.16*r.micro.H),y=center+(j/(nh||1)-.5)*s*.26;add('ring',0,y,0,rad,rad,1,color('#fff3c0'),{rx:Math.PI/2,mark:true});}
  for(let j=0;j<np;j++){const a=j*Math.PI*2/np;add('gem',Math.cos(a)*s*.43,center+s*.12,Math.sin(a)*s*.43,s*.045,s*(.07+.14*r.micro.P),s*.045,color('#c5eff3'),{mark:true});}
  for(let j=0;j<nr;j++){const a=j*2.399963;add('sphere',Math.cos(a)*s*.47,center+s*.19*Math.sin(j),Math.sin(a)*s*.47,s*(.032+.055*r.micro.R),s*.047,s*.047,color('#ebafe3'),{mark:true});}
 }
 if(!sky)add('ring',0,.035,0,s*.65,s*.65,1,base,{rx:-Math.PI/2,groundRing:true,selectable:false,light:true});
 return paintM6Plan(r,{parts,anchorY});
}
