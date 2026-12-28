import { useEffect, useRef, useState } from "preact/hooks";
import { MovementStage } from "./figure.tsx";
import { hasModel3D } from "./stage3d.tsx";
import { PainSheet } from "./coach-view.tsx";
import { cue, unskip } from "./coach.ts";
import { localDay, previousSessions, sessionExercises, skipped, stepFor, targetFor, today, upcoming, type HistoryIndex } from "./history.ts";
import { Mascot } from "./mascot.tsx";
import { available, catalogById, catalogIdOf, getMachine, groupFor, machineKey, planDays } from "./planner.ts";
import { formatRest, slotKey, type Exercise } from "./program.ts";
import { EFFORT, nextSet, restAfter, strength, warmup, workOf, type NextSet, type Target } from "./progression.ts";
import { currentPlan, secondsRemaining, sessionSummary, type SetEntry } from "./state.ts";
import type { Store } from "./store.ts";
import { Icon, Positions, Sheet, Thumb, dayName, fromLocalDay, kgText, parseNumber, setText, shortDate } from "./ui.tsx";

type Rest = { seconds: number; deadline: number; set: number };
type Props = { store: Store; index: HistoryIndex; week: number; day: string; onLeave: () => void; onFinish: () => void; onReopen: () => void };

export function SessionView({ store, index, week, day, onLeave, onFinish, onReopen }: Props) {
  const { state } = store;
  const plan = currentPlan(state);
  const list = sessionExercises(state, week, day);
  const entryOf = (ex: Exercise) => state.log[slotKey(week, ex.id)] as SetEntry | undefined;
  const count = (ex: Exercise) => (entryOf(ex) ? workOf(entryOf(ex)!).length : 0);
  const skip = (ex: Exercise) => skipped(state, slotKey(week, ex.id));
  const open = (ex: Exercise) => !skip(ex) && count(ex) < ex.sets;
  const pending = (from: number) => [...list.slice(from), ...list.slice(0, from)].find(open);

  const [currentId, setCurrentId] = useState(() => pending(0)?.id ?? list[0]?.id);
  const [rest, setRest] = useState<Rest | null>(null);
  const [lighter, setLighter] = useState<{ slot: string; kg: number } | null>(null);
  const [sheet, setSheet] = useState<"list" | "technique" | "swap" | "finish" | "pain" | null>(null);
  const [finished, setFinished] = useState(() => pending(0) === undefined);
  const position = Math.max(0, list.findIndex((ex) => ex.id === currentId));
  const ex = list[position];
  useWakeLock(!finished);

  if (!ex) return <section class="notice"><p>Este día no tiene ejercicios.</p><button type="button" class="primary" onClick={onLeave}>Volver</button></section>;
  if (finished) return <Finished store={store} index={index} week={week} day={day} list={list} onLeave={onLeave} onBack={() => { onReopen(); setFinished(false); }} />;

  const entry = entryOf(ex) ?? { reps: new Array(ex.sets).fill(0), kg: new Array(ex.sets).fill(0) };
  const planned = targetFor(state, index, ex, week, Date.now());
  const slot = slotKey(week, ex.id) + catalogIdOf(ex);
  const goal: Target = lighter?.slot === slot ? { ...planned, kind: "care", kg: lighter.kg, reps: ex.repMin, short: "Más liviano", why: "Recorrido cómodo y lento. Si vuelve a doler, dejalo por hoy." } : planned;
  const setIndex = entry.reps.findIndex((r) => r === 0);
  const heavier = lighter?.slot === slot && (workOf(entry).at(-1)?.kg ?? 0) > lighter.kg;
  const upNext: NextSet = heavier ? { kg: goal.kg, reps: goal.reps, note: goal.why } : nextSet(ex, goal, entry, stepFor(state, ex));
  const started = list.some((e) => count(e) > 0);

  function finish() {
    setSheet(null); setRest(null); onFinish(); setFinished(true); scrollTo(0, 0);
  }
  function select(id: string) {
    setCurrentId(id); setRest(null); setSheet(null); scrollTo(0, 0);
  }
  function log(kg: number, reps: number, rir: number) {
    store.logSet(ex, setIndex, reps, kg, rir);
    if (count(ex) + 1 < ex.sets) { const seconds = restAfter(ex, rir); setRest({ seconds, deadline: Date.now() + seconds * 1000, set: setIndex }); return; }
    const after = [...list.slice(position + 1), ...list.slice(0, position)].find(open);
    if (after) select(after.id); else finish();
  }
  function undo(i: number) {
    store.logSet(ex, i, 0, entry.kg[i], null); setRest(null);
  }
  const skipTo = [...list.slice(position + 1), ...list.slice(0, position)].find(open);
  const leave = () => (skipTo ? select(skipTo.id) : started ? finish() : onLeave());

  return (
    <section class="session">
      <header class="session-top">
        <button type="button" class="icon-button" aria-label="Salir de la sesión" onClick={onLeave}><Icon name="close" /></button>
        <div class="segments" role="progressbar" aria-label="Series completadas" aria-valuemin={0} aria-valuemax={list.reduce((s, e) => s + e.sets, 0)} aria-valuenow={list.reduce((s, e) => s + count(e), 0)}>
          {list.map((e) => <i key={e.id} class={e.id === ex.id ? "current" : ""}><b style={{ width: skip(e) ? "100%" : (100 * count(e)) / e.sets + "%" }} /></i>)}
        </div>
        <button type="button" class="icon-button" aria-label="Ver todos los ejercicios" onClick={() => setSheet("list")}><Icon name="list" /></button>
      </header>

      <div class="session-title">
        <h1>{ex.name}</h1>
        <button type="button" class="chip" onClick={() => setSheet("technique")}>Técnica</button>
      </div>

      {skip(ex)
        ? <div class="exercise-done"><p>Lo dejaste por hoy.</p><button type="button" class="primary" onClick={leave}>{skipTo ? `Seguir con ${skipTo.name}` : "Terminar sesión"}</button><button type="button" class="secondary" onClick={() => store.apply((s) => unskip(s, week, ex.id))}>Hacerlo igual</button></div>
        : rest && setIndex >= 0
        ? <RestPanel key={rest.deadline} rest={rest} ex={ex} tip={cue(ex, setIndex)} next={upNext} setNumber={setIndex + 1} sets={ex.sets} last={{ reps: entry.reps[rest.set], kg: entry.kg[rest.set] }} onUndo={() => undo(rest.set)} onExtend={() => setRest({ ...rest, seconds: rest.seconds + 30, deadline: Math.max(rest.deadline, Date.now()) + 30_000 })} onDone={() => setRest(null)} />
        : setIndex >= 0
          ? <SetPanel key={slot + setIndex + (lighter?.slot === slot ? lighter.kg : "")} ex={ex} goal={goal} next={upNext} setIndex={setIndex} step={stepFor(state, ex)} showWarmup={!started} onLog={log} />
          : <div class="exercise-done"><p>Ejercicio completo.</p><button type="button" class="primary" onClick={() => (skipTo ? select(skipTo.id) : finish())}>{skipTo ? `Seguir con ${skipTo.name}` : "Terminar sesión"}</button></div>}

      {entry.reps.some((r) => r > 0) && !rest ? (
        <ul class="logged" aria-label="Series registradas">
          {entry.reps.map((r, i) => r > 0 ? <li key={i}><span>Serie {i + 1}</span><b>{setText(ex, entry.kg[i], r)}</b><button type="button" aria-label={`Deshacer serie ${i + 1}`} onClick={() => undo(i)}>Deshacer</button></li> : null)}
        </ul>
      ) : null}

      <footer class="session-foot">
        {count(ex) === 0 ? <button type="button" onClick={() => setSheet("swap")}>Cambiar ejercicio</button> : null}
        {setIndex >= 0 && !skip(ex) ? <button type="button" onClick={() => setSheet("pain")}>Me molesta</button> : null}
        {skipTo ? <button type="button" onClick={() => select(skipTo.id)}>Dejar para después</button> : null}
        {started ? <button type="button" onClick={() => (pending(0) ? setSheet("finish") : finish())}>Terminar sesión</button> : null}
      </footer>

      {sheet === "list" ? (
        <Sheet title={planDays(plan).find((d) => d.id === day)?.focus ?? "Ejercicios"} onClose={() => setSheet(null)}>
          <ul class="picker">{list.map((e) => (
            <li key={e.id}><button type="button" aria-current={e.id === ex.id ? "true" : undefined} onClick={() => select(e.id)}><Thumb ex={e} inventory={state.inventory} plan={plan} /><span><strong>{e.name}</strong><small>{skip(e) ? "Lo dejaste por hoy" : count(e) >= e.sets ? "Completo" : `${count(e)} de ${e.sets} series`}</small></span>{count(e) >= e.sets ? <Icon name="check" /> : null}</button></li>
          ))}</ul>
        </Sheet>
      ) : null}
      {sheet === "technique" ? <Technique store={store} ex={ex} index={index} week={week} onClose={() => setSheet(null)} /> : null}
      {sheet === "swap" ? <Swap store={store} ex={ex} list={list} week={week} onClose={() => setSheet(null)} /> : null}
      {sheet === "pain" ? <PainSheet store={store} ex={ex} week={week} kg={upNext.kg} untouched={count(ex) === 0} onSkip={leave} onLighter={(kg) => { setRest(null); setLighter({ slot, kg }); }} onClose={() => setSheet(null)} /> : null}
      {sheet === "finish" ? (
        <Sheet title="¿Terminás acá?" onClose={() => setSheet(null)}>
          <p>Te quedan series sin hacer. Lo que registraste queda guardado y la próxima vez seguís con la sesión siguiente.</p>
          <button type="button" class="primary" onClick={finish}>Terminar sesión</button>
          <button type="button" class="secondary" onClick={() => setSheet(null)}>Seguir entrenando</button>
        </Sheet>
      ) : null}
    </section>
  );
}

