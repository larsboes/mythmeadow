"""Lightweight travel knits, cropped sleeves and low walking shoes for Mira."""

from math import cos, exp, sin, tau

from figure import ARM, TORSO, bust_light
from garment_templates import contour_rows
from surface import Part, rgb


def knit(look, cloth, edge, color, *, scoop, piping):
    """Turn the neckline back onto bare skin. Bind its edging to the same surface as the knit."""
    sections = [*contour_rows(TORSO[:-1]), (2.62, .142, .110, 0., .003, 1.03),
                (2.624, .112, .104, 0., .004, .92)]
    rows = []
    for y, w, d, _, z, light in sections:
        row = []
        for j in range(64):
            a = tau*j/64
            front = max(0., cos(a))
            pull = exp(-((y-2.117)/.079)**2)
            folds = pull*(sin(7*a + 18*y) + .4*cos(11*a - 24*y))
            radius = .004*folds
            # Lower the entire front fan, not just its edge. Otherwise the next
            # row bridges the scoop and leaves a triangle across bare skin.
            turn = max(0., (y-2.457)/.167)
            x = (w + radius)*sin(a)
            h = y - turn*(scoop*front**2 + .011*sin(a)**2)
            depth = z + (d + radius)*cos(a) + turn*scoop*.55*front**2
            value = light*(.93 + .07*cos(a+.42) + .078*folds)*bust_light(look, x, h, front)
            row.append(((x, h, depth), color*value))
        rows.append(row)
    cloth.rings(rows, "shirt", [(2.624-section[0])/.645 for section in sections], capped=False)
    # Shape the knit with side seams and a pair of tapered darts drawn on the actual rings.
    for side in (-1, 1):
        for j, shade in ((16, .69), (15, 1.15)):
            line = [row[side*j][0] for row in rows]
            cloth.stroke(line, .0022, color*shade, sides=5, steps=1)
        dart = [row[side*6][0] for row in rows if 2.045 < row[0][0][1] < 2.34]
        cloth.stroke(dart, [.0025*(1-i/len(dart)) for i in range(len(dart))], color*.70, sides=5, steps=1)
    rim = [point for point, _ in rows[-1]]
    edge.stroke([*rim, rim[0]], .006, color*.81, sides=6, steps=1)
    edge.stroke([(x, y+.003, z+.002) for x, y, z in [*rim, rim[0]]], .0022, piping, sides=5, steps=1)


def cap_sleeves(look):
    sleeves = Part("Cap sleeves", "coat", "sleeves")
    for side in (-1, 1):
        rows = [(y, w+.012, d+.012, side*x, z, value) for y, x, w, d, z, value in ARM if y >= 2.405]
        rows.insert(0, (2.392, .079, .092, side*.256, 0., .68))

        def tilt(p, color, a, i, side=side):
            p.y += .036*sin(a)*side*max(0., (2.54-p.y)/.148)
            return p, color

        sleeves.loft(rows, look.coat, 36, tilt, "canvas", open_hem=True)
        sleeves.stroke([(side*.254+.080*sin(a), 2.405+.033*sin(a)*side, .093*cos(a))
                        for a in (tau*j/36 for j in range(37))], .0023, look.coat*1.25, steps=1)
    return sleeves


def dress_sleeves(look):
    """Short set-in sleeves with a folded return, a pitched cuff and a soft shoulder line."""
    sleeves = Part("Ivory short sleeves", binding="sleeves")
    for s in (-1, 1):
        sections = [
            (2.338, .264, .072, .077, -.005, .68), (2.309, .27, .075, .082, -.006, .75),
            (2.309, .27, .081, .089, -.006, .94), (2.317, .269, .082, .09, -.006, 1.07),
            (2.327, .268, .081, .089, -.005, .96), (2.334, .267, .080, .088, -.005, .89),
            (2.359, .263, .080, .089, -.004, 1.02), (2.408, .254, .081, .092, -.001, 1.04),
            (2.472, .244, .088, .100, .001, 1.06), (2.524, .232, .085, .094, .002, 1.09),
            (2.566, .215, .074, .080, .002, 1.10), (2.594, .192, .055, .061, 0., 1.04),
            (2.608, .177, .031, .034, 0., .98),
        ]

        def drape(p, color, a, i, side=s):
            outer = side*sin(a)
            pull = exp(-((p.y-2.435-.044*outer)/.072)**2)
            crease = sin(55*p.y+3*outer) * pull
            p.y += .017*outer*max(0., (2.49-p.y)/.18)
            p.z += .004*crease*cos(a)
            return p, color*(1 + .071*crease + .034*cos(a))

        sleeves.loft([(y, w, d, x*s, z, v) for y, x, w, d, z, v in sections],
                     look.coat, 36, drape, "canvas", open_hem=True)
        for y, shade in ((2.324, .76), (2.328, 1.10)):
            sleeves.stroke([(s*.268+.082*sin(a), y+.015*s*sin(a), -.005+.09*cos(a))
                            for a in (tau*j/36 for j in range(37))], .0016, look.coat*shade, sides=5, steps=1)
    return sleeves


