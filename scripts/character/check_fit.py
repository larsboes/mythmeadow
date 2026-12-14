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
    collisions = []
    for pose in manifest["poses"]:
        vertices = np.fromfile(directory / f"{pose}.bin", dtype=np.float32).reshape(-1, 3)
        if len(vertices) != cuts[-1] or not np.isfinite(vertices).all():
            raise ValueError(f"{pose}: invalid posed vertices")
        trees = {}
        for points, group in zip(np.split(vertices, cuts[:-1]), groups, strict=True):
            tree = BVHTree.FromPolygons(points, group["faces"], all_triangles=True)
            trees.setdefault(group["binding"], []).append(tree)
        for a, b in pairs:
            for first in trees[a]:
                for second in trees[b]:
                    hits = first.overlap(second)
                    if hits:
                        collisions.append(f"{pose}: {a} crosses {b} at {len(hits)} triangle pairs")
                    checks += 1
    if collisions:
        raise ValueError("\n".join(collisions))
    print(f"{manifest['name']}: {checks} clearance checks across {len(manifest['poses'])} poses")


if __name__ == "__main__":
    check(Path(sys.argv[sys.argv.index("--") + 1]))
