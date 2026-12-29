// Distant geometric glyphs, clearly identified in the UI as mere presence
// markers. All remain attached to their exact numeric owner. No missing
// parameter is displayed as a measured shape. Selected owner upgrades to
// real motif geometry within the same renderer allowance.
const colors={bamboo:[.73,.56,.36],green:[.58,.76,.43],rhythm:[.51,.80,.77],RR:[.60,.78,.61],DET:[.33,.60,.54],LAM:[.82,.71,.48],prev:[.47,.71,.82],med:[.88,.77,.49],within:[.53,.79,.68],between:[.80,.82,.58]};
export function markerTriangleCost(kind){return {'bamboo-shoot':2,'rhythm-chimes':6,'return-weave':7,'prediction-fork':4,'motion-strata':4}[kind]??Infinity;}
export function drawAcousticMarker({kind,parameters,local,triangle}){
 const p=(x,z)=>local(x,.055,z),tri=(a,b,c,color,part)=>triangle(p(...a),p(...b),p(...c),color,part);
 function diamond(x,z,w,h,col,part){tri([x-w,z],[x,z-h],[x+w,z],col,part);tri([x-w,z],[x+w,z],[x,z+h],col,part);}
 function bar(x,z,w,h,col,part){tri([x-w,z-h],[x+w,z-h],[x-w,z+h],col,part);tri([x+w,z-h],[x+w,z+h],[x-w,z+h],col,part);}
 if(kind==='bamboo-shoot'){tri([-.24,.25],[.24,.25],[0,-.22],colors.bamboo,'marker-body');tri([-.09,-.05],[.09,-.05],[0,-.34],colors.green,'marker-tip');}
 else if(kind==='rhythm-chimes'){for(let j=0;j<3;j++)diamond((j-1)*.23,0,.095,.17,colors.rhythm,'marker-bell-'+j);}
 else if(kind==='return-weave'){
  for(let j=0;j<3;j++)tri([(j-1)*.20-.08,.09],[(j-1)*.20+.08,.09],[(j-1)*.20,-.22],colors.RR,'marker-aperture-'+j);
  if((parameters.braidSteps??0)>0)bar(-.10,.16,.23,.035,colors.DET,'marker-braid');
  if((parameters.shelfSteps??0)>0)bar(.15,.25,.15,.035,colors.LAM,'marker-shelf');
 }else if(kind==='prediction-fork'){
  if(parameters.previousError!==null)diamond(-.17,-.03,.11,.23,colors.prev,'marker-prev');
  if(parameters.medianError!==null)diamond(.17,.08,.13,.13,colors.med,'marker-med');
 }else if(kind==='motion-strata'){
  if(parameters.withinTV!==null)bar(0,-.10,.30,.065,colors.within,'marker-within');
  if(parameters.betweenH!==null)bar(.05,.13,.30,.065,colors.between,'marker-between');
 }else throw Error('unknown marker family');
}
