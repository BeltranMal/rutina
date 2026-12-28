import {useState} from "preact/hooks";
import {activeWeight,blankProfile,localDate,normalizeCoach,profileSettings,recordBodyWeight,type CoachProfile} from "./coach-profile.ts";
import {CATALOG,DEFAULT_SETTINGS,GOALS,GYMS,generatePlan,estimateMinutes,type Plan,type Settings} from "./planner.ts";
import {currentPlan,sessionSummary,type State} from "./state.ts";
export function Icon({name,size=22}:{name:"home"|"plan"|"chart"|"machine"|"user"|"arrow"|"check"|"clock"|"spark"|"back",size?:number}) {
  const paths={home:"M3 11 12 3l9 8v9h-6v-6H9v6H3z",plan:"M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01",chart:"M4 19V12M10 19V4M16 19V8M22 19V2M3 22h19",machine:"M3 8v8m4-11v14m10-14v14m4-11v8M7 12h10",user:"M20 21v-2a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",arrow:"M4 12h15m-6-6 6 6-6 6",check:"m5 12 5 5L20 7",clock:"M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",spark:"m12 2 2.7 7.3L22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7z",back:"M20 12H5m6-6-6 6 6 6"} as const;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
const names=["Sobre vos","Tu objetivo","Tu entrenamiento"];
const goalCopy={muscle:"Más masa muscular, de a poco.",strength:"Mejorar tus cargas y técnica.",recomp:"Fortalecer y mejorar composición.",fitness:"Moverte mejor y ganar hábito."};
export function CoachSetup({state,onSave,onCancel}:{state:State,onSave:(profile:CoachProfile,plan?:Plan)=>void,onCancel:()=>void}){
  const prior=state.coachProfile;
  const [p,setP]=useState<CoachProfile>(()=>prior??blankProfile(currentPlan(state)?.settings??DEFAULT_SETTINGS));
  const [step,setStep]=useState(0);
  const [kg,setKg]=useState(activeWeight(prior)?.toString()??"");
  const [age,setAge]=useState(p.age?.toString()??"");
  const [height,setHeight]=useState(p.height?.toString()??"");
  const [issue,setIssue]=useState("");
  const [avoidOpen,setAvoidOpen]=useState(false);
  const [preview,setPreview]=useState<Plan|null>(null);
  const field=<K extends keyof Settings>(k:K,v:Settings[K])=>setP(x=>({...x,settings:{...x.settings,[k]:v}}));
  const number=(s:string)=>s.trim()===""?null:Number(s);
  const valid=(s:string,lo:number,hi:number)=>s.trim()===""||(Number.isFinite(Number(s))&&Number(s)>=lo&&Number(s)<=hi);
  function next(){
    if(step===0){
      if(!valid(age,18,105)||!valid(height,90,240)||!valid(kg,25,350)){setIssue("Revisá edad (18+), altura y peso. Podés dejarlos en blanco.");return}
      setP(x=>({...x,age:number(age),height:number(height)}));
    }
    setIssue("");setStep(step+1);window.scrollTo({top:0});
  }
  function save(keep=false){
    const profile=normalizeCoach({...p,age:number(age),height:number(height),configuredAt:new Date().toISOString()})!;
    const finalized=kg.trim()&&!Number.isNaN(Number(kg))?recordBodyWeight(profile,Number(kg),localDate()):profile;
    if(keep){onSave(finalized);return;}
    const plan=preview??generatePlan(profileSettings(finalized),state.inventory,crypto.randomUUID().replaceAll("-",""),new Date().toISOString());
    if(plan.days.some(d=>!d.rows.length)){setIssue("No hay ejercicios suficientes con esas preferencias. Revisá el equipamiento.");setPreview(null);return;}
    if(!preview){setPreview(plan);return;}
    onSave(finalized,plan);
  }
  return <section class="coach-setup mx-auto max-w-[560px] px-5 pt-6">
    <div class="wizard-top"><button onClick={()=>{if(preview)setPreview(null);else if(step)setStep(step-1);else onCancel();}} aria-label="Volver"><Icon name="back"/></button><span>Tu entrenador</span><button class="text-link" onClick={onCancel}>Salir</button></div>
    <div class="wizard-progress">{names.map((n,i)=><div class={i<=step?"active":""} key={n}/>)}</div>
    {preview?<><div class="micro-label">TU PLAN, LISTO</div><h1>Entrená a tu ritmo.</h1><p class="muted">{GOALS[preview.settings.goal]} · {preview.settings.days} días · {preview.settings.minutes} min</p><div class="preview-plan">{preview.days.map((d,i)=><div key={d.id}><span class="day-number">0{i+1}</span><div><strong>{d.name}</strong><small>{d.rows.length} ejercicios · aprox. {estimateMinutes(d)} min</small></div><Icon name="check"/></div>)}</div><p class="coach-disclaimer">Tu rutina es orientativa. Confirmá las máquinas disponibles y elegí cargas según tu técnica y esfuerzo, no tu peso corporal. {p.age!==null&&p.age>=65?" Empezá de manera gradual y priorizá recuperarte entre sesiones.":""}</p><button class="action-main" onClick={()=>save()}>Guardar mi rutina <Icon name="arrow"/></button></>:<>
    <div class="micro-label">PASO {step+1} DE 3 · {names[step]}</div>
    {step===0?<><h1>Empecemos por vos.</h1><p class="muted">Conocerte nos permite adaptar el plan y seguir tu progreso. No hay que saber nada de gimnasio para empezar.</p>
      <label class="coach-field">¿Cómo te llamás?<input placeholder="Tu nombre" aria-label="Nombre" value={p.name} maxLength={50} onInput={e=>setP({...p,name:e.currentTarget.value})}/></label>
      <div class="metric-inputs">
        <label class="coach-field">Edad<div><input aria-label="Edad" type="number" inputMode="numeric" min={18} max={105} placeholder="Edad" value={age} onInput={e=>setAge(e.currentTarget.value)}/><span>años</span></div></label>
        <label class="coach-field">Altura<div><input aria-label="Altura en cm" type="number" inputMode="decimal" min={90} max={240} placeholder="Altura" value={height} onInput={e=>setHeight(e.currentTarget.value)}/><span>cm</span></div></label>
        <label class="coach-field">Peso corporal<div><input aria-label="Peso corporal en kg" type="number" inputMode="decimal" min={25} max={350} step={.1} placeholder="Tu peso" value={kg} onInput={e=>setKg(e.currentTarget.value)}/><span>kg</span></div></label>
      </div><p class="coach-disclaimer">Opcional · estos datos quedan únicamente en este dispositivo y perfil. El peso corporal no se usa para adivinar cuánto levantar.</p>
      </>:step===1?<><h1>¿Qué querés lograr?</h1><p class="muted">Elegí tu prioridad. El plan cambia series, repeticiones e intensidad según tu objetivo y experiencia.</p>
      <div class="choice-stack">{Object.entries(GOALS).map(([id,label])=><button key={id} class={"choice "+(p.settings.goal===id?"chosen":"")} aria-pressed={p.settings.goal===id} onClick={()=>field("goal",id as Settings["goal"])}><div><strong>{label}</strong><small>{goalCopy[id as keyof typeof goalCopy]}</small></div><i>{p.settings.goal===id?<Icon name="check" size={17}/>:null}</i></button>)}</div>
      <h2 class="form-subtitle">¿Cuánta experiencia tenés?</h2><div class="choice-stack">{([["starting","Estoy empezando o retomando","Menos series para aprender y recuperar."],["trained","Entreno regularmente","Un poco más de volumen si tenés tiempo."]] as const).map(([id,label,desc])=><button class={"choice "+(p.settings.experience===id?"chosen":"")} aria-pressed={p.settings.experience===id} onClick={()=>field("experience",id)} key={id}><div><strong>{label}</strong><small>{desc}</small></div><i>{p.settings.experience===id?<Icon name="check" size={17}/>:null}</i></button>)}</div>
      </>:<><h1>Armemos tu semana.</h1><p class="muted">Principalmente máquinas. Tu rutina va a cambiar según los equipos que realmente tengas.</p>
      <h2 class="form-subtitle">Días por semana</h2><div class="choice-grid">{[2,3,4].map(n=><button class={p.settings.days===n?"chosen":""} aria-pressed={p.settings.days===n} onClick={()=>field("days",n)} key={n}>{n}<small>días</small></button>)}</div>
      <h2 class="form-subtitle">Tiempo por sesión</h2><div class="choice-grid four">{[30,45,60,75].map(n=><button class={p.settings.minutes===n?"chosen":""} aria-pressed={p.settings.minutes===n} onClick={()=>field("minutes",n)} key={n}>{n}<small>min</small></button>)}</div>
      <label class="coach-field">Mi gimnasio<select aria-label="Mi gimnasio" value={p.settings.gym} onChange={e=>field("gym",e.currentTarget.value as Settings["gym"])}>{GYMS.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <button class="choice" aria-expanded={avoidOpen} onClick={()=>setAvoidOpen(!avoidOpen)}><div><strong>Ejercicios que quiero evitar</strong><small>{p.settings.excluded?.length??0} seleccionados · opcional</small></div><span>{avoidOpen?"−":"+"}</span></button>
      {avoidOpen?<div class="avoid-options">{CATALOG.map(ex=><label key={ex.id}><input type="checkbox" checked={p.settings.excluded?.includes(ex.id)??false} onChange={e=>field("excluded",e.currentTarget.checked?[...(p.settings.excluded??[]),ex.id]:(p.settings.excluded??[]).filter(id=>id!==ex.id))}/>{ex.name}</label>)}<p class="coach-disclaimer">Si tenés dolor o una lesión, consultá con un profesional. Esta opción solo excluye movimientos, no los reemplaza por rehabilitación.</p></div>:null}
      </>}
      {issue?<p role="alert" class="coach-error">{issue}</p>:null}
      <button class="action-main wizard-next" onClick={()=>step<2?next():save()}>{step<2?"Continuar":"Crear mi rutina"}<Icon name="arrow"/></button>
      {step===2&&currentPlan(state)?<button class="secondary-action mt-3" onClick={()=>save(true)}>Guardar perfil, conservar mi rutina</button>:null}
    </>}
    {issue&&preview?<p role="alert" class="coach-error">{issue}</p>:null}
  </section>
}
export function CoachProgress({state,edit,saveWeight}:{state:State,edit:()=>void,saveWeight:(p:CoachProfile)=>void}){
  const p=state.coachProfile;const plan=currentPlan(state);
  const current=activeWeight(p);
  const [kg,setKg]=useState(current?.toString()??"");
  const weeks=Array.from({length:Math.min(state.week,6)},(_,i)=>Math.max(1,state.week-Math.min(state.week,6)+1+i));
  const summaries=weeks.map(week=>({week,sets:Object.entries(state.log).filter(([k])=>k.startsWith("w"+week+":")&&(!plan||k.includes(":p-"+plan.id+"-"))).reduce((t,[,e])=>t+e.reps.filter(r=>r>0).length,0)}));
  const peak=Math.max(1,...summaries.map(s=>s.sets));
  const logged=plan?plan.days.map(d=>sessionSummary(state,d.id)).filter(s=>s.total>0&&s.total===s.sets).length:0;
  const first=p?.bodyWeights[0]?.kg;
  const delta=current!==null&&first!==undefined?Math.round((current-first)*10)/10:null;
  return <section class="coach-progress mx-auto max-w-[760px] px-5 pt-6">
    <div class="micro-label">TU EVOLUCIÓN</div><h1>Progreso real.</h1><p class="muted">Lo que hacés en el gimnasio, no números inventados.</p>
    <div class="progress-metrics"><div><span>Sesiones esta semana</span><strong>{logged}<small>/{plan?.days.length??3}</small></strong></div><div><span>Series registradas</span><strong>{summaries.at(-1)?.sets??0}</strong></div></div>
    <article class="coach-card"><h2>Constancia</h2><p class="muted">Series completadas por semana de tu rutina.</p>{summaries.some(s=>s.sets>0)?<div class="training-chart" role="img" aria-label={summaries.map(s=>`Semana ${s.week}: ${s.sets} series`).join("; ")}>{summaries.map(s=><div key={s.week}><span>{s.sets}</span><i style={{height:Math.max(4,100*s.sets/peak)+"%"}}/><small>S{s.week}</small></div>)}</div>:<div class="empty-chart"><Icon name="chart" size={30}/><strong>Tu primer entrenamiento empieza acá.</strong><small>Después de registrar series, vas a ver tu constancia semana a semana.</small></div>}</article>
    <article class="coach-card"><div class="section-head"><h2>Peso corporal</h2>{delta!==null&&p!.bodyWeights.length>1?<span class="muted">{delta>0?"+":""}{delta} kg desde el primer registro</span>:null}</div><strong class="weight-hero">{current??"—"} <small>kg</small></strong><p class="muted">Registralo cuando quieras. La balanza sola no mide el músculo.</p>{p?<><div class="weight-form"><input aria-label="Nuevo peso corporal" type="number" min={25} max={350} step={.1} value={kg} onInput={e=>setKg(e.currentTarget.value)}/><button class="secondary-action" disabled={!Number.isFinite(Number(kg))||Number(kg)<25||Number(kg)>350} onClick={()=>saveWeight(recordBodyWeight(p,Number(kg),localDate()))}>Registrar peso</button></div><div class="weight-history">{p.bodyWeights.slice(-5).reverse().map(w=><div key={w.date}><span>{w.date.split("-").reverse().join("/")}</span><b>{w.kg} kg</b></div>)}</div></>:<button class="secondary-action mt-3" onClick={edit}>Configurar mi perfil</button>}</article>
    <article class="coach-card"><h2>Tu perfil</h2><p class="muted">{p?[p.name,p.age&&p.age+" años",p.height&&p.height+" cm",GOALS[p.settings.goal]].filter(Boolean).join(" · "):"Completá tu perfil para adaptar tu rutina."}</p><button class="secondary-action mt-4" onClick={edit}>Editar mi perfil</button></article>
  </section>
}
