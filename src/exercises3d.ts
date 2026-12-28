// Los ejercicios del catálogo: el recorrido del cuerpo (pose, puro) y la máquina que lo acompaña (gear).
import * as T from "three";
import { ANKLE, v3, type Pair, type Pose, type Solved, type V3 } from "./body-pose.ts";
import { REST } from "./body-rest.ts";
import { createBody, loadBody } from "./body3d.ts";
import { createStudio, type Studio } from "./gym.ts";
import type { Exercise } from "./program.ts";

type At = Solved["at"];
export type Model3D = {
  /** Giro de cámara en radianes: 0 de frente, positivo hacia la izquierda de la persona. */
  angle: number;
  elev?: number;
  labels: [string, string];
  aria: string;
  pose: (t: number) => Pose;
  gear?: (s: Studio) => ((t: number, at: At) => void) | void;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pair = (x: number, y: number, z: number): Pair<V3> => [v3(-x, y, z), v3(x, y, z)];
const both = <A>(f: (side: number, i: number) => A): Pair<A> => [f(-1, 0), f(1, 1)];
/** Tronco inclinado `a` radianes hacia adelante. */
const lean = (a: number) => ({ up: v3(0, Math.cos(a), Math.sin(a)), fwd: v3(0, -Math.sin(a), Math.cos(a)) });
const trunk = (a: number) => { const l = lean(a); return { torsoUp: l.up, torsoFwd: l.fwd }; };
const IN = pair(-1, 0, 0), OUT = pair(1, 0, 0), THUMBS_UP = pair(0, 1, 0), THUMBS_FWD = pair(0, 0, 1);
const [SX, , SZ] = REST["shoulder.L"];

function shoulders(pelvis: V3, up: V3, fwd: V3): Pair<V3> {
  const dy = REST["shoulder.L"][1] - REST.pelvis[1], dz = SZ - REST.pelvis[2];
  return both((s) => pelvis.clone().addScaledVector(up, dy).addScaledVector(fwd, dz).add(v3(s * SX, 0, 0)));
}
/** Codo fijo: el antebrazo gira y la mano sigue el arco. Direcciones para el lado izquierdo. */
function hinge(S: Pair<V3>, upper: V3, fore: V3) {
  const side = (v: V3, s: number) => v3(v.x * s, v.y, v.z).normalize();
  const elbows = both((s, i) => S[i].clone().addScaledVector(side(upper, s), 25.5));
  return { hands: both((s, i) => elbows[i].clone().addScaledVector(side(fore, s), 37)), elbows: both((s) => side(upper, s).multiplyScalar(25.5).addScaledVector(side(fore, s), -0.01)) };
}

const BALL = v3(...REST["ball.L"]).sub(v3(...REST["ankle.L"]));
/** Pie apoyado en la punta: el talón sube `pitch` radianes y los dedos quedan planos. */
function tiptoe(x: number, floor: number, z: number, pitch: number) {
  const up = v3(0, Math.cos(pitch), Math.sin(pitch)), fwd = v3(0, -Math.sin(pitch), Math.cos(pitch));
  const y = floor + ANKLE + BALL.y;
  return { ankle: v3(x, y, z).addScaledVector(up, -BALL.y).addScaledVector(fwd, -BALL.z), up, fwd, toes: (pitch * 180) / Math.PI };
}
/** Pierna con rodilla fija; `d` va de la rodilla al tobillo. */
const shinFoot = (d: V3) => ({ footFwds: [v3(0, d.z, -d.y), v3(0, d.z, -d.y)] as Pair<V3>, footUps: [d.clone().negate(), d.clone().negate()] as Pair<V3> });

const HIP = 52; // cadera de quien está sentado; el asiento queda en 43
const seated = (a = -0.08): Pick<Pose, "pelvis" | "torsoUp" | "torsoFwd" | "feet" | "knees"> => ({ pelvis: v3(0, HIP, 0), ...trunk(a), feet: pair(17, ANKLE, 41), knees: pair(0.12, 0.2, 1) });
const standing = (z = 0, a = 0): Pick<Pose, "pelvis" | "torsoUp" | "torsoFwd" | "feet" | "knees"> => ({ pelvis: v3(0, 92.8, z), ...trunk(a), feet: pair(14, ANKLE, z + 2), knees: pair(0.1, 0, 1) });

/** Base, asiento y respaldo de una máquina sentada con la torre de placas atrás. */
function chair(s: Studio, { back = 0.08, seat = HIP - 9, tall = 74, stackZ = -52, height = 156 } = {}) {
  s.tube(v3(0, 3, stackZ), v3(0, 3, 34), 7, 6);
  s.tube(v3(-26, 3, 30), v3(26, 3, 30), 7, 6);
  s.tube(v3(0, 4, 4), v3(0, seat - 5, 4), 7);
  s.pad(v3(0, seat - 4, 5), 34, 8, 40);
  const up = v3(0, Math.cos(back), -Math.sin(back)), out = v3(0, Math.sin(back), Math.cos(back));
  const foot = v3(0, HIP, 0).addScaledVector(out, -16.5);
  s.pad(foot.clone().addScaledVector(up, tall / 2 - 3), 32, tall, 8, back);
  s.tube(foot.clone().addScaledVector(up, -8).addScaledVector(out, -7), foot.clone().addScaledVector(up, tall - 12).addScaledVector(out, -7), 6);
  s.tube(v3(0, 4, foot.z - 7), foot.clone().addScaledVector(up, -6).addScaledVector(out, -7), 6);
  return s.stack(0, stackZ, height);
}

/** Columna de polea frente a la persona. */
function tower(s: Studio, z: number, pulleyY: number, reach = 12) {
  const top = pulleyY > 180 ? 208 : Math.max(150, pulleyY + 22), st = s.stack(0, z + 10, top);
  s.tube(v3(0, 3, z + 10), v3(0, 3, z - 30), 7, 6);
  s.tube(v3(-26, 3, z - 30), v3(26, 3, z - 30), 7, 6);
  const wheel = v3(0, pulleyY, z - reach);
  if (pulleyY > 180) s.tube(v3(0, 206, z + 10), v3(0, 206, z - reach - 3), 7, 6);
  else {
    s.tube(v3(0, 4, z), v3(0, top - 2, z), 6);
    s.tube(v3(0, pulleyY + 8, z), v3(0, pulleyY + 8, z - reach), 5);
  }
  s.tube(v3(0, pulleyY, z - reach), v3(0, pulleyY > 180 ? 205 : pulleyY + 8, z - reach), 4.5, 2);
  s.wheel(wheel);
  return { ...st, out: wheel.clone().add(v3(0, pulleyY > 180 ? -5.4 : 0, pulleyY > 180 ? 0 : -5.6)) };
}
const straightBar = (s: Studio, half: number) => {
  const bar = s.rod(v3(-half, 0, 0), v3(half, 0, 0), 1.35, "chrome");
  const ends = both(() => s.handle(15, 1.7));
  return (at: V3, hands: Pair<V3>) => { bar.set(at.clone().add(v3(-half, 0, 0)), at.clone().add(v3(half, 0, 0))); ends.forEach((h, i) => h.set(hands[i], v3(1, 0, 0))); };
};
const midpoint = (at: At) => at["grip.R"].clone().lerp(at["grip.L"], 0.5);
const grips = (at: At): Pair<V3> => [at["grip.R"], at["grip.L"]];

/** Brazos de palanca con pivote arriba y empuñaduras horizontales. */
function pressArms(s: Studio, pivot: V3, axis: "x" | "y") {
  const parts = both((sd) => {
    const p = v3(sd * pivot.x, pivot.y, pivot.z);
    s.joint(p, 4, 9);
    return { p, sd, arm: s.tube(p, p.clone().add(v3(0, -1, 0)), 4.5, 6), link: s.rod(p, p.clone().add(v3(1, 0, 0)), 1.5), grip: s.handle(14, 1.6) };
  });
  return (at: At) => parts.forEach((k, i) => {
    const h = grips(at)[i], end = v3(k.sd * pivot.x, h.y, h.z);
    k.arm.set(k.p, end);
    k.grip.set(h, axis === "x" ? v3(1, 0, 0) : v3(0, 1, 0));
    k.link.set(end, h);
  });
}

function bench(s: Studio, x = 0, z = 0, length = 122) {
  s.pad(v3(x, 40, z), 30, 8, length);
  for (const e of [-1, 1]) {
    s.tube(v3(x, 3, z + e * length * 0.36), v3(x, 37, z + e * length * 0.36), 7);
    s.tube(v3(x - 24, 3, z + e * length * 0.36), v3(x + 24, 3, z + e * length * 0.36), 7, 6);
  }
  s.tube(v3(x, 34, z - length * 0.38), v3(x, 34, z + length * 0.38), 6, 5);
}

// ---------------------------------------------------------------- pecho

const chestPress: Model3D = {
  angle: 0.75, labels: ["Inicio", "Extensión"],
  aria: "Press de pecho en máquina: espalda apoyada, las manos empujan hacia adelante",
  pose(t) {
    const z = mix(22, 60, t), y = 152 - Math.sqrt(64 ** 2 - (z - 34) ** 2);
    return { ...seated(), hands: pair(mix(33, 27, t), y, z), thumbs: IN, elbows: pair(1, -0.45, -0.25) };
  },
  gear(s) {
    const st = chair(s);
    for (const x of [-46, 46]) s.path([v3(x * 0.42, 153, -52), v3(x, 153, -30), v3(x, 152, 34)], 5, 6);
    const arms = pressArms(s, v3(46, 152, 34), "x");
    return (t, at) => { st.lift(t); arms(at); };
  }
};

const INCLINE = 0.62;
const inclinePress: Model3D = {
  angle: 0.8, labels: ["Inicio", "Arriba"],
  aria: "Press inclinado en máquina: respaldo reclinado, las manos empujan hacia arriba y adelante",
  pose(t) {
    const base = seated(-INCLINE), S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd)[1];
    const dir = v3(0, 0.84, 0.54), from = S.clone().add(v3(0, 4, 23));
    const end = S.clone().add(v3(0, 5, 5)).addScaledVector(dir, 58);
    const p = from.lerp(end, t);
    return { ...base, hands: pair(mix(33, 25, t), p.y, p.z), thumbs: IN, elbows: pair(1, -0.7, 0), headPitch: 14 };
  },
  gear(s) {
    const st = chair(s, { back: INCLINE, stackZ: -78 });
    const pivot = v3(46, 128, -56);
    for (const x of [-46, 46]) s.path([v3(x * 0.42, 128, -78), v3(x, 128, -70), v3(x, 128, -56)], 5, 6);
    const arms = pressArms(s, pivot, "x");
    return (t, at) => { st.lift(t); arms(at); };
  }
};

