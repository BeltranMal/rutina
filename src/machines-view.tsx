import { useState } from "preact/hooks";
import { CATALOG, DEFAULT_SETTINGS, GROUP_LABEL, getMachine, groupFor, machineKey, normalizeInventory, type GymId, type Inventory, type Machine } from "./planner.ts";
import { gymById } from "./gyms.ts";
import { GymSelect, Icon } from "./ui.tsx";

async function thumbnail(file: File): Promise<string> {
  if (file.size > 20 * 1024 * 1024) throw Error("Foto demasiado grande");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  } finally { URL.revokeObjectURL(url); }
}

export function MachinesView(props: { inventory: Inventory; gym?: GymId; onChange: (v: Inventory) => void; onBack: () => void }) {
  const [gymId, setGym] = useState<GymId>(props.gym ?? DEFAULT_SETTINGS.gym);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const gym = gymById(gymId);
  const update = (id: string, change: Partial<Machine>) =>
    props.onChange(normalizeInventory({ [machineKey(gymId, id)]: { ...(getMachine(props.inventory, gymId, id) ?? { status: "candidate" }), ...change } }));
  const machines = CATALOG.filter((e) => !e.free);
  const confirmed = machines.filter((e) => getMachine(props.inventory, gymId, e.id)?.status === "confirmed").length;
  const shown = machines.filter((e) => `${e.name} ${GROUP_LABEL[groupFor(e.id)]}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <section class="machines">
      <button type="button" class="back" onClick={props.onBack}><Icon name="back" />Ajustes</button>
      <h1>Máquinas</h1>
      <label class="field">Gimnasio<GymSelect value={gymId} inventory={props.inventory} onChange={setGym} /></label>
      <p class="quiet">Esta lista es general: marcá las que tiene tu sede. {gym.url ? <a href={gym.url} target="_blank" rel="noreferrer">Ver la página de la sede</a> : null}</p>
      <label class="field">Buscar<input type="search" value={query} placeholder="Máquina o músculo" onInput={(e) => setQuery(e.currentTarget.value)} /></label>
      <p>{confirmed} de {machines.length} confirmadas</p>
      {error ? <p role="alert" class="field-error">{error}</p> : null}
      {shown.map((ex) => {
        const item = getMachine(props.inventory, gymId, ex.id);
        const toggle = (status: Machine["status"]) => update(ex.id, { status: item?.status === status ? "candidate" : status });
        return (
          <article key={ex.id} class="machine">
            <h2>{ex.name}</h2><p class="quiet">{GROUP_LABEL[groupFor(ex.id)]}</p>
            {item?.photo ? <img src={item.photo} alt={`Tu foto de ${ex.name}`} /> : null}
            <div class="segmented"><button type="button" aria-pressed={item?.status === "confirmed"} onClick={() => toggle("confirmed")}>Está</button><button type="button" aria-pressed={item?.status === "unavailable"} onClick={() => toggle("unavailable")}>No está</button></div>
            <details><summary>Foto y modelo</summary>
              <label class="field">Marca o modelo<input value={item?.model ?? ""} maxLength={100} onChange={(e) => update(ex.id, { model: e.currentTarget.value })} /></label>
              <label class="field">Foto<input type="file" accept="image/*" onChange={async (e) => { const f = e.currentTarget.files?.[0]; if (!f) return; try { update(ex.id, { photo: await thumbnail(f) }); setError(""); } catch { setError("No se pudo leer la foto. Probá con un JPG o PNG."); } }} /></label>
              {item?.photo ? <button type="button" class="secondary" onClick={() => update(ex.id, { photo: undefined })}>Quitar foto</button> : null}
            </details>
          </article>
        );
      })}
    </section>
  );
}
