// Planes versionados: no se cambia una sesión vieja al editar el plan futuro.
import { PROGRAM, exerciseById, type Day, type Exercise } from "./program.ts";

export type Goal = "muscle" | "strength" | "recomp" | "fitness";
export type Experience = "starting" | "trained";
export const GOALS: Record<Goal, string> = { muscle: "Ganar músculo", strength: "Ganar fuerza", recomp: "Recomposición corporal", fitness: "Estado físico general" };
export const GYMS = [
  { id: "sportclub-cabildo", name: "SportClub Cabildo", url: "https://sportclubcabildo.com.ar/", evidence: "La sede confirma musculación y SportCycle, sin inventario individual público." },
  { id: "smartfit-imprenta", name: "Smart Fit La Imprenta", url: "https://www.smartfit.com.ar/sedes/la-imprenta", evidence: "Galería oficial con máquinas selectorizadas, bancos y cardio. No confirma cada modelo ni su vigencia." },
  { id: "megatlon-imprenta", name: "Megatlon La Imprenta", url: "https://megatlon.com/la-imprenta/", evidence: "La sede confirma musculación, sin inventario individual verificable." },
  { id: "otro", name: "Otro gimnasio", url: "", evidence: "Confirmá los equipos que tiene tu sede." }
] as const;
export type GymId = typeof GYMS[number]["id"];
export type Machine = { status: "confirmed" | "unavailable" | "candidate"; photo?: string; model?: string; /** Salto de peso real de la máquina, en kg. */ step?: number };
export type Inventory = Record<string, Machine>;
export type Settings = { goal: Goal; experience: Experience; days: number; minutes: number; gym: GymId; confirmedOnly: boolean; excluded?: string[]; /** 0 = domingo. */ weekdays?: number[] };
export type Row = { id: string; catalogId: string; sets: number; repMin: number; repMax: number; rest: number };
export type PlanDay = { id: string; name: string; rows: Row[] };
export type Plan = { id: string; name: string; settings: Settings; days: PlanDay[]; createdAt: string; mode: "generated" | "manual"; provisional: boolean };
export const DEFAULT_SETTINGS: Settings = { goal: "muscle", experience: "starting", days: 3, minutes: 60, gym: "sportclub-cabildo", confirmedOnly: false };