/** Aperturas: el brazo gira casi estirado alrededor del hombro. */
function fly(reverse: boolean): Model3D {
  return {
    angle: reverse ? 2.5 : 0.5, elev: 0.3, labels: reverse ? ["Adelante", "Abierto"] : ["Abierto", "Cerrado"],
    aria: reverse ? "Pec deck inverso: pecho apoyado, los brazos se abren hacia atrás" : "Pec deck: espalda apoyada, los brazos se cierran adelante del pecho",
    pose(t) {
      const base = seated(reverse ? 0.04 : -0.06), S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd);
      const a = reverse ? mix(-0.12, 1.42, t) : mix(1.32, -0.2, t);
      return { ...base, hands: both((s, i) => S[i].clone().add(v3(s * Math.sin(a) * 58, -5, Math.cos(a) * 58))), thumbs: THUMBS_UP, elbows: reverse ? pair(0.8, -0.35, -0.6) : pair(0.6, -0.5, -0.8) };
    },
    gear(s) {
      let st;
      if (reverse) {
        s.tube(v3(0, 3, -26), v3(0, 3, 62), 7, 6);
        s.tube(v3(-26, 3, -22), v3(26, 3, -22), 7, 6);
        s.tube(v3(0, 4, 0), v3(0, 38, 0), 7);
        s.pad(v3(0, 39, -2), 34, 8, 34);
        s.pad(v3(0, 92, 21), 26, 42, 8);
        s.path([v3(0, 92, 26), v3(0, 92, 44), v3(0, 3, 44)], 6);
        st = s.stack(0, 62, 158);
        s.tube(v3(0, 156, 62), v3(0, 156, 2), 8, 6);
      } else {
        st = chair(s, { height: 158 });
        s.tube(v3(0, 156, -52), v3(0, 156, 4), 8, 6);
      }
      const arms = both((sd) => {
        const p = v3(sd * 19, 150, 3);
        s.tube(v3(0, 156, 3), v3(sd * 19, 156, 3), 6);
        s.joint(p, 4.5, 9, v3(0, 1, 0));
        return { p, top: s.tube(p, p.clone().add(v3(1, 0, 0)), 5), drop: s.tube(p, p.clone().add(v3(0, -1, 0)), 4.5), grip: s.handle(16, 1.6), link: s.rod(p, p.clone().add(v3(0, 0, 1)), 1.4) };
      });
      return (t, at) => {
        st.lift(t);
        arms.forEach((k, i) => {
          const h = grips(at)[i], d = v3(h.x - k.p.x, 0, h.z - k.p.z).normalize(), far = h.clone().addScaledVector(d, 6);
          k.top.set(k.p, v3(far.x, 150, far.z));
          k.drop.set(v3(far.x, 152, far.z), v3(far.x, h.y - 7, far.z));
          k.grip.set(h, v3(0, 1, 0));
          k.link.set(v3(h.x, h.y - 7, h.z), v3(far.x, h.y - 7, far.z));
        });
      };
    }
  };
}

function benchPress(barbell: boolean): Model3D {
  return {
    angle: 0.95, elev: 0.42, labels: ["Abajo", "Arriba"],
    aria: barbell ? "Press de banca: acostado, la barra baja al pecho y sube" : "Press con mancuernas: acostado en banco plano, las mancuernas suben sobre el pecho",
    pose(t) {
      const x = barbell ? 37 : mix(40, 22, t);
      return {
        pelvis: v3(0, 56, 22), torsoUp: v3(0, 0.02, -1), torsoFwd: v3(0, 1, 0.02), feet: pair(25, ANKLE, 50), knees: pair(0.35, 1, 0.5),
        footFwds: pair(0.25, 0, 1), hands: pair(x, mix(barbell ? 77 : 78, barbell ? 117 : 121, t), mix(-9, -21, t)), thumbs: IN, elbows: pair(1, -0.7, 0.45)
      };
    },
    gear(s) {
      bench(s, 0, -8);
      if (!barbell) {
        const d = both(() => s.dumbbell());
        return (_, at) => d.forEach((k, i) => k.set(grips(at)[i]));
      }
      for (const x of [-52, 52]) {
        s.tube(v3(x, 0, -40), v3(x, 112, -40), 6);
        s.tube(v3(x, 3, -62), v3(x, 3, -16), 6);
        s.path([v3(x, 100, -40), v3(x, 100, -33), v3(x, 105, -33)], 3, 3, "dark");
      }
      s.tube(v3(-52, 14, -40), v3(52, 14, -40), 6);
      const bar = s.barbell();
      return (_, at) => bar.set(midpoint(at));
    }
  };
}

const PLANK_FOOT = tiptoe(0, 0, -84, 1.45);
/** Cuerpo en línea recta desde la punta de los pies hasta los hombros. */
function straightBody(shoulderY: number) {
  const a = PLANK_FOOT.ankle, angle = Math.asin((shoulderY - a.y) / 131);
  const up = v3(0, Math.sin(angle), Math.cos(angle)), fwd = v3(0, -up.z, up.y);
  return {
    pelvis: a.clone().addScaledVector(up, 85.6), torsoUp: up, torsoFwd: fwd, knees: pair(0, -1, 0.1),
    feet: both((s) => a.clone().add(v3(s * 11, 0, 0))), footFwds: [PLANK_FOOT.fwd, PLANK_FOOT.fwd], footUps: [PLANK_FOOT.up, PLANK_FOOT.up], toes: [70, 70]
  } satisfies Partial<Pose>;
}
const pushUp: Model3D = {
  angle: 1.05, elev: 0.3, labels: ["Arriba", "Abajo"], aria: "Flexiones: el cuerpo recto baja hasta acercar el pecho al piso",
  pose: (t) => ({ ...straightBody(mix(57.5, 21, t)), hands: pair(27, 4.2, 37), hold: "wrist", curl: 0, thumbs: [v3(1, 0.2, 0), v3(-1, 0.2, 0)], fingers: pair(0, 0, 1), elbows: pair(0.75, 0.2, -1), headPitch: -22 }),
  gear: (s) => s.mat(80, 190, -8)
};
const plank: Model3D = {
  angle: 1.05, elev: 0.3, labels: ["Sostener", "Respirar"], aria: "Plancha: antebrazos y puntas de pie apoyados, cuerpo en línea recta",
  pose: (t) => ({ ...straightBody(30.5 + t * 0.6), hands: pair(17, 6, 71), hold: "wrist", curl: 0.9, thumbs: THUMBS_UP, fingers: pair(-0.05, 0.08, 1), elbows: pair(0.15, -1, -0.5), headPitch: -16 }),
  gear: (s) => s.mat(80, 210, -4)
};

