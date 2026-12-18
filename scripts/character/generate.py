"""Build the editable rest pose and a manifest for the existing offline avatar exporter."""

import json
import sys
from dataclasses import dataclass, replace
from functools import partial
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from apprentice import orchard
from archivist import expression, irises
from archivist_vest import archivist_vest
from autumn_coat import kit_chic, mei_chic
from coastal import capsule
from detail import artwork, bake, festival_skirt
from fieldwear import satchel, shirt, sleeves
from figure import shape_figure
from footwear import gaiter
from hair import hair
from heels import WALK, heels
from illustration import (
    crepe,
    field_tweed,
    fine_tweed,
    fitted_front,
    satin,
    sleeve_ink,
    work_shirt,
    work_trousers,
)
from keeper import keeper
from kit_nordic import boulevard, fjord, rose
from linnea import expression as coastal_expression
from mapmaker import irises as iris_shape
from menswear import ridge, aviator, blouson, jun_chic, rambler, ren_chic, rowan_chic
from mira_shoes import shoe_parts
from portrait import FacePlate, face_plate, portrait
from promenade import blouse, skirt
from rail import gallery, harbour
from river_festival import river_festival
from scout import scout
from seed_faire import faire
from summer import boater, crossbody, legs, walking_boots
from surface import shade_seams
from survey import checks, evening, survey
from trail import trousers
from travel import creekside, ferry, mira_chic, wayfarer
from waves import waves
from weekend import coast, linen, sunday


@dataclass(frozen=True)
class Look:
    skin: Vector
    hair: Vector
    iris: Vector
    coat: Vector
    skirt: Vector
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
    pleat_count: int
    chin: float = 1.
    # Painted hair shadows on the forehead. "side": a side fringe with one wisp and a temple lock.
    # "center": a soft band under a center part, with the wisp and temple lock. "clear": the band only,
    # for hair that parts away from the brow and leaves the forehead bare.
    fringe_shadow: str = "side"
    eye_opening: float = 1.
    neck_width: float = 1.
    high_collar: bool = False
    open_collar: bool = False
    feminine_face: float = 0.
    # The men's counterpart: brow ridge, straight bridge, square jaw and forward chin (see portrait.relief).
    masculine_face: float = 0.
    stubble: float = 0.
    # Expression asymmetry: lift the mouth corner and the brow on the face's left (+x) side.
    smirk: float = 0.
    brow_lift: float = 0.
    hourglass: float = 0.
    bust: float = 0.
    seat: float = 0.
    soft_contours: bool = False
    # Opt-in for the men's figures: an athletic taper and a flat chest plate (see figure.shape_figure).
    build: float = 0.
    chest: float = 0.
    trunk_width: float = 0.
    polished_detail: bool = False
    field_detail: bool = False


CHARACTERS = Path(__file__).resolve().parents[2] / "art/characters"


def recipe(name):
    source = CHARACTERS / f"{name}.json"
    data = json.loads(source.read_text())
    return read_look(data)


def read_look(data):
    colors = {key: Vector(value) / 255 for key, value in data["pigments"].items()}
    return Look(**colors, **data["shape"])


def field(look):
    return [*hair(look), *field_set(look)], []


def field_set(look, *, separate=False):
    pants, belt, _ = trousers(look, cargo_pockets=False, tucked=True)
    cloth, trim = shirt(look)
    sleeve, *rest = sleeves(look)
    if separate:
        cloth.binding, sleeve.binding = "blouse", "sleeves"
    return [cloth, trim, sleeve, *rest, pants, belt, *heels(look, WALK, gaiter), *satchel(look)]


def promenade(look):
    crown, plait, bow = hair(look)
    plait.binding = bow.binding = "braid"
    garments, stockings, shafts = promenade_set(look)
    return [crown, *garments], [(plait, bow), (waves(look),), (stockings,), (shafts,), (boater(look),), (crossbody(look),)]


def promenade_set(look):
    thighs, stockings, shafts = legs(look)
    shell, facing, arms = blouse(look)
    band, clasp, pleats, stitches = skirt(look)
    # Keep independently paintable panels separate even when they share a joint.
    shell.binding, facing.binding = "blouse", "collar"
    clasp.binding, stitches.binding = "clasp", "stitches"
    return [shell, facing, arms, band, clasp, pleats, stitches, thighs, *walking_boots(look)], stockings, shafts


