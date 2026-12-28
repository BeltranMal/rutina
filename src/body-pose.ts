// Cinemática del cuerpo: de "dónde están las manos, los pies y el tronco" a la rotación de cada hueso.
// Puro (solo matemática de three), así los tests revisan la anatomía sin abrir un navegador.
import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { JOINTS, REST } from "./body-rest.ts";

export type V3 = Vector3;
export const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
export type Pair<T> = [right: T, left: T];
const DEG = Math.PI / 180;
const SIDES = ["R", "L"] as const;
const rest = (name: string) => new Vector3(...REST[name]);

/** Altura del tobillo con la planta apoyada en y = 0. */
export const ANKLE = REST["ankle.L"][1];

type Hold = "grip" | "wrist";
export type Pose = {
  pelvis: V3;
  torsoUp: V3;
  torsoFwd: V3;
  /** Orientación de la pelvis cuando la columna se flexiona; si falta, sigue al tronco. */
  pelvisUp?: V3;
  pelvisFwd?: V3;
  /** Grados; positivo mira hacia abajo. */
  headPitch?: number;
  /** Centro del agarre (o la muñeca, con hold: "wrist"). Orden: derecha, izquierda. */
  hands: Pair<V3>;
  hold?: Hold | Pair<Hold>;
  /** Hacia dónde apunta el pulgar a lo largo del agarre. Sin esto la mano sigue al antebrazo. */
  thumbs?: Pair<V3>;
  /** Hacia dónde van los nudillos; si falta, la muñeca queda recta. */
  fingers?: Pair<V3>;
  /** 0 mano abierta, 1 puño cerrado sobre la barra. */
  curl?: number | Pair<number>;
  elbows: Pair<V3>;
  /** Grados extra de elevación del hombro. */
  shrug?: number;
  feet: Pair<V3>;
  knees: Pair<V3>;
  footFwds?: Pair<V3>;
  footUps?: Pair<V3>;
  /** Grados que se doblan los dedos del pie hacia el empeine. */
  toes?: Pair<number>;
};

export type Solved = {
  rot: Record<string, Quaternion>;
  from: Record<string, V3>;
  to: Record<string, V3>;
  /** Puntos útiles para colocar el equipo. */
  at: Record<string, V3>;
  /** Medidas para validar la pose. */
  check: Record<"R" | "L", { reach: number; legReach: number; elbow: number; knee: number; kneeVsFoot: number; ankle: number; wrist: number; twist: number }>;
};

const perp = (v: V3, axis: V3) => v.clone().addScaledVector(axis, -v.dot(axis));

/** Rotación con y a lo largo del hueso y x sobre la bisagra. */
function frame(axis: V3, hinge: V3) {
  const y = axis.clone().normalize();
  const x = perp(hinge, y).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
const between = (a1: V3, h1: V3, a0: V3, h0: V3) => frame(a1, h1).multiply(frame(a0, h0).invert());
const spin = (axis: V3, angle: number) => new Quaternion().setFromAxisAngle(axis.clone().normalize(), angle);
const mix = (a: Quaternion, b: Quaternion, t: number) => a.clone().slerp(b, t);

export function basis(up: V3, fwd: V3) {
  const y = up.clone().normalize();
  const z = perp(fwd, y).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z));
}

