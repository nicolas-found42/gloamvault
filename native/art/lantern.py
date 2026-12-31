"""Render the app's brass lantern medallion at icon resolution."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from studio import *

s.cycles.samples = 32
cam = camera((0, 0, 0), 0, 1024, 1024, 214)
cam.rotation_euler = (pi / 2, 0, 0)
cam.location = (0, -9, 0)
s.world.color = (0.031, 0.024, 0.037)
material("agate", (0.026, 0.017, 0.033), 0.46, scale=4, wear=0.96)
material("enamel", (0.086, 0.023, 0.031), 0.62, scale=16, wear=0.94)
material("verdigris", (0.064, 0.048, 0.029), 0.34, 0.48, scale=27, wear=0.8)
material("rim", (0.85, 0.37, 0.062), 0.28, 0.8, 0.25, scale=6, wear=0.8)
material("amber", (1, 0.152, 0.019), 0.3, 0.08, 1.2)
material("heart", (1, 0.58, 0.13), 0.34, 0.04, 7)


def finish(name, r):
    o = b.context.object
    o.data.materials.append(mats[name])
    if r:
        bevel = o.modifiers.new("Soft cast edges", "BEVEL")
        bevel.width = r
        bevel.segments = 4


def ring(x, y, z, r, w, m="rim"):
    b.ops.mesh.primitive_torus_add(
        major_segments=72,
        minor_segments=12,
        major_radius=r,
        minor_radius=w,
        location=(x, y, z),
        rotation=(pi / 2, 0, 0),
    )
    finish(m, 0)


def pin(a, c, w, m="brass", top=None, n=12):
    p, q = V(a), V(c)
    b.ops.mesh.primitive_cone_add(
        vertices=n,
        radius1=w,
        radius2=top if top is not None else w,
        depth=(q - p).length,
        location=(p + q) * 0.5,
    )
    b.context.object.rotation_euler = (q - p).to_track_quat("Z", "Y").to_euler()
    finish(m, min(w * 0.2, 0.025))


def sheet(points, y, depth, m, r=0.02):
    n = len(points)
    vs = [(x, v, z) for v in (y, y + depth) for x, z in points]
    fs = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        fs.append((i, i + n, j + n, j))
    mesh = b.data.meshes.new(m)
    mesh.from_pydata(vs, [], fs)
    mesh.update()
    o = obj(m, mesh)
    b.context.view_layer.objects.active = o
    finish(m, r)


def tablet(a, r, y, m):
    pts = []
    for i in range(4):
        t = i * pi / 2
        for j in range(17):
            u = j * pi / 32
            p = a - r + r * cos(u)
            q = a - r + r * sin(u)
            pts.append((p * cos(t) - q * sin(t), p * sin(t) + q * cos(t)))
    sheet(pts, y, 0.16, m, 0.056)


tablet(1.987, 0.51, 0.8, "verdigris")
tablet(1.952, 0.50, 0.739, "rim")
tablet(1.919, 0.48, 0.679, "agate")
pin((0, 0.63, 0), (0, 0.52, 0), 1.64, "enamel", n=96)
for radius, thickness, m in [
    (1.71, 0.035, "rim"),
    (1.59, 0.018, "brass"),
    (1.39, 0.053, "verdigris"),
    (1.36, 0.013, "rim"),
]:
    ring(0, 0.495, 0, radius, thickness, m)
for i in range(48):
    a = i * tau / 48
    start = 1.29 if i % 3 else 1.07
    pin(
        (start * cos(a), 0.39, start * sin(a)),
        (1.51 * cos(a), 0.39, 1.51 * sin(a)),
        0.01,
        "rim",
        0.036 if i % 3 else 0.057,
        6,
    )
# Bail, finial, crown, feet and a four-sided brass cage.
ring(0, 0.01, 1.14, 0.3, 0.078)
ring(0, -0.052, 1.14, 0.3, 0.021, "brass")
for z, a, c, h, m in [
    (0.77, 0.95, 0.28, 0.32, "brass"),
    (0.73, 1, 0.95, 0.08, "rim"),
    (0.68, 0.89, 0.94, 0.06, "iron"),
    (1.05, 0.32, 0.29, 0.09, "rim"),
    (-1, 0.8, 0.86, 0.1, "rim"),
    (-1.19, 0.34, 0.82, 0.2, "brass"),
    (-1.31, 0.24, 0.37, 0.13, "rim"),
    (-1.55, 0.025, 0.18, 0.29, "brass"),
]:
    pin((0, 0, z), (0, 0, z + h), a, m, c, 8)
sheet([(-0.6, -0.9), (0.6, -0.9), (0.75, 0.65), (-0.75, 0.65)], 0.07, 0.07, "amber")
for side in (-1, 1):
    pin((side * 0.69, -0.27, -0.93), (side * 0.81, -0.27, 0.72), 0.076, "iron", 0.102)
    pin((side * 0.64, -0.36, -0.93), (side * 0.75, -0.36, 0.72), 0.034, "rim")
    ring(side * 1.59, 0.44, side * 1.59, 0.127, 0.033)
    ring(-side * 1.59, 0.44, side * 1.59, 0.127, 0.033)
sheet(
    [
        (-0.34, -0.55),
        (-0.38, -0.17),
        (-0.23, -0.29),
        (-0.29, 0.09),
        (-0.035, 0.51),
        (0.045, 0.12),
        (0.34, -0.23),
        (0.33, -0.54),
        (0.16, -0.72),
        (-0.14, -0.72),
    ],
    -0.27,
    0.08,
    "heart",
)
light((-2, -4, 4), (1, 0.74, 0.48), 660, 2.2, "AREA")
light((2, -3, 1), (0.44, 0.56, 1), 195, 1.8, "AREA")
light((0, -0.69, -0.31), (1, 0.29, 0.04), 52, 0.63)
b.ops.file.pack_all()
b.ops.wm.save_as_mainfile(filepath=str(root / "lantern.blend"))
render(root / "lantern.png")
