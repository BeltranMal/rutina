import { useEffect, useState } from "preact/hooks";
import { CATALOG, catalogIdOf } from "./planner.ts";
import type { Exercise } from "./program.ts";
import { Positions } from "./ui.tsx";

// Three.js y los modelos pesan más que el resto de la app: van en un archivo aparte, que
// index.html pide sin apuro y el service worker guarda para usar sin señal.
type View = typeof import("./stage3d-view.tsx").Stage3D;
let view: View | null = null;
const load = () => import("./stage3d-view.tsx").then((m) => (view = m.Stage3D));

/** Todo el catálogo tiene modelo (test/models3d.test.ts); los ejercicios propios, no. */
export const hasModel3D = (id: string) => CATALOG.some((ex) => ex.id === id);

export function Stage3D({ ex }: { ex: Exercise }) {
  const [, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // Aunque ya esté cargado: pudo terminar entre el primer dibujo y este efecto.
    let alive = true;
    load().then(() => alive && setReady(true), () => alive && setFailed(true));
    return () => { alive = false; };
  }, []);
  if (!hasModel3D(catalogIdOf(ex))) return null;
  if (view) { const Loaded = view; return <Loaded ex={ex} />; }
  if (failed) return <><p class="hint">No se pudo cargar el modelo 3D.</p>{ex.hasReference !== false ? <Positions ex={ex} /> : null}</>;
  // Ocupa lo mismo que el visor para que la pantalla no salte.
  return (
    <div class="stage3d" data-status="loading">
      <canvas />
      <p class="stage3d-wait" role="status">Cargando el modelo…</p>
      <div class="stage3d-controls"><button type="button" disabled>Reproducir</button></div>
    </div>
  );
}
