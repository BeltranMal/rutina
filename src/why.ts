// Explica una rutina con las mismas reglas que la generaron (planner.ts). Puro.
import { MUSCLE_GROUPS, setCredit } from "./history.ts";
import { allPlanExercises, groupFor, type Group, type Plan } from "./planner.ts";

export type Reason = { title: string; text: string; basis: "evidencia" | "criterio" };

export function plannedVolume(plan: Plan): { name: string; sets: number }[] {
  const list = allPlanExercises(plan);
  return MUSCLE_GROUPS.map(([name, muscles]) => ({ name, sets: list.reduce((sum, ex) => sum + ex.sets * setCredit(ex, muscles), 0) })).filter((v) => v.sets > 0);
}

/** Reglas del generador para estas respuestas. */
export function reasons({ settings }: Plan): Reason[] {
  const { goal, days, experience, minutes } = settings;
  const strong = goal === "strength" && experience === "trained";
  return [
    { title: days === 4 ? "Torso y piernas, dos veces cada uno" : `Cuerpo completo, ${days} veces`, basis: "evidencia",
      text: `Elegiste ${days} días. ${days === 4 ? "Con cuatro alcanza para separar torso y piernas y repetir cada mitad." : "Con dos o tres, la forma de repetir cada músculo grande es trabajarlo en todas las sesiones."} La referencia es entrenar cada músculo al menos dos veces por semana.` },
    { title: goal === "fitness" || experience === "starting" || minutes <= 30 ? "Dos series por ejercicio" : "Tres series por ejercicio", basis: "evidencia",
      text: minutes <= 30 ? "Con 30 minutos, dos series dejan lugar para trabajar más músculos." : goal === "fitness" ? "Para estado físico general, dos series cumplen el mínimo recomendado." : experience === "starting" ? "Dos es el mínimo recomendado y alcanza para empezar. Con un mes de constancia te propongo sumar la tercera." : "Ya venís entrenando: más series por semana ayudan a ganar músculo, cada vez un poco menos." },
    strong
      ? { title: "4 a 6 repeticiones en los ejercicios grandes", basis: "evidencia", text: "Para fuerza convienen cargas altas, de 80 % de tu máximo o más. Ese rango te lleva ahí." }
      : { title: goal === "fitness" ? "10 a 15 repeticiones" : "8 a 12 repeticiones, o hasta 15 en los chicos", basis: "criterio", text: `Es un rango cómodo para controlar la técnica y subir de a poco en máquinas.${goal === "strength" ? " Cuando lleves unos meses, los ejercicios grandes pasan a 4 a 6." : ""}` },
    { title: "Primero los músculos grandes", basis: "criterio",
      text: days === 4 ? "Pecho y espalda, o cuádriceps e isquios, van al principio, cuando estás descansado. Brazos, gemelos y abdomen, al final." : "Cuádriceps, pecho, espalda, isquios y hombros van en ese orden. Después entran brazos, gemelos, abdomen o glúteos, que rotan entre días." },
    { title: "Máquinas en lugar de barras", basis: "evidencia",
      text: "Máquinas y pesos libres rinden parecido. Si preferís barra o mancuernas, cambialas: están en la lista." },
    { title: "Ejercicios que rotan", basis: "criterio",
      text: "Para un mismo músculo cambio de ejercicio entre días cuando hay otro disponible, y salteo los que evitás o marcaste que no están." },
    { title: `Que entre en ${minutes} minutos`, basis: "criterio",
      text: "Sumo entrada en calor, series, descansos y cambios de máquina. Si no entra, saco del final, así lo principal queda siempre." }
  ];
}

/** Grupos grandes que la rutina no toca: se avisa, no se bloquea. */
export function missingGroups(plan: Plan): Group[] {
  const present = new Set(plan.days.flatMap((d) => d.rows.map((r) => groupFor(r.catalogId))));
  return (["quad", "ham", "chest", "back", "shoulder"] as Group[]).filter((g) => !present.has(g));
}