/* ---- Registrar una serie ---- */

function SetPanel(props: { ex: Exercise; goal: Target; next: NextSet; setIndex: number; step: number; showWarmup: boolean; onLog: (kg: number, reps: number, rir: number) => void }) {
  const { ex, goal, next, setIndex, step } = props;
  const [kg, setKg] = useState<number | null>(next.kg);
  const [reps, setReps] = useState(next.reps);
  // El valor vale desde que se escribe: en iOS el toque en un botón puede no quitar el foco.
  const [repsDraft, setRepsDraft] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const log = (rir: number) => { if (kg === null || (!kg && !ex.body)) { setMissing(true); return; } props.onLog(kg, reps, rir); };
  const by = ex.timed ? 5 : 1;
  const warm = props.showWarmup && setIndex === 0 ? warmup(kg, step) : [];

  return (
    <div class="set-panel">
      <Positions ex={ex} />
      {setIndex === 0 ? <div class="why"><strong>{goal.short}</strong><p>{goal.why}</p></div> : next.note ? <div class="why"><strong>{next.note}</strong></div> : null}
      <p class="set-number">Serie {setIndex + 1} de {ex.sets}</p>
      <div class="controls">
        <Stack kg={kg} step={step} zero={!!ex.body} missing={missing} onChange={(v) => { setKg(v); setMissing(false); }} />
        <div class="reps">
          <button type="button" aria-label={ex.timed ? "Cinco segundos más" : "Una repetición más"} onClick={() => setReps(Math.min(300, reps + by))}>+</button>
          <label><input inputMode="numeric" aria-label={ex.timed ? "Segundos" : "Repeticiones"} value={repsDraft ?? reps} onClick={(e) => e.currentTarget.select()} onInput={(e) => { const raw = e.currentTarget.value; setRepsDraft(raw); const n = repsOf(raw); if (n) setReps(n); }} onBlur={() => setRepsDraft(null)} /><span>{ex.timed ? "seg" : "reps"}</span></label>
          <button type="button" aria-label={ex.timed ? "Cinco segundos menos" : "Una repetición menos"} onClick={() => setReps(Math.max(1, reps - by))}>−</button>
        </div>
      </div>
      {missing ? <p role="alert" class="field-error">Poné el peso que usaste para registrar la serie.</p> : null}
      {warm.length ? <p class="warmup">Antes, para entrar en calor: {warm.map((w) => `${w.reps} con ${kgText(w.kg)}\u00a0kg`).join(" y ")}.</p> : null}
      <fieldset class="effort">
        <legend>{ex.timed ? "Al terminar, ¿cuánto más aguantabas?" : "Al terminar, ¿cuántas más podías hacer?"}</legend>
        <button type="button" onClick={() => log(EFFORT.limit)}><b>{ex.timed ? "Nada" : "Ninguna"}</b><small>al límite</small></button>
        <button type="button" onClick={() => log(EFFORT.right)}><b>{ex.timed ? "Un poco" : "1 a 3"}</b><small>justo</small></button>
        <button type="button" onClick={() => log(EFFORT.easy)}><b>{ex.timed ? "Bastante" : "4 o más"}</b><small>me sobró</small></button>
      </fieldset>
    </div>
  );
}

