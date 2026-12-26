// A session-local view preference, not part of the acoustic or project ledger.
// Five independent poses per coordinate context; no sound data, selection or history.
import {cleanSceneryView} from './scenic-navigation.mjs';
export const NAVIGATION_KEY='soundrium-view-session-v1', ACTIVE_MODE_KEY='soundrium-active-view-v1';
export const modeOf=p=>p?.sphereMode==='inside'||p?.sphereMode==='outside'?p.sphereMode:p?.sphereMode==='off'&&['walk','bird','map'].includes(p.view)?p.view:null;
const validContext=x=>typeof x==='string'&&x.length>0&&x.length<=512;
export function createNavigationMemory(storage,persistentStorage=null){
 let records=[],active=[],persistentActive=[],mapOpen=null;
 const validMode=m=>['walk','bird','map','inside','outside'].includes(m);
 const readActive=rows=>Array.isArray(rows)?rows.slice(0,60).filter(r=>validContext(r?.context)&&validMode(r.mode)).map(r=>({context:r.context,mode:r.mode})):[];
 try{const raw=persistentStorage?.getItem(ACTIVE_MODE_KEY);if(raw?.length<=35000){const val=JSON.parse(raw);if(val?.version===1)persistentActive=readActive(val.active);}}catch{}
 try{const raw=storage?.getItem(NAVIGATION_KEY);if(raw?.length<=48000){const val=JSON.parse(raw);if(val?.version===1&&Array.isArray(val.records)){for(const r of val.records.slice(0,60)){const pose=cleanSceneryView(r?.pose);if(validContext(r?.context)&&pose&&modeOf(pose)===r.mode)records.push({context:r.context,mode:r.mode,pose});}mapOpen=typeof val.mapOpen==='boolean'?val.mapOpen:null;active=readActive(val.active);}}}catch{}
 function flush(){try{storage?.setItem(NAVIGATION_KEY,JSON.stringify({version:1,records,active,mapOpen}));}catch{/* In-memory switching still works when session storage is disabled. */}}
 return {
  get(context,mode){const row=records.find(r=>r.context===context&&r.mode===mode);return row?cleanSceneryView(row.pose):null;},
  remember(context,state){const pose=cleanSceneryView(state),mode=modeOf(pose);if(!validContext(context)||!mode)return false;records=[{context,mode,pose},...records.filter(r=>r.context!==context||r.mode!==mode)].slice(0,60);flush();return true;},
  getActiveMode(context){return active.find(r=>r.context===context)?.mode??persistentActive.find(r=>r.context===context)?.mode??null;},
  setActiveMode(context,mode){
   if(!validContext(context)||!validMode(mode))return false;
   if(active.find(r=>r.context===context)?.mode!==mode){active=[{context,mode},...active.filter(r=>r.context!==context)].slice(0,60);flush();}
   // Keep just the mode across close/reopen, not a pose or selected source.
   if(persistentActive.find(r=>r.context===context)?.mode!==mode){
    persistentActive=[{context,mode},...persistentActive.filter(r=>r.context!==context)].slice(0,60);
    try{persistentStorage?.setItem(ACTIVE_MODE_KEY,JSON.stringify({version:1,active:persistentActive}));}catch{}
   }
   return true;
  },
  getMapOpen:()=>mapOpen,
  setMapOpen(value){if(typeof value==='boolean'&&value!==mapOpen){mapOpen=value;flush();}}
 };
}
// A score can move the display camera after the manual pose was chosen.
// Retain the last manual pose across stop, blur and visibility-event ordering.
export function navigationSavePose(context,current,automatic){
 return automatic?.context===context&&modeOf(automatic.pose)===modeOf(current)?automatic.pose:current;
}
