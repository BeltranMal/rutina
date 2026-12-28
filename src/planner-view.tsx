import { useEffect, useRef, useState } from "preact/hooks";
import { CATALOG, DEFAULT_SETTINGS, GOALS, GYMS, GROUP_LABEL, available, clonePlan, estimateMinutes, generatePlan, getMachine, groupFor, machineKey, normalizeInventory, rowFor, weeklyCoverage, type GymId, type Inventory, type Machine, type Plan, type Row, type Settings } from "./planner.ts";
import type { State } from "./state.ts";

const card="rounded-2xl border border-[#e0e2ee] bg-[#ffffff] p-4 sm:p-5";
const input="w-full rounded-lg border border-[#dfe0eb] bg-[#f4f4fb] px-3 py-2.5 text-sm text-[#22233c]";
const button="rounded-xl border border-[#dfe0eb] px-3 py-2.5 text-sm font-medium text-[#353750]";
const primary="rounded-xl bg-[#5b46ed] px-4 py-3 text-sm font-semibold text-[#ffffff] disabled:opacity-50";
const uuid=()=>crypto.randomUUID().replaceAll("-","");
const date=()=>new Date().toISOString();
const label="mb-1 block text-[13px] font-medium text-[#636982]";

async function thumbnail(file:File): Promise<string> {
  if(file.size>20*1024*1024)throw Error("Foto demasiado grande");
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();
    img.src=url;
    await img.decode();
    const c=document.createElement("canvas");
    const scale=Math.min(1,480/Math.max(img.naturalWidth,img.naturalHeight));
    c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=c.getContext("2d");if(!ctx)throw Error("No se pudo leer la foto");
    ctx.drawImage(img,0,0,c.width,c.height);
    return c.toDataURL("image/jpeg",.72);
  } finally {URL.revokeObjectURL(url);}
}

