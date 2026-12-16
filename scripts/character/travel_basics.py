"""Lightweight travel knits, cropped sleeves and low walking shoes for Mira."""

from math import cos, exp, sin, tau

from figure import ARM, TORSO, bust_light
from garment_templates import contour_rows, folded_collar
from surface import Part, rgb


def knit(look, cloth, edge, color, *, scoop, piping, split=0.):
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
            # The blouse opens between the collar points, not across the whole shoulder.
            drop = scoop + split*max(0., 1-abs(sin(a))/.52)
            h = y - turn*(drop*front**2 + .011*sin(a)**2)
            depth = z + (d + radius)*cos(a) + turn*drop*.55*front**2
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


def shirt_front(look, bodice, clasp, front, *, spread):
    """Fold a point collar over a pressed placket with small shell buttons."""
    folded_collar(bodice, front, look.coat, look.coat*1.09, spread=spread)
    # A raised placket follows the shirt instead of bridging across the bust.
    for side in (-1, 1):
        bodice.stroke([front(.015*side, 2.048+.025*i, .006) for i in range(21)],
                      .0018, look.coat*.76, steps=1)
    for i in range(5):
        y = 2.105 + .098*i
        clasp.oval(front(0., y, .008), (.010, .010, .006), look.gold*.92)
        clasp.oval(front(0., y, .012), (.008, .008, .004), look.coat*1.15)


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


def dress_sleeves(look, *, cuff=None, turned=False):
    """Short set-in sleeves with a folded return, a pitched cuff and a soft shoulder line."""
    sleeves = Part("Set-in short sleeves", binding="sleeves")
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

        if turned:
            sections[5:7] = [(2.369, .26, .084, .093, -.004, 1.03),
                             (2.374, .26, .081, .090, -.004, .93),
                             (2.375, .26, .080, .089, -.004, .89)]

        def drape(p, color, a, i, side=s):
            outer = side*sin(a)
            pull = exp(-((p.y-2.435-.044*outer)/.072)**2)
            crease = sin(55*p.y+3*outer) * pull
            p.y += .017*outer*max(0., (2.49-p.y)/.18)
            p.z += .004*crease*cos(a)
            if cuff is not None and i <= (6 if turned else 5):
                color = cuff * (1 + .08*cos(18*a) - .07*(i == 5))
            return p, color*(1 + .071*crease + .034*cos(a))

        sleeves.loft([(y, w, d, x*s, z, v) for y, x, w, d, z, v in sections],
                     look.coat, 36, drape, "canvas", open_hem=True)
        for y, shade in ((2.324, .76), (2.328, 1.10)):
            sleeves.stroke([(s*.268+.082*sin(a), y+.015*s*sin(a), -.005+.09*cos(a))
                            for a in (tau*j/36 for j in range(37))], .0016, (look.coat if cuff is None else cuff)*shade, sides=5, steps=1)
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
    """Low, continuous rubber sole. Only the rounded toe turns up off the ground."""
    shoes = Part("White leather sneakers" if low else "Cream leather sneakers", binding="boot")
    cream = look.boots
    sole, accent = (rgb("e7e5df"), rgb("cec8bc")) if low else (rgb("f7ead3"), rgb("bc9c80"))
    for side in (-1, 1):
        x = side*look.stance

        rows = []
        for y, w, d, center, tone in (
            (0., .073, .171, .067, sole*.64), (.006, .078, .174, .067, sole*.92),
            (.023, .079, .174, .067, sole*1.07), (.027, .078, .173, .067, sole*.85),
            (.031, .078, .173, .067, sole*1.04), (.034, .077, .172, .067, cream*.87),
            (.054, .077, .168, .066, cream), (.075, .075, .154, .057, cream*1.08),
            (.098, .071, .134, .035, cream*1.04), (.132, .064, .101, .006, cream*.96),
            (.144, .063, .083, -.006, cream*1.03), (.149, .065, .082, -.006, cream*1.08),
            (.155, .062, .079, -.006, cream*.98), (.147, .054, .071, -.006, cream*.59),
        ):
            row = []
            for j in range(48):
                a = tau*j/48
                z = center + d*cos(a)
                toe = max(0., (z-.18)/.06)
                turn = .011*toe**2*max(0., 1-y/.10)
                # The back tab rises above a scooped collar that clears the ankle bones.
                collar = max(0., (y-.132)/.023)*(.012*cos(a)**2 + (.0 if low else .006))
                point = (x+w*sin(a), y+turn+collar, z)
                row.append((point, tone))
            rows.append(row)
        shoes.rings(rows, "neutral", [0.]*len(rows), capped=False)
        # Bridge across the sole to keep the upward bend confined to the toe.
        shoes.patch([[rows[0][j], rows[0][-1-j]] for j in range(24)])
        tab = .166 if low else .172
        shoes.stroke([(x, .047, -.103), (x, .110, -.091), (x, tab, -.085)], .011, accent, depth=.22)
        shoes.stroke([rows[7][j][0] for j in range(-9, 10)], .0017, cream*.83, sides=5, steps=1)
        for sign in (-1, 1):
            # A tonal stitched panel follows the quarter, rather than a raised contrasting stripe.
            seam = [rows[i][sign*j][0] for i, j in ((5, 16), (6, 15), (7, 13), (8, 10), (9, 6))]
            shoes.stroke(seam, .0019, cream*.82, sides=5)
            for i in range(3):
                y, z = .103+.013*i, .147-.023*i
                shoes.oval((x+sign*.024, y, z), (.005, .004, .005), accent, 8, 4)
                shoes.stroke([(x+sign*.024, y, z), (x, y+.010, z-.004), (x-sign*.024, y+.013, z-.023)],
                             .0034, sole*1.12, sides=6)
    return shoes
