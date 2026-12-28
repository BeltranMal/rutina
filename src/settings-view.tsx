import { useRef, useState } from "preact/hooks";
import { blankProfile, normalizeCoach } from "./coach-profile.ts";
import { currentPlan, daysSinceExport, fromBackup, toBackup } from "./state.ts";
import { customServer, parseServer } from "./sync.ts";
import type { Profile, Store } from "./store.ts";
import { parseNumber } from "./ui.tsx";

export function SettingsView({ store, profile, changeProfile, onMachines }: { store: Store; profile: Profile; changeProfile: (p: Profile) => void; onMachines: () => void }) {
  const { state } = store;
  const person = state.coachProfile ?? blankProfile(currentPlan(state)?.settings);
  const save = (change: Partial<typeof person>) => store.saveCoachProfile(normalizeCoach({ ...person, ...change })!);
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const [issue, setIssue] = useState("");
  function number(raw: string, key: "age" | "height", min: number, max: number) {
    const n = raw.trim() ? parseNumber(raw) : null;
    if (n !== null && !(n >= min && n <= max)) { setIssue(key === "age" ? "La edad va de 18 a 105 años. No se guardó." : "La altura va en centímetros, por ejemplo 175. No se guardó."); return; }
    setIssue("");
    save({ [key]: n });
  }
  function pick(p: Profile) {
    if (p === profile || store.saveStatus === "saving") return;
    if (store.saveStatus === "error" && !confirm("Hay cambios sin guardar. ¿Cambiar de persona igual?")) return;
    changeProfile(p);
  }
  return (
    <section class="settings">
      <h1>Ajustes</h1>
      <h2>Quién entrena</h2>
      <div class="segmented" role="group" aria-label="Persona">{(["personal", "pareja"] as const).map((p) => <button key={p} type="button" aria-pressed={p === profile} onClick={() => pick(p)}>{p === "personal" ? "Yo" : "Pareja"}</button>)}</div>
      <p class="quiet">Cada persona tiene su rutina, sus pesos y su historial.</p>

      <label class="field">Nombre<input value={person.name} maxLength={50} onChange={(e) => save({ name: e.currentTarget.value })} /></label>
      <div class="field-pair">
        <label class="field">Edad<input inputMode="numeric" value={person.age ?? ""} onChange={(e) => number(e.currentTarget.value, "age", 18, 105)} /></label>
        <label class="field">Altura en cm<input inputMode="numeric" value={person.height ?? ""} onChange={(e) => number(e.currentTarget.value, "height", 90, 240)} /></label>
      </div>
      {issue ? <p role="alert" class="field-error">{issue}</p> : null}
      <p class="quiet">Son datos tuyos, para tu registro. La app no calcula pesos a partir de ellos: usa lo que levantás.</p>

      <h2>Gimnasio</h2>
      <ul class="links"><li><button type="button" onClick={onMachines}><span><strong>Máquinas de tu gimnasio</strong><small>Marcá cuáles hay y guardá sus fotos</small></span>Abrir</button></li></ul>

      {standalone ? null : <><h2>Usala como app</h2><p>En iPhone, abrila en Safari, tocá Compartir y "Agregar a inicio". En Android, menú de Chrome y "Instalar app". Se abre a pantalla completa y funciona sin señal.</p></>}
      <Server store={store} />
      <Backup store={store} profile={profile} />
    </section>
  );
}

function Server({ store }: { store: Store }) {
  const { status, savedAt, now, connect } = store.sync;
  const [address, setAddress] = useState(customServer);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const when = savedAt ? new Date(savedAt).toLocaleString("es-AR", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
  async function save(text: string) {
    const url = text.trim() ? parseServer(text) : "";
    if (url === null) { setIssue("Esa dirección no sirve. Tiene que ser https, por ejemplo mi-server.ts.net:8443."); return; }
    setBusy(true); setIssue("");
    try { await connect(url); setAddress(url); }
    catch { setIssue("No encontré Rutina en esa dirección. Revisá que el servidor esté prendido y que Tailscale esté conectado."); }
    finally { setBusy(false); }
  }
  return (
    <>
      <h2>Dónde se guarda</h2>
      <p class={"where is-" + status}>{
        status === "saved" ? `En tu servidor${when ? `, última vez el ${when}` : ""}, y en este teléfono. Si lo cambiás o lo perdés, abrís la app y sigue todo ahí.`
        : status === "saving" ? "Guardando en tu servidor…"
        : status === "offline" ? "Tu servidor no responde. Lo nuevo queda en este teléfono y se sube solo cuando vuelva."
        : status === "outdated" ? "El servidor tiene datos de una versión más nueva. Cerrá la app y volvé a abrirla para actualizarla."
        : "Solo en este teléfono. Conectá tu servidor para no perder nada si lo cambiás."}</p>
      {status !== "off" ? <button type="button" class="secondary" onClick={now}>Sincronizar ahora</button> : null}
      <details open={status === "off"}><summary>{status === "off" ? "Conectar un servidor" : "Usar otro servidor"}</summary>
        <label class="field">Dirección<input inputMode="url" autocapitalize="off" autocomplete="off" spellcheck={false} value={address} placeholder="mi-server.ts.net:8443" onInput={(e) => setAddress(e.currentTarget.value)} /></label>
        <div class="row-actions"><button type="button" class="secondary" disabled={busy || !address.trim()} onClick={() => void save(address)}>{busy ? "Conectando…" : "Conectar"}</button>{customServer() ? <button type="button" class="secondary" disabled={busy} onClick={() => { setAddress(""); void save(""); }}>Desconectar</button> : null}</div>
        {issue ? <p role="alert" class="field-error">{issue}</p> : null}
      </details>
    </>
  );
}

function Backup({ store, profile }: { store: Store; profile: Profile }) {
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const { state } = store;
  const days = daysSinceExport(state, Date.now());
  const logged = Object.keys(state.log).length > 0;
  const synced = store.sync.status !== "off";

  function download() {
    const now = new Date();
    const url = URL.createObjectURL(new Blob([JSON.stringify(toBackup(state, now.toISOString()), null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `rutina-${profile}-${now.toLocaleDateString("sv-SE")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.markExported();
  }
  async function restore(input: HTMLInputElement) {
    const picked = input.files?.[0];
    input.value = "";
    if (!picked) return;
    try {
      const next = fromBackup(await picked.text());
      if (!confirm(`Esto reemplaza el historial de ${profile === "personal" ? "tu perfil" : "Pareja"} por el del archivo (${Object.keys(next.log).length} ejercicios registrados). ¿Seguir?`)) return;
      store.replace(next);
      setError("");
    } catch { setError("Ese archivo no es una copia de Rutina."); }
  }
  return (
    <>
      <h2>Copia de seguridad</h2>
      <p class={!synced && logged && (days === null || days >= 14) ? "stale" : ""}>{synced ? "Un archivo aparte, por si querés tener tu propia copia." : !logged ? "Tu historial vive solo en este teléfono." : days === null ? "Todavía no guardaste ninguna copia. Si se borran los datos del navegador, perdés el historial." : days === 0 ? "Guardaste una copia hoy." : `Tu última copia es de hace ${days} ${days === 1 ? "día" : "días"}.`}</p>
      <div class="row-actions"><button type="button" class="secondary" onClick={download}>Guardar copia</button><button type="button" class="secondary" onClick={() => file.current?.click()}>Restaurar</button></div>
      {error ? <p role="alert" class="field-error">{error}</p> : null}
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void restore(e.currentTarget)} />
    </>
  );
}
