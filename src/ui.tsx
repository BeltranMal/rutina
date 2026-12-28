import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { GYM_ZONES, OTHER_GYM, RETIRED_GYMS } from "./gyms.ts";
import { catalogIdOf, getMachine, type Inventory, type Plan } from "./planner.ts";
import type { Exercise } from "./program.ts";

const PATHS = {
  today: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4",
  plan: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  progress: "M4 19 10 12l4 4 6-9M20 12V7h-5",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0",
  close: "M6 6l12 12M18 6 6 18",
  check: "m5 12 5 5L20 7",
  back: "m14 6-6 6 6 6",
  list: "M4 6h16M4 12h16M4 18h10",
  more: "M6 12h.01M12 12h.01M18 12h.01"
} as const;
export function Icon({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={name === "more" ? 3 : 2} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export const kgText = (kg: number) => String(Math.round(kg * 10) / 10).replace(".", ",");
/** "50 kg × 10", "12 reps" con el propio cuerpo, "40 s" si es por tiempo. */
export function setText(ex: Exercise, kg: number, reps: number): string {
  const amount = ex.timed ? `${reps} s` : ex.body && !kg ? `${reps} reps` : String(reps);
  return ex.body && !kg ? amount : `${kgText(kg)} kg × ${amount}`;
}
export const parseNumber = (s: string) => Number(s.trim().replace(",", "."));

const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const DAY_LETTERS = ["D", "L", "M", "M", "J", "V", "S"];
export const dayName = (n: number) => DAY_NAMES[n];
export const fromLocalDay = (d: string) => new Date(d + "T00:00:00");
export const longDate = (now: number) => new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(now).replace(",", "");
export const shortDate = (d: string | number) => new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" }).format(new Date(d));

const refUrl = (id: string, n: number) => `${import.meta.env.BASE_URL}ref/${id}-${n}.webp`;
const photoOf = (ex: Exercise, inventory: Inventory, plan: Plan | null) =>
  plan ? getMachine(inventory, plan.settings.gym, catalogIdOf(ex))?.photo : undefined;

export function Thumb({ ex, inventory, plan }: { ex: Exercise; inventory: Inventory; plan: Plan | null }) {
  const own = photoOf(ex, inventory, plan);
  if (own || ex.hasReference !== false) return <img class="thumb" src={own ?? refUrl(catalogIdOf(ex), 0)} alt="" loading="lazy" />;
  return <span class="thumb thumb-empty" aria-hidden="true">{ex.name.charAt(0)}</span>;
}

/** Las dos posiciones del movimiento, lado a lado. */
export function Positions({ ex }: { ex: Exercise }) {
  if (ex.hasReference === false) return <p class="no-photo">Sin foto de este ejercicio. Tocá "Técnica" para ver cómo se usa.</p>;
  return (
    <div class="positions">
      {[0, 1].map((n) => <img key={n} src={refUrl(catalogIdOf(ex), n)} alt={`${ex.name}: ${ex.labels[n]}`} width={320} height={240} />)}
    </div>
  );
}

/** Hoja inferior sobre <dialog>: foco, Escape y lectores de pantalla ya resueltos. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} class="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div class="sheet-body">
        <header><h2>{title}</h2><button type="button" class="icon-button" aria-label="Cerrar" onClick={onClose}><Icon name="close" /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export function useNow(interval = 30_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, interval);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [interval]);
  return now;
}

export function GymSelect(props: { value: string; inventory?: Inventory; onChange: (id: string) => void }) {
  const saved = Object.keys(props.inventory ?? {});
  const retired = RETIRED_GYMS.filter((g) => g.id === props.value || saved.some((key) => key.startsWith(g.id + "/")));
  return (
    <select value={props.value} onChange={(e) => props.onChange(e.currentTarget.value)}>
      {GYM_ZONES.map(({ zone, gyms }) => <optgroup key={zone} label={zone}>
        {gyms.map((g) => <option key={g.id} value={g.id}>{g.name === "SportClub " + g.area ? g.name : `${g.name} (${g.area})`}</option>)}
      </optgroup>)}
      <optgroup label="Otras">
        <option value={OTHER_GYM.id}>{OTHER_GYM.name}</option>
        {retired.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
      </optgroup>
    </select>
  );
}
