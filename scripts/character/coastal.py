"""The women's coastal capsule. Cut the same cloth on each character's own figure."""

from dataclasses import dataclass
from math import cos, sin, tau
from typing import Literal

from archivist import locks
from autumn_coat import trench_sleeves
from figure import TORSO, arms
from garment_templates import section_surface
from hair import hair
from kit_blowout import hair_choices
from kit_nordic import _jacket, boulevard, fjord, rose
from linnea import half_up
from mapmaker import chic_hair
from surface import Part, rgb
from tapered import tapered_trousers
from travel import _FERRY, _PANELLED, _skirt, _waist
from travel_basics import (
    bare_legs,
    cap_sleeves,
    dress_sleeves,
    knit,
    shirt_front,
    trainers,
)


def wearer_hair(look, character, front, *, loose=False, curl_ease=0.):
    if character == "jun":
        from scout import _headgear
        return [_headgear(look)[0]], []
    if character == "ren":
        from apprentice import _hair
        return [_hair(look)], []
    if character == "rowan":
        from keeper import _hair
        return [_hair(look, bare=True)], []
    if character == "linnea":
        return half_up(look, front, loose=loose)
    if character == "kit":
        return list(chic_hair(look, front, skirt_ease=curl_ease)), []
    if character == "mei":
        crown, lengths, _, pins = locks(look, skirt_ease=.18, flare_start=1.99)
        return [crown, lengths], [(pins,)]
    return list(hair(look)), []


def _nordic(look, character, design):
    def finish(look, front, parts, clip, *, short=False, lapel=0.):
        if character == "linnea":
            head, options = [], hair_choices(look, front, short=short, clip=clip)
        else:
            head, options = wearer_hair(look, character, front)
        return [*head, *parts, arms(look, rolled=False), trench_sleeves(look)], options

    return {"fjord": fjord, "boulevard": boulevard, "rose": rose}[design](look, finish)


# Upper layer, lower layer and the pigment for a separate skirt. Short hems leave
# the ankle clear when Mira changes footwear.
_SETS = {
    "walking-suit": ("jacket", "tights", "skirt"),
    "knit-skirt": ("knit", "bare", "skirt"),
    "tweed-trousers": ("jacket", "trousers", None),
    "knit-trousers": ("knit", "trousers", None),
    "tweed-skirt": ("jacket", "bare", "coat"),
}


def _winter(look, character, design):
    def finish(look, front, parts, clip, *, short=False, lapel=0.):
        head, options = wearer_hair(look, character, front)
        return [*head, *parts, arms(look), trench_sleeves(look, plain=design == "tweed")], options

    if design == "knit":
        return fjord(look, finish)
    if design == "tweed":
        return rose(look, finish, tailored=True)
    layer, leg, pigment = _SETS[design]
    top, brass, front = _jacket(look, layer == "knit")
    if leg == "trousers":
        lower = [tapered_trousers(look, cropped=True), bare_legs(look, ankle_only=True)]
    else:
        dye = "coat" if pigment == "coat" else None
        lower = [*_skirt(look.coat if dye else look.skirt, _FERRY, dye=dye), bare_legs(look, tights=leg == "tights")]
    return finish(look, front, [top, brass, *lower, trainers(look, low=True)], None)


def _collar(edge, buttons, front, ivory, color):
    # The blouse shows above a V-fold. Both sides tuck into a real knot with two hanging sleeves.
    edge.loft([(2.56, .139, .120, 0., .008, .93), (2.625, .119, .112, 0., .010, 1.12),
               (2.663, .093, .091, 0., .006, .91)], ivory, 48, panel="canvas")
    for side in (-1, 1):
        rows = []
        for y, inner, outer in [(2.396, .0, .014), (2.437, .0, .079), (2.492, .0, .127),
                                (2.54, .0, .174), (2.59, .0, .193), (2.624, .0, .103)]:
            rows.append([(front(side*(inner+(outer-inner)*j/24), y, .011),
                          ivory*(1.06 if j % 3 else .88)) for j in range(25)][::side])
        edge.patch(rows, "canvas")
        points = [(2.531, .101, .110), (2.568, .059, .132), (2.623, .011, .115), (2.66, .053, .085)]
        leaf = [[(front(side*(a+(b-a)*t/10), y, .034+.009*sin(t*.31)), ivory*(1.13-.017*t))
                 for t in range(11)][::side] for y, a, b in points]
        edge.patch(leaf, "canvas")
        edge.stroke([row[0 if side > 0 else -1][0] for row in leaf], .0024, ivory*.72, steps=1)
        wrap = [(-.195, 2.565, -.084), (-.244, 2.575, .016), (-.218, 2.539, .104),
                *[front(-x, y, .032) for x, y in ((.142, 2.519), (.085, 2.463), (.012, 2.416))]]
        edge.stroke([(side*x, y, z) for x, y, z in wrap], [.028, .062, .068, .059, .048, .034],
                    color*1.28, depth=.61, sides=14, steps=4, panel="gaiter")
        tail = [front(side*x, y, .025+.009*side) for x, y in ((.014, 2.419), (.035, 2.34),
                (.027, 2.235), (.035, 2.155+side*.025), (.037, 2.062+side*.025))]
        edge.stroke(tail, [.033, .045, .046, .044, .038], color*1.18, depth=.51, sides=16, panel="gaiter")
        edge.stroke([tail[-2], tail[-1]], [.046, .04], color*1.30, depth=.55, panel="gaiter")
    for y in (2.49, 2.553, 2.61):
        buttons.oval(front(0., y, .026), (.011, .012, .008), ivory*1.22, 12, 6)
    edge.oval(front(0., 2.407, .049), (.050, .039, .035), color*1.17, 18, 8)


