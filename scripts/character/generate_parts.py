"""Generate a look at the neutral figure for the modular characters (#32), offline.

Run inside Blender: `generate_parts.py <output dir>`. The output directory carries the same request files as
generate.py (`pattern.json` for a shared look). The recipe's figure settings, which `shape_figure` applies to every
garment layer, are zeroed, so the garments come out at the neutral figure and the game applies each character's
figure when it assembles them. Writes `shaped.json`: the parts that `shape_figure` receives. Heads are never shaped.

This driver keeps generate.py unchanged, so the recorded inputs of today's looks stay valid.
"""

import json
import sys
from dataclasses import replace
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate

# generate.py's command line builds these looks from another recipe.
RECIPES = {"mira-promenade": "mira-study", "kit-evening": "kit-survey"}
# The settings that only feed the figure field. soft_contours also selects coat sections, so it stays.
FIGURE = {"hourglass": 0., "bust": 0., "seat": 0., "build": 0., "chest": 0., "trunk_width": 0.}


def main():
    output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    shaped = []
    original = generate.shape_figure

    def record(parts, look):
        shaped.extend({"name": part.name, "binding": part.binding} for part in parts)
        original(parts, look)

    # Wrap the field that generate() calls, so the record lists exactly the parts it shapes.
    vars(generate)["shape_figure"] = record
    request = output / "pattern.json"
    if request.exists():
        spec = json.loads(request.read_text())
        look = replace(generate.read_look(spec["recipe"]), **FIGURE)
        generate.generate(output, look, pattern=spec["pattern"], wearer=spec["character"])
    else:
        look = replace(generate.recipe(RECIPES.get(output.name, output.name)), **FIGURE)
        generate.generate(output, look)
    (output / "shaped.json").write_text(json.dumps(shaped, indent=2) + "\n")


if __name__ == "__main__":
    main()