COASTAL = {
    "linnea-fjord": ("linnea", "fjord"),
    "linnea-boulevard": ("linnea", "boulevard"),
    "linnea-tweed": ("linnea", "rose"),
    "linnea-coastal": ("linnea", "coastal"),
    "linnea-stockholm": ("linnea", "walking-suit"),
    "linnea-midsummer": ("linnea", "bloom"),
    "linnea-breeze": ("linnea", "knit-skirt"),
    "linnea-riviera": ("linnea", "riviera"),
    "linnea-rose": ("linnea", "tweed-trousers"),
    "linnea-islands": ("linnea", "linen"),
    "mei-tea": ("mei", "coastal"),
    "mei-pearl": ("mei", "knit"),
    "mei-camellia": ("mei", "tweed"),
    "mei-terrace": ("mei", "linen"),
    "kit-sound": ("kit", "coastal"),
    "kit-poppy": ("kit", "poppy"),
    "mira-inlet": ("mira", "coastal"),
    "mira-cloud": ("mira", "knit-trousers"),
    "mira-orchid": ("mira", "tweed-skirt"),
}


def face_art(character):
    if character == "linnea":
        return FacePlate(coastal_expression, iris_shape)
    if character == "mei":
        return FacePlate(expression, irises)
    if character == "kit":
        import mapmaker
        return FacePlate(mapmaker.expression, mapmaker.irises)
    if character == "jun":
        import scout as scout_mod
        return FacePlate(scout_mod.expression, scout_mod.irises)
    if character == "ren":
        import apprentice
        return FacePlate(apprentice.expression, apprentice.irises)
    if character == "rowan":
        import keeper as keeper_mod
        return FacePlate(keeper_mod.expression, keeper_mod.irises)
    if character == "mira":
        return face_plate(CHARACTERS / "concepts" / "mira-study-face.png")
    raise ValueError(f"No portrait for {character}")


OUTFITS = {
    "rowan-ridge": ridge,
    "jun-chic": jun_chic, "ren-chic": ren_chic, "rowan-chic": rowan_chic,
    "jun-rambler": rambler, "ren-promenade": blouson, "rowan-aviator": aviator,
    "jun-coast": coast, "ren-sunday": sunday, "rowan-linen": linen,
    "mei-gallery": gallery, "kit-harbour": harbour,
    "mira-study": field, "mira-promenade": promenade, "mira-chic": mira_chic, "mira-festival": river_festival,
    "mira-creekside": creekside, "mira-ferry": ferry, "mira-wayfarer": wayfarer,
    "mei-faire": faire, "mei-archivist": archivist_vest, "mei-chic": mei_chic,
    "kit-fjord": fjord, "kit-boulevard": boulevard, "kit-rose": rose,
    "kit-chic": kit_chic, "kit-survey": survey, "kit-evening": evening, "jun-scout": scout, "ren-orchard": orchard, "rowan-keeper": keeper,
}


# Open jackets start at the front edge. Closed coats and vests have their UV seam at the back.
_PUFF = partial(sleeve_ink, elbow=.67, gathered=True)
_CHECKED = {"shirt": checks, "sleeve": _PUFF}
_CAPSULE_PAINT = {
    "poppy": {"shirt": crepe},
    "tweed": {"shirt": fine_tweed, "sleeve": fine_tweed},
    "tweed-skirt": _CHECKED, "tweed-trousers": _CHECKED, "rose": _CHECKED,
}
_WORK = {"leg": work_trousers, "sleeve": partial(sleeve_ink, elbow=.69, gathered=True)}
_PAINT = {
    wayfarer: {"shirt": satin},
    gallery: {"shirt": partial(fitted_front, waist=.78, chest=.31), "sleeve": _PUFF},
    # The tucked legs already carry sculpted creases. Keep the wash light where they meet.
    field: {"leg": lambda u, v: 1 + .32*(work_trousers(u, v)-1)},
    mira_chic: {"shirt": partial(fitted_front, waist=.47, chest=.19)},
    orchard: {**_WORK, "shirt": partial(work_shirt, opened=True)},
    **{cut: {**_WORK, "shirt": work_shirt} for cut in (scout, keeper, coast, linen, sunday, ridge)},
    **{cut: {"shirt": partial(work_shirt, opened=cut is not rambler), "sleeve": _WORK["sleeve"],
             "leg": lambda u, v: 1 + .35*(work_trousers(u, v)-1)} for cut in (aviator, blouson, rambler)},
    **{cut: {"shirt": fine_tweed, "sleeve": fine_tweed} for cut in (jun_chic, rowan_chic, ren_chic)},
    river_festival: {"shirt": partial(fitted_front, waist=.78, chest=.31),
                     "sleeve": partial(sleeve_ink, elbow=.78), "leg": festival_skirt},
    archivist_vest: {"shirt": partial(fitted_front, waist=.63, chest=.24), "sleeve": _PUFF},
    faire: {"sleeve": _PUFF},
    survey: _CHECKED, evening: _CHECKED, rose: {"shirt": checks},
}


