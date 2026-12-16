# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""Compare disposable orthographic game rasters with the registered source sheets offline."""

from html import escape
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.dont_write_bytecode = True
from turnarounds import REGISTRATION, panels_for

HEIGHT, WIDTH = 384, 240
HEAD = slice(0, 76)
BANDS = {"head": HEAD, "torso": slice(76, 182), "lower": slice(182, 328), "feet": slice(328, HEIGHT)}


def align(rgb, mask, materials=None):
    """Keep proportions and the registered horizontal center. Normalize only the figure height."""
    rows = np.flatnonzero(mask.any(axis=1))
    if not len(rows) or rows[-1] == rows[0]:
        raise ValueError("Empty figure")
    scale = (rows[-1] - rows[0]) / (HEIGHT - 1)
    y = np.linspace(rows[0], rows[-1], HEIGHT)
    x = (np.arange(WIDTH) - WIDTH / 2) * scale + mask.shape[1] / 2
    points = np.meshgrid(y, x, indexing="ij")

    def sample(data):
        return ndi.map_coordinates(data, points, order=0, mode="constant")

    def channels(data):
        return np.stack([sample(c) for c in data.transpose(2, 0, 1)], axis=2)

    return channels(rgb).astype(np.uint8), sample(mask), channels(materials) if materials is not None else None


