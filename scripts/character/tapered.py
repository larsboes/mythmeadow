"""Pressed trousers tucked inside ankle boots."""

from math import cos, exp, sin

from surface import Part
from trail import trouser_top

# Height, half-width, depth, fraction of stance, fore/aft offset and light.
# Leave room for the raised outseam inside the tallest boot. The calf widens behind the shin.
_SECTIONS = (
    (.252, .054, .063, 1.00,  .000, .65),
    (.352, .059, .071, 1.00,  .000, .83),
    (.420, .061, .074, 1.00, -.002, .97),
    (.488, .063, .080, 1.00, -.004, 1.06),
    (.536, .065, .083, 1.00, -.005, .98),
    (.670, .084, .096, .984, -.012, 1.06),
    (.792, .094, .106, .958, -.013, 1.10),
    (.902, .090, .101, .925,  .001, 1.01),
    (.990, .087, .098, .887,  .014, .96),
    (1.041, .093, .105, .865,  .018, 1.09),
    (1.090, .092, .106, .850,  .017, .99),
    (1.160, .100, .112, .824,  .012, 1.07),
    (1.320, .116, .126, .790,  .002, 1.08),
    (1.490, .133, .142, .766, -.006, 1.05),
    (1.566, .140, .147, .760, -.009, 1.04),
    (1.620, .146, .153, .752, -.012, 1.02),
    (1.670, .150, .157, .745, -.015, 1.01),
    (1.715, .153, .160, .736, -.017, .99),
    (1.763, .155, .161, .722, -.017, .96),
    (1.815, .150, .155, .680, -.012, .94),
    (1.941, .108, .122, .602,  .000, .92),
)


def tapered_trousers(look):
    pants = Part("Pressed twill", binding="leg")
    cloth = look.trousers
    trouser_top(pants, cloth)
    for side in (-1, 1):
        rows = [(y, w, d, side * look.stance * shift, z, light) for y, w, d, shift, z, light in _SECTIONS]

        def drape(p, color, a, i, side=side):
            # Break the pressed ridge at the knee. Tilt the compression folds toward the inseam.
            front = cos(a)
            knee = exp(-((p.y - 1.045) / .094) ** 2)
            fold = knee * sin(62 * p.y + side * sin(a) * 2.4) * max(0., -front)
            press = exp(-(sin(a) / .135) ** 2) * max(0., front) * (1 - knee) * min(1., max(0., (1.72 - p.y) / .22))
            p.z += .004 * press + .007 * fold
            p.y += .026 * side * sin(a) * knee
            return p, color * (1 + .16 * press + .12 * fold)

        pants.loft(rows, cloth, 32, drape, "leg", mirror=side < 0)
        # The inset stripe follows the outseam and disappears into the boot.
        edge = [(x + side * w, y, z) for y, w, _, x, z, _ in rows[:-2]]
        pants.stroke(edge, .006, cloth * .59, sides=6)
        pants.stroke([(x + side * .002, y, z + .008) for x, y, z in edge], .0024, cloth * 1.38, sides=5)
    return pants
