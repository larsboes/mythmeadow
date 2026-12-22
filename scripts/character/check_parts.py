"""Count skin vertices that show through a cover in posed samples (#32 modular combination check), offline.

Run inside Blender: `check_parts.py <directory>`. The directory holds `parts.json` with each group's name, vertex
count and triangles, the pairs to test as [skin, cover], and the sample names; and `<sample>.bin` with the float32
positions of every group in order.

For each pair it counts skin vertices that show through: within REACH of the cover's surface and more than
DEPTH outside it, along the cover's normal at the nearest point, away from the cover's open edges, and not under any
other cover in the list. Seams where skin runs under a collar or into an armhole stay inside the cover; skin beside a
collar, cuff, rim or hem lies next to an open edge; skin outside a pouch but under the skirt lies under another cover.
None of them count. Writes `pokes.json` with the count per sample and pair. It never
raises: the caller compares the counts with a baseline.
"""

import json
import sys
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_fit import mesh


# Model units: how close a skin vertex must be to a cover to count as covered, and how far outside it shows.
REACH = .03
DEPTH = .002


def open_edges(points, faces):
    """Vertices on edges that only one triangle uses: the rims, collars, cuffs and hems of a cover."""
    edges = np.sort(np.array([e for a, b, c in faces for e in ((a, b), (b, c), (c, a))]), axis=1)
    unique, counts = np.unique(edges, axis=0, return_counts=True)
    return points[np.unique(unique[counts == 1])]


def sides(skin, tree, low, high, rim):
    """Per skin vertex: 1 when it lies more than DEPTH outside the cover's nearest surface, -1 when it lies under
    the cover within REACH, 0 when it is out of reach."""
    side = np.zeros(len(skin), dtype=np.int8)
    near = np.flatnonzero(np.all((skin >= low - REACH) & (skin <= high + REACH), axis=1))
    for i in near:
        location, normal, _, distance = tree.find_nearest(skin[i], REACH)
        if location is None:
            continue
        nearest = np.array(location)
        outside = distance > DEPTH and (skin[i] - nearest) @ np.array(normal) > DEPTH
        beside_edge = len(rim) and np.min(np.linalg.norm(rim - nearest, axis=1)) < REACH
        side[i] = (0 if beside_edge else 1) if outside else -1
    return side


def main():
    directory = Path(sys.argv[sys.argv.index("--") + 1])
    manifest = json.loads((directory / "parts.json").read_text())
    groups = manifest["groups"]
    cuts = np.cumsum([group["count"] for group in groups])
    index = {group["name"]: i for i, group in enumerate(groups)}
    result = {}
    for sample in manifest["samples"]:
        vertices = np.fromfile(directory / f"{sample}.bin", dtype=np.float32).reshape(-1, 3)
        if len(vertices) != cuts[-1] or not np.isfinite(vertices).all():
            raise ValueError(f"{sample}: invalid posed vertices")
        points = np.split(vertices, cuts[:-1])
        trees, rims = {}, {}
        counts = {}
        covers = {}
        for a, b in manifest["pairs"]:
            if b not in trees:
                trees[b] = mesh(points[index[b]], groups[index[b]]["faces"])
                rims[b] = open_edges(points[index[b]], groups[index[b]]["faces"])
            cover = points[index[b]]
            covers.setdefault(a, {})[b] = sides(points[index[a]], trees[b], cover.min(axis=0), cover.max(axis=0), rims[b])
        for a, by_cover in covers.items():
            for b, side in by_cover.items():
                under_other = np.zeros(len(side), dtype=bool)
                for other, other_side in by_cover.items():
                    if other != b:
                        under_other |= other_side < 0
                hits = int(np.count_nonzero((side > 0) & ~under_other))
                if hits:
                    counts[f"{a} / {b}"] = hits
        result[sample] = counts
    (directory / "pokes.json").write_text(json.dumps(result, indent=1) + "\n")
    print(f"{manifest['name']}: {len(manifest['pairs'])} pairs across {len(manifest['samples'])} samples")


if __name__ == "__main__":
    main()
