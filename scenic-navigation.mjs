import {MAP_EXTENT} from './worldrium.mjs';
export const MAP_LIMIT=64;
export const SCENERY_KEY='soundrium-scenery-bookmarks-v1',SCENERY_LIMIT=48;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),finite=Number.isFinite;
export function mapPoint(x,z,sphere,w=240,h=132){
 const limit=sphere?MAP_EXTENT:MAP_LIMIT;
 return {x:(clamp(x,-limit,limit)/limit+1)*w/2,y:(1+(sphere?-1:1)*clamp(z,-limit,limit)/limit)*h/2};
}
export function worldPoint(x,y,sphere,w=240,h=132){
 const limit=sphere?MAP_EXTENT:MAP_LIMIT;
 return {x:(clamp(x/w,0,1)*2-1)*limit,z:(clamp(y/h,0,1)*2-1)*limit*(sphere?-1:1)};
}
export function viewMarker(mode,controls,position,yaw){const sphere=mode!=='off';
 if(sphere)return {x:controls.lon*MAP_EXTENT/Math.PI,z:controls.lat*2*MAP_EXTENT/Math.PI,angle:mode==='outside'?0:controls.heading,overview:mode==='outside'};
 return {x:position[0],z:position[2],angle:-yaw,overview:false};
}
const unit=(x,z)=>{const l=x* Math.PI/MAP_EXTENT,p=z*Math.PI/(2*MAP_EXTENT);return [Math.sin(l)*Math.cos(p),Math.sin(p),Math.cos(l)*Math.cos(p)]};
export function nearestScenery(nodes,point,sphere){
 let best=null,dist=Infinity;const a=sphere?unit(point.x,point.z):null;
 for(const n of nodes||[]){if(!n.valid||n.notComparable||n.visualUnsupported||!finite(n.x)||!finite(n.z)||n.zone==='sky')continue;
  const b=sphere?unit(n.x,n.z):null,d=sphere?1-(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]):(n.x-point.x)**2+(n.z-point.z)**2;
  if(d<dist){best=n;dist=d}
 }return best;
}
const vector=(a,n,max)=>Array.isArray(a)&&a.length===n&&a.every(v=>finite(v)&&Math.abs(v)<=max);
export function cleanSceneryView(s){
 if(!s||!['off','inside','outside'].includes(s.sphereMode)||!['walk','bird','map'].includes(s.view)||!finite(s.fov)||s.fov<20||s.fov>120||!vector(s.position,3,1000)||!vector(s.quaternion,4,1.2)||!vector(s.up,3,1.2)||!finite(s.yaw)||!finite(s.pitch))return null;
 const c=s.controls;
 if(!c||!['lon','lat','heading','pitch','zoom'].every(k=>finite(c[k]))||Math.abs(c.lon)>Math.PI+.01||Math.abs(c.lat)>Math.PI/2||c.zoom<.5||c.zoom>3||Math.abs(c.pitch)>Math.PI/2)return null;
 if(Math.hypot(...s.up)<.5||Math.abs(Math.hypot(...s.quaternion)-1)>.01)return null;
 return {sphereMode:s.sphereMode,view:s.view,fov:s.fov,position:s.position.slice(),quaternion:s.quaternion.slice(),up:s.up.slice(),controls:{lon:c.lon,lat:c.lat,heading:((c.heading+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI,pitch:c.pitch,zoom:c.zoom},yaw:s.yaw,pitch:s.pitch,footCamera:!!s.footCamera};
}
export function cleanScenery(row){
 if(!row||typeof row.id!=='string'||!row.id||row.id.length>100||typeof row.name!=='string'||!row.name.trim()||row.name.length>60||!finite(row.created))return null;
 const pose=cleanSceneryView(row.pose);if(!pose)return null;
 const c=row.context||{};
 if(![50,250,1000].includes(c.scale)||!['coarse','detail'].includes(c.lens)||!['garden','abstract'].includes(c.style)||typeof c.appearance!=='string'||c.appearance.length>128||typeof c.projection!=='string'||c.projection.length>128||typeof c.sources!=='string'||c.sources.length>48000||typeof c.placement!=='string'||c.placement.length>128)return null;
 return {id:row.id,name:row.name.trim(),created:row.created,pose,context:{scale:c.scale,lens:c.lens,style:c.style,appearance:c.appearance,projection:c.projection,sources:c.sources,placement:c.placement}};
}
export function readScenery(storage){
 const raw=storage.getItem(SCENERY_KEY);if(raw===null)return [];
 const v=JSON.parse(raw);if(!v||v.version!==1||!Array.isArray(v.items)||v.items.length>SCENERY_LIMIT)throw Error('景色のしおりの形式を確認できません。');
 const list=v.items.map(cleanScenery);if(list.some(v=>!v)||new Set(list.map(v=>v.id)).size!==list.length)throw Error('景色のしおりを読み込めません。');
 return list;
}
export function saveScenery(storage,row){
 const clean=cleanScenery(row);if(!clean)throw Error('この視点を保存できません。');
 const rows=readScenery(storage);if(rows.length>=SCENERY_LIMIT)throw Error('しおりは48件までです。不要なものを整理してください。');
 if(rows.some(r=>r.id===row.id))throw Error('同じしおりが既にあります。');
 const next=[clean,...rows];storage.setItem(SCENERY_KEY,JSON.stringify({version:1,items:next}));return next;
}
export function removeScenery(storage,id){
 const rows=readScenery(storage),next=rows.filter(r=>r.id!==id);
 if(next.length===rows.length)return rows;
 storage.setItem(SCENERY_KEY,JSON.stringify({version:1,items:next}));return next;
}
export function contextMatches(a,b){return ['scale','lens','style','appearance','projection','sources','placement'].every(k=>a[k]===b[k]);}
export function createMinimap(canvas){
 const ctx=canvas.getContext('2d'),w=240,h=132,dpr=2;
 canvas.width=w*dpr;canvas.height=h*dpr;
 const base=canvas.ownerDocument.createElement('canvas');base.width=canvas.width;base.height=canvas.height;
 const bc=base.getContext('2d');let cached=null,mode=null;
 function drawBase(world,sphere){
  bc.setTransform(dpr,0,0,dpr,0,0);bc.fillStyle='#dbe9df';bc.fillRect(0,0,w,h);
  bc.strokeStyle='#9cb5a77a';bc.lineWidth=.65;
  for(let i=1;i<6;i++){let x=i*w/6;bc.beginPath();bc.moveTo(x,0);bc.lineTo(x,h);bc.stroke()}
  for(let i=1;i<4;i++){let y=i*h/4;bc.beginPath();bc.moveTo(0,y);bc.lineTo(w,y);bc.stroke()}
  const dots=new Map();for(const n of world?.nodes||[]){if(!n.valid||n.notComparable||n.visualUnsupported||!finite(n.x)||!finite(n.z))continue;const p=mapPoint(n.x,n.z,sphere,w,h),k=n.zone+':'+Math.round(p.x/2)+':'+Math.round(p.y/2);if(!dots.has(k))dots.set(k,{...p,zone:n.zone,count:1});else dots.get(k).count++;}
  for(const p of dots.values()){bc.fillStyle=p.zone==='sky'?'#8376a6':p.zone==='horizon'?'#b99351':'#548568';bc.beginPath();bc.arc(p.x,p.y,Math.min(5.6,2.1+Math.log2(p.count)*.55),0,Math.PI*2);bc.fill()}
  bc.fillStyle='#36594f';bc.font='10px sans-serif';bc.textAlign='center';bc.fillText(sphere?'球面上端':'投影 −Z',w/2,11);
 }
 return {render(world,marker,sphere){
  if(!ctx||!bc)return;if(world!==cached||sphere!==mode){drawBase(world,sphere);cached=world;mode=sphere;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.drawImage(base,0,0,w,h);
  const p=mapPoint(marker.x,marker.z,sphere,w,h);
  for(const x of sphere?[p.x,p.x-w,p.x+w]:[p.x]){
   ctx.save();ctx.translate(x,p.y);
   ctx.strokeStyle='#fffef0';ctx.fillStyle='#315c50';ctx.lineWidth=2.3;
   ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.fill();ctx.stroke();
   if(!marker.overview){ctx.rotate(marker.angle);ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(5,-5);ctx.lineTo(-5,-5);ctx.closePath();ctx.fill();ctx.stroke();}
   ctx.restore();
  }
 }};
}
