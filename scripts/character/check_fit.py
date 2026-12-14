"""Check the quantized, posed garment surfaces, not just the Blender rest pose."""

import json
from pathlib import Path
import sys

from mathutils.bvhtree import BVHTree
import numpy as np


def check(directory):
    manifest = json.loads((directory / "fit.json").read_text())
    groups = manifest["topology"]
    cuts = np.cumsum([group["count"] for group in groups])
    # Some meshes meet on purpose, such as the top of a stocking and the thigh.
    # Check only pairs that must move freely past one another.
    pairs = [("skirt", "leg"), ("skirt", "arm"), ("waves", "arm")]
    if manifest["name"] == "mira-promenade":
        pairs.extend([("bag", "arm"), ("bag", "skirt")])
    else:
        pairs.extend([("waves", "skirt"), ("skirt", "boot")])
    checks = 0
    errors = []
    for pose in manifest["poses"]:
        vertices = np.fromfile(directory / f"{pose}.bin", dtype=np.float32).reshape(-1, 3)
        if len(vertices) != cuts[-1] or not np.isfinite(vertices).all():
            raise ValueError(f"{pose}: invalid posed vertices")
        trees, panels = {}, {}
        for points, group in zip(np.split(vertices, cuts[:-1]), groups, strict=True):
            tree = BVHTree.FromPolygons(points, group["faces"], all_triangles=True)
            trees.setdefault(group["binding"], []).append(tree)
            if group.get("panel"):
                panels[group["panel"]] = tree, points, group["faces"]
        if manifest["name"] == "mei-faire":
            # The sleeve heads must meet the cardigan on both sides, even on a backswing.
            sleeve, points, faces = panels["sleeves"]
            seams = sleeve.overlap(panels["blouse"][0])
            # Ignore contacts below the sleeve caps, such as a cuff grazing the waist.
            cap = points[:, 1].max() - .12
            sides = {np.sign(points[faces[i][0], 0]) for i, _ in seams if points[faces[i][0], 1] > cap}
            if sides != {-1, 1}:
                errors.append(f"{pose}: detached cardigan sleeve")
            checks += 2
        for a, b in pairs:
            for first in trees[a]:
                for second in trees[b]:
                    hits = first.overlap(second)
                    if hits:
                        errors.append(f"{pose}: {a} crosses {b} at {len(hits)} triangle pairs")
                    checks += 1
    if errors:
        raise ValueError("\n".join(errors))
    print(f"{manifest['name']}: {checks} fit checks across {len(manifest['poses'])} poses")


if __name__ == "__main__":
    check(Path(sys.argv[sys.argv.index("--") + 1]))