// ---------------------------------------------------------------- espalda

const machineRow: Model3D = {
  angle: 2.25, elev: 0.25, labels: ["Extendido", "Atrás"], aria: "Remo en máquina: pecho apoyado, los codos van hacia atrás",
  pose: (t) => ({ ...seated(0.08), hands: pair(mix(23, 28, t), mix(91, 82, t), mix(72, 21, t)), thumbs: THUMBS_UP, elbows: pair(0.35, -0.5, -1) }),
  gear(s) {
    s.tube(v3(0, 3, -22), v3(0, 3, 96), 7, 6);
    s.tube(v3(-26, 3, -20), v3(26, 3, -20), 7, 6);
    s.tube(v3(0, 4, 0), v3(0, 38, 0), 7);
    s.pad(v3(0, 39, -1), 34, 8, 36);
    s.pad(v3(0, 90, 25), 26, 38, 8, -0.08);
    s.path([v3(0, 88, 30), v3(0, 84, 46), v3(0, 3, 46)], 6);
    const st = s.stack(0, 96, 158);
    s.tube(v3(0, 154, 96), v3(0, 154, 58), 7, 6);
    s.tube(v3(-30, 154, 58), v3(30, 154, 58), 6);
    const arms = pressArms(s, v3(30, 150, 58), "y");
    return (t, at) => { st.lift(t); arms(at); };
  }
};

const cableRow: Model3D = {
  angle: 2.1, elev: 0.25, labels: ["Adelante", "Al ombligo"], aria: "Remo sentado en polea baja: la manija llega al ombligo con la espalda firme",
  pose: (t) => ({
    pelvis: v3(0, 46, -4), ...trunk(mix(0.34, -0.08, t)), pelvisUp: lean(mix(0.12, -0.06, t)).up, pelvisFwd: lean(mix(0.12, -0.06, t)).fwd,
    feet: pair(13, 36, 72), footFwds: pair(0.1, 1, 0.12), footUps: pair(0, 0.12, -1), knees: pair(0.12, 1, 0),
    hands: pair(4.5, mix(70, 69, t), mix(70, 19, t)), thumbs: THUMBS_UP, elbows: pair(0.4, -0.6, -1), headPitch: mix(-12, 2, t)
  }),
  gear(s) {
    s.pad(v3(0, 33, -6), 32, 8, 62);
    s.tube(v3(0, 27, -32), v3(0, 27, 100), 7, 6);
    s.tube(v3(0, 3, -30), v3(0, 26, -30), 7);
    s.tube(v3(-24, 3, -30), v3(24, 3, -30), 7, 6);
    for (const x of [-14, 14]) s.plate(v3(x, 38, 81), 17, 32, 3, -0.12);
    s.tube(v3(-20, 30, 84), v3(20, 30, 84), 5);
    s.tube(v3(0, 3, 84), v3(0, 70, 84), 6);
    const st = s.stack(0, 104, 170);
    const w = v3(0, 66, 92);
    s.wheel(w);
    const line = s.cable(w, w.clone().add(v3(0, 0, -1)));
    const h = both(() => s.handle(13, 1.5)), v = both(() => s.rod(w, w.clone().add(v3(0, 1, 0)), 0.9));
    return (t, at) => {
      st.lift(t);
      const knot = midpoint(at).add(v3(0, 0, 17));
      line.set(w.clone().add(v3(0, 5.6, 0)), knot);
      grips(at).forEach((g, i) => { h[i].set(g, v3(0, 1, 0)); v[i].set(g.clone().add(v3(0, -6, 0)), knot); });
    };
  }
};

const pulldown: Model3D = {
  angle: 2.6, elev: 0.16, labels: ["Arriba", "Al pecho"], aria: "Jalón al pecho: la barra ancha baja hasta la parte alta del pecho",
  pose: (t) => ({ ...seated(mix(-0.02, -0.26, t)), hands: pair(40, mix(160, 105, t), mix(8, 12, t)), thumbs: IN, elbows: pair(0.8, -0.8, -0.25), headPitch: mix(-14, 0, t) }),
  gear(s) {
    s.tube(v3(0, 4, 2), v3(0, 38, 2), 7);
    s.pad(v3(0, 39, 1), 34, 8, 36);
    const tw = tower(s, 62, 198, 52);
    const r = s.roller(44, 5.4);
    r.set(v3(0, 66, 27));
    s.path([v3(0, 66, 27), v3(0, 66, 40), v3(0, 3, 40)], 5);
    const bar = straightBar(s, 56), line = s.cable(tw.out, tw.out.clone().add(v3(0, -1, 0)));
    return (t, at) => { tw.lift(t); const m = midpoint(at); bar(m, grips(at)); line.set(tw.out, m); };
  }
};

const pullUp: Model3D = {
  angle: 2.65, elev: 0.08, labels: ["Abajo", "Arriba"], aria: "Dominadas: desde los brazos estirados hasta pasar el mentón sobre la barra",
  pose(t) {
    const y = mix(96, 146, t), z = mix(-1, -9, t);
    return {
      pelvis: v3(0, y, z), ...trunk(mix(0.02, -0.16, t)), hands: pair(38, 210, 3), thumbs: IN, elbows: pair(0.9, -0.5, -0.1), headPitch: mix(-8, -4, t),
      feet: pair(9, y - 66, z - 30), knees: pair(0.05, 0, 1), footFwds: pair(0, -1, 0.1), footUps: pair(0, 0.1, 1)
    };
  },
  gear(s) {
    s.rod(v3(-66, 210, 3), v3(66, 210, 3), 1.6);
    for (const x of [-66, 66]) {
      s.tube(v3(x, 0, 3), v3(x, 214, 3), 7);
      s.tube(v3(x, 3, -38), v3(x, 3, 44), 7, 6);
    }
    s.tube(v3(-66, 14, 3), v3(66, 14, 3), 6);
  }
};

const dumbbellRow: Model3D = {
  angle: 1.15, elev: 0.24, labels: ["Abajo", "Arriba"], aria: "Remo con mancuerna: una mano y una rodilla en el banco, el codo sube hacia la cadera",
  pose: (t) => ({
    pelvis: v3(0, 89, -22), torsoUp: v3(0, 0.12, 1), torsoFwd: v3(0, -1, 0.12), headPitch: -16,
    hands: [v3(-19, 47.5, 27), v3(23, mix(33, 76, t), mix(22, 0, t))], hold: ["wrist", "grip"], curl: [0, 1], thumbs: [v3(1, 0, 0), v3(0, 0, 1)], fingers: [v3(0, 0, 1), v3(0, -1, 0)],
    elbows: [v3(-0.4, 0, -1), v3(0.35, 0.4, -1)],
    feet: [v3(-13, 51.5, -66), v3(17, ANKLE, -26)], footFwds: [v3(0, -0.12, -1), v3(0.1, 0, 1)], footUps: [v3(0, -1, 0.12), v3(0, 1, 0)], knees: [v3(0, -1, 1), v3(0.1, 0, 1)]
  }),
  gear(s) {
    bench(s, -16, -18, 128);
    const d = s.dumbbell();
    return (_, at) => d.set(at["grip.L"], v3(0, 0, 1));
  }
};

const pullover: Model3D = {
  angle: 2.0, elev: 0.14, labels: ["Arriba", "Al muslo"], aria: "Pullover en polea: brazos casi estirados, la barra baja en arco hasta los muslos",
  pose(t) {
    const base = standing(-12, 0.36);
    base.feet = pair(14, ANKLE, -2);
    const S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd), a = mix(0.62, -1.3, t);
    return { ...base, hands: both((s, i) => S[i].clone().setX(s * 21).add(v3(0, Math.sin(a) * 60, Math.cos(a) * 60))), thumbs: IN, elbows: pair(1, -0.1, -0.35), headPitch: -14 };
  },
  gear(s) {
    const tw = tower(s, 88, 198), bar = straightBar(s, 34), line = s.cable(tw.out, tw.out.clone().add(v3(0, -1, 0)));
    return (t, at) => { tw.lift(t); const m = midpoint(at); bar(m, grips(at)); line.set(tw.out, m); };
  }
};

