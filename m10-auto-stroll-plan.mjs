// Pure display navigation. Coordinates, terrain and measurement records are
// read-only. Route certification refers to illustrative visible terrain only,
// never physical geography or an acoustic distance. Fail closed on a gap.
export const AUTO_STROLL_VERSION='soundrium.auto-stroll.v1';
const finite=Number.isFinite,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const PI=Math.PI,TAU=2*PI,wrap=x=>((x+PI)%TAU+TAU)%TAU-PI;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const freeze=x=>Object.freeze(x);
const RULES=freeze({supportFloor:.008,dryMargin:.02,sampleStep:.2,clearance:.22,maxSlope:.85,eyeHeight:2.45,viewDistance:3.7,maxSegment:28,maxRouteLength:100,maxStops:6,maxCandidates:24,maxNodes:360,speed:1.35,maxTurnRate:1.1,dwellSeconds:3.5});
export const AUTO_STROLL_RULES=RULES;
const vector=p=>p&&['x','y','z'].every(k=>finite(p[k]));
const eligible=n=>n?.valid===true&&!n.notComparable&&!n.visualUnsupported&&!n.numericOnly&&['ground','horizon'].includes(n.zone)&&typeof n.id==='string'&&n.id.length>0&&finite(n.x)&&finite(n.z);
const poseValid=p=>vector(p)&&finite(p.yaw)&&finite(p.pitch);
const makePose=(p,yaw,pitch)=>freeze({...p,yaw:wrap(yaw),pitch:clamp(pitch,-1.25,1.25)});
function probe(terrain,x,z){
 const t=terrain?.userData??terrain;
 if(!t||typeof t.heightAt!=='function'||typeof t.supportAt!=='function'||!finite(t.waterLevel))return null;
 const extent=finite(t.worldHalfExtent)?Math.min(64,t.worldHalfExtent):35;
 if(!finite(x)||!finite(z)||Math.abs(x)>extent-RULES.clearance||Math.abs(z)>extent-RULES.clearance)return null;
 try{
  let center=null;
  for(const [dx,dz] of [[0,0],[RULES.clearance,0],[-RULES.clearance,0],[0,RULES.clearance],[0,-RULES.clearance]]){
   const X=x+dx,Z=z+dz,h=t.heightAt(X,Z),support=t.supportAt(X,Z),guard=typeof t.guardAt==='function'?t.guardAt(X,Z):null;
   if(!finite(h)||!finite(support)||support<=RULES.supportFloor||h<=t.waterLevel+RULES.dryMargin||(guard!==null&&guard!==0))return null;
   if(center===null)center=h;else if(Math.abs(h-center)>RULES.maxSlope*RULES.clearance)return null;
  }
  return {x,y:center+RULES.eyeHeight,z};
 }catch{return null}
}
function breakpoints(terrain,a,b){
 // M6/R3 terrain's height, support and guard fields are each piecewise
 // linear on the sampled triangular mesh. Include every X/Z grid crossing
 // and cell diagonal crossing for the center and clearance probes. At these
 // knots all field extrema and directional changes are exposed.
 const t=terrain?.userData??terrain,g=t?.terrainComposition?.grid;
 const distance=dist(a,b),dense=Math.ceil(distance/.025),knots=[0,1];
 // A denser fallback (other terrain families do not expose their grid).
 for(let i=1;i<dense;i++)knots.push(i/dense);
 if(g&&finite(g.extent)&&finite(g.delta)&&g.delta>0&&g.delta<=10&&Number.isSafeInteger(g.side)&&g.side>=2&&g.side<=512){
  const crossing=(from,to,origin)=>{
   const d=to-from;if(Math.abs(d)<1e-12)return;
   const lo=Math.ceil((Math.min(from,to)-origin)/g.delta),hi=Math.floor((Math.max(from,to)-origin)/g.delta);
   for(let k=lo;k<=hi;k++){const q=(origin+k*g.delta-from)/d;if(q>0&&q<1)knots.push(q);}
  };
  for(const [dx,dz] of [[0,0],[RULES.clearance,0],[-RULES.clearance,0],[0,RULES.clearance],[0,-RULES.clearance]]){
   crossing(a.x+dx,b.x+dx,-g.extent);crossing(a.z+dz,b.z+dz,-g.extent);
   crossing(a.x+a.z+dx+dz,b.x+b.z+dx+dz,-2*g.extent);
  }
 }
 // Merge nearly identical crossings to avoid division by roundoff-distance.
 return knots.sort((a,b)=>a-b).filter((v,i,arr)=>i===0||v-arr[i-1]>1e-8);
}
function path(terrain,a,b){
 const d=dist(a,b);if(!finite(d)||d>RULES.maxSegment||d<1e-6)return null;
 const dx=b.x-a.x,dz=b.z-a.z,steps=Math.ceil(d/RULES.sampleStep),points=[];
 const at=f=>probe(terrain,a.x+dx*f,a.z+dz*f);
 let prev=null;
 for(const f of breakpoints(terrain,a,b)){
  const p=at(f);if(!p||prev&&Math.abs(p.y-prev.y)>dist(prev,p)*RULES.maxSlope+1e-8)return null;
  prev=p;
 }
 // Keep evenly spaced points for constant-speed interpolation. The denser
 // proof knots are not waypoints and must not alter physical pacing.
 for(let i=0;i<=steps;i++){const p=at(i/steps);if(!p)return null;points.push(freeze(p));}
 return freeze({distance:d,points:freeze(points)});
}
function aim(from,to){const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y;return {yaw:wrap(Math.atan2(-dx,-dz)),pitch:clamp(Math.atan2(dy,Math.hypot(dx,dz)),-1.25,1.25)};}
function noPlan(reason,revision,pose){return freeze({version:AUTO_STROLL_VERSION,mode:'flat-ground',revision,ready:false,reason,start:poseValid(pose)?makePose({x:pose.x,y:pose.y,z:pose.z},pose.yaw,pose.pitch):null,stops:freeze([]),distance:0});}
export function planAutoStroll({nodes=[],getVisiblePosition,terrain,pose,revision,mode='flat-ground',maxStops=RULES.maxStops}={}){
 if(mode!=='flat-ground')return noPlan('unsupported-view',revision,pose);
 if(typeof revision!=='string'||!revision||!poseValid(pose)||typeof getVisiblePosition!=='function'||!Array.isArray(nodes)||!Number.isSafeInteger(maxStops)||maxStops<1||maxStops>RULES.maxStops)return noPlan('invalid-context',revision,pose);
 // Avoid pretending an unsupported starting point is connected. User must
 // manually land/walk on a supported dry part of this illustrative terrain.
 const start=probe(terrain,pose.x,pose.z);
 if(!start||Math.abs(start.y-pose.y)>.18)return noPlan('start-not-supported-ground',revision,pose);
 if(nodes.length>RULES.maxNodes)return noPlan('too-many-nodes',revision,pose);
 const seen=new Set(),duplicates=new Set();
 for(const n of nodes)if(n?.id){if(seen.has(n.id))duplicates.add(n.id);seen.add(n.id);}
 const candidates=[];
 for(const n of nodes){
  if(!eligible(n)||duplicates.has(n.id))continue;
  let target;try{target=getVisiblePosition(n)}catch{continue;}
  if(!vector(target)||Math.hypot(n.x-target.x,n.z-target.z)>RULES.viewDistance)continue;
  if(!probe(terrain,n.x,n.z))continue;
  const around=[];
  // Fixed angular samples plus current-facing direction do not fabricate new
  // observations. Only camera positions are generated around visible marks.
  for(let i=0;i<8;i++){
   const a=i*TAU/8,p=probe(terrain,n.x+RULES.viewDistance*Math.cos(a),n.z+RULES.viewDistance*Math.sin(a));
   if(p)around.push({...p,index:i});
  }
  if(around.length)candidates.push({id:n.id,target:freeze({x:target.x,y:target.y,z:target.z}),around});
 }
 if(!candidates.length)return noPlan('no-supported-visible-stops',revision,pose);
 let at=start,distance=0;
 const visited=new Set(),stops=[];
 while(stops.length<maxStops&&distance<RULES.maxRouteLength){
  const choices=[];
  for(const c of candidates)if(!visited.has(c.id))for(const p of c.around)choices.push({c,p,d:dist(at,p)});
  choices.sort((a,b)=>a.d-b.d||cmp(a.c.id,b.c.id)||a.p.index-b.p.index);
  let selected=null;
  for(const x of choices.filter(x=>x.d>=.45&&x.d<=RULES.maxSegment).slice(0,RULES.maxCandidates)){
   if(distance+x.d>RULES.maxRouteLength)continue;
   const route=path(terrain,at,x.p);if(!route)continue;
   selected={...x,route};break;
  }
  if(!selected)break;
  const {c,p,route}=selected;visited.add(c.id);distance+=route.distance;
  const angle=aim(p,c.target);
  stops.push(freeze({id:c.id,target:c.target,pose:makePose({x:p.x,y:p.y,z:p.z},angle.yaw,angle.pitch),distance:route.distance,points:route.points,dwellSeconds:RULES.dwellSeconds}));at=p;
 }
 if(!stops.length)return noPlan('no-continuous-supported-route',revision,pose);
 return freeze({version:AUTO_STROLL_VERSION,mode:'flat-ground',revision,ready:true,reason:null,start:makePose({x:pose.x,y:pose.y,z:pose.z},pose.yaw,pose.pitch),stops:freeze(stops),distance,estimatedSeconds:distance/RULES.speed+stops.length*(RULES.dwellSeconds+PI/RULES.maxTurnRate)});
}
const turn=(a,b,dt)=>wrap(a+clamp(wrap(b-a),-RULES.maxTurnRate*dt,RULES.maxTurnRate*dt));
const pitchToward=(a,b,dt)=>a+clamp(b-a,-RULES.maxTurnRate*dt,RULES.maxTurnRate*dt);
function poseMatches(a,b){return poseValid(a)&&poseValid(b)&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.05&&Math.abs(wrap(a.yaw-b.yaw))<.03&&Math.abs(a.pitch-b.pitch)<.03;}
// Caller must feed *actual* camera pose and current terrain each frame. Pause
// is explicit and never resumes on its own; external input ends this tour.
export function createAutoStrollController({plan,terrain}={}){
 if(plan?.version!==AUTO_STROLL_VERSION||plan.ready!==true||!Array.isArray(plan.stops)||!plan.stops.length)throw Error('Verified supported plan required');
 let state='ready',reason=null,index=0,along=0,hold=0,pose=plan.start,action='walk';
 const snapshot=()=>freeze({state,reason,index,action,pose,visited:index,total:plan.stops.length});
 function stop(why='manual'){if(state!=='complete'){state='stopped';reason=why;}return snapshot();}
 function check(p,revision){return revision===plan.revision&&poseMatches(p,pose)&&!!probe(terrain,p.x,p.z);}
 function start({pose:p,revision}={}){if(state!=='ready'||!check(p,revision))return stop('context-changed');state='running';return snapshot();}
 function pause(){if(state==='running')state='paused';return snapshot();}
 function resume({pose:p,revision}={}){if(state!=='paused')return snapshot();if(!check(p,revision))return stop('context-changed');state='running';return snapshot();}
 function tick({dt=0,pose:p,revision,manual=false,inputBlocked=false}={}){
  if(manual)return stop('manual-input');
  if(state!=='running')return snapshot();
  if(inputBlocked)return pause();
  if(!finite(dt)||dt<0||!check(p,revision))return stop('context-changed');
  // Don't catch up after a stalled/background frame. The actual path advances
  // by no more than a quarter second, no teleport.
  dt=Math.min(.25,dt);if(!dt)return snapshot();
  const target=plan.stops[index],points=target.points;
  if(action==='walk'){
   const next=Math.min(target.distance,along+RULES.speed*dt),t=next/target.distance*(points.length-1),i=Math.min(points.length-2,Math.floor(t)),v=t-i;
   const q=probe(terrain,points[i].x+(points[i+1].x-points[i].x)*v,points[i].z+(points[i+1].z-points[i].z)*v);
   if(!q||dist(pose,q)>RULES.speed*dt+1e-6||Math.abs(q.y-pose.y)>RULES.maxSlope*dist(pose,q)+.18||!path(terrain,pose,q))return stop('support-changed');
   const angle=aim(pose,{...q,y:pose.y});pose=makePose(q,turn(pose.yaw,angle.yaw,dt),pitchToward(pose.pitch,-.08,dt));along=next;
   if(next>=target.distance-1e-8)action='look';
  }else{
   pose=makePose({x:pose.x,y:pose.y,z:pose.z},turn(pose.yaw,target.pose.yaw,dt),pitchToward(pose.pitch,target.pose.pitch,dt));
   if(Math.abs(wrap(pose.yaw-target.pose.yaw))<1e-6&&Math.abs(pose.pitch-target.pose.pitch)<1e-6)hold+=dt;
   if(hold>=target.dwellSeconds){index++;along=hold=0;action='walk';if(index>=plan.stops.length)state='complete';}
  }
  return snapshot();
 }
 return freeze({start,pause,resume,stop,tick,snapshot});
}
