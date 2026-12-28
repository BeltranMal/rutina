// Planes versionados: no se cambia una sesión vieja al editar el plan futuro.
import { isGym } from "./gyms.ts";
import { PROGRAM, exerciseById, type Day, type Exercise } from "./program.ts";

export type Goal = "muscle" | "strength" | "recomp" | "fitness";
export type Experience = "starting" | "trained";
export const GOALS: Record<Goal, string> = { muscle: "Ganar músculo", strength: "Ganar fuerza", recomp: "Recomposición corporal", fitness: "Estado físico general" };
export type GymId = string;
export type Machine = { status: "confirmed" | "unavailable" | "candidate"; photo?: string; model?: string; /** Salto de peso real de la máquina, en kg. */ step?: number };
export type Inventory = Record<string, Machine>;
export type Settings = { goal: Goal; experience: Experience; days: number; minutes: number; gym: GymId; confirmedOnly: boolean; excluded?: string[]; /** Zona a la que darle más series. */ focus?: Focus; /** 0 = domingo. */ weekdays?: number[] };
export type Row = { id: string; catalogId: string; /** Solo en ejercicios creados por la persona. */ name?: string; sets: number; repMin: number; repMax: number; rest: number };
export type PlanDay = { id: string; name: string; rows: Row[] };
export type Plan = { id: string; name: string; settings: Settings; days: PlanDay[]; createdAt: string; mode: "generated" | "manual"; provisional: boolean };
export const DEFAULT_SETTINGS: Settings = { goal: "muscle", experience: "starting", days: 3, minutes: 60, gym: "sportclub-cabildo", confirmedOnly: false };

