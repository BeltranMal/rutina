"""Músculos superficiales del lado izquierdo, en centímetros sobre la pose de reposo.

Cada cabeza es un parche entre dos bordes (a y b) que van del origen a la inserción; las fibras
corren en esa dirección. El generador los proyecta sobre la piel y los espeja al otro lado.
"""

GROUPS = ["", "pecho", "dorsal", "espalda-media", "espalda-baja", "hombro-frontal", "hombro-lateral", "hombro-posterior",
          "biceps", "triceps", "antebrazo", "core", "gluteo", "cuadriceps", "isquios", "gemelo"]

S = (20.3, 138.1, 1.8)  # hombro
E = (37.4, 119.2, 1.6)  # codo
W = (50.8, 106.3, 20.8)  # muñeca


def at(p, q, t, dx=0.0, dy=0.0, dz=0.0):
    return (p[0] + (q[0] - p[0]) * t + dx, p[1] + (q[1] - p[1]) * t + dy, p[2] + (q[2] - p[2]) * t + dz)


def head(name, group, a, b, **k):
    return {"name": name, "group": group, "a": a, "b": b, **k}


HEADS = [
    # torso, frente
    head("pectoral", "pecho", [(3, 141, 9), (13, 140, 10), (20, 134, 8)], [(1.5, 122, 13), (11, 122, 13), (18, 129, 9)], fibers=11),
    head("recto", "core", [(0.6, 119, 13), (0.6, 96, 11)], [(6.2, 119, 12), (4.5, 96, 11)], fibers=4, stri=0.25),
    head("oblicuo", "core", [(9, 119, 10), (7.5, 98, 10)], [(14.5, 114, 1), (14, 101, 0)], fibers=8),
    head("serrato", None, [(12, 124, 9), (10, 118, 11)], [(17, 121, 1), (14.5, 114, 5)], fibers=4, stri=1.4),
    # espalda
    head("trapecio alto", None, [(3, 153, -3), (10, 146, -3), (17, 143, -1)], [(1, 147, -8), (8, 143, -8), (15, 141, -5)], fibers=6),
    head("trapecio medio", "espalda-media", [(0.8, 144, -9), (8, 141, -10), (14.5, 139.5, -8)], [(0.8, 122, -11), (6, 128, -12), (12, 134, -10)], fibers=10),
    head("infraespinoso", "espalda-media", [(9, 133, -11), (18, 134.5, -6)], [(10, 128, -11), (17.5, 130, -6)], fibers=5),
    head("dorsal", "dorsal", [(17.5, 128, -5), (9, 124, -11), (2, 119, -10)], [(17.5, 126, 0), (15, 114, -3), (8, 102, -8)], fibers=12),
    head("erectores", "espalda-baja", [(0.7, 116, -9), (0.7, 100, -10)], [(4.5, 113, -9), (6, 101, -9)], fibers=5),
    # hombro
    head("deltoides frontal", "hombro-frontal", [(13, 142, 6), (20, 138, 9), (28, 129, 6)], [(17.5, 144, 2.5), (24, 139, 6.5), (29, 129.5, 4.5)], fibers=5),
    head("deltoides lateral", "hombro-lateral", [(18.5, 144.5, 1.5), (25.5, 139, 4.5), (30, 129.5, 3.5)], [(19, 143.5, -3), (26, 138, -2), (30, 129, 0.5)], fibers=5),
    head("deltoides posterior", "hombro-posterior", [(17, 142.5, -5), (24, 136.5, -4.5), (29.5, 128, -1)], [(11.5, 139.5, -9), (20, 134, -6.5), (27.5, 127, -2.5)], fibers=5),
    # brazo
    head("bíceps", "biceps", [at(S, E, .16, -3, -4, 5), at(S, E, .42, -2.5, -1.5, 5), at(S, E, .7, -1, -1, 5.5), at(S, E, .97, -1, 0, 5)],
         [at(S, E, .30, -1, -1, 5), at(S, E, .42, 2, 1.5, 4.5), at(S, E, .7, 2, 2, 5), at(S, E, .97, 1, 1.5, 5)], fibers=5),
    head("braquial", None, [at(S, E, .62, 3.5, 3.5, 2), at(S, E, .97, 3.5, 3, 3)], [at(S, E, .62, 3.5, 3.5, 0), at(S, E, .97, 3.5, 3, 1)], fibers=3),
    head("tríceps lateral", "triceps", [at(S, E, .42, 3.5, 3, -2), at(S, E, .7, 3.5, 3.5, -2), at(S, E, .92, 2.5, 2.5, -2.5)],
         [at(S, E, .42, 0, 0, -5), at(S, E, .7, 0.5, 0.5, -5), at(S, E, .92, 0, 0, -4)], fibers=5),
    head("tríceps largo", "triceps", [at(S, E, .30, -2, -2, -5), at(S, E, .7, -1.5, -1.5, -4.5), at(S, E, .92, -1.5, -1, -3.5)],
         [at(S, E, .30, -4.5, -5, -1), at(S, E, .7, -4, -4, -1), at(S, E, .92, -3, -3, -1)], fibers=5),
    head("supinador largo", "antebrazo", [at(S, E, .88, 4, 3, 2), at(E, W, .3, 4, 4, 1), at(E, W, .75, 2, 3, 1)],
         [at(E, W, .05, 0, 3, 5), at(E, W, .3, 0, 5, 1), at(E, W, .75, 0, 3, 0)], fibers=4),
    head("extensores", "antebrazo", [at(E, W, .02, 4, 1, -2), at(E, W, .4, 4.5, 1, -1), at(E, W, .8, 3, 1, 0)],
         [at(E, W, .02, 1, -3, -3), at(E, W, .4, 3, -3, -2), at(E, W, .8, 2, -2, -1)], fibers=5),
    head("flexores", "antebrazo", [at(E, W, .06, -4, 0, 3), at(E, W, .4, -4, 1, 1), at(E, W, .8, -2, 1, 0)],
         [at(E, W, .06, -3, -4, 0), at(E, W, .4, -2, -4, -1), at(E, W, .8, -1, -2, -1)], fibers=5),
    # cadera y muslo
    head("glúteo mayor", "gluteo", [(3, 104, -10), (11, 100, -10), (18, 92, -6)], [(3, 88, -12), (10, 85, -11), (17, 84, -6)], fibers=9),
    head("glúteo medio", "gluteo", [(8, 105, -8), (15, 95, -5)], [(15, 103, 0), (18, 93, 0)], fibers=5),
    head("recto femoral", "cuadriceps", [(9.5, 92, 9), (10.5, 75, 11), (13, 58, 9)], [(14.5, 92, 8), (15.5, 75, 10), (15.5, 58, 9)], fibers=5),
    head("vasto lateral", "cuadriceps", [(17.5, 90, 5), (18.5, 74, 7), (17.8, 56, 6)], [(19, 89, -1), (20, 72, 0), (19, 57, 2)], fibers=5),
    head("vasto medial", "cuadriceps", [(8, 72, 9), (11, 60, 9), (12.5, 54, 8)], [(6, 70, 5), (8.5, 59, 6), (10, 53, 5.5)], fibers=4),
    head("aductores", None, [(6, 88, 8), (6, 73, 5), (8, 60, 3)], [(3, 86, 0), (4.5, 73, -1), (8, 60, -1)], fibers=5),
    head("bíceps femoral", "isquios", [(11, 85, -10), (14.5, 70, -8), (17.5, 52, -4)], [(16, 84, -7), (18.5, 70, -4), (19, 52, -1.5)], fibers=5),
    head("semitendinoso", "isquios", [(10, 85, -10), (13, 70, -8), (12.5, 52, -4.5)], [(5.5, 84, -7), (7, 70, -5), (9.5, 52, -2)], fibers=5),
    # pierna
    head("gemelo interno", "gemelo", [(14.5, 49, -4), (15.5, 38, -6.5), (17.3, 29, -5)], [(9.8, 48, 0), (10.5, 38, -1), (14, 28, -2)], fibers=5),
    head("gemelo externo", "gemelo", [(15.3, 49, -4), (16.5, 38, -6.5), (18.2, 30, -5)], [(19.5, 48, -0.5), (21.3, 38, -1.5), (21, 30, -2)], fibers=5),
    head("sóleo", "gemelo", [(14.5, 27, -2), (17.5, 16, -4)], [(21.5, 28, -2), (20.5, 16, -4)], fibers=4),
    head("tibial", None, [(15.5, 46, 6), (17, 34, 6), (18.5, 14, 6)], [(19, 45, 4.5), (20.5, 34, 4.5), (20, 14, 5.5)], fibers=4),
    head("peroneos", None, [(20.5, 45, 3), (22, 33, 2.5), (22, 14, 2)], [(20.8, 44, 1), (22.2, 33, 0.5), (22, 14, 0)], fibers=2),
]
