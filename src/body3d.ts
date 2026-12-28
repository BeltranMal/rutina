// Malla del cuerpo (MakeHuman, CC0) y su pintura: gris anatómico con los músculos que trabajan en rojo.
import * as T from "three";
import { deform, solve, type Pose, type Solved } from "./body-pose.ts";
import { JOINTS, MUSCLES } from "./body-rest.ts";

type Assets = { geometry: T.BufferGeometry; relief: ImageData; muscles: ImageData };
let assets: Promise<Assets> | null = null;
const url = (name: string) => `${import.meta.env.BASE_URL}model/${name}`;

async function pixels(name: string) {
  const res = await fetch(url(name));
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const src = URL.createObjectURL(await res.blob());
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  } finally {
    URL.revokeObjectURL(src);
  }
}

async function mesh() {
  const res = await fetch(url("body.bin"));
  if (!res.ok) throw new Error(`body.bin: ${res.status}`);
  const buf = await res.arrayBuffer();
  const [nv, ni] = new Uint32Array(buf, 0, 2);
  const [x, y, z, w, h, d] = new Float32Array(buf, 8, 6);
  let o = 32;
  const take = <A>(C: new (b: ArrayBuffer, o: number, n: number) => A, n: number, bytes: number) => { const a = new C(buf, o, n); o += n * bytes; return a; };
  const q = take(Uint16Array, nv * 3, 2), uv = take(Uint16Array, nv * 2, 2), index = take(Uint16Array, ni, 2);
  const n = take(Int8Array, nv * 3, 1), joints = take(Uint8Array, nv * 4, 1), weights = take(Uint8Array, nv * 4, 1);
  const p = new Float32Array(nv * 3);
  for (let i = 0; i < p.length; i += 3) {
    p[i] = x + (q[i] / 65535) * w;
    p[i + 1] = y + (q[i + 1] / 65535) * h;
    p[i + 2] = z + (q[i + 2] / 65535) * d;
  }
  const tex = new Float32Array(nv * 2);
  for (let i = 0; i < tex.length; i += 2) { tex[i] = uv[i] / 65535; tex[i + 1] = 1 - uv[i + 1] / 65535; }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(p, 3));
  g.setAttribute("uv", new T.BufferAttribute(tex, 2));
  g.setAttribute("normal", new T.BufferAttribute(Float32Array.from(n, (v) => v / 127), 3));
  g.setAttribute("skinIndex", new T.BufferAttribute(joints, 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(weights, 4, true));
  g.setIndex(new T.BufferAttribute(index, 1));
  return g;
}

/** Se baja una sola vez; si falla, el próximo intento vuelve a pedirlo. */
export function loadBody() {
  assets ??= Promise.all([mesh(), pixels("relief.webp"), pixels("muscles.png")])
    .then(([geometry, relief, muscles]) => ({ geometry, relief, muscles }))
    .catch((e) => { assets = null; throw e; });
  return assets;
}

type RGB = [number, number, number];
const FLESH: RGB = [214, 208, 202], MAIN: RGB = [222, 44, 30], HELP: RGB = [226, 138, 120];
const SHORTS: RGB = [44, 48, 56], HAIR: RGB = [62, 54, 50], EYE: RGB = [236, 234, 230], BROW: RGB = [128, 116, 108];

function paint({ relief, muscles }: Assets, primary: string[], secondary: string[]) {
  const n = relief.width * relief.height;
  const color = new Uint8Array(n * 4), bump = new Uint8Array(n);
  const tone = MUSCLES.map((m) => (m && primary.includes(m) ? MAIN : m && secondary.includes(m) ? HELP : FLESH));
  // una tabla por color y relieve evita hacer la cuenta en cada texel
  const ramps = new Map<RGB, Uint8Array>();
  const ramp = (c: RGB, low: number) => {
    let r = ramps.get(c);
    if (!r) {
      r = new Uint8Array(768);
      for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) r[i * 3 + k] = Math.min(255, c[k] * (low + (1.06 - low) * Math.min(1, i / 224)));
      ramps.set(c, r);
    }
    return r;
  };
  const glute = primary.includes("gluteo") ? ([132, 34, 30] as RGB) : secondary.includes("gluteo") ? ([92, 52, 52] as RGB) : SHORTS;
  for (let i = 0; i < n; i++) {
    const h = relief.data[i * 4], m = muscles.data[i * 4] >> 3, layer = muscles.data[i * 4 + 1] >> 3;
    const r = layer === 30 ? ramp(m === 12 ? glute : SHORTS, 0.55) : layer === 31 ? ramp(HAIR, 0.35) : layer === 29 ? ramp(BROW, 0.6) : layer === 28 ? ramp(EYE, 0.05) : ramp(tone[m] ?? FLESH, 0.3);
    color[i * 4] = r[h * 3];
    color[i * 4 + 1] = r[h * 3 + 1];
    color[i * 4 + 2] = r[h * 3 + 2];
    color[i * 4 + 3] = 255;
    bump[i] = h;
  }
  // suaviza el escalón donde se tocan dos colores (músculo, short, pelo)
  const w = relief.width, src = muscles.data;
  for (let i = 0; i < n - w - 1; i++) {
    const a = i * 4, b = a + 4, c = a + w * 4;
    if (src[a] === src[b] && src[a + 1] === src[b + 1] && src[a] === src[c] && src[a + 1] === src[c + 1]) continue;
    for (let k = 0; k < 3; k++) color[a + k] = color[b + k] = color[c + k] = (color[a + k] + color[b + k] + color[c + k] + color[c + 4 + k]) >> 2;
  }
  const finish = (t: T.DataTexture) => {
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  const map = finish(new T.DataTexture(color, relief.width, relief.height));
  map.colorSpace = T.SRGBColorSpace;
  return { map, bumpMap: finish(new T.DataTexture(bump, relief.width, relief.height, T.RedFormat)) };
}

export function createBody(a: Assets, primary: string[], secondary: string[]) {
  const { map, bumpMap } = paint(a, primary, secondary);
  const material = new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 2.2, roughness: 0.52, metalness: 0 });
  const bones = JOINTS.map(() => {
    const b = new T.Bone();
    b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
    return b;
  });
  const skin = new T.SkinnedMesh(a.geometry, material);
  skin.bind(new T.Skeleton(bones, bones.map(() => new T.Matrix4())), new T.Matrix4());
  skin.frustumCulled = false;
  skin.castShadow = skin.receiveShadow = true;
  return {
    mesh: skin,
    pose(p: Pose): Solved {
      const s = solve(p);
      deform(s, (i, m) => bones[i].matrixWorld.copy(m));
      return s;
    },
    dispose() {
      map.dispose();
      bumpMap.dispose();
      material.dispose();
      skin.skeleton.dispose();
    }
  };
}
