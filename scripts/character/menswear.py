"""Town coats and the three personal jackets. Keep the existing shoulder and hip pivots."""

from math import asin, cos, exp, sin, tau

import apprentice
import keeper
import scout
from autumn_coat import _scarf_and_turtleneck, _trench_coat, trench_sleeves
from figure import TORSO, arms
from footwear import boots
from garment_templates import contour_rows, folded_collar, section_surface
from surface import Part, section_at
from tapered import tapered_trousers
from travel_basics import bare_legs, trainers


def _boot_top(pair, trim, x, side, look, dark):
    """A low leather collar under the pressed trouser cuff."""
    pair.loft([(y, width, depth, x, .002, light) for y, width, depth, light in (
        (.232, .072, .088, .82), (.262, .075, .089, .98), (.335, .072, .084, 1.),
        (.342, .075, .086, 1.14), (.353, .075, .086, .91), (.355, .064, .074, .62),
    )], dark, 32, panel="leather", mirror=side < 0)


def _slacks(look):
    return tapered_trousers(look, relaxed=True, straight=True)


def _trench(look, hair):
    coat, clasp = _trench_coat(look)
    # Straighten the waist through the belt, the lining and the metalwork together.
    for piece in (coat, clasp):
        piece.points = [(x * (1 + .095 * exp(-((y - 2.08) / .16)**2)), z, y)
                        for x, z, y in piece.points]
    return [hair, coat, _scarf_and_turtleneck(look), clasp, trench_sleeves(look), arms(look),
            _slacks(look), *boots(look, _boot_top, "532f2a")], []


def jun_chic(look):
    return _trench(look, scout._headgear(look)[0])


def ren_chic(look):
    return _trench(look, apprentice._hair(look))


def rowan_chic(look):
    return _trench(look, keeper._hair(look, bare=True))


def rambler(look, *, head=None):
    """Jun's indigo half zip, folded hood and leather crossbody strap."""
    shirt = Part("Indigo jersey", "coat", binding="tunic")
    shirt.loft(scout.TUNIC, look.coat, 48, panel="shirt")
    clasp = Part("Half zip and buckles", binding="clasp")
    piping = Part("Hood lining and zip tape", binding="sprigs")
    jacket = Part("Folded hood", "coat")
    jacket.loft([
        (2.31, .035, .025, 0, -.171, .64), (2.36, .12, .044, 0, -.17, .93),
        (2.51, .194, .064, 0, -.135, 1.07), (2.59, .168, .083, 0, -.093, .78),
        (2.65, .114, .103, 0, -.022, 1.11),
    ], look.coat, 36, panel="canvas")
    for s in (-1, 1):
        turn = [(.15*s, 2.562, -.144), (.175*s, 2.602, -.052), (.142*s, 2.62, .05),
                (.085*s, 2.562, .155), (.008*s, 2.491, .204)]
        jacket.stroke(turn, [.028, .048, .052, .037, .013], look.coat*1.14)
        piping.stroke([(x, y+.018, z+.013) for x, y, z in turn], .005, look.skirt)
    piping.stroke([scout.front(0., y, .008) for y in (2.32, 2.355, 2.455, 2.508)], .006, look.skirt)
    clasp.oval(scout.front(0., 2.45, .016), (.009, .021, .006), look.gold)
    return [*(head if head is not None else [scout._headgear(look)[0]]), shirt, jacket, piping, clasp, scout._gear(look, clasp, flap=False),
            *scout._sleeves(look), arms(look, rolled=True), tapered_trousers(look),
            *boots(look, scout._trail_cuff, "353d4c")], []