// Catálogo ampliado; no reutilizar una ilustración de otra máquina como si fuese real.
function extra(id:string,name:string,base:string,primary:string[],secondary:string[],setup:string,cues:string[],error:string):Exercise {
  return {...exerciseById(base)!,id,name,primary,secondary,setup,cues,error,alt:undefined,day:"catalogo",start:0,hasReference:false};
}
function free(id:string,name:string,base:string,inc:number,primary:string[],secondary:string[],setup:string,cues:string[],error:string):Exercise {
  return {...extra(id,name,base,primary,secondary,setup,cues,error),free:true,inc};
}
export const CATALOG: Exercise[] = [...PROGRAM.exercises,
  extra("extension-cuadriceps","Extensión de piernas en máquina","prensa",["cuadriceps"],[],"Ajustá el respaldo y alineá las rodillas con el eje de giro; rodillo sobre las tibias.",["Extendé con control, en un rango cómodo.","Volvé lentamente y mantené la espalda apoyada."],"No rebotes ni fuerces las rodillas."),
  extra("hip-thrust","Hip thrust en máquina","hack-squat",["gluteo"],["core","isquios"],"Ajustá el respaldo y la almohadilla de cadera según las instrucciones del equipo.",["Empujá con los pies y extendé la cadera.","Terminá sin arquear la zona lumbar y bajá controlado."],"No confundas la extensión de cadera con arquear la espalda."),
  extra("abductora","Abductora de cadera","prensa",["gluteo"],[],"Sentate con respaldo y almohadillas ajustadas al modelo.",["Abrí las piernas con control.","Regresá sin dejar caer el peso."],"No fuerces más rango si hay molestias."),
  extra("press-inclinado","Press inclinado en máquina","press-pecho-maquina",["pecho"],["hombro-frontal","triceps"],"Ajustá asiento para que las empuñaduras queden cerca de la parte alta del pecho.",["Empujá de forma controlada.","Mantené espalda apoyada y hombros cómodos."],"No arquees exageradamente la espalda."),
  extra("pec-deck-inverso","Pec deck inverso","pec-deck",["hombro-posterior","espalda-media"],[],"Ajustá el asiento para que los brazos queden aproximadamente a la altura de hombros.",["Abrí los brazos con el pecho apoyado.","Regresá controladamente."],"No hagas impulso con la espalda."),
  extra("gemelo-sentado","Gemelos en máquina sentado","gemelos",["gemelo"],[],"Apoyá antepiés y acomodá la almohadilla sobre muslos según el equipo.",["Elevá los talones de manera controlada.","Bajá hasta un rango cómodo."],"No rebotes."),
  free("sentadilla-barra","Sentadilla con barra","hack-squat",5,["cuadriceps","gluteo"],["isquios","core"],"Barra sobre los trapecios, dentro de una jaula con los seguros a la altura del punto más bajo. Anotá el peso total, con la barra.",["Bajá con el abdomen firme y los pies apoyados enteros.","Subí empujando el piso, con las rodillas en línea con los pies."],"No entrenes pesado sin seguros."),
  free("sentadilla-copa","Sentadilla copa con mancuerna","hack-squat",2,["cuadriceps","gluteo"],["core"],"Sostené una mancuerna vertical contra el pecho.",["Bajá entre las piernas con el torso alto.","Subí con todo el pie apoyado."],"No dejes que la mancuerna te tire hacia adelante."),
  free("estocadas","Estocadas con mancuernas","prensa",2,["cuadriceps","gluteo"],["isquios","core"],"Una mancuerna en cada mano. Anotá el peso de una y las repeticiones por pierna.",["Da un paso y bajá la rodilla de atrás cerca del piso.","Volvé empujando con la pierna de adelante."],"No apures el paso: primero el equilibrio."),
  free("peso-muerto-rumano","Peso muerto rumano","isquios",5,["isquios","gluteo"],["espalda-baja"],"Barra o mancuernas pegadas a los muslos, rodillas apenas flexionadas. Anotá el peso total.",["Llevá la cadera hacia atrás con la espalda firme.","Volvé cuando sientas el estiramiento atrás de las piernas."],"No redondees la espalda para bajar más."),
  free("press-banca","Press de banca con barra","press-pecho-maquina",5,["pecho"],["triceps","hombro-frontal"],"Ojos debajo de la barra, pies firmes. Anotá el peso total, con la barra.",["Bajá controlado hasta el pecho.","Empujá con los omóplatos juntos."],"No entrenes pesado sin seguros o alguien que te asista."),
  free("press-mancuernas","Press de pecho con mancuernas","press-pecho-maquina",2,["pecho"],["triceps","hombro-frontal"],"Banco plano, una mancuerna en cada mano. Anotá el peso de una.",["Bajá hasta la altura del pecho.","Empujá sin chocarlas arriba."],"No abras los codos en cruz."),
  free("flexiones","Flexiones de brazos","press-pecho-maquina",2.5,["pecho"],["triceps","hombro-frontal","core"],"Manos algo más abiertas que los hombros. Dejá 0 kg si no agregás peso.",["Bajá con el cuerpo en una sola línea.","Empujá hasta estirar los brazos."],"No dejes caer la cadera."),
  free("dominadas","Dominadas","jalon",2.5,["dorsal"],["biceps","espalda-media"],"Colgate de la barra con los brazos estirados. Anotá solo el peso que agregues, o 0 kg.",["Llevá los codos hacia las costillas.","Bajá controlado hasta estirar."],"No uses impulso de piernas."),
  free("remo-mancuerna","Remo con mancuerna","remo-maquina",2,["espalda-media","dorsal"],["biceps"],"Una mano y una rodilla sobre el banco, espalda firme. Repeticiones por lado.",["Llevá el codo hacia la cadera.","Bajá sin girar el torso."],"No tires con el cuello ni con envión."),
  free("press-militar-mancuernas","Press de hombros con mancuernas","press-hombro-maquina",2,["hombro-frontal"],["triceps","hombro-lateral"],"Sentado con respaldo, mancuernas a la altura de los hombros. Anotá el peso de una.",["Empujá hacia arriba sin arquear la espalda.","Bajá controlado."],"No fuerces si te molesta el hombro."),
  free("laterales-mancuernas","Vuelos laterales con mancuernas","laterales-maquina",1,["hombro-lateral"],[],"De pie, codos apenas flexionados. Anotá el peso de una.",["Subí hasta la altura de los hombros.","Bajá lento."],"No te balancees para subir."),
  free("curl-mancuernas","Curl de bíceps con mancuernas","curl-predicador",1,["biceps"],[],"De pie o sentado, codos al costado del cuerpo. Anotá el peso de una.",["Subí sin mover los codos.","Bajá hasta estirar."],"No lleves la espalda hacia atrás."),
  free("plancha","Plancha","crunch-maquina",2.5,["core"],[],"Antebrazos y puntas de pie apoyados. Se cuenta en segundos.",["Mantené una línea de hombros a talones.","Respirá sin aflojar el abdomen."],"Cortá cuando se te caiga la cadera.")
];
for (const id of ["flexiones", "dominadas", "plancha"]) CATALOG.find((e) => e.id === id)!.body = true;
CATALOG.find((e) => e.id === "plancha")!.timed = true;
// Ejercicios creados por la persona. El id lleva el músculo; el nombre viaja en
// la fila del plan y se registra acá al leerlo.
export const CUSTOM_KINDS = {
  pecho: ["Pecho", "chest", ["pecho"]], espalda: ["Espalda", "back", ["dorsal", "espalda-media"]], hombros: ["Hombros", "shoulder", ["hombro-lateral"]],
  biceps: ["Bíceps", "arm", ["biceps"]], triceps: ["Tríceps", "arm", ["triceps"]], cuadriceps: ["Cuádriceps", "quad", ["cuadriceps"]],
  isquios: ["Isquiotibiales", "ham", ["isquios"]], gluteos: ["Glúteos", "glute", ["gluteo"]], gemelos: ["Gemelos", "calf", ["gemelo"]], abdomen: ["Abdomen", "core", ["core"]]
} as const;
export type CustomKind = keyof typeof CUSTOM_KINDS;
const customs = new Map<string, Exercise>();
const customKind = (id: string): CustomKind | null => {
  const kind = /^propio-([a-z]+)-[a-z0-9-]{1,40}$/.exec(id)?.[1];
  return kind && Object.hasOwn(CUSTOM_KINDS, kind) ? kind as CustomKind : null;
};
export function registerCustom(id: unknown, name: unknown): Exercise | null {
  const kind = typeof id === "string" ? customKind(id) : null;
  if (!kind) return null;
  const label = typeof name === "string" && name.trim() ? name.trim().slice(0, 60) : "Ejercicio propio";
  const ex = free(id as string, label, "prensa", 2.5, [...CUSTOM_KINDS[kind][2]], [], "Lo agregaste vos: hacelo con la técnica que ya conocés.", [], "");
  customs.set(ex.id, ex);
  return ex;
}
export function catalogById(id:string):Exercise|undefined{return CATALOG.find(e=>e.id===id)??customs.get(id);}
const groupIds = {
  quad: ["prensa", "hack-squat", "extension-cuadriceps"],
  glute: ["hip-thrust","abductora"],
  ham: ["femoral-sentado", "isquios"],
  chest: ["press-pecho-maquina", "pec-deck", "press-inclinado"],
  back: ["remo-maquina", "jalon", "remo-polea", "pullover"],
  shoulder: ["press-hombro-maquina", "laterales-maquina", "face-pull","pec-deck-inverso"],
  arm: ["triceps-polea", "curl-predicador", "martillo-polea"],
  calf: ["gemelos","gemelo-sentado"],
  core: ["crunch-maquina"]
} as const;
export type Group = keyof typeof groupIds;
const freeGroups: Record<string, Group> = {
  "sentadilla-barra": "quad", "sentadilla-copa": "quad", estocadas: "quad", "peso-muerto-rumano": "ham", "press-banca": "chest", "press-mancuernas": "chest",
  flexiones: "chest", dominadas: "back", "remo-mancuerna": "back", "press-militar-mancuernas": "shoulder", "laterales-mancuernas": "shoulder", "curl-mancuernas": "arm", plancha: "core"
};
/** De una sola articulación: rango más alto y menos descanso, nunca 4 a 6 pesadas. */
const ISOLATION = new Set(["extension-cuadriceps", "femoral-sentado", "isquios", "pec-deck", "pullover", "laterales-maquina", "laterales-mancuernas", "face-pull", "pec-deck-inverso"]);
export const isIsolation = (id: string) => ISOLATION.has(id);

