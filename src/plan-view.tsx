import { useState } from "preact/hooks";
import { dayStatus, localDay, weekdaysOf } from "./history.ts";
import { gymById } from "./gyms.ts";
import { CATALOG, CUSTOM_KINDS, GOALS, GROUP_LABEL, allPlanExercises, available, catalogById, clonePlan, estimateMinutes, generatePlan, groupFor, plannedVolume, planDays, planExercises, registerCustom, rowFor, DEFAULT_SETTINGS, type CustomKind, type Plan, type PlanDay, type Row } from "./planner.ts";
import type { Exercise } from "./program.ts";
import { currentPlan } from "./state.ts";
import type { Store } from "./store.ts";
import { Mascot } from "./mascot.tsx";
import { DAY_LETTERS, GymSelect, Icon, Sheet, Thumb, dayName } from "./ui.tsx";
import { missingGroups, reasons } from "./why.ts";

const newId = () => crypto.randomUUID();
const range = (r: { repMin: number; repMax: number; catalogId?: string }) => (r.repMin === r.repMax ? String(r.repMin) : `${r.repMin}–${r.repMax}`) + (catalogById(r.catalogId ?? "")?.timed ? " s" : "");
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

type Props = { store: Store; busy: boolean; proposal: boolean; onAccept: () => void; onSetup: () => void; onTrain: (day: string) => void };
export function PlanView({ store, busy, proposal, onAccept, onSetup, onTrain }: Props) {
  const { state } = store;
  const plan = currentPlan(state);
  const [draft, setDraft] = useState<{ plan: Plan; edited: boolean; row?: string } | null>(null);
  if (draft) return <Editor store={store} initial={draft.plan} row={draft.row} onClose={() => setDraft(null)} onSave={(p) => { store.saveTrainingPlan(p, draft.edited); setDraft(null); scrollTo(0, 0); }} />;

  function edit(day = -1, row = -1) {
    if (!plan) return;
    const copy = clonePlan(plan, newId(), new Date().toISOString());
    setDraft({ plan: copy, edited: true, row: copy.days[day]?.rows[row]?.id });
    if (row < 0) scrollTo(0, 0);
  }
  function blank() {
    const base = generatePlan(plan?.settings ?? state.coachProfile?.settings ?? DEFAULT_SETTINGS, state.inventory, newId(), new Date().toISOString());
    setDraft({ plan: { ...base, mode: "manual", name: "Mi rutina", days: base.days.map((d) => ({ ...d, rows: [] })) }, edited: false });
    scrollTo(0, 0);
  }
  const others = Object.values(state.plans).filter((p) => p.id !== plan?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const hasLegacy = plan !== null && Object.keys(state.log).some((k) => !k.includes(":p-"));
  const days = weekdaysOf(plan);

  return (
    <section class="plan">
      {proposal ? <div class="proposal"><Mascot /><div><h1>Te propongo esto</h1><p>Es un punto de partida. Tocá cualquier ejercicio y cambialo como quieras.</p></div></div>
        : <><h1>{plan?.name ?? "Rutina anterior"}</h1>
          <p class="lead">{plan ? `${gymById(plan.settings.gym).name}, ${listDays(days)}.` : "Tu programa original de tres días."}</p></>}
      <div class="row-actions">
        {plan ? <button type="button" class="secondary" disabled={busy} onClick={() => edit()}>Modificar</button> : null}
        <button type="button" class="secondary" onClick={onSetup}>{plan ? "Armar otra" : "Armar una nueva"}</button>
      </div>
      {busy && plan ? <p class="hint">Terminá la sesión que tenés empezada para poder modificarla.</p> : null}
      {plan ? <Why plan={plan} /> : null}
      {planDays(plan).map((d, i) => {
        const list = planExercises(plan, d.id);
        const { status, date } = dayStatus(state, state.week, d.id, Date.now());
        const doneToday = status === "closed" && date === localDay(Date.now());
        const day = plan?.days[i];
        return (
          <article key={d.id} class="day">
            <header><div><h2>Día {i + 1}: {d.focus.toLowerCase()}</h2><p>{day ? `Unos ${estimateMinutes(day)} minutos` : d.time}{status === "closed" ? ", ya hecho" : ""}</p></div>{proposal ? null : status !== "closed" || doneToday ? <button type="button" class="chip" onClick={() => onTrain(d.id)}>{doneToday ? "Revisar" : status === "active" ? "Seguir" : "Entrenar"}</button> : <Icon name="check" />}</header>
            <ul class="board compact">{list.map((ex, j) => <li key={ex.id}><button type="button" disabled={!plan || busy} aria-label={`Modificar ${ex.name}`} onClick={() => edit(i, j)}><Thumb ex={ex} inventory={state.inventory} plan={plan} /><strong>{ex.name}</strong><span>{ex.sets} × {range(ex)}</span></button></li>)}</ul>
          </article>
        );
      })}
      {proposal ? <div class="dock"><button type="button" class="primary" onClick={onAccept}>Me sirve, empezar</button></div> : <>
        <h2>Otras rutinas</h2>
        <p class="quiet">Tu historial y tus pesos se mantienen aunque cambies de rutina.</p>
        <ul class="links">
          {others.map((p) => <li key={p.id}><button type="button" onClick={() => store.selectPlan(p.id)}><span><strong>{p.name}</strong><small>{p.days.length} días, {GOALS[p.settings.goal].toLowerCase()}, del {new Date(p.createdAt).toLocaleString("es-AR", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</small></span>Usar</button></li>)}
          {hasLegacy ? <li><button type="button" onClick={() => store.selectPlan(null)}><span><strong>Rutina anterior</strong><small>Tu programa original de tres días</small></span>Usar</button></li> : null}
          <li><button type="button" onClick={blank}><span><strong>Crear desde cero</strong><small>Elegís vos cada ejercicio</small></span>Crear</button></li>
        </ul>
      </>}
    </section>
  );
}

function listDays(days: number[]): string {
  const names = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(dayName);
  return names.length > 1 ? names.slice(0, -1).join(", ") + " y " + names.at(-1) : names[0];
}

function Why({ plan }: { plan: Plan }) {
  const missing = missingGroups(plan);
  return (
    <details class="how-built"><summary>Por qué esta rutina</summary>
      <p>{plan.mode === "manual" ? "Esta la armaste o la ajustaste vos. Estas son las reglas que uso cuando propongo una con tus respuestas." : "Sale de reglas fijas y de lo que respondiste. No la inventa una IA: con las mismas respuestas, te propongo lo mismo."}</p>
      <dl>{reasons(plan).map((r) => <div key={r.title}><dt>{r.title}</dt><dd>{r.text} <em>{r.basis === "evidencia" ? "Con respaldo de estudios." : "Criterio de la app."}</em></dd></div>)}</dl>
      <h3>Series por semana en esta rutina</h3>
      <ul class="tally">{plannedVolume(plan).filter((v) => v.sets > 0).map((v) => <li key={v.name}>{v.name} <b>{String(v.sets).replace(".", ",")}</b></li>)}</ul>
      <p class="quiet">Para ganar músculo la referencia es 10 por músculo. Con menos también se avanza, sobre todo al empezar. Si un músculo solo ayuda, cuenta media serie.</p>
      {missing.length ? <p class="quiet">No trabaja: {missing.map((g) => GROUP_LABEL[g].toLowerCase()).join(", ")}.</p> : null}
      <p class="quiet">Tu edad, altura y peso no cambian la rutina. Los kilos salen de lo que registrás. Fuentes: <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/" target="_blank" rel="noreferrer">guía ACSM 2026</a> y <a href="https://doi.org/10.1007/s40279-025-02344-w" target="_blank" rel="noreferrer">Pelland 2026</a>.</p>
    </details>
  );
}

/* ---- Editor ---- */

function Editor({ store, initial, row, onSave, onClose }: { store: Store; initial: Plan; row?: string; onSave: (p: Plan) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  const [open, setOpen] = useState(row);
  const [issue, setIssue] = useState("");
  const [picking, setPicking] = useState<{ day: number; row?: string } | null>(null);
  const { inventory } = store.state;
  const weekdays = weekdaysOf(draft);

  const change = (next: Partial<Plan>) => { setIssue(""); setDraft((p) => ({ ...p, ...next })); };
  const setDays = (fn: (days: PlanDay[]) => PlanDay[]) => { setIssue(""); setDraft((p) => ({ ...p, days: fn(p.days) })); };
  const rows = (d: number, fn: (rows: Row[]) => Row[]) => setDays((days) => days.map((day, i) => (i === d ? { ...day, rows: fn(day.rows) } : day)));
  const patch = (d: number, id: string, next: Partial<Row>) => rows(d, (list) => list.map((r) => (r.id === id ? { ...r, ...next } : r)));
  const swap = <T,>(list: T[], i: number, j: number) => { const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; return next; };

  function choose(ex: Exercise) {
    const { day, row } = picking!;
    const own = ex.id.startsWith("propio-") ? { name: ex.name } : { name: undefined };
    const before = row ? draft.days[day].rows.find((r) => r.id === row) : undefined;
    if (row && before) {
      // Pasar de repeticiones a segundos, o al revés, necesita otro rango.
      const other = !!catalogById(before.catalogId)?.timed !== !!ex.timed ? rowFor(ex.id, row, draft.settings) : null;
      patch(day, row, { catalogId: ex.id, ...own, ...(other ? { repMin: other.repMin, repMax: other.repMax } : {}) });
    }
    else {
      const id = `p-${draft.id}-${newId()}`;
      rows(day, (l) => [...l, { ...rowFor(ex.id, id, draft.settings), ...own }]);
      setOpen(id);
    }
    setPicking(null);
  }
  function toDay(from: number, id: string, to: number) {
    setDays((days) => {
      const moved = days[from].rows.find((r) => r.id === id)!;
      return days.map((d, i) => (i === from ? { ...d, rows: d.rows.filter((r) => r.id !== id) } : i === to ? { ...d, rows: [...d.rows, moved] } : d));
    });
  }
  function toggleWeekday(d: number) {
    const next = weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d].sort();
    if (!next.length) { setIssue("Dejá al menos un día de entrenamiento."); return; }
    change({ settings: { ...draft.settings, weekdays: next } });
  }
  function save() {
    const empty = draft.days.findIndex((d) => !d.rows.length);
    if (empty >= 0) { setIssue(`Agregá al menos un ejercicio en el día ${empty + 1}, o quitalo.`); return; }
    onSave({ ...draft, name: draft.name.trim() || "Mi rutina", mode: "manual" });
  }
  const close = () => { if (draft === initial || confirm("¿Descartar los cambios?")) onClose(); };

  return (
    <section class="editor">
      <h1>Modificar rutina</h1>
      <label class="field">Nombre<input value={draft.name} maxLength={100} onInput={(e) => change({ name: e.currentTarget.value })} /></label>
      <h2>Qué días vas</h2>
      <div class="weekday-picker" role="group" aria-label="Días de entrenamiento">{[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" aria-pressed={weekdays.includes(d)} aria-label={dayName(d)} onClick={() => toggleWeekday(d)}>{DAY_LETTERS[d]}</button>)}</div>
      {weekdays.length !== draft.days.length ? <p class="hint">Vas {weekdays.length} {weekdays.length === 1 ? "día" : "días"} y tenés {draft.days.length} {draft.days.length === 1 ? "sesión" : "sesiones"}: se hacen en orden, una por vez.</p> : null}

      {draft.days.map((day, d) => {
        const minutes = estimateMinutes(day);
        const over = minutes > draft.settings.minutes;
        return (
          <article key={day.id} class="day">
            <header>
              <div><h2>Día {d + 1}</h2><p class={over ? "over" : ""}>{day.rows.length ? `Unos ${minutes} minutos` : "Sin ejercicios"}{over ? `, más que tus ${draft.settings.minutes}` : ""}</p></div>
              {draft.days.length > 1 ? <button type="button" class="chip" aria-label={`Quitar día ${d + 1}`} onClick={() => { if (!day.rows.length || confirm(`¿Quitar el día ${d + 1} y sus ejercicios?`)) setDays((days) => days.filter((_, i) => i !== d)); }}>Quitar</button> : null}
            </header>
            <label class="field">Nombre del día<input value={day.name} maxLength={80} onInput={(e) => { const name = e.currentTarget.value; setDays((days) => days.map((x, i) => (i === d ? { ...x, name } : x))); }} /></label>
            <ul class="edit-list">{day.rows.map((r, i) => {
              const ex = catalogById(r.catalogId)!;
              const expanded = open === r.id;
              return (
                <li key={r.id} ref={(el) => { if (el && r.id === row && !el.dataset.seen) { el.dataset.seen = "1"; el.scrollIntoView({ block: "center" }); } }}>
                  <button type="button" class="edit-head" aria-expanded={expanded} onClick={() => setOpen(expanded ? undefined : r.id)}><Thumb ex={ex} inventory={inventory} plan={draft} /><span><strong>{ex.name}</strong><small>{r.sets} × {range(r)}, descanso {clock(r.rest)}</small></span></button>
                  {expanded ? <div class="edit-body">
                    <button type="button" class="secondary" onClick={() => setPicking({ day: d, row: r.id })}>Cambiar ejercicio</button>
                    <Stepper label="Series" value={r.sets} min={1} max={6} onChange={(sets) => patch(d, r.id, { sets })} />
                    <Stepper label={ex.timed ? "Segundos, mínimo" : "Repeticiones, mínimo"} value={r.repMin} min={ex.timed ? 5 : 1} max={ex.timed ? 180 : 30} step={ex.timed ? 5 : 1} onChange={(n) => patch(d, r.id, { repMin: n, repMax: Math.max(n, r.repMax) })} />
                    <Stepper label={ex.timed ? "Segundos, máximo" : "Repeticiones, máximo"} value={r.repMax} min={ex.timed ? 5 : 1} max={ex.timed ? 180 : 30} step={ex.timed ? 5 : 1} onChange={(n) => patch(d, r.id, { repMax: n, repMin: Math.min(n, r.repMin) })} />
                    <Stepper label="Descanso" value={r.rest} min={30} max={300} step={15} show={clock} onChange={(rest) => patch(d, r.id, { rest })} />
                    <div class="edit-actions">
                      <button type="button" disabled={i === 0} onClick={() => rows(d, (l) => swap(l, i, i - 1))}>Subir</button>
                      <button type="button" disabled={i === day.rows.length - 1} onClick={() => rows(d, (l) => swap(l, i, i + 1))}>Bajar</button>
                      {draft.days.length > 1 ? <select aria-label="Pasar a otro día" value="" onChange={(e) => toDay(d, r.id, Number(e.currentTarget.value))}><option value="" disabled>Pasar a…</option>{draft.days.map((_, k) => (k === d ? null : <option key={k} value={k}>Día {k + 1}</option>))}</select> : null}
                      <button type="button" class="danger" aria-label={`Quitar ${ex.name}`} onClick={() => rows(d, (l) => l.filter((x) => x.id !== r.id))}>Quitar</button>
                    </div>
                  </div> : null}
                </li>
              );
            })}</ul>
            <button type="button" class="secondary" disabled={day.rows.length >= 20} onClick={() => setPicking({ day: d })}>Agregar ejercicio</button>
          </article>
        );
      })}
      {draft.days.length < 7 ? <button type="button" class="secondary add-day" onClick={() => setDays((days) => [...days, { id: "nuevo-" + newId(), name: "Entrenamiento", rows: [] }])}>Agregar día</button> : null}
      <label class="field">Gimnasio<GymSelect value={draft.settings.gym} onChange={(gym) => change({ settings: { ...draft.settings, gym } })} /></label>
      {issue ? <p role="alert" class="field-error">{issue}</p> : null}
      <div class="dock pair"><button type="button" class="secondary" onClick={close}>Descartar</button><button type="button" class="primary" onClick={save}>Guardar rutina</button></div>
      {picking ? <Picker store={store} plan={draft} day={draft.days[picking.day]} current={draft.days[picking.day].rows.find((r) => r.id === picking.row)?.catalogId} onPick={choose} onClose={() => setPicking(null)} /> : null}
    </section>
  );
}

function Stepper({ label, value, min, max, step = 1, show = String, onChange }: { label: string; value: number; min: number; max: number; step?: number; show?: (n: number) => string; onChange: (n: number) => void }) {
  return (
    <div class="stepper" role="group" aria-label={label}><span>{label}</span>
      <button type="button" aria-label={`Menos: ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <output>{show(value)}</output>
      <button type="button" aria-label={`Más: ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  );
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Picker({ store, plan, day, current, onPick, onClose }: { store: Store; plan: Plan; day: PlanDay; current?: string; onPick: (ex: Exercise) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<CustomKind | "">("");
  const ids = new Set(available({ ...plan.settings, confirmedOnly: false, excluded: [] }, store.state.inventory));
  const own = new Map([...Object.values(store.state.plans), plan].flatMap(allPlanExercises).filter((ex) => ex.catalogId?.startsWith("propio-")).map((ex) => [ex.catalogId!, catalogById(ex.catalogId!)!]));
  const used = new Set(day.rows.map((r) => r.catalogId));
  const near = current ? groupFor(current) : null;
  const words = plain(query).split(/\s+/).filter(Boolean);
  const matches = [...CATALOG.filter((e) => ids.has(e.id)), ...own.values()].filter((e) => e.id !== current && words.every((w) => plain(`${e.name} ${GROUP_LABEL[groupFor(e.id)]}`).includes(w)));
  const groups = (Object.keys(GROUP_LABEL) as (keyof typeof GROUP_LABEL)[]).sort((a, b) => Number(b === near) - Number(a === near));
  function create() {
    if (!kind || !query.trim()) return;
    onPick(registerCustom(`propio-${kind}-${newId()}`, query)!);
  }
  return (
    <Sheet title={current ? "Cambiar ejercicio" : "Agregar ejercicio"} onClose={onClose}>
      <label class="field">Buscar o escribir uno nuevo<input type="search" value={query} maxLength={60} placeholder="Nombre o músculo" onInput={(e) => setQuery(e.currentTarget.value)} /></label>
      {groups.map((g) => {
        const list = matches.filter((e) => groupFor(e.id) === g);
        return list.length ? <div key={g}><h3>{GROUP_LABEL[g]}</h3><ul class="picker">{list.map((e) => <li key={e.id}><button type="button" onClick={() => onPick(e)}><Thumb ex={e} inventory={store.state.inventory} plan={plan} /><span><strong>{e.name}</strong>{used.has(e.id) ? <small>Ya está en este día</small> : null}</span></button></li>)}</ul></div> : null;
      })}
      {query.trim() ? <div class="create"><h3>¿No está? Agregá "{query.trim()}"</h3>
        <label class="field">Músculo principal<select value={kind} onChange={(e) => setKind(e.currentTarget.value as CustomKind)}><option value="" disabled>Elegí uno</option>{Object.entries(CUSTOM_KINDS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <button type="button" class="secondary" disabled={!kind} onClick={create}>Agregar ejercicio propio</button></div> : null}
    </Sheet>
  );
}