_FIELD = {
    cut: {**_PAINT[cut],
          "shirt": partial(field_tweed, base=_PAINT[cut]["shirt"], repeats=16),
          "sleeve": partial(field_tweed, base=_PAINT[cut]["sleeve"], repeats=7)}
    for cut in (scout, orchard, keeper)
}


def generate(output, look, check=False, *, pattern=None, wearer=None):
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
    source = pattern or output.name
    trip = COASTAL.get(source)
    outfit = partial(capsule, character=wearer or trip[0], design=trip[1]) if trip else OUTFITS[source]
    # Shared recipes carry the wearer's settings even when a different cut reuses the trousers.
    field_panels = _FIELD.get(outfit) if look.field_detail else None
    if look.field_detail and field_panels is None:
        look = replace(look, field_detail=False)
    if outfit is promenade:
        look = replace(look, open_collar=True)
    originals = CHARACTERS / "archive" / "illustrated"
    sheet = artwork(originals / "mira-turnaround.png") if outfit is field else None
    # A shared pattern belongs to the donor, but the portrait always belongs to the wearer.
    character = wearer or (trip[0] if trip else source.partition("-")[0])
    paint = face_art(character)
    from fit_controls import controls_for, fit_parts
    look, controls = controls_for(output, look)
    if check:
        from check_portrait import check_portrait
        check_portrait(look, paint)
    head, complexion = portrait(look, paint)
    if wearer and not trip:
        from shared import dress
        fixed, choices = dress(look, wearer, source, field_set, promenade_set, outfit)
    else:
        fixed, choices = outfit(look)
    if controls:
        fit_parts([*fixed, *(part for group in choices for part in group)], controls)
    shape_figure([*fixed, *(part for group in choices for part in group)], look)
    if check and character in ("jun", "ren", "rowan"):
        from check_portrait import check_short_hair
        check_short_hair(fixed)
    parts = [*head, *fixed]
    rules = [part.build() for part in parts]
    shade_seams(parts)
    # A removable hat must not leave a shadow on the bare hair. Bake each
    # option against the fixed figure, never against its alternatives.
    for group in choices:
        rules.extend(part.build() for part in group)
        shade_seams(group, parts)
    output.mkdir(parents=True, exist_ok=True)
    panels = field_panels or (_CAPSULE_PAINT.get(trip[1], {}) if trip else _PAINT.get(outfit, {}))
    texture = bake(sheet, complexion, summer=outfit is promenade,
                   faire_folds=look.pleat_count if outfit is faire else 0,
                   panels=panels, polished=look.polished_detail)
    manifest = {"name": output.name, "detail": texture, "roles": roles, "parts": rules}
    (output / "look.json").write_text(json.dumps(manifest, indent=2) + "\n")
    if output.name == "mira-wayfarer":
        camellia = replace(look, trousers=recipe("mei-camellia").trousers)
        shoes = shoe_parts(look, recipe("mira-study"), recipe("mira-chic"), recipe("mira-festival"), camellia)
        bundle = {"name": "mira-shoes", "roles": roles, "shared_detail": True, "parts": shoes}
        (output / "shoes.json").write_text(json.dumps(bundle, indent=2) + "\n")
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "look.blend"), compress=True)


if __name__ == "__main__":
    directory, *flags = sys.argv[sys.argv.index("--") + 1:]
    output = Path(directory).resolve()
    shared = {"mira-promenade": "mira-study", "kit-evening": "kit-survey"}
    request = output / "pattern.json"
    if request.exists():
        spec = json.loads(request.read_text())
        generate(output, read_look(spec["recipe"]), check="--check" in flags,
                 pattern=spec["pattern"], wearer=spec["character"])
    else:
        generate(output, recipe(shared.get(output.name, output.name)), check="--check" in flags)
