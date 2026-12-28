// Estudio 3D: luces, cámara que encuadra sola y las piezas con las que se arman las máquinas.
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { v3, type V3 } from "./body-pose.ts";

const UP = v3(0, 1, 0), RIGHT = v3(1, 0, 0);

function grain(size: number, draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number]) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(...repeat);
  return t;
}

export function createStudio(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(22, 1, 20, 2400);

  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.5;

  // la luz principal acompaña a la cámara: el músculo que trabaja nunca queda en sombra
  const key = new T.DirectionalLight(0xfffaf3, 2.3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 50, far: 800 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.8;
  key.shadow.radius = 5;
  const rim = new T.DirectionalLight(0xdfeaff, 1.1);
  scene.add(key, key.target, rim, rim.target);

  const knurl = grain(64, (g) => {
    g.fillStyle = "#888"; g.fillRect(0, 0, 64, 64); g.strokeStyle = "#333"; g.lineWidth = 3;
    for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
  }, [3, 14]);
  const leather = grain(128, (g) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1500; i++) { g.fillStyle = i % 2 ? "#6c6c6c" : "#949494"; g.beginPath(); g.arc((i * 61.8) % 128, (i * 37.7) % 128, 1.4, 0, 7); g.fill(); }
  }, [2, 3]);

  const std = (color: number, metalness: number, roughness: number, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const mats = {
    frame: std(0x8d969c, 0.35, 0.42), // caño pintado
    dark: std(0x3a4248, 0.35, 0.5),
    chrome: std(0xd4d9dc, 0.95, 0.2),
    pad: std(0x1d2024, 0, 0.62, { bumpMap: leather, bumpScale: 0.5 }),
    rubber: std(0x17191b, 0, 0.82),
    grip: std(0x1b1d1f, 0, 0.8, { bumpMap: knurl, bumpScale: 0.8 }),
    iron: std(0x2a2e32, 0.4, 0.5),
    plate: std(0x4c5358, 0.6, 0.42),
    cable: std(0x202327, 0.2, 0.5),
    pin: std(0xf7b500, 0.1, 0.45)
  };
  type Mat = keyof typeof mats;

  const add = (geo: T.BufferGeometry, mat: Mat, parent: T.Object3D = scene) => {
    const m = new T.Mesh(geo, mats[mat]);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const span = (o: T.Object3D, a: V3, b: V3) => {
    const d = b.clone().sub(a);
    o.position.lerpVectors(a, b, 0.5);
    o.scale.y = Math.max(0.01, d.length());
    const y = d.normalize();
    // orientación estable: los caños cuadrados no giran sobre sí mismos
    const x = Math.abs(y.x) > 0.95 ? v3(0, 0, 1) : RIGHT.clone().addScaledVector(y, -y.x).normalize();
    o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  };

  /** Caño estructural entre dos puntos; se puede mover después. */
  function tube(a: V3, b: V3, w = 6, d = w, mat: Mat = "frame") {
    // bisel solo en el perfil, para que estirarlo no lo deforme
    const s = new T.Shape();
    const r = Math.min(w, d) * 0.22, x = w / 2, y = d / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    const m = add(new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.5).rotateX(-Math.PI / 2), mat);
    span(m, a, b);
    return { mesh: m, set: (p1: V3, p2: V3) => span(m, p1, p2) };
  }
  const path = (points: V3[], w?: number, d?: number, mat?: Mat) => points.slice(1).map((p, i) => tube(points[i], p, w, d, mat));

  /** Barra redonda entre dos puntos. */
  function rod(a: V3, b: V3, r = 1.4, mat: Mat = "chrome") {
    const m = add(new T.CylinderGeometry(r, r, 1, 20), mat);
    span(m, a, b);
    return { mesh: m, set: (p1: V3, p2: V3) => span(m, p1, p2) };
  }
  const lay = (o: T.Object3D, at: V3, axis: V3) => { o.position.copy(at); o.quaternion.setFromUnitVectors(UP, axis.clone().normalize()); };

  /** Almohadón tapizado; `tilt` inclina hacia atrás. */
  function pad(at: V3, w: number, h: number, d: number, tilt = 0, parent: T.Object3D = scene) {
    const g = new RoundedBoxGeometry(w, h, d, 6, Math.min(w, h, d) * 0.38);
    const p = g.attributes.position;
    const thin = Math.min(w, h, d) === d ? 2 : 1;
    for (let i = 0; i < p.count; i++) {
      const u = 1 - (2 * p.getX(i) / w) ** 2, q = thin === 2 ? 1 - (2 * p.getY(i) / h) ** 2 : 1 - (2 * p.getZ(i) / d) ** 2;
      const puff = 1 + 0.16 * Math.max(0, u) * Math.max(0, q);
      if (thin === 2) p.setZ(i, p.getZ(i) * puff); else p.setY(i, p.getY(i) * puff);
    }
    g.computeVertexNormals();
    const m = add(g, "pad", parent);
    m.position.copy(at);
    m.rotation.x = -tilt;
    return m;
  }

  /** Rodillo acolchado. */
  function roller(length: number, r = 5.2) {
    const g = new T.Group();
    scene.add(g);
    add(new T.CapsuleGeometry(r, length - 2 * r * 0.6, 8, 28), "pad", g).scale.y = 1;
    add(new T.CylinderGeometry(1.4, 1.4, length + r + 3, 14), "chrome", g);
    return { group: g, set: (at: V3, axis = RIGHT) => lay(g, at, axis) };
  }

  /** Empuñadura de goma centrada en la mano. */
  function handle(length = 14, r = 1.5) {
    const g = new T.Group();
    scene.add(g);
    add(new T.CylinderGeometry(r, r, length, 20), "grip", g);
    for (const s of [-1, 1]) add(new T.CylinderGeometry(r * 1.2, r * 1.2, 0.8, 20), "chrome", g).position.y = (s * length) / 2;
    return { group: g, set: (at: V3, axis: V3) => lay(g, at, axis) };
  }

  /** Eje de giro. */
  function joint(at: V3, r = 4, width = 8, axis = RIGHT) {
    const m = add(new T.CylinderGeometry(r, r, width, 28), "dark");
    lay(m, at, axis);
    const c = add(new T.CylinderGeometry(r * 0.45, r * 0.45, width + 1, 20), "chrome");
    lay(c, at, axis);
    return m;
  }

  function wheel(at: V3, r = 6) {
    const g = new T.Group();
    scene.add(g);
    const prof = [[1, -1.2], [r, -1.4], [r, -0.8], [r - 1.1, 0], [r, 0.8], [r, 1.4], [1, 1.2]].map(([x, y]) => new T.Vector2(x, y));
    add(new T.LatheGeometry(prof, 32), "rubber", g);
    add(new T.CylinderGeometry(1.4, 1.4, 5, 16), "chrome", g);
    lay(g, at, RIGHT);
    return g;
  }

  function cable(...start: V3[]) {
    const parts = start.slice(1).map((p, i) => rod(start[i], p, 0.45, "cable"));
    return { set: (...pts: V3[]) => parts.forEach((c, i) => c.set(pts[i], pts[i + 1])) };
  }

  /** Torre de placas con guías, selector y cobertura. `lift(t)` sube las seleccionadas. */
  function stack(x: number, z: number, height = 150, plates = 15) {
    const w = 30, d = 13, step = 4.1, picked = 6, y0 = 9;
    for (const s of [-1, 1]) {
      tube(v3(x + s * 20, 0, z), v3(x + s * 20, height, z), 5, 7);
      rod(v3(x + s * 9, 5, z), v3(x + s * 9, height - 3, z), 1);
    }
    tube(v3(x - 22, height, z), v3(x + 22, height, z), 5, 8);
    tube(v3(x - 24, 3, z), v3(x + 24, 3, z), 6, 9);
    const moving = new T.Group();
    scene.add(moving);
    for (let i = 0; i < plates; i++) {
      const m = add(new RoundedBoxGeometry(w, step - 0.5, d, 2, 0.5), "iron", i >= plates - picked ? moving : scene);
      m.position.set(x, y0 + i * step, z);
    }
    const pin = add(new T.SphereGeometry(1.5, 16, 12), "pin", moving);
    pin.position.set(x, y0 + (plates - picked) * step, z + d / 2 + 1.5);
    const top = y0 + plates * step;
    const line = cable(v3(x, top, z), v3(x, height, z));
    return { top: v3(x, height, z), lift(t: number) { moving.position.y = t * 26; line.set(v3(x, top + t * 26, z), v3(x, height, z)); } };
  }

  /** Disco con aro y buje, sobre el eje x. */
  function disc(r: number, w: number, parent: T.Object3D, x: number) {
    const prof = [[0, -0.32], [r * 0.3, -0.5], [r * 0.34, -0.3], [r * 0.78, -0.3], [r * 0.84, -0.5], [r * 0.97, -0.5], [r, -0.34], [r, 0.34], [r * 0.97, 0.5], [r * 0.84, 0.5], [r * 0.78, 0.3], [r * 0.34, 0.3], [r * 0.3, 0.5], [0, 0.32]];
    const m = add(new T.LatheGeometry(prof.map(([a, b]) => new T.Vector2(a, b * w)), 48), "iron", parent);
    m.rotation.z = Math.PI / 2;
    m.position.x = x;
    return m;
  }

  function barbell(length = 172, r = 20) {
    const g = new T.Group();
    scene.add(g);
    const shaft = add(new T.CylinderGeometry(1.35, 1.35, length - 44, 20), "chrome", g);
    shaft.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      const sleeve = add(new T.CylinderGeometry(2.4, 2.4, 24, 24), "chrome", g);
      sleeve.rotation.z = Math.PI / 2;
      sleeve.position.x = s * (length / 2 - 12);
      const stop = add(new T.CylinderGeometry(3.6, 3.6, 2, 24), "chrome", g);
      stop.rotation.z = Math.PI / 2;
      stop.position.x = s * (length / 2 - 25);
      disc(r, 4.4, g, s * (length / 2 - 21));
      disc(r * 0.72, 3.4, g, s * (length / 2 - 16.5));
    }
    return { group: g, set: (at: V3) => { g.position.copy(at); } };
  }

  function dumbbell(r = 7) {
    const g = new T.Group();
    scene.add(g);
    add(new T.CylinderGeometry(1.5, 1.5, 15, 18), "chrome", g).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      const h = add(new T.CylinderGeometry(r, r, 8.5, 6), "rubber", g);
      h.rotation.z = Math.PI / 2;
      h.position.x = s * 10.5;
      for (const e of [-1, 1]) {
        const c = add(new T.CylinderGeometry(r * 0.9, r * 0.62, 1.2, 6), "rubber", g);
        c.rotation.z = (-e * Math.PI) / 2;
        c.position.x = s * 10.5 + e * 4.8;
        if (e > 0) c.rotation.z = Math.PI / 2;
      }
    }
    return { group: g, set: (at: V3, axis = RIGHT) => { g.position.copy(at); g.quaternion.setFromUnitVectors(RIGHT, axis.clone().normalize()); } };
  }

  /** Chapa antideslizante. */
  function plate(at: V3, w: number, h: number, d: number, tilt = 0) {
    const m = add(new RoundedBoxGeometry(w, h, d, 3, Math.min(h, d) * 0.3), "plate");
    m.position.copy(at);
    m.rotation.x = -tilt;
    return m;
  }

  // piso: solo recibe la sombra
  const floor = new T.Mesh(new T.PlaneGeometry(900, 900), new T.ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  /** Colchoneta. */
  function mat(w: number, d: number, z = 0) {
    const m = add(new RoundedBoxGeometry(w, 1.6, d, 3, 0.7), "dark");
    m.position.set(0, -0.8, z);
    m.castShadow = false;
    floor.position.y = -1.6;
  }

  // --- encuadre
  const cloud: V3[] = [];
  const center = v3(0, 0, 0);
  function measure(extra: V3[]) {
    const box = new T.Box3(), b = new T.Box3();
    scene.updateMatrixWorld();
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh) || o instanceof T.SkinnedMesh || o === floor) return;
      b.setFromObject(o);
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) cloud.push(v3(x, y, z));
    });
    cloud.push(...extra);
    box.setFromPoints(cloud).getCenter(center);
  }
  const q = v3(0, 0, 0);
  function aim(angle: number, elevation: number) {
    const el = elevation, back = v3(Math.sin(angle) * Math.cos(el), Math.sin(el), Math.cos(angle) * Math.cos(el));
    const right = v3(Math.cos(angle), 0, -Math.sin(angle)), up = back.clone().cross(right);
    const k = Math.tan((camera.fov * Math.PI) / 360) * 0.93;
    // distancia mínima que deja todo adentro, y corrimiento para centrarlo en pantalla
    let dist = 0, ox = 0, oy = 0;
    for (let pass = 0; pass < 3; pass++) {
      let l = Infinity, r = -Infinity, lo = Infinity, hi = -Infinity;
      dist = 0;
      for (const p of cloud) {
        q.copy(p).sub(center);
        const x = q.dot(right) - ox, y = q.dot(up) - oy, z = q.dot(back);
        dist = Math.max(dist, z + Math.max(Math.abs(x), Math.abs(y)) / k);
      }
      for (const p of cloud) {
        q.copy(p).sub(center);
        const w = dist - q.dot(back), x = (q.dot(right) - ox) / w, y = (q.dot(up) - oy) / w;
        l = Math.min(l, x); r = Math.max(r, x); lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      ox += ((l + r) / 2) * dist;
      oy += ((lo + hi) / 2) * dist;
    }
    const look = center.clone().addScaledVector(right, ox).addScaledVector(up, oy);
    camera.position.copy(look).addScaledVector(back, dist);
    camera.lookAt(look);
    key.target.position.copy(center);
    key.position.copy(center).addScaledVector(back, 210).addScaledVector(right, -130).add(v3(0, 260, 0));
    rim.target.position.copy(center);
    rim.position.copy(center).addScaledVector(back, -200).addScaledVector(right, 170).add(v3(0, 130, 0));
  }

  function dispose() {
    scene.traverse((o) => { if (o instanceof T.Mesh && !(o instanceof T.SkinnedMesh)) o.geometry.dispose(); });
    Object.values(mats).forEach((m) => m.dispose());
    (floor.material as T.Material).dispose();
    knurl.dispose();
    leather.dispose();
    env.dispose();
    key.dispose();
    renderer.dispose();
  }

  return { scene, renderer, camera, tube, path, rod, pad, roller, handle, joint, wheel, cable, stack, disc, barbell, dumbbell, plate, mat, measure, aim, dispose };
}
export type Studio = ReturnType<typeof createStudio>;
