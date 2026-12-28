import { useState } from "preact/hooks";
import { dayStatus, localDay } from "./history.ts";
import { gymById } from "./gyms.ts";
import { CATALOG, GOALS, GROUP_LABEL, available, clonePlan, estimateMinutes, generatePlan, groupFor, planDays, planExercises, rowFor, DEFAULT_SETTINGS, type Plan, type Row } from "./planner.ts";
import { currentPlan } from "./state.ts";
import type { Store } from "./store.ts";
import { Icon, Thumb, dayName } from "./ui.tsx";

const newId = () => crypto.randomUUID();

export function PlanView({ store, busy, onSetup, onTrain }: { store: Store; busy: boolean; onSetup: () => void; onTrain: (day: string) => void }) {
  const { state } = store;
  const plan = currentPlan(state);
  const [draft, setDraft] = useState<{ plan: Plan; edited: boolean } | null>(null);
  if (draft) return <Editor store={store} initial={draft.plan} onClose={() => setDraft(null)} onSave={(p) => { store.saveTrainingPlan(p, draft.edited); setDraft(null); scrollTo(0, 0); }} />;

  const open = (p: Plan, edited: boolean) => { setDraft({ plan: p, edited }); scrollTo(0, 0); };
  function blank() {
    const base = generatePlan(plan?.settings ?? state.coachProfile?.settings ?? DEFAULT_SETTINGS, state.inventory, newId(), new Date().toISOString());
    open({ ...base, mode: "manual", name: "Mi rutina", days: base.days.map((d) => ({ ...d, rows: [] })) }, false);
  }
  const others = Object.values(state.plans).filter((p) => p.id !== plan?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const hasLegacy = plan !== null && Object.keys(state.log).some((k) => !k.includes(":p-"));

  return (
    <section class="plan">
      <h1>{plan?.name ?? "Rutina anterior"}</h1>
      <p class="lead">{plan ? `${gymById(plan.settings.gym).name}, ${plan.settings.weekdays?.length === plan.days.length ? listDays(plan.settings.weekdays) : `${plan.days.length} días por semana`}.` : "Tu programa original de tres días."}</p>
      <div class="row-actions">
        {plan ? <button type="button" class="secondary" disabled={busy} onClick={() => open(clonePlan(plan, newId(), new Date().toISOString()), true)}>Editar</button> : null}
        <button type="button" class="secondary" onClick={onSetup}>{plan ? "Armar otra" : "Armar una nueva"}</button>
      </div>
      {busy && plan ? <p class="hint">Terminá la sesión que tenés empezada para poder editar.</p> : null}
      {planDays(plan).map((d, i) => {
        const list = planExercises(plan, d.id);
        const { status, date } = dayStatus(state, state.week, d.id, Date.now());
        const doneToday = status === "closed" && date === localDay(Date.now());
        const day = plan?.days[i];
        return (
          <article key={d.id} class="day">
            <header><div><h2>Día {i + 1}: {d.focus.toLowerCase()}</h2><p>{day ? `Unos ${estimateMinutes(day)} minutos` : d.time}{status === "closed" ? ", ya hecho" : ""}</p></div>{status !== "closed" || doneToday ? <button type="button" class="chip" onClick={() => onTrain(d.id)}>{doneToday ? "Revisar" : status === "active" ? "Seguir" : "Entrenar"}</button> : <Icon name="check" />}</header>
            <ul class="board compact">{list.map((ex) => <li key={ex.id}><Thumb ex={ex} inventory={state.inventory} plan={plan} /><div><strong>{ex.name}</strong></div><p class="load"><span>{ex.sets} × {ex.repMin === ex.repMax ? ex.repMin : `${ex.repMin}–${ex.repMax}`}</span></p></li>)}</ul>
          </article>
        );
      })}
      <h2>Otras rutinas</h2>
      <p class="quiet">Tu historial y tus pesos se mantienen aunque cambies de rutina.</p>
      <ul class="links">
        {others.map((p) => <li key={p.id}><button type="button" onClick={() => store.selectPlan(p.id)}><span><strong>{p.name}</strong><small>{p.days.length} días, {GOALS[p.settings.goal].toLowerCase()}, creada el {new Date(p.createdAt).toLocaleDateString("es-AR")}</small></span>Usar</button></li>)}
        {hasLegacy ? <li><button type="button" onClick={() => store.selectPlan(null)}><span><strong>Rutina anterior</strong><small>Tu programa original de tres días</small></span>Usar</button></li> : null}
        <li><button type="button" onClick={blank}><span><strong>Crear desde cero</strong><small>Elegís vos cada ejercicio</small></span>Crear</button></li>
      </ul>
    </section>
  );
}

function listDays(days: number[]): string {
  const names = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(dayName);
  return names.length > 1 ? names.slice(0, -1).join(", ") + " y " + names.at(-1) : names[0];
}

function Editor({ store, initial, onSave, onClose }: { store: Store; initial: Plan; onSave: (p: Plan) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [issue, setIssue] = useState("");
  const ids = available(draft.settings, store.state.inventory);
  const rows = (d: number, fn: (rows: Row[]) => Row[]) => { setIssue(""); setDraft((p) => ({ ...p, days: p.days.map((day, i) => (i === d ? { ...day, rows: fn(day.rows) } : day)) })); };
  const patch = (d: number, id: string, change: Partial<Row>) => rows(d, (list) => list.map((r) => (r.id === id ? { ...r, ...change } : r)));
  const move = (d: number, i: number) => rows(d, (list) => { const next = [...list]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; return next; });
  function save() {
    if (draft.days.some((d) => !d.rows.length)) { setIssue("Agregá al menos un ejercicio en cada día."); return; }
    onSave({ ...draft, mode: "manual" });
  }
  const number = (value: string, min: number, max: number, old: number) => { const n = Math.floor(Number(value)); return n >= min && n <= max ? n : old; };
  return (
    <section class="editor">
      <h1>Editar rutina</h1>
      <label class="field">Nombre<input value={draft.name} maxLength={100} onInput={(e) => setDraft({ ...draft, name: e.currentTarget.value })} /></label>
      {draft.days.map((day, d) => (
        <article key={day.id} class="day">
          <header><div><h2>Día {d + 1}</h2><p class={estimateMinutes(day) > draft.settings.minutes ? "over" : ""}>Unos {estimateMinutes(day)} minutos{estimateMinutes(day) > draft.settings.minutes ? `, más que tus ${draft.settings.minutes}` : ""}</p></div></header>
          {day.rows.map((r, i) => (
            <div key={r.id} class="edit-row">
              <select aria-label={`Ejercicio ${i + 1} del día ${d + 1}`} value={r.catalogId} onChange={(e) => patch(d, r.id, { catalogId: e.currentTarget.value })}>
                {Object.entries(GROUP_LABEL).map(([g, label]) => {
                  const options = CATALOG.filter((c) => groupFor(c.id) === g && (ids.includes(c.id) || c.id === r.catalogId));
                  return options.length ? <optgroup key={g} label={label}>{options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup> : null;
                })}
              </select>
              <div class="edit-numbers">
                <label>Series<input inputMode="numeric" value={r.sets} onChange={(e) => { const n = number(e.currentTarget.value, 1, 6, r.sets); e.currentTarget.value = String(n); patch(d, r.id, { sets: n }); }} /></label>
                <label>Reps desde<input inputMode="numeric" value={r.repMin} onChange={(e) => { const n = number(e.currentTarget.value, 1, 30, r.repMin); e.currentTarget.value = String(n); patch(d, r.id, { repMin: n, repMax: Math.max(n, r.repMax) }); }} /></label>
                <label>hasta<input inputMode="numeric" value={r.repMax} onChange={(e) => { const n = number(e.currentTarget.value, 1, 30, r.repMax); e.currentTarget.value = String(n); patch(d, r.id, { repMax: n, repMin: Math.min(n, r.repMin) }); }} /></label>
                <label>Descanso<input inputMode="numeric" value={r.rest} onChange={(e) => { const n = number(e.currentTarget.value, 30, 300, r.rest); e.currentTarget.value = String(n); patch(d, r.id, { rest: n }); }} /></label>
              </div>
              <div class="edit-actions"><button type="button" disabled={i === 0} onClick={() => move(d, i)}>Subir</button><button type="button" disabled={i === day.rows.length - 1} onClick={() => move(d, i + 1)}>Bajar</button><button type="button" aria-label={`Quitar ejercicio ${i + 1} del día ${d + 1}`} onClick={() => rows(d, (l) => l.filter((x) => x.id !== r.id))}>Quitar</button></div>
            </div>
          ))}
          <button type="button" class="secondary" disabled={!ids.length} onClick={() => rows(d, (l) => [...l, rowFor(ids.find((id) => !l.some((x) => x.catalogId === id)) ?? ids[0], `p-${draft.id}-${newId()}`, draft.settings)])}>Agregar ejercicio</button>
        </article>
      ))}
      {issue ? <p role="alert" class="field-error">{issue}</p> : null}
      <div class="dock pair"><button type="button" class="secondary" onClick={onClose}>Descartar</button><button type="button" class="primary" onClick={save}>Guardar rutina</button></div>
    </section>
  );
}
