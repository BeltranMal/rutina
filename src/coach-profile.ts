// Personal information and training preferences stay inside each local profile.
import { CATALOG, DEFAULT_SETTINGS, normalizeSettings, type Settings } from "./planner.ts";
export type CoachProfile = {
  name: string; age: number|null; height: number|null;
  bodyWeights: { date: string; kg: number }[];
  settings: Settings; configuredAt: string;
};
export const blankProfile = (settings:Settings=DEFAULT_SETTINGS):CoachProfile => ({name:"",age:null,height:null,bodyWeights:[],settings:{...settings},configuredAt:""});
const measure=(v:unknown,min:number,max:number):number|null => typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max?Math.round(v*10)/10:null;
export function normalizeCoach(raw:unknown):CoachProfile|null {
  if(!raw||typeof raw!=="object")return null;
  const p=raw as Partial<CoachProfile>;
  const weights=new Map<string,number>();
  for(const v of Array.isArray(p.bodyWeights)?p.bodyWeights.slice(-730):[]){
    if(!v||typeof v.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!Number.isFinite(Date.parse(v.date)))continue;
    const kg=measure(v.kg,25,350);if(kg!==null)weights.set(v.date,kg);
  }
  return {name:typeof p.name==="string"?p.name.trim().slice(0,50):"",age:measure(p.age,18,105),height:measure(p.height,90,240),bodyWeights:[...weights].sort(([a],[b])=>a.localeCompare(b)).map(([date,kg])=>({date,kg})),settings:normalizeSettings(p.settings),configuredAt:typeof p.configuredAt==="string"?p.configuredAt:""};
}
export function recordBodyWeight(p:CoachProfile,kg:number,date:string):CoachProfile {
  return normalizeCoach({...p,bodyWeights:[...p.bodyWeights,{date,kg}]})??p;
}
export function localDate(){return new Date().toLocaleDateString("sv-SE");}
export function profileSettings(p:CoachProfile):Settings {
  // Age alone is not a strength estimate. A conservative starting prescription
  // for older beginners; weight never determines the kilos on a machine.
  return {...p.settings, ...((p.age!==null && p.age>=65 && p.settings.experience==="starting")?{experience:"starting" as const}:{})};
}
export const activeWeight=(p:CoachProfile|null)=>p?.bodyWeights.at(-1)?.kg??null;
export const validExercises=(ids:string[])=>ids.filter(id=>CATALOG.some(e=>e.id===id));