export function EquipmentView(props:{inventory:Inventory; onChange:(v:Inventory)=>void;gym:GymId;onGym:(id:GymId)=>void}) {
  const [query,setQuery]=useState("");
  const [error,setError]=useState("");
  const gym=GYMS.find(g=>g.id===props.gym)!;
  const confirmed=CATALOG.filter(e=>getMachine(props.inventory,props.gym,e.id)?.status==="confirmed").length;
  const update=(id:string,change:Partial<Machine>)=>{
    const old=getMachine(props.inventory,props.gym,id)??{status:"candidate" as const};
    props.onChange(normalizeInventory({[machineKey(props.gym,id)]:{...old,...change}}));
  };
  return <div class="mx-auto max-w-4xl space-y-4 px-4 py-5">
    <section class={card}>
      <p class="text-xs font-semibold uppercase tracking-widest text-[#5b46ed]">Tu gimnasio</p>
      <h1 class="mt-2 text-2xl font-semibold">Máquinas de tu gimnasio</h1>
      <p class="mt-2 text-sm leading-relaxed text-[#636982]">Confirmá cuáles hay en tu sede. La rutina puede limitarse a esas máquinas. Las fotos quedan en este dispositivo: no se identifican automáticamente; elegí la máquina correspondiente.</p>
      <label class="mt-4 block"><span class={label}>Sede</span><select class={input} value={props.gym} onChange={e=>props.onGym(e.currentTarget.value as GymId)}>{GYMS.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <div class="mt-3 rounded-xl border border-[#394356] bg-[#171e2d] p-3 text-sm leading-relaxed">
        <b class="text-[#dce5fa]">Evidencia pública</b>
        <p class="mt-1 text-[#636982]">{gym.evidence}</p>
        {gym.url?<a class="mt-2 inline-block text-[#5b46ed] underline" href={gym.url} target="_blank" rel="noreferrer">Ver página y fotos de la sede</a>:null}
      </div>
      <p class="mt-3 text-sm text-[#9ed6bc]">{confirmed} de {CATALOG.length} ejercicios con equipo confirmado</p>
      <input class={input+" mt-3"} placeholder="Buscar máquina o músculo" value={query} onInput={e=>setQuery(e.currentTarget.value)} />
      {error?<p role="alert" class="mt-3 text-sm text-[#e2a65c]">{error}</p>:null}
    </section>
    <div class="grid gap-3 sm:grid-cols-2">
      {CATALOG.filter(e=>(e.name+" "+GROUP_LABEL[groupFor(e.id)]).toLowerCase().includes(query.toLowerCase())).map(ex=>{
        const item=getMachine(props.inventory,props.gym,ex.id);
        return <article key={ex.id} class={card}>
          <div class="flex items-start justify-between gap-2">
            <div><p class="text-xs text-[#636982]">{GROUP_LABEL[groupFor(ex.id)]}</p><h2 class="mt-1 font-semibold">{ex.name}</h2></div>
            <span class={"shrink-0 rounded-full px-2 py-1 text-[11px] "+(item?.status==="confirmed"?"bg-[#174234] text-[#168451]":item?.status==="unavailable"?"bg-[#45292d] text-[#edb1b8]":"bg-[#2b3140] text-[#b5bdd2]")}>{item?.status==="confirmed"?"Confirmada":item?.status==="unavailable"?"No hay":"Por verificar"}</span>
          </div>
          {item?.photo?<img src={item.photo} alt={"Foto local de "+ex.name} class="mt-3 aspect-video w-full rounded-xl object-cover"/>:null}
          <div class="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={()=>update(ex.id,{status:"confirmed"})} class={button+" flex-1 "+(item?.status==="confirmed"?"border-[#3fb98a]":"")}>Está en mi gym</button>
            <button type="button" onClick={()=>update(ex.id,{status:"unavailable"})} class={button+" flex-1 "+(item?.status==="unavailable"?"border-[#d67d81]":"")}>No está</button>
            {item && item.status!=="candidate"?<button type="button" class={button} onClick={()=>update(ex.id,{status:"candidate"})}>Desmarcar</button>:null}
          </div>
          <details class="mt-3 text-sm">
            <summary class="cursor-pointer text-[#5b46ed]">Foto y modelo</summary>
            <label class="mt-3 block"><span class={label}>Marca / modelo (opcional)</span><input class={input} value={item?.model??""} maxLength={100} placeholder="Ej. Life Fitness" onChange={e=>update(ex.id,{model:e.currentTarget.value})}/></label>
            <label class="mt-3 block"><span class={label}>Foto de la máquina o su placa</span><input type="file" accept="image/*" class="w-full text-xs" onChange={async e=>{const f=e.currentTarget.files?.[0];if(!f)return;try{const photo=await thumbnail(f);update(ex.id,{photo});setError("");}catch{setError("No pude leer la foto. Probá con JPG o PNG.")}}}/></label>
            {item?.photo?<button type="button" class={button+" mt-2"} onClick={()=>update(ex.id,{photo:undefined})}>Quitar foto</button>:null}
          </details>
        </article>
      })}
    </div>
  </div>
}

export function PlannerView(props:{state:State;save:(plan:Plan)=>void;activate:(id:string|null)=>void;onEquipment:()=>void;gym:GymId;onGym:(id:GymId)=>void}) {
  const active=props.state.activePlan ? props.state.plans[props.state.activePlan] : null;
  const [settings,setSettings]=useState<Settings>(()=>active?.settings??props.state.coachProfile?.settings??{...DEFAULT_SETTINGS,gym:props.gym});
  useEffect(()=>setSettings(s=>({...s,gym:props.gym})),[props.gym]);
  const [draft,setDraft]=useState<Plan|null>(()=>active?null:generatePlan(props.state.coachProfile?.settings??{...DEFAULT_SETTINGS,gym:props.gym},props.state.inventory,uuid(),date()));
  const draftRef=useRef<HTMLElement>(null);
  const scrollDraft=()=>requestAnimationFrame(()=>draftRef.current?.scrollIntoView({behavior:"smooth",block:"start"}));
  const [error,setError]=useState("");
  const [editing,setEditing]=useState(false);
  const inventory=props.state.inventory;
  const set=<K extends keyof Settings,>(key:K,value:Settings[K])=>setSettings(s=>({...s,[key]:value}));
  const ids=available(settings,inventory);
  const gym=GYMS.find(g=>g.id===settings.gym)!;
  function create(mode:"generated"|"manual"){
    const id=uuid(),at=date();
    const p=generatePlan(settings,inventory,id,at);
    setError("");setEditing(mode==="manual");
    setDraft(mode==="generated"?p:{...p,mode:"manual",name:"Mi rutina personalizada",days:p.days.map(d=>({...d,rows:[]}))});scrollDraft();
  }
  function changeRow(d:number,r:number,patch:Partial<Row>){
    setDraft(p=>p?{...p,days:p.days.map((day,i)=>i===d?{...day,rows:day.rows.map((row,j)=>j===r?{...row,...patch}:row)}:day)}:null)
  }
  function changeDay(d:number,fn:(rows:Row[])=>Row[]){
    setDraft(p=>p?{...p,days:p.days.map((day,i)=>i===d?{...day,rows:fn(day.rows)}:day)}:null);
  }
  function save(){
    if(!draft||draft.days.some(d=>!d.rows.length)){setError("Agregá al menos un ejercicio por día.");return}
    const valid=draft.days.every(d=>d.rows.every(r=>r.repMin>=1&&r.repMax>=r.repMin&&r.sets>=1&&r.rest>=30));
    if(!valid){setError("Revisá series, rango de repeticiones y descanso.");return}
    if(draft.settings.confirmedOnly && draft.days.some(d=>d.rows.some(r=>getMachine(inventory,draft.settings.gym,r.catalogId)?.status!=="confirmed"))){setError("Hay máquinas sin confirmar. Revisá el catálogo o cambiá el modo del plan.");return}
    const provisional=draft.days.some(d=>d.rows.some(r=>getMachine(inventory,draft.settings.gym,r.catalogId)?.status!=="confirmed"));
    props.save({...draft,provisional});setDraft(null);setError("");
  }
  const draftIds=draft?available(draft.settings,inventory):ids;
  return <div class="mx-auto max-w-4xl space-y-4 px-4 py-5">
    <section class={card+" overflow-hidden"}>
      <p class="text-xs font-semibold uppercase tracking-widest text-[#5b46ed]">Tu entrenador</p>
      <h1 class="mt-2 max-w-xl text-3xl font-semibold leading-tight">Tu rutina</h1>
      <p class="mt-3 text-sm leading-relaxed text-[#636982]">Ya tenés una propuesta para ganar músculo. Cambiala solo si querés.</p>
      <div class="mt-5 rounded-xl border border-[#405781] bg-[#19243b] p-4">
        <p class="text-xs font-semibold uppercase tracking-wider text-[#5b46ed]">{draft?"Tu propuesta inicial":active?"Tu plan activo":"Empezá a entrenar"}</p>
        <h2 class="mt-1 text-xl font-semibold">{draft?.name??active?.name??GOALS[settings.goal]}</h2>
        <p class="mt-1 text-sm text-[#b4c6e6]">{draft?.settings.days??active?.settings.days??settings.days} días · {draft?.settings.minutes??active?.settings.minutes??settings.minutes} min · Principalmente máquinas</p>
        {draft?<button type="button" class={primary+" mt-3 w-full"} onClick={scrollDraft}>Ver mi rutina</button>:active?<button type="button" class={primary+" mt-3 w-full"} onClick={()=>props.activate(active.id)}>Entrenar con mi plan</button>:<button type="button" class={primary+" mt-3 w-full"} onClick={()=>create("generated")}>Generar mi rutina</button>}
      </div>
      <button type="button" onClick={()=>create("manual")} class={button+" mt-3 w-full"} disabled={ids.length===0}>Crear desde cero</button>
      <details class="mt-4 rounded-xl border border-[#e5e5ef] p-3">
      <summary class="cursor-pointer font-semibold text-[#5141b4]">Personalizar rutina</summary>
      <div class="mt-4 grid gap-3 sm:grid-cols-2">
        <label><span class={label}>Objetivo</span><select class={input} value={settings.goal} onChange={e=>set("goal",e.currentTarget.value as Settings["goal"])}>{Object.entries(GOALS).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        <label><span class={label}>Experiencia</span><select class={input} value={settings.experience} onChange={e=>set("experience",e.currentTarget.value as Settings["experience"])}><option value="starting">Empezando / retomando</option><option value="trained">Ya entreno regularmente</option></select></label>
        <label><span class={label}>Días por semana</span><select class={input} value={settings.days} onChange={e=>set("days",Number(e.currentTarget.value))}>{[2,3,4].map(n=><option key={n} value={n}>{n} días</option>)}</select></label>
        <label><span class={label}>Minutos por sesión</span><select class={input} value={settings.minutes} onChange={e=>set("minutes",Number(e.currentTarget.value))}>{[30,45,60,75].map(n=><option key={n} value={n}>{n} min</option>)}</select></label>
        <label><span class={label}>Gimnasio</span><select class={input} value={settings.gym} onChange={e=>{const id=e.currentTarget.value as GymId;set("gym",id);props.onGym(id)}}>{GYMS.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label><span class={label}>Equipamiento</span><select class={input} value={settings.confirmedOnly?"confirmed":"candidate"} onChange={e=>set("confirmedOnly",e.currentTarget.value==="confirmed")}><option value="candidate">Borrador (máquinas por verificar)</option><option value="confirmed">Solo máquinas confirmadas</option></select></label>
      </div>
      <div class="mt-4 rounded-xl border border-[#3a4153] bg-[#171a24] p-3 text-sm leading-relaxed text-[#636982]"><b class="text-[#22233c]">{gym.name}</b> · {ids.length} opciones en el catálogo para armar el plan.
        <button type="button" onClick={()=>{props.onGym(settings.gym);props.onEquipment()}} class="ml-2 font-semibold text-[#5b46ed] underline">Ver y confirmar máquinas</button>
      </div>
      <div class="mt-4"><button type="button" onClick={()=>create("generated")} class={primary+" w-full"} disabled={ids.length===0}>Generar mi rutina</button></div>
      </details>
      <p class="mt-3 text-xs leading-relaxed text-[#636982]">Punto de partida para adultos sanos: trabajá los grupos principales al menos dos veces por semana, con carga progresiva y buena técnica. No entrenes con dolor; si tenés una lesión, consultá a un profesional y quitá las máquinas que no tolerás. <a href="https://pubmed.ncbi.nlm.nih.gov/41843416/" target="_blank" rel="noreferrer" class="text-[#5b46ed] underline">ACSM 2026</a>.</p>
    </section>
    {draft?<section ref={draftRef} class="scroll-mt-40 space-y-3">
      <div class={card}>
        <div class="flex flex-wrap items-center justify-between gap-2"><h2 class="text-xl font-semibold">Tu rutina propuesta</h2><div class="flex gap-2"><button type="button" class={button} aria-pressed={editing} onClick={()=>setEditing(!editing)}>{editing?"Ver resumen":"Editar ejercicios"}</button><button type="button" class={button} onClick={()=>{setDraft(null);setError("")}}>Descartar</button></div></div>
        {editing?<label class="mt-3 block"><span class={label}>Nombre</span><input class={input} value={draft.name} maxLength={100} onInput={e=>setDraft({...draft,name:e.currentTarget.value})}/></label>:<h3 class="mt-3 font-semibold text-[#22233c]">{draft.name}</h3>}
        <p class="mt-3 text-sm text-[#636982]">{GOALS[draft.settings.goal]} · {draft.settings.minutes} min · {GYMS.find(g=>g.id===draft.settings.gym)?.name} · {draft.mode==="generated"?"Propuesta editable":"Plan propio"}</p>
        <details class="mt-2 text-xs text-[#5041b0]"><summary class="cursor-pointer">Cómo elegir el peso</summary><p class="mt-2">Primero calibrá una carga que te deje aproximadamente 2–3 repeticiones en reserva con técnica controlada. Aumentá gradualmente cuando completes el rango con ese esfuerzo. Si recién empezás, damos prioridad a aprender la técnica y a recuperar entre sesiones. Idealmente dejá un día de descanso entre sesiones de cuerpo completo.</p></details>
        <details class="mt-4 rounded-xl border border-[#e5e5ef] p-3"><summary class="cursor-pointer text-sm font-medium text-[#5141b4]">Detalles del plan</summary><div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(weeklyCoverage(draft)).map(([g,v])=><div class="rounded-xl border border-[#e0e0ee] p-2" key={g}><span class="block text-[11px] text-[#636982]">{GROUP_LABEL[g as keyof typeof GROUP_LABEL]}</span><b class="text-sm">{v} series/semana</b></div>)}
        </div></details>
        {["quad","ham","chest","back","shoulder"].some(g=>weeklyCoverage(draft)[g as keyof typeof GROUP_LABEL]===0)?<p class="mt-3 text-sm text-[#9a6015]">Faltan grupos principales: agregá máquinas o reemplazos antes de empezar.</p>:null}
        {draft.days.some(d=>d.rows.some(r=>getMachine(inventory,draft.settings.gym,r.catalogId)?.status!=="confirmed"))?<p class="mt-3 rounded-lg bg-[#f5e4ca]/40 p-3 text-sm text-[#7c4c12]">Borrador: todavía hay máquinas sin verificar en tu sede.</p>:null}
        {error?<p role="alert" class="mt-3 rounded-lg bg-[#ffe8e3] p-3 text-sm text-[#922c20]">{error}</p>:null}
        <button type="button" class={primary+" mt-4 w-full"} onClick={save}>Usar esta rutina</button>
      </div>
      {draft.days.map((day,d)=><article key={day.id} class={card}>
        <div class="flex justify-between gap-2"><h3 class="text-lg font-semibold">Día {d+1}</h3><span class="rounded-full bg-[#ece9ff] px-2.5 py-1 text-xs text-[#5848b9]">~{estimateMinutes(day)} min</span></div>
        {editing?<input class={input+" mt-2"} aria-label={"Nombre del día "+(d+1)} value={day.name} onInput={e=>setDraft({...draft,days:draft.days.map((x,i)=>i===d?{...x,name:e.currentTarget.value}:x)})}/>:<p class="mt-1 text-sm text-[#636982]">{day.name}</p>}
        {estimateMinutes(day)>draft.settings.minutes?<p class="mt-2 text-xs text-[#9a6015]">Supera el tiempo objetivo. Quitá alguna serie o ejercicio.</p>:null}
        <div class="mt-3 space-y-3">
          {day.rows.map((r,j)=>{
            const ex=CATALOG.find(e=>e.id===r.catalogId)!;
            const alternatives=draftIds.filter(id=>groupFor(id)===groupFor(r.catalogId)&&id!==r.catalogId);
            if(!editing)return <div key={r.id} class="flex items-center gap-3 rounded-xl border border-[#e5e5ef] bg-[#f6f6fb] p-3">
              {ex.hasReference!==false?<img class="h-14 w-14 shrink-0 rounded-lg object-contain bg-white" src={import.meta.env.BASE_URL+"ref/"+ex.id+"-0.webp"} alt=""/>:<span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eae7ff] font-mono text-xs text-[#5b46ed]">{j+1}</span>}
              <div class="min-w-0 flex-1"><p class="font-medium leading-snug">{ex.name}</p><p class="mt-1 text-xs text-[#636982]">{r.sets} series de {Math.round((r.repMin+r.repMax)/2)} repeticiones · {r.rest}s descanso</p></div>
              {getMachine(inventory,draft.settings.gym,r.catalogId)?.status==="confirmed"?<span class="text-sm text-[#178758]" aria-label="Confirmada">✓</span>:null}
            </div>
            return <div key={r.id} class="rounded-xl border border-[#e5e5ef] bg-[#f6f6fb] p-3">
              <div class="flex items-center justify-between gap-2"><b class="text-[11px] uppercase tracking-wide text-[#5b46ed]">{GROUP_LABEL[groupFor(r.catalogId)]}</b><div class="flex gap-1"><button type="button" class={button+" !py-1"} aria-label="Subir ejercicio" disabled={j===0} onClick={()=>changeDay(d,rows=>rows.map((x,i)=>i===j-1?rows[j]:i===j?rows[j-1]:x))}>↑</button><button type="button" class={button+" !py-1"} aria-label="Bajar ejercicio" disabled={j===day.rows.length-1} onClick={()=>changeDay(d,rows=>rows.map((x,i)=>i===j+1?rows[j]:i===j?rows[j+1]:x))}>↓</button><button type="button" aria-label={"Quitar "+ex.name} class={button+" !py-1"} onClick={()=>changeDay(d,rows=>rows.filter(x=>x.id!==r.id))}>×</button></div></div>
              <select class={input+" mt-2"} aria-label={"Ejercicio "+(j+1)} value={r.catalogId} onChange={e=>changeRow(d,j,{catalogId:e.currentTarget.value})}><option value={r.catalogId}>{ex.name}</option>{alternatives.length?<optgroup label="Alternativas del mismo grupo">{alternatives.map(id=><option key={id} value={id}>{CATALOG.find(e=>e.id===id)!.name}</option>)}</optgroup>:null}<optgroup label="Otras máquinas">{draftIds.filter(id=>id!==r.catalogId&&!alternatives.includes(id)).map(id=><option key={id} value={id}>{CATALOG.find(e=>e.id===id)!.name}</option>)}</optgroup></select>
              <div class="mt-3 grid grid-cols-3 gap-1.5">
                {([["sets","Series",1,6],["rest","Descanso (s)",30,300]] as const).map(([k,name,min,max])=><label key={k}><span class="mb-1 block text-[10px] text-[#636982]">{name}</span><input class={input+" !px-1.5"} type="number" min={min} max={max} value={r[k]} onChange={e=>changeRow(d,j,{[k]:Number(e.currentTarget.value)})}/></label>)}
                <label><span class="mb-1 block text-[10px] text-[#636982]">Repeticiones</span><input aria-label="Repeticiones objetivo" class={input+" !px-1.5"} type="number" min={1} max={30} value={Math.round((r.repMin+r.repMax)/2)} onChange={e=>{const n=Math.max(1,Math.min(30,Number(e.currentTarget.value)||1));changeRow(d,j,{repMin:n,repMax:n})}}/></label>
              </div>
              <p class="mt-2 text-xs text-[#636982]">{getMachine(inventory,draft.settings.gym,r.catalogId)?.status==="confirmed"?"✓ Máquina confirmada":"Equipo por confirmar"}</p>
            </div>
          })}
        </div>
        {editing?<button type="button" class={button+" mt-3 w-full"} disabled={draftIds.length===0} onClick={()=>changeDay(d,rows=>[...rows,rowFor(draftIds.find(id=>!rows.some(r=>r.catalogId===id))??draftIds[0],`p-${draft.id}-${uuid()}`,draft.settings)])}>+ Agregar ejercicio</button>:null}
      </article>)}
      <button type="button" class={primary+" w-full"} onClick={save}>Usar esta rutina y entrenar</button>
    </section>:null}
    <section class={card}>
      <h2 class="text-lg font-semibold">Mis rutinas</h2><p class="mt-1 text-sm text-[#636982]">Cada edición guarda una versión nueva. Tu historial anterior queda intacto.</p>
      {Object.values(props.state.plans).map(p=><div key={p.id} class="mt-3 rounded-xl border border-[#e0e0ee] p-3">
        <div class="flex items-center justify-between"><b>{p.name}</b>{props.state.activePlan===p.id?<span class="text-xs text-[#168451]">Activa</span>:null}</div><p class="mt-1 text-xs text-[#636982]">{p.days.length} días · {p.settings.minutes} min</p>
        <div class="mt-3 flex gap-2"><button class={button} type="button" onClick={()=>props.activate(p.id)}>Entrenar</button><button class={button} type="button" onClick={()=>{setDraft(clonePlan(p,uuid(),date()));setError("");setEditing(true);scrollDraft()}}>Editar copia</button></div>
      </div>)}
      <div class="mt-3 rounded-xl border border-[#e0e0ee] p-3"><b>Rutina anterior</b><p class="mt-1 text-xs text-[#636982]">Conserva tus semanas y registros originales.</p><button type="button" class={button+" mt-3"} onClick={()=>props.activate(null)}>Abrir rutina anterior</button></div>
    </section>
  </div>
}
