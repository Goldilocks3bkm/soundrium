// A small independent specimen tray. No 3D world owner or graph is created.
const F=Number.isFinite,C=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),sum=a=>a.reduce((s,x)=>s+x,0);
const need=(v,m)=>{if(!v)throw Error(m)};
export const GRAIN_VERSION='soundrium.m12.grain-garden.v1',PAGE=32;
function parameters(r,scale,range){
 need(r.sourceHash&&r.startFrame>=range.startFrame&&r.endFrame<=range.endFrame&&r.endFrame>r.startFrame,'grain support scope');
 const level=r.level?.valid===true&&F(r.level.rms)&&r.level.rms>=0,t=r.texture,detail=t?.detail,valid=scale!==null&&r.valid===true&&t?.valid===true&&typeof r.comparisonDomain==='string'&&Array.isArray(detail)&&detail.length===32&&detail.every(v=>F(v)&&v>=0)&&Math.abs(sum(detail)-1)<=1e-6;
 const silence=level&&r.level.silence===true,luminosity=level&&F(r.level.rmsDb)?C((r.level.rmsDb+80)/80):0;
 const spectral=valid&&F(t.centroidHz)&&Array.isArray(t.support?.bandHz)&&t.support.bandHz.length===2&&t.support.bandHz.every(F)&&t.support.bandHz[1]>t.support.bandHz[0];
 const centroid=spectral?C((t.centroidHz-t.support.bandHz[0])/(t.support.bandHz[1]-t.support.bandHz[0])):null;
 const entropy=valid?C(-sum(detail.map(v=>v>0?v*Math.log(v):0))/Math.log(32)):null;
 const shape=valid&&r.shape?.valid===true&&F(r.shape.contrast)&&F(r.shape.temporalCentroid)?{contrast:C(r.shape.contrast),lean:C(r.shape.temporalCentroid)-.5}:null;
 const kind=scale===null?'residual-pearl':scale===50?'seed':'capsule';
 return {id:r.id,sourceHash:r.sourceHash,startFrame:r.startFrame,endFrame:r.endFrame,scaleMs:scale,domain:r.comparisonDomain??null,kind,status:!level?'unavailable':silence?'observed-silence':valid?'observed-texture':'level-only',validTexture:valid,levelValid:level,silence,luminosity,centroid,entropy,shape};
}
export function buildGrainGarden(m,{scaleMs=50,page=0}={}){
 need(m?.range&&[50,250,null].includes(scaleMs)&&Number.isSafeInteger(page),'grain tray parameter');
 const q=scaleMs===null?null:m.measurements.find(q=>q.scaleMs===scaleMs),rows=scaleMs===null?(m.residual50Status==='measured'&&m.residual50?[m.residual50]:[]):q?.rows??[];
 const pages=Math.ceil(rows.length/PAGE),p=C(page,0,Math.max(0,pages-1)),start=p*PAGE;
 const grains=rows.slice(start,start+PAGE).map(r=>{need(r.sourceHash===m.sourceHash&&r.scaleMs===scaleMs,'grain row evidence mismatch');if(scaleMs===null)need(r.levelOnly===true&&r.comparisonDomain===null&&r.texture===null,'grain residual profile must be Level-only');return parameters(r,scaleMs,m.range);});
 return {version:GRAIN_VERSION,scaleMs,page:p,pages,count:rows.length,start,grains,worldRevision:m.worldRevision,sourceHash:m.sourceHash,ownerId:m.ownerId,interpretation:'ordered source support specimens only; no additional world point or cross-scale distance'};
}
const n=x=>Number(x.toFixed(3)),color=(h,s,l)=>{const S=s/100,L=l/100,a=S*Math.min(L,1-L),k=n=>(n+h/30+12)%12,f=n=>L-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return '#'+[f(0),f(8),f(4)].map(v=>Math.round(C(v)*255).toString(16).padStart(2,'0')).join('');};
// Fixed-coordinate center per row, fixed scale family. Only valid texture
// profiles introduce pigment/ribs; only Level drives glow. Plain matte
// grains preserve silence; an unavailable observation has no specimen.
export function grainGardenSvg(tray,{selected=-1,prefix='grain0'}={}){
 need(/^[a-zA-Z0-9_-]+$/.test(prefix),'grain prefix');
 const cols=Math.min(8,Math.max(1,tray.grains.length)),rows=Math.max(1,Math.ceil(tray.grains.length/cols)),W=cols*104+28,H=rows*94+32;
 const defs=[],shapes=[];
 for(let i=0;i<tray.grains.length;i++){
  const g=tray.grains[i],x=66+(i%cols)*104,y=59+Math.floor(i/cols)*94,idx=tray.start+i,sel=idx===selected,base=prefix+'-'+i;
  const bright=g.luminosity,h=g.centroid===null?160:205-135*g.centroid,s=g.validTexture?32+30*(1-(g.entropy??.5)):10,l=g.silence?79:48+28*bright;
  const fill=g.silence?'#d9ddd4':color(h,s,l),highlight=color(h,Math.min(64,s+10),Math.min(96,l+22)),outline=color(h,Math.max(12,s*.7),Math.max(28,l-19));
  const width=g.kind==='seed'?13:g.kind==='capsule'?18:10,height=g.kind==='seed'?22:g.kind==='capsule'?32:11,hh=height*(g.shape?1+.25*g.shape.contrast:1),lean=g.shape?g.shape.lean*9:0;
  defs.push(`<radialGradient id="${base}"><stop stop-color="${highlight}"/><stop offset=".62" stop-color="${fill}"/><stop offset="1" stop-color="${outline}"/></radialGradient>`);
  let glyph='';if(g.levelValid){
   if(!g.silence&&bright>0)glyph+=`<ellipse cy="-${n(hh*.35)}" rx="${n(width*(1.15+bright*.32))}" ry="${n(hh*.67)}" fill="${color(h,60,80)}" opacity="${n(.05+bright*.18)}"/>`;
   const paint=g.silence?fill:`url(#${base})`;
   if(g.kind==='seed')glyph+=`<path d="M0 0 Q-${width} -${n(hh*.19)} -${n(width*.83)} -${n(hh*.62)} Q-${n(width*.57)} -${hh} ${n(lean)} -${n(hh*1.08)} Q${n(width*.75)} -${hh} ${width} -${n(hh*.53)} Q${width} -${n(hh*.13)} 0 0Z" fill="${paint}" stroke="${outline}" stroke-width="1"/>`;
   else if(g.kind==='capsule')glyph+=`<path d="M-${n(width*.55)} 0 Q-${width} -${n(hh*.1)} -${width} -${n(hh*.49)} Q-${width} -${hh} ${n(lean)} -${hh} Q${width} -${hh} ${width} -${n(hh*.49)} Q${width} -${n(hh*.1)} ${n(width*.55)} 0Z" fill="${paint}" stroke="${outline}" stroke-width="1"/>`;
   else glyph+=`<path d="M0 0 C-${width} 0 -${width} -${n(hh*.62)} 0 -${hh} C${width} -${n(hh*.62)} ${width} 0 0 0Z" fill="${paint}" stroke="${outline}" stroke-width="1"/>`;
   if(g.validTexture&&!g.silence){const ribs=2+Math.round((g.entropy??0)*4);for(let j=1;j<=ribs;j++){const p=j/(ribs+1),z=-hh*p;glyph+=`<path d="M-${n(width*.72)} ${n(z+2)} Q${n(lean*.3)} ${n(z-4)} ${n(width*.72)} ${n(z+2)}" fill="none" stroke="${highlight}" stroke-width=".7" opacity=".62"/>`;}}
  }
  shapes.push(`<g data-grain-index="${idx}" role="button" aria-label="観測窓 ${idx+1}" tabindex="0" transform="translate(${x} ${y})"><rect x="-45" y="-45" width="90" height="85" rx="13" fill="${sel?'#e8ddbd':'#eef1e5'}" stroke="${sel?'#bd8f55':'#d4dfd1'}" stroke-width="${sel?2:1}"/><ellipse cy="4" rx="26" ry="6.5" fill="#ced9c6" opacity=".6"/>${glyph}<text y="25" text-anchor="middle" font-size="11" fill="#4d675c">${idx+1} · ${g.status==='observed-silence'?'無音':g.status==='level-only'?'Level':g.status==='unavailable'?'未観測':tray.scaleMs+'ms'}</text></g>`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="独立短時間観測の小庭" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs.join('')}</defs><rect width="${W}" height="${H}" rx="15" fill="#fbfaf2" stroke="#cad7c8"/>${shapes.join('')}</svg>`;
}