@dataclass(frozen=True)
class SummerCut:
    neckline: Literal["knit", "round", "shirt"]
    trousers: bool = False
    flowers: bool = False
    loose_hair: bool = False


_SUMMER = {
    "coastal": SummerCut("knit"),
    "linen": SummerCut("round", trousers=True),
    "bloom": SummerCut("round", flowers=True, loose_hair=True),
    "poppy": SummerCut("shirt", flowers=True),
    "riviera": SummerCut("round", loose_hair=True),
}


def _summer(look, character, cut):
    layered = cut.neckline == "knit"
    linen = cut.trousers
    blouse = cut.neckline == "shirt"
    shirt = Part("Shirtwaist", "coat" if linen else None, "blouse")
    edge = Part("Shoulder knit" if layered else "Bound edges", binding="scarf")
    buttons = Part("Dress fastenings", binding="clasp")
    if blouse:
        knit(look, shirt, edge, look.coat, scoop=.021, split=.056, piping=look.coat)
    else:
        knit(look, shirt, edge, look.coat, scoop=.008 if layered else .075, piping=look.skirt)

    def front(x, y, lift=0.):
        return section_surface(TORSO, x, y, lift=lift)

    # The loose ends follow the outside of the folded knit, not the shirt underneath it.
    # Blend back to the shirt below the knot so longer curls still turn in at the waist.
    wrap = [*(row for row in TORSO if row[0] < 2.3),
            (2.38, .23, .206, 0., .042, 1.), (2.48, .27, .216, 0., .045, 1.),
            (2.55, .28, .196, 0., .036, 1.), (2.60, .275, .174, 0., .031, 1.),
            (2.69, .21, .113, 0., 0., 1.)]

    def knit_front(x, y, lift=0.):
        return section_surface(wrap, x, y, lift=lift)

    head, options = wearer_hair(look, character, knit_front if layered else front, loose=cut.loose_hair)
    if layered:
        _collar(edge, buttons, front, look.skirt, look.coat)
    if blouse:
        shirt_front(look, shirt, buttons, front, spread=.105)
    sleeves = cap_sleeves(look) if linen else dress_sleeves(look, cuff=None if blouse else look.skirt,
                                                            turned=layered or blouse)
    waist = Part("Inset waist", None if linen else "coat")
    _waist(waist, buttons, look.trousers if linen else look.skirt, look.gold, slim=linen, offset=-.106 if blouse else 0.)
    clothes = [shirt, waist, sleeves, buttons, edge, arms(look), trainers(look, low=True)]
    if linen:
        clothes.extend([tapered_trousers(look, cropped=True, relaxed=True), bare_legs(look, ankle_only=True)])
        for y in (2.135, 2.22, 2.305, 2.39, 2.475):
            buttons.oval(front(0., y, .008), (.009, .009, .006), look.gold)
    else:
        def stripe(a, y):
            return 1 - .115*cos(24*a)

        skirt, hem = _skirt(look.skirt, _PANELLED if layered else _FERRY,
                            pattern=stripe if layered else None)
        if cut.flowers:
            # Anchor the embroidered daisies on the actual folds, including the back.
            for i in range(18):
                x, back, y = skirt.points[72*(3+i % 2)+4*i]
                z = -back
                a = tau*i/18
                for k in range(5):
                    da = tau*k/5
                    hem.oval((x+.014*cos(da)*cos(a), y+.014*sin(da), z-.014*cos(da)*sin(a)),
                             (.009, .009, .009), rgb("fff4cd"), 8, 4)
                hem.oval((x, y, z), (.008, .008, .008), look.gold, 8, 4)
        clothes.extend([skirt, hem, bare_legs(look)])
    return [*head, *clothes], options


def capsule(look, character, design):
    if design in ("fjord", "boulevard", "rose"):
        return _nordic(look, character, design)
    if design in _SETS or design in ("knit", "tweed"):
        return _winter(look, character, design)
    return _summer(look, character, _SUMMER[design])
