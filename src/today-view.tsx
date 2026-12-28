import { useState } from "preact/hooks";
import { hasModel3D, Stage3D } from "./stage3d.tsx";
import { catalogIdOf } from "./planner.ts";
import { slotKey, type Exercise } from "./program.ts";
import { closedKey, skipped } from "./history.ts";
import { Positions, Sheet } from "./ui.tsx";
import type { Target } from "./progression.ts";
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
  const [guide,show] = useState<{week:number;day:string;items:{ex:Exercise;target:Target}[];i:number;record:boolean}|null>(null);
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
      <div class="quick">
        <button class="secondary" onClick={()=>show({week:today.week,day:today.day,items:targets,i:0,record:false})}>Solo guía</button>
        <button class="secondary" onClick={()=>show({week:today.week,day:today.day,items:targets,i:0,record:true})}>Ya entrené</button>
      </div>
      {guide && <Sheet title={(guide.record?"Registro":"Guía")+" · "+(guide.i+1)+" de "+guide.items.length} onClose={()=>show(null)}>
        <Quick key={guide.i} {...guide.items[guide.i]} week={guide.week} record={guide.record} store={props.store}
          back={guide.i?()=>show({...guide,i:guide.i-1}):null}
          next={guide.items[guide.i+1]?.ex.name}
          advance={()=>show(guide.i+1<guide.items.length?{...guide,i:guide.i+1}:null)}
          finish={()=>{props.store.closeSession(closedKey(plan,guide.week,guide.day));show(null);}}
          started={guide.items.some(({ex})=>state.log[slotKey(guide.week,ex.id)]?.reps.some(Boolean))}/>
      </Sheet>}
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

function Quick({ex,target,week,record,store,back,next,advance,finish,started}:{
  ex:Exercise;target:Target;week:number;record:boolean;store:Store;back:(()=>void)|null;next?:string;advance:()=>void;finish:()=>void;started:boolean
}) {
  const slot=slotKey(week,ex.id), entry=store.state.log[slot];
  const [saved,setSaved]=useState(false);
  const [empty,setEmpty]=useState(false);
  return <div class="quick-view">
    <h2>{ex.name}</h2>
    <p class="lead">{ex.sets} × {target.reps}{ex.timed?" s":" rep."}{target.kg?" · "+kgText(target.kg)+" kg":""} · {ex.rest} s de descanso</p>
    {!record ? <>
      {hasModel3D(catalogIdOf(ex)) ? <Stage3D ex={ex} /> : ex.hasReference !== false ? <Positions ex={ex} /> : null}
      <p>{ex.setup}</p><p>{ex.cues[0]}</p>
      <details><summary>Por qué este objetivo</summary><p>{target.why}</p></details>
    </> : skipped(store.state,slot)?<p>Salteado en esta sesión.</p> :
    <form onInput={()=>{setSaved(false);setEmpty(false);}} onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      if (!Array.from({length:ex.sets},(_,i)=>Number(data.get("r"+i))).some(Boolean)) { setEmpty(true); return; }
      store.startSession(week);
      for(let i=0;i<ex.sets;i++){
        const reps=Number(data.get("r"+i)), effort=data.get("e"+i);
        if(reps) store.logSet(ex,i,reps,Number(data.get("k"+i)),effort===""?null:Number(effort));
      }
      if(next) advance(); else setSaved(true);
    }}>
      <p>Dejá vacías las series que no hiciste. En «Quedaban» indicá cuántas más podías hacer.</p>
      <div class="set-grid"><span>#</span><span>kg</span><span>{ex.timed?"Seg.":"Rep."}</span><span>Quedaban</span></div>
      {Array.from({length:ex.sets},(_,i)=><div class="set-grid" key={i}>
        <b>{i+1}</b>
        <input aria-label={"Kilos "+(i+1)} type="number" inputMode="decimal" step=".5" min={ex.body?0:.5} max="1000" name={"k"+i} defaultValue={entry?.kg[i]??target.kg??""}/>
        <input aria-label={"Marca "+(i+1)} type="number" inputMode="numeric" min="1" max="300" name={"r"+i} defaultValue={entry?.reps[i]||""} onInput={e=>{
          const f=e.currentTarget.form!;
          (f.elements.namedItem("k"+i) as HTMLInputElement).required=!!e.currentTarget.value;
        }}/>
        <select name={"e"+i} aria-label={"Quedaban "+(i+1)}>
          <option value="">No sé</option><option selected={entry?.rir?.[i]===0} value="0">0</option><option selected={entry?.rir?.[i]===2} value="2">1 a 3</option><option selected={entry?.rir?.[i]===4} value="4">4+</option>
        </select>
      </div>)}
      {empty && <p role="alert">Anotá al menos una serie o pasá sin guardar.</p>}
      <button class="primary">{next?"Guardar y seguir":saved?"Guardado":"Guardar marcas"}</button>
    </form>}
    {next && <p class="quiet">Sigue · {next}</p>}
    <button class="secondary" onClick={advance}>{next?record?"Pasar sin guardar":"Siguiente":"Volver a Hoy"}</button>
    {back && <button class="secondary" onClick={back}>Anterior</button>}
    {record && !next && started && <button class="secondary" onClick={finish}>Cerrar entrenamiento</button>}
  </div>;
}
