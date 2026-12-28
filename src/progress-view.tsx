import { useState } from "preact/hooks";
import { activeWeight, blankProfile, localDate, recordBodyWeight } from "./coach-profile.ts";
import { addDays, bestSets, localDay, monday, trainedDates, weekdaysOf, weeklyVolume, type Best, type HistoryIndex } from "./history.ts";
import { catalogById } from "./planner.ts";
import { currentPlan } from "./state.ts";
import type { Store } from "./store.ts";
import { kgText, parseNumber, setText, shortDate } from "./ui.tsx";

const WEEKS = 8;

export function ProgressView({ store, index, now }: { store: Store; index: HistoryIndex; now: number }) {
  const { state } = store;
  const gym = currentPlan(state)?.settings.gym ?? null;
  const exercises = [...index].flatMap(([id, all]) => {
    const ex = catalogById(id);
    const records = all.filter((r) => gym === null || r.gym === null || r.gym === gym);
    return ex && records.length ? [{ ex, best: bestSets(ex, records), last: records[0].order }] : [];
  }).sort((a, b) => b.last - a.last);
  const volume = weeklyVolume(state, now).filter((v) => v.planned > 0 || v.done > 0);
  const scale = Math.max(12, ...volume.map((v) => Math.max(v.planned, v.done)));

  return (
    <section class="progress">
      <h1>Progreso</h1>
      <Consistency store={store} now={now} />

      <h2>Tus marcas</h2>
      {exercises.length ? <ul class="marks">{exercises.map(({ ex, best }) => {
        const first = best[0], last = best.at(-1)!;
        const change = Math.round((100 * (last.max - first.max)) / (first.max || 1));
        return (
          <li key={ex.id}>
            <div><strong>{ex.name}</strong><small>{best.length > 1 && (first.kg !== last.kg || first.reps !== last.reps) ? `Empezaste con ${setText(ex, first.kg, first.reps)}` : "Tu primera marca"}</small></div>
            <Spark points={best.slice(-12)} />
            <p><b>{setText(ex, last.kg, last.reps)}</b>{best.length > 1 && first.max > 0 && change !== 0 && !ex.body ? <span class={change > 0 ? "up" : ""}>{change > 0 ? "+" : "−"}{Math.abs(change)} % de fuerza</span> : null}</p>
          </li>
        );
      })}</ul> : <p class="empty">Cuando registres tu primera sesión, acá vas a ver cuánto subís en cada ejercicio.</p>}
      {exercises.length ? <p class="quiet">La fuerza se estima con el peso y las repeticiones de tu mejor serie, para poder comparar días distintos.</p> : null}

      <h2>Series por músculo esta semana</h2>
      <ul class="volume">{volume.map((v) => (
        <li key={v.name} aria-label={`${v.name}: ${kgText(v.done)} de ${kgText(v.planned)} series`}><span>{v.name}</span><div class="bar"><i class="planned" style={{ width: (100 * v.planned) / scale + "%" }} /><i class="done" style={{ width: (100 * v.done) / scale + "%" }} /><em style={{ left: 1000 / scale + "%" }} /></div><b>{kgText(v.done)}<small> de {kgText(v.planned)}</small></b></li>
      ))}</ul>
      <p class="quiet">La línea marca 10 series, desde donde crece más el músculo. Menos también funciona, sobre todo si estás empezando. Si un músculo solo ayuda, la serie cuenta media.</p>

      <BodyWeight store={store} />

      <details class="how"><summary>Cómo decide la app cuándo subir</summary>
        <ol>
          <li>Buscás un peso con el que termines cada serie pudiendo hacer 1 a 3 más.</li>
          <li>Mientras te sobre margen, sumás una repetición por sesión. La plancha suma segundos.</li>
          <li>Al llegar al tope del rango en todas las series, subís un salto de la máquina y volvés a menos repeticiones.</li>
          <li>Si llegás al límite, repetís. Si te trabás tres sesiones, bajás cerca de 10 % y volvés a subir. Si se repite, te ofrece otro ejercicio o una serie más.</li>
          <li>Después de tres semanas sin hacer un ejercicio, arrancás más liviano.</li>
          <li>Con un mes de constancia, te propone una serie más en uno o dos músculos.</li>
          <li>Si rendís menos en varios ejercicios, te ofrece una semana liviana. Cada ocho semanas revisan juntos qué funcionó.</li>
        </ol>
        <p>Subir repeticiones o subir peso da resultados parecidos (<a href="https://peerj.com/articles/14142/" target="_blank" rel="noreferrer">Plotkin 2022</a>), no hace falta llegar al fallo y el volumen semanal es lo que más pesa para ganar músculo (<a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/" target="_blank" rel="noreferrer">ACSM 2026</a>, <a href="https://doi.org/10.1007/s40279-025-02344-w" target="_blank" rel="noreferrer">Pelland 2026</a>). Los porcentajes y plazos exactos son criterio de la app.</p>
      </details>
    </section>
  );
}

function Consistency({ store, now }: { store: Store; now: number }) {
  const trained = trainedDates(store.state);
  const goal = weekdaysOf(currentPlan(store.state)).length;
  const start = addDays(monday(new Date(now)), -7 * (WEEKS - 1));
  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => localDay(addDays(start, w * 7 + d))));
  const counts = weeks.map((days) => days.filter((d) => trained.has(d)).length);
  const current = counts.at(-1)!;
  return (
    <>
      <p class="lead">{current === 0 ? `Esta semana todavía no entrenaste. Tu plan son ${goal} días.` : current >= goal ? `Cumpliste tu semana: ${current} ${current === 1 ? "día" : "días"}.` : `Esta semana vas ${current} de ${goal} días.`}</p>
      <div class="calendar" role="img" aria-label={`Días entrenados en las últimas ${WEEKS} semanas: ${counts.join(", ")}`}>
        {weeks.map((days, w) => <div key={days[0]}>{days.map((d) => <i key={d} class={trained.has(d) ? "on" : d === localDay(now) ? "now" : ""} />)}<small>{w % 2 === 1 ? shortDate(days[0] + "T00:00:00") : ""}</small></div>)}
      </div>
    </>
  );
}

