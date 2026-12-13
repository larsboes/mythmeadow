"""Sculpt a warm, softly angular face and place the brushwork on its actual contours."""

from math import cos, exp, sin, sqrt

from surface import Part, mix, rgb


# Width and depth at each facial landmark. The upper cranium lives inside the hair.
PROFILE = [
    (2.472, .022, .042, .111, .84), (2.493, .077, .105, .064, .94),
    (2.530, .127, .163, .025, 1.), (2.578, .186, .195, .008, 1.04),
    (2.637, .216, .211, .002, 1.03), (2.693, .239, .219, .0, 1.02),
    (2.757, .263, .224, -.005, .99), (2.823, .264, .230, -.003, 1.02),
    (2.886, .257, .233, -.006, .91), (2.966, .224, .210, -.012, .79),
    (3.050, .156, .161, -.027, .76), (3.089, .040, .055, -.030, .67),
]


def plane(x, y, jaw):
    for a, b in zip(PROFILE, PROFILE[1:]):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            w, d, z = (p + t * (q - p) for p, q in zip(a[1:4], b[1:4]))
            return z + d * sqrt(max(0, 1 - (x / (w * jaw)) ** 2)) + relief(x, y)
    raise ValueError(f"Facial landmark outside the portrait: {y}")


def relief(x, y):
    def bump(cx, cy, w, h):
        return exp(-((abs(x)-cx)/w)**2 - ((y-cy)/h)**2)
    return (.017 * bump(.126, 2.66, .071, .06) - .011 * bump(.107, 2.75, .067, .055)
            + .055 * bump(0, 2.649, .031, .031) + .022 * bump(0, 2.707, .03, .088)
            + .009 * bump(0, 2.582, .062, .021))


def portrait(look):
    skin = Part("Complexion", "skin")
    ink = Part("Eyes and expression")
    blush, dark = rgb("bc6044"), rgb("281a1c")
    face = look.skin
    jaw = look.jaw

    def sculpt(point, color, angle, _):
        x, y, z = point
        if cos(angle) > 0:
            point.z += relief(x, y)
            rose = exp(-((abs(x)-.159)/.062)**2 - ((y-2.659)/.037)**2)
            brow = exp(-((abs(x)-.098)/.07)**2 - ((y-2.773)/.034)**2)
            color = mix(color, blush, .36 * rose)
            color = mix(color, rgb("f9ba82"), .19 * exp(-((y-2.64)/.15)**2 - (x/.085)**2))
            color *= 1 - .24*brow - .16*exp(-((y-2.553)/.009)**2 - (x/.043)**2)
        return point, color

    sections = []
    for a, b in zip(PROFILE, PROFILE[1:]):
        for i in range(3):
            y, w, d, z, value = (p + (q-p) * i/3 for p, q in zip(a, b))
            sections.append((y, w * jaw, d, 0, z, value))
    skin.loft(sections, face, 64, sculpt, panel="skin")

    def mark(x, y, offset=.005):
        return (x, y, plane(x, y, jaw) + offset)

    for s in (-1, 1):
        ear = s * .25 * jaw
        skin.oval((ear, 2.677, .002), (.047, .067, .037), face)
        skin.oval((ear + s*.013, 2.678, .03), (.022, .036, .01), blush * .83)
        ink.oval((ear + s*.017, 2.626, .028), (.016, .018, .014), look.gold)
        # The almond tapers into the socket. Curve the whites around the cheek and
        # clip the iris at the lids instead of stacking round spheres on the face.
        cx, cy = look.eye_spacing * s, 2.747
        def eye_plane(point, color, angle, index):
            rel = (point.x-cx)*s/.058
            point.y = cy + (point.y-cy)*(1-.48*abs(rel)) + .009*rel
            point.z += plane(point.x, point.y, jaw)
            return point, color

        ink.oval((cx, cy, .004), (.056,.022,.005), dark, 22, 10, eye_plane)
        ink.oval((cx, cy-.002, .008), (.052,.019,.004), rgb("f4e3ca"), 22, 10, eye_plane)

        def iris_plane(point, color, _angle, _index):
            point.y = max(cy-.018, min(cy+.012, point.y))
            point.z += plane(point.x, point.y, jaw)
            return point, color

        for radius, z, pigment in [(.024,.012,dark), (.020,.015,look.iris), (.012,.018,rgb("271b19"))]:
            ink.oval((cx-s*.003, cy+.004, z), (radius, radius, .003), pigment, 18, 8, iris_plane)
        ink.oval(mark(cx-.011, cy+.009, .023), (.005,.005,.002), rgb("fff9da"), 9, 4)
        ink.oval(mark(cx+.006, cy-.011, .019), (.003,.003,.002), rgb("f6c373"), 8, 4)
        for lid, value, widths in [
            ([(-.056,-.01),(-.035,.01),(-.005,.016),(.027,.019),(.053,.014),(.076,.022)],
             dark, [.002,.005,.007,.008,.006,.0008]),
            ([(-.057,.006),(-.027,.031),(.016,.039),(.047,.031)], face*.62, [.001,.003,.003,.001]),
            ([(.055,.011),(.045,-.007),(.023,-.015)], dark, [.004,.002,.001]),
        ]:
            ink.stroke([mark(cx+s*dx, cy+dy, .018) for dx,dy in lid], widths, value)
        for x in (.035, .049):
            ink.stroke([mark(cx+s*x,cy+.018,.016), mark(cx+s*(x+.019),cy+.032,.012)],
                       [.003,.0008], dark)
        ink.stroke([mark(s*x, y) for x, y in [(.038, 2.788), (.064, 2.801),
                    (.131, 2.818), (.158, 2.817), (.18, 2.805)]],
                   [.003,.010,.012,.007,.0008], look.hair*.68)
        for x, y, size in [(.125, 2.665, .002), (.146, 2.652, .003), (.161, 2.669, .002)]:
            ink.oval(mark(x*s, y, .002), (size, size, size), rgb("b66a47"), 6, 4)
        skin.oval(mark(s*.013, 2.639, .0), (.008, .004, .003), face * .76, 8, 4)
    skin.oval(mark(-.004, 2.666, .000), (.005, .003, .0025), rgb("f4b57f"), 8, 4)
    arc = [(x, 2.587 + look.smile * (x/.066)**2) for x in [-.066, -.033, 0., .033, .066]]
    ink.stroke([mark(x, y-.005) for x, y in arc], [.001, .007, .010, .007, .001], rgb("b96a51"))
    ink.stroke([mark(x, y, .009) for x, y in arc], [.003, .002, .002, .002, .003], rgb("572a24"))
    ink.stroke([mark(x, 2.564, .004) for x in (-.028,0,.028)], [.001,.005,.001], rgb("81402e"))
    for part in (skin, ink):
        part.fit_head(look.head_scale)
    skin.loft([(2.48, .083, .081, 0, 0, .79), (2.602, .079, .102, 0, .006, .98),
               (2.716, .063, .072, 0, .002, .88), (2.815, .069, .084, 0, .006, .54)], face)
    return skin, ink
