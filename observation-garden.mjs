// The independent garden is a view of already compiled observations.
// It owns no recording, calibration, score, source playback or persistence.
export const OBSERVATION_GARDEN_VERSION='soundrium.observation-garden.v1';
export const MAX_GARDEN_POINTS=360;
const finite=Number.isFinite, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const palette=['#8d86bb','#7ba3ce','#70b7cb','#78ab98','#a8c690','#dfc273','#dba483','#b98da6'];
const vec=n=>Array.isArray(n)&&n.length===8&&n.every(v=>finite(v)&&v>=0&&v<=1+1e-8)&&Math.abs(n.reduce((a,b)=>a+b,0)-1)<1e-6;
const add=(p,a,b,c)=>[p[0]+a,p[1]+b,p[2]+c];
export function gardenDomains(world){
 const m=new Map();
 for(const n of world?.nodes??[])if(!n.notComparable&&[n.x,n.y,n.z].every(finite)&&typeof n.comparisonDomain==='string'){
  if(!m.has(n.comparisonDomain))m.set(n.comparisonDomain,{id:n.comparisonDomain,count:0});m.get(n.comparisonDomain).count++;
 }
 return [...m.values()];
}
function measurements(n,measurementById,mode){
 if(mode==='long'){
  const v=n.macroVisual;if(!v||v.sourceRange?.[0]!==n.startFrame||v.sourceRange?.[1]!==n.endFrame||v.sourceRate!==n.sourceRate)return null;
  return {shape:v.shape,level:v.level,motion:v.motion?.withinTV};
 }
 const r=measurementById?.get(n.id);
 if(!r||r.id!==n.id||r.sourceHash!==n.sourceHash||r.startFrame!==n.startFrame||r.endFrame!==n.endFrame||r.scaleMs!==n.scaleMs||r.support?.sourceRate!==n.sourceRate)return null;
 return {shape:r.shape?.valid?r.shape:null,level:r.level?.valid?r.level:null,motion:r.motion?.valid?r.motion.meanTV:null};
}
export function prepareObservationGarden(world,{domain,mode,measurementById=null,allowNumeric=false}={}){
 if(!['long','short'].includes(mode)||!world?.nodes||!Array.isArray(world.edges)||world.nodes.length>MAX_GARDEN_POINTS)throw Error('観測庭の表示上限または観測版が一致しません。');
 const domains=gardenDomains(world),selectedDomain=domain??domains[0]?.id??null;
 if(selectedDomain&&!domains.some(d=>d.id===selectedDomain))throw Error('選んだ比較領域がありません。');
 const nodes=[],ids=new Set();
 for(const n of world.nodes){
  if(n.comparisonDomain!==selectedDomain||n.notComparable)continue;
  if(n.numericOnly===true&&!allowNumeric)continue;
  if(n.numericOnly!==false&&n.numericOnly!==true)throw Error('観測の由来が不明です。');
  if(mode==='long'&&(!n.macroOnly||![5,30].includes(n.scaleSeconds))||mode==='short'&&(!n.shortOnly||![50,250].includes(n.scaleMs)))throw Error('独立尺度が一致しません。');
  if(![n.x,n.y,n.z].every(finite)||!vec(n.coarse)||ids.has(n.id))throw Error('観測庭の配置または帯域が不正です。');
  const m=measurements(n,measurementById,mode);
  if(!m)throw Error('観測庭の形と原音支持が一致しません。');
  ids.add(n.id);
  const anchor=[n.x,n.y,n.z],db=m.level?.rmsDb;
  // Exact anchor, illustrative sizes only (not physical metre/distance).
  const vigor=finite(db)?clamp((db+84)/84,0,1):null;
  const contrast=m.shape?.contrast,spread=m.shape?.temporalSpread;
  const h=finite(contrast)?0.65+clamp(contrast,0,1)*1.1:0.8;
  const bend=finite(m.motion)?clamp(m.motion,0,1)*0.6:0;
  const r=0.65+(vigor===null?0.45:vigor)*0.8;
  const crown=add(anchor,bend,h,0),petals=[];
  for(let i=0;i<8;i++){
   const mass=n.coarse[i];if(mass<=0)continue;
   const theta=i*Math.PI/4,len=r*(0.35+1.65*Math.sqrt(mass)),width=len*(.13+.12*(finite(spread)?clamp(spread,0,1):0));
   const u=Math.cos(theta),v=Math.sin(theta),tip=add(crown,len*u,.3*Math.sqrt(mass),len*v),
    a=add(crown,len*.5*u-width*v,.22,len*.5*v+width*u),b=add(crown,len*.5*u+width*v,.22,len*.5*v-width*u),ridge=add(crown,len*.43*u,.48,len*.43*v);
   petals.push({band:i,mass,color:palette[i],faces:[[crown,a,ridge],[a,tip,ridge],[tip,b,ridge],[b,crown,ridge]]});
  }
  nodes.push({id:n.id,sourceHash:n.sourceHash,startFrame:n.startFrame,endFrame:n.endFrame,anchor,crown,petals,numericOnly:n.numericOnly,measurements:{contrast:finite(contrast)?contrast:null,spread:finite(spread)?spread:null,rmsDb:finite(db)?db:null,motion:finite(m.motion)?m.motion:null},displayClamped:n.displayClamped===true});
 }
 const edges=world.edges.filter(e=>ids.has(e.a)&&ids.has(e.b)).map(e=>({a:e.a,b:e.b,d:e.d}));
 return {version:OBSERVATION_GARDEN_VERSION,mode,domain:selectedDomain,domains,nodes,edges,excluded:world.nodes.length-nodes.length,numericDemo:nodes.some(n=>n.numericOnly),limits:[35,12,35]};
}
export function projectObservationGarden(plan,{width=600,height=360,yaw=-Math.PI/4,pitch=.5,zoom=1,focus=null,selected=null}={}){
 if(!(width>0&&height>0)||![yaw,pitch,zoom].every(finite))throw Error('庭の視点が不正です。');
 const center=plan.nodes.find(n=>n.id===focus)?.anchor??[0,0,0],ca=Math.cos(yaw),sa=Math.sin(yaw),cp=Math.cos(clamp(pitch,.12,1.27)),sp=Math.sin(clamp(pitch,.12,1.27)),scale=Math.min(width/110,height/78)*clamp(zoom,.4,20);
 const project=p=>{const x=p[0]-center[0],y=p[1]-center[1],z=p[2]-center[2],u=ca*x-sa*z,v=sa*x+ca*z;return [width/2+scale*u,height*.53+scale*(sp*v-cp*y),cp*v+sp*y];};
 const objects=plan.nodes.map(n=>({id:n.id,anchor:project(n.anchor),crown:project(n.crown),selected:n.id===selected,petals:n.petals.map(p=>({...p,faces:p.faces.map(f=>f.map(project))}))})).sort((a,b)=>a.crown[2]-b.crown[2]||a.id.localeCompare(b.id));
 // Ground is explicitly an illustrative projection plane, not observed terrain.
 const floor=[[-35,-12,-35],[35,-12,-35],[35,-12,35],[-35,-12,35]].map(project);
 const lines=[];const byId=new Map(objects.map(o=>[o.id,o]));
 // Only selected-neighbour edges, exact original graph. No graph simplification.
 for(const e of plan.edges)if(e.a===selected||e.b===selected)lines.push({a:byId.get(e.a).anchor,b:byId.get(e.b).anchor,d:e.d});
 return {objects,floor,lines,scale,selected,width,height};
}
export function hitObservationGarden(projected,x,y){
 // Closest visible anchor or crown; deterministic frontward tie. List is full alternative for coincident points.
 let best=null,dist=Infinity;
 for(const o of projected.objects){const d=Math.min(Math.hypot(o.anchor[0]-x,o.anchor[1]-y),Math.hypot(o.crown[0]-x,o.crown[1]-y));if(d<=Math.max(9,Math.min(16,projected.scale*2))&&d<=dist){best=o.id;dist=d}}
 return best;
}
export function paintObservationGarden(ctx,p){
 const path=(pts,close=false)=>{ctx.beginPath();for(let i=0;i<pts.length;i++){if(i)ctx.lineTo(pts[i][0],pts[i][1]);else ctx.moveTo(pts[i][0],pts[i][1]);}if(close)ctx.closePath()};
 const dot=(a,r,fill)=>{ctx.beginPath();ctx.arc(a[0],a[1],r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()};
 ctx.clearRect(0,0,p.width,p.height);
 const bg=ctx.createLinearGradient(0,0,0,p.height);bg.addColorStop(0,'#edf4f6');bg.addColorStop(1,'#f8f2dc');ctx.fillStyle=bg;ctx.fillRect(0,0,p.width,p.height);
 path(p.floor,true);ctx.fillStyle='#e0e9d4';ctx.fill();ctx.strokeStyle='#aabbad';ctx.lineWidth=.8;ctx.stroke();
 ctx.lineWidth=1;ctx.strokeStyle='#9baba5';for(const e of p.lines){path([e.a,e.b]);ctx.stroke()}
 for(const o of p.objects){
  ctx.strokeStyle='#648b7a';path([o.anchor,o.crown]);ctx.stroke();
  const faces=o.petals.flatMap(q=>q.faces.map((f,i)=>({f,color:q.color,shade:i%2===0?.86:.56,depth:f.reduce((s,x)=>s+x[2],0)/3}))).sort((a,b)=>a.depth-b.depth);
  for(const f of faces){ctx.globalAlpha=f.shade;ctx.fillStyle=f.color;path(f.f,true);ctx.fill();}
  ctx.globalAlpha=1;dot(o.anchor,o.selected?4:2,o.selected?'#294c68':'#718f80');dot(o.crown,o.selected?4.5:2.6,'#fff7d4');
  if(o.selected){ctx.strokeStyle='#2d5470';ctx.beginPath();ctx.arc(o.crown[0],o.crown[1],9,0,Math.PI*2);ctx.stroke();}
 }
}
