// Shared GPU/CPU part plan. Same shape factors, not equivalent pixels.
import * as T from './vendor/three.module.min.js';
import {SWIRL_VERSION} from './swirl-forms.mjs';
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const V=(x,y,z)=>new T.Vector3(x,y,z);
const Y=V(0,1,0);
const palettes={forest:'#91bf8b',snow:'#b6ddec',crystal:'#b79bd8',shore:'#dc9d93'};
export function swirlAnchor(r){return r?.swirlForm?.version===SWIRL_VERSION&&r.scale>0&&r.height>0?.82+r.scale*.94/r.height:null}
function layerColor(f,j,abstract=false){
 const l=f.layers[j],pigment=new T.Color(0,0,0);
 for(const [k,c] of Object.entries(palettes))pigment.add(new T.Color(c).multiplyScalar(f.pigment[k]));
 if(abstract)pigment.lerp(new T.Color('#adcee3'),.25);
 const tone=new T.Color().setHSL((.36+.48*l.mass+.32*(1-l.energy)+.07*j)%1,.43+.26*l.mass,.58+.16*l.energy,T.SRGBColorSpace);
 return pigment.lerp(tone,.26+.36*l.mass).lerp(new T.Color('#fff9e4'),.12+.04*j+l.hueMix*.07);
}

// M6 per-part pigment uses only the compiler's direct individual palette.
// Band-labelled ornaments can carry a measured local peak, not a guessed hue.
// These are fixed art roles; H/P/R marks retain their separate witness colors.
export function m6PartColor(r,p){
 const color=r?.m6?.color;
 if(!r?.m6||!color||p.mark)return p.c;
 const valid=Number.isFinite(color.h)&&Number.isFinite(color.s)&&Number.isFinite(color.l);
 const h0=valid?color.h:0,s=valid?C(color.s):0,l=valid?C(color.l):.70;
 const band=Number.isInteger(p.band)?p.band:null,pair=!!r.swirlForm&&p.bloom;
 const peak=band===null?null:color.peaks?.find(q=>Number.isFinite(q.band)&&Number.isFinite(q.h)&&(pair?Math.floor(q.band/8)===Math.floor(band/2):Math.floor(q.band/4)===band));
 const role=p.type==='stem'||p.type==='line'?-.16:p.type==='spiral'? .10:p.type==='gem'?.04:p.groundRing?-.08:0;
 return new T.Color().setHSL(peak?.h??h0,s,C(l+role),T.SRGBColorSpace);
}
export function paintM6Plan(r,plan){
 if(!r?.m6||!plan)return plan;
 return {...plan,parts:plan.parts.map(p=>p.mark?p:{...p,c:m6PartColor(r,p)})};
}
// Level changes only the display lightness in the new palette; temporary
// luminance never becomes a stored color or a distance. RGB mixing remains
// untouched on the legacy path.
export function m6ColorLightness(color,delta,target=new T.Color()){
 const hsl=color.getHSL({},T.SRGBColorSpace);
 return target.setHSL(hsl.h,hsl.s,C(hsl.l+delta),T.SRGBColorSpace);
}

