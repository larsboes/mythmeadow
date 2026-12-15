"""Field trousers, shaped cloth folds and reinforced pockets."""

from math import cos, exp, pi, sin

from surface import Part, mix, rgb, section_at

_LEG_SECTIONS = (
    (.623, .073, .081, 1.000,  .000,  .73),
    (.678, .089, .097, 1.000,  .002,  .91),
    (.736, .120, .123, 1.000,  .006, 1.07),
    (.792, .095, .105,  .992,  .000,  .90),
    (.858, .114, .121,  .966,  .006, 1.06),
    (.936, .107, .117,  .934,  .007, 1.03),
    (1.008, .094, .109, .882,  .011,  .96),
    (1.078, .104, .120, .854,  .018, 1.05),
    (1.146, .110, .127, .834,  .020, 1.09),
    (1.204, .103, .120, .812,  .012, 1.00),
    (1.276, .115, .132, .792,  .002, 1.08),
    (1.368, .128, .136, .785, -.005, 1.05),
    (1.474, .140, .140, .778, -.008, 1.04),
    (1.602, .150, .152, .760, -.012, 1.00),
    (1.702, .153, .157, .744, -.013,  .98),
    (1.802, .145, .152, .686, -.011, 1.00),
    (1.941, .108, .122, .602,  .000,  .95),
)

# Extend below the shortest boot and release the gathered folds above the tallest one.
_TUCKED_LEG = (
    (.548, .060, .068, 1., .000, .65),
    (.678, .069, .077, 1., .000, .91),
    (.760, .073, .082, 1., .000, 1.02),
    (.805, .084, .092, 1., .000, .96),
    *_LEG_SECTIONS[4:],
)


def _leg_point(x_stance, y, a, lift=0., sections=_LEG_SECTIONS):
    w, d, offset, z, _ = section_at(sections, y)
    return (x_stance * offset + (w + lift) * sin(a), y, z + (d + lift) * cos(a))


def _add_knee_pad(pants, x_stance, plum):
    """Build a sculpted hexagonal knee reinforcement pad and stitched border."""
    pad_base = mix(plum * .82, rgb("5f4939"), .56)
    stitch = rgb("866342")
    y_lo, y_hi = 1.006, 1.242
    n_rows, n_cols = 9, 9
    rows = []

    def half_span(u):
        # Wider across the upper-mid kneecap, tapering to blunt shield tips.
        if u < .58:
            t = u / .58
            return .15 + .52 * (t * (1.35 - .35 * t))
        t = (u - .58) / .42
        return .67 - .50 * (t * t)

    for r in range(n_rows):
        u = r / (n_rows - 1)
        y = y_lo + (y_hi - y_lo) * u
        span = half_span(u)
        # Subtle horizontal articulation crease across the knee bend.
        dart = exp(-((u - .46) / .11) ** 2)
        edge_v = sin(pi * u)
        row = []
        for c in range(n_cols):
            v = 2. * c / (n_cols - 1) - 1.
            a = v * span
            edge_h = max(0., 1. - v * v)
            bevel = (edge_v * edge_h) ** .45
            lift = .0015 + .0075 * bevel - .0022 * dart * edge_h
            pt = _leg_point(x_stance, y, a, lift)
            # Slight directional top-front highlight and articulation crease shadow.
            shade = .92 + .16 * cos(a + .35) + .08 * (u - .5) - .14 * dart * edge_h - .12 * (1. - bevel)
            row.append((pt, pad_base * shade))
        rows.append(row)

    pants.patch(rows)

    border = (
        [rows[r][0][0] for r in range(n_rows)]
        + [rows[-1][c][0] for c in range(1, n_cols)]
        + [rows[r][-1][0] for r in range(n_rows - 2, -1, -1)]
        + [rows[0][c][0] for c in range(n_cols - 2, -1, -1)]
    )
    pants.stroke(border, .0038, stitch, depth=.65, steps=2)
    # Subtle side dart tacks across the bend.
    for side in (-1, 1):
        pants.stroke(
            [_leg_point(x_stance, 1.114, side * .62, .005),
             _leg_point(x_stance, 1.112, side * .34, .0075)],
            [.0026, .0014], pad_base * .68, depth=.6,
        )


