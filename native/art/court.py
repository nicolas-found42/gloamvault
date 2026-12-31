"""The ruined choir. Units are source pixels along the ground, height is unprojected."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from studio import *
from collections import defaultdict

random.seed(114)
rand = random.uniform
s.world.color = (0.05, 0.057, 0.105)
camera((0, 0, 0), 0, 1672, 941, 96)
s.cycles.samples = 8 if "--study" in sys.argv else 32
s.cycles.max_bounces = 4
s.cycles.use_adaptive_sampling = True
s.cycles.adaptive_threshold = 0.075
material("ash", (0.137, 0.096, 0.105), 0.48, scale=11, wear=0.88)
material("grout", (0.039, 0.03, 0.045), 0.6)
material("bronze", (0.24, 0.107, 0.04), 0.37, 0.62)
material("water", (0.021, 0.054, 0.073), 0.14, 0.32, scale=5, wear=0.8)
material("wax", (0.85, 0.61, 0.38), 0.36)
material("copper", (0.18, 0.085, 0.064), 0.45, 0.32)
material("night", (0.031, 0.026, 0.052), 0.76)
material("vine", (0.049, 0.069, 0.05), 0.89)
material("glass", (0.17, 0.043, 0.021), glow=0.44)
material("pall", (0.065, 0.026, 0.052), 0.81, scale=18, wear=0.92)
material("patina", (0.15, 0.124, 0.083), 0.56, 0.45, scale=24, wear=0.96)
material("weather", (0.22, 0.157, 0.137), 0.53, scale=18, wear=1)
material("fissure", (0.014, 0.011, 0.016), 0.71)
material("moss", (0.104, 0.111, 0.037), 0.9, scale=30, wear=0.9)
material("seal", (0.54, 0.275, 0.088), 0.35, 0.74, glow=0.2)
material("coalstone", (0.075, 0.061, 0.075), 0.41, 0.25, scale=15, wear=1)


def rain_polish(name, rough, dry, scale):
    # Water settles in the low spots, with broad patches between dry islands.
    tree = mats[name].node_tree
    bsdf = tree.nodes.get("Principled BSDF")
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 8
    noise.inputs["Roughness"].default_value = 0.71
    tree.links.new(
        tree.nodes.get("Texture Coordinate").outputs["Object"], noise.inputs["Vector"]
    )
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    for stop, pos, value in zip(ramp.color_ramp.elements, (0.45, 0.57), (rough, dry)):
        stop.position = pos
        stop.color = (value, value, value, 1)
    tree.links.new(noise.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], bsdf.inputs["Roughness"])
    bsdf.inputs["Coat Weight"].default_value = 0.34
    bsdf.inputs["Coat Roughness"].default_value = 0.17
    tree.nodes.get("Bump").inputs["Distance"].default_value = 0.067


rain_polish("slate", 0.065, 0.54, 1.35)
rain_polish("ash", 0.22, 0.61, 2.3)
rain_polish("water", 0.045, 0.23, 6)
groups = defaultdict(lambda: [[], [], []])
layer = "base"


def at(x, y, z):
    return ((x - 836) / 96, (470.5 - y) * 2 / 96, z / 96)


def mesh(points, faces, m):
    vs, fs, ms = groups[layer]
    base = len(vs)
    vs.extend(at(*p) for p in points)
    for f in faces:
        fs.append(tuple(base + i for i in f))
        ms.append(m)


def loft(rings, m):
    n = len(rings[0])
    k = n * (len(rings) - 1)
    fs = [tuple(reversed(range(n))), tuple(range(k, k + n))]
    for st in range(0, k, n):
        for j in range(n):
            a = st + j
            c = st + (j + 1) % n
            fs.append((a, c, c + n, a + n))
    mesh(sum(rings, []), fs, m)


def trim_bank(polygon):
    # Cut edge tiles along the canal coping and the eastern gallery.
    for a, b, c in ((1, -0.505, -151), (-1, -1.78, 2724)):
        points = []
        for start, end in zip(polygon, polygon[1:] + polygon[:1]):
            u, v = (a * x + b * y + c for x, y in (start, end))
            if u >= 0:
                points.append(start)
            if (u < 0) != (v < 0):
                points.append(
                    tuple(x + (y - x) * u / (u - v) for x, y in zip(start, end))
                )
        polygon = points
    return polygon


def box(x, y, z, w, d, h, m="limestone", ang=0, chip=0, paving=False):
    p = [
        (
            x + u * cos(ang) - v * sin(ang) + rand(-chip, chip),
            y - (v * cos(ang) + u * sin(ang)) * 0.5 + rand(-chip, chip) * 0.5,
        )
        for u, v in [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    ]
    if paving:
        p = trim_bank(p)
        if len(p) < 3:
            return
    loft([[(a, b, t) for a, b in p] for t in (z, z + h)], m)


def turn(x, y, rings, m, n=12, pleat=0):
    loft(
        [
            [
                (
                    x + cos(u) * (r + pleat * sin(u * 11)),
                    y - 0.5 * sin(u) * (r + pleat * sin(u * 11)),
                    z,
                )
                for u in [j * tau / n for j in range(n)]
            ]
            for z, r in rings
        ],
        m,
    )


def bar(a, c, r, m="iron", r2=None, n=8):
    p, q = [V((x, -y * 2, z)) for x, y, z in (a, c)]
    t = (q - p).to_track_quat("Z", "Y").to_matrix()

    def ring(v, r):
        result = []
        for i in range(n):
            x, y, z = v + t @ V((r * cos(i * tau / n), r * sin(i * tau / n), 0))
            result.append((x, -y * 0.5, z))
        return result

    loft([ring(p, r), ring(q, r2 or r)], m)


def loop(x, y, z, rx, rz, m="brass", r=2, n=24):
    def pt(i):
        return (x + rx * cos(tau * i / n), y, z + rz * sin(tau * i / n))

    for i in range(n):
        bar(pt(i), pt(i + 1), r, m, n=5)


def arch(x, y, z, r, width, depth, m="limestone", segments=17, rise=1, first=0):
    for j in range(first, segments):
        a = pi * j / segments + 0.005
        c = pi * (j + 1) / segments - 0.005
        h = r + width + (width * 0.3 if j == segments // 2 else 0)
        loft(
            [
                [
                    (x + rad * cos(u), v, z + rad * sin(u) * rise)
                    for rad, u in [(r, a), (h, a), (h, c), (r, c)]
                ]
                for v in (y - depth / 4, y + depth / 4)
            ],
            m,
        )


def lamp(x, y, z, power=22):
    light(at(x, y + 4, z + 23), (1, 0.36, 0.107), power, 0.23)


def candle(x, y, z, h):
    r = rand(3.4, 7.7)
    turn(x, y, [(z, r * 1.38), (z + 3, r), (z + h, r), (z + h + 1, r * 0.53)], "wax", 9)
    turn(x, y, [(z + h, 1), (z + h + 5, 3.1), (z + h + rand(11, 17), 0.31)], "wick", 7)
    for i in range(2):
        bar(
            (x + r * 0.65 * cos(i * 2), y + r * 0.37, z + h),
            (x + r * 0.65 * cos(i * 2), y + r * 0.37, z + h - rand(3, h)),
            1.74,
            "wax",
            0.65,
        )


def votives(x, y, z, n=5, power=28):
    for i in range(n):
        candle(x + rand(-25, 25), y + rand(-6, 6), z, rand(11, 44))
    lamp(x, y, z, power)


def niche(x, y, z, r, h):
    box(x, y, z, r * 1.96, 3, h, "night")
    arch(x, y + 2, z + h, r, 4, 8, "bronze", 9, 1.35)
    for side in [-1, 1]:
        bar((x + side * r, y + 3, z), (x + side * r, y + 3, z + h), 3, "bronze")
    turn(
        x,
        y + 4,
        [
            (z, 0.6 * r),
            (z + h * 0.72, 0.31 * r),
            (z + h * 0.84, 0.55 * r),
            (z + h, 0.21 * r),
            (z + h * 1.09, 0.36 * r),
            (z + h * 1.22, 0.1 * r),
        ],
        "ash",
        12,
        0.8,
    )


def pier(x, y, w, H):
    a = 0.51
    for z, k, h, m in [
        (0, 1.4, 19, "ash"),
        (19, 1.32, 8, "limestone"),
        (27, 1.21, 10, "bronze"),
        (36, 1.13, 125, "limestone"),
        (161, 1.21, 9, "ash"),
        (170, 1.3, 8, "brass"),
        (178, 1.22, 13, "limestone"),
        (191, 1.1, H - 191, "ash"),
    ]:
        box(x, y, z, w * k, w * k, h, m, a, 1)
    for i in [-1, 1]:
        for j in [-1, 1]:
            u = x + (i * cos(a) - j * sin(a)) * w * 0.49
            v = y - (j * cos(a) + i * sin(a)) * w * 0.245
            turn(
                u,
                v,
                [(30, 9), (42, 7), (147, 7), (164, 11), (192, 10), (211, 7), (H, 7)],
                "limestone",
                8,
            )
            for z in (43, 142, 198, 318):
                turn(u, v, [(z, 8), (z + 3, 10), (z + 6, 8)], "bronze")
    niche(x - 12, y + w * 0.345, 45, 0.18 * w, 74)
    niche(x - 12, y + w * 0.345, 212, 0.18 * w, 115)
    for i in [-1, 1]:
        box(x + i * w * 0.29, y + w * 0.32, 54, 3, 4, 88, "bronze")


def chain(x, y, z, count, dx=0):
    for j in range(count):
        loop(x + dx * j, y, z - 18 * j, 3 if j % 2 else 7, 13, "iron", 2.4, 10)


def lantern(x, y, z):
    turn(
        x,
        y,
        [
            (z, 3),
            (z + 9, 21),
            (z + 16, 15),
            (z + 53, 17),
            (z + 56, 23),
            (z + 72, 6),
            (z + 76, 4),
        ],
        "bronze",
        6,
    )
    turn(x, y, [(z + 17, 18), (z + 51, 20)], "fire", 6)
    for i in range(6):
        u = i * tau / 6
        bar(
            (x + 18 * cos(u), y + 9 * sin(u), z + 13),
            (x + 21 * cos(u), y + 10 * sin(u), z + 54),
            2.3,
        )
    lamp(x, y, z, 42)


# Lower waterway and deep arcades
box(838, 540, -293, 2300, 2600, 30, "water")
for x, y in [(217, 331), (301, 529), (418, 737)]:
    for i in range(83):
        dy = rand(0, 195)
        box(
            x + rand(-19, 19),
            y + dy,
            -261,
            rand(2, 20),
            rand(0.6, 3),
            0.5,
            "glass" if i % 6 else "fire",
            rand(-0.25, 0.25),
        )
for j in range(34):
    x = 344 + j * 9.1
    y = 377 + j * 18
    box(x + 14, y, -249, 35, 41, 248, "ash", 0.248)
    box(x, y, -6, 49, 40, 8, "limestone", 0.248, 2)
    if j in (3, 24):
        votives(x, y, 2, 5, 28)
for i in range(10):
    x = 79 + i * 183
    box(x, 100, -265, 72, 126, 820, "night")
    arch(x + 91, 112, 85, 66, 21, 80, "ash", 13, 1.75)
    for j in (0, 1):
        bar((x - 18 + j * 36, 135, -255), (x - 18 + j * 36, 135, 392), 11, "ash")
    if i % 2:
        lantern(x + 91, 119, 1)
# The west wall is built on the diagonal of the water, with deep blind bays.
for i in range(5):
    y = 326 + i * 139
    x = 151 + y * 0.505
    for step in range(10):
        dx = step * 7
        box(x + dx + 45, y + step * 14, -270, 90, 37, 257, "coalstone", 0.247, 1.5)
        box(x + dx, y + step * 14, -22, 38, 31, 21, "ash", 0.247, 1)
    for r, thickness, mat in ((53, 9, "bronze"), (63, 15, "weather")):
        for j in range(15):

            def ring(depth):
                return [
                    (
                        x + 36 + 0.5 * dx - depth,
                        y + 69 + dx,
                        -131 + radius * 1.34 * sin(u),
                    )
                    for radius, u in [
                        (r, j * pi / 15),
                        (r + thickness, j * pi / 15),
                        (r + thickness, (j + 0.98) * pi / 15),
                        (r, (j + 0.98) * pi / 15),
                    ]
                    for dx in [radius * cos(u)]
                ]

            loft([ring(24), ring(48)], mat)
    for dy in (1, 137):
        for z in (-258, -212, -166):
            box(x + 0.5 * dy - 34, y + dy, z, 45, 24, 45, "limestone", 0.247, 1.5)
    if i % 2 == 0:
        lantern(x - 17, y + 61, -161)
        lamp(x - 17, y + 64, -155, 31)
for x, y in [(-123, 430), (1501, 852), (1255, 950)]:
    box(x, y, -265, 88, 224, 142, "ash", 0.28)
    arch(x + 113, y, -122, 81, 24, 48, "limestone")
    lantern(x + 100, y + 12, -155)
for j in range(15):
    box(1494, 325 - j * 13, -12, 353, 30, 8 + j * 7, "limestone", -0.34)
# Paving follows the walk outline, with a margin behind the low parapet.
outline = [
    (365, 395),
    (510, 265),
    (650, 245),
    (1205, 221),
    (1265, 233),
    (1550, 330),
    (1660, 400),
    (1720, 610),
    (1190, 940),
    (1045, 940),
    (630, 940),
    (530, 825),
    (445, 700),
    (405, 560),
    (365, 480),
]


def inside(x, y):
    return (
        sum(
            (v > y) != (q > y) and x < (u - a) * (y - q) / (v - q) + a
            for (u, v), (a, q) in zip(outline, outline[1:] + outline[:1])
        )
        % 2
    )


for i in range(-17, 18):
    for j in range(-17, 18):
        x = 960 + i * 74 - 44 * j
        y = 544 + i * 18.5 + j * 44
        if not inside(x, y) and not any(
            inside(x + a, y + v) for a in [-48, 0, 48] for v in [-24, 24]
        ):
            continue
        box(x, y, -161, 84, 100, 157, "grout", -0.46365, paving=True)
        box(
            x,
            y,
            -5,
            81,
            96,
            rand(4.4, 5.1),
            random.choice(["slate", "slate", "ash"]),
            -0.46365,
            2.0,
            paving=True,
        )
for radius, width in [(358, 3), (338, 1.35)]:
    for i in range(144):
        u = tau * i / 144
        box(
            905 + radius * cos(u),
            415 - radius * 0.5 * sin(u),
            0.49,
            radius * tau / 144 - 0.24,
            width,
            0.6,
            "bronze",
            pi / 2 + u,
        )
for i in range(16):
    u = i * pi / 8
    box(905 + 355 * cos(u), 415 - 177.5 * sin(u), 1, 53, 3, 1, "brass", u)
for i in range(650):
    x = rand(365, 1630)
    y = rand(248, 935)
    if inside(x, y) and x > 151 + 0.505 * y and x < 2662 - 1.78 * y:
        box(
            x,
            y,
            0.14,
            rand(1, 6),
            rand(1, 4),
            rand(0.35, 2.6),
            random.choice(["limestone", "grout", "bronze"]),
            rand(0, pi),
        )
# Fissures and water-worn tile edges. Keep the bronze path above the damage.
for i in range(102):
    x, y = rand(475, 1530), rand(248, 944)
    if not inside(x, y) or x < 222 + 0.505 * y or x > 2592 - 1.78 * y:
        continue
    a = rand(-pi, pi)
    for j in range(random.randint(3, 10)):
        a += rand(-0.9, 0.9)
        length = rand(3, 11)
        xx, yy = x + length * cos(a), y - 0.5 * length * sin(a)
        bar((x, y, 0.09), (xx, yy, 0.09), rand(0.18, 0.59), "fissure", 0.24, n=4)
        if j == 3:
            bar(
                (xx, yy, 0.11),
                (xx + 9 * sin(a), yy + 4 * cos(a), 0.11),
                0.49,
                "fissure",
                0.14,
                n=4,
            )
        x, y = xx, yy

# Candle sanctuary
for dz, w, d, h, m in [
    (0, 742, 163, 17, "ash"),
    (17, 714, 146, 9, "bronze"),
    (26, 690, 134, 87, "ash"),
    (113, 727, 147, 13, "limestone"),
    (126, 742, 161, 8, "bronze"),
]:
    box(911, 193, dz, w, d, h, m)
box(911, 209, -75, 765, 258, 74, "coalstone")
for i in range(13):
    niche(611 + 50 * i, 228, 28, 18, 53)
for r in [31, 37]:
    loop(911, 242, 73, r, r, "brass", 3)
for i in range(4):
    loop(911 + 14 * cos(i * pi / 2), 243, 73 + 14 * sin(i * pi / 2), 13, 13, "brass")
box(911, 169, 134, 435, 49, 212, "glass")
for i in range(7):
    x = 731 + 60 * i
    bar((x - 29, 187, 133), (x - 29, 187, 353), 5, "bronze")
    arch(x, 187, 164, 26, 5, 12, "bronze", 9, 1.7)
    for off in [-1, 1]:
        loop(x + off * 11, 192, 165, 11, 13, "bronze", 2, 14)
        loop(x + off * 11, 192, 145, 10, 11, "iron", 2, 12)
    loop(x, 192, 184, 9, 10, "brass", 2, 12)
    for k in range(10):
        bar(
            (x + rand(-18, 18), 185, 134),
            (x + rand(-22, 22), 187, rand(144, 186)),
            rand(1, 4),
            "fire" if k % 3 else "coal",
            1,
        )
for x in (593, 664, 699, 1125, 1177, 1230):
    votives(x, 224, 135, 9, 48)
for x in (660, 1127):
    votives(x, 240, 18, 5, 32)
light(at(911, 225, 174), (1, 0.24, 0.046), 135, 1.45)
for x, y in [(308, 210), (1560, 195)]:
    pier(x, y, 107, 505)
for x, y in [(315, 241), (1500, 233)]:
    chain(x, y, 340, 14)
    lantern(x, y, 22)
layer = "west"
pier(506, 400, 94, 585)
layer = "east"
pier(1380, 468, 115, 615)
layer = "edge"
pier(1640, 374, 88, 539)
# Grille and draped horn bearer
layer = "gate"
for i in range(3):
    box(831, 706, 9 * i, 384 - i * 19, 294 - i * 35, 10, "ash", 0.064, 2)
for sign in [-1, 1]:
    x = 831 + sign * 141
    for i in range(6):
        box(x, 701, 30 + i * 32, 54, 175, 31.6, "limestone", 0, 2)
    for z in [26, 212]:
        box(x, 701, z, 70, 193, 17, "ash")
    niche(x, 749, 58, 17, 96)
arch(831, 701, 222, 114, 53, 175, "limestone", 13, 1.09)
arch(831, 746, 222, 108, 9, 12, "bronze", 17, 1.09)
for x in range(-105, 106, 21):
    bar((831 + x, 734, 22), (831 + x, 734, 222 + sqrt(114**2 - x * x) * 1.09), 5)
    for h in [85, 196]:
        turn(831 + x, 739, [(h - 4, 4), (h + 4, 4)], "brass", 8)
for h in [85, 196]:
    box(831, 736, h - 6, 225, 13, 12, "iron")
box(831, 741, 86, 42, 12, 49, "brass")
loop(831, 741, 140, 14, 21, "bronze", 5)
turn(831, 747, [(96, 6), (111, 3), (115, 7), (122, 4)], "void")
votives(830, 673, 28, 7, 74)
# Pleated shroud spills from the crown down the western side.
rings = []
for x, y, z, r in [
    (661, 654, 30, 154),
    (685, 650, 105, 119),
    (714, 650, 258, 83),
    (743, 665, 365, 96),
    (789, 680, 415, 84),
    (805, 688, 471, 63),
    (805, 688, 502, 25),
]:
    rings.append(
        [
            (
                x + cos(u) * (r + 9 * sin(15 * u)),
                y - 0.43 * sin(u) * (r + 8 * sin(15 * u)),
                z + 8 * sin(5 * u),
            )
            for u in (i * tau / 90 for i in range(90))
        ]
    )
loft(rings, "coalstone")
turn(808, 716, [(400, 24), (430, 45), (478, 33), (495, 15)], "void", 18)
for a in range(2):
    loop(808, 740, 441, 45 + a * 7, 49 + a * 7, "cloth", 8, 20)
for i in [-1, 1]:
    bar((808 + i * 23, 743, 483), (808 + i * 51, 749, 416), 3.5, "bronze")
for i in range(17):
    u = i * pi / 16
    x = 831 + 139 * cos(u)
    z = 222 + 153 * sin(u)
    bar((x, 746, z), (x, 750, z), 3.4, "brass")
for x in (690, 971):
    for z in (43, 189, 216):
        box(x, 750, z, 63, 6, 5, "bronze")
votives(686, 714, 235, 4, 19)
votives(960, 710, 235, 3, 21)
for x in (797, 820):
    turn(x, 738, [(442, 2), (450, 4), (454, 2)], "fire", 7)
for x in (752, 840):
    bar((x, 693, 449), (x, 705, 516), 5, "bronze")
    bar((x, 705, 516), (x + 14, 706, 530), 5, "brass")
bar((810, 742, 430), (990, 778, 390), 7, "brass", 12)
bar((959, 772, 397), (990, 778, 390), 11, "brass", 27)
bar((990, 778, 390), (994, 779, 389), 21, "void")
# Metal crown, cradled wick and the bearer's grip on the bell of the horn.
for i in range(11):
    u = tau * i / 11
    a, c = 808 + 34 * cos(u), 705 - 16 * sin(u)
    bar((a, c, 480), (a + 7 * cos(u), c, 516 + 10 * sin(i * 3.3)), 5, "iron", 3)
    bar((a, c, 491), (a, c, 496), 5.4, "brass")
turn(808, 704, [(484, 36), (498, 39), (502, 33), (505, 26)], "bronze", 20)
turn(808, 704, [(501, 7), (513, 11), (525, 5), (540, 0.7)], "fire")
for i in range(4):
    x = 870 + 7 * i
    bar((x, 763, 381), (x + 3, 758, 418 - i * 2), 5.2, "iron", 4.5)
    bar((x + 3, 758, 418 - i * 2), (x + 4, 751, 423 - i * 2), 4.5, "patina", 3)
bar((914, 704, 364), (881, 758, 389), 28, "iron", 18)
for i in range(13):
    loop(883 + 6 * i, 766 + i, 412 - 1.32 * i, 3, 9 + i * 0.15, "bronze", 1, 10)
lamp(806, 696, 500, 19)
# Foreground gallery
layer = "front"
for x, y in [(1174, 850), (1367, 742), (1560, 634), (1753, 526)]:
    box(x, y, -267, 58, 68, 293, "ash")
    box(x, y, -211, 120, 90, 23, "bronze")
    votives(x, y + 7, -188, 5, 36)
    arch(x + 96, y - 53, -151, 76, 25, 49, "ash", 13, 1.35)
    for i in range(7):
        z = rand(12, 34)
        u = x + i * 28
        v = y - i * 15.5
        box(u, v, -68, 41, 63, z + 68, "limestone", 0.835, 2)
        if i > 2:
            bar((u, v, 0), (u, v, z + 49), 7, "ash")
        if i > 2:
            box(u, v, z + 49, 42, 39, 12, "ash", 0.83)
votives(1530, 649, 80, 5)
pier(47, 738, 176, 903)
arch(707, 740, 377, 626, 84, 110, "ash", 45, 1, 23)
arch(707, 767, 377, 613, 14, 24, "bronze", 45, 1, 23)
chain(377, 736, 1022, 22)
lantern(377, 736, 552)
chain(1632, 650, 827, 17, 3)


# Processional banners are pinned at the old catwalks. Cuts run with the warp.
def pennant(x, y, z, width, length):
    bar((x - width * 0.63, y, z), (x + width * 0.63, y, z), 3.2, "patina")
    cuts = [rand(0.02, 0.11) for j in range(31)]
    for j in (3, 9, 11, 25):
        cuts[j] += rand(0.13, 0.25)

    def point(i, j):
        u, t = i / 30, j / 18
        return (
            x + (u - 0.5) * width + 12 * sin(4 * t) * t,
            y + 3.4 * sin(27 * u + t) + 4 * sin(11 * u - 2 * t) + t * 5,
            z - length * t + length * t**8 * (cuts[i] + 0.19 * abs(u - 0.5)),
        )

    pts = [point(i, j) for j in range(19) for i in range(31)]
    faces = [
        (a, a + 1, a + 32, a + 31)
        for j in range(18)
        for i in range(30)
        for a in [j * 31 + i]
    ]
    mesh(pts, faces, "pall")
    for i in [1, 2, 15, 28, 29]:
        for j in range(15):
            a, b = point(i, j), point(i, j + 1)
            bar((a[0], a[1] + 1, a[2]), (b[0], b[1] + 1, b[2]), 0.63, "seal", n=4)
    for h in (0.31, 0.36):
        loop(x + 4, y + 10, z - length * h, width * 0.245, width * 0.29, "seal", 1.25)
    for i in range(5):
        u = x + width * (i - 2) / 4.5
        bar((u, y - 2, z + 5), (u, y + 2, z - 8), 1.8, "brass")


def ruin(x, y, z):
    for j in range(16):
        a = rand(-pi, pi)
        r = rand(3, 19)
        xx = x + r * cos(a)
        yy = y + 0.5 * r * sin(a)
        turn(
            xx,
            yy,
            [(z, rand(3, 7)), (z + rand(2, 8), rand(1, 4))],
            "moss" if j % 3 else "vine",
            6,
            1.5,
        )


def wax_stream(x, y, z, span):
    for k in range(14):
        u = x + rand(-span, span)
        length = rand(7, 54)
        bar((u, y, z + 2), (u + 2, y + 0.5, z - length), rand(1.1, 4), "wax", 0.8, n=6)
        turn(
            u + 2,
            y + 0.5,
            [(z - length - 2, 1), (z - length, 1.4), (z - length + 2, 0.7)],
            "wax",
            6,
        )


layer = "base"
for x in (610, 665, 1106, 1160, 1230):
    wax_stream(x, 234, 134, 22)
for x in (563, 1259):
    for z, k in ((0, 56), (9, 52), (19, 45), (27, 42), (113, 45), (124, 49)):
        turn(x, 200, [(z, k), (z + (86 if z == 27 else 9), k * 0.94)], "weather", 9, 3)
    for z in (22, 110, 130):
        turn(x, 200, [(z, 48), (z + 4, 49)], "brass", 9)
    votives(x, 200, 135, 6, 26)
for i in range(36):
    u = i * tau / 36
    x, y = 905 + 347 * cos(u), 415 - 173.5 * sin(u)
    box(x, y, 1.2, 12, 11, 0.44, "patina", u + pi / 4)
    box(x, y, 1.8, 6, 6, 0.22, "brass", u + pi / 4)
for j in range(28):
    y = rand(356, 925)
    ruin(156 + y * 0.505, y, 3)
# Warm quarter-light from the ossuary below the parapet.
for x, y in ((1430, 809), (1600, 744), (1310, 942)):
    for i in range(3):
        box(x - 100, y + 30, -191 + i * 8, 168, 119, 9, "ash", 0.8)
    votives(x - 90, y + 39, -164, 9, 55)
    light(at(x - 90, y + 52, -101), (1, 0.39, 0.11), 54, 0.54)
# Tracery and suspended ribs set into the great arch.
layer = "front"
for j in range(11):
    u = pi * (0.68 + 0.029 * j)
    x = 707 + 651 * cos(u)
    z = 377 + 651 * sin(u)
    loop(x, 777, z, 26, 29, "patina", 2.7)
    for i in range(4):
        v = i * pi / 2
        loop(x + 12 * cos(v), 778, z + 12 * sin(v), 11, 11, "bronze", 2)
layer = "gate"
# A collar of overlapping plates frames the bearer.
for j in range(14):
    a = (j - 6.5) * 0.147
    x = 806 + 97 * sin(a)
    y = 723 + 37 * cos(a)
    z = 350 + 58 * abs(sin(a))
    bar((x, y, z), (806 + 58 * sin(a), y - 18, z + 57), 12, "coalstone", 8, n=8)
    bar((x, y + 5, z), (x + 2, y + 5, z + 17), 1.8, "patina")
for x in (684, 960):
    wax_stream(x, 753, 234, 17)
for i in range(8):
    angle = pi * (i + 0.5) / 8
    xx, zz = 831 + 138 * cos(angle), 222 + 151 * sin(angle)
    bar((xx, 751, zz - 11), (xx, 751, zz + 11), 1.4, "bronze")
    loop(xx, 752, zz, 5, 6, "patina", 1.4, 10)
# Warm pool framed by the bars, with a small wick in the recess.
votives(835, 699, 30, 8, 52)
light(at(834, 761, 73), (1, 0.44, 0.13), 47, 0.52)
layer = "front"
pennant(275, 622, 653, 71, 358)
pennant(1414, 729, 56, 78, 248)
pennant(1641, 605, 70, 49, 137)
for i in range(30):
    x = rand(1138, 1670)
    y = 850 - (x - 1174) * 0.555
    ruin(x, y, 25)
for x, y, z in [(1174, 850, 31), (1368, 741, 36), (1558, 637, 37)]:
    turn(x, y, [(z - 11, 28), (z - 7, 31), (z + 4, 32)], "weather", 8)
    votives(x, y, z + 4, 6, 30)
    wax_stream(x, y + 15, z + 3, 13)
for i in range(90):
    t = i / 89
    x = 12 + t * 446
    y = 720 - 7 * sin(pi * t)
    z = 834 - 122 * sin(pi * t)
    loop(x, y, z, 4 if i % 2 else 7, 4, "iron", 1.62, 9)
for i in range(4):
    x = 1190 + i * 193
    y = 857 - i * 108
    for h in range(4):
        arch(x + h * 45 + 22, y - h * 25 - 12, 4, 16, 5, 17, "weather", 9, 1.77)
        turn(
            x + h * 45 + 5,
            y - h * 25,
            [(0, 9), (7, 9), (12, 5), (33, 6), (41, 8)],
            "bronze",
            8,
        )
    arch(x + 87, y - 54, -155, 77, 9, 40, "bronze", 19, 1.29)

# Key and edge light, with localized reflected candle pools.
light((1, -3, 9), (1, 0.74, 0.58), 0.62, 0.22, "SUN")
light((-3, 6, 7), (0.46, 0.57, 1), 0.67, 0.36, "SUN")
light(at(1220, 657, 121), (1, 0.54, 0.24), 55, 0.7)
light(at(783, 822, 182), (1, 0.54, 0.24), 35, 0.8)
light(at(1030, 571, 380), (1, 0.62, 0.37), 100, 3.2, "AREA", at(1053, 469, 0))
objects = {}
for name, (vs, fs, ms) in groups.items():
    data = b.data.meshes.new(name)
    data.from_pydata(vs, [], fs)
    data.update()
    o = obj(name, data)
    objects[name] = o
    for m in mats.values():
        data.materials.append(m)
    for f, m in zip(data.polygons, ms):
        f.material_index = list(mats).index(m)
    bevel = o.modifiers.new("Chiselled edges", "BEVEL")
    bevel.width = 0.012
    bevel.segments = 2
    bevel.use_clamp_overlap = False
    bevel.affect = "EDGES"
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = 0.69
dest = root / "court"
dest.mkdir(exist_ok=True)
b.ops.file.pack_all()
b.ops.wm.save_as_mainfile(filepath=str(dest / "choir.blend"))
for key in (
    ["beauty"] if "--study" in sys.argv else sys.argv[sys.argv.index("--") + 1 :]
) or [
    "beauty",
    "base",
    "gate",
    "east",
    "west",
    "edge",
    "front",
]:
    for name, o in objects.items():
        o.visible_camera = key == "beauty" or name == key
    render(dest / (key + ".png"))