// ---------------------------------------------------------------- hombros

const shoulderPress: Model3D = {
  angle: 0.7, labels: ["Abajo", "Arriba"], aria: "Press de hombros en máquina: las manos suben desde los hombros",
  pose: (t) => ({ ...seated(-0.06), hands: pair(mix(37, 29, t), mix(106, 164, t), mix(12, 5, t)), thumbs: IN, elbows: pair(1, -0.9, 0.25) }),
  gear(s) {
    const st = chair(s);
    const p = both((sd) => { const at = v3(sd * 48, 104, -46); s.tube(v3(sd * 20, 104, -52), v3(sd * 48, 104, -48), 5); s.joint(at, 4, 9); return { at, sd, arm: s.tube(at, at.clone().add(v3(0, 0, 1)), 5), link: s.rod(at, at.clone().add(v3(1, 0, 0)), 1.5), grip: s.handle(14, 1.6) }; });
    return (t, at) => { st.lift(t); p.forEach((k, i) => { const h = grips(at)[i], end = v3(k.sd * 48, h.y, h.z); k.arm.set(k.at, end); k.link.set(end, h); k.grip.set(h, v3(1, 0, 0)); }); };
  }
};

const dumbbellPress: Model3D = {
  angle: 0.6, labels: ["Abajo", "Arriba"], aria: "Press de hombros con mancuernas, sentado con respaldo",
  pose: (t) => ({ ...seated(-0.08), hands: pair(mix(40, 21, t), mix(108, 166, t), mix(8, 2, t)), thumbs: IN, elbows: pair(1, -0.9, 0.2) }),
  gear(s) {
    s.pad(v3(0, 39, 5), 34, 8, 40);
    s.pad(v3(0, 86, -18), 32, 74, 8, 0.08);
    s.tube(v3(0, 3, -46), v3(0, 3, 26), 7, 6);
    s.tube(v3(-24, 3, 24), v3(24, 3, 24), 7, 6);
    s.tube(v3(-24, 3, -46), v3(24, 3, -46), 7, 6);
    s.tube(v3(0, 4, 4), v3(0, 38, 4), 7);
    s.tube(v3(0, 4, -44), v3(0, 78, -25), 6);
    const d = both(() => s.dumbbell());
    return (_, at) => d.forEach((k, i) => k.set(grips(at)[i]));
  }
};

const lateralMachine: Model3D = {
  angle: 0.5, labels: ["Abajo", "Arriba"], aria: "Elevaciones laterales en máquina: los codos suben hasta la altura de los hombros",
  pose(t) {
    const base = seated(-0.04), a = mix(0.28, 1.45, t), S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd);
    return { ...base, ...hinge(S, v3(Math.sin(a), -Math.cos(a), 0.04), v3(0.02, 0.02, 1)), thumbs: both((s) => v3(-s * Math.sin(a), Math.cos(a), 0)) };
  },
  gear(s) {
    const st = chair(s);
    const k = both((sd) => {
      const p = v3(sd * 22, 98, -22);
      s.path([v3(sd * 20, 140, -52), v3(sd * 22, 140, -26), v3(sd * 22, 98, -26)], 5);
      s.joint(p, 4.5, 9, v3(0, 0, 1));
      return { p, arm: s.tube(p, p.clone().add(v3(0, -1, 0)), 5), link: s.tube(p, p.clone().add(v3(0, 0, 1)), 4), cushion: s.roller(17, 4.2), grip: s.handle(12, 1.5) };
    });
    return (t, at) => {
      st.lift(t);
      k.forEach((m, i) => {
        const e = at[i ? "elbow.L" : "elbow.R"], S = at[i ? "shoulder.L" : "shoulder.R"], h = grips(at)[i];
        const out = v3(e.x - S.x, e.y - S.y, 0).normalize(), n = v3(-out.y, out.x, 0).multiplyScalar(i ? -1 : 1);
        const c = e.clone().addScaledVector(out, -2).addScaledVector(n, -8.6).add(v3(0, 0, 7));
        // la almohadilla empuja por fuera del brazo
        if (c.x * (i ? 1 : -1) < Math.abs(e.x) && out.y < -0.5) c.copy(e).addScaledVector(n, 8.6).add(v3(0, 0, 7));
        m.cushion.set(c, v3(0, 0, 1));
        m.arm.set(m.p, v3(c.x, c.y, -22));
        m.link.set(v3(c.x, c.y, -24), c);
        m.grip.set(h, out);
      });
    };
  }
};

const lateralRaise: Model3D = {
  angle: 0.4, elev: 0.12, labels: ["Abajo", "Hombros"], aria: "Vuelos laterales con mancuernas: los brazos suben hasta la altura de los hombros",
  pose(t) {
    const base = standing(0, 0.05), a = mix(0.16, 1.5, t), S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd);
    return { ...base, hands: both((s, i) => S[i].clone().add(v3(s * Math.sin(a) * 60, -Math.cos(a) * 60, 9))), thumbs: THUMBS_FWD, elbows: pair(0.3, 0, -1) };
  },
  gear(s) {
    const d = both(() => s.dumbbell(6));
    return (_, at) => d.forEach((k, i) => k.set(grips(at)[i], v3(0, 0, 1)));
  }
};

const rope = (s: Studio) => {
  const c = both(() => s.rod(v3(0, 0, 0), v3(0, 1, 0), 1.2, "cable")), ends = both(() => s.handle(11, 1.7));
  return (knot: V3, at: At, axis: Pair<V3>) => grips(at).forEach((h, i) => { c[i].set(knot, h); ends[i].set(h, axis[i]); });
};

const facePull: Model3D = {
  angle: 2.45, elev: 0.14, labels: ["Extendido", "A la cara"], aria: "Face pull: la cuerda llega a la cara con los codos altos y abiertos",
  pose(t) {
    const base = standing(-22, -0.05);
    base.feet = [v3(-13, ANKLE, -8), v3(13, ANKLE, -28)];
    base.pelvis.y = 91;
    return { ...base, hands: pair(mix(6, 25, t), mix(143, 153, t), mix(38, 1, t)), thumbs: both((s) => v3(s * 0.1 * t, mix(1, 0.55, t), mix(0, -0.8, t))), elbows: pair(1, mix(-0.2, 0.05, t), -0.45) };
  },
  gear(s) {
    const tw = tower(s, 92, 150), line = s.cable(tw.out, tw.out.clone().add(v3(0, 0, -1))), r = rope(s);
    return (t, at) => {
      tw.lift(t);
      const m = midpoint(at), knot = v3(0, mix(m.y, 150, 0.3), m.z + mix(15, 14, t));
      line.set(tw.out, knot);
      r(knot, at, both((sd) => v3(sd * 0.2 * t, mix(1, 0.55, t), mix(0, -0.8, t))));
    };
  }
};

// ---------------------------------------------------------------- brazos

const preacher: Model3D = {
  angle: 0.95, labels: ["Abajo", "Arriba"], aria: "Curl en banco predicador: los brazos apoyados, las manos suben hacia los hombros",
  pose(t) {
    const base = { ...seated(0.2), pelvis: v3(0, HIP, -14), feet: pair(20, ANKLE, 22) }, S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd), a = mix(-0.42, 1.22, t);
    return { ...base, ...hinge(S, v3(-0.1, -0.72, 0.7), v3(-0.02, Math.sin(a), Math.cos(a))), thumbs: OUT, headPitch: 10 };
  },
  gear(s) {
    s.pad(v3(0, 39, -12), 34, 8, 32);
    s.tube(v3(0, 4, -12), v3(0, 38, -12), 7);
    s.tube(v3(0, 3, -26), v3(0, 3, 52), 7, 6);
    s.tube(v3(-26, 3, -24), v3(26, 3, -24), 7, 6);
    s.tube(v3(-26, 3, 50), v3(26, 3, 50), 7, 6);
    const cushion = s.pad(v3(0, 74, 12), 50, 34, 8);
    cushion.rotation.x = -0.78;
    s.tube(v3(0, 4, 18), v3(0, 70, 15), 7);
    const bar = straightBar(s, 28);
    const arms = both((sd) => { const p = v3(sd * 29, 78, 21); s.joint(p, 4.5, 7); s.path([v3(sd * 29, 78, 21), v3(sd * 29, 52, 24), v3(0, 52, 19)], 4.5); return { p, sd, arm: s.tube(p, p.clone().add(v3(0, 1, 0)), 4) }; });
    return (_, at) => { const m = midpoint(at); bar(m, grips(at)); arms.forEach((k) => k.arm.set(k.p, v3(k.sd * 29, m.y, m.z))); };
  }
};

