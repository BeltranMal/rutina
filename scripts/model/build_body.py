"""Genera el cuerpo de la app a partir de los datos CC0 de MakeHuman.

  uv run --with numpy --with scipy --with pillow python scripts/model/build_body.py <carpeta data de MPFB>

Escribe public/model/body.bin (malla y pesos), public/model/relief.webp (relieve y fibras),
public/model/muscles.png (qué músculo es cada punto) y src/body-rest.ts (articulaciones en reposo).
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

from mh import Human
from muscles import GROUPS, HEADS

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/model"
SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 2048  # 1024 alcanza para probar

h = Human(Path(sys.argv[1]))
for race in ("caucasian", "african", "asian"):
    h.shape(f"macrodetails/{race}-male-young", 1 / 3)
h.shape("macrodetails/universal-male-young-maxmuscle-averageweight", 0.62)
h.shape("macrodetails/universal-male-young-maxmuscle-minweight", 0.38)
h.shape("macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions", 0.8)

# --- centímetros, piso en y = 0
body_faces = [i for g in ("body", "helper-l-eye", "helper-r-eye") for i in h.groups[g]]
used = sorted({i for f in body_faces for i in h.faces[f]})
floor = h.v[used, 1].min()
h.v = (h.v - [0, floor, 0]) * 10
bones, weights = h.bones()
eye = {i for g in ("helper-l-eye", "helper-r-eye") for f in h.groups[g] for i in h.faces[f]}

# --- esqueleto simplificado
FINGERS = [f"f{f}{s}" for f in range(1, 6) for s in range(1, 4)]
SIDE = ["clavicle", "deltoid", "upper", "upperTwist", "fore", "foreTwist", "hand", *FINGERS, "thigh", "thighTwist", "shin", "shinTwist", "foot", "toes"]
JOINTS = ["pelvis", "lumbar", "thorax", "chest", "neck", "head"] + [f"{j}.{s}" for s in "RL" for j in SIDE]


def target(name: str) -> str:
    base, _, side = name.partition(".")
    fixed = {"root": "pelvis", "spine05": "lumbar", "spine04": "lumbar", "spine03": "thorax", "spine02": "thorax", "spine01": "chest",
             "neck01": "neck", "neck02": "neck", "neck03": "neck"}
    if base in fixed:
        return fixed[base]
    if base == "pelvis":
        return "pelvis"
    if base == "breast":
        return "chest"
    sided = {"clavicle": "clavicle", "shoulder01": "deltoid", "upperarm01": "upper", "upperarm02": "upperTwist", "lowerarm01": "fore",
             "lowerarm02": "foreTwist", "wrist": "hand", "upperleg01": "thigh", "upperleg02": "thighTwist", "lowerleg01": "shin", "lowerleg02": "shinTwist", "foot": "foot"}
    if base in sided:
        return f"{sided[base]}.{side}"
    if base.startswith("metacarpal"):
        return f"hand.{side}"
    if base.startswith("finger"):
        return f"f{base[6]}{base[8]}.{side}"
    if base.startswith("toe"):
        return f"toes.{side}"
    return "head"


W = np.zeros((len(h.v), len(JOINTS)))
for name, pairs in weights.items():
    j = JOINTS.index(target(name))
    for i, w in pairs:
        W[int(i), j] += w
W[list(eye)] = 0
W[list(eye), JOINTS.index("head")] = 1

# --- mitad exacta de los datos por simetría: las articulaciones derechas son el espejo de las izquierdas
P = {}
head = lambda b: bones[b]["head"]
for s, k in ((1, "L"), (-1, "R")):
    m = np.array([s, 1, 1])
    P[f"shoulder.{k}"] = head("upperarm01.L") * m
    P[f"clavicle.{k}"] = head("clavicle.L") * m
    P[f"elbow.{k}"] = head("lowerarm01.L") * m
    P[f"wrist.{k}"] = head("wrist.L") * m
    P[f"hip.{k}"] = head("upperleg01.L") * m
    P[f"knee.{k}"] = head("lowerleg01.L") * m
    P[f"ankle.{k}"] = head("foot.L") * m
    P[f"ball.{k}"] = head("toe1-1.L") * m
    P[f"toe.{k}"] = bones["toe1-1.L"]["tail"] * m
    for f in range(1, 6):
        for q in range(1, 4):
            P[f"f{f}{q}.{k}"] = head(f"finger{f}-{q}.L") * m
        P[f"f{f}4.{k}"] = bones[f"finger{f}-3.L"]["tail"] * m
P["pelvis"] = (P["hip.L"] + P["hip.R"]) / 2
P["lumbar"], P["thorax"], P["chest"] = head("spine05"), head("spine03"), head("spine01")
P["neck"], P["head"], P["crown"] = head("neck01"), head("head"), bones["head"]["tail"]

# --- triángulos con vértices separados por costura de UV
corner, order, tris = {}, [], []
for f in body_faces:
    ids = []
    for vi, ti in zip(h.faces[f], h.fuv[f]):
        ids.append(corner.setdefault((vi, ti), len(corner)))
        if len(order) < len(corner):
            order.append((vi, ti))
    tris += [[ids[0], ids[k], ids[k + 1]] for k in range(1, len(ids) - 1)]
tris = np.array(tris)
vi = np.array([o[0] for o in order])
uv = h.uv[[o[1] for o in order]]


def normals(v):
    n = np.zeros_like(v)
    t = vi[tris]
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


N = normals(h.v)
print(len(order), "vértices", len(tris), "triángulos")

# --- por texel: posición y normal en reposo
pos = np.zeros((SIZE, SIZE, 3), np.float32)
nor = np.zeros((SIZE, SIZE, 3), np.float32)
hit = np.zeros((SIZE, SIZE), bool)
skin = np.zeros((SIZE, SIZE), bool)
is_eye = np.array([v in eye for v in vi])
px = np.stack([uv[:, 0] * SIZE - 0.5, (1 - uv[:, 1]) * SIZE - 0.5], 1)
for t in tris:
    a, b, c = px[t]
    lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0)
    hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int), SIZE - 1)
    x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
    det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(det) < 1e-9:
        continue
    l0 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det
    l1 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det
    l2 = 1 - l0 - l1
    ok = (l0 > -0.02) & (l1 > -0.02) & (l2 > -0.02)
    if not ok.any():
        continue
    yy, xx = y[ok], x[ok]
    L = np.stack([l0[ok], l1[ok], l2[ok]], 1)
    pos[yy, xx] = L @ h.v[vi[t]]
    nor[yy, xx] = L @ N[vi[t]]
    hit[yy, xx] = True
    skin[yy, xx] = not is_eye[t[0]]

ys, xs = np.nonzero(skin)
X = pos[ys, xs].copy()
Nx = nor[ys, xs].copy()
side = np.where(X[:, 0] < 0, -1.0, 1.0)
X[:, 0] *= side
Nx[:, 0] *= side  # todo se calcula sobre el lado izquierdo

# --- superficie de referencia para proyectar los parches musculares
base = np.array(sorted({v for v in vi if v not in eye}))
left = base[h.v[base, 0] > -0.5]
K = 5.0  # cuánto pesa la normal: evita que el frente de un miembro tome el dorso
surf = cKDTree(h.v[left])


def bezier(points, n):
    p = np.array(points, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    s = np.linspace(0, d[-1], n)
    q = np.stack([np.interp(s, d, p[:, k]) for k in range(3)], 1)
    return gaussian_filter(q, (n / 14, 0), mode="nearest") if len(p) > 2 else q


D = np.full((len(HEADS), len(X)), 99.0, np.float32)
F = np.zeros((len(HEADS), len(X)), np.float32)
for k, m in enumerate(HEADS):
    ns, nu = 60, 30
    A, B = bezier(m["a"], ns), bezier(m["b"], ns)
    u = np.linspace(0, 1, nu)
    grid = (A[:, None] * (1 - u)[None, :, None] + B[:, None] * u[None, :, None]).reshape(-1, 3)
    _, near = surf.query(grid, k=6)
    pts = h.v[left][near].mean(1)
    nrm = N[left][near].mean(1)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
    # proyectar sobre el plano tangente conserva la separación entre fibras
    grid = grid - ((grid - pts) * nrm).sum(1, keepdims=True) * nrm
    tree = cKDTree(np.c_[grid, nrm * K])
    d, idx = tree.query(np.c_[X, Nx * K], k=4, distance_upper_bound=9)
    bad = ~np.isfinite(d)
    d = np.where(bad, 99, d)
    idx = np.where(bad, 0, idx)
    w = 1 / (d + 0.15) ** 2
    F[k] = (w * np.tile(u, ns)[idx]).sum(1) / w.sum(1) * m.get("fibers", 9)
    D[k] = d[:, 0] - m.get("grow", 0)

first = D.argmin(0)
rows = np.arange(len(X))
d1 = D[first, rows]
D[first, rows] = 99
d2 = D.min(0)
CAP = 2.6
inside = d1 < CAP
edge = np.minimum((d2 - d1) * 0.5, CAP - d1).clip(0)  # distancia al borde de cada cabeza
belly = np.where(inside, 1 - np.exp(-edge / 0.6), 0.62)
soft = np.clip((d1 - CAP) / 1.5, 0, 1)
belly = np.where(inside, belly, 0.35 + 0.45 * soft)
fib = F[first, rows]
rng = np.random.default_rng(3)
noise = gaussian_filter(rng.standard_normal((SIZE, SIZE)), 6)[ys, xs]
noise /= noise.std()
stri = 0.5 + 0.5 * np.sin(2 * np.pi * fib + 0.25 * noise)
fine = 0.5 + 0.5 * np.sin(2 * np.pi * fib * 3.1 + 0.45 * noise)
amount = np.array([m.get("stri", 1.0) for m in HEADS])[first]
fiber = np.where(inside, ((stri - 0.5) * 0.13 + (fine - 0.5) * 0.09) * amount * np.clip(edge / 0.8, 0, 1), 0)

# abdomen: línea alba e intersecciones tendinosas
abs_head = np.array([m["name"] == "recto" for m in HEADS])[first] & inside
for y0 in (121.0, 114.5, 108.0):
    belly = np.where(abs_head, np.minimum(belly, 1 - 0.85 * np.exp(-(((X[:, 1] - y0 - 0.12 * X[:, 0]) / 0.75) ** 2))), belly)
belly = np.where(abs_head, np.minimum(belly, 1 - 0.8 * np.exp(-((X[:, 0] / 0.7) ** 2))), belly)

group = np.array([GROUPS.index(m["group"]) if m["group"] else 0 for m in HEADS])[first]
group = np.where(inside, group, 0)

# --- ropa y pelo: valores altos del mapa
SHORTS, HAIR, BROW = 30, 31, 29
thigh_axis = X[:, 1]
waist = 99.5 + 0.10 * X[:, 2]
hem = 77.0 + 0.10 * (X[:, 0] - 10)
hand_far = X[:, 0] > 27
shorts = (thigh_axis < waist) & (thigh_axis > hem) & ~hand_far
line = PchipInterpolator([-14, -8, -3, 1.5, 4.5, 6.5, 9, 14], [154.5, 156, 159.5, 162.8, 163.6, 166.2, 168, 168.4], extrapolate=True)(X[:, 2]) + 0.12 * noise  # nuca, oreja, sien, frente
eye_c = bones["eye.L"]["head"]
bx = X[:, 0] - eye_c[0]
brow = (np.abs(X[:, 1] - (eye_c[1] + 2.0 + 0.02 * bx - 0.06 * bx**2)) < 0.3 - 0.06 * np.abs(bx - 0.3)) & (np.abs(bx - 0.3) < 2.6) & (X[:, 2] > 6)
hair = (X[:, 1] > line) & (np.hypot(X[:, 0] - 8.2, X[:, 1] - 161) > 3.4)
layer = np.where(shorts, SHORTS, np.where(hair, HAIR, np.where(brow, BROW, 0)))

height = np.clip(belly * 0.72 + 0.16 + fiber, 0, 1)
band = np.exp(-(((thigh_axis - waist + 1.6) / 1.2) ** 6)) * 0.12 + np.exp(-(((thigh_axis - hem - 1.0) / 0.35) ** 2)) * -0.18
under = 0.60 + 0.18 * (belly - 0.6)
height = np.where(shorts, under + band, height)
hair_n = gaussian_filter(rng.standard_normal((SIZE, SIZE)), 1.1)[ys, xs]
height = np.where(hair, 0.55 + 0.10 * hair_n / hair_n.std(), height)

relief = np.full((SIZE, SIZE), 0.6, np.float32)
relief[ys, xs] = height
ids = np.zeros((SIZE, SIZE), np.uint8)
ids[ys, xs] = group
over = np.zeros((SIZE, SIZE), np.uint8)
over[ys, xs] = layer

# ojos: iris y pupila por posición
ey, ex = np.nonzero(hit & ~skin)
E = pos[ey, ex]
E[:, 0] = np.abs(E[:, 0])
front = E[E[:, 2] > np.percentile(E[:, 2], 99.5)].mean(0)
r = np.hypot(E[:, 0] - front[0], E[:, 1] - front[1])
isf = E[:, 2] > front[2] - 1.0
relief[ey, ex] = np.where(isf & (r < 0.28), 0.05, np.where(isf & (r < 0.62), 0.3, 1.0))
over[ey, ex] = 28

# sangrado fuera de las islas para que los mipmaps no muestren costuras
_, (iy, ix) = distance_transform_edt(~hit, return_indices=True)
relief, ids, over = relief[iy, ix], ids[iy, ix], over[iy, ix]

OUT.mkdir(parents=True, exist_ok=True)
Image.fromarray((relief * 255).round().astype(np.uint8)).save(OUT / "relief.webp", quality=82, method=6)
# rojo: grupo muscular; verde: prenda
flat = np.zeros((SIZE, SIZE, 3), np.uint8)
flat[..., 0], flat[..., 1] = ids * 8, over * 8
Image.fromarray(flat).quantize(256, dither=0).save(OUT / "muscles.png", optimize=True)

# --- el short y el pelo sobresalen de la piel
V = h.v.copy()
ax = np.abs(V[:, 0])
wa, he = 99.5 + 0.10 * V[:, 2], 77.0 + 0.10 * (ax - 10)
sh = np.clip((wa + 0.4 - V[:, 1]) / 1.2, 0, 1) * np.clip((V[:, 1] - he + 0.4) / 1.2, 0, 1) * (ax < 27)
V += N * (sh * 0.55)[:, None]
N2 = normals(V)

top = np.argsort(-W, axis=1)[:, :4]
tw = np.take_along_axis(W, top, 1)
tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
qw = np.floor(tw * 255).astype(int)
qw[:, 0] += 255 - qw.sum(1)

lo, hi = V[used].min(0), V[used].max(0)
q = np.round((V[vi] - lo) / (hi - lo) * 65535).astype("<u2")
nq = np.round(N2[vi] * 127).astype(np.int8)
uq = np.round(uv * 65535).astype("<u2")
nv = len(order)
blob = [q.tobytes(), uq.tobytes(), tris.astype("<u2").tobytes(), nq.tobytes(), top[vi].astype(np.uint8).tobytes(), qw[vi].astype(np.uint8).tobytes()]
(OUT / "body.bin").write_bytes(struct.pack("<2I6f", nv, len(tris) * 3, *lo, *(hi - lo)) + b"".join(blob))

rest = {k: [round(float(x), 3) for x in v] for k, v in P.items()}
(ROOT / "src/body-rest.ts").write_text(
    "// Generado por scripts/model/build_body.py. Centímetros, piso en y = 0, frente hacia +z.\n"
    f"export const JOINTS = {json.dumps(JOINTS)} as const;\n"
    f"export const MUSCLES = {json.dumps(GROUPS)} as const;\n"
    f"export const REST: Record<string, [number, number, number]> = {json.dumps(rest, indent=1)};\n")
for f in OUT.iterdir():
    print(f.name, f.stat().st_size // 1024, "KB")