export const MUSCLE_GROUPS: [string, string[]][] = [
  ["Pecho", ["pecho"]],
  ["Espalda", ["dorsal", "espalda-media", "espalda-baja"]],
  ["Hombros", ["hombro-frontal", "hombro-lateral", "hombro-posterior"]],
  ["Bíceps", ["biceps"]],
  ["Tríceps", ["triceps"]],
  ["Cuádriceps", ["cuadriceps"]],
  ["Isquios", ["isquios"]],
  ["Glúteos", ["gluteo"]],
  ["Gemelos", ["gemelo"]],
  ["Abdomen", ["core"]]
];
/** Serie directa cuenta 1; si el músculo solo ayuda, media (Pelland 2026). */
export function setCredit(ex: Exercise, muscles: string[]): number {
  return muscles.some((m) => ex.primary.includes(m)) ? 1 : muscles.some((m) => ex.secondary.includes(m)) ? 0.5 : 0;
}
export const FOCUS = {
  pecho: ["Pecho", ["Pecho"], ["chest"]], espalda: ["Espalda", ["Espalda"], ["back"]], hombros: ["Hombros", ["Hombros"], ["shoulder"]],
  brazos: ["Brazos", ["Bíceps", "Tríceps"], ["arm"]], piernas: ["Piernas", ["Cuádriceps", "Isquios"], ["quad", "ham"]], gluteos: ["Glúteos", ["Glúteos"], ["glute"]]
} as const;
export type Focus = keyof typeof FOCUS;
export const focusMuscles = (s: Settings): readonly string[] => (s.focus ? FOCUS[s.focus][1] : []);
export const BIG = ["Pecho", "Espalda", "Cuádriceps", "Isquios"];
/** Series por semana a las que apunta la rutina. Los números son criterio de la app. */
export function weeklyTarget(settings: Settings): Record<string, number> {
  const more = settings.experience === "trained" && settings.goal !== "fitness";
  return Object.fromEntries(MUSCLE_GROUPS.map(([name]) => {
    const base = name === "Espalda" ? (more ? 12 : 8) : BIG.includes(name) ? (more ? 10 : 6) : name === "Hombros" || name === "Glúteos" ? (more ? 8 : 6) : more ? 6 : 4;
    return [name, base + (focusMuscles(settings).includes(name) ? (more ? 4 : 2) : 0)];
  }));
}
export function plannedVolume(plan: Plan): { name: string; sets: number }[] {
  const list = allPlanExercises(plan);
  return MUSCLE_GROUPS.map(([name, muscles]) => ({ name, sets: list.reduce((sum, ex) => sum + ex.sets * setCredit(ex, muscles), 0) }));
}
export const GROUP_LABEL: Record<Group, string> = { quad: "Piernas / cuádriceps", glute: "Glúteos", ham: "Isquiotibiales", chest: "Pecho", back: "Espalda", shoulder: "Hombros", arm: "Brazos", calf: "Gemelos", core: "Abdomen" };
export function groupFor(id: string): Group {
  const kind = customKind(id);
  if (kind) return CUSTOM_KINDS[kind][1];
  if (freeGroups[id]) return freeGroups[id];
  return (Object.keys(groupIds) as Group[]).find(g => (groupIds[g] as readonly string[]).includes(id)) ?? "core";
}
export const catalogIdOf = (ex: Exercise) => ex.catalogId ?? ex.id;
export const machineKey = (gym: GymId, id: string) => gym + "/" + id;
export const getMachine = (inventory: Inventory, gym: GymId, id: string) => inventory[machineKey(gym,id)];
export function available(settings: Settings, inventory: Inventory): string[] {
  return CATALOG.filter(e => {
    if(settings.excluded?.includes(e.id))return false;
    const status = getMachine(inventory, settings.gym, e.id)?.status;
    return settings.confirmedOnly && !e.free ? status === "confirmed" : status !== "unavailable";
  }).map(e => e.id);
}
const MAJOR: Group[] = ["quad", "chest", "back", "ham", "shoulder"];
export function rowFor(catalogId: string, id: string, settings: Settings): Row {
  const compound = MAJOR.includes(groupFor(catalogId)) && !isIsolation(catalogId);
  const strength = settings.goal === "strength" && compound && settings.experience === "trained";
  const fitness = settings.goal === "fitness";
  const sets = fitness || settings.experience === "starting" || settings.minutes <= 30 ? 2 : 3;
  if (catalogById(catalogId)?.timed) return { id, catalogId, sets, repMin: 20, repMax: 45, rest: 90 };
  // Fuerza: 4–6 con 2 en reserva ronda el 80–85 % del máximo (ACSM 2026: ≥80 %).
  return { id, catalogId, sets, repMin: strength ? 4 : fitness ? 10 : 8, repMax: strength ? 6 : fitness ? 15 : compound ? 12 : 15, rest: strength ? 150 : compound ? 120 : 90 };
}

