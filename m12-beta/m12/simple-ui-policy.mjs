// Presentation only. No source, measurement, recorder or persistence mutation.
export const BASIC_VIEW_MODES=Object.freeze(['garden','garden-walk','scene','inside']);
export const BASIC_VIEW_LABELS=Object.freeze({garden:'通常', 'garden-walk':'一人称',scene:'世界球・外面',inside:'世界球・内面',map:'音響地図'});
export function createViewCycle(){
 let lastActual=null,cursor=-1;
 return {next(actual){
  if(actual!==lastActual||cursor<0)cursor=BASIC_VIEW_MODES.indexOf(actual);
  cursor=(cursor+1)%BASIC_VIEW_MODES.length;lastActual=actual;
  return BASIC_VIEW_MODES[cursor];
 },settled(actual){lastActual=actual;},reset(){lastActual=null;cursor=-1;}};
}
export function createStyleToggle(){
 let concrete='garden';
 return {next(style){
  if(style==='abstract')return concrete;
  if(style==='garden'||style==='light')concrete=style;
  return 'abstract';
 },remember(style){if(style==='garden'||style==='light')concrete=style;}};
}
