"""Kit's compass rose, contour stitching and engraved brass clasps."""

from math import cos, sin, tau

from surface import Part, rgb


def compass(front, gold):
    """Pin the enamel dial to the lapel. Keep the needle independent of button dye."""
    pin = Part("Compass brooch")
    center = .097, 2.488

    def point(angle, radius, lift):
        return front(center[0] + radius * sin(angle), center[1] + radius * cos(angle), lift)

    angles = [-tau * i / 24 for i in range(24)]
    # Follow the lapel curvature even at the raised rim.
    pin.rings([[(point(a, r, h), color) for a in angles] for r, h, color in (
        (.029, .012, gold * .45), (.029, .022, gold), (.026, .024, gold * 1.22),
        (.024, .023, rgb("272338")), (.002, .024, rgb("43253a")),
    )], None, [1., .8, .6, .4, 0.])
    for i in range(8):
        a = i * tau / 8
        length = .034 if i == 0 else .019 if i % 2 else .025
        shade = 1.42 if i == 0 else 1.05 if i % 2 else 1.24
        pin.stroke([point(a, r, .027) for r in (.002, .009, length)],
                   [.003, .005 if i % 2 == 0 else .003, .0009],
                   gold * shade, depth=.52, sides=6)
    pin.oval(point(0, 0, .029), (.005, .005, .003), rgb("f4d18a"), 8, 4)
    return pin


def contours(thread, front, x, y, lift, color):
    """Nested contour lines around a surveyed summit, fitted to the pocket surface."""
    for k in range(3):
        path = []
        for j in range(15):
            a = tau * j / 14
            r = (.012 + .011 * k) * (1 + .21 * sin(3 * a + .6) + .11 * cos(2 * a))
            dx = .007 * k + r * cos(a)
            path.append(front(x + dx, y + .69 * r * sin(a) + .32 * dx, lift))
        thread.stroke(path, .0016, color * (1 - .14 * k), depth=.62, sides=5, steps=1)
    thread.oval(front(x, y, lift), (.004, .004, .002), color * 1.28, 8, 4)


def engraved_clasp(case, x, y, z, gold):
    """A beveled buckle with short incised bearings on the top rail."""
    def face(u, v, lift=0.):
        return x + lift, y + v, z + u

    corners = [face(u, v) for u, v in ((-.014, -.016), (.014, -.016), (.014, .016),
                                        (-.014, .016), (-.014, -.016))]
    case.stroke(corners, .0036, gold, sides=6, steps=1)
    case.stroke([face(0, -.017, .004), face(0, .006, .006)], .0023, gold * 1.24, sides=6)
    for i in range(-2, 3):
        case.stroke([face(i * .005, v, .0035) for v in (.013 if not i else .015, .019)],
                    .0011, gold * .39, steps=1, sides=5)