function curl(base: ReturnType<typeof standing>, from: number, to: number, out = 0.06) {
  const S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd);
  return (t: number) => { const a = mix(from, to, t); return { ...hinge(S, v3(out, -1, mix(0, 0.14, t)), v3(out * 0.6, Math.sin(a), Math.cos(a))), a }; };
}
const dumbbellCurl: Model3D = {
  angle: 0.75, elev: 0.12, labels: ["Abajo", "Arriba"], aria: "Curl con mancuernas: los codos quietos al costado, las manos suben",
  pose(t) { const base = standing(), { a: _, ...arms } = curl(base, -1.22, 0.92, 0.2)(t); return { ...base, ...arms, thumbs: OUT }; },
  gear(s) { const d = both(() => s.dumbbell(6)); return (_, at) => d.forEach((k, i) => k.set(grips(at)[i])); }
};
const hammerCurl: Model3D = {
  angle: 0.95, elev: 0.12, labels: ["Abajo", "Arriba"], aria: "Curl martillo en polea baja: pulgares arriba, los codos quietos",
  pose(t) { const base = standing(-20), { a, ...arms } = curl(base, -1.2, 0.88, -0.1)(t); return { ...base, ...arms, thumbs: [v3(0, Math.cos(a), -Math.sin(a)), v3(0, Math.cos(a), -Math.sin(a))] }; },
  gear(s) {
    const tw = tower(s, 74, 16), line = s.cable(tw.out, tw.out.clone().add(v3(0, 0, -1))), r = rope(s);
    return (t, at) => { tw.lift(t); const m = midpoint(at), knot = m.clone().lerp(tw.out, 0.2); line.set(tw.out, knot); r(knot, at, both(() => v3(0, 1, mix(0.9, -0.9, t)))); };
  }
};
const pushdown: Model3D = {
  angle: 2.0, elev: 0.12, labels: ["Arriba", "Extendido"], aria: "Tríceps en polea: los codos quietos al costado, las manos bajan hasta estirar",
  pose(t) { const base = standing(-14, 0.12), { a: _, ...arms } = curl(base, 0.5, -1.26, 0.02)(t); return { ...base, ...arms, thumbs: IN }; },
  gear(s) {
    const tw = tower(s, 62, 198), bar = straightBar(s, 25), line = s.cable(tw.out, tw.out.clone().add(v3(0, -1, 0)));
    return (t, at) => { tw.lift(t); const m = midpoint(at); bar(m, grips(at)); line.set(tw.out, m); };
  }
};

// ---------------------------------------------------------------- piernas

const HACK = 0.5;
const hackSquat: Model3D = {
  angle: 1.05, elev: 0.16, labels: ["Arriba", "Abajo"], aria: "Sentadilla hack: espalda en el respaldo inclinado, las rodillas siguen la línea de los pies",
  pose(t) {
    const up = v3(0, Math.cos(HACK), -Math.sin(HACK)), fwd = v3(0, Math.sin(HACK), Math.cos(HACK));
    const pelvis = v3(0, 96, 5).addScaledVector(up, -46 * t);
    return {
      pelvis, torsoUp: up, torsoFwd: fwd, headPitch: 14, feet: pair(17, 25, 50), footUps: pair(0, 0.94, -0.34), footFwds: pair(0.2, 0.34, 0.94), knees: pair(0.24, 0.35, 1),
      hands: both((s) => pelvis.clone().addScaledVector(up, 52).addScaledVector(fwd, 27).add(v3(s * 30, 0, 0))), thumbs: IN, elbows: pair(0.7, -1, 0.1)
    };
  },
  gear(s) {
    const up = v3(0, Math.cos(HACK), -Math.sin(HACK)), out = v3(0, Math.sin(HACK), Math.cos(HACK));
    const base = v3(0, 96, 5).addScaledVector(out, -25);
    for (const x of [-25, 25]) {
      s.tube(base.clone().addScaledVector(up, (3 - base.y) / up.y).setX(x), base.clone().addScaledVector(up, 68).setX(x), 5, 6);
      s.tube(v3(x, 0, -56), base.clone().addScaledVector(up, 64).setX(x), 5);
      s.tube(v3(x, 3, -58), v3(x, 3, 56), 6);
    }
    s.tube(v3(-25, 3, -56), v3(25, 3, -56), 6);
    s.plate(v3(0, 16, 54), 62, 3.5, 40, 0.34);
    s.tube(v3(-24, 3, 60), v3(24, 3, 60), 6);
    s.tube(v3(0, 3, 60), v3(0, 20, 60), 6);
    const back = s.pad(v3(0, 0, 0), 36, 78, 8, HACK), carriage = s.tube(v3(-29, 0, 0), v3(29, 0, 0), 6);
    const pads = both(() => s.roller(17, 4.6)), h = both(() => s.handle(11, 1.5)), posts = both(() => s.tube(v3(0, 0, 0), v3(0, 1, 0), 4)), stems = both(() => s.rod(v3(0, 0, 0), v3(0, 1, 0), 1.4));
    return (t, at) => {
      const p = v3(0, 96, 5).addScaledVector(up, -46 * t);
      back.position.copy(p).addScaledVector(up, 24).addScaledVector(out, -16.5);
      carriage.set(p.clone().addScaledVector(up, 50).addScaledVector(out, -22).setX(-29), p.clone().addScaledVector(up, 50).addScaledVector(out, -22).setX(29));
      [-1, 1].forEach((sd, i) => {
        const c = p.clone().addScaledVector(up, 57.5).addScaledVector(out, -2).setX(sd * 17);
        pads[i].set(c, out);
        posts[i].set(c.clone().addScaledVector(out, 11), c.clone().addScaledVector(out, -20));
        h[i].set(grips(at)[i], v3(1, 0, 0));
        stems[i].set(c.clone().addScaledVector(out, 10), grips(at)[i]);
      });
    };
  }
};

const legPress: Model3D = {
  angle: 1.95, elev: 0.18, labels: ["Extendida", "Abajo"], aria: "Prensa inclinada: la espalda y la cadera apoyadas, las rodillas bajan hacia el pecho",
  pose(t) {
    const d = v3(0, 0.71, 0.71), foot = v3(0, 40, -18).addScaledVector(d, mix(83, 53, t)).add(v3(0, 6, -6));
    return {
      pelvis: v3(0, 40, -18), torsoUp: v3(0, 0.74, -0.67), torsoFwd: v3(0, 0.67, 0.74), headPitch: 18, feet: pair(17, foot.y, foot.z),
      footUps: [d.clone().negate(), d.clone().negate()], footFwds: pair(0.15, 0.71, -0.71), knees: pair(0.42, 1, -0.6), hands: pair(28, 36, -4), thumbs: pair(0, 0.55, 0.84), elbows: pair(0.7, -0.3, -0.8)
    };
  },
  gear(s) {
    const d = v3(0, 0.71, 0.71), n = v3(0, 0.71, -0.71), back = v3(0, 0.74, -0.67), out = v3(0, 0.67, 0.74);
    s.pad(v3(0, 40, -18).addScaledVector(back, 26).addScaledVector(out, -16.5), 36, 72, 9, Math.atan2(0.67, 0.74));
    s.pad(v3(0, 27, -6), 36, 8, 30, -0.3).rotation.x = -0.35;
    s.tube(v3(0, 3, -66), v3(0, 3, 96), 7, 6);
    s.tube(v3(0, 4, -56), v3(0, 62, -58), 6);
    s.tube(v3(0, 4, -8), v3(0, 23, -8), 7);
    for (const x of [-37, 37]) {
      s.rod(v3(x, 18, 0), v3(x, 128, 110), 2.2);
      s.tube(v3(x, 3, 100), v3(x, 122, 104), 6);
      s.tube(v3(x, 3, -10), v3(x, 20, 2), 5);
      s.tube(v3(x, 3, -12), v3(x, 3, 104), 6);
    }
    s.tube(v3(-37, 3, 100), v3(37, 3, 100), 6);
    s.tube(v3(-37, 126, 107), v3(37, 126, 107), 6);
    const hand = both((sd) => { const h = s.handle(13, 1.5); s.rod(v3(sd * 28, 39, 0), v3(sd * 14, 26, 0), 1.4); return h; });
    const sled = new T.Group();
    s.scene.add(sled);
    const foot = s.plate(v3(0, 0, 0), 60, 50, 4), cross = s.tube(v3(0, 0, 0), v3(1, 0, 0), 6), horns = s.rod(v3(0, 0, 0), v3(1, 0, 0), 2.3);
    for (const x of [-52, -47, 47, 52]) s.disc(19, 4, sled, x);
    return (_, at) => {
      const a = at["ankle.R"].clone().setX(0), c = a.clone().addScaledVector(d, 9.4).addScaledVector(n, 6);
      foot.position.copy(c);
      foot.rotation.x = -Math.PI / 4;
      const k = c.clone().addScaledVector(d, 9);
      cross.set(k.clone().setX(-40), k.clone().setX(40));
      horns.set(k.clone().setX(-58), k.clone().setX(58));
      sled.position.copy(k);
      hand.forEach((h, i) => h.set(grips(at)[i], v3(0, 0.55, 0.84)));
    };
  }
};

