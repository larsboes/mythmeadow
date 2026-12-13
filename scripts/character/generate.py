"""Build the editable rest pose and a manifest for the existing offline avatar exporter."""

from dataclasses import dataclass
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from detail import artwork, bake
from fieldwear import satchel, shirt, sleeves
from hair import hair
from portrait import face_plate, portrait
from surface import shade_seams
from trail import boots, trousers


@dataclass(frozen=True)
class Look:
    skin: Vector
    hair: Vector
    iris: Vector
    coat: Vector
    gold: Vector
    trousers: Vector
    boots: Vector
    head_scale: float
    jaw: float
    eye_spacing: float
    eye_width: float
    smile: float
    stance: float
    weave: float


CHARACTERS = Path(__file__).resolve().parents[2] / "art/characters"


def recipe(name):
    source = CHARACTERS / f"{name}.json"
    data = json.loads(source.read_text())
    colors = {key: Vector(value) / 255 for key, value in data["pigments"].items()}
    return Look(**colors, **data["shape"])


def generate(output, look, check=False):
    if bpy.app.online_access:
        raise ValueError("start Blender with --offline-mode")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.display.shading.color_type = "VERTEX"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.shading.color_type = "VERTEX"
    roles = {key: {"paint": {"attribute": "Pigment"}, "masks": {key: 1} if key != "fixed" else {}}
             for key in ("skin", "hair", "coat", "fixed")}
    concepts = CHARACTERS / "concepts"
    sheet = artwork(concepts / "mira-turnaround.png")
    paint = face_plate(concepts / "mira-study-face.png")
    if check:
        from check_portrait import check_portrait
        check_portrait(look, paint)
    head, complexion = portrait(look, paint)
    parts = [*head, *hair(look), *shirt(look), *sleeves(look),
             *trousers(look), *boots(look), *satchel(look)]
    rules = [part.build() for part in parts]
    shade_seams(parts)
    output.mkdir(parents=True, exist_ok=True)
    manifest = {"name": output.name, "detail": bake(sheet, complexion), "roles": roles, "parts": rules}
    (output / "look.json").write_text(json.dumps(manifest, indent=2) + "\n")
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "look.blend"), compress=True)


if __name__ == "__main__":
    directory, *flags = sys.argv[sys.argv.index("--") + 1:]
    output = Path(directory).resolve()
    generate(output, recipe(output.name), check="--check" in flags)
