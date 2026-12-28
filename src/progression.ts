// Conservative double progression. No invented 1RM, load, or assumption about
// available plates. A load increase is a suggestion, never an automatic write.
import type { Exercise } from "./program.ts";
import type { SetEntry } from "./state.ts";

export type Advice = {
  reps:number;
  kind:"initial"|"repeat"|"reps"|"load"|"lighter"|"changed";
  title:string;
  detail:string;
  suggestedKg?:number;
};
export const initialTarget=(ex:Exercise)=>Math.round((ex.repMin+ex.repMax)/2);
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

export function coach(ex:Exercise,kg:number,previous: SetEntry|undefined): Advice {
  const base=initialTarget(ex);
  if(!previous||!previous.reps.some(v=>v>0))return {reps:base,kind:"initial",title:"Primera sesión",detail:"Empezá con una carga cómoda que te permita hacer 2 o 3 repeticiones más."};
  const completed=previous.reps.slice(0,ex.sets).map((r,i)=>({r,kg:previous.kg[i],rir:previous.rir?.[i]})).filter(x=>x.r>0);
  const lastWeight=completed[0].kg;
  const uniform=completed.every(x=>x.kg===lastWeight);
  const full=completed.length===ex.sets;
  const achieved=Math.min(...completed.map(x=>x.r));
  const lastTarget=clamp(achieved,ex.repMin,ex.repMax);
  const clearEffort=completed.every(x=>typeof x.rir==="number"&&x.rir>=2);
  const hard=completed.some(x=>typeof x.rir==="number"&&x.rir<2);
  if(!uniform||!full) return {reps:base,kind:"repeat",title:"Consolidá la técnica",detail:"La sesión anterior quedó incompleta o cambiaste de peso. No aumentes todavía; completá las series con una carga cómoda."};
  if(kg!==lastWeight) return {reps:ex.repMin,kind:"changed",title:"Adaptá la nueva carga",detail:"Como cambiaste el peso, empezá con menos repeticiones. Si cuesta demasiado, bajá la carga. No entrenes con dolor."};
  if(hard||achieved<ex.repMin) return {reps:Math.max(ex.repMin,Math.min(lastTarget,base)),kind:"lighter",title:"Hoy no subas el peso",detail:"La vez anterior costó mucho o faltaron repeticiones. Mantené o bajá la carga hasta terminar con 2 o 3 repeticiones más posibles."};
  if(!clearEffort) return {reps:lastTarget,kind:"repeat",title:"Repetí la última carga",detail:"Marcá cómo te resultaron las series. Sin ese dato no recomendamos aumentar exigencia."};
  if(achieved<ex.repMax) return {reps:Math.min(ex.repMax,achieved+1),kind:"reps",title:"Una repetición más",detail:"Completaste todas las series con margen. Sumá una repetición manteniendo la carga y la técnica."};
  if(lastWeight<=0) return {reps:ex.repMax,kind:"repeat",title:"Consolidá el movimiento",detail:"Todavía no hay una carga positiva registrada. No inventamos el peso inicial."};
  // Suggested increment from catalog is a nominal step, not verified inventory.
  // Only offer it if it is small (<=10% of previous load). Larger machine steps
  // should not be forced; the user may maintain the load and repeat.
  const increment=ex.inc;
  const suggestedKg=increment>0&&increment<=lastWeight*.10+1e-9&&lastWeight+increment<=1000?lastWeight+increment:undefined;
  return {reps:ex.repMax,kind:"load",title:"Listo para probar un poco más de peso",detail:suggestedKg!==undefined?"Probá "+suggestedKg+" kg solo si la máquina tiene ese salto y te permite completar el movimiento con margen. Al subir, volvés a "+ex.repMin+" repeticiones.":"Si la máquina tiene un salto pequeño (no más del 10% del peso actual), podés probarlo y volver a "+ex.repMin+" repeticiones. Si el salto es grande, mantené el peso actual.",...(suggestedKg!==undefined?{suggestedKg}:{})};
}
