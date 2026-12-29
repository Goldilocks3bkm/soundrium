// A bounded editorial landform kernel for conditional 5s/30s observations.
// Positive support only. Direction here is a local drawing orientation, not
// a measured source azimuth. Additive height is still composed by the old M6
// monotone bounded rule; contextual colour never changes an individual peak. H/P/R is deliberately excluded from the main landform kernel.
const C=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),TAU=Math.PI*2;
export function macroTerrainParameters(form,scale){
 if(![5,30].includes(scale))throw Error('conditional macro scale required');
 const radius=(scale===30?.10:.072)+(scale===30?.18:.15)*form.radius;
 const variation=form.variation??0;
 const peaks=(form.peaks??[]).filter(p=>Number.isFinite(p.band)&&Number.isFinite(p.height)&&p.band>=0&&p.band<32&&p.height>=0&&p.height<=1).slice(0,3);
 return {radius,maxAngular:radius*1.26,cosMax:Math.cos(radius*1.26),rise:form.rise*(scale===30?3.8:3.2),power:1.6+1.1*variation,variation,lean:form.lean,peaks};
}
export function macroTerrainSample(frame,p,radial){
 const cosine=C(dot(frame.radial,radial),-1,1);if(cosine<p.cosMax)return null;
 const angle=Math.acos(cosine),u=dot(frame.east,radial),v=dot(frame.north,radial),t=Math.atan2(v,u);
 const lobe=p.peaks.reduce((s,q)=>s+q.height*Math.cos(t-q.band/32*TAU),0)/Math.max(1,p.peaks.length);
 const radius=p.radius*(1+.12*p.lean*Math.cos(t)+.14*p.variation*lobe);
 if(angle>=radius)return null;
 const w=(1-(angle/radius)**2)**p.power;return {w,term:w*p.rise};
}
