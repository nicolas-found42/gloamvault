"""Pack lossless, registered crops. Reject clipping or movement of the root."""

from pathlib import Path
from PIL import Image
import json, hashlib, math, sys

root = Path(".scratch/bake")
out = Path(".scratch/package")
out.mkdir(exist_ok=True)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def export(role):
    src = root / role
    ref = json.loads(
        Path(
            "development/painted-chapel/assets/motion-"
            + ("enemy" if role == "enemy" else "keeper")
            + "/manifest.json"
        ).read_text()
    )
    dest = out / role
    dest.mkdir(exist_ok=True)
    data = {
        k: ref[k]
        for k in [
            "format",
            "bodyPixels",
            "camera",
            "directions",
            "contactPhase",
            "strideMetres",
        ]
    }
    data.update(
        role=role,
        sourceFrames=0,
        sourceScriptSha256=sha(Path(__file__).with_name("cast.py")),
        sourceProvenance={
            "meshAndAnimation": "Gloamvault original articulated master",
            "calibration": "Gloamvault Vigil 5160c41",
        },
        sheets=[],
        clips={},
    )
    for key, clip in ref["clips"].items():
        data["clips"][key] = dict(
            duration=clip["duration"],
            phases=clip["phases"],
            frames=[[] for _ in range(8)],
        )
    pages = []
    rows = []
    frames = []
    for row, (action, phase, points) in enumerate(
        json.loads((src / "points.json").read_text())
    ):
        strip = Image.open(src / f"{row:02}.png").convert("RGBA")
        assert strip.size == (4096, 512)
        for i, anchors in enumerate(points):
            assert math.dist(anchors["pivot"], ref["camera"]["rootPivot"]) < 0.01
            im = strip.crop((i * 512, 0, i * 512 + 512, 512))
            x, y, r, b = im.getbbox()
            assert min(x, y, 512 - r, 512 - b) > 1, (role, row, i, x, y, r, b)
            image = im.crop((x - 1, y - 1, r + 1, b + 1))
            frame = {
                k: [round(u - x + 1, 4), round(v - y + 1, 4)]
                for k, (u, v) in anchors.items()
            }
            frame["toeAnchors"] = {"L": frame.pop("toe1"), "R": frame.pop("toe-1")}
            data["clips"][action]["frames"][i].append(frame)
            frames.append((image, frame))
            data["sourceFrames"] += 1

    # Each trim already has a one-texel transparent border. Search for a
    # shelf width that minimizes GPU residency, without changing a single pixel.
    def layout(width):
        shelves = []
        places = []
        heights = []
        for image, frame in sorted(frames, key=lambda p: -p[0].height):
            w, h = image.size
            fit = next((r for r in shelves if r[2] + w <= width and h <= r[3]), None)
            if fit is None:
                if not heights or heights[-1] + h > 2048:
                    heights.append(0)
                fit = [len(heights) - 1, heights[-1], 0, h]
                shelves.append(fit)
                heights[-1] += h
            p, y, x, _ = fit
            places.append((image, frame, p, x, y))
            fit[2] += w
        return sum(heights) * width, width, heights, places

    _, width, heights, places = min(
        (layout(w) for w in range(800, 2049, 16)), key=lambda result: result[0]
    )
    pages = [Image.new("RGBA", (width, h)) for h in heights]
    for image, frame, p, x, y in places:
        pages[p].paste(image, (x, y))
        frame.update(sheet=p, rect=[x, y, image.width, image.height])
    for f in dest.glob(role + "-*.png"):
        f.unlink()
    assert len(frames) == 328
    for i, page in enumerate(pages):
        name = f"{role}-{i:02}.png"
        file = dest / name
        page = page.crop((0, 0, page.width, page.getbbox()[3] + 1))
        page.save(file)
        data["sheets"].append(
            dict(
                file=name,
                width=page.width,
                height=page.height,
                decodedBytes=page.width * page.height * 4,
                bytes=file.stat().st_size,
                sha256=sha(file),
            )
        )
    data["decodedBytes"] = sum(p["decodedBytes"] for p in data["sheets"])
    (dest / "manifest.json").write_text(json.dumps(data, separators=(",", ":")))
    print(role, len(frames), data["decodedBytes"] / 2**20, "MiB")


for actor in sys.argv[1:]:
    export(actor)
