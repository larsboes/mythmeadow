"""One interchangeable shoe set for Mira's shared stance. Keep cuffs separate from the shoes."""

from dataclasses import replace

from figure import shape_figure
from heels import LACE, PUMP, heels
from river_festival import festival_calves
from surface import Part, rgb, shade_seams
from travel_basics import bare_legs, trainers


def _instep(look, name, tone, *, skin=False):
    foot = Part(name, "skin" if skin else None, name)
    for side in (-1, 1):
        # The toe stays inside the vamp. The exposed arch slopes up to the ankle.
        foot.loft([(y, w, d, side*look.stance, z, value) for y, w, d, z, value in (
            (.066, .035, .031, .128, .62), (.091, .043, .048, .092, .82),
            (.111, .049, .060, .059, .91), (.128, .052, .076, .028, .98),
            (.149, .054, .081, .012, 1.01), (.179, .050, .070, .003, .97),
            (.204, .047, .058, .001, .92),
            (.231, .043, .051, 0., .96),
        )], tone, 28)
    return foot


def _cuff(look, name, tone, rows, *, skin=False):
    cuff = Part(name, "skin" if skin else None, name)
    for side in (-1, 1):
        cuff.loft([(y, w, d, side*look.stance, z, value) for y, w, d, z, value in rows], tone, 28)
    return cuff


def _uncovered(look, name, *, tights=False):
    legs = bare_legs(look, tights=tights)
    shape_figure([legs], look)
    legs.name = legs.binding = name
    return legs


def shoe_parts(look, field, chic, festival, camellia):
    """Export independent alternatives. No pair casts shadows onto another pair."""
    shoes = []
    for key, group in (
        ("sneakers", [trainers(look, low=True)]),
        ("pumps", heels(replace(look, boots=rgb("733644")), PUMP)),
        ("lace", heels(replace(look, boots=rgb("503328")), LACE)),
    ):
        for part in group:
            part.binding = key
            part.name = key + " " + part.name
            shoes.append(part.build())
        shade_seams(group)
    # Bake without the button boots. Their occlusion would leave a dark ring on bare skin.
    calves = festival_calves(festival, exposed=True)
    shape_figure([calves], festival)
    calves.binding = "calves"
    knit = rgb("46414c")
    ankle = [(.134, .048, .057, .006, .76), (.187, .050, .061, 0., .94)]
    for part in (
        _instep(look, "foot", look.skin, skin=True),
        _instep(look, "hose", chic.trousers*.54 + chic.skin*.19),
        _instep(look, "sock", knit),
        calves,
        _uncovered(look, "bare"),
        _uncovered(camellia, "tights", tights=True),
        _instep(camellia, "plum", camellia.trousers*.54 + look.skin*.19),
        _cuff(look, "ankle", look.skin, [*ankle, (.226, .050, .060, 0., .89),
              (.269, .054, .061, -.004, .73), (.292, .055, .062, -.006, .65),
              (.311, .053, .059, -.007, .67)], skin=True),
        _cuff(look, "ribbing", knit, [*ankle, (.204, .050, .056, 0., .58), (.218, .048, .054, 0., .58)]),
        _cuff(look, "twill", field.trousers, [
            (.29, .062, .072, -.003, .68), (.30, .066, .076, -.003, 1.04),
            (.317, .064, .074, -.003, .88), (.393, .061, .071, -.004, 1.),
            (.493, .063, .074, -.002, .84), (.56, .059, .067, 0., .51),
            (.61, .060, .067, 0., .87),
        ]),
    ):
        shoes.append(part.build())
        shade_seams([part])
    return shoes