// Catálogo ampliado; no reutilizar una ilustración de otra máquina como si fuese real.
function extra(id:string,name:string,base:string,primary:string[],secondary:string[],setup:string,cues:string[],error:string):Exercise {
  return {...exerciseById(base)!,id,name,primary,secondary,setup,cues,error,alt:undefined,day:"catalogo",start:0,hasReference:false};
}
export const CATALOG = [...PROGRAM.exercises,
  extra("extension-cuadriceps","Extensión de piernas en máquina","prensa",["cuadriceps"],[],"Ajustá el respaldo y alineá las rodillas con el eje de giro; rodillo sobre las tibias.",["Extendé con control, en un rango cómodo.","Volvé lentamente y mantené la espalda apoyada."],"No rebotes ni fuerces las rodillas."),
  extra("hip-thrust","Hip thrust en máquina","hack-squat",["gluteo"],["core","isquios"],"Ajustá el respaldo y la almohadilla de cadera según las instrucciones del equipo.",["Empujá con los pies y extendé la cadera.","Terminá sin arquear la zona lumbar y bajá controlado."],"No confundas la extensión de cadera con arquear la espalda."),
  extra("abductora","Abductora de cadera","prensa",["gluteo"],[],"Sentate con respaldo y almohadillas ajustadas al modelo.",["Abrí las piernas con control.","Regresá sin dejar caer el peso."],"No fuerces más rango si hay molestias."),
  extra("press-inclinado","Press inclinado en máquina","press-pecho-maquina",["pecho"],["hombro-frontal","triceps"],"Ajustá asiento para que las empuñaduras queden cerca de la parte alta del pecho.",["Empujá de forma controlada.","Mantené espalda apoyada y hombros cómodos."],"No arquees exageradamente la espalda."),
  extra("pec-deck-inverso","Pec deck inverso","pec-deck",["hombro-posterior","espalda-media"],[],"Ajustá el asiento para que los brazos queden aproximadamente a la altura de hombros.",["Abrí los brazos con el pecho apoyado.","Regresá controladamente."],"No hagas impulso con la espalda."),
  extra("gemelo-sentado","Gemelos en máquina sentado","gemelos",["gemelo"],[],"Apoyá antepiés y acomodá la almohadilla sobre muslos según el equipo.",["Elevá los talones de manera controlada.","Bajá hasta un rango cómodo."],"No rebotes.")
];
export function catalogById(id:string):Exercise|undefined{return CATALOG.find(e=>e.id===id);}
const groupIds = {
  quad: ["prensa", "hack-squat", "extension-cuadriceps"],
  glute: ["hip-thrust","abductora"],
  ham: ["femoral-sentado", "isquios"],
  chest: ["press-pecho-maquina", "pec-deck", "press-inclinado"],
  back: ["remo-maquina", "jalon", "remo-polea", "pullover", "dominada-asistida"],
  shoulder: ["press-hombro-maquina", "laterales-maquina", "face-pull","pec-deck-inverso"],
  arm: ["triceps-polea", "curl-predicador", "martillo-polea"],
  calf: ["gemelos","gemelo-sentado"],
  core: ["crunch-maquina"]
} as const;
export type Group = keyof typeof groupIds;
export const GROUP_LABEL: Record<Group, string> = { quad: "Piernas / cuádriceps", glute: "Glúteos", ham: "Isquiotibiales", chest: "Pecho", back: "Espalda", shoulder: "Hombros", arm: "Brazos", calf: "Gemelos", core: "Abdomen" };
export function groupFor(id: string): Group {
  return (Object.keys(groupIds) as Group[]).find(g => (groupIds[g] as readonly string[]).includes(id)) ?? "core";
}
export const catalogIdOf = (ex: Exercise) => ex.catalogId ?? ex.id;
export const machineKey = (gym: GymId, id: string) => gym + "/" + id;
export const getMachine = (inventory: Inventory, gym: GymId, id: string) => inventory[machineKey(gym,id)];
export function available(settings: Settings, inventory: Inventory): string[] {
  return CATALOG.filter(e => {
    if(settings.excluded?.includes(e.id))return false;
    const status = getMachine(inventory, settings.gym, e.id)?.status;
    return settings.confirmedOnly ? status === "confirmed" : status !== "unavailable";
  }).map(e => e.id);
}
export function rowFor(catalogId: string, id: string, settings: Settings): Row {
  const major = ["quad","ham","chest","back","shoulder"].includes(groupFor(catalogId));
  const strength = settings.goal === "strength" && major && settings.experience === "trained";
  const fitness=settings.goal==="fitness";
  const sets = fitness || settings.experience === "starting" || settings.minutes <= 30 ? 2 : 3;
  // Fuerza: 4–6 con 2 en reserva ronda el 80–85 % del máximo (ACSM 2026: ≥80 %).
  return { id, catalogId, sets, repMin: strength ? 4 : fitness ? 10 : 8, repMax: strength ? 6 : fitness ? 15 : major ? 12 : 15, rest: strength?150:major ? 120 : 90 };
}
const pick = (arr: readonly string[], ids: Set<string>, i: number) => {
  const eligible = arr.filter(x => ids.has(x));
  return eligible.length ? eligible[i % eligible.length] : undefined;
};

