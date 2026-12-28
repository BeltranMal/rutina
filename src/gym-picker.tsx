import { useState } from "preact/hooks";
import { GYM_ZONES, OTHER_GYM, gymById, searchGyms, type Gym } from "./gyms.ts";
import type { Inventory } from "./planner.ts";
import { Icon, Sheet } from "./ui.tsx";

/** El gimnasio elegido y, al tocarlo, un buscador de sedes. */
export function GymPicker(props: { value: string; inventory?: Inventory; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const gym = gymById(props.value);
  return (
    <div class="field">
      <span id="gym-label">Gimnasio</span>
      <button type="button" class="gym-button" aria-labelledby="gym-label gym-value" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span id="gym-value"><strong>{gym.name}</strong>{gym.area ? <small>{gym.area}</small> : null}</span><span aria-hidden="true">Cambiar</span>
      </button>
      {open ? <GymSheet {...props} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function GymSheet({ value, inventory, onChange, onClose }: { value: string; inventory?: Inventory; onChange: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const results = searchGyms(query);
  const used = [...new Set([value, ...Object.keys(inventory ?? {}).map((key) => key.split("/")[0])])].map(gymById).filter((g) => g !== OTHER_GYM);
  const pick = (id: string) => { onChange(id); onClose(); };
  const row = (g: Gym) => (
    <li key={g.id}><button type="button" aria-current={g.id === value ? "true" : undefined} onClick={() => pick(g.id)}>
      <span><strong>{g.name}</strong>{g.area ? <small>{g.area}</small> : null}</span>{g.id === value ? <Icon name="check" /> : null}
    </button></li>
  );
  const other = <ul class="picker"><li><button type="button" aria-current={value === OTHER_GYM.id ? "true" : undefined} onClick={() => pick(OTHER_GYM.id)}>
    <span><strong>{OTHER_GYM.name}</strong><small>Si la tuya no está en la lista</small></span>{value === OTHER_GYM.id ? <Icon name="check" /> : null}
  </button></li></ul>;
  return (
    <Sheet title="Elegí tu gimnasio" onClose={onClose}>
      <div class="gym-sheet">
        <input type="search" class="gym-search" aria-label="Buscar sede" placeholder="Sede, barrio o ciudad" value={query} autocomplete="off" enterkeyhint="search"
          onInput={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); if (results.length === 1) pick(results[0].id); else e.currentTarget.blur(); }} />
        <p class="sr-only" role="status">{query.trim() ? `${results.length} ${results.length === 1 ? "sede" : "sedes"}` : ""}</p>
        {query.trim() ? <>
          {results.length ? <ul class="picker">{results.map(row)}</ul> : <p class="empty gym-none">No encontramos «{query.trim()}».</p>}
        </> : <>
          {used.length ? <><h3>{used.length > 1 ? "Tus sedes" : "Elegida ahora"}</h3><ul class="picker">{used.map(row)}</ul></> : null}
          <h3>Por zona</h3>
          {GYM_ZONES.map(({ zone, gyms }) => <details key={zone}><summary>{zone} <small>{gyms.length}</small></summary><ul class="picker">{gyms.map(row)}</ul></details>)}
        </>}
        {other}
      </div>
    </Sheet>
  );
}