/** Extensión y curl sentado: la rodilla coincide con el eje de la máquina. */
function legLever(extension: boolean): Model3D {
  const H = 62, K = v3(13, H - 1, 42);
  const dir = (t: number) => { const a = extension ? mix(1.72, 0.06, t) : mix(0.12, 1.85, t); return v3(0, -Math.sin(a), Math.cos(a)); };
  return {
    angle: 1.1, elev: 0.18, labels: extension ? ["Abajo", "Arriba"] : ["Extendidas", "Abajo"],
    aria: extension ? "Extensión de piernas: sentado, las piernas suben hasta estirarse" : "Curl femoral sentado: los talones bajan hacia atrás",
    pose(t) {
      const d = dir(t);
      return { ...seated(-0.16), pelvis: v3(0, H, 0), feet: pair(K.x + 1, K.y + d.y * 44, K.z + d.z * 44), ...shinFoot(d), knees: pair(0.04, 1, 0.9), hands: pair(25, H - 9, 6), thumbs: THUMBS_FWD, elbows: pair(0.5, -0.2, -1) };
    },
    gear(s) {
      s.tube(v3(0, 3, -56), v3(0, 3, 42), 7, 6);
      s.tube(v3(-26, 3, 40), v3(26, 3, 40), 7, 6);
      s.tube(v3(0, 4, 10), v3(0, H - 14, 10), 7);
      s.pad(v3(0, H - 13, 12), 38, 8, 46);
      s.pad(v3(0, H + 33, -21), 34, 72, 8, 0.16);
      s.path([v3(0, H - 16, -4), v3(0, H - 16, -24), v3(0, H + 58, -34)], 6);
      const st = s.stack(0, -58, 156);
      const p = v3(25, K.y, K.z);
      s.path([v3(0, H - 19, 26), v3(25, H - 19, 26), v3(25, K.y, K.z)], 5);
      s.joint(p, 5.5, 7);
      const arm = s.tube(p, p.clone().add(v3(0, -1, 0)), 5), r = s.roller(36, 5), h = both((sd) => { s.rod(v3(sd * 25, H - 9, -1), v3(sd * 16, H - 15, -1), 1.3); return s.handle(13, 1.5); });
      if (!extension) {
        s.roller(40, 5).set(v3(0, H + 13, 28));
        s.path([v3(0, H + 13, 28), v3(-25, H + 13, 28), v3(-25, H - 19, 26), v3(0, H - 19, 26)], 4);
      }
      return (t, at) => {
        st.lift(t);
        const d = dir(t), front = v3(0, d.z, -d.y), c = v3(1, K.y, K.z).addScaledVector(d, extension ? 39 : 40).addScaledVector(front, extension ? 9.5 : -10);
        r.set(c);
        arm.set(p, c.clone().setX(25));
        h.forEach((k, i) => k.set(grips(at)[i], v3(0, 0, 1)));
      };
    }
  };
}

const lyingCurl: Model3D = {
  angle: 1.1, elev: 0.28, labels: ["Estiradas", "Arriba"], aria: "Curl femoral acostado boca abajo: los talones suben hacia los glúteos",
  pose(t) {
    const a = mix(0.02, 1.85, t), d = v3(0, Math.sin(a), -Math.cos(a));
    return {
      pelvis: v3(0, 62, 0), torsoUp: v3(0, -0.06, 1), torsoFwd: v3(0, -1, -0.06), headPitch: -24, feet: pair(14, 57 + d.y * 44, -42 + d.z * 44), ...shinFoot(d), knees: pair(0.04, -1, -0.9),
      hands: pair(26, 33, 66), thumbs: IN, elbows: pair(1, -0.1, -0.3)
    };
  },
  gear(s) {
    s.pad(v3(0, 44.5, 24), 36, 8, 60).rotation.x = 0.06;
    s.pad(v3(0, 45, -20), 36, 8, 38).rotation.x = -0.08;
    s.tube(v3(0, 38, -34), v3(0, 37, 50), 7, 6);
    s.tube(v3(0, 3, 40), v3(0, 36, 40), 7);
    s.tube(v3(0, 3, -26), v3(0, 36, -26), 7);
    s.tube(v3(0, 3, -40), v3(0, 3, 84), 7, 6);
    s.tube(v3(-26, 3, -38), v3(26, 3, -38), 7, 6);
    const st = s.stack(0, 100, 130);
    s.rod(v3(-34, 33, 66), v3(34, 33, 66), 1.4);
    s.tube(v3(0, 36, 48), v3(0, 33, 66), 5);
    const h = both(() => s.handle(13, 1.6)), p = v3(26, 57, -42);
    s.path([v3(0, 38, -30), v3(26, 38, -34), v3(26, 57, -42)], 5);
    s.joint(p, 5.5, 7);
    const arm = s.tube(p, p.clone().add(v3(0, 0, -1)), 5), r = s.roller(38, 5);
    return (t, at) => {
      st.lift(t);
      const a = mix(0.02, 1.85, t), d = v3(0, Math.sin(a), -Math.cos(a)), back = v3(0, -d.z, d.y), c = v3(1, 57, -42).addScaledVector(d, 40).addScaledVector(back, 10);
      r.set(c);
      arm.set(p, c.clone().setX(26));
      h.forEach((k, i) => k.set(grips(at)[i], v3(1, 0, 0)));
    };
  }
};

const hipThrust: Model3D = {
  angle: 1.15, elev: 0.2, labels: ["Abajo", "Arriba"], aria: "Hip thrust: la espalda alta apoyada, la cadera sube hasta quedar en línea con el tronco",
  pose(t) {
    const S = v3(0, mix(48, 51, t), -38), a = mix(0.62, 0.02, t), up = v3(0, Math.sin(a), -Math.cos(a)), fwd = v3(0, Math.cos(a), Math.sin(a));
    const pelvis = S.clone().addScaledVector(up, -45);
    return { pelvis, torsoUp: up, torsoFwd: fwd, headPitch: mix(4, 26, t), feet: pair(17, ANKLE, 46), footFwds: pair(0.2, 0, 1), knees: pair(0.2, 1, 0.3), hands: both((s) => pelvis.clone().addScaledVector(fwd, 17).addScaledVector(up, 3).add(v3(s * 34, 0, 0))), thumbs: IN, elbows: pair(1, 0, -0.6) };
  },
  gear(s) {
    s.pad(v3(0, 32, -46), 74, 14, 26);
    for (const x of [-28, 28]) { s.tube(v3(x, 0, -46), v3(x, 26, -46), 6); s.tube(v3(x, 3, -64), v3(x, 3, 60), 6); }
    s.tube(v3(-28, 3, -62), v3(28, 3, -62), 6);
    s.plate(v3(0, 1.2, 50), 70, 2.4, 40);
    const r = s.roller(30, 5.4), axle = s.rod(v3(0, 0, 0), v3(1, 0, 0), 1.6), load = new T.Group();
    s.scene.add(load);
    for (const x of [-60, -55, 55, 60]) s.disc(17, 4, load, x);
    const arms = both((sd) => { const p = v3(sd * 48, 24, -46); s.tube(v3(sd * 28, 24, -46), p, 5); s.joint(p, 4.5, 8); return { p, arm: s.tube(p, p.clone().add(v3(0, 0, 1)), 5) }; });
    const h = both(() => s.handle(14, 1.8));
    return (_, at) => {
      const m = midpoint(at);
      r.set(m);
      axle.set(m.clone().setX(-66), m.clone().setX(66));
      load.position.copy(m);
      arms.forEach((k) => k.arm.set(k.p, m.clone().setX(k.p.x)));
      h.forEach((k, i) => k.set(grips(at)[i], v3(1, 0, 0)));
    };
  }
};

