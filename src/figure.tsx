import { hasModel3D, Stage3D } from "./stage3d.tsx";
import { catalogIdOf } from "./planner.ts";
import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { MUSCLE, easeInOut, poseAt, type Equip, type Exercise, type Joint, type Pose } from "./program.ts";

const ACCENT = "#f7b500";
const BONE = "#d6d9e2";
const STEEL = "#565b6d";

/* ------------------------------------------------------------------ */
/* Esquema del movimiento                                              */
/* ------------------------------------------------------------------ */

function Limb(props: { a: Joint; b: Joint; w: number; c: string }) {
  return (
    <line
      x1={props.a[0]}
      y1={props.a[1]}
      x2={props.b[0]}
      y2={props.b[1]}
      stroke={props.c}
      stroke-width={props.w}
      stroke-linecap="round"
    />
  );
}

function mirror(p: Joint): Joint {
  return [200 - p[0], p[1]];
}

const OUTLINE = "#0b0c10";
const SHADE = "#8b90a0";

/**
 * Un hueso como cápsula de radio distinto en cada punta: la pierna es gruesa
 * arriba y afina en el tobillo. Las tapas se muestrean en vez de usar arcos SVG
 * para no pelearse con los flags de barrido.
 */
function bone(a: Joint, b: Joint, wa: number, wb: number): string {
  const base = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const pts: string[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = base + Math.PI / 2 + (Math.PI * i) / steps;
    pts.push((a[0] + Math.cos(t) * wa).toFixed(2) + "," + (a[1] + Math.sin(t) * wa).toFixed(2));
  }
  for (let i = 0; i <= steps; i++) {
    const t = base - Math.PI / 2 + (Math.PI * i) / steps;
    pts.push((b[0] + Math.cos(t) * wb).toFixed(2) + "," + (b[1] + Math.sin(t) * wb).toFixed(2));
  }
  return "M" + pts.join("L") + "Z";
}

type Shape = { d: string; c: string };

/** Elipse como path, para que la cabeza entre en el mismo pase que el resto. */
function oval(at: Joint, rx: number, ry: number, tilt: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 24; i++) {
    const t = (Math.PI * 2 * i) / 24;
    const x = Math.cos(t) * rx;
    const y = Math.sin(t) * ry;
    pts.push(
      (at[0] + x * Math.cos(tilt) - y * Math.sin(tilt)).toFixed(2) +
        "," +
        (at[1] + x * Math.sin(tilt) + y * Math.cos(tilt)).toFixed(2)
    );
  }
  return "M" + pts.join("L") + "Z";
}