def _add_cargo_pocket(pants, studs, s, plum, gold):
    """Build a bellows cargo pouch, overhanging flap and dual brass snaps."""
    pouch_rows = [
        (1.354, .046, .054, s * .265, .042,  .64),
        (1.374, .069, .077, s * .269, .050, 1.09),
        (1.488, .069, .078, s * .267, .051, 1.04),
        (1.612, .066, .077, s * .262, .049, 1.00),
        (1.668, .054, .072, s * .255, .044,  .82),
    ]

    def pouch_sculpt(p, color, a, i):
        outer = s * sin(a)
        front = cos(a)
        _, _, _, cx, cz, _ = pouch_rows[i]
        dx, dz = p.x - cx, p.z - cz
        # Gently square the pouch corners so it reads as tailored utility canvas.
        square = 1. - .085 * cos(4. * a) * max(0., outer + .25)
        # Vertical center bellows pleat down the outer face.
        pleat = exp(-(front / .24) ** 2) * max(0., outer - .25) * (1. if 0 < i < 4 else .35)
        p.x = cx + dx * square - s * .0065 * pleat
        p.z = cz + dz * square
        shade = 1. - .18 * pleat + .05 * max(0., outer) * (1. - abs(front))
        return p, color * shade

    pants.loft(pouch_rows, plum, 20, pouch_sculpt, panel="pocket", mirror=s < 0)

    flap_rows = [
        (1.560, .062, .077, s * .263, .059,  .65),
        (1.576, .075, .081, s * .266, .057, 1.14),
        (1.628, .072, .081, s * .263, .054, 1.08),
        (1.672, .064, .079, s * .258, .049, 1.04),
    ]

    def flap_sculpt(p, color, a, i):
        outer = s * sin(a)
        front = cos(a)
        _, _, _, cx, cz, _ = flap_rows[i]
        # Slightly mitered flap lip with overhanging edge and subtle center dip.
        if i <= 1 and outer > 0.:
            p.y -= .008 * outer * (1. - .45 * front * front)
            p.x += s * .005 * outer
        square = 1. - .07 * cos(4. * a) * max(0., outer + .2)
        p.x = cx + (p.x - cx) * square
        p.z = cz + (p.z - cz) * square
        shade = 1.04 if i == 1 and outer > .2 else 1.
        return p, color * shade

    pants.loft(flap_rows, plum, 20, flap_sculpt, panel="canvas", mirror=s < 0)

    # Crisp shadow crease under the flap overhang and topstitch along the lip.
    flap_edge = [
        (s * .282, 1.564, -.020),
        (s * .329, 1.563,  .018),
        (s * .334, 1.559,  .056),
        (s * .328, 1.563,  .096),
        (s * .278, 1.566,  .134),
    ]
    pants.stroke(flap_edge, [.002, .0045, .005, .0045, .002], plum * .52, depth=.7)
    pants.stroke(
        [(x + s * .002, y + .011, z) for x, y, z in flap_edge],
        [.0015, .0025, .0028, .0025, .0015], plum * 1.24, depth=.6,
    )
    # Bottom pouch seam line.
    pants.stroke(
        [(s * .280, 1.366, -.016), (s * .326, 1.372, .048), (s * .280, 1.366, .118)],
        [.002, .0035, .002], plum * .60, depth=.7,
    )
    # Place a snap at each end of the flap.
    studs.oval((s * .266, 1.592,  .139), (.0085, .011, .006), gold, 8, 4)
    studs.oval((s * .276, 1.592, -.026), (.0085, .011, .006), gold, 8, 4)


_SLIM_LEG_SECTIONS = (
    (.285, .082, .092, 1.000,  .001,  .78),
    (.312, .086, .096, 1.000,  .001, 1.00),
    (.420, .088, .098, 1.000,  .001, 1.02),
    (.545, .090, .100, 1.000,  .002, 1.02),
    (.678, .093, .103, 1.000,  .002, 1.01),
    (.820, .097, .107,  .974,  .004, 1.02),
    (.960, .096, .108,  .912,  .008,  .99),
    (1.060, .099, .112,  .862,  .014, 1.04),
    (1.155, .103, .116,  .830,  .015, 1.06),
    (1.260, .112, .124,  .798,  .004, 1.05),
    (1.380, .124, .132,  .784, -.004, 1.04),
    (1.500, .136, .139,  .774, -.008, 1.03),
    (1.620, .147, .149,  .756, -.012, 1.00),
    (1.720, .151, .154,  .736, -.013,  .99),
    (1.815, .144, .150,  .680, -.010, 1.00),
    (1.941, .108, .122,  .602,  .000,  .95),
)


def _slim_point(x_stance, y, a, lift=0.):
    w, d, offset, z, _ = section_at(_SLIM_LEG_SECTIONS, y)
    return (x_stance * offset + (w + lift) * sin(a), y, z + (d + lift) * cos(a))