const weightOf = (raw: string, zero: boolean) => { const n = Math.round(parseNumber(raw) * 2) / 2; return raw.trim() && (n > 0 || (zero && n === 0)) && n <= 1000 ? n : null; };
const repsOf = (raw: string) => { const n = Math.floor(parseNumber(raw)); return n >= 1 && n <= 300 ? n : null; };

/** La pila de placas de la máquina, con el pin en el peso elegido. */
function Stack({ kg, step, zero, missing, onChange }: { kg: number | null; step: number; zero: boolean; missing: boolean; onChange: (kg: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const at = kg ?? 0;
  const plate = (n: number) => {
    const value = Math.round((at + n * step) * 2) / 2;
    const ok = (value > 0 || (zero && value === 0)) && value <= 1000;
    return <button key={n} type="button" class={n < 0 ? "plate lifted" : "plate"} disabled={!ok} aria-label={ok ? `${n < 0 ? "Bajar" : "Subir"} a ${kgText(value)} kg` : undefined} onClick={() => onChange(value)}>{ok ? kgText(value) : ""}</button>;
  };
  function commit(raw: string) {
    const n = weightOf(raw, zero);
    if (n !== null) onChange(n);
    setDraft(null);
  }
  return (
    <div class="stack">
      {plate(-2)}{plate(-1)}
      <label class={"plate pinned" + (missing ? " missing" : "")}><input inputMode="decimal" aria-label="Peso en kg" placeholder="Peso" value={draft ?? (kg === null ? "" : kgText(kg))} onClick={(e) => e.currentTarget.select()} onInput={(e) => { const raw = e.currentTarget.value; setDraft(raw); const n = weightOf(raw, zero); if (n !== null) onChange(n); }} onChange={(e) => commit(e.currentTarget.value)} /><span>{zero ? "kg extra" : "kg"}</span></label>
      {plate(1)}{plate(2)}
    </div>
  );
}

/* ---- Descanso ---- */

function RestPanel(props: { rest: Rest; ex: Exercise; tip: string; next: { kg: number | null; reps: number; note: string | null }; setNumber: number; sets: number; last: { reps: number; kg: number }; onUndo: () => void; onExtend: () => void; onDone: () => void }) {
  const { rest, next } = props;
  const [left, setLeft] = useState(() => secondsRemaining(rest.deadline, Date.now()));
  const notified = useRef(false);
  useEffect(() => {
    const tick = () => setLeft(secondsRemaining(rest.deadline, Date.now()));
    const id = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [rest.deadline]);
  useEffect(() => {
    if (left > 0 || notified.current) return;
    notified.current = true;
    navigator.vibrate?.([140, 70, 140]);
    beep();
  }, [left]);
  return (
    <div class={left === 0 ? "rest over" : "rest"}>
      <p class="logged-line">Anotado: {setText(props.ex, props.last.kg, props.last.reps)} <button type="button" onClick={props.onUndo}>Corregir</button></p>
      <p role="status" class="sr-only">{left === 0 ? "Descanso terminado" : "Descansando"}</p>
      <p class="clock" role="timer">{left === 0 ? "Dale" : formatRest(left)}</p>
      <div class="rest-bar"><i style={{ transform: `scaleX(${left / rest.seconds})` }} /></div>
      <p class="rest-next">Serie {props.setNumber} de {props.sets}: <b>{next.kg !== null ? setText(props.ex, next.kg, next.reps) : next.reps}</b></p>
      {next.note ? <p class="rest-note">{next.note}</p> : null}
      <p class="tip">{props.tip}</p>
      <button type="button" class="primary" onClick={props.onDone}>{left === 0 ? "Hacer la serie" : "Saltar descanso"}</button>
      <div class="rest-actions"><button type="button" onClick={props.onExtend}>Sumar 30 segundos</button><SoundToggle /></div>
    </div>
  );
}

// iOS solo deja sonar audio desbloqueado por un toque: el contexto se crea ahí y se reusa.
let audio: AudioContext | null = null;
const soundOn = () => { try { return localStorage.getItem("rutina-sonido") === "si"; } catch { return false; } };
function beep() {
  if (!soundOn() || audio?.state !== "running") return;
  const tone = audio.createOscillator(), gain = audio.createGain();
  tone.frequency.value = 700;
  gain.gain.setValueAtTime(0.14, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35);
  tone.connect(gain); gain.connect(audio.destination);
  tone.start(); tone.stop(audio.currentTime + 0.35);
}
function unlockAudio() {
  if (!soundOn()) return;
  try { audio ??= new AudioContext(); void audio.resume().catch(() => {}); } catch {}
}
function SoundToggle() {
  const [on, setOn] = useState(soundOn);
  return <button type="button" aria-pressed={on} onClick={() => { try { localStorage.setItem("rutina-sonido", on ? "no" : "si"); } catch {} setOn(!on); unlockAudio(); }}>{on ? "Aviso con sonido" : "Aviso sin sonido"}</button>;
}

function useWakeLock(on: boolean) {
  useEffect(() => {
    addEventListener("pointerdown", unlockAudio);
    if (!on || !("wakeLock" in navigator)) return () => removeEventListener("pointerdown", unlockAudio);
    let lock: WakeLockSentinel | null = null, stopped = false;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((l) => { if (stopped) void l.release(); else lock = l; }).catch(() => {});
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => { stopped = true; removeEventListener("pointerdown", unlockAudio); document.removeEventListener("visibilitychange", acquire); void lock?.release().catch(() => {}); };
  }, [on]);
}

/* ---- Hojas ---- */

const STEPS = [1, 2, 2.5, 4, 5, 7, 7.5, 10, 15, 20];
function Technique({ store, ex, index, week, onClose }: { store: Store; ex: Exercise; index: HistoryIndex; week: number; onClose: () => void }) {
  const { state } = store;
  const plan = currentPlan(state);
  const machine = plan ? getMachine(state.inventory, plan.settings.gym, catalogIdOf(ex)) : undefined;
  const step = stepFor(state, ex);
  const history = previousSessions(index, catalogIdOf(ex), plan?.settings.gym ?? null, slotKey(week, ex.id)).slice(0, 6);
  return (
    <Sheet title={ex.name} onClose={onClose}>
      {machine?.photo ? <img class="own-photo" src={machine.photo} alt="Tu máquina" /> : null}
      <h3>Preparación</h3><p>{ex.setup}</p>
      {ex.cues.length ? <><h3>Movimiento</h3><ol class="cues">{ex.cues.map((c) => <li key={c}>{c}</li>)}</ol>
      <p class="avoid"><strong>Evitá:</strong> {ex.error}</p></> : null}
      {hasModel3D(catalogIdOf(ex)) ? <MovementStage ex={ex} /> : ex.hasReference !== false ? <details><summary>Ver el movimiento animado</summary><MovementStage ex={ex} /></details> : null}
      {plan ? (
        <><h3>Ajustar</h3>
        <label class="field">{ex.free ? "Salto de peso" : "Salto de peso de esta máquina"}
          <select value={step} onChange={(e) => store.updateInventory({ [machineKey(plan.settings.gym, catalogIdOf(ex))]: { ...(machine ?? { status: "candidate" }), step: Number(e.currentTarget.value) } })}>
            {[...new Set([...STEPS, step])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{kgText(s)} kg</option>)}
          </select>
        </label></>
      ) : null}
      {history.length ? <><h3>Últimas veces</h3><ul class="logged">{history.map((h) => <li key={h.slot}><span>{h.at ? shortDate(h.at) : "Sin fecha"}</span><b>{workOf(h.entry).map((w) => setText(ex, w.kg, w.reps)).join(", ")}</b></li>)}</ul></> : null}
      <p class="quiet">Las fotos son de referencia; tu máquina puede ser distinta. Si duele, pará.</p>
    </Sheet>
  );
}

function Swap({ store, ex, list, week, onClose }: { store: Store; ex: Exercise; list: Exercise[]; week: number; onClose: () => void }) {
  const { state } = store;
  const plan = currentPlan(state);
  const slot = slotKey(week, ex.id);
  const used = new Set(list.map(catalogIdOf));
  const group = groupFor(catalogIdOf(ex));
  const options = (plan ? available(plan.settings, state.inventory) : available({ goal: "muscle", experience: "starting", days: 3, minutes: 60, gym: "otro", confirmedOnly: false }, {}))
    .filter((id) => !used.has(id) && groupFor(id) === group).map((id) => catalogById(id)!);
  const pick = (id: string | null) => { store.swapExercise(slot, id); onClose(); };
  return (
    <Sheet title="Cambiar por hoy" onClose={onClose}>
      <p>¿Está ocupada o no la hay? Estas trabajan lo mismo. Tu rutina no cambia.</p>
      <ul class="picker">
        {state.swaps[slot] ? <li><button type="button" onClick={() => pick(null)}><span><strong>Volver al ejercicio planificado</strong></span></button></li> : null}
        {options.map((o) => <li key={o.id}><button type="button" onClick={() => pick(o.id)}><Thumb ex={o} inventory={state.inventory} plan={plan} /><span><strong>{o.name}</strong></span></button></li>)}
      </ul>
      {options.length === 0 ? <p>No quedan alternativas para este músculo. Podés dejarlo para después.</p> : null}
    </Sheet>
  );
}

/* ---- Cierre ---- */

function Finished({ store, index, week, day, list, onLeave, onBack }: { store: Store; index: HistoryIndex; week: number; day: string; list: Exercise[]; onLeave: () => void; onBack: () => void }) {
  const { state } = store;
  const plan = currentPlan(state);
  const gym = plan?.settings.gym ?? null;
  const summary = sessionSummary(state, day);
  const next = today(state, Date.now());
  const rows = list.flatMap((ex) => {
    const entry = state.log[slotKey(week, ex.id)];
    if (!entry) return [];
    const best = (e: SetEntry) => workOf(e).reduce((a, b) => (strength(ex, b.kg, b.reps) > strength(ex, a.kg, a.reps) ? b : a));
    const now = best(entry);
    const before = previousSessions(index, catalogIdOf(ex), gym, slotKey(week, ex.id))[0];
    const old = before ? best(before.entry) : null;
    const change = !old ? "Primera marca" : now.kg > old.kg ? `+${kgText(now.kg - old.kg)} kg` : now.kg === old.kg && now.reps > old.reps ? `+${now.reps - old.reps} ${ex.timed ? "segundos" : now.reps - old.reps === 1 ? "repetición" : "repeticiones"}` : null;
    const after = upcoming(state, index, ex, week, Date.now());
    return [{ ex, now, change, after, better: old !== null && change !== null }];
  });
  const better = rows.filter((r) => r.better).length;
  const isToday = next.nextDate === localDay(Date.now());
  return (
    <section class="finished">
      <Mascot pose="festeja" />
      <h1>{better ? `Mejoraste en ${better === 1 ? "un ejercicio" : better + " ejercicios"}` : "Sesión terminada"}</h1>
      <p class="lead">{summary.sets} {summary.sets === 1 ? "serie" : "series"}{summary.volume ? ` y ${Math.round(summary.volume).toLocaleString("es-AR")} kg levantados en total` : ""}. {isToday ? "" : `Volvés el ${dayName(fromLocalDay(next.nextDate).getDay())}.`}</p>
      <ul class="results">{rows.map((r) => <li key={r.ex.id}><span>{r.ex.name}</span><b>{setText(r.ex, r.now.kg, r.now.reps)}</b>{r.after && r.after.kg !== null ? <small>La próxima: {setText(r.ex, r.after.kg, r.after.reps)}</small> : <small />}{r.change ? <em class={r.better ? "up" : ""}>{r.change}</em> : null}</li>)}</ul>
      <div class="dock"><button type="button" class="primary" onClick={onLeave}>Listo</button><button type="button" class="link" onClick={onBack}>Corregir algo de esta sesión</button></div>
    </section>
  );
}
