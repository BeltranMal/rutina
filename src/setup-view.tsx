import { useState } from "preact/hooks";
import { activeWeight, blankProfile, localDate, normalizeCoach, recordBodyWeight, type CoachProfile } from "./coach-profile.ts";
import { defaultWeekdays } from "./history.ts";
import { CATALOG, DEFAULT_SETTINGS, FOCUS, GOALS, type Focus, generatePlan, type Goal, type Plan, type Settings } from "./planner.ts";
import { currentPlan, type State } from "./state.ts";
import { DAY_LETTERS, GymSelect, Icon, dayName, parseNumber } from "./ui.tsx";

const GOAL_HELP: Record<Goal, string> = {
  muscle: "8 a 15 repeticiones, más series por semana.",
  strength: "Los ejercicios principales más pesados y con más descanso.",
  recomp: "Fuerza y músculo mientras cuidás lo que comés.",
  fitness: "Dos series por ejercicio, más repeticiones, menos carga."
};
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function SetupView({ state, onSave, onCancel }: { state: State; onSave: (p: CoachProfile, plan: Plan) => void; onCancel: () => void }) {
  const prior = state.coachProfile;
  const base = prior ?? blankProfile(currentPlan(state)?.settings ?? DEFAULT_SETTINGS);
  const [step, setStep] = useState(0);
  const [settings, setSettings] = useState<Settings>({ ...base.settings, weekdays: base.settings.weekdays ?? defaultWeekdays(base.settings.days) });
  const [name, setName] = useState(base.name);
  const [weight, setWeight] = useState("");
  const [age, setAge] = useState(base.age?.toString()??"");
  const [height, setHeight] = useState(base.height?.toString()??"");
  const [issue, setIssue] = useState("");
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => { setIssue(""); setSettings((s) => ({ ...s, [key]: value })); };
  const weekdays = settings.weekdays!;
  const toggleDay = (d: number) => {
    const next = weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d];
    if (next.length > 4) { setIssue("Hasta cuatro días. Sacá uno para elegir otro."); return; }
    setIssue("");
    setSettings((s) => ({ ...s, weekdays: next.sort(), days: Math.max(2, next.length) }));
  };
  const excluded = settings.excluded ?? [];

  function forward() {
    if (step === 1 && weekdays.length < 2) { setIssue("Elegí al menos dos días: cada músculo rinde más si lo trabajás dos veces por semana."); return; }
    if (step < 2) { setIssue(""); setStep(step + 1); scrollTo(0, 0); return; }
    const years=age.trim()?parseNumber(age):null;
    const cm=height.trim()?parseNumber(height):null;
    if(years!==null&&(!Number.isInteger(years)||years<18||years>105)){setIssue("Ingresá una edad de 18 a 105 años o dejala vacía.");return;}
    if(cm!==null&&!(cm>=90&&cm<=240)){setIssue("Ingresá la altura en centímetros o dejala vacía.");return;}
    const kg = weight.trim() ? parseNumber(weight) : null;
    if (kg !== null && !(kg >= 25 && kg <= 350)) { setIssue("Revisá tu peso corporal, o dejalo vacío."); return; }
    const plan = generatePlan(settings, state.inventory, crypto.randomUUID(), new Date().toISOString());
    if (plan.days.some((d) => !d.rows.length)) { setIssue("Con esas restricciones no quedan ejercicios. Sacá alguna exclusión o permití máquinas sin confirmar."); return; }
    const profile = normalizeCoach({ ...base, name, age:years, height:cm, settings, configuredAt: new Date().toISOString() })!;
    onSave(kg !== null ? recordBodyWeight(profile, kg, localDate()) : profile, plan);
  }

  return (
    <section class="setup">
      <header class="session-top">
        <button type="button" class="icon-button" aria-label="Volver" onClick={() => (step ? setStep(step - 1) : onCancel())}><Icon name={step ? "back" : "close"} /></button>
        <div class="segments" role="progressbar" aria-label="Paso" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}>{[0, 1, 2].map((i) => <i key={i}><b style={{ width: i <= step ? "100%" : "0" }} /></i>)}</div>
        <span class="icon-button" />
      </header>
      {step === 0 ? <>
        <h1>¿Qué buscás?</h1>
        <Options label="Objetivo" value={settings.goal} onPick={(v) => set("goal", v)} options={(Object.keys(GOALS) as Goal[]).map((id) => [id, GOALS[id], GOAL_HELP[id]])} />
        <h2>¿Cómo venís entrenando?</h2>
        <Options label="Experiencia" value={settings.experience} onPick={(v) => set("experience", v)} options={[["starting", "Empiezo o vuelvo después de un tiempo", "Dos series por ejercicio. En un mes sumamos."], ["trained", "Entreno seguido hace meses", "Tres series por ejercicio."]]} />
        <label class="field">¿Querés darle más a alguna zona?
          <select value={settings.focus ?? ""} onChange={(e) => set("focus", (e.currentTarget.value || undefined) as Focus | undefined)}><option value="">No, parejo</option>{Object.entries(FOCUS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}</select>
        </label>
      </> : step === 1 ? <>
        <h1>¿Cuándo entrenás?</h1>
        <div class="weekday-picker" role="group" aria-label="Días de entrenamiento">{WEEK_ORDER.map((d) => <button key={d} type="button" aria-pressed={weekdays.includes(d)} aria-label={dayName(d)} onClick={() => toggleDay(d)}>{DAY_LETTERS[d]}</button>)}</div>
        <p class="hint">{weekdays.length === 4 ? "Con cuatro días alternás tren superior y piernas." : "Todas las sesiones trabajan el cuerpo completo. Si podés, dejá un día en el medio."}</p>
        <h2>¿Cuánto tiempo tenés por sesión?</h2>
        <div class="segmented" role="group" aria-label="Minutos por sesión">{[30, 45, 60, 75].map((m) => <button key={m} type="button" aria-pressed={settings.minutes === m} onClick={() => set("minutes", m)}>{m} min</button>)}</div>
      </> : <>
        <h1>Últimos detalles</h1>
        <label class="field">Gimnasio<GymSelect value={settings.gym} onChange={(id) => set("gym", id)} /></label>
        <label class="field">Tu nombre (opcional)<input value={name} maxLength={50} autocomplete="given-name" onInput={(e) => setName(e.currentTarget.value)} /></label>
        <div class="field-pair">
          <label class="field">Edad (opcional)<input inputMode="numeric" value={age} onInput={(e)=>setAge(e.currentTarget.value)}/></label>
          <label class="field">Altura en cm (opcional)<input inputMode="numeric" value={height} onInput={(e)=>setHeight(e.currentTarget.value)}/></label>
        </div>
        <label class="field">Peso corporal en kg (opcional)<input inputMode="decimal" value={weight} placeholder={activeWeight(prior)?.toString() ?? ""} onInput={(e) => setWeight(e.currentTarget.value)} /></label>
        <p class="quiet">Tu edad, altura y peso quedan en tu perfil. El objetivo, la experiencia y las máquinas determinan la rutina; las cargas se ajustan con las series que registres.</p>
        <details><summary>Ejercicios que querés evitar{excluded.length ? ` (${excluded.length})` : ""}</summary>
          <div class="checks">{CATALOG.filter((ex) => !ex.free).map((ex) => <label key={ex.id}><input type="checkbox" checked={excluded.includes(ex.id)} onChange={(e) => set("excluded", e.currentTarget.checked ? [...excluded, ex.id] : excluded.filter((x) => x !== ex.id))} />{ex.name}</label>)}</div>
        </details>
        <label class="check-row"><input type="checkbox" checked={settings.confirmedOnly} onChange={(e) => set("confirmedOnly", e.currentTarget.checked)} />Usar solo máquinas que confirmé en Ajustes</label>
        <p class="hint">Es una guía para adultos sanos. Si tenés una lesión o dolor, consultá antes con un profesional.</p>
      </>}
      {issue ? <p role="alert" class="field-error">{issue}</p> : null}
      <div class="dock"><button type="button" class="primary" onClick={forward}>{step < 2 ? "Seguir" : "Armar mi rutina"}</button></div>
    </section>
  );
}

function Options<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string, string][]; onPick: (v: T) => void }) {
  return <div class="options" role="group" aria-label={label}>{options.map(([id, title, help]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)}><span><strong>{title}</strong><small>{help}</small></span>{value === id ? <Icon name="check" /> : null}</button>)}</div>;
}
