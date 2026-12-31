"""Author non-destructive tonal masters and package registered layers and atlas metadata."""

import subprocess, json, hashlib, math, shutil
from pathlib import Path
from PIL import Image
import numpy as np

src = Path(".scratch/bake/court")
out = Path(".scratch/package")
out.mkdir(exist_ok=True)
layers = {}
for layer in ["base", "west", "east", "edge", "gate", "front"]:
    p = src / (layer + ".pcraft")
    subprocess.run(
        [
            "photocraft-cli",
            "run",
            src / (layer + ".png"),
            "--cmd",
            "image.adjustments.curves",
            "--params",
            json.dumps(
                {
                    "points": [[0, 4], [35, 42], [95, 95], [189, 176], [255, 250]],
                    "blue": [[0, 9], [81, 93], [180, 179], [255, 248]],
                    "red": [[0, 3], [128, 126], [255, 250]],
                }
            ),
            "--cmd",
            "filter.sharpen.unsharpMask",
            "--params",
            '{"amount":38,"radius":0.9,"threshold":6}',
            "--out",
            p,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    subprocess.run(
        ["photocraft-cli", "convert", p, out / (layer + ".png")],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    file = out / (layer + ".png")
    im = Image.open(file).convert("RGBA")
    x, y, r, b = im.getbbox()
    layers[layer] = [x, y, r - x, b - y]
    im.crop((x, y, r, b)).save(file)
(out / "layers.txt").write_text(
    "".join(f"{k} {x} {y} {w} {h}\n" for k, (x, y, w, h) in layers.items())
)
# Smooth and additive falloffs are sampled by the sprite compositor.
Y, X = np.mgrid[-1:1:256j, -1:1:256j]
for name, mask in [
    ("halo", np.maximum(0, 1 - np.sqrt(X * X + Y * Y)) ** 2.35),
    ("shade", np.maximum(0, 1 - X * X - Y * Y) ** 1.5),
]:
    tex = np.full((256, 256, 4), 255, np.uint8)
    tex[:, :, 3] = (255 * mask).round()
    Image.fromarray(tex).save(out / (name + ".png"))
for f in ["court.txt", "scene.json"]:
    shutil.copy(".scratch/proof/" + f, out / f)
