"""Pressed trousers with tucked or cropped cuffs."""

from math import cos, exp, pi, sin, tau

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


def tapered_trousers(look, *, cropped=False, relaxed=False, straight=False):
    pants = Part("Pressed twill", binding="leg")
    cloth = look.trousers
    if cropped or straight:
        sections = ((.408, .080, .091, 1., -.006, .64), (.416, .083, .094, 1., -.006, 1.14),
                    (.448, .083, .094, 1., -.007, 1.), (.457, .082, .093, 1., -.007, .85),
                    (.547, .082, .094, .99, -.009, 1.02), *_SECTIONS[5:16],
                    (1.670, .151, .157, .745, -.015, 1.01), (1.72, .153, .164, .73, -.015, 1.),
                    (1.766, .153, .173, .72, -.011, 1.), (1.824, .148, .176, .69, -.008, 1.04),
                    (1.889, .138, .171, .64, -.003, 1.06), (1.94, .124, .161, .57, 0., 1.),
                    (1.995, .102, .153, .47, 0., .94))
        if relaxed:
            # Release the cloth below the hip instead of cutting in toward the top of each thigh.
            sections = [*sections[:-11],
                        (1.32, .123, .134, .790, .002, 1.08),
                        (1.49, .136, .154, .766, -.006, 1.05),
                        (1.566, .140, .160, .760, -.009, 1.04),
                        (1.62, .146, .165, .752, -.012, 1.02),
                        # The two leg rings spread into one waist. Compensate for lost depth in the blend.
                        (1.67, .150, .185, .745, -.015, 1.01),
                        (1.72, .153, .190, .73, -.015, 1.),
                        (1.766, .153, .161, .72, -.011, 1.), (1.824, .148, .160, .69, -.008, 1.04),
                        (1.889, .138, .161, .64, -.003, 1.06), (1.94, .124, .161, .57, 0., 1.),
                        (1.995, .102, .153, .47, 0., .94)]
        else:
            pants.stroke([(0., 1.758, .148), (0., 1.82, .17), (0., 1.88, .17), (0., 1.958, .16)],
                         .0025, cloth*.56, sides=5)
    else:
        trouser_top(pants, cloth)
        sections = _SECTIONS
    if straight:
        # Let the cuff fall over low shoes. Keep the same hip and knee centers.
        sections = ((.222, .086, .102, 1., .001, .72), (.232, .088, .104, 1., .001, 1.06),
                    (.256, .087, .104, 1., .001, .98), (.361, .084, .101, 1., -.004, .96),
                    (.54, .086, .098, .99, -.009, 1.02), *sections[5:])
    for side in (-1, 1):
        rows = [(y, w, d, side * look.stance * shift, z, light) for y, w, d, shift, z, light in sections]

        def drape(p, color, a, i, side=side, rows=rows):
            if (cropped or straight) and p.y > 1.62:
                # The short top exposes the seat. Open the two inseams into matching
                # half-ellipses instead of covering the thigh ends with a third shell.
                u = ((side*a + pi/2) % tau)/tau
                half = pi*min(1., u*32/31)
                join = min(1., (p.y-1.62)/.146)
                _, w, d, cx, z, _ = rows[i]
                p.x += join*((cx+side*w)*sin(half)-p.x)
                p.z += join*(z+d*cos(half)-p.z)
            # Break the pressed ridge at the knee. Tilt the compression folds toward the inseam.
            front = cos(a)
            knee = exp(-((p.y - 1.045) / .094) ** 2)
            fold = knee * sin(62 * p.y + side * sin(a) * 2.4) * max(0., -front)
            press = exp(-(sin(a) / .135) ** 2) * max(0., front) * (1 - knee) * min(1., max(0., (1.72 - p.y) / .22))
            p.z += .004 * press + .007 * fold
            p.y += .026 * side * sin(a) * knee
            return p, color * (1 + .16 * press + .12 * fold)

        pants.loft(rows, cloth, 32, drape, "leg", mirror=side < 0)
        # The inset stripe runs from the cuff to the hip.
        edge = [(x + side * w, y, z) for y, w, _, x, z, _ in rows[:-2]]
        pants.stroke(edge, .006, cloth * .59, sides=6)
        pants.stroke([(x + side * .002, y, z + .008) for x, y, z in edge], .0024, cloth * 1.38, sides=5)
    return pants
