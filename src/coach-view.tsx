import { useState } from "preact/hooks";
import { alternative, markPain, skipSlot, type Advice } from "./coach.ts";
import { stepFor } from "./history.ts";
import { catalogIdOf } from "./planner.ts";
import { slotKey, type Exercise } from "./program.ts";
import { lower } from "./progression.ts";
import type { Store } from "./store.ts";
import { Sheet, kgText } from "./ui.tsx";

/** Una sola cosa por vez, siempre con la opción de decir que no. */
export function AdviceCard({ advice, store }: { advice: Advice; store: Store }) {
  return (
    <aside class="callout advice" aria-label="Consejo del entrenador">
      <h2>{advice.title}</h2>
      <p>{advice.text}</p>
      {advice.items?.length ? <ul>{advice.items.map((i) => <li key={i.name + i.note}><span>{i.name}{i.why ? <small>{i.why}</small> : null}</span><b>{i.note}</b></li>)}</ul> : null}
      {advice.links?.length ? <p class="quiet">Estudios: {advice.links.map((l, i) => <>{i ? "; " : ""}<a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label}</a></>)}</p> : null}
      {advice.foot ? <p class="quiet">{advice.foot}</p> : null}
      <div>{advice.options.map((o, i) => <button key={o.label} type="button" class={i === 0 ? "secondary" : "link"} onClick={() => { const now = Date.now(), id = crypto.randomUUID(); store.apply((s) => o.apply(s, now, id)); }}>{o.label}</button>)}</div>
    </aside>
  );
}

export function PainSheet({ store, ex, week, kg, untouched, onSkip, onLighter, onClose }: { store: Store; ex: Exercise; week: number; kg: number | null; untouched: boolean; onSkip: () => void; onLighter: (kg: number) => void; onClose: () => void }) {
  const id = catalogIdOf(ex);
  // Congelado al abrir: marcar la molestia cambia qué alternativas quedan.
  const [other] = useState(() => (untouched ? alternative(store.state, id) : null));
  const less = kg ? lower(kg, stepFor(store.state, ex), 0.2, ex.body) : null;
  const act = (then: () => void) => { store.apply((s) => markPain(s, id, Date.now())); then(); onClose(); };
  return (
    <Sheet title="¿Te molesta algo?" onClose={onClose}>
      <p>Que el músculo queme o se canse es normal. Un dolor punzante, en una articulación o que aparece de golpe, no: pará este ejercicio.</p>
      {other ? <button type="button" class="primary" onClick={() => act(() => store.swapExercise(slotKey(week, ex.id), other.id))}>Hacer {other.name.toLowerCase()}</button> : null}
      <button type="button" class={other ? "secondary" : "primary"} onClick={() => act(() => { store.apply((s) => skipSlot(s, week, ex.id, Date.now())); onSkip(); })}>{untouched ? "Saltearlo hoy" : "Dejarlo acá por hoy"}</button>
      {less !== null && kg !== null && less < kg ? <button type="button" class="secondary" onClick={() => act(() => onLighter(less))}>Es leve: seguir con {less ? `${kgText(less)} kg` : "mi peso"}</button> : null}
      <p class="quiet">Queda anotado: la próxima te lo propongo más liviano y te pregunto cómo sigue. Si el dolor no se va, consultá a un profesional.</p>
    </Sheet>
  );
}
