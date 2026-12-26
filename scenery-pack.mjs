// Portable read-only camera bookmarks. No localStorage writer, world restore,
// camera mutation, audio, or reconstructed historical scenery.
import {cleanScenery,SCENERY_LIMIT} from './scenic-navigation.mjs';
export const VERSION='soundrium.scenery-bookmarks-export.v1',MAX_BYTES=2*1024*1024;
const enc=new TextEncoder(),sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),finite=Number.isFinite;
const fail=m=>{throw Error(m||'景色のしおりパックを照合できません。')},need=(x,m)=>{if(!x)fail(m)};
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const keys=(x,k)=>plain(x)&&Object.keys(x).length===k.length&&k.every(t=>Object.hasOwn(x,t));
const canonical=x=>{
 if(x===null||typeof x==='string'||typeof x==='boolean'||finite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(plain(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 fail();
};
async function digest(x){const b=enc.encode(canonical(x));need(b.length<=MAX_BYTES,'景色のしおりパックの容量を超えました。');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');}
function checkSources(s){
 if(s==='demo')return [];
 let a;try{a=JSON.parse(s)}catch{fail('景色の元録音順が不正です。');}
 need(Array.isArray(a)&&a.length<=360&&a.every(sha)&&new Set(a).size===a.length,'景色の元録音順が不正です。');return a;
}
function checkRows(rows){
 need(Array.isArray(rows)&&rows.length<=SCENERY_LIMIT,'景色のしおり件数が不正です。');
 const ids=new Set();return rows.map(row=>{
  need(keys(row,['id','name','created','pose','context'])&&keys(row.pose,['sphereMode','view','fov','position','quaternion','up','controls','yaw','pitch','footCamera'])&&keys(row.pose.controls,['lon','lat','heading','pitch','zoom'])&&keys(row.context,['scale','lens','style','appearance','projection','sources','placement']),'景色のしおりの形式が不正です。');
  const r=cleanScenery(row);need(r&&Number.isSafeInteger(row.created)&&row.created>=0&&row.created<=8640000000000000&&!ids.has(r.id)&&typeof row.pose.footCamera==='boolean'&&!/[\x00-\x1f\x7f]/.test(row.name),'景色のしおりの内容が不正です。');
  need(Math.abs(row.pose.controls.heading)<=Math.PI+.01,'景色の向きが不正です。');
  checkSources(r.context.sources);ids.add(r.id);
  // Preserve the exact validated original numeric pose and source-order text.
  return JSON.parse(canonical(row));
 });
}
export async function createSceneryPack(rows,{exportedAt=new Date().toISOString()}={}){
 const items=checkRows(rows);need(items.length>0,'景色のしおりがありません。');
 need(typeof exportedAt==='string'&&exportedAt.length<=40&&Number.isFinite(Date.parse(exportedAt))&&new Date(exportedAt).toISOString()===exportedAt);
 const body={version:VERSION,scope:'read-only-camera-bookmarks-no-world-restore',exportedAt,items},checksum=await digest(body),pack={...body,checksum};
 need(enc.encode(JSON.stringify(pack)).length<=MAX_BYTES,'景色のしおりパックの容量を超えました。');return pack;
}
export async function verifySceneryPack(text){
 need(typeof text==='string'&&text.length<=MAX_BYTES&&enc.encode(text).length<=MAX_BYTES,'景色のしおりパックは2MiB以下のJSONです。');
 let pack;try{pack=JSON.parse(text)}catch{fail('景色のしおりJSONを読み込めませんでした。')}
 need(keys(pack,['version','scope','exportedAt','items','checksum'])&&pack.version===VERSION&&pack.scope==='read-only-camera-bookmarks-no-world-restore'&&sha(pack.checksum));
 const validated=await createSceneryPack(pack.items,{exportedAt:pack.exportedAt});need(validated.checksum===pack.checksum,'景色のしおりパックのチェックサムが一致しません。');return validated;
}
export function sceneryPackOverview(pack,{currentSourceOrder=[],currentContext=null}={}){
 const have=new Set(currentSourceOrder);
 return pack.items.map(r=>{const bound=checkSources(r.context.sources),demo=r.context.sources==='demo',missing=bound.filter(h=>!have.has(h));
  return {id:r.id,name:r.name,created:r.created,pose:structuredClone(r.pose),context:structuredClone(r.context),
    binding:demo?'demo':missing.length?'unattached':'source-present',sourceCount:bound.length,missingCount:missing.length,
    presentationMatch:!!currentContext&&['scale','lens','style','appearance','projection','sources','placement'].every(k=>r.context[k]===currentContext[k]),
    exactHistoricalView:false,restorationAllowed:false};
 });
}