def bare_legs(look, *, ankle_only=False, tights=False):
    legs = Part("Tights" if tights else "Bare legs", None if tights else "skin", "leg")
    tone = look.trousers*.54 + look.skin*.19 if tights else look.skin
    for side in (-1, 1):
        sections = [(.134, .048, .057, 1., .006, .75), (.226, .050, .060, 1., 0., .98),
                    (.283, .056, .064, 1., -.003, 1.05), (.361, .055, .066, 1., -.007, 1.),
                    (.448, .062, .072, .994, -.013, .97)]
        if not ankle_only:
            sections.extend([
                (.55, .070, .083, .987, -.019, 1.02), (.68, .082, .098, .976, -.028, 1.05),
                (.794, .088, .102, .957, -.022, 1.08), (.886, .083, .091, .92, -.010, 1.),
                (.971, .076, .087, .88, .005, .90), (1.049, .081, .098, .86, .018, 1.06),
                (1.12, .085, .105, .834, .014, .98), (1.246, .100, .117, .8, .006, 1.04),
                (1.371, .116, .130, .784, -.002, 1.), (1.536, .128, .139, .762, -.012, .83),
                (1.69, .129, .13, .70, -.016, .71), (1.79, .10, .107, .62, -.016, .6),
            ])
        legs.loft([(y, w, d, shift*look.stance*side, z, v) for y, w, d, shift, z, v in sections], tone, 32)
    return legs


def trainers(look, *, low=False):
    """The white leather pair has a lower collar than the cream canvas originals."""
    shoes = Part("White leather sneakers" if low else "Canvas trainers", binding="boot")
    cream = look.boots
    sole, accent = (rgb("e7e5df"), rgb("cec8bc")) if low else (rgb("f7ead3"), rgb("965e42"))
    for side in (-1, 1):
        x = side*look.stance

        rows = []
        for y, w, d, center, tone in (
            (0., .076, .171, .067, sole*.53), (.008, .082, .176, .067, sole*.95),
            (.032, .083, .176, .067, sole*1.09), (.039, .082, .175, .067, sole*.81),
            (.043, .081, .174, .067, sole*1.05), (.045, .080, .173, .067, cream*.81),
            (.063, .081, .169, .066, cream), (.082, .078, .158, .058, cream*1.13),
            (.101, .074, .131, .035, cream*1.05), (.143, .067, .098, .004, cream*.93),
            (.169, .067, .084, -.010, cream*1.01), (.182, .070, .086, -.009, cream*1.11),
            (.193, .065, .082, -.010, cream*.96), (.188, .058, .073, -.010, cream*.54),
        ):
            row = []
            for j in range(48):
                a = tau*j/48
                z = center + d*cos(a)
                arch = exp(-((z-.040)/.046)**4)
                drop = .034*max(0., (y-.11)/.083)*(1.-.44*max(0., cos(a))) if low else 0.
                point = (x+w*sin(a), y+.042*arch*max(0., 1.-y/.092)-drop, z)
                row.append((point, tone*(1.-.15*arch)))
            rows.append(row)
        shoes.rings(rows, "neutral", [0.]*len(rows), capped=False)
        # Bridge across the sole, not along its length, so the sole follows the arch.
        shoes.patch([[rows[0][j], rows[0][-1-j]] for j in range(24)])
        shoes.stroke([(x, .058, -.104), (x, .12 if low else .145, -.096), (x, .162 if low else .196, -.088)], .018, accent, depth=.28)
        # A curved toe seam follows the toe box rather than cutting across the vamp.
        shoes.stroke([rows[7][j][0] for j in range(-9, 10)], .0022, cream*(.87 if low else .74), sides=5, steps=1)
        for sign in (-1, 1):
            shoes.stroke([(x+sign*dx, y, z) for dx, y, z in (
                (.066, .053, -.032), (.075, .082, .017), (.068, .102, .078), (.026, .112, .128),
            )], .004, accent, sides=5)
            for i in range(3):
                y, z = .110+.014*i, .144-.023*i
                shoes.oval((x+sign*.026, y, z), (.006, .005, .006), accent, 8, 4)
                shoes.stroke([(x+sign*.026, y, z), (x, y+.010, z-.004), (x-sign*.026, y+.014, z-.023)],
                             .004, sole*1.14, sides=6)
    return shoes