const abductor: Model3D = {
  angle: 0.35, elev: 0.36, labels: ["Juntas", "Abiertas"], aria: "Abductora sentada: las rodillas se abren hacia afuera",
  pose(t) {
    const a = mix(0.06, 0.72, t), base = seated(-0.14), k = both((s) => v3(s * (10.7 + Math.sin(a) * 42), HIP + 1, Math.cos(a) * 42));
    return { ...base, feet: both((s, i) => v3(k[i].x + s * 1.5, 11, k[i].z + 3)), knees: both((s, i) => v3(k[i].x - s * 10.7, 1.5, k[i].z)), footFwds: both((s) => v3(s * Math.sin(a), 0, Math.cos(a))), hands: pair(25, HIP - 7, 2), thumbs: THUMBS_FWD, elbows: pair(0.6, -0.2, -1) };
  },
  gear(s) {
    const st = chair(s, { back: 0.14 });
    const h = both((sd) => { s.rod(v3(sd * 25, HIP - 7, -5), v3(sd * 16, HIP - 13, -5), 1.3); return s.handle(13, 1.5); });
    const k = both((sd) => { const p = v3(sd * 11, 30, 6); s.joint(p, 5, 7, v3(0, 1, 0)); return { p, sd, arm: s.tube(p, p.clone().add(v3(0, 0, 1)), 5), post: s.tube(p, p.clone().add(v3(0, 1, 0)), 4.5), cushion: s.pad(v3(0, 0, 0), 7, 17, 24), peg: s.plate(v3(0, 0, 0), 13, 2.4, 26) }; });
    s.tube(v3(-11, 30, 6), v3(11, 30, 6), 5);
    return (t, at) => {
      st.lift(t);
      const a = mix(0.06, 0.72, t);
      k.forEach((m, i) => {
        const knee = at[i ? "knee.L" : "knee.R"], foot = at[i ? "ankle.L" : "ankle.R"], out = v3(m.sd * Math.cos(a), 0, -Math.sin(a));
        const c = knee.clone().addScaledVector(out, 11).add(v3(-m.sd * Math.sin(a) * 8, 1, -Math.cos(a) * 8)), low = c.clone().addScaledVector(out, 4).setY(30);
        m.cushion.position.copy(c);
        m.cushion.rotation.y = m.sd * a;
        m.arm.set(m.p, low);
        m.post.set(low, c.clone().addScaledVector(out, 4));
        m.peg.position.set(foot.x + m.sd * Math.sin(a) * 6, 2.6, foot.z + Math.cos(a) * 6);
        m.peg.rotation.y = m.sd * a;
        h[i].set(grips(at)[i], v3(0, 0, 1));
      });
    };
  }
};

/** Sentadilla: cadera atrás y abajo, rodillas en la línea de los pies. */
function squat(t: number, depth: number, back: number, tilt: number) {
  const p = lean(mix(0, tilt * 0.75, t));
  return { pelvis: v3(0, mix(92.6, depth, t), mix(0, back, t)), ...trunk(mix(0.04, tilt, t)), pelvisUp: p.up, pelvisFwd: p.fwd, feet: pair(20, ANKLE, 3), footFwds: pair(0.36, 0, 1), knees: pair(0.42, 0.1, 1) };
}
const barbellSquat: Model3D = {
  angle: 0.85, elev: 0.14, labels: ["Arriba", "Abajo"], aria: "Sentadilla con barra: la cadera baja atrás y las rodillas siguen a los pies",
  pose(t) {
    const base = squat(t, 48, -22, 0.68);
    const bar = base.pelvis.clone().addScaledVector(base.torsoUp, 50).addScaledVector(base.torsoFwd, -9.5);
    return { ...base, hands: both((s) => bar.clone().add(v3(s * 42, 0, 0))), thumbs: IN, elbows: pair(0.2, -1, -0.45), headPitch: mix(0, -20, t) };
  },
  gear(s) {
    for (const x of [-56, 56]) {
      s.tube(v3(x, 0, -52), v3(x, 208, -52), 7);
      s.tube(v3(x, 3, -58), v3(x, 3, 36), 7, 6);
      s.tube(v3(x, 62, -52), v3(x, 62, 26), 5, 6);
      s.tube(v3(x, 3, 26), v3(x, 62, 26), 5);
    }
    s.tube(v3(-56, 205, -52), v3(56, 205, -52), 7);
    const bar = s.barbell(182, 21);
    return (_, at) => bar.set(midpoint(at));
  }
};
const gobletSquat: Model3D = {
  angle: 0.7, elev: 0.12, labels: ["Arriba", "Abajo"], aria: "Sentadilla copa: la mancuerna pegada al pecho, el torso alto",
  pose(t) {
    const base = squat(t, 42, -16, 0.4), c = base.pelvis.clone().addScaledVector(base.torsoUp, 37).addScaledVector(base.torsoFwd, 23);
    return { ...base, hands: pair(5.5, c.y + 3, c.z - 1), hold: "wrist", curl: 0.28, thumbs: pair(0.25, 0.25, -1), fingers: pair(0.18, 1, 0.25), elbows: pair(0.35, -1, 0), headPitch: mix(0, -12, t) };
  },
  gear(s) {
    const d = s.dumbbell(8);
    return (_, at) => d.set(at["wrist.R"].clone().lerp(at["wrist.L"], 0.5).add(v3(0, 1, 6)), v3(0, 1, 0));
  }
};

const lunge: Model3D = {
  angle: 1.05, elev: 0.14, labels: ["Arriba", "Abajo"], aria: "Estocada con mancuernas: la rodilla de atrás baja cerca del piso, la de adelante sobre el pie",
  pose(t) {
    const back = tiptoe(11, 0, -34, mix(0.62, 1.12, t)), y = mix(85, 56, t);
    return {
      pelvis: v3(0, y, mix(0, -3, t)), ...trunk(0.06), hands: pair(25, y - 11, mix(3, 0, t)), thumbs: THUMBS_FWD, elbows: pair(0.3, 0, -1),
      feet: [v3(-11, ANKLE, 34), back.ankle], footFwds: [v3(0, 0, 1), back.fwd], footUps: [v3(0, 1, 0), back.up], toes: [0, back.toes], knees: [v3(-0.05, 0, 1), v3(0.05, -0.5, 1)]
    };
  },
  gear: lateralRaise.gear
};

const romanian: Model3D = {
  angle: 2.2, elev: 0.12, labels: ["Arriba", "Abajo"], aria: "Peso muerto rumano: la cadera va hacia atrás con la espalda recta y la barra cerca de las piernas",
  pose(t) {
    const base = { ...standing(), ...trunk(mix(0.02, 1.16, t)), pelvis: v3(0, mix(92, 86, t), mix(0, -25, t)), feet: pair(12, ANKLE, 2) };
    const S = shoulders(base.pelvis, base.torsoUp, base.torsoFwd)[1];
    return { ...base, hands: pair(27, S.y - 58, mix(13, 13, t)), thumbs: IN, elbows: pair(0.5, 0, -1), headPitch: mix(0, -26, t) };
  },
  gear(s) { const bar = s.barbell(176, 21); return (_, at) => bar.set(midpoint(at)); }
};

