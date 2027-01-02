"""Export each named part of a generated look as its own packed mesh, offline (#1).

Run inside Blender after generate.py: `export_parts.py <look.blend> <look.json> <output dir>`.
Every part goes through the same evaluation and quantization as export-avatar-mesh.py, so the parts of one
piece, joined in manifest order, rebuild that piece's packed bytes. Writes `<slug>.part` per part, `parts.json` and
the look's `detail.webp`.
"""

import importlib.util
import json
import re
import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS))
spec = importlib.util.spec_from_file_location("export_avatar_mesh", SCRIPTS / "export-avatar-mesh.py")
if spec is None or spec.loader is None:
    raise ImportError("cannot load export-avatar-mesh.py")
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def main():
    blend, manifest, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
    config = json.loads(manifest.read_text())
    if bpy.app.online_access:
        raise ValueError("start Blender with --offline-mode")
    bpy.ops.wm.open_mainfile(filepath=str(blend.resolve()), load_ui=False, use_scripts=False)
    detail = config.get("detail") or config.get("shared_detail")
    paint = exporter.Paint()
    output.mkdir(parents=True, exist_ok=True)
    parts = []
    # Each rule claims parts in manifest order, as in the joined export.
    for obj, options, piece in exporter.selected_parts(config):
        name = slug(obj.name)
        if any(part["slug"] == name for part in parts):
            raise ValueError(f"{obj.name}: duplicate part slug {name}")
        layer = exporter.quantize_layer(exporter.evaluated_layer(obj, options, paint, config.get("atlas"), detail))
        data, vertices, triangles = exporter.pack([layer])
        (output / f"{name}.part").write_bytes(data)
        parts.append({"name": obj.name, "slug": name, "piece": piece, "role": next(
            role for role, value in config["roles"].items() if all(options.get(k) == v for k, v in value.items())),
            "hairTrim": bool(options.get("hair_trim")), "vertices": vertices, "triangles": triangles})
    suffix, image = exporter.packed_atlas(paint, detail)
    (output / f"detail.{suffix}").write_bytes(image)
    (output / "parts.json").write_text(json.dumps({"look": config["name"], "parts": parts}, indent=2) + "\n")
    print(f"{config['name']}: {len(parts)} parts")


if __name__ == "__main__":
    main()