/** Dos huesos: devuelve la articulación del medio, la punta alcanzable y el eje de la bisagra. */
function twoBone(root: V3, goal: V3, l1: number, l2: number, pole: V3) {
  const d = goal.clone().sub(root);
  const raw = d.length();
  const dir = d.divideScalar(raw || 1);
  const len = Math.min(l1 + l2 - 0.02, Math.max(Math.abs(l1 - l2) + 1, raw));
  const out = perp(pole, dir).normalize();
  const along = (len * len + l1 * l1 - l2 * l2) / (2 * len);
  const mid = root.clone().addScaledVector(dir, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  return { mid, end: root.clone().addScaledVector(dir, len), hinge: out.clone().cross(dir).normalize(), miss: Math.abs(raw - len) };
}

function handRest(s: "R" | "L") {
  const wrist = rest(`wrist.${s}`);
  const f = rest(`f31.${s}`).sub(wrist).normalize();
  const t = perp(rest(`f21.${s}`).sub(rest(`f51.${s}`)), f).normalize();
  const palm = perp(perp(rest(`f34.${s}`).sub(rest(`f31.${s}`)), f), t).normalize();
  const grip = rest(`f31.${s}`).sub(wrist).addScaledVector(f, 1.2).addScaledVector(palm, 2.5);
  return { f, t, palm, grip };
}
const HAND = { R: handRest("R"), L: handRest("L") };
/** Flexión de cada falange, en grados, con el puño cerrado sobre una barra. */
const SHUT = [50, 74, 52];
/** El pulgar rodea la barra: dirección de cada falange en el marco de la mano (nudillos, pulgar, palma). */
function thumb(s: "R" | "L") {
  const { f, t, palm } = HAND[s];
  const dir = (a: number, b: number, c: number) => f.clone().multiplyScalar(a).addScaledVector(t, b).addScaledVector(palm, c).normalize();
  const bone = (k: number) => rest(`f1${k + 1}.${s}`).sub(rest(`f1${k}.${s}`)).normalize();
  return { rest: [bone(1), bone(2), bone(3)], shut: [dir(0.45, 0.35, 0.85), dir(0.8, -0.1, 0.55), dir(0.75, -0.5, -0.1)] };
}
const THUMB = { R: thumb("R"), L: thumb("L") };

export function solve(p: Pose): Solved {
  const rot: Solved["rot"] = {}, from: Solved["from"] = {}, to: Solved["to"] = {}, at: Solved["at"] = {};
  const check = {} as Solved["check"];
  const put = (j: string, q: Quaternion, pivot: V3, pos: V3) => { rot[j] = q; from[j] = pivot; to[j] = pos; };
  const via = (j: string, name: string) => rest(name).sub(from[j]).applyQuaternion(rot[j]).add(to[j]);

  const qc = basis(p.torsoUp, p.torsoFwd);
  const qp = p.pelvisUp ? basis(p.pelvisUp, p.pelvisFwd ?? p.torsoFwd) : qc.clone();
  put("pelvis", qp, rest("pelvis"), p.pelvis.clone());
  put("lumbar", mix(qp, qc, 0.34), rest("lumbar"), via("pelvis", "lumbar"));
  put("thorax", mix(qp, qc, 0.72), rest("thorax"), via("lumbar", "thorax"));
  put("chest", qc, rest("chest"), via("thorax", "chest"));
  const qh = qc.clone().multiply(spin(v3(1, 0, 0), (p.headPitch ?? 0) * DEG));
  put("neck", mix(qc, qh, 0.45), rest("neck"), via("chest", "neck"));
  put("head", qh, rest("head"), via("neck", "head"));
  at.crown = via("head", "crown");
  at.chest = to.chest;

  SIDES.forEach((s, i) => {
    const sign = s === "L" ? 1 : -1;
    const hold = Array.isArray(p.hold) ? p.hold[i] : p.hold ?? "grip";
    const close = Array.isArray(p.curl) ? p.curl[i] : p.curl ?? 1;
    // --- hombro: la clavícula acompaña al brazo que sube o va adelante
    const S0 = rest(`shoulder.${s}`), E0 = rest(`elbow.${s}`), W0 = rest(`wrist.${s}`);
    const reach = p.hands[i].clone().sub(via("chest", `shoulder.${s}`)).normalize().applyQuaternion(qc.clone().invert());
    const lift = Math.max(0, reach.y + 0.25) / 1.25;
    const raise = (lift * lift * 24 + (p.shrug ?? 0)) * DEG * sign;
    const protract = -(Math.max(0, reach.z) * 7 * (1 - lift) - Math.max(0, -reach.z) * 6) * DEG * sign;
    const qk = qc.clone().multiply(spin(v3(0, 0, 1), raise)).multiply(spin(v3(0, 1, 0), protract));
    put(`clavicle.${s}`, qk, rest(`clavicle.${s}`), via("chest", `clavicle.${s}`));
    const shoulder = via(`clavicle.${s}`, `shoulder.${s}`);

    // --- brazo
    const a0 = E0.clone().sub(S0), b0 = W0.clone().sub(E0), h0 = a0.clone().cross(b0).normalize();
    const { f: f0, t: t0, grip } = HAND[s];
    let wrist = p.hands[i].clone();
    let arm = twoBone(shoulder, wrist, a0.length(), b0.length(), p.elbows[i]);
    let qf = new Quaternion(), qw = new Quaternion();
    for (let k = 0; k < 14; k++) {
      const fore = arm.end.clone().sub(arm.mid);
      qf = between(fore, arm.hinge, b0, h0);
      qw = p.thumbs ? frame(perp(p.fingers?.[i] ?? fore, p.thumbs[i].clone().normalize()), p.thumbs[i]).multiply(frame(f0, t0).invert())
        : p.fingers ? new Quaternion().setFromUnitVectors(f0.clone().applyQuaternion(qf), p.fingers[i].clone().normalize()).multiply(qf) : qf.clone();
      if (hold === "grip") {
        const next = p.hands[i].clone().sub(grip.clone().applyQuaternion(qw));
        wrist = k < 3 ? next : wrist.lerp(next, 0.6);
      }
      arm = twoBone(shoulder, wrist, a0.length(), b0.length(), p.elbows[i]);
    }
    const upper = arm.mid.clone().sub(shoulder);
    const fore = arm.end.clone().sub(arm.mid);
    const qu = between(upper, arm.hinge, a0, h0);
    const swing = new Quaternion().setFromUnitVectors(a0.clone().applyQuaternion(qk).normalize(), upper.clone().normalize()).multiply(qk);
    put(`deltoid.${s}`, mix(qk, mix(swing, qu, 0.25), 0.3 + 0.2 * MathUtils.smoothstep(upper.y / upper.length(), -0.6, 0.3)), S0, shoulder);
    put(`upper.${s}`, mix(swing, qu, 0.55), S0, shoulder);
    put(`upperTwist.${s}`, qu, S0, shoulder);

    // --- antebrazo: el giro de la mano se reparte a lo largo
    const axis = b0.clone().normalize();
    const rel = qf.clone().invert().multiply(qw);
    let twist = 2 * Math.atan2(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z, rel.w);
    if (twist > Math.PI) twist -= 2 * Math.PI;
    if (twist < -Math.PI) twist += 2 * Math.PI;
    put(`fore.${s}`, qf.clone().multiply(spin(axis, twist * 0.12)), E0, arm.mid);
    put(`foreTwist.${s}`, qf.clone().multiply(spin(axis, twist * 0.62)), E0, arm.mid);
    put(`hand.${s}`, qw, W0, arm.end);

    // --- dedos
    const { palm } = HAND[s];
    const bend = f0.clone().cross(palm).normalize();
    for (let f = 1; f <= 5; f++) {
      let q = qw.clone(), prev = `hand.${s}`;
      for (let k = 1; k <= 3; k++) {
        const name = `f${f}${k}.${s}`;
        const pos = via(prev, name);
        if (f > 1) q = q.multiply(spin(bend, (SHUT[k - 1] * close - 4) * DEG));
        else q = new Quaternion().setFromUnitVectors(THUMB[s].rest[k - 1], THUMB[s].shut[k - 1].clone().lerp(THUMB[s].rest[k - 1], 1 - close).normalize()).premultiply(qw);
        put(name, q.clone(), rest(name), pos);
        prev = name;
      }
    }

    // --- pierna
    const H0 = rest(`hip.${s}`), K0 = rest(`knee.${s}`), A0 = rest(`ankle.${s}`);
    const c0 = K0.clone().sub(H0), d0 = A0.clone().sub(K0), side = v3(1, 0, 0);
    const hip = via("pelvis", `hip.${s}`);
    const leg = twoBone(hip, p.feet[i], c0.length(), d0.length(), p.knees[i]);
    const thigh = leg.mid.clone().sub(hip), shin = leg.end.clone().sub(leg.mid);
    const qt = between(thigh, leg.hinge, c0, side), qs = between(shin, leg.hinge, d0, side);
    const legSwing = new Quaternion().setFromUnitVectors(c0.clone().applyQuaternion(qp).normalize(), thigh.clone().normalize()).multiply(qp);
    put(`thigh.${s}`, mix(legSwing, qt, 0.5), H0, hip);
    put(`thighTwist.${s}`, qt, H0, hip);
    const up = p.footUps?.[i] ?? v3(0, 1, 0), fwd = p.footFwds?.[i] ?? v3(0, 0, 1);
    const qo = basis(up, fwd);
    put(`shin.${s}`, qs, K0, leg.mid);
    put(`shinTwist.${s}`, mix(qs, qo, 0.12), K0, leg.mid);
    // que la punta de la canilla no se separe del pie
    to[`shinTwist.${s}`] = leg.end.clone().sub(d0.clone().applyQuaternion(rot[`shinTwist.${s}`]));
    put(`foot.${s}`, qo, A0, leg.end);
    put(`toes.${s}`, qo.clone().multiply(spin(v3(1, 0, 0), -(p.toes?.[i] ?? 0) * DEG)), rest(`ball.${s}`), via(`foot.${s}`, `ball.${s}`));

    Object.assign(at, {
      [`shoulder.${s}`]: shoulder, [`elbow.${s}`]: arm.mid, [`wrist.${s}`]: arm.end,
      [`grip.${s}`]: arm.end.clone().add(grip.clone().applyQuaternion(qw)),
      [`hip.${s}`]: hip, [`knee.${s}`]: leg.mid, [`ankle.${s}`]: leg.end, [`ball.${s}`]: to[`toes.${s}`]
    });
    const sideways = perp(leg.hinge.clone().cross(shin).normalize().negate(), v3(0, 0, 0));
    const footFwd = perp(fwd.clone().normalize(), shin.clone().normalize());
    check[s] = {
      reach: hold === "wrist" ? arm.miss : at[`grip.${s}`].distanceTo(p.hands[i]),
      legReach: leg.miss,
      elbow: upper.angleTo(fore) / DEG,
      knee: thigh.angleTo(shin) / DEG,
      kneeVsFoot: footFwd.length() > 0.25 ? sideways.angleTo(footFwd) / DEG : 0,
      ankle: 90 - shin.clone().negate().angleTo(fwd) / DEG,
      wrist: f0.clone().applyQuaternion(qw).angleTo(fore) / DEG,
      twist: twist / DEG
    };
  });
  return { rot, from, to, at, check };
}

const m = new Matrix4(), one = v3(1, 1, 1);
/** Matrices de deformación en el orden de JOINTS. */
export function deform(s: Solved, set: (index: number, matrix: Matrix4) => void) {
  JOINTS.forEach((j, i) => {
    m.compose(s.to[j], s.rot[j], one);
    const f = s.from[j];
    m.multiply(new Matrix4().makeTranslation(-f.x, -f.y, -f.z));
    set(i, m);
  });
}