const standingCalf: Model3D = {
  angle: 2.35, elev: 0.1, labels: ["Abajo", "En puntas"], aria: "Gemelos de pie: el talón baja y después sube hasta quedar en puntas",
  pose(t) {
    const f = both((s) => tiptoe(s * 11, 14, 14, mix(-0.3, 0.72, t))), y = f[1].ankle.y + 85.4;
    return { pelvis: v3(0, y, f[1].ankle.z + 1), ...trunk(0), feet: [f[0].ankle, f[1].ankle], footUps: [f[0].up, f[1].up], footFwds: [f[0].fwd, f[1].fwd], toes: [Math.max(0, f[0].toes), Math.max(0, f[1].toes)], knees: pair(0, 0, 1), hands: pair(27, y + 36, 38), thumbs: IN, elbows: pair(0.7, -1, 0.1) };
  },
  gear(s) {
    s.plate(v3(0, 7, 22), 56, 14, 24);
    const st = s.stack(0, 74, 196);
    s.tube(v3(0, 3, 74), v3(0, 3, -8), 7, 6);
    s.tube(v3(-28, 3, -8), v3(28, 3, -8), 7, 6);
    const p = v3(0, 160, 58);
    s.tube(v3(-20, 160, 66), v3(20, 160, 66), 6);
    const k = both((sd) => { s.joint(v3(sd * 17, 160, 60), 4, 8); return { sd, arm: s.tube(p, p.clone().add(v3(0, 0, 1)), 5), cushion: s.pad(v3(0, 0, 0), 12, 8, 26), grip: s.handle(12, 1.5), post: s.rod(p, p.clone().add(v3(0, 1, 0)), 1.4) }; });
    return (t, at) => {
      st.lift(t);
      k.forEach((m, i) => {
        const c = at[i ? "shoulder.L" : "shoulder.R"].clone().setX(m.sd * 16).add(v3(0, 13, 2)), h = grips(at)[i];
        m.cushion.position.copy(c);
        m.arm.set(v3(m.sd * 17, 160, 60), c.clone().add(v3(m.sd, 6, 8)));
        m.grip.set(h, v3(1, 0, 0));
        m.post.set(h, c.clone().add(v3(m.sd * 4, 3, 10)));
      });
    };
  }
};
const seatedCalf: Model3D = {
  angle: 1.15, elev: 0.16, labels: ["Abajo", "En puntas"], aria: "Gemelos sentado: la almohadilla sobre los muslos, los talones suben",
  pose(t) {
    const f = both((s) => tiptoe(s * 13, 12, 50, mix(-0.3, 0.62, t)));
    return { ...seated(0.02), feet: [f[0].ankle, f[1].ankle], footUps: [f[0].up, f[1].up], footFwds: [f[0].fwd, f[1].fwd], toes: [Math.max(0, f[0].toes), Math.max(0, f[1].toes)], knees: pair(0.05, 1, 0.8), hands: pair(12, f[1].ankle.y + 58, 33), thumbs: IN, elbows: pair(0.8, -0.8, -0.2), headPitch: 8 };
  },
  gear(s) {
    s.pad(v3(0, 39, -2), 36, 8, 34);
    s.tube(v3(0, 4, -2), v3(0, 38, -2), 7);
    s.tube(v3(0, 3, -22), v3(0, 3, 84), 7, 6);
    s.tube(v3(-26, 3, -20), v3(26, 3, -20), 7, 6);
    s.tube(v3(-26, 3, 82), v3(26, 3, 82), 7, 6);
    s.plate(v3(0, 6, 58), 48, 12, 22);
    s.tube(v3(0, 3, 80), v3(0, 50, 80), 6);
    const p = v3(0, 50, 80), load = new T.Group();
    s.joint(p, 5, 9);
    s.scene.add(load);
    for (const x of [-9, 9]) s.disc(16, 4, load, x);
    const arm = s.tube(p, p.clone().add(v3(0, 1, 0)), 6), cushion = s.pad(v3(0, 0, 0), 48, 9, 15), post = s.tube(p, p.clone().add(v3(0, 1, 0)), 5), bar = straightBar(s, 21);
    return (_, at) => {
      const m = at["knee.R"].clone().lerp(at["knee.L"], 0.5).add(v3(0, 12.5, -7)), h = midpoint(at);
      cushion.position.copy(m);
      const over = m.clone().add(v3(0, 6, 6));
      arm.set(p, over);
      load.position.copy(p).lerp(over, 0.42).add(v3(0, 4, 0));
      bar(h, grips(at));
      post.set(over, h);
    };
  }
};

const crunch: Model3D = {
  angle: 0.95, elev: 0.16, labels: ["Erguido", "Flexionado"], aria: "Crunch en máquina: el tronco se enrolla llevando las costillas hacia la cadera",
  pose(t) {
    const pel = lean(mix(-0.1, 0, t)), c = trunk(mix(-0.1, 0.86, t)), base = seated();
    // el pecho se mueve sobre el arco de la columna, no como un bloque
    const S = base.pelvis.clone().addScaledVector(lean(mix(-0.1, 0.5, t)).up, 45);
    return { ...base, ...c, pelvisUp: pel.up, pelvisFwd: pel.fwd, headPitch: mix(0, 14, t), hands: both((s) => S.clone().addScaledVector(c.torsoUp, 1).addScaledVector(c.torsoFwd, 31).add(v3(s * 24, 0, 0))), thumbs: IN, elbows: both((s) => c.torsoUp.clone().negate().add(v3(s * 0.5, 0, 0))) };
  },
  gear(s) {
    const st = chair(s);
    const p = v3(33, 74, -8);
    const k = both((sd) => { const q = v3(sd * p.x, p.y, p.z); s.path([v3(sd * 20, 74, -52), v3(sd * p.x, 74, -30), q], 5); s.joint(q, 5, 7); return { q, arm: s.tube(q, q.clone().add(v3(0, 1, 0)), 5), grip: s.handle(12, 1.6) }; });
    const cross = s.rod(v3(0, 0, 0), v3(1, 0, 0), 1.7), cushion = s.roller(26, 5);
    return (t, at) => {
      st.lift(t);
      const m = midpoint(at);
      cross.set(m.clone().setX(-p.x), m.clone().setX(p.x));
      cushion.set(m.clone().addScaledVector(trunk(mix(-0.1, 0.86, t)).torsoUp, -1));
      k.forEach((a, i) => { a.arm.set(a.q, m.clone().setX(a.q.x)); a.grip.set(grips(at)[i], v3(1, 0, 0)); });
    };
  }
};

export const MODELS_3D: Record<string, Model3D> = {
  "press-pecho-maquina": chestPress, "press-inclinado": inclinePress, "pec-deck": fly(false), "press-banca": benchPress(true), "press-mancuernas": benchPress(false), flexiones: pushUp,
  "remo-maquina": machineRow, "remo-polea": cableRow, jalon: pulldown, pullover, dominadas: pullUp, "remo-mancuerna": dumbbellRow,
  "press-hombro-maquina": shoulderPress, "press-militar-mancuernas": dumbbellPress, "laterales-maquina": lateralMachine, "laterales-mancuernas": lateralRaise, "face-pull": facePull, "pec-deck-inverso": fly(true),
  "curl-predicador": preacher, "curl-mancuernas": dumbbellCurl, "martillo-polea": hammerCurl, "triceps-polea": pushdown,
  "hack-squat": hackSquat, prensa: legPress, "extension-cuadriceps": legLever(true), "femoral-sentado": legLever(false), isquios: lyingCurl, "hip-thrust": hipThrust, abductora: abductor,
  "sentadilla-barra": barbellSquat, "sentadilla-copa": gobletSquat, estocadas: lunge, "peso-muerto-rumano": romanian, gemelos: standingCalf, "gemelo-sentado": seatedCalf,
  "crunch-maquina": crunch, plancha: plank
};
export const hasModel3D = (id: string) => Object.hasOwn(MODELS_3D, id);

/** Monta la escena. Devuelve `draw(t, angle)`; hay que llamar a `dispose` al desmontar. */
export async function mountExercise3D(canvas: HTMLCanvasElement, ex: Pick<Exercise, "primary" | "secondary">, id: string, alive = () => true) {
  const def = MODELS_3D[id];
  const assets = await loadBody();
  if (!alive()) return null;
  const s = createStudio(canvas);
  const body = createBody(assets, ex.primary, ex.secondary);
  s.scene.add(body.mesh);
  const gear = def.gear?.(s);
  const update = (t: number) => { const p = body.pose(def.pose(t)); gear?.(t, p.at); return p; };
  const extra: V3[] = [];
  for (const t of [0, 0.5, 1]) for (const [k, p] of Object.entries(update(t).at)) {
    const r = k === "crown" ? 3 : 8;
    extra.push(p.clone().addScalar(r), p.clone().addScalar(-r));
  }
  s.measure(extra);
  let size = 0;
  return {
    draw(t: number, angle: number) {
      const px = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2.5));
      if (px && px !== size) s.renderer.setSize((size = px), px, false);
      update(t);
      s.aim(angle, def.elev ?? 0.2);
      s.renderer.render(s.scene, s.camera);
    },
    dispose() { body.dispose(); s.dispose(); }
  };
}
