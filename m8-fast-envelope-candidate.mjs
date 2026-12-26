// Numeric laboratory only: not a PCM observer and never a current-world measurement.
// Uniform 1 ms *mean-square* boxes, no inferred/upsampled 5 ms stored envelopes.
export const FAST_ENVELOPE_VERSION='m8-fast-energy-envelope-numeric-v1';
const R=1000,D=5,OUT=R/D,M=101,FC=85,GRID=.01;
const raw=Array.from({length:2*M+1},(_,i)=>{
  const k=i-M,w=.42+.5*Math.cos(Math.PI*k/M)+.08*Math.cos(2*Math.PI*k/M);
  return w*(k===0?2*FC/R:Math.sin(2*Math.PI*FC*k/R)/(Math.PI*k));
});
const sum=raw.reduce((a,b)=>a+b,0), h=Object.freeze(raw.map(v=>v/sum));
const positiveTaps=h.slice(M+1);
const response=f=>h[M]+2*positiveTaps.reduce((a,v,i)=>a+v*Math.cos(2*Math.PI*f*(i+1)/R),0);
export const FAST_ENVELOPE_CONTRACT=Object.freeze({version:FAST_ENVELOPE_VERSION,inputRateHz:R,outputRateHz:OUT,
  taps:h.length,centerRadiusTicks:M,cutoffHz:FC,passbandHz:[10,70],stopbandHz:[100,500],
  maxSeconds:30,minimumSeconds:1,blockSeconds:1,window:'periodic Hann, local DC removed',
  input:'uniform absolute mean-square per 1 ms complete box, channel pooling predetermined',
  inputAcquisitionAlias:'not-proven',digitalDecimation:'Blackman-windowed sinc, zero-phase full support',
  edgePadding:'none',speed:'one-sided 1 Hz spectral power fractions within 10..70 Hz; no roughness claim',
  depth:'band RMS / full output arithmetic mean; no perceptual calibration'});
