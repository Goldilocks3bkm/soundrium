import * as THREE from './vendor/three.module.min.js';

// The sky dome is a visual environment. All observation modulation comes only
// from comparable upper nodes. Neutral sky/ground colours are presentation.
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), finite=Number.isFinite;
const mix=(a,b,t)=>a+(b-a)*t;
const skyNode=n=>n?.zone==='sky'&&n.valid===true&&!n.notComparable&&[n.x,n.y,n.z].every(finite)&&n.y>3;
function palette(n,abstract){
 const p=finite(n.palette)?C(n.palette):.5;
 const tex=n.geometry??{},entropy=finite(tex.spectralEntropy)?C(tex.spectralEntropy):.5;
 return new THREE.Color().setHSL((abstract?.50+.40*p:.08+.68*p)%1,abstract?.55:.41+.14*(1-entropy),abstract?.63:.69+.07*entropy);
}
function envelope(shape,u){
 const e=shape?.relativeRms;if(!Array.isArray(e)||!e.length)return null;
 const t=C(u)*(e.length-1),i=Math.floor(t),j=Math.min(e.length-1,i+1);
 return finite(e[i])&&finite(e[j])?C(mix(e[i],e[j],t-i)):null;
}
function motionAt(m,u){
 const a=m?.trajectory;if(!Array.isArray(a)||a.length<2||!finite(a[0]?.t)||!finite(a.at(-1)?.t)||u<a[0].t||u>a.at(-1).t)return null;
 const i=a.findIndex(v=>v.t>=u);if(i<0)return null;const l=a[Math.max(0,i-1)],r=a[i],t=l===r?0:(u-l.t)/(r.t-l.t);
 if(!finite(t))return null;
 return {centroid:finite(l.centroid)&&finite(r.centroid)?mix(l.centroid,r.centroid,t):null,
 tv:finite(l.tv)&&finite(r.tv)?mix(l.tv,r.tv,t):null,reference:finite(a[0].centroid)?a[0].centroid:null};
}
function bins(nodes,abstract){
 const dirs=Array.from({length:7},(_,i)=>{
    const a=i*Math.PI/3;return i===6?new THREE.Vector3(0,1,0):new THREE.Vector3(Math.cos(a)*.94,.34,Math.sin(a)*.94).normalize();
 });
 const groups=dirs.map(()=>[]);
 for(const n of nodes){const v=new THREE.Vector3(n.x,n.y,n.z).normalize();let k=0;
  for(let j=1;j<7;j++)if(dirs[j].dot(v)>dirs[k].dot(v))k=j;groups[k].push(n);}
 const fields=groups.map(g=>{
  if(!g.length)return new THREE.Vector4(0,0,0,0);
  const c=g.reduce((out,n)=>out.add(palette(n,abstract)),new THREE.Color(0,0,0)).multiplyScalar(1/g.length);
  return new THREE.Vector4(c.r,c.g,c.b,C(.25+.26*Math.log1p(g.length),0,.95));
 });
 const composition=groups.map(g=>{
  let h=0,p=0,r=0,k=0;
  for(const n of g){const v=n.observers?.morphology;
   if(v&&[v.H,v.P,v.R].every(finite)&&[v.H,v.P,v.R].every(x=>x>=0)&&Math.abs(v.H+v.P+v.R-1)<.025){h+=v.H;p+=v.P;r+=v.R;k++;}}
  return k?new THREE.Vector4(h/k,p/k,r/k,k/g.length):new THREE.Vector4(0,0,0,0);
 });
 const temporal=groups.map(()=>new THREE.Vector4(0,0,0,0));
 function update(phase){
  const u=finite(phase)?C(phase):0;
  for(let i=0;i<groups.length;i++){
   let bright=0,nb=0,move=0,spread=0,nm=0,open=0,no=0;
   for(const n of groups[i]){
    const e=envelope(n.observers?.shape,u);
    if(finite(n.rmsDb)){bright+=C((n.rmsDb+65)/60)*(e===null?1:.15+.85*e);nb++;}
    if(e!==null){open+=e;no++;}
    const m=motionAt(n.observers?.motion,u);
    if(m&&m.centroid!==null&&m.reference!==null&&m.tv!==null){move+=C(m.centroid-m.reference,-.5,.5);spread+=C(m.tv*2.5);nm++;}
   }
   temporal[i].set(nb?bright/nb:0,nm?move/nm:0,nm?spread/nm:0,no?open/no:0);
  }
 }
 update(0);return {dirs,fields,composition,temporal,update};
}
export function buildAtmosphere(world,style='garden'){
 const group=new THREE.Group();group.name='Atmosphere / sky-only direction field';
 const abstract=style==='abstract', nodes=(world?.nodes??[]).filter(skyNode), b=bins(nodes,abstract);
 const mat=new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,
  uniforms:{uTop:{value:new THREE.Color(abstract?'#243653':'#84a9c3')},
   uHorizon:{value:new THREE.Color(abstract?'#a49bbd':'#f1dbcb')},uBottom:{value:new THREE.Color(abstract?'#b5adc8':'#e8ddcf')},
   uDir:{value:b.dirs},uField:{value:b.fields},uComp:{value:b.composition},uTemporal:{value:b.temporal},uAbstract:{value:abstract?1:0}},
  vertexShader:`varying vec3 vRay;void main(){vRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`
   varying vec3 vRay;
   uniform vec3 uTop,uHorizon,uBottom,uDir[7];uniform vec4 uField[7],uComp[7],uTemporal[7];uniform float uAbstract;
   float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
   float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
     return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
        mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
   void main(){
    vec3 d=normalize(vRay);float h=smoothstep(-.12,.90,d.y);
    vec3 c=mix(uHorizon,uTop,pow(h,.8));c=mix(c,uBottom,1.-smoothstep(-.92,-.24,d.y));
    // Every term below is evaluated only where an upper observation bin has support.
    vec3 f=vec3(0.);float w=0.;vec4 hp=vec4(0.),tm=vec4(0.);
    for(int i=0;i<7;i++){
      float k=pow(max(0.,dot(d,uDir[i])),7.)*uField[i].a;
      f+=uField[i].rgb*k;hp+=uComp[i]*uComp[i].a*k;tm+=uTemporal[i]*k;w+=k;
    }
    float mask=smoothstep(.04,.32,d.y)*clamp(w,0.,.92);
    if(w>.00001){
      vec3 pig=f/w; hp/=w;tm/=w;
      c=mix(c,pig,mask*.70);
      // Ribbon contours / suspended film, not real cloud or sound-source locations.
      vec3 q=d*vec3(3.1,8.5,3.1)+vec3(tm.y*2.,0.,tm.y*.7);
      float n=noise(q)*.72+noise(q*2.25)*.28;
      float ribbon=1.-smoothstep(.035,.15,abs(n-.54));
      float veil=smoothstep(.37,.76,noise(q*.78));
      float grain=noise(d*53.);
      float fleck=smoothstep(.88,.96,noise(d*118.))*smoothstep(.22,.55,d.y);
      float aH=hp.x*mask, aP=hp.y*mask, aR=hp.z*mask;
      vec3 lit=mix(pig,vec3(.94,.83,.67),.42+tm.x*.36);
      // H continuity -> ribbons; P proportion -> local bright flecks;
      // R residual -> frosted veil. No HPR support means all three are zero.
      c=mix(c,lit,aH*ribbon*(.22+.30*tm.w));
      c=mix(c,lit,aP*fleck*(.30+.45*tm.x));
      c=mix(c,mix(pig,uHorizon,.58),aR*veil*(.25+.15*grain));
      // Measured motion can pull the colour film along its local projected direction.
      c=mix(c,lit,mask*tm.z*ribbon*.24);
    }
    // Presentation-only soft horizon and stationary paper tooth.
    float haze=exp(-pow((d.y-.08)*5.,2.));c=mix(c,uHorizon,.12*haze);
    c+=(hash(d*417.)-.5)*.009;
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
    #include <colorspace_fragment>
   }`});
 const dome=new THREE.Mesh(new THREE.SphereGeometry(115,36,18),mat);dome.renderOrder=-100;dome.frustumCulled=false;dome.name='Sky / presentation with observation-colour film';
 dome.userData={role:'presentation-background',skyEvidenceCount:nodes.length,relationEdges:0};group.add(dome);
 group.userData={role:'presentation-and-sky-observations',evidenceCount:nodes.length,displayedNodeCount:0,
  skyNodeIds:nodes.map(n=>n.id),relationEdges:0,update(phase){b.update(phase);}};
 return group;
}
