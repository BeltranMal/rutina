import { AdviceCard } from "./coach-view.tsx";
import { musclesOf, type Advice } from "./coach.ts";
import type { Store } from "./store.ts";
import { addDays, dayStatus, isLight, localDay, monday, sessionExercises, targetFor, trainedDates, weekdaysOf, type HistoryIndex, type Today } from "./history.ts";
import { estimateMinutes, planDays } from "./planner.ts";
import { Mascot } from "./mascot.tsx";
import { currentPlan, type State } from "./state.ts";
import { DAY_LETTERS, Thumb, dayName, fromLocalDay, kgText, longDate } from "./ui.tsx";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <section class="welcome">
      <Mascot />
      <div>
        <h1>¡Hola!</h1>
        <p>Soy Rutina. Te propongo qué hacer, con cuánto peso y cuándo subir. Vos cambiás lo que quieras.</p>
        <button type="button" class="primary" onClick={onStart}>Armar mi rutina</button>
        <p class="quiet">Sin cuenta. Funciona también sin señal.</p>
      </div>
    </section>
  );
}

function relativeDay(date: string, now: number): string {
  if (date === localDay(addDays(new Date(now), 1))) return "mañana";
  return "el " + dayName(fromLocalDay(date).getDay());
}

export function WeekStrip({ state, now }: { state: State; now: number }) {
  const trained = trainedDates(state);
  const weekdays = weekdaysOf(currentPlan(state));
  const start = monday(new Date(now));
  return (
    <ol class="week" aria-label="Esta semana">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i);
        const date = localDay(d);
        const done = trained.has(date);
        const planned = weekdays.includes(d.getDay());
        const isToday = date === localDay(now);
        return (
          <li key={date} class={(done ? "done " : planned ? "planned " : "") + (isToday ? "is-today" : "")} aria-label={`${dayName(d.getDay())} ${d.getDate()}: ${done ? "entrenaste" : planned ? "día de entrenar" : "descanso"}`}>
            <span>{DAY_LETTERS[d.getDay()]}</span><b>{d.getDate()}</b>
          </li>
        );
      })}
    </ol>
  );
}

export function TodayView(props: { store: Store; index: HistoryIndex; now: number; today: Today; onStart: () => void; advice: Advice | null }) {
  const { index, now, today } = props;
  const { state } = props.store;
  const plan = currentPlan(state);
  const list = sessionExercises(state, today.week, today.day);
  const info = planDays(plan).find((d) => d.id === today.day)!;
  const planDay = plan?.days.find((d) => d.id === today.day);
  const status = dayStatus(state, today.week, today.day, now);
  const name = state.coachProfile?.name;

  const title = today.mode === "active" ? "Seguí donde quedaste"
    : today.mode === "done" ? "Listo por hoy"
    : today.mode === "rest" ? "Hoy descansás"
    : name ? `${name}, hoy entrenás` : "Hoy entrenás";
  const light = isLight(state, now);
  const minutes = planDay ? estimateMinutes({ ...planDay, rows: planDay.rows.map((r, i) => ({ ...r, sets: list[i]?.sets ?? r.sets })) }) : 60;
  const subtitle = today.mode === "active" ? `Llevás ${status.done} de ${status.total} series.`
    : today.mode === "train" ? `${info.focus}, unos ${minutes} minutos.`
    : `La próxima es ${relativeDay(today.nextDate, now)}: ${info.focus.toLowerCase()}, unos ${minutes} minutos.`;
  const muscles = musclesOf(list).map((m) => m.toLowerCase());
  const targets = list.map((ex) => ({ ex, target: targetFor(state, index, ex, today.week, now) }));
  const ups = targets.filter((t) => t.target.kind === "load").length;

  return (
    <section class="today">
      <p class="date">{capital(longDate(now))}</p>
      <div class={today.mode === "rest" || today.mode === "done" ? "with-mascot" : ""}><div>
        <h1>{title}</h1>
        <p class="lead">{subtitle}{today.mode !== "active" && ups > 0 ? ` Subís de peso en ${ups === 1 ? "un ejercicio" : ups + " ejercicios"}.` : ""}</p>
      </div>{today.mode === "rest" || today.mode === "done" ? <Mascot pose="descansa" /> : null}</div>
      <WeekStrip state={state} now={now} />
      {props.advice ? <AdviceCard advice={props.advice} store={props.store} /> : null}

      <h2>{today.mode === "train" || today.mode === "active" ? "Lo que hacés hoy" : "Lo que viene"}</h2>
      <p class="muscles">{light ? "Semana liviana: mitad de series y sin apretar. " : ""}{muscles.length ? `Trabajás ${muscles.length > 1 ? muscles.slice(0, -1).join(", ") + " y " + muscles.at(-1) : muscles[0]}.` : ""}</p>
      <ul class="board">
        {targets.map(({ ex, target }) => (
          <li key={ex.id}>
            <Thumb ex={ex} inventory={state.inventory} plan={plan} />
            <div><strong>{ex.name}</strong><span class={"tag is-" + target.kind}>{target.short}</span></div>
            <p class="load">{target.kg ? <b>{kgText(target.kg)}<small> kg</small></b> : null}<span>{ex.sets} × {target.reps}{ex.timed ? " s" : ""}</span></p>
          </li>
        ))}
      </ul>

      <div class="dock">
        <button type="button" class={today.mode === "train" || today.mode === "active" ? "primary" : "secondary"} onClick={props.onStart}>
          {today.mode === "active" ? "Continuar entrenamiento" : today.mode === "train" ? "Empezar entrenamiento" : "Entrenar igual"}
        </button>
      </div>
    </section>
  );
}
