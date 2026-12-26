// Camera-facing observation glyph. No 3D location/direction/geometry of the audio is inferred.
import {stereoDistance,STEREO_VERSION} from './stereo-observer.mjs';
export const STEREO_VISUAL_VERSION='soundrium.stereo-visual.v1';
export const MAX_STEREO_GLYPHS=360;
const finite=Number.isFinite,C=(x,a,b)=>Math.min(b,Math.max(a,x));
const colors=Object.freeze({ch0:'#397c75',ch1:'#b77a38',ink:'#415a57',paper:'#fffaf0',muted:'#87938f'});
const nullGlyph=(reason,status='unavailable')=>({version:STEREO_VISUAL_VERSION,visible:false,status,reason,physicalLocalization:false});
const localPoint=(x,y)=>[x,y];
function leaf(sign,width,s){const cx=sign*.43*s,b=.18*s,t=-.72*s;return {width,channel:sign<0?0:1,color:sign<0?colors.ch0:colors.ch1,
 path:[['M',cx,b],['C',cx-width,b-.25*s,cx-width,t+.32*s,cx,t],['C',cx+width,t+.32*s,cx+width,b-.25*s,cx,b],['Z']],tip:localPoint(cx,t),base:localPoint(cx,b)};}
/** Exact selected-ID camera-facing layout in screen pixels. It never moves the existing anchor. */
export function makeStereoGlyph(o,{selectedId,anchor,viewport,size=48}={}){
 if(typeof selectedId!=='string'||!o||o.id!==selectedId||anchor?.id!==selectedId)return nullGlyph('stale-selection','stale');
 if(!anchor.visible||!finite(anchor.x)||!finite(anchor.y)||!finite(viewport?.width)||!finite(viewport?.height)||viewport.width<=0||viewport.height<=0)return nullGlyph('anchor not visible','hidden');
 const s=C(finite(size)?size:48,26,88),extent={left:1.35*s,right:1.35*s,top:1.02*s,bottom:1.16*s};
 if(anchor.x-extent.left<0||anchor.x+extent.right>viewport.width||anchor.y-extent.top<0||anchor.y+extent.bottom>viewport.height)return nullGlyph('glyph outside viewport','hidden');
 const common={version:STEREO_VISUAL_VERSION,visible:true,id:o.id,anchor:{id:anchor.id,x:anchor.x,y:anchor.y},size:s,extent,physicalLocalization:false,interpretation:'記録チャンネルの比率と相互積。物理方向・音源距離ではない。'};
 if(o.version!==STEREO_VERSION)return nullGlyph('unsupported observer version');
 if(o.valid!==true){
  if(o.reason==='observed silence'&&o.moments?.E0===0&&o.moments?.E1===0&&o.moments?.C===0&&o.rms0===0&&o.rms1===0)return {...common,status:'observed-silence',reason:'両チャンネル実測ゼロ',leaves:[],bridge:null,metrics:null,marker:{kind:'silence',radius:.26*s}};
  return {...common,status:'unavailable',reason:o.reason||'Stereo観測未定義',leaves:[],bridge:null,metrics:null,marker:{kind:'undefined',radius:.25*s}};
 }
 if(stereoDistance(o,o)!==0)return nullGlyph('invalid stereo observation');
 const p0=C((1-o.balance)/2,0,1),p1=1-p0,join=C((o.crossShare+1)/2,0,1),e=.66*s,gap=e*(1-join),yy=.37*s;
 const leaves=[leaf(-1,.54*s*p0,s),leaf(1,.54*s*p1,s)];
 for(const l of leaves)if(l.width<=1e-12){l.path=[];l.zero=true;}else l.zero=false;
 // Join is an editorial visualization of normalized uncentred cross moment,
 // not coherence, source separation, propagation delay, or a graph edge.
 const bridge={joined:gap<=1e-12,gapPx:2*gap,joinFraction:join,color:colors.ink,width:1.8,segments:[{from:[-e,yy],to:[-gap,yy]},{from:[gap,yy],to:[e,yy]}],endpoints:[[-e,yy],[e,yy]]};
 return {...common,status:'measured',reason:null,leaves,bridge,marker:null,metrics:{channel0Share:p0,channel1Share:p1,balance:o.balance,crossShare:o.crossShare,correlation:o.correlation,midShare:o.midShare,sideShare:o.sideShare},labels:[{x:-.75*s,y:.65*s,text:`ch0 ${Math.round(p0*100)}%`},{x:.15*s,y:.65*s,text:`ch1 ${Math.round(p1*100)}%`},{x:0,y:.88*s,text:`相互積比 ${o.crossShare>=0?'+':''}${o.crossShare.toFixed(2)}`} ]};
}
/** Optional bounded world overlay. Keeps supplied observation order/anchors and hides offscreen slots. No reflow. */
export function makeStereoGlyphs(observations,{anchorFor,viewport,size=32,limit=MAX_STEREO_GLYPHS}={}){
 if(!Array.isArray(observations)||typeof anchorFor!=='function'||!Number.isSafeInteger(limit)||limit<0||limit>MAX_STEREO_GLYPHS)throw TypeError('invalid stereo world overlay');
 const seen=new Set(),glyphs=[];let omitted=0;for(const o of observations){if(!o||typeof o.id!=='string'||seen.has(o.id))throw TypeError('duplicate or missing Stereo ID');seen.add(o.id);if(glyphs.length>=limit){omitted++;continue;}glyphs.push(makeStereoGlyph(o,{selectedId:o.id,anchor:anchorFor(o.id),viewport,size}));}return {version:STEREO_VISUAL_VERSION,glyphs,omitted,total:observations.length};
}
function trace(ctx,path){ctx.beginPath();for(const [op,...p] of path){if(op==='M')ctx.moveTo(...p);else if(op==='C')ctx.bezierCurveTo(...p);else if(op==='Z')ctx.closePath();}}
function line(ctx,a,b,color,w=1.3){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();}
function ring(ctx,x,y,r,stroke,fill=null){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);if(fill){ctx.fillStyle=fill;ctx.fill();}ctx.strokeStyle=stroke;ctx.lineWidth=1.2;ctx.stroke();}
/** CPU canvas renderer or shared GPU texture painter. Coordinates can be overridden for an atlas cell. */
export function paintStereoGlyph(ctx,g,{originX=g?.anchor?.x,originY=g?.anchor?.y,labels=true}={}){
 if(!g?.visible||g.version!==STEREO_VISUAL_VERSION||!finite(originX)||!finite(originY))return false;const s=g.size;
 ctx.save();try{ctx.translate(originX,originY);ctx.lineCap='round';ctx.lineJoin='round';
  if(g.status==='measured'){
   for(const l of g.leaves){if(l.zero){ring(ctx,l.base[0],l.base[1],.038*s,l.color,colors.paper);continue;}trace(ctx,l.path);ctx.fillStyle=l.color;ctx.globalAlpha=.78;ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle=colors.ink;ctx.lineWidth=.8;ctx.stroke();line(ctx,l.base,l.tip,colors.paper,1);}
   for(const seg of g.bridge.segments)line(ctx,seg.from,seg.to,g.bridge.color,g.bridge.width);for(const [x,y] of g.bridge.endpoints)ring(ctx,x,y,.037*s,g.bridge.color,colors.paper);
   if(labels){ctx.fillStyle=colors.ink;ctx.font=`${Math.max(9,Math.round(.18*s))}px sans-serif`;ctx.textAlign='left';for(const l of g.labels.slice(0,2))ctx.fillText(l.text,l.x,l.y);ctx.textAlign='center';ctx.fillText(g.labels[2].text,0,g.labels[2].y);}
  }else if(g.status==='observed-silence'){ring(ctx,0,0,g.marker.radius,colors.muted,colors.paper);line(ctx,[-.17*s,0],[.17*s,0],colors.muted);if(labels){ctx.fillStyle=colors.ink;ctx.font='11px sans-serif';ctx.textAlign='center';ctx.fillText('両ch実測ゼロ',0,.7*s);}}
  else{line(ctx,[-.15*s,-.15*s],[.15*s,.15*s],colors.muted);line(ctx,[-.15*s,.15*s],[.15*s,-.15*s],colors.muted);if(labels){ctx.fillStyle=colors.ink;ctx.font='11px sans-serif';ctx.textAlign='center';ctx.fillText('Stereo未定義',0,.7*s);}}
  return true;
 }finally{ctx.restore();}
}
