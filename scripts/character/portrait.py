"""Sculpt a warm, softly angular face and place the brushwork on its actual contours."""

from math import cos, exp, sin, sqrt

from surface import Part, mix, rgb


# Width and depth at each facial landmark. The upper cranium lives inside the hair.
PROFILE = [
    (2.474, .035, .047, .104, .81), (2.493, .096, .105, .064, .94),
    (2.530, .157, .163, .025, 1.), (2.578, .204, .195, .008, 1.04),
    (2.637, .244, .211, .002, 1.06), (2.693, .260, .219, .0, 1.04),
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
            + .042 * bump(0, 2.657, .032, .036) + .019 * bump(0, 2.71, .028, .075))


def portrait(look):
    skin = Part("Complexion", "skin")
    ink = Part("Eyes and expression")
    blush, dark = rgb("dd7557"), rgb("361f28")
    face = look.skin
    jaw = look.jaw

    def sculpt(point, color, angle, _):
        x, y, z = point
        if cos(angle) > 0:
            point.z += relief(x, y)
            rose = exp(-((abs(x)-.159)/.062)**2 - ((y-2.659)/.037)**2)
            color = mix(color, blush, .72 * rose)
            color = mix(color, rgb("ffbf87"), .24 * exp(-((y-2.64)/.15)**2 - (x/.085)**2))
        return point, color

    sections = []
    for a, b in zip(PROFILE, PROFILE[1:]):
        for i in range(3):
            y, w, d, z, value = (p + (q-p) * i/3 for p, q in zip(a, b))
            sections.append((y, w * jaw, d, 0, z, value))
    skin.loft(sections, face, 48, sculpt)
    skin.loft([(2.23, .097, .099, 0, 0, .74), (2.42, .103, .096, 0, 0, .95),
               (2.56, .111, .112, 0, 0, .68)], face)

    def mark(x, y, offset=.005):
        return (x, y, plane(x, y, jaw) + offset)

    for s in (-1, 1):
        ear = s * .25 * jaw
        skin.oval((ear, 2.677, .002), (.047, .067, .037), face)
        skin.oval((ear + s*.013, 2.678, .03), (.022, .036, .01), blush * .83)
        ink.oval((ear + s*.017, 2.626, .028), (.016, .018, .014), look.gold)
        # Tilt both eyes around the cheek. Layer the iris, lid and two small catchlights.
        cx, cy = look.eye_spacing * s, 2.739
        def eye_plane(point, color, angle, index):
            point.z += plane(point.x, point.y, jaw)
            return point, color

        def eye(dx, dy, z, w, h, color, d=.007):
            ink.oval((cx + dx*s, cy+dy, z), (w, h, d), color, 18, 8, eye_plane)
        eye(0, .002, .004, .064, .047, dark)
        eye(0, -.002, .008, .059, .040, rgb("fff1dc"))
        eye(-.003, .001, .014, .038, .042, dark)
        eye(-.003, -.006, .018, .031, .032, look.iris)
        eye(-.003, .004, .022, .024, .031, rgb("251922"))
        eye(-.014*s, .017, .031, .0105, .012, rgb("fffbe2"), .003)
        eye(.008*s, -.016, .028, .0045, .004, rgb("ffdc90"), .003)
        ink.stroke([mark(cx+s*dx, cy+dy, dz) for dx, dy, dz in [
            (-.062, -.004, .009), (-.043, .031, .014), (-.005, .045, .015),
            (.036, .039, .015), (.061, .019, .011), (.084, .031, .006)]],
            [.002, .006, .009, .009, .008, .001], dark)
        ink.stroke([mark(s*x, y) for x, y in [(.046, 2.818), (.080, 2.833),
                    (.125, 2.841), (.159, 2.837), (.187, 2.822)]], [.004, .012, .013, .008, .001], look.hair * .76)
        for x, y, size in [(.125, 2.665, .004), (.146, 2.652, .005), (.161, 2.669, .004), (.181, 2.657, .003)]:
            ink.oval(mark(x*s, y, .002), (size, size, size), rgb("a35038"), 6, 4)
        skin.oval(mark(s*.013, 2.639, .0), (.006, .0028, .0025), face * .76, 8, 4)
    skin.oval(mark(-.004, 2.666, .001), (.009, .004, .0025), rgb("f4b57f"), 8, 4)
    arc = [(x, 2.577 + look.smile * (x/.058)**2) for x in [-.058, -.033, 0., .033, .058]]
    ink.stroke([mark(x, y-.005) for x, y in arc], [.001, .009, .013, .009, .001], rgb("cd6851"))
    ink.stroke([mark(x, y, .014) for x, y in arc], [.003, .005, .006, .005, .003], rgb("722f2a"))
    return skin, ink
