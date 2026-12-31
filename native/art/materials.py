"""Make the reusable base materials, and UV-painted wear for the turned garment hems."""

import subprocess as sp, json, xml.etree.ElementTree as ET
from pathlib import Path

root = Path(".scratch/bake").resolve()
root.mkdir(exist_ok=True, parents=True)


def run(*args):
    sp.run(list(map(str, args)), check=True, stdout=sp.DEVNULL)


palette = {
    "limestone": ("857575", 0.68, 0),
    "iron": ("373342", 0.44, 0.75),
    "brass": ("c68645", 0.32, 0.72),
    "cloth": ("644448", 0.92, 0),
    "leather": ("4a2a23", 0.56, 0),
    "bone": ("dec59e", 0.69, 0),
    "teal": ("23485a", 0.76, 0),
    "hood": ("ded0af", 0.86, 0),
    "slate": ("574c55", 0.27, 0),
}
for name, (rgb, rough, metal) in palette.items():
    d = root / name
    d.mkdir(exist_ok=True)
    f = d / (name + ".sbs")
    run("materialcraft-cli", "new", "pbr", f, "--size", "256", "--name", name)
    tree = ET.parse(f)
    vals = tree.findall(".//constantValueFloat4")

    def value(i, v):
        vals[i].set("v", " ".join(str(x) for x in v) + " 1")

    value(0, [round(((x / 255 + 0.055) / 1.055) ** 2.4, 6) for x in bytes.fromhex(rgb)])
    value(2, [rough] * 3)
    value(3, [metal] * 3)
    tree.write(f, encoding="utf-8", xml_declaration=True)
    run(
        "materialcraft-cli",
        "export",
        f,
        d,
        "--profile",
        "maps",
        "--normal-format",
        "opengl",
        "--size",
        256,
    )
    if name not in ["cloth", "teal", "hood", "leather"]:
        continue
    # Turned surfaces use U around the body, V along the length.
    steps = []

    def add(id, **params):
        steps.append(dict(id=id, params=params))

    for channel in ["basecolor", "roughness", "metallic", "normal"]:
        add("resource.import", path=str(d / (channel + ".png")))
    add("layer.add.fill", name="Undyed ground")
    for channel in ["baseColor", "roughness", "metallic", "normal"]:
        add("layer.fill.set", channel=channel, image=channel.lower() + ".png")
    add("layer.add.paint", name="Sun wear and abraded hem")
    add("tool.material", channel="baseColor", color="#daa865", solo=True)
    add("tool.brush", size=5, opacity=42, hardness=24, jitterSize=16)
    add(
        "tool.strokeUv",
        points=[[0.01, 0.06], [0.35, 0.04], [0.66, 0.065], [0.99, 0.048]],
    )
    add("tool.brush", size=1, opacity=88, hardness=87)
    for i in range(30):
        add("tool.strokeUv", points=[[(i + 0.15) / 30, 0.08], [(i + 0.7) / 30, 0.087]])
    project = d / (name + ".tcraft")
    recipe = d / "paint.json"
    recipe.write_text(
        json.dumps(dict(open="builtin:plane", steps=steps, save=str(project)))
    )
    run("texturecraft-cli", "batch", recipe)
    run(
        "texturecraft-cli",
        "export",
        project,
        d / "worn",
        "--size",
        256,
        "--format",
        "png",
    )
