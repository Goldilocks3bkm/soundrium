// W8 visual grammar, frozen before visual/field comparison.
// Independent detail32 bands determine geometry, not an inferred acoustic
// source/location/weather category. Shape, Motion, Level, H/P/R have separate
// scheduled roles. Missing detail32 has no band geometry, never coarse guesses.
export const M6_SKY_WEAVE_VERSION='soundrium.sky-weave.v2-m6';
export const M6_SKY_WEAVE_RULES=Object.freeze({
 lightShare:.78,lightProminenceRatio:.65,cloudMinimumActive:3,
 activeShare:.10,cloudMaximumShare:.55,brightnessDelta:.14
});
const finite=Number.isFinite;
const sum=a=>a.reduce((s,x)=>s+x,0),unit=x=>finite(x)&&x>=0&&x<=1;
export function m6SkyBandKind(group,peak=null){
 if(!Array.isArray(group)||group.length!==4||!group.every(unit))throw new TypeError('Invalid detail sky group');
 const mass=sum(group);if(mass<=0)return null;
 const share=Math.max(...group)/mass,active=group.filter(x=>x>=mass*M6_SKY_WEAVE_RULES.activeShare).length;
 if(peak){
  if(!(finite(peak.height)&&peak.height>0&&finite(peak.prominence)&&peak.prominence>=0&&peak.prominence<=peak.height))throw new TypeError('Invalid detail sky peak');
  return share>=M6_SKY_WEAVE_RULES.lightShare&&peak.prominence/peak.height>=M6_SKY_WEAVE_RULES.lightProminenceRatio?'light':'frost';
 }
 return active>=M6_SKY_WEAVE_RULES.cloudMinimumActive&&share<=M6_SKY_WEAVE_RULES.cloudMaximumShare?'cloud':'wind';
}