def trouser_top(pants, plum):
    """Join the legs under the waistband and add the fly and seat seams."""

    def pelvis_sculpt(p, color, a, i):
        back = max(0., -cos(a))
        # Soft seat fullness and subtle center-back seam contour.
        if 1 <= i <= 3:
            seam = exp(-((sin(a)) / .16) ** 2) * back
            p.z -= .008 * back * (1. - .8 * seam)
            color = color * (1. - .12 * seam)
        return p, color

    pants.loft([
        (1.717, .024, .081, 0, -.013,  .65),
        (1.782, .233, .132, 0, -.007,  .99),
        (1.838, .268, .155, 0, -.002, 1.03),
        (1.892, .276, .162, 0,  .000, 1.05),
        (1.946, .248, .159, 0,  .000, 1.00),
        (1.997, .215, .154, 0,  .000,  .94),
    ], plum, 28, pelvis_sculpt, panel="canvas")

    # Front fly, J-stitch and center-back seat seam.
    pants.stroke([(0, 1.742, .103), (0, 1.806, .143), (0, 1.875, .164), (0, 1.957, .157)], .004, plum * .55)
    pants.stroke([(.009, 1.801, .141), (.044, 1.827, .155), (.045, 1.953, .157)], .0025, plum * 1.32)
    pants.stroke([(0, 1.735, -.096), (0, 1.820, -.151), (0, 1.895, -.164), (0, 1.956, -.157)], .0035, plum * .56)


