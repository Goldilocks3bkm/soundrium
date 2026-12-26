// Presentation-only scheduler. Caller must always handle audio ended/error
// and visibility stop independently; this module never reads or writes audio.
const finite=Number.isFinite,C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const wrap=x=>((x%1)+1)%1;
export function createFrameGovernor({maxWalkSeconds=.20,walkStepSeconds=.05}={}){
 if(!finite(maxWalkSeconds)||maxWalkSeconds<0||!finite(walkStepSeconds)||walkStepSeconds<=0)throw new TypeError('Invalid walk policy');
 let lastTick=null,lastDraw=null,wasActive=false,forceNext=true;
 return {
  reset(){lastTick=null;lastDraw=null;wasActive=false;forceNext=true;},
  invalidate(){forceNext=true;},
  tick(timestamp,{hidden=false,modal=false,phase=0,animate=undefined,reduced=false,scorePlaying=false,scorePending=false,scorePosition=null,scoreDuration=null,scoreLocated=false,moving=false,dirty=false,dynamic=false,renderHz=30}={}){
   if(!finite(timestamp)||!finite(renderHz)||renderHz<=0)throw new TypeError('Invalid frame timestamp or rate');
   const active=!hidden&&!modal,elapsed=active&&wasActive&&lastTick!==null?Math.max(0,(timestamp-lastTick)/1000):0;
   if(active&&!wasActive)forceNext=true;
   lastTick=timestamp;wasActive=active;
   const p0=finite(phase)?C(phase):0,animateOn=animate===undefined?!reduced:!!animate;
   // Use absolute elapsed display time only in active world; never compensate
   // modal/background pause. Score display is driven by canonical cue time.
   let p=p0;
   if(scorePlaying&&scoreLocated&&finite(scorePosition)&&finite(scoreDuration)&&scoreDuration>0)p=C(scorePosition/scoreDuration);
   else if(active&&animateOn&&!scorePlaying&&!scorePending&&elapsed>0)p=wrap(p+elapsed/8);
   const walkSteps=[];
   if(active&&moving){let duration=Math.min(elapsed,maxWalkSeconds);while(duration>1e-10){const d=Math.min(duration,walkStepSeconds);walkSteps.push(d);duration-=d;}}
   // Caller flags dirty camera/content/canvas plus dynamic marker fades.
   // Draw cap affects raster only; clocks and held-input updates remain exact.
   const due=lastDraw===null||timestamp-lastDraw>=1000/renderHz-.05;
   const draw=active&&(forceNext||due&&(dirty||dynamic||moving||p!==p0));
   if(draw){lastDraw=timestamp;forceNext=false;}
   return {phase:p,elapsed,walkSteps,draw,active,forced:draw&&!due};
  }
 };
}
