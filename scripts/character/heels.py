"""Almond-toe ankle boots. The heel, sole and upper move as one rigid foot."""

from collections.abc import Callable
from dataclasses import dataclass
from math import cos, exp, sin, tau

from surface import Part, rgb


@dataclass(frozen=True)
class Cut:
    height: float
    tip: float
    top: float
    finish: Callable
    low_cut: bool = False


def _last(pair, x, side, look, cut):
    leather = look.boots
    height, tip, top = cut.height, cut.tip, cut.top
    sole = rgb("301d25")
    # The heel curves forward from the counter. Leave the space under the instep open.
    pair.loft([
        (0., tip, tip, x, -.048, .54),
        (.010, tip + .002, tip + .002, x, -.048, .84),
        (.014, tip, tip, x, -.048, 1.24),
        (height * .52, tip + .002, tip + .003, x, -.052, 1.02),
        (height * .83, .042, .039, x, -.054, 1.16),
        (height + .006, .052, .047, x, -.052, .86),
    ], sole, 24)

    pair.loft([(.012, tip + .002, tip + .002, x, -.048, .85),
               (.017, tip + .002, tip + .002, x, -.048, 1.16)], look.gold * .80, 24)

    # Each ring runs around the foot. Keep the sole and welt on the same curve,
    # then fade the pitch out of the vamp before the ankle.
    rows = []
    for h, width, depth, center, pitch, color in (
        (0., .072, .165, .064, 1., sole * .66),
        (.006, .078, .170, .064, 1., sole),
        (.014, .078, .170, .064, 1., leather * .72),
        (.018, .075, .168, .064, 1., sole),
        (.026, .076, .166, .064, 1., leather),
        (.048, .075, .155, .056, .98, leather * 1.24),
        (.071, .071, .135, .040, .92, leather * 1.15),
        (.102, .066, .112, .020, .80, leather),
        (.144, .064, .093, .008, .62, leather * 1.04),
        (.195, .068, .083, .002, .32, leather * .91),
        (.242, .065, .080, 0., 0., leather),
        (top - .010, .077, .090, 0., 0., leather * 1.15),
        (top, .075, .088, 0., 0., leather * .75),
        (top - .006, .064, .076, 0., 0., sole),
    ):
        if cut.low_cut and h > .071:
            break
        row = []
        for j in range(48):
            a = tau * j / 48
            front, across = cos(a), sin(a)
            t = min(1., max(0., (front + .32) / .70))
            rise = height * (1 - t * t * (3 - 2 * t)) + .014 * max(0., (front - .50) * 2) ** 2
            waist = .22 * exp(-((front + .12) / .34) ** 2)
            taper = (.49 if cut.low_cut else .32) * max(0., front) ** 4
            dx = width * (across * (1 - pitch * (waist + taper)) - side * .06 * max(0., front)**3 * pitch)
            point = (x + dx, h + pitch * rise, center + depth * front)
            polish = .34 * exp(-((front - .78) / .16) ** 2) * pitch
            row.append((point, color * (.91 + .14 * cos(a + .5) + polish)))
        rows.append(row)
    if cut.low_cut:
        # Roll the opening down from the heel counter, leaving the instep exposed.
        for inset, lift, value in ((0., -.006, .83), (.001, 0., 1.18), (.006, -.003, .63), (.008, -.014, .46)):
            row = []
            for j in range(48):
                a = tau*j/48
                front = cos(a)
                w = .070 - inset - .011*max(0., front)
                y = .137 - .045*front + .016*front**2 + lift
                row.append(((x+w*sin(a), y, .016+(.101-inset)*front), leather*value))
            rows.append(row)
    pair.rings(rows, "neutral", [0.] * len(rows), capped=False)
    # Close the arched underside across the width, not with a flat fan through the instep.
    rim = rows[0]
    pair.patch([[rim[j], rim[-1-j]] for j in range(len(rim) // 2)])


def _laces(trim, x, side, look):
    # Cross the curved vamp, with a bright eyelet at each end of the lace.
    rows = ((.024, .110, .137), (.026, .133, .116), (.028, .158, .099), (.030, .185, .086))
    for sign in (-1, 1):
        for i, (dx, y, z) in enumerate(rows):
            eye = (x + sign * dx, y, z)
            trim.oval(eye, (.006, .006, .005), look.gold, 8, 4)
            if i:
                width, h, depth = rows[i - 1]
                trim.stroke([(x - sign * width, h, depth), (x, (h+y)/2, (depth+z)/2 + .009), eye],
                            .003, look.boots * 1.65, sides=6)


def _buttons(trim, x, side, look):
    # A sweeping button flap with brass seed studs like the waistcoat.
    edge = [(x + side * dx, y, z) for dx, y, z in (
        (.009, .162, .101), (.026, .208, .080), (.036, .258, .071),
        (.044, .306, .070), (.054, .352, .065))]
    trim.stroke(edge, .004, look.boots * .58, sides=6)
    for px, y, z in edge[1:-1]:
        trim.oval((px + side * .010, y, z - .005), (.009, .010, .008), look.gold, 10, 5)


def _buckle(trim, x, side, look):
    trim.loft([(y, r, r + .014, x, 0., v) for y, r, v in (
        (.284, .067, .70), (.288, .073, 1.06), (.316, .075, 1.), (.320, .069, .70),
    )], look.boots * .65, 28, panel="strap")
    trim.stroke([(x + side * dx, y, z) for dx, y, z in (
        (.051, .285, .066), (.070, .285, .030), (.071, .319, .031),
        (.052, .319, .067), (.051, .285, .066))], .004, look.gold, steps=1)
    trim.stroke([(x + side * .063, .302, .054), (x + side * .053, .302, .068)], .003, look.gold)


def _bow(trim, x, side, look):
    knot = (x + side * .012, .218, .086)
    for s in (-1, 1):
        trim.stroke([knot, (x + .038 * s, .234, .076), (x + .052 * s, .219, .065),
                     (x + .037 * s, .209, .078), knot], [.006, .013, .011, .009, .005],
                    look.coat * .88, depth=.42, steps=3)
        trim.stroke([knot, (x + .021 * s, .192, .090), (x + .030 * s, .160, .102)],
                    [.006, .010, .008], look.coat, depth=.4)
    trim.oval(knot, (.011, .011, .009), look.gold, 10, 5)


def _piping(trim, x, side, look):
    trim.stroke([(x+side*.014, .125, -.092), (x+side*.01, .173, -.086),
                 (x, .198, -.085)], .003, look.boots*1.35, sides=6)
    trim.oval((x, .198, -.085), (.011, .005, .004), look.gold*.92, 10, 5)


PUMP = Cut(.100, .020, .198, _piping, low_cut=True)
WALK = Cut(.071, .044, .256, _laces)
OXFORD = Cut(.090, .034, .256, _laces)
BUTTON = Cut(.096, .030, .358, _buttons)
BUCKLE = Cut(.124, .021, .464, _buckle)
LACE = Cut(.069, .042, .317, _laces)
BOW = Cut(.083, .034, .256, _bow)


def heels(look, cut, shaft=None):
    """Fit a short cuff or add a full shaft on the same rigid binding."""
    pair = Part("Curved heels", binding="boot")
    trim = Part("Ankle trim", binding="boot")
    for side in (-1, 1):
        x = side * look.stance
        _last(pair, x, side, look, cut)
        cut.finish(trim, x, side, look)
        if shaft:
            shaft(pair, trim, x, side, look, look.boots)
    return pair, trim
