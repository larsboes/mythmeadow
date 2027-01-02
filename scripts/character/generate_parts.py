"""Generate a look's garments for the modular characters (#1), offline.

Run inside Blender: `generate_parts.py <output dir> [<figure recipe>]`. The output directory is named after the
look and may carry generate.py's request files (`pattern.json` for a shared look).

- Without a figure recipe, the body settings are neutral: the figure settings, which `shape_figure` applies to
  every garment layer, are zero. The game fits these garments to each wearer.
- With a figure recipe (a name in art/characters), the garments keep the look's cut and take that recipe's body
  settings. Their paint, normals and residual offsets become that wearer's finish. Heads from such a build are
  not used: the portrait follows the look, not the figure.

Hair casts no seam shadow here: a garment outlives the hairstyle it was designed with, and another wearer or cut
would show that shadow as a stain. Hair itself stays unshaded, because no file takes hair from these builds.

Writes `shaped.json`: the parts that `shape_figure` receives. Heads are never shaped. This driver keeps
generate.py unchanged, so the recorded inputs of today's looks stay valid.
"""

import json
import sys
from dataclasses import fields, replace
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate

# generate.py's command line builds these looks from another recipe.
RECIPES = {"mira-promenade": "mira-study", "kit-evening": "kit-survey"}
# Settings that only feed the figure field.
FIGURE = {"hourglass": 0., "bust": 0., "seat": 0., "build": 0., "chest": 0., "trunk_width": 0.}
# Settings of the wearer's body. Everything else in a recipe belongs to the cut or the face.
BODY = (*FIGURE, "soft_contours", "stance", "neck_width", "head_scale")


def body_of(name):
    """The body settings of a recipe, with settings it omits at the Look default."""
    shape = json.loads((generate.CHARACTERS / f"{name}.json").read_text())["shape"]
    defaults = {f.name: f.default for f in fields(generate.Look)}
    return {key: shape.get(key, defaults.get(key)) for key in BODY}


def main():
    output, *figure = sys.argv[sys.argv.index("--") + 1:]
    output = Path(output).resolve()
    cut = RECIPES.get(output.name, output.name)
    shirt_on_wearer = output.name == "mira-study" and bool(figure) and figure[0] != cut
    shaped = []
    original = generate.shape_figure
    shade = generate.shade_seams

    def record(parts, look):
        shaped.extend({"name": part.name, "binding": part.binding} for part in parts)
        # As in shared.py: on a wearer, the field shirt's sleeves are a piece that shape_figure rounds over a broad build.
        sleeves = [part for part in parts if shirt_on_wearer and part.name == "Sleeves"]
        for part in sleeves:
            part.binding = "sleeves"
        original(parts, look)
        for part in sleeves:
            part.binding = "arm"

    def shade_without_hair(parts, surroundings=()):
        garments, others = ([part for part in group if part.dye != "hair" and not part.hair_trim]
                            for group in (parts, surroundings))
        if garments:
            shade(garments, others)

    vars(generate)["shade_seams"] = shade_without_hair
    # Wrap the field that generate() calls, so the record lists exactly the parts it shapes.
    vars(generate)["shape_figure"] = record
    body = body_of(figure[0]) if figure else FIGURE
    request = output / "pattern.json"
    if request.exists():
        spec = json.loads(request.read_text())
        look = replace(generate.read_look(spec["recipe"]), **body)
        generate.generate(output, look, pattern=spec["pattern"], wearer=spec["character"])
    else:
        look = replace(generate.recipe(cut), **body)
        generate.generate(output, look)
    (output / "shaped.json").write_text(json.dumps(shaped, indent=2) + "\n")


if __name__ == "__main__":
    main()
