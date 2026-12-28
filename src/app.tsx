import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  MUSCLE,
  easeInOut,
  formatRest,
  poseAt,
  slotKey,
  type Equip,
  type Exercise,
  type Joint,
  type Pose
} from "./program.ts";
import { coach } from "./progression.ts";
import { CoachSetup, CoachProgress, Icon } from "./coach-view.tsx";
import { type CoachProfile } from "./coach-profile.ts";
import { useStore, type Profile } from "./store.ts";
import { PlannerView, EquipmentView } from "./planner-view.tsx";
import { DEFAULT_SETTINGS, GOALS, catalogIdOf, generatePlan, getMachine, planDays, planExercises, type GymId, type Plan } from "./planner.ts";
import {
  daysSinceExport,
  emptyEntry,
  fromBackup,
  historyFor,
  toBackup,
  secondsRemaining,
  sessionSummary,
  currentPlan,
  type SetEntry,
  type State
} from "./state.ts";

const ACCENT = "#5b46ed";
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

function MovementStage(props: { ex: Exercise }) {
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
  const phase = t < 0.5 ? ex.labels[0] : ex.labels[1];

  const phaseBtn = (value: number) =>
    "rounded-md border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] " +
    (!playing && Math.abs(t - value) < 0.01
      ? "border-[#5b8cff] text-[#5b8cff]"
      : "border-[#2e3140] text-[#8a90a4] hover:text-[#9296a8]");

  return (
    <div class="border-b border-[#23252f] bg-gradient-to-b from-[#0a0b0f] to-[#101219] pt-2">
      <svg viewBox="0 0 200 200" class="mx-auto block h-auto w-full max-w-[340px]" role="img" aria-label={"Movimiento: " + ex.name}>
        <Gear ex={ex} pose={pose} layer="back" />
        <Figure ex={ex} pose={pose} />
        <Gear ex={ex} pose={pose} layer="front" />
      </svg>
      <div class="mx-auto flex max-w-[380px] items-center gap-2 px-4 pb-3 pt-1">
        <button
          type="button"
          class="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-[#2e3140] text-[#9296a8] hover:border-[#5b8cff] hover:text-[#5b8cff]"
          aria-label={playing ? "Pausar animación" : "Reproducir animación"}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? (
            <svg width="10" height="12" viewBox="0 0 10 12">
              <rect x="0" y="0" width="3.2" height="12" fill="currentColor" />
              <rect x="6.8" y="0" width="3.2" height="12" fill="currentColor" />
            </svg>
          ) : (
            <svg width="11" height="12" viewBox="0 0 11 12">
              <path d="M1 1l9 5-9 5z" fill="currentColor" />
            </svg>
          )}
        </button>
        <button type="button" class={phaseBtn(0)} onClick={() => { setPlaying(false); setT(0); }}>
          {ex.labels[0]}
        </button>
        <button type="button" class={phaseBtn(1)} onClick={() => { setPlaying(false); setT(1); }}>
          {ex.labels[1]}
        </button>
        <span class="ml-auto font-mono text-[10px] uppercase tracking-[0.08em] text-[#8a90a4]">
          {playing ? phase : ""}
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Descanso                                                            */
/* ------------------------------------------------------------------ */

type Wake = { release: () => Promise<void> };

function RestTimer(props: { seconds: number; deadline: number; onDone: () => void }) {
  const [left, setLeft] = useState(() => secondsRemaining(props.deadline, Date.now()));
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const notified = useRef(false);

  function toggleSound() {
    if (sound) { setSound(false); return; }
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      void context.resume().then(() => setSound(true)).catch(() => setSound(false));
    } catch { setSound(false); }
  }

  useEffect(() => {
    const tick = () => setLeft(secondsRemaining(props.deadline, Date.now()));
    tick();
    const id = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [props.deadline]);

  useEffect(() => {
    if (left !== 0 || notified.current) return;
    notified.current = true;
    navigator.vibrate?.([140, 70, 140]);
    const context = audio.current;
    if (sound && context?.state === "running") {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 700;
      gain.gain.setValueAtTime(0.12, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.3);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.3);
    }
  }, [left, sound]);

  useEffect(() => () => { void audio.current?.close().catch(() => {}); }, []);

  const running = left > 0;
  // Reacquirir el wake lock al regresar al entrenamiento.
  useEffect(() => {
    if (!running) return;
    const api = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Wake> } }).wakeLock;
    if (!api) return;
    let lock: Wake | null = null;
    let done = false;
    let acquiring = false;
    const acquire = () => {
      if (done || acquiring || document.visibilityState !== "visible") return;
      acquiring = true;
      void api.request("screen").then((l) => {
        if (done) void l.release().catch(() => {});
        else lock = l;
      }).catch(() => {}).finally(() => { acquiring = false; });
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => {});
    };
  }, [running]);

  const pct = props.seconds > 0 ? left / props.seconds : 0;

  return (
    // En celular es una barra al ancho completo pegada abajo (respetando la safe
    // area del notch); desde sm vuelve a ser la píldora flotante centrada.
    <div class="rest-dock fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-3 border-t border-[#dfe0ed] bg-[#ffffff] px-4 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2.5 shadow-2xl sm:inset-x-auto sm:bottom-5 sm:left-1/2 sm:-translate-x-1/2 sm:rounded-full sm:border sm:py-2.5">
      <svg width="30" height="30" viewBox="0 0 36 36" class="flex-none">
        <circle cx="18" cy="18" r="15" fill="none" stroke="#e0e0ef" stroke-width="3" />
        <circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          stroke={ACCENT}
          stroke-width="3"
          stroke-linecap="round"
          stroke-dasharray="94.2"
          stroke-dashoffset={94.2 * (1 - pct)}
          transform="rotate(-90 18 18)"
        />
      </svg>
      <div>
        <div role="status" class={"font-mono text-[11px] uppercase tracking-[0.1em] " + (left === 0 ? "text-[#3fb98a]" : "text-[#6c708a]")}>{left === 0 ? "¡Listo para otra serie!" : "Descanso"}</div>
        <div class="min-w-[52px] text-center font-mono text-[21px] font-semibold tabular-nums">{formatRest(left)}</div>
      </div>
      {left > 0 ? <button type="button" aria-pressed={sound} onClick={toggleSound} class="rounded-lg border border-[#dfe0ed] px-2 py-2 text-[11px] text-[#6c708a]">{sound ? "Sonido sí" : "Sonido no"}</button> : null}
      <button
        type="button"
        class="font-mono text-[11px] tracking-[0.08em] text-[#6c708a] hover:text-[#22233c]"
        onClick={props.onDone}
      >
        {left === 0 ? "CERRAR" : "SALTAR"}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

function todayDefaultDay(): string {
  const d = new Date().getDay();
  if (d === 4) return "jue";
  if (d === 6) return "sab";
  return "mie";
}

export function App() {
  const [profile, setProfile] = useState<Profile>(() => {
    try { return localStorage.getItem("rutina-profile") === "pareja" ? "pareja" : "personal"; }
    catch { return "personal"; }
  });
  function changeProfile(next: Profile) {
    try { localStorage.setItem("rutina-profile", next); } catch {}
    setProfile(next);
  }
  return <Workout key={profile} profile={profile} changeProfile={changeProfile} />;
}

function Workout({ profile, changeProfile }: { profile: Profile; changeProfile: (next: Profile) => void }) {
  const { state, ready, loaded, saveStatus, retry, logSet, setWeight, setRir, setWeek, markExported, replace, saveTrainingPlan, saveCoachProfile, selectPlan, updateInventory } = useStore(profile);

  const [view,setView]=useState<"home"|"plan"|"training"|"machines"|"profile"|"progress">("home");
  const [gym,setGym]=useState<GymId>(DEFAULT_SETTINGS.gym);
  const [chosenDay, setDay] = useState(todayDefaultDay());
  const [openId, setOpenId] = useState<string | null>(null);
  const [rest, setRest] = useState<{ seconds: number; deadline: number; nonce: number } | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const plan=currentPlan(state);
  const days=planDays(plan);
  const day=days.some(d=>d.id===chosenDay)?chosenDay:days[0].id;
  const list = planExercises(plan,day);


  function activate(id:string|null){
    selectPlan(id);
    setDay(id?"dia-1":todayDefaultDay());
    setOpenId(null);setRest(null);setView("training");
    window.scrollTo({top:0});
  }
  function saveNewPlan(p:Plan){
    saveTrainingPlan(p);
    setDay("dia-1");setOpenId(null);setRest(null);setView("training");
    window.scrollTo({top:0});
  }

  const week = state.week;
  const kgFor = (ex: Exercise): number => state.weights[ex.id] ?? ex.start;
  const earlierFor=(ex:Exercise,beforeWeek=week)=>historyFor(state,ex.id).find(h=>h.week<beforeWeek)?.entry;
  const entryFor = (ex: Exercise): SetEntry => state.log[slotKey(week, ex.id)] ?? emptyEntry(ex, kgFor(ex));
  const doneCount = (ex: Exercise) => entryFor(ex).reps.filter((v) => v > 0).length;
  const current = list.find(e=>e.id===openId) ?? list.find(e=>doneCount(e)<e.sets) ?? list[0];

  const summary = sessionSummary(state, day);
  const next = list.find((ex) => doneCount(ex) < ex.sets);
  const nextAfterCurrent=[...list.slice(list.indexOf(current)+1),...list.slice(0,list.indexOf(current))].find(ex=>doneCount(ex)<ex.sets);
  const activeName = profile === "personal" ? "Mi perfil" : "Pareja";
  function selectExercise(id: string) {
    setOpenId(id);
    if (window.matchMedia("(max-width: 767px)").matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    }
  }

  function onLog(ex: Exercise, index: number, reps: number) {
    setOpenId(ex.id);
    logSet(ex, index, reps, kgFor(ex));
    const before = entryFor(ex).reps[index] > 0;
    const after = doneCount(ex) + Number(reps > 0) - Number(before);
    if (reps > 0 && after < ex.sets) setRest({ seconds: ex.rest, deadline: Date.now() + ex.rest * 1000, nonce: Date.now() });
    else setRest(null);
  }

  const dayInfo = days.find((d) => d.id === day)!;
  const user=state.coachProfile;
  const openView=(id:typeof view)=>{if(id==="machines"&&plan)setGym(plan.settings.gym);setView(id);setRest(null);window.scrollTo({top:0})};
  const saveProfile=(p:CoachProfile,newPlan?:Plan)=>{saveCoachProfile(p,newPlan);setGym(p.settings.gym);if(newPlan){setDay("dia-1");setOpenId(null);}openView("home")};
  const pickedSettings=user?.settings??{...DEFAULT_SETTINGS,gym};
  // On the home screen, resume the first unfinished session. A completed week
  // is not reset until the user explicitly starts a new one.
  const unfinished=days.find(d=>{const rows=planExercises(plan,d.id);return rows.some(e=>doneCount(e)<e.sets)});
  const homeDay=unfinished??days[0];
  const homeWeek=!unfinished?Math.min(520,week+1):week;
  const homeExercises=plan||Object.keys(state.log).length?planExercises(plan,homeDay.id):planExercises(generatePlan(pickedSettings,state.inventory,"preview","2026-01-01"),"dia-1");
  const startToday=()=>{
    if(!plan && !Object.keys(state.log).length){
      const p=generatePlan(pickedSettings,state.inventory,crypto.randomUUID().replaceAll("-",""),new Date().toISOString());
      saveNewPlan(p);return;
    }
    if(!unfinished)setWeek(week+1);
    setDay(homeDay.id);setOpenId(null);setRest(null);setView("training");window.scrollTo({top:0});
  };

  // Sin esto se pinta la semana 1 con los pesos iniciales y salta al valor real
  // cuando resuelve IndexedDB.
  if (!ready) return <main class="min-h-screen bg-[#f7f7fc] p-6 text-[#6c708a]" role="status">Cargando tu rutina…</main>;
  if (!loaded) return <main class="min-h-screen bg-[#f7f7fc] p-6 text-[#22233c]"><h1 class="text-xl font-semibold">No pudimos leer tu historial</h1><p class="my-4 text-[#6c708a]">No vamos a sobrescribirlo. Probá de nuevo.</p><button type="button" onClick={retry} class="rounded-lg bg-[#5b46ed] px-4 py-3 text-[#f7f7fc]">Reintentar</button></main>;

  return (
    <main class="fitness-app min-h-screen pb-36 font-sans sm:pb-32">
      <header class="fitness-header sticky top-0 z-20">
        <div class="topbar mx-auto flex max-w-[920px] items-center justify-between px-5 py-3">
          <button class="brand" onClick={()=>openView("home")} aria-label="Inicio de Rutina"><span class="brand-mark"><Icon name="machine" size={21}/></span>rutina<span>.</span></button>
          <div class="flex items-center gap-2"><span role="status" class="save-indicator">{saveStatus==="saving"?"Guardando…":saveStatus==="saved"?"✓ Guardado local":"Sin guardar"}</span><DataMenu state={state} profile={profile} onReplace={replace} onExported={markExported}/><button class="profile-icon" onClick={()=>openView("profile")} aria-label="Configurar entrenador"><Icon name="user" size={21}/></button></div>
        </div>
        <div class="mx-auto flex max-w-[920px] items-center justify-between gap-2 px-5 pb-3">
          <div class="profile-switch flex p-1" aria-label="Perfil local">
            {(["personal","pareja"] as const).map(p=><button key={p} type="button" aria-pressed={p===profile} disabled={p!==profile&&saveStatus==="saving"} onClick={()=>{if(p===profile||saveStatus==="saving")return;if(saveStatus==="error"&&!confirm("Hay cambios sin guardar. ¿Cambiar de perfil igual?"))return;changeProfile(p)}}>{p==="personal"?"Mi perfil":"Pareja"}</button>)}
          </div>
          {view==="training"?<details class="week-menu"><summary>Semana {week}</summary><div><button aria-label="Semana anterior" onClick={e=>{const menu=e.currentTarget.closest("details");if(menu)menu.open=false;setWeek(Math.max(1,week-1));setRest(null);setOpenId(null)}}>Anterior</button><button aria-label="Semana siguiente" onClick={e=>{const menu=e.currentTarget.closest("details");if(menu)menu.open=false;setWeek(week+1);setRest(null);setOpenId(null)}}>Siguiente</button></div></details>:<span class="save-indicator">{user?.name||"Tu entrenador personal"}</span>}
        </div>
        {view==="training"?<div class="fitness-days mx-auto max-w-[920px]" role="tablist">{days.map((d,i)=><button key={d.id} role="tab" aria-selected={d.id===day} onClick={()=>{setDay(d.id);setOpenId(null);setRest(null)}}>Día {i+1}</button>)}</div>:null}
      </header>
      {view!=="profile"?<nav class="fitness-nav" aria-label="Navegación principal">
        {([["home","Hoy","home"],["plan","Mi plan","plan"],["progress","Progreso","chart"],["machines","Máquinas","machine"]] as const).map(([id,name,icon])=><button key={id} type="button" aria-pressed={view===id||(id==="home"&&view==="training")} onClick={()=>openView(id)}><Icon name={icon}/><span>{name}</span></button>)}
      </nav>:null}

      {saveStatus === "error" ? <div role="alert" class="mx-auto mt-3 flex max-w-[1208px] flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d9a441] bg-[#d9a441]/10 p-3 text-[#22233c]"><span>Los últimos cambios no se guardaron. Exportá un JSON antes de cerrar.</span><button type="button" onClick={retry} class="rounded-md border px-3 py-2">Reintentar guardado</button></div> : null}
      <div hidden={view!=="plan"}><PlannerView key={state.activePlan??"legacy"} state={state} save={saveNewPlan} activate={activate} gym={gym} onGym={setGym} onEquipment={()=>{setView("machines");window.scrollTo({top:0})}}/></div>
      {view==="machines"? <EquipmentView inventory={state.inventory} onChange={updateInventory} gym={gym} onGym={setGym}/> : null}
      {view==="profile"?<CoachSetup state={state} onSave={saveProfile} onCancel={()=>openView("home")}/>:null}
      {view==="progress"?<CoachProgress state={state} edit={()=>openView("profile")} saveWeight={p=>saveCoachProfile(p)}/>:null}
      {view==="home"?<section class="fitness-home mx-auto max-w-[760px] px-5 pt-6">
        <div class="micro-label">TU ENTRENADOR PERSONAL</div>
        <h1>{user?.name?"Hola, "+user.name+".":"Vamos a entrenar."}</h1>
        <p class="intro">{GOALS[plan?.settings.goal??pickedSettings.goal]} · {plan?.days.length??pickedSettings.days} días por semana</p>
        {!user?<article class="welcome-coach">
          <div class="coach-symbol"><Icon name="spark" size={25}/></div><div><div class="micro-label">HACÉLO TUYO</div><h2>Primero, conozcámonos.</h2><p>Contame tu edad, peso, objetivos y experiencia. Armamos un plan para vos, no una rutina genérica.</p></div>
          <button class="action-main" onClick={()=>openView("profile")}>Configurar mi entrenador <Icon name="arrow"/></button>
        </article>:<div class="coach-banner"><div class="coach-symbol"><Icon name="spark"/></div><div><strong>{plan?"Hoy, un poco mejor.":"Tu plan se adapta a vos."}</strong><p>{plan?"Elegí el peso según cómo te sentiste la última vez. Si te costó, no lo subas.":"Cuando estés listo, empezá tu plan de máquinas."}</p></div><button aria-label="Editar perfil" onClick={()=>openView("profile")}><Icon name="arrow" size={19}/></button></div>}
        <div class="week-strip"><div><span class="micro-label">SEMANA {homeWeek}</span><b>{days.filter(d=>{const rows=planExercises(plan,d.id);return rows.length>0&&rows.every(e=>doneCount(e)>=e.sets)}).length}/{days.length} sesiones</b></div><div class="week-pills">{days.map((d,i)=>{const complete=planExercises(plan,d.id).every(e=>doneCount(e)>=e.sets);return <span class={complete?"completed":d.id===homeDay.id?"today":""} key={d.id}>{complete?<Icon name="check" size={16}/>:i+1}</span>})}</div></div>
        <div class="hero-workout">
          <div class="hero-content"><div class="eyebrow">{plan&&!unfinished?"SEMANA COMPLETADA":"PRÓXIMA SESIÓN"}</div>
          <h2>{plan?homeDay.focus:"Cuerpo completo"}</h2>
          <p class="hero-sub"><Icon name="clock" size={15}/> {plan?.settings.minutes??pickedSettings.minutes} min <span>·</span> {homeExercises.length} ejercicios</p></div>
          <div class="hero-photos">{homeExercises.slice(0,3).map(ex=><div key={ex.id}>{ex.hasReference!==false?<img src={import.meta.env.BASE_URL+"ref/"+catalogIdOf(ex)+"-0.webp"} alt={ex.name}/>:<span>{ex.name}</span>}</div>)}</div>
          <button class="action-main" onClick={startToday}>{plan&&!unfinished?"Empezar nueva semana":plan&&Object.keys(state.log).some(k=>k.includes(":p-"+plan.id+"-"))?"Continuar entrenamiento":"Empezar entrenamiento"} <Icon name="arrow"/></button>
        </div>
        <div class="section-head"><h2 class="section-title">Lo que vas a hacer</h2><button class="text-link" onClick={()=>openView("plan")}>Ver plan</button></div>
        <div class="exercise-list">{homeExercises.map((e,i)=><div class="exercise-row" key={e.id}>{e.hasReference!==false?<img src={import.meta.env.BASE_URL+"ref/"+catalogIdOf(e)+"-0.webp"} alt=""/>:<div class="photo-placeholder">{i+1}</div>}<div><strong>{e.name}</strong><small>{e.sets} series de {coach(e,kgFor(e),earlierFor(e,homeWeek)).reps} repeticiones</small></div><span>{String(i+1).padStart(2,"0")}</span></div>)}</div>
        <p class="intro text-xs mt-4">Las fotos son referencias generales. Confirmá las máquinas disponibles en tu gimnasio.</p>
        <button class="secondary-action mt-5" onClick={()=>openView("plan")}>Cambiar o crear mi rutina</button>
      </section>:null}
      {view==="training"? <>
      <section class="mx-auto max-w-[920px] px-5 pt-5" aria-label="Resumen del entrenamiento">
        <div class="flex items-center justify-between gap-3"><div><div class="eyebrow">{dayInfo.name} · {activeName}</div><h1 class="training-heading">{summary.total>0&&summary.sets===summary.total?"¡Terminaste!":dayInfo.focus}</h1></div><span class="progress-pill">{summary.finished} de {summary.exercises}</span></div>
        <div aria-label="Series completadas" role="progressbar" aria-valuenow={summary.sets} aria-valuemax={summary.total} aria-valuemin={0} class="my-3 h-2 overflow-hidden rounded-full bg-[#e1dffd]"><div class="h-full rounded-full bg-[#5b46ed]" style={{width:(summary.total?100*summary.sets/summary.total:0)+"%"}}/></div>
        <div class="flex items-center justify-between text-xs text-[#6c708a]"><span>{summary.sets} de {summary.total} series hechas</span><button class="underline" onClick={()=>setView("home")}>Ver inicio</button></div>
      </section>
      <div class="mx-auto grid max-w-[920px] gap-4 px-5 py-5 md:grid-cols-[260px_1fr] md:items-start">
        <details class="session-list">
          <summary>Ver todos los ejercicios ({list.length})</summary>
          <div class="exercise-list" aria-label="Ejercicios de la sesión">{list.map((ex,i)=><button key={ex.id} class={"exercise-row "+(current?.id===ex.id?"selected":"")} onClick={()=>selectExercise(ex.id)}>{ex.hasReference!==false?<img src={import.meta.env.BASE_URL+"ref/"+catalogIdOf(ex)+"-0.webp"} alt=""/>:<span class="photo-placeholder">{i+1}</span>}<div><strong>{ex.name}</strong><small>{doneCount(ex)}/{ex.sets} series</small></div><span>{doneCount(ex)>=ex.sets?"✓":"→"}</span></button>)}</div>
        </details>
        <div ref={detailRef} class="scroll-mt-44 min-w-0">
        {current ? (
          <Detail
            key={current.id+"-"+week}
            ex={current}
            kg={kgFor(current)}
            entry={entryFor(current)}
            previous={earlierFor(current)}
            history={historyFor(state, current.id).filter((h) => h.week < week)}
            onLog={onLog}
            onWeight={(kg) => setWeight(current.id, kg)}
            onRir={(idx,rir)=>setRir(current,idx,rir)}
            nextExercise={nextAfterCurrent??(next&&next.id!==current.id?next:undefined)}
            onNext={selectExercise}
            machine={plan?getMachine(state.inventory,plan.settings.gym,catalogIdOf(current)):undefined}
          />
        ) : null}
        </div>
      </div>

      <p class="mx-auto max-w-[1240px] px-5 pb-10 text-[12px] leading-relaxed text-[#6c708a]">
        <b class="font-medium text-[#6c708a]">Progresión doble.</b> La próxima sesión se ajusta según tus repeticiones y cómo te sentiste. Si terminás con margen, sumás repeticiones y después probás un aumento pequeño de peso.{" "}
        <b class="font-medium text-[#6c708a]">Calentá 5–8 min</b> antes de cada sesión y hacé 2 series de aproximación
        con poco peso en el primer ejercicio pesado del día.
      </p>

      {rest ? <RestTimer key={rest.nonce} seconds={rest.seconds} deadline={rest.deadline} onDone={() => setRest(null)} /> : null}
      </>:null}
    </main>
  );
}

function Detail(props: {
  ex: Exercise;
  kg: number;
  entry: SetEntry;
  previous: SetEntry | undefined;
  history: { week: number; entry: SetEntry }[];
  onLog: (ex: Exercise, index: number, reps: number) => void;
  onWeight: (kg: number) => void;
  onRir: (idx:number,rir:number|null)=>void;
  nextExercise?: Exercise;
  onNext: (id: string) => void;
  machine?: import("./planner.ts").Machine;
}) {
  const { ex, kg, entry, previous } = props;
  const reps = entry.reps;
  const advice=coach(ex,kg,previous);
  const target=advice.reps;
  const nextIndex=reps.findIndex(v=>v===0);
  const lastUnrated=reps.map((v,i)=>v>0&&entry.rir?.[i]==null?i:-1).filter(i=>i>=0).pop();
  const [actual,setActual]=useState(target);
  const logRef=useRef<HTMLDivElement>(null);
  useEffect(()=>setActual(target),[ex.id,nextIndex,target]);
  return <article class="guided-card">
    <div class="guided-title">
      <div class="eyebrow">{ex.primary.map(m=>MUSCLE[m]?.[1]).filter(Boolean).join(" · ")}</div>
      <h2>{ex.name}</h2>
      <div class="prescription"><div><strong>{ex.sets}</strong><span>series</span></div><div><strong>{target}</strong><span>repeticiones</span></div><div><strong>{formatRest(ex.rest)}</strong><span>descanso</span></div></div>
      {previous?<div class="progress-coach">
        <span class="eyebrow">TU PROGRESO</span><strong>{advice.title}</strong>
        {previous?<p class="previous-result">Última vez: {previous.reps.filter(v=>v>0).join(" + ")} reps · {Array.from(new Set(previous.kg.filter((_,i)=>previous.reps[i]>0))).join(" / ")} kg</p>:null}
        <p>{advice.detail}</p>
        {advice.suggestedKg!==undefined&&nextIndex===0?<button class="secondary-action mt-3" onClick={()=>props.onWeight(advice.suggestedKg!)}>Probar {advice.suggestedKg} kg</button>:null}
      </div>:null}
      {nextIndex>=0?<button class="quick-log" onClick={()=>logRef.current?.scrollIntoView({block:"start",behavior:"smooth"})}>Ir a registrar mi serie <Icon name="arrow" size={17}/></button>:null}
    </div>
    {props.machine?.photo?<figure class="machine-real"><img src={props.machine.photo} alt="Tu máquina del gimnasio"/><figcaption>Tu máquina{props.machine.model?" · "+props.machine.model:""}</figcaption></figure>:null}
    <div class="visual-guide">
      <h3>Así se hace</h3>
      {ex.hasReference!==false?<><div class="movement-pair">{[0,1].map(n=><figure key={n}><img src={import.meta.env.BASE_URL+"ref/"+catalogIdOf(ex)+"-"+n+".webp"} alt={ex.name+" — "+ex.labels[n]} width={640} height={640}/><figcaption>{n===0?"1. Posición inicial":"2. Movimiento"}</figcaption></figure>)}</div><p class="caption">Fotos orientativas; el modelo de tu gimnasio puede variar.</p><details class="animation-toggle"><summary>Ver movimiento animado</summary><MovementStage ex={ex}/></details></>:<p class="caption">Todavía no hay foto de referencia para esta variante. Mirá la explicación y la placa de la máquina.</p>}
      <details class="technique-details"><summary>Cómo ajustar la máquina y hacer el movimiento</summary><div class="setup"><strong>Preparación</strong><p>{ex.setup}</p></div>
      <ol class="cue-list">{ex.cues.map((c,i)=><li key={c}><span>{i+1}</span>{c}</li>)}</ol>
      <p class="avoid"><strong>Evitá:</strong> {ex.error}</p></details>

    </div>
    <div class="log-panel scroll-mt-48" ref={logRef}>
      <h3>{nextIndex<0?"¡Ejercicio completado!":"Serie "+(nextIndex+1)+" de "+ex.sets}</h3>
      {lastUnrated!==undefined?<div class="effort-coach">
        <strong>¿Cómo te resultó la serie {lastUnrated+1}?</strong>
        <p>Esto ayuda a decidir cuándo subir.</p>
        <div><button onClick={()=>props.onRir(lastUnrated,1)}>Muy justa</button><button onClick={()=>props.onRir(lastUnrated,2)}>Podía 2–3 más</button><button onClick={()=>props.onRir(lastUnrated,4)}>Fácil</button></div>
      </div>:null}
      {nextIndex>=0?<><p class="coach-note">Hacé <b>{target} repeticiones</b> con buena técnica. Elegí un peso que te permita hacer 2 o 3 más; si no llegás, anotá las que hiciste.</p>
      <label class="field-label" for="weight">Peso que estás usando</label>
      <div class="stepper"><button aria-label="Bajar peso" onClick={()=>props.onWeight(Math.max(0,kg-ex.inc))}>−</button><div><input id="weight" aria-label="Peso en kg" type="number" min={0} max={1000} step={0.5} value={kg} onChange={e=>props.onWeight(Number(e.currentTarget.value))}/><span>kg</span></div><button aria-label="Subir peso" onClick={()=>props.onWeight(kg+ex.inc)}>+</button></div>
      <p class="caption">{kg===0?"Elegí una carga liviana para empezar.":"Usá el peso real marcado en la máquina."}</p>
      <label class="field-label" for="actual-reps">Repeticiones que hiciste</label>
      <div class="stepper"><button aria-label="Una repetición menos" onClick={()=>setActual(v=>Math.max(1,v-1))}>−</button><div><input id="actual-reps" aria-label="Repeticiones que hiciste" type="number" min={1} max={300} value={actual} onInput={e=>setActual(Math.max(1,Math.min(300,Math.floor(Number(e.currentTarget.value)||1))))}/><span>reps</span></div><button aria-label="Una repetición más" onClick={()=>setActual(v=>Math.min(300,v+1))}>+</button></div>
      <button class="action-main mt-4" onClick={()=>props.onLog(ex,nextIndex,actual)}>Registrar serie <span>✓</span></button></>:props.nextExercise?<button class="action-main mt-4" onClick={()=>props.onNext(props.nextExercise!.id)}>Siguiente ejercicio <span>→</span></button>:<p class="coach-note">Revisá tu sesión o volvé al inicio.</p>}
      {nextIndex>=0&&props.nextExercise?<button class="text-link mt-3" onClick={()=>props.onNext(props.nextExercise!.id)}>Máquina ocupada · dejar para después</button>:null}
      {reps.some(v=>v>0)?<details class="completed-details"><summary>Series registradas ({reps.filter(v=>v>0).length})</summary>{reps.map((v,i)=>v>0?<div class="completed-row" key={i}><div><strong>Serie {i+1}</strong><small>{v} reps · {entry.kg[i]} kg</small><label class="caption">¿Cuántas más podías hacer? <select aria-label={"Repeticiones en reserva serie "+(i+1)} value={entry.rir?.[i]??""} onChange={e=>props.onRir(i,e.currentTarget.value===""?null:Number(e.currentTarget.value))}><option value="">Opcional</option>{[0,1,2,3,4,5].map(n=><option key={n} value={n}>{n===5?"5+":n}</option>)}</select></label></div><button onClick={()=>props.onLog(ex,i,0)}>Deshacer</button></div>:null)}</details>:null}
    </div>
    <History rows={props.history}/>
  </article>;
}


/* ------------------------------------------------------------------ */
/* Datos                                                               */
/* ------------------------------------------------------------------ */

/**
 * Todo vive en el IndexedDB de este navegador: si se borran los datos del sitio
 * o se cambia de teléfono, no hay servidor del que recuperarlo. El export a JSON
 * es la única copia de seguridad.
 */
function DataMenu(props: { state: State; profile: Profile; onReplace: (next: State) => void; onExported: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const days = daysSinceExport(props.state, Date.now());
  const logged = Object.keys(props.state.log).length;
  const stale = logged > 0 && (days === null || days >= 14);

  function onExport() {
    const now = new Date();
    const blob = new Blob([JSON.stringify(toBackup(props.state, now.toISOString()), null, 2)], {
      type: "application/json"
    });
    // toBackup sella lastExport adentro del archivo; markExported hace lo mismo
    // en el estado vivo. Los dos usan este mismo momento.
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rutina-" + props.profile + "-" + new Date().toLocaleDateString("sv-SE") + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    props.onExported();
    setOpen(false);
  }

  async function onImport(input: HTMLInputElement) {
    const picked = input.files?.[0];
    input.value = "";
    if (!picked) return;
    try {
      const next = fromBackup(await picked.text());
      const sets = Object.keys(next.log).length;
      if (!confirm("Importar en " + (props.profile === "personal" ? "Mi perfil" : "Pareja") + " y reemplazar su historial (semana " + next.week + ", " + sets + " ejercicios con series)? Exportá una copia de tu historial antes si querés conservarlo.")) return;
      props.onReplace(next);
      setError(null);
      setOpen(false);
    } catch {
      setError("Ese archivo no es un export de Rutina.");
    }
  }

  return (
    <div class="relative">
      <button
        type="button"
        class="rounded border border-[#dfe0ed] px-2 py-1 font-mono text-[10px] tracking-[0.08em] text-[#6c708a] hover:border-[#5b46ed] hover:text-[#5b46ed]"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        DATOS
        {stale ? <span class="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#d9a441] align-middle" /> : null}
      </button>

      {open ? (
        <>
          <button type="button" class="fixed inset-0 z-30 cursor-default" aria-label="Cerrar" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label="Datos del perfil" class="absolute right-0 z-40 mt-2 w-64 rounded-lg border border-[#dfe0ed] bg-[#ffffff] p-3 shadow-2xl">
            <div class="mb-3 flex items-center justify-between"><b class="text-[13px]">{props.profile === "personal" ? "Mi perfil" : "Pareja"}</b><button type="button" aria-label="Cerrar datos" class="rounded border border-[#dfe0ed] px-2 py-1 text-[#6c708a]" onClick={() => setOpen(false)}>×</button></div>
            <p class={"mb-2.5 text-[11.5px] leading-relaxed " + (stale ? "text-[#d9a441]" : "text-[#6c708a]")}>
              {stale
                ? days === null
                  ? "Todavía no exportaste nunca. Si se borran los datos del sitio, se pierde el historial."
                  : "Hace " + days + " días que no exportás. El historial solo vive en este navegador."
                : "Cada perfil tiene su historial en este navegador. Exportá cada tanto."}
            </p>
            <button
              type="button"
              class="mb-1.5 w-full rounded-md border border-[#dfe0ed] px-2.5 py-2 text-left font-mono text-[11px] tracking-[0.06em] text-[#6c708a] hover:border-[#5b46ed] hover:text-[#5b46ed]"
              onClick={onExport}
            >
              EXPORTAR JSON
            </button>
            <button
              type="button"
              class="w-full rounded-md border border-[#dfe0ed] px-2.5 py-2 text-left font-mono text-[11px] tracking-[0.06em] text-[#6c708a] hover:border-[#5b46ed] hover:text-[#5b46ed]"
              onClick={() => file.current?.click()}
            >
              IMPORTAR JSON
            </button>
            {error ? <p class="mt-2 text-[11.5px] leading-relaxed text-[#d9a441]">{error}</p> : null}
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              class="hidden"
              onChange={(e) => void onImport(e.currentTarget)}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Foto de referencia                                                  */
/* ------------------------------------------------------------------ */

/**
 * El esquema dice cómo se mueve el cuerpo; la foto dice cómo es la máquina.
 * Son referencias existentes del proyecto; no son las máquinas de este
 * gimnasio, así que van cerradas por defecto y solo se descargan si las abrís.
 * El service worker las guarda al vuelo, así que una vez vistas quedan offline.
 */
/* ------------------------------------------------------------------ */
/* Historial                                                           */
/* ------------------------------------------------------------------ */

/**
 * La app venía guardando todas las semanas y no mostraba ninguna: lo único que
 * se veía era la semana en curso. Acá se lee lo que ya estaba guardado.
 */
function History(props: { rows: { week: number; entry: SetEntry }[] }) {
  const [open, setOpen] = useState(false);
  const rows = props.rows.slice(0, 12);

  if (rows.length === 0) return null;

  return (
    <div class="border-b border-[#e0e0ef] px-5 py-4">
      <button
        type="button"
        class="flex w-full items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.16em] text-[#6c708a] hover:text-[#6c708a]"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>
          Historial <span class="text-[#6c708a]">{props.rows.length}</span>{" "}
          {props.rows.length === 1 ? "semana" : "semanas"}
        </span>
        <span class="text-[13px] leading-none">{open ? "−" : "+"}</span>
      </button>

      {open ? (
        <div class="mt-3 flex flex-col gap-1.5">
          {rows.map((row) => {
            const done = row.entry.reps.filter((v) => v > 0);
            // Casi siempre es un solo peso en toda la sesión; solo se listan los
            // distintos cuando de verdad hubo más de uno.
            const loads = [...new Set(row.entry.reps.map((v, i) => (v > 0 ? row.entry.kg[i] : null)).filter((v) => v !== null))];
            return (
              <div
                key={row.week}
                class="grid grid-cols-[64px_1fr_auto] items-baseline gap-2 rounded-lg border border-[#e0e0ef] bg-[#ffffff] px-2.5 py-2"
              >
                <span class="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6c708a]">
                  Sem {row.week}
                </span>
                <span class="font-mono text-[12px] text-[#6c708a]">{done.join(" · ")}</span>
                <span class="font-mono text-[11px] text-[#6c708a]">{loads.join("/")} kg</span>
              </div>
            );
          })}
          {props.rows.length > rows.length ? (
            <p class="mt-1 font-mono text-[10px] tracking-[0.06em] text-[#6c708a]">
              + {props.rows.length - rows.length} semanas más en el export
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