function Spark({ points }: { points: Best[] }) {
  if (points.length < 2) return <span class="spark" />;
  const max = Math.max(...points.map((p) => p.max)), min = Math.min(...points.map((p) => p.max));
  const xy = points.map((p, i) => [4 + (72 * i) / (points.length - 1), max === min ? 16 : 28 - (24 * (p.max - min)) / (max - min)]);
  return <svg class="spark" viewBox="0 0 80 32" aria-hidden="true"><polyline points={xy.map((p) => p.join(",")).join(" ")} /><circle cx={xy.at(-1)![0]} cy={xy.at(-1)![1]} r="3.5" /></svg>;
}

function BodyWeight({ store }: { store: Store }) {
  const { coachProfile } = store.state;
  const profile = coachProfile ?? blankProfile(currentPlan(store.state)?.settings);
  const current = activeWeight(profile);
  const [text, setText] = useState("");
  const kg = parseNumber(text);
  const valid = text.trim() !== "" && kg >= 25 && kg <= 350;
  const first = profile.bodyWeights[0];
  const delta = current !== null && first ? Math.round((current - first.kg) * 10) / 10 : 0;
  return (
    <>
      <h2>Peso corporal</h2>
      <p class="body-weight">{current !== null ? <><b>{kgText(current)} kg</b>{delta !== 0 ? <span>{delta > 0 ? "+" : "−"}{kgText(Math.abs(delta))} kg desde el {shortDate(first.date + "T00:00:00")}</span> : null}</> : "Todavía no lo registraste. Es opcional."}</p>
      <form class="inline-form" onSubmit={(e) => { e.preventDefault(); if (!valid) return; store.saveCoachProfile(recordBodyWeight(profile, kg, localDate())); setText(""); }}>
        <input inputMode="decimal" aria-label="Peso corporal en kg" placeholder="Peso de hoy" value={text} onInput={(e) => setText(e.currentTarget.value)} /><button type="submit" class="secondary" disabled={!valid}>Registrar</button>
      </form>
    </>
  );
}
