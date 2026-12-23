"""Render a posed combination for visual review (#32 modular combination check), offline.

Run inside Blender: `render_parts.py <combination directory> <sample> <output.png>`. Reads the directory's `parts.json`
and `<sample>.bin` (scripts/check-avatar-combinations.ts) and renders the head from the front, the side and the back
in flat colors: skin salmon, hair dark brown, garments pale grey. Skin showing through hair stands out.
"""

import json
import sys
from math import radians
from pathlib import Path

import bpy
import numpy as np

COLORS = {"skin": (0.94, 0.55, 0.45, 1), "hair": (0.18, 0.11, 0.07, 1), "garment": (0.82, 0.82, 0.8, 1)}


def main():
    directory, sample, output = sys.argv[sys.argv.index("--") + 1:]
    directory = Path(directory)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    manifest = json.loads((directory / "parts.json").read_text())
    groups = manifest["groups"]
    vertices = np.fromfile(directory / f"{sample}.bin", dtype=np.float32).reshape(-1, 3)
    cuts = np.cumsum([g["count"] for g in groups])
    for points, group in zip(np.split(vertices, cuts[:-1]), groups, strict=True):
        # Game space (Y up, Z forward) to Blender (Z up, -Y forward).
        mesh = bpy.data.meshes.new(group["name"])
        mesh.from_pydata([(x, -z, y) for x, y, z in points], [], group["faces"])
        material = bpy.data.materials.new(group["name"])
        material.diffuse_color = COLORS[group["kind"]]
        mesh.materials.append(material)
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(group["name"], mesh))
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.color_type = "MATERIAL"
    scene.render.resolution_x, scene.render.resolution_y = 1500, 500
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 1.9
    scene.collection.objects.link(camera)
    scene.camera = camera
    # Three heads side by side: front, the wearer's right side, back.
    objects = [o for o in scene.objects if o.type == "MESH"]
    for copy, turn in ((1, 90), (2, 180)):
        for o in objects:
            twin = o.copy()
            twin.rotation_euler[2] = radians(turn)
            twin.location.x = .6 * copy
            scene.collection.objects.link(twin)
    camera.location = (.6, -5, 2.78)
    camera.rotation_euler = (radians(90), 0, 0)
    scene.render.filepath = str(Path(output).resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