export function swirlLayerColors(r,abstract=false){const f=r?.swirlForm;return f?.version===SWIRL_VERSION&&Array.isArray(f.layers)&&f.layers.length===4?f.layers.map((l,j)=>'#'+(r.m6?m6PartColor(r,{type:'swirl',band:j*2,bloom:true}):layerColor(f,j,abstract)).getHexString()):null;}
export function swirlParts(n,r,abstract=false){
 const f=r?.swirlForm;if(f?.version!==SWIRL_VERSION||!['ground','horizon'].includes(n.zone)||!Array.isArray(f.layers)||f.layers.length!==4||!(r.scale>0&&r.height>0))return null;
 const s=r.scale,h=r.height,anchorY=h*.82+s*.94,cap=h*.82,parts=[];
 const cream=new T.Color('#fff9e4'),leaf=new T.Color(abstract?'#91b7c7':'#86a875'),stem=new T.Color('#64856c');
 const add=(type,x,y,z,sx,sy,sz,c,o={})=>parts.push({type,x,y,z,sx,sy,sz,c:new T.Color(c),...o});
 const branch=(a,b,w,c)=>{const p=V(...a),d=V(...b).sub(p),m=p.clone().addScaledVector(d,.5);add('stem',m.x,m.y,m.z,w,d.length(),w,c,{q:new T.Quaternion().setFromUnitVectors(Y,d.normalize())});};
 branch([0,0,0],[0,cap+.04*s,0],s*.045,stem);
 for(let j=0;j<2;j++){const sign=j?1:-1,y=cap*(.35+.19*j),x=sign*s*.37;branch([0,y,0],[x,y+s*.13,0],s*.022,stem);add('leafglass',x*.75,y+s*.13,0,s*.14,s*.45,s*.075,leaf,{rz:-sign*.82});}
 // Wafer-like flower cup, not inferred food.
 add('cone',0,cap+.19*s,0,s*.38,s*.50,s*.38,'#c5a47b',{rz:Math.PI,bloom:true});
 // Connected rounded tiers; fixed count. The profile schedules each independently.
 // Lower crown is continuous and uses actual shared swirl geometry for the recognizable tip.
 const H=f.layers.reduce((a,l)=>a+l.height,0);
 let y=cap+.40*s;
 for(let j=0;j<4;j++){
  const l=f.layers[j],dy=.63*s*l.height/H,rx=s*l.width*.56,shade=layerColor(f,j,abstract),x=s*l.tilt*.4;
  if(j===3&&f.shape==='swirl'){
   add('swirl',x,y-dy*.18,0,rx*1.5,dy*1.52,rx*1.5,shade,{bloom:true,band:j*2});
   add('spiral',x,y-dy*.18,0,rx*1.52,dy*1.54,rx*1.52,shade.clone().lerp(cream,.65),{bloom:true,band:j*2});
  }else{
   add('sphere',x,y+dy*.28,0,rx,dy*.68,rx*.94,shade,{bloom:true,band:j*2,rz:l.tilt});
   if(f.shape==='layered')for(let k=0;k<4;k++){const a=k*Math.PI/2+j*.4;add('leafglass',Math.cos(a)*rx*.73,y+dy*.23,Math.sin(a)*rx*.73,rx*.32,dy*.90,rx*.22,shade.clone().lerp(cream,.16),{rz:.65*Math.cos(a),rx:.65*Math.sin(a),bloom:true,band:j*2+k%2});}
  }
  y+=dy*.83;
 }
 // H/P/R retain independent surface role; Level only marks that can glow.
 const micro=r.micro,counts=r.microCounts;
 if(micro&&Array.isArray(counts)&&counts.length===3&&counts.every(Number.isInteger)&&counts.reduce((a,b)=>a+b,0)===12){
  for(let j=0;j<counts[0];j++){const rr=s*.23,y=cap+s*(.50+j*.06);add('ring',0,y,0,rr,rr,1,'#fff3c0',{rx:Math.PI/2,mark:true});}
  for(let j=0;j<counts[1];j++){const a=j*2*Math.PI/counts[1];add('gem',Math.cos(a)*s*.34,cap+s*.58,Math.sin(a)*s*.34,s*.036,s*(.055+.075*micro.P),s*.036,'#c5eff3',{mark:true});}
  for(let j=0;j<counts[2];j++){const a=j*2.4;add('sphere',Math.cos(a)*s*.27,cap+s*.55+.08*s*Math.sin(j),Math.sin(a)*s*.27,s*(.024+.04*micro.R),s*.03,s*.03,'#ebafe3',{mark:true});}
 }
 add('gem',0,anchorY,0,s*.045,s*.075,s*.045,'#fff7d6',{light:true});
 add('ring',0,.035,0,s*.65,s*.65,1,leaf,{rx:Math.PI/2,groundRing:true,selectable:false,light:true});
 return paintM6Plan(r,{parts,anchorY});
}
