"""Bounded offline adjustments, applied before normals, shading and mesh quantization."""

from dataclasses import replace
import json
from math import isfinite


def controls_for(output, look):
    """The build driver writes the controls and panel bindings in its disposable directory."""
    path = output / "controls.json"
    if not path.exists():
        return look, None
    data = json.loads(path.read_text())
    if data["name"] != output.name:
        raise ValueError("Controls belong to another outfit")
    values = data["values"]
    for field, value in values.items():
        limit = data["limits"][field]
        if not isfinite(value) or abs(value) > limit:
            raise ValueError(f"{field} exceeds its trial range")
    if values.get("jaw"):
        look = replace(look, jaw=look.jaw * (1 + values["jaw"]))
    return look, data


def fit_parts(parts, controls):
    """Offset loose ends in Blender space (+Z up, -Y forward). Keep trim with its parent surface."""
    values = controls["values"]
    for binding, fields in (("skirt", ("width", "depth")), ("waves", ("sweep",))):
        if not any(values.get(field) for field in fields):
            continue
        group = [p for p in parts if controls["bindings"].get(p.binding, p.binding) == binding]
        heights = [z for part in group for _, _, z in part.points]
        if not heights or max(heights) == min(heights):
            raise ValueError(f"Missing adjustable surface: {binding}")
        top, span = max(heights), max(heights) - min(heights)

        def move(point):
            x, y, z = point
            t = min(1., max(0., ((top - z) / span - .25) / .75))
            weight = t * t * (3 - 2 * t)
            if binding == "waves":
                return x, y + values["sweep"] * weight, z
            return x * (1 + values.get("width", 0) * weight), y * (1 + values.get("depth", 0) * weight), z

        for part in group:
            part.points = [move(point) for point in part.points]