export function generatePlan(settings: Settings, inventory: Inventory, id: string, createdAt: string): Plan {
  const eligible=available(settings,inventory);
  const illustratedEligible=eligible.filter(id=>catalogById(id)?.hasReference!==false);
  const ids = new Set(illustratedEligible.length>=7 && !settings.confirmedOnly ? illustratedEligible : eligible);
  const maxRows = settings.minutes <= 30 ? 4 : settings.minutes <= 45 ? 5 : settings.minutes <= 60 ? 7 : 8;
  const days: PlanDay[] = [];
  for (let i=0; i<settings.days; i++) {
    // Tres días: cuerpo completo. Cuatro días: torso/piernas alternados, con abdomen.
    const major: Group[] = settings.days === 4
      ? i % 2 === 0 ? ["chest","back","shoulder","back","arm","arm","core"] : ["quad","ham","quad","calf","core","ham"]
      : ["quad","chest","back","ham","shoulder", ...(["arm","calf","core","glute"] as Group[]).slice(i%4), ...(["arm","calf","core","glute"] as Group[]).slice(0,i%4)];
    const selection: string[] = [];
    for (const g of major) {
      const req = groupIds[g].filter(e => !selection.includes(e));
      const illustrated=req.filter(id=>catalogById(id)?.hasReference!==false && ids.has(id));
      const candidate = pick(illustrated.length?illustrated:req, ids, i);
      if (candidate) selection.push(candidate);
      if (selection.length >= maxRows) break;
    }
    const rows=selection.map((c,j)=>rowFor(c, `p-${id}-${i+1}-${j+1}`, settings));
    // No prometer una sesión de 30/45 minutos que no entra ni en la estimación.
    const day:PlanDay={id:"dia-"+(i+1),name:settings.days===4?i%2===0?"Torso":"Piernas":"Cuerpo completo "+(i+1),rows};
    while(day.rows.length>1&&estimateMinutes(day)>settings.minutes)day.rows.pop();
    days.push(day);
  }
  return {id,name:GOALS[settings.goal]+", "+settings.days+" días",settings,days,createdAt,mode:"generated",provisional:days.some(d=>d.rows.some(r=>getMachine(inventory,settings.gym,r.catalogId)?.status!=="confirmed"))};
}

