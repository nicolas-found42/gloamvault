"""The ruined choir. Units are source pixels along the ground, height is unprojected."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from studio import *
from collections import defaultdict

random.seed(114)
rand = random.uniform
s.world.color = (0.105, 0.102, 0.18)
camera((0, 0, 0), 0, 1672, 941, 96)
s.cycles.samples = 20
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
material("glass", (0.28, 0.092, 0.036), glow=1.2)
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


def box(x, y, z, w, d, h, m="limestone", ang=0, chip=0):
    p = [
        (
            x + u * cos(ang) - v * sin(ang) + rand(-chip, chip),
            y - (v * cos(ang) + u * sin(ang)) * 0.5 + rand(-chip, chip) * 0.5,
        )
        for u, v in [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    ]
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
for j in range(32):
    x = 344 + j * 9.1
    y = 377 + j * 18
    box(x, y, -249, 50, 41, 248, "ash", 0.248)
    box(x, y, -6, 49, 40, 8, "limestone", 0.248, 2)
    if j % 6 == 2:
        votives(x, y, 2, 3, 12)
for i in range(10):
    x = 79 + i * 183
    box(x, 100, -265, 72, 126, 820, "night")
    arch(x + 91, 112, 85, 66, 21, 80, "ash", 13, 1.75)
    for j in (0, 1):
        bar((x - 18 + j * 36, 135, -255), (x - 18 + j * 36, 135, 392), 11, "ash")
    if i % 2:
        lantern(x + 91, 119, 1)
for x, y in [(110, 330), (199, 528), (317, 735), (1501, 852), (1255, 950)]:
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
    (1205, 245),
    (1265, 285),
    (1550, 330),
    (1660, 400),
    (1660, 460),
    (1490, 545),
    (1350, 625),
    (1200, 710),
    (1110, 790),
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
        box(x, y, -161, 84, 100, 157, "grout", -0.46365)
        box(
            x,
            y,
            -5,
            81,
            96,
            rand(4.4, 5.1),
            random.choice(["slate", "slate", "ash"]),
            -0.46365,
            0.88,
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
    if inside(x, y):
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
# Candle sanctuary
for dz, w, d, h, m in [
    (0, 742, 163, 17, "ash"),
    (17, 714, 146, 9, "bronze"),
    (26, 690, 134, 87, "ash"),
    (113, 727, 147, 13, "limestone"),
    (126, 742, 161, 8, "bronze"),
]:
    box(911, 193, dz, w, d, h, m)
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
    for k in range(5):
        bar(
            (x + rand(-18, 18), 185, 134),
            (x + rand(-22, 22), 187, rand(153, 214)),
            rand(4, 14),
            "fire" if k % 3 else "coal",
            1,
        )
for x in (593, 664, 699, 1125, 1177, 1230):
    votives(x, 224, 135, 9, 48)
for x in (660, 1127):
    votives(x, 240, 18, 5, 32)
light(at(911, 225, 174), (1, 0.24, 0.046), 255, 1.45)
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
loft(rings, "cloth")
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
turn(803, 684, [(499, 8), (517, 13), (545, 1)], "fire")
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
# Key and edge light, with localized reflected candle pools.
light((1, -3, 9), (1, 0.74, 0.58), 1.13, 0.22, "SUN")
light((-3, 6, 7), (0.46, 0.57, 1), 0.87, 0.36, "SUN")
light(at(1220, 657, 121), (1, 0.54, 0.24), 55, 0.7)
light(at(783, 822, 182), (1, 0.54, 0.24), 35, 0.8)
light(at(1030, 571, 380), (1, 0.62, 0.37), 205, 3.2, "AREA", at(1053, 469, 0))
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
for key in sys.argv[sys.argv.index("--") + 1 :] or [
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
