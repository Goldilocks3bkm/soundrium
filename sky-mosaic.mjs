import {visualRecipe} from './scene-intent.mjs';
// Shared sky palette witness. Only placed, supported upper observations;
// projected x/y/z are not physical direction, sky, meteorology or location.
export const SKY_MOSAIC_VERSION='soundrium.sky-pigment.v1';
export const M6_SKY_PIGMENT_VERSION='soundrium.sky-pigment.m6.v0';
export const SKY_MOSAIC_COLORS=Object.freeze({forest:'#6eb8b0',snow:'#b9dcf4',crystal:'#ad92d8',shore:'#f4c788'});
const keys=Object.keys(SKY_MOSAIC_COLORS),finite=Number.isFinite,C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const rgb=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
const normalize=v=>{const m=Math.hypot(...v);return m>0?v.map(x=>x/m):null;};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const unit=x=>finite(x)&&x>=0&&x<=1;
const neutral=reason=>({h:0,s:0,l:.7,peaks:[],reason});
export function m6SkyPigment(recipe){
 const m6=recipe?.m6;if(!m6)return null;
 const p=m6.color,u=m6.affinity?.u;
 if(!unit(u))return neutral(p?.reason??'detail32-unmeasured');
 if(!p||![p.h,p.s,p.l].every(unit))return neutral('detail32-color-invalid');
 const peaks=Array.isArray(p.peaks)?p.peaks.filter(x=>x&&finite(x.band)&&x.band>=0&&x.band<=31&&unit(x.h)&&unit(x.height)&&unit(x.prominence)): [];
 return {h:p.h,s:p.s,l:p.l,peaks:peaks.map(x=>({...x})),reason:p.reason??null};
}
function hslRgb({h,s,l}){
 const a=s*Math.min(l,1-l),channel=n=>{const k=(n+h*12)%12;return C(l-a*Math.max(-1,Math.min(k-3,9-k,1)));};
 return [0,8,4].map(channel);
}
// M6 averages sampled colors in linear light, like the GPU shader. Return
// RGB in sRGB for all existing CPU and sphere callers.
export const skyRgbToLinear=rgb=>rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
export const skyLinearToRgb=rgb=>rgb.map(v=>C(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));
const idOrder=(a,b)=>{const x=String(a.id),y=String(b.id);return x<y?-1:x>y?1:typeof a.id<typeof b.id?-1:typeof a.id>typeof b.id?1:0;};
export const stableSkyOrder=nodes=>nodes.some(n=>visualRecipe(n)?.m6)?nodes.slice().sort(idOrder):nodes;

export function skyMosaicWitness(n){
 if(n?.zone!=='sky'||n.valid!==true||n.notComparable||![n.x,n.y,n.z].every(finite)||n.y<=3)return null;
 const r=visualRecipe(n),m=r?.mosaic,w=m?.weights;if(m?.version!=='soundrium.mosaic-affinity.v1'||!w||keys.some(k=>!finite(w[k])||w[k]<0||w[k]>1)||Math.abs(keys.reduce((s,k)=>s+w[k],0)-1)>1e-6)return null;
 const pigment=m6SkyPigment(r),color=pigment?hslRgb(pigment):keys.reduce((c,k)=>c.map((v,i)=>v+w[k]*rgb(SKY_MOSAIC_COLORS[k])[i]),[0,0,0]);
 return {id:n.id,dir:normalize([n.x,n.y,n.z]),weights:Object.fromEntries(keys.map(k=>[k,w[k]])),rgb:color,sourceKind:n.numericOnly?'hypothetical-numeric':'recorded-observation',...(pigment?{m6:true,pigment}: {})};
}
export function skyMosaicField(nodes){
 const dirs=Array.from({length:7},(_,i)=>i===6?[0,1,0]:normalize([Math.cos(i*Math.PI/3)*.94,.34,Math.sin(i*Math.PI/3)*.94]));
 const groups=dirs.map(()=>[]),ordered=stableSkyOrder(nodes??[]),m6=ordered.some(n=>visualRecipe(n)?.m6);
 for(const n of ordered){const w=skyMosaicWitness(n);if(!w?.dir)continue;let k=0;for(let i=1;i<7;i++)if(dot(dirs[i],w.dir)>dot(dirs[k],w.dir))k=i;groups[k].push(w);}
 const bins=groups.map((g,i)=>{if(!g.length)return {dir:dirs[i],count:0,alpha:0,rgb:null,weights:null,ids:[]};return {dir:dirs[i],count:g.length,alpha:C(.25+.26*Math.log1p(g.length),0,.95),rgb:m6?skyLinearToRgb([0,1,2].map(k=>g.reduce((s,w)=>s+skyRgbToLinear(w.rgb)[k],0)/g.length)):[0,1,2].map(k=>g.reduce((s,w)=>s+w.rgb[k],0)/g.length),weights:Object.fromEntries(keys.map(k=>[k,g.reduce((s,w)=>s+w.weights[k],0)/g.length])),ids:g.map(w=>w.id)};});
 return {version:SKY_MOSAIC_VERSION,bins,total:bins.reduce((s,b)=>s+b.count,0),...(m6?{m6:true,pigmentVersion:M6_SKY_PIGMENT_VERSION}: {})};
}
// Pure CPU/reference directional blend. Each affinity contributes only under
// existing upper support; "mask" is projected artwork coverage, not probability.
export function sampleSky(field,direction){
 const d=normalize(direction);if(!d||d[1]<=.04)return null;
 let w=0,c=[0,0,0],m=Object.fromEntries(keys.map(k=>[k,0]));
 for(const b of field.bins){if(!b.count)continue;const v=Math.max(0,dot(d,b.dir))**7*b.alpha;if(v<=0)continue;w+=v;const color=field.m6?skyRgbToLinear(b.rgb):b.rgb;c=c.map((x,i)=>x+color[i]*v);for(const k of keys)m[k]+=b.weights[k]*v;}
 if(w<1e-5)return null;const t=C((d[1]-.04)/(.32-.04)),mask=t*t*(3-2*t)*C(w,0,.92);
 return {mask,rgb:field.m6?skyLinearToRgb(c.map(x=>x/w)):c.map(x=>x/w),weights:Object.fromEntries(keys.map(k=>[k,m[k]/w]))};
}
