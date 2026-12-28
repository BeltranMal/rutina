import { useEffect, useRef, useState } from "preact/hooks";
import { hasModel3D, MODELS_3D, mountExercise3D } from "./exercises3d.ts";
import { catalogIdOf } from "./planner.ts";
import type { Exercise } from "./program.ts";
import { Positions } from "./ui.tsx";

export { hasModel3D };

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Sube en 1,3 s, sostiene, vuelve en 1,9 s: el ritmo con el que conviene hacer la repetición. */
const GO = 1300, HOLD = 350, BACK = 1900, LOOP = GO + BACK + 2 * HOLD;
const ease = (x: number) => x * x * (3 - 2 * x);
function progress(ms: number) {
  const m = ms % LOOP;
  if (m < HOLD) return 0;
  if (m < HOLD + GO) return ease((m - HOLD) / GO);
  if (m < 2 * HOLD + GO) return 1;
  return 1 - ease((m - 2 * HOLD - GO) / BACK);
}

/** La clave reinicia vista y reproducción al pasar de ejercicio. */
export function Stage3D({ ex }: { ex: Exercise }) {
  const id = catalogIdOf(ex);
  return hasModel3D(id) ? <Stage key={id} id={id} ex={ex} /> : null;
}

function Stage({ ex, id }: { ex: Exercise; id: string }) {
  const def = MODELS_3D[id];
  const canvas = useRef<HTMLCanvasElement>(null);
  const model = useRef<Awaited<ReturnType<typeof mountExercise3D>>>(null);
  const drag = useRef(0);
  const view = useRef({ angle: def.angle, ms: 0, t: 0 });
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [playing, play] = useState(() => !still());
  const [end, setEnd] = useState<number | null>(null);
  const draw = () => model.current?.draw(view.current.t, view.current.angle);

  useEffect(() => {
    const el = canvas.current!;
    let alive = true;
    const lost = (e: Event) => { e.preventDefault(); setStatus("failed"); };
    el.addEventListener("webglcontextlost", lost);
    mountExercise3D(el, ex, id, () => alive).then((m) => {
      if (!alive) return m?.dispose();
      model.current = m;
      draw();
      setStatus("ready");
    }, () => alive && setStatus("failed"));
    const resize = new ResizeObserver(draw);
    resize.observe(el);
    return () => {
      alive = false;
      resize.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      model.current?.dispose();
      model.current = null;
    };
  }, []);

  useEffect(() => {
    if (!playing || status !== "ready") return;
    let frame = 0, last = performance.now(), seen = true;
    const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    watch.observe(canvas.current!);
    const tick = (now: number) => {
      const v = view.current;
      if (seen) { v.ms += Math.min(100, now - last); v.t = progress(v.ms); draw(); }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, [playing, status]);

  const turn = (by: number) => { view.current.angle += by; if (!playing) draw(); };
  function show(i: number) {
    play(false);
    setEnd(i);
    view.current.t = i;
    view.current.ms = i ? HOLD + GO : 0;
    draw();
  }

  if (status === "failed") return <><p class="hint">No se pudo mostrar el modelo 3D en este dispositivo.</p>{ex.hasReference !== false ? <Positions ex={ex} /> : null}</>;
  return (
    <div class="stage3d" data-status={status}>
      <canvas ref={canvas} role="img" tabIndex={0} aria-label={`${def.aria}. Arrastrá o usá las flechas para girar.`}
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; turn((drag.current - e.clientX) * 0.011); drag.current = e.clientX; }}
        onKeyDown={(e) => { const by = e.key === "ArrowLeft" ? 0.2 : e.key === "ArrowRight" ? -0.2 : 0; if (by) { e.preventDefault(); turn(by); } }} />
      {status === "loading" ? <p class="stage3d-wait" role="status">Cargando el modelo…</p> : <p class="stage3d-tip" aria-hidden="true">Arrastrá para girar</p>}
      <div class="stage3d-controls">
        <button type="button" onClick={() => { setEnd(null); play(!playing); }}>{playing ? "Pausar" : "Reproducir"}</button>
        {def.labels.map((name, i) => <button key={name} type="button" aria-pressed={!playing && end === i} onClick={() => show(i)}>{name}</button>)}
      </div>
    </div>
  );
}
