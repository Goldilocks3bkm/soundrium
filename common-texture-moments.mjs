// Separate derived observer version. No change to original M3.9 observation or receipt digest.
export const MOMENT_VERSION='soundrium.common16.linear-power-texture-moments.v1';
const T=16000,LO=20,HI=7000,FLOOR=1e-15,finite=Number.isFinite,sum=v=>v.reduce((a,b)=>a+b,0);
const close=(a,b,t=1e-9)=>finite(a)&&finite(b)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b));
export function describeLinearMass(binMass,fftSize,firstBandBin,lastBandBin){
 if(![512,1024].includes(fftSize)||firstBandBin!==Math.ceil(LO*fftSize/T)||lastBandBin!==Math.ceil(HI*fftSize/T)-1||
 !Array.isArray(binMass)||binMass.length!==lastBandBin-firstBandBin+1||!binMass.every(x=>finite(x)&&x>=0))throw Error('線形STFT質量の支持が不正です。');
 const mass=sum(binMass);if(!finite(mass))throw Error('線形STFT質量が有限ではありません。');
 if(!(mass>0))return {valid:false,reason:'no_positive_in_band_mass',mass};
 const p=binMass.map(x=>x/mass),df=T/fftSize;
 const centroidHz=p.reduce((a,x,i)=>a+x*(firstBandBin+i)*df,0);
 const spreadHz=Math.sqrt(p.reduce((a,x,i)=>a+x*((firstBandBin+i)*df-centroidHz)**2,0));
 const floor=FLOOR/p.length,flatness=Math.min(1,Math.exp(p.reduce((a,x)=>a+Math.log(Math.max(x,floor)),0)/p.length)*p.length);
 return {valid:true,mass,centroidHz,spreadHz,flatness};
}
export function makeTextureMoments(result,linearRows){
 const {support:s}=result;if(!s||!result.valid||!Array.isArray(linearRows)||linearRows.length!==s.stftCount)throw Error('観測支持が一致しません。');
 const n=s.lastBandBin-s.firstBandBin+1,binMass=new Array(n).fill(0);
 for(const row of linearRows){if(row.length!==n)throw Error('STFT帯域の支持が一致しません。');for(let i=0;i<n;i++){const x=row[i];if(!finite(x)||x<0)throw Error('線形パワーが不正です。');binMass[i]+=x;}}
 const obs=describeLinearMass(binMass,s.fftSize,s.firstBandBin,s.lastBandBin);
 return {version:MOMENT_VERSION,observationVersion:result.version,sourceHash:result.sourceHash,domain:result.domain,support:{...s},definition:'20<=f<7000 Hz linear-frequency pooled one-sided DC-removed Hann-window normalized channel-mean power; population central second moment; geometric/arith mean normalized bin mass with floor=1e-15/binCount',binMass,...obs};
}
export function validateTextureMoments(m,result){
 if(!m||m.version!==MOMENT_VERSION||m.observationVersion!==result.version||m.sourceHash!==result.sourceHash||m.domain!==result.domain||
 JSON.stringify(m.support)!==JSON.stringify(result.support)||m.definition!=='20<=f<7000 Hz linear-frequency pooled one-sided DC-removed Hann-window normalized channel-mean power; population central second moment; geometric/arith mean normalized bin mass with floor=1e-15/binCount')throw Error('補足音色測定の観測版または原支持が一致しません。');
 const s=result.support,check=describeLinearMass(m.binMass,s.fftSize,s.firstBandBin,s.lastBandBin);
 if(m.valid!==check.valid||!close(m.mass,check.mass))throw Error('線形パワー質量が一致しません。');
 if(result.texture?.valid&&(!check.valid||Math.abs(check.mass-result.texture.frameMassSum)/check.mass>1e-9))throw Error('原ERB観測の実質量と一致しません。');
 if(!result.texture?.valid&&check.valid)throw Error('元観測の未計測との矛盾があります。');
 if(check.valid){for(const k of ['centroidHz','spreadHz','flatness'])if(!close(m[k],check[k],1e-10))throw Error('補足音色測定の数値が一致しません。');}
 else if(m.reason!==check.reason)throw Error('補足音色測定の未定義理由が一致しません。');
 return check;
}
