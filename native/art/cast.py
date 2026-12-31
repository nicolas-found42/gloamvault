"""Build an articulated travelling Keeper and the fallen verger. Bake true views in rows."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from studio import *

role = sys.argv[sys.argv.index("--") + 1]
dead = role == "enemy"
coat = "teal" if role == "mantle" else "cloth"
source = "enemy" if dead else "keeper"
cal = json.loads(
    Path(
        "development/painted-chapel/assets/motion-" + source + "/manifest.json"
    ).read_text()
)
directory = root / role
directory.mkdir(exist_ok=True)
rigCollection = b.data.collections.new("Dressed master")
s.collection.children.link(rigCollection)
bones = {}
verts = []
faces = []
uvs = []
colors = []
weights = {}
anchors = {}


def bone(name, p, q):
    bones[name] = (V(p), V(q))
    weights[name] = []


def surface(bone, mat, rings, n=20, folds=0, fray=0):
    # Rings run from hem to collar, measured in bone space.
    base = len(verts)
    for j, row in enumerate(rings):
        z, xr, yr, *d = row
        for i in range(n):
            u = tau * i / n
            r = 1 + folds * (sin(8 * u + z * 2) + 0.48 * sin(13 * u))
            weights[bone].append(len(verts))
            verts.append(
                (
                    xr * r * cos(u),
                    yr * r * sin(u) + (d[0] if d else 0),
                    z + (fray * (sin(5 * u) + 0.46 * sin(11 * u)) if not j else 0),
                )
            )
            if j:
                k = base + (j - 1) * n
                a = k + i
                c = k + (i + 1) % n
                faces.append((a, c, c + n, a + n))
                colors.append(mat)
                v = (j - 1) / (len(rings) - 1)
                t = j / (len(rings) - 1)
                uvs.append([(i / n, v), ((i + 1) / n, v), ((i + 1) / n, t), (i / n, t)])
    for j in [0, len(rings) - 1]:
        seq = list(range(base + j * n, base + (j + 1) * n))
        faces.append(seq if j else seq[::-1])
        colors.append(mat)
        uvs.append([(0.5, 0.5)] * n)


def ball(bone, mat, center, r, n=16):
    start = len(verts)
    surface(
        bone,
        mat,
        [
            (r[2] * sin(t * pi / 10), r[0] * cos(t * pi / 10), r[1] * cos(t * pi / 10))
            for t in range(-5, 6)
        ],
        n,
    )
    for i in range(start, len(verts)):
        verts[i] = V(verts[i]) + V(center)


def rod(bone, mat, p, q, r, r2=None, n=10):
    start = len(verts)
    d = V(q) - V(p)
    surface(bone, mat, [(0, r, r), (d.length, r2 or r, r2 or r)], n)
    for i in range(start, len(verts)):
        verts[i] = V(p) + d.to_track_quat("Z", "Y") @ V(verts[i])


def trim(bone, mat, z, x, y, r=0.013, dy=0):
    surface(
        bone, mat, [(z - r, x, y, dy), (z, x + r, y + r, dy), (z + r, x, y, dy)], 32
    )


bone("spine", (0, 0, 0.86), (0, 0, 1.52))
surface(
    "spine",
    "leather",
    [
        (0, 0.21, 0.14),
        (0.21, 0.17, 0.12),
        (0.46, 0.25, 0.16),
        (0.56, 0.23, 0.14),
        (0.63, 0.106, 0.09),
    ],
)
surface(
    "spine",
    "iron" if dead else coat,
    [(-0.42, 0.315, 0.268, 0.066), (-0.26, 0.26, 0.207, 0.038), (0.15, 0.18, 0.12)],
    40,
    0.075,
    0.113 if dead else 0.034,
)
trim("spine", "leather", 0.113, 0.213, 0.159, 0.041)
ball("spine", "brass", (0, -0.179, 0.11), (0.055, 0.026, 0.051))
ball("spine", "leather", (0.182, -0.11, 0.047), (0.084, 0.057, 0.09))
if dead:
    for j in range(5):
        for side in (-1, 1):
            rod(
                "spine",
                "bone",
                (0.01 * side, -0.164, 0.21 + j * 0.053),
                ((0.16 + 0.012 * j) * side, -0.09, 0.235 + j * 0.053),
                0.014,
                0.024,
            )
    rod("spine", "bone", (0, -0.167, 0.2), (0, -0.177, 0.49), 0.023)
else:
    surface(
        "spine",
        coat,
        [
            (0.34, 0.35, 0.232),
            (0.46, 0.34, 0.211),
            (0.55, 0.28, 0.191),
            (0.62, 0.13, 0.13),
        ],
        48,
        0.053,
        0.029,
    )
    trim("spine", "brass", 0.385, 0.354, 0.234, 0.008)
    ball("spine", "brass", (0, -0.226, 0.45), (0.05, 0.026, 0.05))
    rod("spine", "leather", (-0.19, -0.164, 0.14), (0.186, -0.23, 0.51), 0.032)
bone("cape", (0, 0.14, 1.435), (0, 0.2, 1.03))
length = 1.23 if role == "mantle" else 0.86
start = len(verts)
surface(
    "cape",
    "teal" if dead else coat,
    [(0, 0.22, 0.054), (0.25, 0.30, 0.088, -0.05), (length, 0.4, 0.094, -0.19)],
    48,
    0.1,
)
if dead:
    for j in range(48):
        x, y, z = verts[start + 96 + j]
        verts[start + 96 + j] = (x, y, z + 0.14 * sin(j * 1.7) + x * 0.64)
for i in [] if dead else [-1, 1]:
    rod(
        "cape",
        "brass",
        (0.12 * i, -0.06, 0.13),
        (0.29 * i, -0.26, length - 0.02),
        0.008,
    )
bone("head", (0, 0, 1.42), (0, 0, 1.83))
if dead:
    ball("head", "bone", (0, 0, 0.214), (0.169, 0.18, 0.193))
    ball("head", "bone", (0, -0.084, 0.075), (0.12, 0.117, 0.086))
    for side in [-1, 1]:
        ball("head", "void", (0.072 * side, -0.152, 0.216), (0.055, 0.042, 0.061))
        ball("head", "coal", (0.071 * side, -0.194, 0.208), (0.015, 0.009, 0.012))
        rod(
            "head",
            "iron",
            (0.13 * side, 0, 0.28),
            (0.245 * side, 0.028, 0.46 if side > 0 else 0.365),
            0.052,
            0.008,
        )
    for j in range(-3, 4):
        rod("head", "void", (0.025 * j, -0.198, 0.06), (0.025 * j, -0.20, 0.117), 0.006)
    ball("head", "void", (0, -0.182, 0.143), (0.023, 0.025, 0.032))
else:
    surface(
        "head",
        "hood",
        [
            (0, 0.235, 0.21),
            (0.08, 0.215, 0.213),
            (0.236, 0.192, 0.191),
            (0.35, 0.14, 0.152, 0.036),
            (0.406, 0.06, 0.091, 0.068),
            (0.419, 0.018, 0.04, 0.1),
        ],
        40,
        0.038,
        0.021,
    )
    ball("head", "void", (0, -0.141, 0.168), (0.144, 0.109, 0.166))
    ball("head", "leather", (0, -0.209, 0.101), (0.082, 0.035, 0.074))
    for side in [-1, 1]:
        rod(
            "head",
            "brass",
            (0.151 * side, -0.175, 0.078),
            (0.106 * side, -0.18, 0.295),
            0.012,
        )
        ball("head", "fire", (0.045 * side, -0.252, 0.176), (0.013, 0.009, 0.007))
    trim("head", coat, 0.012, 0.25, 0.236, 0.026)
for side in (-1, 1):
    k = str(side)
    upper = "arm" + k
    fore = "wrist" + k
    thigh = "hip" + k
    shin = "knee" + k
    foot = "boot" + k
    for name in [upper, fore, thigh, shin, foot]:
        bone(name, (0, 0, 0), (0, 0, 1))
    for name, L, r in [
        (upper, 0.32, 0.096),
        (fore, 0.285, 0.075),
        (thigh, 0.39, 0.118),
        (shin, 0.39, 0.084),
    ]:
        mat = "bone" if dead else ("leather" if name in (fore, shin) else coat)
        surface(
            name,
            mat,
            [
                (-0.043, r * 0.6, r * 0.6),
                (0.03, r, r),
                (L * 0.61, r * 0.84, r * 0.84),
                (L, r * 0.63, r * 0.63),
                (L + 0.024, r * 0.42, r * 0.42),
            ],
            16,
            0.053,
        )
        if name in (fore, shin):
            for f in (0.21, 0.32, 0.81):
                trim(name, "brass" if f == 0.81 else "iron", L * f, r * 0.92, r * 0.92)
    ball(foot, "leather", (0, -0.052, 0.001), (0.086, 0.161, 0.082))
    ball(fore, "leather", (0, 0, 0.297), (0.071, 0.077, 0.083))
    if role == "mantle" or (dead and side == 1):
        ball(upper, "iron", (0, 0, 0.052), (0.178, 0.171, 0.155))
        trim(upper, "brass", 0.115, 0.173, 0.166)
        if dead:
            for i in range(4):
                rod(
                    upper,
                    "bone",
                    (0.08, 0.04 * i - 0.065, 0.05),
                    (0.28, 0.12 * i - 0.18, -0.24 - i * 0.045),
                    0.043,
                    0.004,
                )
    anchors["toe" + k] = (foot, (0, -0.18, -0.04))
bone("grip", (0, 0, 0), (0, 0, 1))
L = 0.94 if dead else 0.59
rod("grip", "leather", (0, 0, -0.155), (0, 0, 0.11), 0.029)
rod("grip", "brass", (-0.12, 0, 0.09), (0.12, 0, 0.09), 0.026)
ball("grip", "brass", (0, 0, -0.16), (0.046,) * 3)
surface(
    "grip",
    "silver",
    [
        (0.11, 0.053, 0.014),
        (0.2, 0.079, 0.024),
        (0.84 * L, 0.04, 0.018, -0.02),
        (L, 0.002, 0.002, -0.086),
    ],
    4,
)
rod("grip", "brass", (0, 0.021, 0.12), (0, 0.01, L * 0.64), 0.009)
anchors["bladeGrip"] = ("grip", (0, 0, 0))
anchors["bladeTip"] = ("grip", (0, -0.086, L))
bone("lamp", (0, 0, 0), (0, 0, 1))
if not dead:
    anchors["lantern"] = ("lamp", (0, 0, -0.26))
    for side in (-1, 1):
        rod("lamp", "brass", (0, 0, 0), (0.077 * side, 0, -0.137), 0.014)
    surface(
        "lamp",
        "brass",
        [
            (-0.45, 0.013, 0.013),
            (-0.39, 0.114, 0.114),
            (-0.35, 0.106, 0.106),
            (-0.17, 0.106, 0.106),
            (-0.16, 0.139, 0.139),
            (-0.094, 0.034, 0.034),
        ],
        8,
    )
    surface("lamp", "fire", [(-0.347, 0.112, 0.112), (-0.18, 0.112, 0.112)], 8)
    for i in range(8):
        x = 0.115 * cos(i * pi / 4)
        y = 0.115 * sin(i * pi / 4)
        rod("lamp", "iron", (x, y, -0.36), (x, y, -0.163), 0.011)
    for z in [-0.35, -0.18]:
        trim("lamp", "brass", z, 0.117, 0.117, 0.009)
mesh = b.data.meshes.new("Fitted equipment and body")
mesh.from_pydata(verts, [], faces)
mesh.update()
body = obj("Vesture", mesh, rigCollection)
for mat in mats.values():
    mesh.materials.append(mat)
uv = mesh.uv_layers.new()
for poly, mat, coords in zip(mesh.polygons, colors, uvs):
    poly.material_index = list(mats).index(mat)
    poly.use_smooth = len(poly.vertices) == 4 and mat != "silver"
    for j, co in zip(poly.loop_indices, coords):
        uv.data[j].uv = co
arm = obj("Processional rig", b.data.armatures.new("Keeper"), rigCollection)
b.context.view_layer.objects.active = arm
b.ops.object.mode_set(mode="EDIT")
for name in bones:
    boneData = arm.data.edit_bones.new(name)
    boneData.head = (0, 0, 0)
    boneData.tail = (0, 0.14, 0)
b.ops.object.mode_set(mode="POSE")
b.ops.object.mode_set(mode="OBJECT")
for name, ids in weights.items():
    if ids:
        body.vertex_groups.new(name=name).add(ids, 1, "REPLACE")
body.modifiers.new("Rig", "ARMATURE").object = arm


def rz(a):
    return M.Rotation(a, 4, "Z")


def rx(a):
    return M.Rotation(a, 4, "X")


def tr(p):
    return M.Translation(V(p))


def between(p, q):
    v = q - p
    return tr(p) @ V((0, 0, 1)).rotation_difference(v).to_matrix().to_4x4()


def pose(action, t):
    walk = action == "walk"
    fall = t if action == "fall" else 0
    hurt = sin(pi * t) if action == "hurt" else 0
    dodge = sin(pi * t) if action == "dodge" else 0
    strike = action == "strike"
    wind = min(1, t / 0.22) * max(0, min(1, (0.31 - t) / 0.09)) if strike else 0
    sweep = (
        max(0, min(1, (t - 0.22) / 0.16)) * max(0, min(1, (1 - t) / 0.55))
        if strike
        else 0
    )
    step = cos(t * tau) if walk else 0
    bob = 0.032 * abs(sin(t * tau)) if walk else 0.012 * cos(t * tau)
    lean = (
        0.21 * hurt
        + 0.12 * wind
        - 0.31 * sweep
        - 0.49 * dodge
        - (0.31 if dead else 0.066)
    )
    turn = -0.85 * wind + 0.88 * sweep + 0.12 * step
    pelvis = V(
        (
            0.046 * step,
            -0.15 * sweep,
            0.85 + bob - 0.24 * dodge - 0.2 * min(1, fall * 3),
        )
    )
    torso = tr(pelvis) @ rz(turn) @ rx(lean)
    transforms = {
        "spine": torso,
        "head": torso @ tr((0, 0, 0.565)) @ rz(-0.65 * turn) @ rx(-lean * 0.65),
        "cape": torso
        @ tr((0, 0.117, 0.534))
        @ rx(pi + 0.28 + 0.13 * step + 0.58 * dodge),
    }
    for side in [-1, 1]:
        k = str(side)
        # Right grip carries the knife, opposite hand suspends the lantern.
        attack = side < 0
        shoulder = torso @ V((0.244 * side, 0, 0.475))
        hand = pelvis + V(
            (
                side * (0.425 + 0.12 * dodge),
                -0.195 + 0.18 * step * side,
                0.124 + 0.05 * side * step,
            )
        )
        if attack:
            hand += V(
                (
                    -0.19 * wind + 0.42 * sweep,
                    0.24 * wind - 0.56 * sweep,
                    0.68 * wind + 0.23 * sweep + 0.19 * hurt,
                )
            )
            if strike and 0.25 <= t <= 0.34:
                hand.x -= 0.09
        else:
            hand += V((0.075, 0.14 * sweep, 0.15 + 0.08 * dodge))
        delta = hand - shoulder
        if delta.length > 0.602:
            hand = shoulder + delta.normalized() * 0.602

        def joint(a, c, u, L):
            v = c - a
            n = v.normalized()
            aim = V(u)
            return (a + c) * 0.5 + (aim - n * n.dot(aim)).normalized() * sqrt(
                max(0.0001, L * L - v.length_squared * 0.25)
            )

        elbow = joint(shoulder, hand, (0.5 * side, 0.65, -1), 0.31)
        transforms["arm" + k] = between(shoulder, elbow) @ M.Diagonal(
            (1, 1, (elbow - shoulder).length / 0.32, 1)
        )
        transforms["wrist" + k] = between(elbow, hand) @ M.Diagonal(
            (1, 1, (hand - elbow).length / 0.297, 1)
        )
        if attack:
            aim = V(
                (
                    -0.31 + 0.56 * sweep,
                    -0.82 + 0.94 * wind,
                    -0.38 + 1.36 * wind + 0.73 * sweep,
                )
            )
            transforms["grip"] = between(hand, hand + aim)
        else:
            transforms["lamp"] = tr(hand) @ rx(step * 0.17 + 0.33 * dodge)
        hip = pelvis + V((side * 0.108, 0, 0))
        u = (t + (0.5 if side > 0 else 0)) % 1
        travel = 1.44 * (u - 0.25) if u <= 0.5 else 0.36 * cos(tau * (u - 0.5))
        lift = max(0, -sin(tau * u)) * 0.155 if walk else 0
        foot = V(
            (
                side * (0.136 + 0.14 * dodge + 0.1 * fall),
                travel if walk else side * (0.127 + 0.14 * sweep + 0.17 * dodge),
                0.083 + lift,
            )
        )
        knee = joint(hip, foot, (side * 0.17, -1, 0), 0.411)
        transforms["hip" + k] = between(hip, knee) @ M.Diagonal(
            (1, 1, (knee - hip).length / 0.39, 1)
        )
        transforms["knee" + k] = between(knee, foot) @ M.Diagonal(
            (1, 1, (foot - knee).length / 0.39, 1)
        )
        transforms["boot" + k] = tr(foot) @ rz(0.125 * side) @ rx(lift * 2)
    # The fall rotates about the hips; support the lowest point of the dressed silhouette.
    if fall:
        # Collapse the arms with the shoulders, lay the blade along the floor
        # and fold the cape back over the torso instead of balancing on the grip.
        settle = min(1, fall * 1.5)
        transforms["cape"] = (
            torso @ tr((0, 0.117, 0.534)) @ rx(pi + 0.28 - 0.46 * settle)
        )
        for side in [-1, 1]:
            k = str(side)
            shoulder = torso @ V((0.244 * side, 0, 0.475))
            wrist = transforms["grip" if side < 0 else "lamp"].translation
            hand = wrist.lerp(shoulder + V((side * 0.365, 0.08, -0.422)), settle)
            elbow = joint(shoulder, hand, (side, 0.75, 0), 0.31)
            transforms["arm" + k] = between(shoulder, elbow) @ M.Diagonal(
                (1, 1, (elbow - shoulder).length / 0.32, 1)
            )
            transforms["wrist" + k] = between(elbow, hand) @ M.Diagonal(
                (1, 1, (hand - elbow).length / 0.297, 1)
            )
            if side < 0:
                direction = transforms["grip"].to_3x3() @ V((0, 0, 1))
                transforms["grip"] = between(
                    hand, hand + direction.lerp(V((-0.85, 0.06, -0.5)), settle)
                )
            else:
                transforms["lamp"] = tr(hand) @ rz(-1.28 * settle)
        rot = rx(min(1, fall * 1.19) ** 1.6 * 1.53)
        transforms = {k: rot @ v for k, v in transforms.items()}
        low = min(
            (transforms[k] @ V(verts[j])).z for k, ids in weights.items() for j in ids
        )
        transforms = {k: tr((0, 0, -low)) @ v for k, v in transforms.items()}
    return transforms


camera((0, 0, 0.95), pi / 4, 512 * 8, 512, 96)
light((2, -3, 6), (1, 0.72, 0.46), 3, 0.45, "SUN")
light((-3, 2, 4), (0.48, 0.72, 1), 4, 0.5, "SUN")
light((1, -1, 1), (1, 0.91, 0.71), 1.12, 0.75, "SUN")
s.collection.children.unlink(rigCollection)
instances = []
for i, d in enumerate(cal["directions"]):
    inst = obj("View " + str(i), None)
    inst.instance_type = "COLLECTION"
    inst.instance_collection = rigCollection
    inst.matrix_world = tr(V(cal["camera"]["right"]) * ((i - 3.5) * 512 / 96)) @ rz(
        d["sourceRotation"]
    )
    instances.append(inst)
rows = []
from bpy_extras.object_utils import world_to_camera_view


def pixel(point, i):
    p = world_to_camera_view(s, s.camera, point)
    return [round(p.x * 4096 - 512 * i, 4), round((1 - p.y) * 512, 4)]


b.context.view_layer.update()
for name, clip in cal["clips"].items():
    for phase in clip["phases"]:
        idx = len(rows) + 1
        trans = pose(name, phase)
        for key, matrix in trans.items():
            p = arm.pose.bones[key]
            p.matrix_basis = matrix
            for attr in ["location", "rotation_quaternion", "scale"]:
                p.keyframe_insert(attr, frame=idx)
        row = []
        for i, inst in enumerate(instances):
            points = {
                key: pixel(inst.matrix_world @ trans[bone] @ V(pos), i)
                for key, (bone, pos) in anchors.items()
            }
            points["pivot"] = pixel(inst.matrix_world.translation, i)
            row.append(points)
        rows.append((name, phase, row))
s.frame_end = len(rows)
s.frame_set(1)
(directory / "points.json").write_text(json.dumps(rows))
b.ops.file.pack_all()
b.ops.wm.save_as_mainfile(filepath=str(directory / "master.blend"))
s.render.use_persistent_data = True
for i in range(len(rows)):
    if "--fall" in sys.argv and rows[i][0] != "fall":
        continue
    s.frame_set(i + 1)
    render(directory / f"{i:02}.png")
    if "--sample" in sys.argv:
        break
