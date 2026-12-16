"""Travel clothes on the original men's faces, hair, joints and shoulder blocks."""

from math import cos, sin, tau

import apprentice
import keeper
import scout
from figure import arms
from garment_templates import folded_collar
from surface import Part
from tapered import tapered_trousers
from travel import _waist
from travel_basics import bare_legs, trainers


def _shirt(look):
    shirt = Part("Travel shirt", "coat", binding="blouse")
    hardware = Part("Fastenings", binding="clasp")

    def ease(p, color, a, i):
        pull = sin(6*a + i*.74) + .4*cos(11*a-i)
        fold = pull*max(0., 2.37-p.y)
        p.z += .011*fold*cos(a)
        return p, color*(1.+.21*fold)

    shirt.loft(keeper.SHIRT, look.coat, 48, ease, "shirt")
    waistband = Part("Waistband")
    _waist(waistband, hardware, look.trousers, look.gold, slim=True)
    return shirt, hardware, waistband


def _travel(look, clothes, head, sleeves):
    return [*head, *clothes, *sleeves, arms(look, rolled=True),
            tapered_trousers(look, cropped=True, relaxed=True),
            bare_legs(look, ankle_only=True), trainers(look, low=True)], []


def _band(part, color, y, width):
    """Follow a horizontal course of the knit, including the back."""
    from surface import section_at
    rows = []
    for h, shade in ((y, .72), (y+.004, 1.), (y+width-.003, 1.08), (y+width, .82)):
        w, d, _, z, _ = section_at(keeper.SHIRT, h)
        rows.append([(((w+.004)*sin(a), h, z+(d+.005)*cos(a)), color*shade)
                     for a in (tau*j/48 for j in range(48))])
    part.rings(rows, "canvas", [0.]*len(rows), capped=False)


def coast(look, *, head=None):
    """Jun: a sea-green half zip with a standing rib collar and a brass ring pull."""
    shirt, zip_pull, belt = _shirt(look)
    facing = Part("Zip facing")
    facing.loft([(2.56, .135, .125, 0, .003, .63), (2.60, .12, .116, 0, 0, 1.),
                 (2.66, .106, .103, 0, 0, 1.15), (2.675, .103, .10, 0, 0, .78)],
                look.coat*.66, 40, panel="canvas")
    for x, tone in ((-.011, look.skirt), (.011, look.skirt), (0., look.coat*.32)):
        facing.stroke([keeper._front(x, y, .008) for y in (2.328, 2.35, 2.455, 2.54)] +
                      [(x, 2.60, .126), (x, 2.67, .108)], .005, tone)
    zip_pull.stroke([(.017*sin(a), 2.447+.021*cos(a), .213) for a in
                     (tau*j/20 for j in range(21))], .004, look.gold, steps=1)
    zip_pull.oval((0., 2.47, .199), (.01, .014, .016), look.gold)
    _band(facing, look.skirt, 2.295, .013)
    return _travel(look, (shirt, zip_pull, belt, facing), head if head is not None else scout._headgear(look), scout._sleeves(look))


def sunday(look, *, head=None):
    """Ren: terracotta cricket knit with an ivory double stripe and a soft polo collar."""
    shirt, buttons, belt = _shirt(look)
    trim = Part("Cricket knit trim")
    for y, width in ((2.311, .016), (2.352, .052), (2.427, .012)):
        _band(trim, look.skirt, y, width)
    folded_collar(trim, keeper._front, look.skirt, look.coat, spread=.116)
    trim.stroke([keeper._front(0., h, .005) for h in (2.45, 2.54, 2.605, 2.65)], .014, look.coat*.6)
    for h in (2.49, 2.562, 2.615):
        buttons.oval(keeper._front(0., h, .019), (.009, .009, .004), look.skirt)
    return _travel(look, (shirt, buttons, belt, trim), head if head is not None else [apprentice._hair(look)], keeper._sleeves(look))


def linen(look, *, head=None):
    """Rowan: sand linen, dark horn buttons and an embroidered leaf at the pocket."""
    shirt, buttons, belt = _shirt(look)
    front = keeper._front
    folded_collar(shirt, front, look.coat, look.coat*1.14, spread=.132)
    for x, shade in ((-.016, .72), (.016, 1.16)):
        shirt.stroke([front(x, y, .004) for y, *_ in keeper.SHIRT], .003, look.coat*shade)
    for i in range(6):
        buttons.oval(front(0., 2.094+.097*i, .009), (.011, .011, .006), look.skirt)
    shirt.stroke([front(x, y, .005) for x, y in ((.067, 2.436), (.07, 2.34), (.112, 2.313),
                  (.157, 2.34), (.157, 2.436), (.067, 2.436))], .003, look.coat*.71, steps=1)
    for side in (-1, 1):
        buttons.stroke([front(.112+side*x, 2.362+h, .009) for x, h in
                        ((0., 0.), (.009, .014), (.021, .023))], [.002, .008, .001], look.trousers)
    return _travel(look, (shirt, buttons, belt), head if head is not None else [keeper._hair(look), keeper._straw_hat(look)], keeper._sleeves(look))