def describe(rgb, shape, materials, palette=None):
    """Reference hair and face are palette estimates. Exports supply visible pigment masks."""
    if materials is None:
        if palette is None:
            raise ValueError("a reference view needs its registered palette")
        distance = np.linalg.norm(rgb[:, :, None].astype(float) - np.array(palette), axis=3)
        # The registered skin pigment is a midtone. Allow the same hue under bright cheek highlights.
        highlight = .45 * np.asarray(palette[2]) + .55 * np.array([255, 247, 234])
        distance[:, :, 2] = np.minimum(distance[:, :, 2], np.linalg.norm(rgb - highlight, axis=2))
        nearest = np.argmin(distance, axis=2)
        hair, skin = (nearest == 1) & (distance[:, :, 1] < 78), (nearest == 2) & (distance[:, :, 2] < 80)
    else:
        hair, skin = materials[:, :, 1] > 128, materials[:, :, 2] > 128
    skin = (skin & shape)[HEAD, WIDTH//2-34:WIDTH//2+34]
    hair = (hair & shape)[:126]
    # Compare visible face width across rows, not a landmark detector or a judgment of expression.
    widths = skin.sum(axis=1)
    colors = []
    for band in BANDS.values():
        pixels = rgb[band][shape[band]]
        colors.append(np.percentile(pixels, [20, 50, 80], axis=0) if len(pixels) else np.zeros((3, 3)))
    return {"rgb": np.where(shape[:, :, None], rgb, [248, 243, 230]).astype(np.uint8),
            "shape": ndi.binary_fill_holes(shape), "hair": hair, "face": widths, "colors": np.array(colors)}


def reference(name):
    return [describe(*align(rgb, mask), REGISTRATION[name][1:]) for rgb, mask in panels_for(name)]


def rendered(directory, size):
    views = []
    for i in range(3):
        rgb, materials = [np.fromfile(directory / f"{i}-{layer}.rgba", np.uint8).reshape(size, size, 4)
                          for layer in ("rgb", "mask")]
        mask = rgb[:, :, 3] > 0
        if mask[[0, -1]].any() or mask[:, [0, -1]].any():
            raise ValueError(f"Clipped projection: {directory} view {i}")
        views.append(describe(*align(rgb[:, :, :3], mask, materials[:, :, :3])))
    return views


def overlap(a, b):
    return float(np.sum(a & b) / max(1, np.sum(a | b)))


def compare(source, model):
    metrics = {"silhouette": np.mean([overlap(a["shape"], b["shape"]) for a, b in zip(source, model, strict=True)])}
    for index, (a, b) in enumerate(zip(source, model)):
        for i, (band, rows) in enumerate(BANDS.items()):
            metrics[f"{index}-{band}"] = overlap(a["shape"][rows], b["shape"][rows])
            metrics[f"{index}-{band}-color"] = 1 - np.abs(a["colors"][i] - b["colors"][i]).mean() / 255
        metrics[f"{index}-hair"] = overlap(a["hair"], b["hair"])
    a, b = source[0]["face"], model[0]["face"]
    metrics["face"] = np.minimum(a, b).sum() / max(1, np.maximum(a, b).sum())
    return metrics


def quality(metrics):
    hair = float(np.mean([metrics[f"{i}-hair"] for i in range(3)]))
    clothes = float(np.mean([metrics[f"{i}-{band}"] for i in range(3) for band in ("torso", "lower")]))
    score = .5 * metrics["silhouette"] + .25 * clothes + .15 * hair + .1 * metrics["face"]
    return {"score": score, "silhouette": metrics["silhouette"], "garment": clothes, "hair": hair, "face": metrics["face"]}


def preview(path, source, model):
    strips = []
    for a, b in zip(source, model, strict=True):
        labels = a["shape"].astype(int) + 2 * b["shape"]
        overlay = np.array([[248, 243, 230], [187, 73, 34], [17, 127, 153], [50, 63, 61]], dtype=np.uint8)[labels]
        strips.append(np.hstack([a["rgb"], b["rgb"], overlay]))
    Image.fromarray(np.vstack(strips)).save(path)


def select(results):
    """Require a visible score margin before recommending a different passing candidate."""
    checked = [r for r in results if r["clearance"] == "passed"]
    if not checked:
        # Without a clearance test, show the alternatives but never recommend a change.
        return next((row for row in results if row["id"] == "original" and row["clearance"] == "not-covered"), None)
    best = max(checked, key=lambda r: r["score"])
    original = next((r for r in checked if r["id"] == "original"), None)
    if original and best["score"] - original["score"] < .001:
        return original
    return best


def review(root, plan):
    rows = plan["rows"]
    source = reference(rows[0]["sheet"].removesuffix("-turnaround.png"))
    for row in rows:
        directory = root / row["id"]
        model = rendered(directory, plan["size"])
        row.update(quality(compare(source, model)))
        preview(directory / "compare.png", source, model)
    best = select(rows)
    winner = best["id"] if best else None
    if best and winner != "original":
        (root / "recommended.fit.json").write_text(json.dumps(best["controls"], indent=2) + "\n")
    else:
        (root / "recommended.fit.json").unlink(missing_ok=True)
    report = {"recommended": winner, "limits": plan["limits"], "results": rows}
    (root / "scores.json").write_text(json.dumps(report, indent=2) + "\n")
    cards = []
    for row in sorted(rows, key=lambda r: (r["id"] != "original", r["id"] != winner, r["clearance"] == "failed", -r["score"])):
        title = escape(row["id"])
        score = " · ".join(f"{field} {row[field]:.4f}" for field in ("score", "silhouette", "garment", "hair", "face"))
        print(f"{title}: {row['clearance']} · {score}")
        label = "Recommended for review" if row["id"] == winner and winner != "original" else title
        state = escape(row["clearance"])
        details = f'<a href="{title}/{escape(row["mesh"])}/clearance.json">{state}</a>' if state != "not-covered" else state
        settings = escape(json.dumps(row["controls"])) if row["controls"] else "Base recipe"
        cards.append(f'<article><h2>{label} · {details}</h2><code>{settings}</code><p>{score}</p>'
                     f'<a href="{title}/compare.png"><img loading="lazy" src="{title}/compare.png" alt="{title} comparison"></a></article>')
    html = f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fit study</title><style>body{{margin:2rem auto;padding:0 3vw;max-width:85rem;font:1rem/1.5 system-ui;color:#234039;background:#f8f3e6}}
main{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,32rem),1fr));gap:2rem}}img{{width:100%}}
article{{background:#fffcf6;border:1px solid #ded5c7;border-radius:1rem;padding:1rem}}h2{{margin:0 0 .4rem}}a{{color:#166251}}
h1,h2,code{{overflow-wrap:anywhere}}code{{color:#613920}}p{{max-width:70ch}}</style>
<h1>{escape(rows[0]['mesh'])} · {escape(winner or 'No eligible candidate')}</h1>
<a href="scores.json">All measurements</a>
<p>Original · trial (vertex colors) · silhouette overlap. Rust: original only. Blue: trial only. Face and hair are estimates. Not-covered means no independent pair test.</p>
<main>{''.join(cards)}</main></html>'''
    (root / "index.html").write_text(html)
    print(f"Review: {root.resolve()}/index.html")
    if not best:
        raise ValueError("No eligible candidate")
    print("Keep the original. No runtime files changed." if winner == "original" else
          f"Review candidate: {winner}. No runtime files changed.")


if __name__ == "__main__":
    root = Path(sys.argv[1])
    plan = json.loads((root / "plan.json").read_text())
    if plan["evaluate"]:
        from avatar_rank import evaluate
        evaluate(root, plan, reference, rendered, compare)
    else:
        review(root, plan)