// Convertir cada fila en ejercicio de sesión con ID propio, manteniendo la ilustración original.
export function planExercise(row: Row, day: string): Exercise | undefined {
  const source=catalogById(row.catalogId);
  return source ? {...source, id:row.id, catalogId:source.id, day, sets:row.sets, repMin:row.repMin, repMax:row.repMax, rest:row.rest, start:0} : undefined;
}
export function planDays(plan: Plan|null): Day[] {
  return plan ? plan.days.map((d,i)=>({id:d.id,short:"DÍA "+(i+1),name:"Día "+(i+1),focus:d.name,time:plan.settings.minutes+" min"})) : PROGRAM.days;
}
export function planExercises(plan: Plan|null, day: string): Exercise[] {
  return plan ? (plan.days.find(d=>d.id===day)?.rows ?? []).flatMap(r=>{const ex=planExercise(r,day);return ex?[ex]:[]}) : PROGRAM.exercises.filter(e=>e.day===day);
}
export function allPlanExercises(plan: Plan): Exercise[] {
  return plan.days.flatMap(d=>planExercises(plan,d.id));
}
export function weeklyCoverage(plan: Plan) {
  const counts: Record<Group,number> = {quad:0,glute:0,ham:0,chest:0,back:0,shoulder:0,arm:0,calf:0,core:0};
  for (const day of plan.days) for (const row of day.rows) counts[groupFor(row.catalogId)]+=row.sets;
  return counts;
}
export function estimateMinutes(day: PlanDay): number {
  return Math.ceil(5 + day.rows.reduce((t,r)=>t + (r.sets*45 + Math.max(0,r.sets-1)*r.rest + 45)/60,0));
}
export function clonePlan(plan: Plan, id: string, at: string): Plan {
  return {...plan,id,createdAt:at,mode:"manual",days:plan.days.map((d,i)=>({...d,rows:d.rows.map((r,j)=>({...r,id:`p-${id}-${i+1}-${j+1}`}))}))};
}
const weekdays=(raw:unknown):number[]|undefined=>{
  const list=Array.isArray(raw)?[...new Set(raw.filter(d=>Number.isInteger(d)&&d>=0&&d<=6))].sort():[];
  return list.length>=1?list as number[]:undefined;
};
export function normalizeSettings(raw: unknown): Settings {
  const s=(raw && typeof raw==="object" ? raw : {}) as Partial<Settings>;
  return {
    goal: typeof s.goal==="string" && Object.hasOwn(GOALS,s.goal) ? s.goal : DEFAULT_SETTINGS.goal,
    experience: s.experience==="trained"?"trained":"starting",
    days: [2,3,4].includes(Number(s.days))?Number(s.days):3,
    minutes:[30,45,60,75].includes(Number(s.minutes))?Number(s.minutes):60,
    gym:GYMS.some(g=>g.id===s.gym)?s.gym!:DEFAULT_SETTINGS.gym,
    confirmedOnly:s.confirmedOnly===true,
    ...(Array.isArray(s.excluded)?{excluded:[...new Set(s.excluded.filter(id=>typeof id==="string"&&CATALOG.some(e=>e.id===id)))]}: {}),
    ...(weekdays(s.weekdays)?{weekdays:weekdays(s.weekdays)}: {})
  };
}
const n=(v:unknown,min:number,max:number,fallback:number)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Math.floor(Number(v)))):fallback;
export function normalizePlan(raw: unknown): Plan | null {
  const p=raw as Partial<Plan>|null;
  if (!p || typeof p.id!=="string" || !/^[a-zA-Z0-9-]{1,80}$/.test(p.id) || !Array.isArray(p.days)) return null;
  const seen=new Set<string>();
  const days=p.days.slice(0,7).flatMap((d,i)=>{
    if (!d || !Array.isArray(d.rows)) return [];
    const rows=d.rows.slice(0,20).flatMap(r=>{
      if(!r || typeof r.id!=="string" || !r.id.startsWith("p-"+p.id+"-") || !/^[a-zA-Z0-9-]{1,120}$/.test(r.id) || seen.has(r.id) || !catalogById(r.catalogId))return [];
      seen.add(r.id);
      const lo=n(r.repMin,1,30,8);
      return [{id:r.id,catalogId:r.catalogId,sets:n(r.sets,1,6,2),repMin:lo,repMax:n(r.repMax,lo,30,12),rest:n(r.rest,30,300,120)}];
    });
    return [{id:"dia-"+(i+1),name:String(d.name??"Entrenamiento").slice(0,80),rows}];
  });
  if (!days.length) return null;
  return {id:p.id,name:String(p.name??"Mi rutina").slice(0,100),settings:normalizeSettings(p.settings),days,createdAt:typeof p.createdAt==="string"?p.createdAt:"",mode:p.mode==="manual"?"manual":"generated",provisional:p.provisional!==false};
}
export function normalizeInventory(raw: unknown): Inventory {
  if(!raw||typeof raw!=="object")return {};
  const out:Inventory={};
  for (const gym of GYMS) for (const ex of CATALOG) {
    const key=machineKey(gym.id,ex.id);
    const value=(raw as Record<string,Machine>)[key];
    if (!value || !["confirmed","unavailable","candidate"].includes(value.status)) continue;
    out[key]={status:value.status, ...(typeof value.photo==="string"&&value.photo.length<=350000&&/^data:image\/(jpeg|png|webp);base64,/.test(value.photo)?{photo:value.photo}:{}),...(typeof value.model==="string"?{model:value.model.slice(0,100)}:{}),...(typeof value.step==="number"&&value.step>=0.5&&value.step<=25?{step:Math.round(value.step*2)/2}:{})};
  }
  return out;
}
