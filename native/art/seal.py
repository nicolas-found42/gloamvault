from pathlib import Path
import json, hashlib

root = Path(".scratch/package")
import sys

for actor in sys.argv[1:] or ["keeper", "enemy", "mantle"]:
    path = root / actor
    data = json.loads((path / "manifest.json").read_text())
    with (path / "atlas.txt").open("w") as f:
        print(len(data["sheets"]), data["bodyPixels"], file=f)
        for s in data["sheets"]:
            print(s["file"], s["width"], s["height"], file=f)
        for d in data["directions"]:
            print(d["stridePixels"], file=f)
        for name, clip in data["clips"].items():
            print(name, clip["duration"], len(clip["phases"]), *clip["phases"], file=f)
            for direction in clip["frames"]:
                for frame in direction:
                    print(
                        frame["sheet"],
                        *frame["rect"],
                        *frame["pivot"],
                        *frame.get("lantern", [0, 0]),
                        *frame["bladeGrip"],
                        *frame["bladeTip"],
                        file=f,
                    )
with (root / "inventory.txt").open("w") as f:
    for path in sorted(root.rglob("*")):
        if path.is_file() and path.name != "inventory.txt":
            print(
                hashlib.sha256(path.read_bytes()).hexdigest(),
                path.relative_to(root),
                sep="  ",
                file=f,
            )
