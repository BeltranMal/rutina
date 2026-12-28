// Explica una rutina con las mismas reglas que la generaron (planner.ts). Puro.
import type { Source } from "./evidence.ts";
import { FOCUS, groupFor, weeklyTarget, type Group, type Plan } from "./planner.ts";

export type Reason = { title: string; text: string; basis: "evidencia" | "criterio"; sources?: Source[] };

/** Reglas del generador para estas respuestas. */
export function reasons({ settings }: Plan): Reason[] {
  const { goal, days, experience, minutes } = settings;
  const targets = weeklyTarget(settings);
  const strong = goal === "strength" && experience === "trained";
  return [
    { title: "Parte de cuánto necesita cada músculo", basis: "evidencia", sources: ["acsm", "pelland"],
      text: "Lo que más pesa para ganar músculo es cuántas series hace cada uno por semana, con cada serie extra sumando un poco menos." },
    { title: `Alrededor de ${targets["Cuádriceps"]} series para los grandes y ${targets.Gemelos} para los chicos`, basis: "criterio",
      text: `Lleno primero lo que más falta, contando media serie cuando un músculo solo ayuda.${settings.focus ? ` ${FOCUS[settings.focus][0]} suma más porque lo elegiste.` : ""} Si el tiempo no alcanza, quedan por debajo.` },
    { title: days === 4 ? "Torso y piernas, dos veces cada uno" : `Cuerpo completo, ${days} veces`, basis: "criterio", sources: ["acsm", "pelland"],
      text: `Elegiste ${days} días. ${days === 4 ? "Con cuatro alcanza para separar torso y piernas y repetir cada mitad." : "Con dos o tres, la forma de repetir cada músculo grande es trabajarlo en todas las sesiones."} Repetir cada músculo dos veces por semana ayuda a la fuerza. Para ganar músculo importa más el total de series; repartirlas las hace más llevaderas.` },
    { title: goal === "fitness" || experience === "starting" || minutes <= 30 ? "Dos series por ejercicio" : "Tres series por ejercicio", basis: "evidencia", sources: ["acsm"],
      text: minutes <= 30 ? "Con 30 minutos, dos series dejan lugar para trabajar más músculos." : goal === "fitness" ? "Para estado físico general, dos series cumplen el mínimo recomendado." : experience === "starting" ? "Dos es el mínimo recomendado y alcanza para empezar. Con un mes de constancia te propongo sumar la tercera." : "Ya venís entrenando: más series por semana ayudan a ganar músculo, cada vez un poco menos." },
    strong
      ? { title: "4 a 6 repeticiones en los ejercicios grandes", basis: "evidencia", sources: ["acsm"], text: "Para fuerza convienen cargas altas, de 80 % de tu máximo o más. Ese rango te lleva ahí." }
      : { title: goal === "fitness" ? "10 a 15 repeticiones" : "8 a 12 repeticiones, o hasta 15 en los de un solo músculo", basis: "criterio", text: `Es un rango cómodo para controlar la técnica y subir de a poco en máquinas.${goal === "strength" ? " Cuando lleves unos meses, los ejercicios grandes pasan a 4 a 6." : ""}` },
    { title: "Primero los músculos grandes", basis: "criterio",
      text: days === 4 ? "Pecho y espalda, o cuádriceps e isquios, van al principio, cuando estás descansado. Brazos, gemelos y abdomen, al final." : "Cuádriceps, pecho, espalda, isquios y hombros van en ese orden. Después entran brazos, gemelos, abdomen o glúteos, según lo que falte." },
    { title: "Máquinas en lugar de barras", basis: "criterio", sources: ["acsm"],
      text: "Para la fuerza, máquinas y pesos libres rinden parecido; para el músculo faltan estudios. Si preferís barra o mancuernas, cambialas: están en la lista." },
    { title: strong ? "Descansos de 1 minuto y medio a 2 y medio" : "Descansos de 1 minuto y medio a 2", basis: "evidencia", sources: ["singer"],
      text: "Descansar más de un minuto parece ayudar un poco a ganar músculo; más de un minuto y medio no mostró una diferencia clara. Si necesitás más para rendir, tomátelo." },
    { title: "Dos variantes por músculo", basis: "criterio",
      text: "Alterno entre dos ejercicios para lo principal: repetís cada uno lo suficiente para progresar. Salteo los que evitás o marcaste que no están." },
    { title: `Que entre en ${minutes} minutos`, basis: "criterio",
      text: "Sumo entrada en calor, series, descansos y cambios de máquina. Lo principal entra primero." }
  ];
}

/** Grupos grandes que la rutina no toca: se avisa, no se bloquea. */
export function missingGroups(plan: Plan): Group[] {
  const present = new Set(plan.days.flatMap((d) => d.rows.map((r) => groupFor(r.catalogId))));
  return (["quad", "ham", "chest", "back", "shoulder"] as Group[]).filter((g) => !present.has(g));
}