def trousers(look, *, knee_pads=True, cargo_pockets=True, slim=False, tucked=False):
    pants = Part("Cargo trousers", binding="leg")
    studs = Part("Pocket rivets", binding="leg")
    belt = Part("Belt and loops")
    plum, gold = look.trousers, look.gold
    trouser_top(pants, plum)

    if slim:
        for s in (-1, 1):
            x = look.stance * s

            def tailored_drape(p, color, a, i):
                if i == 0 or i == len(_SLIM_LEG_SECTIONS) - 1:
                    return p, color
                front = cos(a)
                back = max(0., -front)
                # Subtle tailored front press ridge & gentle back-of-knee ease, zero gaiter blousing.
                crease = exp(-(sin(a) / .14) ** 2) * max(0., front) * (1. if 1 <= i <= 12 else .4)
                back_knee = exp(-((p.y - 1.04) / .09) ** 2) * back * sin(24. * p.y)
                p.z += .0035 * crease + .0032 * back_knee
                shade = 1. + .045 * crease + .045 * back_knee
                return p, color * shade

            pants.loft(
                [(y, w, d, x * offset, z, value) for y, w, d, offset, z, value in _SLIM_LEG_SECTIONS],
                plum, 28, tailored_drape, "leg", mirror=s < 0,
            )
            # Crisp pressed center-front and center-back trouser creases from ankle hem to upper thigh.
            pants.stroke([_slim_point(x, y, 0., .0028) for y in (.31, .55, .82, 1.08, 1.38, 1.68)],
                         .0020, plum * 1.22, depth=.45, sides=5)
            pants.stroke([_slim_point(x, y, pi, .0022) for y in (.31, .58, .85, 1.12, 1.42)],
                         .0018, plum * 1.14, depth=.45, sides=5)
            # Clean outer side seam and neat ankle hem ring.
            pants.stroke([_slim_point(x, y, s * (pi / 2), .0018) for y in (.30, .58, .88, 1.18, 1.48, 1.76)],
                         .0020, plum * .66, depth=.55, sides=5)
            pants.stroke([_slim_point(x, .295, 2. * pi * j / 28, .002) for j in range(29)],
                         .0026, plum * .68, sides=5, steps=1)
            # Delicate diagonal hip tension crease and tailored slash pocket line.
            pants.stroke([(s * .152, 1.944, .126), (s * .208, 1.892, .110), (s * .244, 1.836, .084)],
                         [.0016, .0030, .0016], plum * .58, depth=.55)
            pants.stroke([(s * .052, 1.910, -.164), (s * .121, 1.911, -.157), (s * .184, 1.912, -.127)],
                         [.0018, .0036, .0018], plum * .64)
        return pants, belt, studs

    # Belt, buckle, prong and leather keeper loop.
    leather_belt = rgb("684531")
    belt.loft([
        (1.951, .231, .160, 0, 0,  .61),
        (1.959, .234, .163, 0, 0, 1.02),
        (2.018, .222, .158, 0, 0, 1.13),
        (2.026, .218, .153, 0, 0,  .74),
    ], leather_belt, 28, panel="strap")
    belt.stroke([
        (-.041, 2.018, .165), (.041, 2.018, .165), (.041, 1.957, .170),
        (-.041, 1.957, .170), (-.041, 2.018, .165),
    ], .006, gold, steps=1)
    belt.stroke([(-.041, 1.987, .174), (.012, 1.987, .174)], .005, gold)
    belt.stroke([(.064, 1.952, .162), (.064, 2.022, .159)], .011, leather_belt * 1.14, depth=.55)

    sections = _TUCKED_LEG if tucked else _LEG_SECTIONS
    calf_seam = (.70, .76, .805, .86) if tucked else (.70, .86)

    def seam(x, y, a, lift):
        return _leg_point(x, y, a, lift, sections)

    for s in (-1, 1):
        x = look.stance * s

        def gathered(p, color, a, i, s=s):
            if i == 0 or i == len(sections) - 1 or (tucked and i <= 3):
                return p, color
            outer = s * sin(a)
            front = cos(a)
            back = max(0., -front)
            phase = s * 3. * a + 11.5 * p.y
            wave = sin(phase) + .45 * cos(2. * phase - 4. * p.y)

            # Zone weights: strong shin blousing above gaiters, taut over front kneecap,
            # horizontal compression creases behind the knee, soft drape on thigh.
            if i <= 5:
                amp = (.011 if i in (2, 4) else .0065) * (.85 + .35 * max(0., front))
                droop = -.008 * max(0., wave) * (1. if i in (2, 4) else .45)
                shade = .11 * wave
            elif i <= 9:
                # Knee zone: keep front smooth for the knee pad, crease behind the knee.
                back_fold = sin(26. * p.y + .7 * outer) * back
                amp = .0025 * (1. - .6 * max(0., front))
                droop = .004 * back_fold
                p.z += .0075 * back_fold
                shade = .035 * wave + .12 * back_fold
            else:
                amp = .0055 if i == 10 else .0038
                droop = -.003 * wave
                shade = .06 * wave

            p.x += sin(a) * amp * wave
            p.z += cos(a) * amp * wave
            p.y += droop
            return p, color * (1. + shade)

        pants.loft(
            [(y, w, d, x * offset, z, value) for y, w, d, offset, z, value in sections],
            plum, 28, gathered, "leg", mirror=s < 0,
        )

        # Diagonal thigh tension crease and front hip slash-pocket opening.
        pants.stroke([(s * .014, 1.747, .092), (s * .066, 1.761, .119), (s * .162, 1.801, .145)],
                     [.001, .004, .001], plum * .83)
        pants.stroke([(s * .154, 1.946, .126), (s * .210, 1.894, .111), (s * .246, 1.838, .084)],
                     [.002, .0038, .002], plum * .54, depth=.6)
        pants.stroke([(s * .160, 1.944, .129), (s * .216, 1.892, .114), (s * .251, 1.838, .087)],
                     [.0015, .0022, .0015], plum * 1.24, depth=.6)

        # Sculpted knee pad + stitched rim.
        if knee_pads:
            _add_knee_pad(pants, x, plum)

        # Illustrated blousing fold shadow/highlight pairs above the gaiter and mid-shin.
        pants.stroke(
            [seam(x, .784, -s * .85, .002), seam(x, .744, 0., .003), seam(x, .722, s * .85, .002)],
            [.0015, .009, .0015], plum * .64,
        )
        pants.stroke(
            [seam(x, .800, -s * .85, .002), seam(x, .762, 0., .003), seam(x, .736, s * .85, .002)],
            [.0012, .005, .0012], plum * 1.28,
        )
        pants.stroke(
            [seam(x, .894, -s * .72, .002), seam(x, .868, s * .08, .003), seam(x, .848, s * .82, .002)],
            [.0012, .0065, .0012], plum * .68,
        )
        # Popliteal compression creases behind the knee.
        for ky, kw in ((1.032, .006), (1.106, .005)):
            pants.stroke(
                [seam(x, ky + .012, pi - .68, .002),
                 seam(x, ky, pi, .002),
                 seam(x, ky + .010, pi + .68, .002)],
                [.0015, kw, .0015], plum * .58,
            )

        # Outer side seam topstitch along the calf and lower thigh.
        pants.stroke(
            [seam(x, y, s * (pi / 2), .002) for y in (*calf_seam, 1.04, 1.22, 1.34)],
            .0024, plum * .62, depth=.6,
        )

        # Bellows cargo pocket, overhanging flap and dual brass snaps.
        if cargo_pockets:
            _add_cargo_pocket(pants, studs, s, plum, gold)

        # Back welt pocket + highlight lip, and front/side/back belt loops.
        pants.stroke([(s * .052, 1.910, -.165), (s * .121, 1.911, -.158), (s * .186, 1.912, -.128)],
                     [.002, .005, .002], plum * .62)
        pants.stroke([(s * .055, 1.918, -.166), (s * .122, 1.919, -.159), (s * .184, 1.920, -.130)],
                     [.0015, .0024, .0015], plum * 1.22)
        belt.stroke([(s * .110, 1.948, -.150), (s * .104, 2.031, -.145)], .014, look.coat * .91, depth=.55)
        belt.stroke([(s * .140, 1.947, .136), (s * .127, 2.031, .127)], .014, look.coat * .91, depth=.55)
        belt.stroke([(s * .234, 1.948, .004), (s * .224, 2.028, .004)], .012, look.coat * .91, depth=.55)

    return pants, belt, studs
