"""Lee los datos CC0 de MakeHuman (vía MPFB) sin abrir Blender: malla base, formas y esqueleto."""
import gzip
import json
from pathlib import Path

import numpy as np


class Human:
    def __init__(self, data: Path):
        self.data = data
        verts, uvs, faces, fuv, groups, group = [], [], [], [], {}, None
        for line in (data / "3dobjs/base.obj").read_text().splitlines():
            p = line.split()
            if not p:
                continue
            if p[0] == "v":
                verts.append([float(x) for x in p[1:4]])
            elif p[0] == "vt":
                uvs.append([float(x) for x in p[1:3]])
            elif p[0] == "g":
                group = p[1]
            elif p[0] == "f":
                refs = [q.split("/") for q in p[1:]]
                groups.setdefault(group, []).append(len(faces))
                faces.append([int(r[0]) - 1 for r in refs])
                fuv.append([int(r[1]) - 1 for r in refs])
        self.v = np.array(verts)
        self.uv = np.array(uvs)
        self.faces, self.fuv, self.groups = faces, fuv, groups

    def shape(self, name: str, amount: float):
        """Suma un target (desplazamientos por vértice)."""
        with gzip.open(self.data / "targets" / f"{name}.target.gz", "rt") as f:
            for line in f:
                p = line.split()
                if len(p) == 4 and p[0].isdigit():
                    self.v[int(p[0])] += amount * np.array([float(x) for x in p[1:]])

    def group_center(self, name: str):
        idx = sorted({i for f in self.groups[name] for i in self.faces[f]})
        return self.v[idx].mean(axis=0)

    def bones(self):
        rig = json.loads((self.data / "rigs/standard/rig.default_no_toes.json").read_text())
        rig = rig.get("bones", rig)
        weights = json.loads((self.data / "rigs/standard/weights.default.json").read_text())["weights"]

        def point(end):
            s = end["strategy"]
            if s == "CUBE":
                return self.group_center(end["cube_name"])
            if s == "VERTEX":
                return self.v[end["vertex_index"]]
            return self.v[end["vertex_indices"]].mean(axis=0)

        return {k: {"parent": b["parent"], "head": point(b["head"]), "tail": point(b["tail"])} for k, b in rig.items()}, weights
