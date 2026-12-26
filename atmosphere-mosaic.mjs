import {intentOf,visualRecipe} from './scene-intent.mjs';
import * as THREE from './vendor/three.module.min.js';
import {sceneRecipe,stateAt,RECIPE_VERSION} from './scene-recipe-mosaic.mjs';
import {skyMosaicWitness,stableSkyOrder} from './sky-mosaic.mjs';

// The sky dome is a visual environment. All observation modulation comes only
// from comparable upper nodes. Neutral sky/ground colours are presentation.
const C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), finite=Number.isFinite;
const mix=(a,b,t)=>a+(b-a)*t;
const skyNode=n=>n?.zone==='sky'&&n.valid===true&&!n.notComparable&&[n.x,n.y,n.z].every(finite)&&n.y>3;
function palette(n,abstract){
 const witness=skyMosaicWitness(n);if(witness){const c=new THREE.Color().setRGB(...witness.rgb,THREE.SRGBColorSpace);return abstract&&!witness.m6?c.clone().lerp(new THREE.Color('#aebee9'),.10):c;}
 const p=finite(n.palette)?C(n.palette):.5;
 const tex=n.geometry??{},entropy=finite(tex.spectralEntropy)?C(tex.spectralEntropy):.5;
 return new THREE.Color().setHSL((abstract?.50+.40*p:.08+.68*p)%1,abstract?.55:.41+.14*(1-entropy),abstract?.63:.69+.07*entropy);
}
function bins(nodes,abstract,m6){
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
  for(const n of g){const v=m6?visualRecipe(n)?.micro:n.observers?.morphology;
   if(v&&[v.H,v.P,v.R].every(finite)&&[v.H,v.P,v.R].every(x=>x>=0)&&Math.abs(v.H+v.P+v.R-1)<.025){h+=v.H;p+=v.P;r+=v.R;k++;}}
  return k?new THREE.Vector4(h/k,p/k,r/k,k/g.length):new THREE.Vector4(0,0,0,0);
 });
 const temporal=groups.map(()=>new THREE.Vector4(0,0,0,0));
 const recipes=new Map(nodes.map(n=>{const r=visualRecipe(n);return [n.id,intentOf(n)?r:r?.version===RECIPE_VERSION?r:sceneRecipe(n)]}));
 function update(phase){
  const u=finite(phase)?C(phase):0;
  for(let i=0;i<groups.length;i++){
   let bright=0,nb=0,move=0,spread=0,nm=0,open=0,no=0;
   for(const n of groups[i]){
    const r=recipes.get(n.id);if(!r)continue;const st=stateAt(r,u),e=st.envelope;
    if(m6?finite(r.level):finite(n.rmsDb)){bright+=m6?r.level:st.glow;nb++;}
    if(e!==null){open+=e;no++;}
    if(st.centroid!==null&&st.tv!==null){move+=C(st.centroid-r.centroid,-.5,.5);spread+=C(st.tv*2.5);nm++;}
   }
   temporal[i].set(nb?bright/nb:0,nm?move/nm:0,nm?spread/nm:0,no?open/no:0);
  }
 }
 update(0);return {dirs,fields,composition,temporal,update};
}
export function buildAtmosphere(world,style='garden'){
 const group=new THREE.Group();group.name='Atmosphere / sky-only direction field';
 const abstract=style==='abstract', nodes=stableSkyOrder((world?.nodes??[]).filter(n=>skyNode(n)&&skyMosaicWitness(n))), m6=nodes.some(n=>skyMosaicWitness(n)?.m6), b=bins(nodes,abstract,m6);
 const mat=new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,
  uniforms:{uTop:{value:new THREE.Color(abstract?'#29304e':'#9bc2d7')},
   uHorizon:{value:new THREE.Color(abstract?'#b8a6c5':'#f7e6c8')},uBottom:{value:new THREE.Color(abstract?'#b5adc8':'#e8ddcf')},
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
${m6?`      // M6: one measured Texture pigment. Level writes only brightness;
      // H, P, R write the spatial form/opacity of distinct thin layers, with
      // Shape opening and Motion displacement. No warm palette substitutions.
      float level=1.+.15*tm.x;
      vec3 lamp=pig*level;
      c=mix(c,lamp,mask*.93);
      vec3 q=d*vec3(3.1,8.5,3.1)+vec3(tm.y*2.,tm.z*.65,tm.y*.7);
      float n=noise(q)*.72+noise(q*2.25)*.28;
      float ribbon=1.-smoothstep(.025,.13+.07*tm.w,abs(n-.54));
      float veil=smoothstep(.37,.76,noise(q*.78));
      float grain=noise(d*53.);
      float fleck=smoothstep(.88,.96,noise(d*118.))*smoothstep(.22,.55,d.y);
      float aH=hp.x*mask,aP=hp.y*mask,aR=hp.z*mask;
      c=mix(c,lamp,aH*ribbon*(.22+.30*tm.w));
      c=mix(c,lamp,aP*fleck*.48);
      c=mix(c,lamp,aR*veil*(.25+.15*grain));
      // H alone supports membrane contours. No HPR => no fabricated layer.
      float crease=pow(max(0.,1.-abs(n-.43)*9.),2.);
      c=mix(c,lamp,aH*crease*.16);`:`      c=mix(c,pig,mask*.93);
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
      // A second, thin folded-paper contour is confined to supported sky bins; HPR and color are not meteorology.
      float crease=pow(max(0.,1.-abs(n-.43)*9.),2.);
      c=mix(c,mix(pig,vec3(.98,.92,.81),.48),mask*crease*(.06+.10*hp.x));
      // Measured motion can pull the colour film along its local projected direction.
      c=mix(c,lit,mask*tm.z*ribbon*.24);`}
    }
    // Presentation-only soft horizon and stationary paper tooth.
    float haze=exp(-pow((d.y-.08)*5.,2.));c=mix(c,uHorizon,.12*haze);
    c+=(hash(d*417.)-.5)*.009;
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
    #include <colorspace_fragment>
   }`});
 const dome=new THREE.Mesh(new THREE.SphereGeometry(115,36,18),mat);dome.renderOrder=-100;dome.frustumCulled=false;dome.name='Sky / presentation with observation-colour film';
 dome.userData={role:'presentation-background',skyEvidenceCount:nodes.length,relationEdges:0};group.add(dome);
 group.userData={role:'presentation-and-sky-observations',...(m6?{pigmentVersion:'soundrium.sky-pigment.m6.v0',roles:{hue:'Texture detail32',HPR:'local layer shape and opacity',Motion:'displacement',Shape:'opening',Level:'brightness'}}:{}),evidenceCount:nodes.length,displayedNodeCount:0,
  skyNodeIds:nodes.map(n=>n.id),recipeVersion:RECIPE_VERSION,relationEdges:0,update(phase){b.update(phase);}};
 return group;
}