/** Punto a fracción del camino de a a b. */
function along(a: Joint, b: Joint, k: number): Joint {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/** Prolonga el segmento a→b más allá de b, para la mano. */
function beyond(a: Joint, b: Joint, by: number): Joint {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [b[0] + ((b[0] - a[0]) / len) * by, b[1] + ((b[1] - a[1]) / len) * by];
}

/**
 * Dibuja un grupo de piezas como una sola silueta: primero todas engordadas en
 * el color del contorno, después los rellenos sin trazo. Así el contorno queda
 * solo por fuera y adentro no se ven las costuras entre muslo y pantorrilla, que
 * es lo que hacía que el cuerpo pareciera un maniquí de madera.
 *
 * Cada cadena que se superpone con otra —el brazo sobre el torso, la pierna
 * lejana sobre la cercana— va en su propio grupo, para que ahí sí quede la línea
 * que las separa.
 */
function Silhouette(props: { shapes: Shape[] }) {
  return (
    <g>
      {props.shapes.map((s, i) => (
        <path key={"o" + i} d={s.d} fill={OUTLINE} stroke={OUTLINE} stroke-width={2.6} stroke-linejoin="round" />
      ))}
      {props.shapes.map((s, i) => (
        <path key={"f" + i} d={s.d} fill={s.c} />
      ))}
    </g>
  );
}

function Figure(props: { ex: Exercise; pose: Pose }) {
  const { ex, pose: p } = props;
  const hot = new Set(ex.primary.map((m) => (MUSCLE[m] ? MUSCLE[m][0] : "")).filter(Boolean));
  const color = (k: string) => (hot.has(k) ? ACCENT : BONE);
  const cap = (a: Joint, b: Joint, wa: number, wb: number, c: string): Shape => ({ d: bone(a, b, wa, wb), c });

  const leg = (hip: Joint, knee: Joint, ankle: Joint, toe: Joint, heel: Joint | undefined, dim: string | null): Shape[] => [
    cap(hip, knee, 5.6, 4, dim ?? color("thigh")),
    cap(knee, ankle, 4, 2.7, dim ?? color("shin")),
    cap(ankle, toe, 3, 2.3, dim ?? BONE),
    ...(heel ? [cap(ankle, heel, 3, 2.4, dim ?? BONE)] : [])
  ];

  const arm = (shoulder: Joint, elbow: Joint, hand: Joint, dim: string | null): Shape[] => [
    cap(shoulder, elbow, 3.9, 2.9, dim ?? color("upperarm")),
    cap(elbow, hand, 2.9, 2.3, dim ?? color("forearm")),
    // La mano: un bloque corto en la prolongación del antebrazo. Sin esto el
    // brazo termina en punta y es donde el ojo detecta que no es una persona.
    cap(hand, beyond(elbow, hand, 4.5), 2.5, 2.2, dim ?? BONE)
  ];

  /** Pelvis y caja torácica por separado, con la cintura más angosta en el medio. */
  const trunk = (hip: Joint, shoulder: Joint, wHip: number, wWaist: number, wChest: number): Shape[] => {
    const waist = along(hip, shoulder, 0.45);
    return [cap(hip, waist, wHip, wWaist, color("torso")), cap(waist, shoulder, wWaist, wChest, color("torso"))];
  };

  if (ex.view === "front") {
    const cx = 100;
    const hipC: Joint = [cx, p.hip[1]];
    const shC: Joint = [cx, p.shoulder[1]];
    const far = (j: Joint): Joint => mirror(j);
    const tilt = 0;
    return (
      <g>
        <Silhouette
          shapes={[
            ...leg(far(p.hip), far(p.knee), far(p.ankle), far(p.toe), undefined, SHADE),
            cap(shC, far(p.shoulder), 7.4, 4.4, SHADE),
            ...arm(far(p.shoulder), far(p.elbow), far(p.hand), SHADE)
          ]}
        />
        <Silhouette
          shapes={[
            ...leg(p.hip, p.knee, p.ankle, p.toe, undefined, null),
            ...trunk(hipC, shC, 8.4, 7, 9.6),
            cap(shC, [cx, p.head[1] + 7], 4, 3.4, BONE),
            { d: oval([cx, p.head[1]], 8.2, 9.6, tilt), c: BONE }
          ]}
        />
        <Silhouette shapes={[cap(shC, p.shoulder, 7.4, 4.4, BONE), ...arm(p.shoulder, p.elbow, p.hand, null)]} />
      </g>
    );
  }

  const neck: Joint = [p.head[0] + (p.head[0] - p.shoulder[0]) * 0.4, p.head[1] + 7];
  const tilt = Math.atan2(p.head[1] - p.shoulder[1], p.head[0] - p.shoulder[0]) + Math.PI / 2;
  return (
    <g>
      <Silhouette
        shapes={[
          ...leg(p.hip, p.knee, p.ankle, p.toe, p.heel, null),
          ...trunk(p.hip, p.shoulder, 7.6, 6.4, 9),
          cap(p.shoulder, neck, 4, 3.2, BONE),
          { d: oval(p.head, 8.2, 9.6, tilt), c: BONE }
        ]}
      />
      <Silhouette shapes={arm(p.shoulder, p.elbow, p.hand, null)} />
    </g>
  );
}

const PAD_FILL = "#171a22";

function pairs(pts: number[]): Joint[] {
  const out: Joint[] = [];
  for (let i = 0; i + 1 < pts.length; i += 2) out.push([pts[i], pts[i + 1]]);
  return out;
}

/** Pad rectangular rotable, centrado en (x,y). Asientos, respaldos, apoyos. */
function Pad(props: { x: number; y: number; w: number; h: number; angle?: number; c?: string }) {
  const { x, y, w, h } = props;
  return (
    <rect
      x={x - w / 2}
      y={y - h / 2}
      width={w}
      height={h}
      rx={Math.min(3, h / 2)}
      fill={PAD_FILL}
      stroke={props.c ?? STEEL}
      stroke-width={2.6}
      transform={props.angle ? "rotate(" + props.angle + " " + x + " " + y + ")" : undefined}
    />
  );
}

// Lo que toca al cuerpo se dibuja encima de la figura; la estructura, detrás.
const ON_TOP = new Set(["grip", "bar", "rollerPad", "dumbbell"]);

function onTop(e: Equip): boolean {
  // El arnés de hombros de la hack y de los gemelos queda detrás porque encima
  // le tapa la cara a la figura. Va marcado pieza por pieza en program.ts: la
  // regla "todo rodillo en el hombro va atrás" también mandaba atrás el del
  // crunch abdominal, que sí tiene que verse apoyado sobre los hombros.
  if (e.behind) return false;
  return ON_TOP.has(e.type);
}

function Gear(props: { ex: Exercise; pose: Pose; layer: "back" | "front" }) {
  const { ex, pose: p } = props;
  const parts: JSX.Element[] = [];
  const front = ex.view === "front";
  const anchor = (e: Equip): Joint => p[e.at ?? "hand"] ?? p.hand;
  const both = (j: Joint): Joint[] => (front ? [j, mirror(j)] : [j]);

  for (const e of ex.equip as Equip[]) {
    if (onTop(e) !== (props.layer === "front")) continue;
    if (e.type === "ground") {
      parts.push(<line x1={6} y1={186} x2={194} y2={186} stroke={STEEL} stroke-width={2.8} />);
    } else if (e.type === "frame" && e.pts) {
      parts.push(
        <polyline
          points={pairs(e.pts).map((q) => q[0] + "," + q[1]).join(" ")}
          fill="none"
          stroke={STEEL}
          stroke-width={e.w ?? 3.6}
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      );
    } else if (e.type === "pad") {
      parts.push(<Pad x={e.x!} y={e.y!} w={e.w!} h={e.h!} angle={e.angle} />);
    } else if (e.type === "pulley") {
      parts.push(<circle cx={e.x} cy={e.y} r={e.r ?? 5} fill={PAD_FILL} stroke={STEEL} stroke-width={2.8} />);
      parts.push(<circle cx={e.x} cy={e.y} r={1.3} fill={STEEL} />);
    } else if (e.type === "stack") {
      const x = e.x!, y = e.y!, w = e.w!, h = e.h!;
      parts.push(<rect x={x - w / 2} y={y} width={w} height={h} rx={2} fill="none" stroke={STEEL} stroke-width={2.6} />);
      const rows = Math.max(2, Math.round(h / 6));
      for (let i = 1; i < rows; i++) {
        const yy = y + (h * i) / rows;
        parts.push(<line x1={x - w / 2 + 2} y1={yy} x2={x + w / 2 - 2} y2={yy} stroke={STEEL} stroke-width={1.3} />);
      }
      parts.push(<line x1={x} y1={y - 6} x2={x} y2={y} stroke={STEEL} stroke-width={1.6} />);
    } else if (e.type === "cableRun") {
      const way = e.pts ? pairs(e.pts) : [];
      // Con barra ancha el cable baja una sola vez, al centro de la barra.
      const ends = e.wide ? [[100, anchor(e)[1]] as Joint] : both(anchor(e));
      for (const end of ends) {
        const route = front && end[0] > 100 ? way.map((q): Joint => mirror(q)) : way;
        const all = [...route, end];
        parts.push(
          <polyline
            points={all.map((q) => q[0] + "," + q[1]).join(" ")}
            fill="none"
            stroke={STEEL}
            stroke-width={1.7}
            stroke-linejoin="round"
          />
        );
      }
    } else if (e.type === "grip") {
      for (const [x, y] of both(anchor(e))) {
        if (e.wide && front) {
          parts.push(<Limb a={[x - 4, y]} b={[200 - x + 4, y]} w={4.2} c={ACCENT} />);
          break;
        }
        const half = (e.w ?? 18) / 2;
        parts.push(<Limb a={[x - half, y]} b={[x + half, y]} w={4.2} c={ACCENT} />);
      }
    } else if (e.type === "bar") {
      const [x, y] = anchor(e);
      const half = (e.w ?? 54) / 2;
      parts.push(<Limb a={[x, y - half]} b={[x, y + half]} w={4} c={ACCENT} />);
      for (const s of [-1, 1]) {
        parts.push(<rect x={x - 5} y={y + s * half - 5} width={10} height={10} rx={2} fill={ACCENT} />);
      }
    } else if (e.type === "rollerPad") {
      const off = (j: Joint): Joint => [j[0] + (e.x ?? 0), j[1] + (e.y ?? 0)];
      for (const [x, y] of both(anchor(e)).map(off)) {
        parts.push(<circle cx={x} cy={y} r={e.r ?? 7} fill={PAD_FILL} stroke={ACCENT} stroke-width={3} />);
      }
    } else if (e.type === "sled") {
      // Con `at`, x/y desplazan el pad respecto de la articulación (para que quede detrás del cuerpo).
      const a0 = anchor(e);
      const [x, y] = [a0[0] + (e.x ?? 0), a0[1] + (e.y ?? 0)];
      parts.push(
        <rect
          x={x - (e.w ?? 10) / 2}
          y={y - (e.h ?? 38) / 2}
          width={e.w ?? 10}
          height={e.h ?? 38}
          rx={2.5}
          fill={PAD_FILL}
          stroke={ACCENT}
          stroke-width={3}
          transform={e.angle ? "rotate(" + e.angle + " " + x + " " + y + ")" : undefined}
        />
      );
    } else if (e.type === "dumbbell") {
      for (const [x, y] of both(anchor(e))) {
        parts.push(<Limb a={[x - 9, y]} b={[x + 9, y]} w={2.5} c={ACCENT} />);
        for (const s of [-1, 1]) {
          parts.push(<rect x={x + s * 9 - 4} y={y - 4} width={8} height={8} rx={1.5} fill={ACCENT} />);
        }
      }
    }
  }

  return <g>{parts.map((el, i) => <g key={i}>{el}</g>)}</g>;
}

export function MovementStage(props: { ex: Exercise }) {
  return hasModel3D(catalogIdOf(props.ex)) ? <Stage3D ex={props.ex} /> : <Diagram {...props} />;
}
function Diagram(props: { ex: Exercise }) {
  const { ex } = props;
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const frame = useRef(0);
  const started = useRef(0);

  useEffect(() => {
    setT(0);
    setPlaying(true);
  }, [ex.id]);

  useEffect(() => {
    if (!playing) return;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    started.current = 0;
    const step = (ts: number) => {
      if (!started.current) started.current = ts;
      const period = 2600;
      const e = ((ts - started.current) % period) / period;
      const tri = e < 0.5 ? e * 2 : (1 - e) * 2;
      setT(easeInOut(tri));
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [playing, ex.id]);

  const pose = poseAt(ex, t);

  const at = (value: number) => () => { setPlaying(false); setT(value); };

  return (
    <div class="stage">
      <svg viewBox="0 0 200 200" role="img" aria-label={"Movimiento: " + ex.name}>
        <Gear ex={ex} pose={pose} layer="back" />
        <Figure ex={ex} pose={pose} />
        <Gear ex={ex} pose={pose} layer="front" />
      </svg>
      <div class="stage-controls">
        <button type="button" onClick={() => setPlaying(!playing)}>{playing ? "Pausar" : "Reproducir"}</button>
        <button type="button" aria-pressed={!playing && t < 0.01} onClick={at(0)}>{ex.labels[0]}</button>
        <button type="button" aria-pressed={!playing && t > 0.99} onClick={at(1)}>{ex.labels[1]}</button>
      </div>
    </div>
  );
}