def ridge(look, *, head=None):
    """Waxed field jacket with a corduroy collar, storm flap and inset breast pockets."""
    jacket = Part("Waxed twill", "coat", binding="jacket")
    facing = Part("Corduroy and piping", binding="sprigs")
    snaps = Part("Antique brass", binding="clasp")
    # Keep the hem clear of the thigh. Ease the waist below the pocket welts.
    shell = [(1.932, .264, .195, 0, .001, .73), (1.954, .265, .195, 0, .001, 1.),
             (2.088, .222, .171, 0, .003, .89), (2.155, .213, .163, 0, .003, 1.),
             *scout.TUNIC[6:]]

    def front(x, y, lift=0.):
        return section_surface(shell, x, y, lift=lift)

    cloth, cord = look.coat, look.skirt
    jacket.loft(list(contour_rows(shell)), cloth, 56, panel="shirt")
    folded_collar(facing, front, cord, cord*1.35, spread=.14)
    for s in (-1, 1):
        for x, shade in ((.021, .55), (.026, 1.21)):
            jacket.stroke([front(s*x, y, .004) for y, *_ in shell], .003, cloth*shade)
        # A double yoke seam runs behind the flap on each side.
        for side in (-1, 1):
            points = [section_surface(shell, s*i*.022, 2.48+.003*i, side=side, lift=.004) for i in range(10)]
            jacket.stroke(points, .004, cloth*.62)
        # Keep the outside of each flap against the curved chest.
        rows = []
        for y, dip, lift, shade in ((2.375, .023, .008, .61), (2.382, .023, .012, 1.13),
                                   (2.436, 0., .012, 1.07), (2.443, 0., .004, .84)):
            rows.append([(front(s*(.055+i*.014), y-dip*(1-abs(i-4)/4), lift), cloth*shade) for i in range(9)])
        jacket.patch([row[::s] for row in rows], "canvas", [1., .87, .1, 0.])
        seam = [(.056, 2.39), (.056, 2.256), (.112, 2.233), (.167, 2.256), (.167, 2.39)]
        jacket.stroke([front(s*x, y, .004) for x, y in seam], .003, cloth*.66, steps=1)
        snaps.oval(front(s*.111, 2.383, .015), (.011, .011, .006), look.gold)
        facing.stroke([front(s*(.115+i*.008), 2.008+.021*i, .006) for i in range(8)], .009, cord)
    for i in range(6):
        snaps.oval(front(0., 2.003+i*.102, .009), (.011, .011, .006), look.gold)
    crown = head if head is not None else [keeper._hair(look, bare=True)]
    return [*crown, jacket, facing, snaps, *scout._sleeves(look), arms(look, rolled=True),
            _slacks(look), *boots(look, _boot_top, "533729")], []


def _windbreaker(look):
    """A soft blouson with an open front, turned ribbing and welt pockets."""
    jacket = Part("Sage blouson", "coat", binding="jacket")
    lining = Part("Zip piping", binding="sprigs")
    hardware = Part("Zip pull", binding="clasp")
    rows = []
    for y, edge in apprentice._OPENING:
        w, d, _, z, light = section_at(TORSO, y)
        ease = .019 + .014*exp(-((y-2.22)/.09)**2)
        angle = asin(edge/(w+ease))
        row = []
        for j in range(65):
            a = angle + (tau-2*angle)*j/64
            fold = sin(11*a + y*6)*exp(-((y-2.2)/.14)**2)
            point = ((w+ease)*sin(a), y, z+(d+ease+.004*fold)*cos(a))
            row.append((point, look.coat*light*(1+.07*fold)))
        rows.append(row)
    jacket.patch(rows, "shirt", [(2.634-y)/.546 for y, _ in apprentice._OPENING])
    for edge in (0, -1):
        points = [row[edge][0] for row in rows]
        jacket.stroke(points, .009, look.coat*.76)
        lining.stroke([(x, y, z+.007) for x, y, z in points], .003, look.gold*.92)
    hardware.oval(rows[1][0][0], (.011, .023, .013), look.gold)
    jacket.stroke([p for p, _ in rows[0]], .019, look.coat*.78, steps=1)
    jacket.stroke([p for p, _ in rows[-1]], .014, look.coat*.86, steps=1)
    for side in (-1, 1):
        jacket.stroke([apprentice._jacket_front(side*x, y, .019)
                       for x, y in ((.167, 2.17), (.155, 2.24), (.133, 2.314))], .009, look.coat*.74)
    return jacket, lining, hardware


def blouson(look, *, head=None):
    shell, trim, pull = _windbreaker(look)
    return [*(head if head is not None else [apprentice._hair(look)]), apprentice._sweater(look), shell, trim, pull, apprentice._belt(look, pull),
            *apprentice._sleeves(look), arms(look, rolled=True), _slacks(look),
            bare_legs(look, ankle_only=True), trainers(look, low=True)], []


def aviator(look, *, head=None):
    """Rowan's chestnut jacket has a cream collar and a shearling hem."""
    jacket, trim, buttons = apprentice._jacket(look, shearling=True)
    for s in (-1, 1):
        trim.stroke([apprentice._jacket_front(s*x, 2.097, .009)
                     for x in (.064, .11, .16, .19)], .012, look.skirt)
    return [*(head if head is not None else [keeper._hair(look, bare=True)]), apprentice._sweater(look), jacket, trim, buttons,
            apprentice._belt(look, buttons), *keeper._sleeves(look), arms(look, rolled=True),
            _slacks(look), *boots(look, _boot_top, "744528")], []