let cert;
export function certifyFastEnvelopeDecimator(){
  if(cert)return cert;
  let stop=0,lo=Infinity,hi=-Infinity;
  // Lipschitz bound extends the sampled real symmetric FIR amplitude response to every
  // intervening frequency, not just sampled tones. Triangle bound includes all signed taps.
  const derivative=h.reduce((a,v,i)=>a+Math.abs(v*(i-M)),0)*2*Math.PI/R;
  for(let i=1000;i<=50000;i++){
    if(i>7000&&i<10000)continue;
    const f=i/100,a=Math.abs(response(f));
    if(i<=7000){lo=Math.min(lo,a);hi=Math.max(hi,a)} else stop=Math.max(stop,a);
  }
  const intervalBound=derivative*GRID/2+1e-11;
  const stopUpper=stop+intervalBound,passLower=lo-intervalBound,passUpper=hi+intervalBound;
  cert=Object.freeze({gridHz:GRID,derivativeUpperPerHz:derivative,intervalBound,sampledStopMax:stop,
    stopUpper,passLower,passUpper,stopAmplitudeDb:20*Math.log10(stopUpper),
    // 4 possible undesired complex image bands for decimation by 5; coherent worst case
    // bound relative to the largest image amplitude, not a bound relative to unknown target.
    maxFourImageAmplitude:4*stopUpper,undesiredComplexImageCount:4,passed:stopUpper<1e-3&&passLower>.998&&passUpper<1.002,
    scope:'digital 1000→200 Hz stage only, not upstream sample/energy box alias proof'});
  return cert;
}
const fail=reason=>({valid:false,reason,version:FAST_ENVELOPE_VERSION});
const win=Object.freeze(Array.from({length:OUT},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/OUT)));
const winEnergy=win.reduce((s,w)=>s+w*w,0);
export function analyzeFastEnergyEnvelope({meanSquare,inputStartTick,targetStartTick,targetDurationMs,inputRateHz,
    evidenceKind}={}){
  if(evidenceKind!=='synthetic-numeric-test')return fail('upstream-energy-evidence-not-authorized');
  if(inputRateHz!==R||!Number.isSafeInteger(inputStartTick)||!Number.isSafeInteger(targetStartTick)||
      !Number.isSafeInteger(targetDurationMs)||inputStartTick<0||targetStartTick%5!==0||
      targetDurationMs<1000||targetDurationMs>30000||targetDurationMs%1000!==0)
    return fail('unsupported-grid-or-duration');
  const end=targetStartTick+targetDurationMs-D+M+1,begin=targetStartTick-M;
  if(!Number.isSafeInteger(end)||begin<0||inputStartTick!==begin||
      !(Array.isArray(meanSquare)||meanSquare instanceof Float32Array||meanSquare instanceof Float64Array)||meanSquare.length!==end-begin)return fail('incomplete-exact-fir-support');
  // Arithmetic range deliberately bounded; not usable for external arbitrary units yet.
  for(const x of meanSquare){if(!Number.isFinite(x)||x<0||x>1e12)return fail('missing-invalid-energy')}
  const digital=certifyFastEnvelopeDecimator();if(!digital.passed)return fail('digital-filter-gate');
  const y=new Float64Array(targetDurationMs/D);let ySum=0,min=Infinity,negative=0;
  for(let i=0;i<y.length;i++){
    let z=0;for(let j=0;j<h.length;j++)z+=meanSquare[i*D+j]*h[j];
    y[i]=z;ySum+=z;min=Math.min(min,z);if(z<0)negative++;
  }
  const mean=ySum/y.length;
  if(!(mean>0))return fail('zero-or-nonpositive-filtered-mean');
  if(mean<1e-100)return fail('mean-below-numeric-working-range');
  const powers=new Float64Array(101);let totalBlockCount=y.length/OUT;
  for(let block=0;block<totalBlockCount;block++){
    const base=block*OUT;let local=0;for(let j=0;j<OUT;j++)local+=y[base+j];local/=OUT;
    const centered=win.map((w,j)=>w*(y[base+j]-local));
    for(let f=0;f<=100;f++){let re=0,im=0;
      for(let j=0;j<OUT;j++){const arg=2*Math.PI*f*j/OUT;re+=centered[j]*Math.cos(arg);im-=centered[j]*Math.sin(arg)}
      powers[f]+=(f===0||f===100?1:2)*(re*re+im*im)/(OUT*winEnergy*totalBlockCount);
    }
  }
  const band=Array.from(powers.slice(10,71)),bandPower=band.reduce((a,b)=>a+b,0);
  const allPower=powers.reduce((a,b)=>a+b,0);
  const numericalFloor=mean*mean*1e-24,hasSpeed=bandPower>numericalFloor;
  const fractions=hasSpeed?band.map(v=>v/bandPower):null;
  const centroidHz=hasSpeed?fractions.reduce((s,v,i)=>s+v*(i+10),0):null;
  return {valid:true,version:FAST_ENVELOPE_VERSION,qualification:'digital-only-numeric-candidate',digital,
    support:{inputStartTick:begin,inputEndTickExclusive:end,targetStartTick,targetEndTickExclusive:targetStartTick+targetDurationMs,
      outputFirstInputTick:targetStartTick,outputLastInputTick:targetStartTick+targetDurationMs-D,
      outputSampleCount:y.length,outputTickStep:D,boxDurationMs:1,delayTicks:0,blockCount:totalBlockCount},
    meanSquare:mean,filterOutputMinimum:min,negativeFilterSampleCount:negative,bandPower,allPower,
    depth:Math.sqrt(bandPower)/mean,speedFractions:fractions,speedCentroidHz:centroidHz,
    speedReason:hasSpeed?null:'no-band-energy-above-numerical-floor',upstreamAlias:'not-proven'};
}