/**
 * Primero lo básico de cada día y después, serie por serie, lo que más falta para
 * llegar al objetivo semanal de cada músculo, mientras entre en el tiempo.
 */
export function generatePlan(settings: Settings, inventory: Inventory, id: string, createdAt: string): Plan {
  const ids = available(settings, inventory).filter((x) => !catalogById(x)!.free);
  const targets = weeklyTarget(settings);
  const focus = focusMuscles(settings);
  const heavy = settings.goal === "strength" && settings.experience === "trained";
  const split = settings.days === 4;
  const first = (groups: Group[]) => { const own: readonly string[] = settings.focus ? FOCUS[settings.focus][2] : []; return [...groups].sort((a, b) => Number(own.includes(b)) - Number(own.includes(a))); };
  const maxRows = settings.minutes <= 30 ? 5 : settings.minutes <= 45 ? 7 : settings.minutes <= 60 ? 8 : 9;
  const illustrated = (x: string) => catalogById(x)?.hasReference !== false;
  const days: PlanDay[] = Array.from({ length: settings.days }, (_, i) => ({ id: "dia-" + (i + 1), name: split ? (i % 2 === 0 ? "Torso" : "Piernas") : "Cuerpo completo " + (i + 1), rows: [] }));
  const fits = (day: PlanDay, row: Row) => day.rows.length < maxRows && estimateMinutes({ ...day, rows: [...day.rows, row] }) <= settings.minutes;
  const has = (day: PlanDay, x: string) => day.rows.some((r) => r.catalogId === x);
  const allowed = (i: number): Group[] => !split ? [...MAJOR, "glute", "arm", "calf", "core"] : i % 2 === 0 ? ["chest", "back", "shoulder", "arm", "core"] : ["quad", "ham", "glute", "calf", "core"];

  days.forEach((day, i) => {
    const base: Group[] = !split ? ["quad", "chest", "back", "ham"] : i % 2 === 0 ? ["chest", "back", "shoulder"] : ["quad", "ham"];
    const turn = split ? i >> 1 : i;
    for (const g of first(base)) {
      let options = ids.filter((x) => groupFor(x) === g);
      const seen = options.filter(illustrated);
      if (seen.length) options = seen;
      const compound = options.filter((x) => !isIsolation(x));
      if (heavy && compound.length) options = compound;
      options = (groupIds[g] as readonly string[]).filter((x) => options.includes(x));
      // Dos variantes por músculo y no más: se repiten lo suficiente para progresar.
      const pick = options[turn % Math.min(2, options.length)];
      if (!pick) continue;
      const row = rowFor(pick, "", settings);
      if (!day.rows.length || fits(day, row)) day.rows.push(row);
    }
  });

  const planOf = (): Plan => ({ id, name: "", settings, days, createdAt, mode: "generated", provisional: false });
  for (let guard = 0; guard < 40; guard++) {
    const done = Object.fromEntries(plannedVolume(planOf()).map((v) => [v.name, v.sets]));
    // Al menos la mitad tiene que ser trabajo directo, no solo ayuda de otro ejercicio.
    const missing = Object.fromEntries(MUSCLE_GROUPS.map(([name, m]) => {
      const direct = days.flatMap((d) => d.rows).reduce((n, r) => n + (setCredit(catalogById(r.catalogId)!, m) === 1 ? r.sets : 0), 0);
      return [name, Math.max(0, targets[name] - done[name], targets[name] / 2 - direct)];
    }));
    const used = days.flatMap((d) => d.rows.map((r) => r.catalogId));
    let best: { score: number; day: PlanDay; row: Row } | null = null;
    days.forEach((day, i) => {
      for (const x of ids) {
        if (!allowed(i).includes(groupFor(x)) || has(day, x)) continue;
        const ex = catalogById(x)!;
        const row = rowFor(x, "", settings);
        const direct = MUSCLE_GROUPS.filter(([, m]) => setCredit(ex, m) === 1);
        // Tiene que faltarle de verdad a lo que trabaja directo: media ayuda no justifica una máquina más.
        if (Math.max(...direct.map(([name]) => missing[name])) < row.sets / 2 || !fits(day, row)) continue;
        let score = 0;
        for (const [name, m] of MUSCLE_GROUPS) {
          const adds = setCredit(ex, m) * row.sets, room = missing[name];
          score += (focus.includes(name) ? 2.5 : BIG.includes(name) ? 1.5 : 1) * Math.min(adds, room) - 0.5 * Math.max(0, adds - room);
        }
        const fresh = direct.some(([, m]) => !day.rows.some((r) => setCredit(catalogById(r.catalogId)!, m) === 1));
        score += 3 * Math.max(...direct.map(([name]) => missing[name] / targets[name])) + (fresh ? 1 : 0) + (illustrated(x) ? 2 : 0) + (used.includes(x) ? 0 : 0.5)
          // Los empujes ya ayudan al hombro de adelante y los remos al de atrás; al costado, nada.
          + (ex.primary.includes("hombro-lateral") && !used.includes(x) ? 4 : 0)
          + (settings.focus && (FOCUS[settings.focus][2] as readonly string[]).includes(groupFor(x)) ? 4 : 0) - day.rows.length * 0.3;
        if (!best || score > best.score + 1e-9) best = { score, day, row };
      }
    });
    if (!best) break;
    const { day, row } = best as { day: PlanDay; row: Row };
    day.rows.push(row);
  }
  const rank = (r: Row) => { const g = groupFor(r.catalogId); return MAJOR.includes(g) ? 0 : g === "core" ? 2 : 1; };
  days.forEach((day, i) => { day.rows = [...day.rows].sort((a, b) => rank(a) - rank(b)).map((r, j) => ({ ...r, id: `p-${id}-${i + 1}-${j + 1}` })); });
  return { ...planOf(), name: GOALS[settings.goal] + ", " + settings.days + " días", provisional: days.some((d) => d.rows.some((r) => getMachine(inventory, settings.gym, r.catalogId)?.status !== "confirmed")) };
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
    gym:isGym(s.gym)?s.gym:DEFAULT_SETTINGS.gym,
    confirmedOnly:s.confirmedOnly===true,
    ...(typeof s.focus==="string"&&Object.hasOwn(FOCUS,s.focus)?{focus:s.focus}:{}),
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
      if(!r || typeof r.id!=="string" || !r.id.startsWith("p-"+p.id+"-") || !/^[a-zA-Z0-9-]{1,120}$/.test(r.id) || seen.has(r.id))return [];
      const own=registerCustom(r.catalogId,r.name);
      if(!own&&!catalogById(r.catalogId))return [];
      seen.add(r.id);
      const timed=!own&&catalogById(r.catalogId)?.timed===true, top=timed?180:30;
      // Antes la plancha se guardaba con un rango de repeticiones.
      const old=timed&&n(r.repMax,1,top,45)<20;
      const lo=old?20:n(r.repMin,1,top,8);
      return [{id:r.id,catalogId:r.catalogId,...(own?{name:own.name}:{}),sets:n(r.sets,1,6,2),repMin:lo,repMax:old?45:n(r.repMax,lo,top,12),rest:n(r.rest,30,300,120)}];
    });
    return [{id:"dia-"+(i+1),name:String(d.name??"Entrenamiento").slice(0,80),rows}];
  });
  if (!days.length) return null;
  return {id:p.id,name:String(p.name??"Mi rutina").slice(0,100),settings:normalizeSettings(p.settings),days,createdAt:typeof p.createdAt==="string"?p.createdAt:"",mode:p.mode==="manual"?"manual":"generated",provisional:p.provisional!==false};
}
export function normalizeInventory(raw: unknown): Inventory {
  if(!raw||typeof raw!=="object")return {};
  const out:Inventory={};
  for (const [key,value] of Object.entries(raw as Record<string,Machine>)) {
    const [gym,id,...rest]=key.split("/");
    if (rest.length || !isGym(gym) || !catalogById(id)) continue;
    if (!value || !["confirmed","unavailable","candidate"].includes(value.status)) continue;
    out[key]={status:value.status, ...(typeof value.photo==="string"&&value.photo.length<=350000&&/^data:image\/(jpeg|png|webp);base64,/.test(value.photo)?{photo:value.photo}:{}),...(typeof value.model==="string"?{model:value.model.slice(0,100)}:{}),...(typeof value.step==="number"&&value.step>=0.5&&value.step<=25?{step:Math.round(value.step*2)/2}:{})};
  }
  return out;
}
