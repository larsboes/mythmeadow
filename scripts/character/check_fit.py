"""Check the quantized game poses. Diagnostic probes never change the measured surfaces or the verdict."""

import json
import sys
from pathlib import Path

import numpy as np
from mathutils.bvhtree import BVHTree


def mesh(points, faces):
    return BVHTree.FromPolygons(points, faces, all_triangles=True)


def probe(a, b, groups, load, poses, worst):
    """Try one rest-space displacement field on copies of every posed pair, worst first."""
    binding = groups[a]["binding"]
    if binding not in ("waves", "skirt"):
        return None
    rest = load("original-rest")[a]
    y = rest[:, 1]
    height = float(np.ptp(y))
    if not height:
        return None
    # Anchor the top quarter. Never recommend moving the whole part away from its seam.
    fall = np.clip((y.max() - y) / height - .25, 0., .75) / .75
    weight = fall * fall * (3 - 2 * fall)
    moves = ([("back", 2, -1), ("forward", 2, 1)] if binding == "waves"
             else [("deeper", 2, np.sign(rest[:, 2])), ("wider", 0, np.sign(rest[:, 0]))])
    candidates = [(direction, axis, sign * weight * height * fraction)
                  for fraction in (.01, .025, .05, .1) for direction, axis, sign in moves]
    for pose in sorted(poses, key=lambda pose: pose != worst):
        points = load(pose)
        obstacle = mesh(points[b], groups[b]["faces"])
        clear = []
        for candidate in candidates:
            _, axis, offsets = candidate
            trial = points[a].copy()
            trial[:, axis] += offsets
            if not mesh(trial, groups[a]["faces"]).overlap(obstacle):
                clear.append(candidate)
        if not clear:
            return None
        candidates = clear
    direction, _, offsets = candidates[0]
    return {"direction": direction, "maxOffset": round(float(np.max(np.abs(offsets))), 5),
            "pairSamplesCleared": len(poses)}


def diagnose(worst, groups, load, poses):
    """Map the same triangle IDs back to the original rest pose for editing the generator."""
    rest = load("original-rest")
    reports = []
    for (a, b), record in worst.items():
        first, second = groups[a], groups[b]
        indices = np.asarray(first["faces"])[record.pop("triangles")]
        triangles = rest[a][indices]
        vertices = triangles.reshape(-1, 3)
        low, high = vertices.min(axis=0), vertices.max(axis=0)
        record["restBounds"] = [low.tolist(), high.tolist()]
        record["panels"] = [group.get("panel") or group["binding"] for group in (first, second)]
        # A long cross-section edge is a clue, not proof: inspect the topology before editing.
        span = np.ptp(rest[a][:, [0, 2]], axis=0)
        across = np.ptp(triangles[:, :, [0, 2]], axis=1)
        if first["binding"] in ("skirt", "coat") and np.any((span > 0) & (across > .5 * span)):
            record["hint"] = f"Long triangles span the {first['binding']}. Inspect hem and lining caps before changing flare."
        else:
            record["probe"] = probe(a, b, groups, load, poses, record["worstPose"])
        print(f"{' / '.join(record['panels'])}: {record['samples']} samples; worst {record['worstPose']}, "
              f"rest bounds {low.round(3)} to {high.round(3)}. "
              f"{record.get('hint') or record.get('probe') or 'No local move found.'}")
        reports.append(record)
    return reports


def check(directory):
    manifest = json.loads((directory / "fit.json").read_text())
    groups = manifest["topology"]
    cuts = np.cumsum([group["count"] for group in groups])

    def load(pose):
        vertices = np.fromfile(directory / f"{pose}.bin", dtype=np.float32).reshape(-1, 3)
        if len(vertices) != cuts[-1] or not np.isfinite(vertices).all():
            raise ValueError(f"{pose}: invalid posed vertices")
        return np.split(vertices, cuts[:-1])

    # Some meshes meet on purpose, such as the top of a stocking and the thigh.
    # Check only pairs that must move freely past one another.
    bindings = {group["binding"] for group in groups}
    pairs = [("waves", "arm")] if "waves" in bindings else []
    if "coat" in bindings:
        pairs.append(("coat", "leg"))
    if "skirt" in bindings:
        pairs.extend([("skirt", "leg"), ("skirt", "arm"), ("skirt", "boot")])
        if "waves" in bindings:
            pairs.append(("waves", "skirt"))
        if "bag" in bindings:
            pairs.append(("bag", "skirt"))
    if "bag" in bindings:
        pairs.append(("bag", "arm"))
    anchor = manifest.get("sleeveAnchor")
    if not (pairs or anchor) or not manifest["poses"]:
        raise ValueError("No motion pairs or pose samples to check")
    checks = 0
    errors, worst, detached = [], {}, []
    for pose in manifest["poses"]:
        trees, panels = {}, {}
        for index, (points, group) in enumerate(zip(load(pose), groups, strict=True)):
            tree = mesh(points, group["faces"])
            trees.setdefault(group["binding"], []).append((index, tree))
            panels[group.get("panel") or group["binding"]] = tree, points, group["faces"]
        if anchor:
            # The sleeve heads must meet the garment on both sides, even on a backswing.
            sleeve, points, faces = panels["sleeves"]
            seams = sleeve.overlap(panels[anchor][0])
            cap = points[:, 1].max() - .12
            sides = {np.sign(points[faces[i][0], 0]) for i, _ in seams if points[faces[i][0], 1] > cap}
            if sides != {-1, 1}:
                errors.append(f"{pose}: detached sleeve at {anchor}")
                detached.append(pose)
            checks += 2
        for a, b in pairs:
            for i, first in trees[a]:
                for j, second in trees[b]:
                    hits = first.overlap(second)
                    if hits:
                        errors.append(f"{pose}: {a} crosses {b} at {len(hits)} triangle pairs")
                        record = worst.setdefault((i, j), {"samples": 0, "maxPairs": 0})
                        record["samples"] += 1
                        if len(hits) > record["maxPairs"]:
                            record.update(worstPose=pose, maxPairs=len(hits), triangles=sorted({x for x, _ in hits}))
                    checks += 1
    report = {"name": manifest["name"], "checks": checks, "poses": len(manifest["poses"]),
              "passed": not errors, "errors": errors, "detached": detached,
              "contacts": diagnose(worst, groups, load, manifest["poses"])}
    path = directory / "clearance.json"
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Clearance report: {path}", flush=True)
    if errors:
        raise ValueError(f"{len(errors)} failed checks. First: {errors[0]}. See {path}")
    print(f"{manifest['name']}: {checks} fit checks across {len(manifest['poses'])} poses")


if __name__ == "__main__":
    check(Path(sys.argv[sys.argv.index("--") + 1]))
