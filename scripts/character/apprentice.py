"""Ren's painted features, tousled dark hair, cropped denim chore jacket and work boots."""

from math import asin, cos, exp, pi, sin, sqrt, tau

import numpy as np

from detail import ramp, stroke
from figure import ARM, ROLL, TORSO, arms
from footwear import boots
from portrait import LIDS, SHEET_MIDLINE
from surface import Part, rgb, section_at
from trail import trousers


# Jacket torso ease over TORSO so the open denim shell clears the cable-knit sweater.
_JACKET_DW = .015
_JACKET_DD = .014

# Open-front jacket edge offsets from midline (y, half-opening x) from cropped hem to collar.
_OPENING = (
    (2.088, .062), (2.135, .060), (2.217, .058), (2.290, .058),
    (2.350, .060), (2.410, .064), (2.457, .068), (2.505, .072),
    (2.541, .076), (2.580, .078), (2.602, .076), (2.634, .068),
)


def expression(x, y):
    """Paint Ren's expressive dark brows, warm blush and cheerful open smile."""
    dx = x - SHEET_MIDLINE
    span = np.abs(dx)
    outer = (span - 18.0) / 10.
    brow = 70.8 - .75 * outer + 1.40 * outer**2 + .22 * np.sign(dx)
    weight = ramp(6.4, 11.8, span) * ramp(31.5, 23.8, span)
    brow_w = 1.26 + .30 * ramp(9.5, 15.0, span) * ramp(26.5, 21.0, span)
    brows = stroke(y - brow, brow_w) * weight * .94
    ink = .28 * stroke(y - 77.4 + .45 * outer - 1.40 * outer**2, .56) * weight
    ink += .30 * stroke(span - 1.4, 1.05) * stroke(y - 102.8 + .20 * span, .86)
    blush = stroke(span - 18.8, 6.8) * stroke(y - 95.8, 3.8)
    smile = 113.8 - .023 * dx**2
    upper = stroke(y - smile, .68) * ramp(12.6, 9.6, span)
    # Cheerful open grin: warm rose mouth interior with a soft upper-tooth highlight.
    cavity = ramp(smile - .2, smile + .9, y) * ramp(smile + 3.4, smile + 2.0, y) * ramp(9.6, 6.8, span)
    lower = stroke(y - (smile + 2.8), .62) * ramp(9.2, 6.4, span) * .62
    teeth = stroke(y - (smile + 1.05), .65) * ramp(8.4, 5.4, span)
    rose = .10 * blush + .58 * cavity + .24 * stroke(y - (smile + 3.6), 1.35) * stroke(dx, 6.8)
    wash = (1. - brows[..., None] * [.78, .82, .84]
            - ink[..., None] * [.84, .82, .78]
            - rose[..., None] * [.04, .34, .28]
            - (upper + lower)[..., None] * [.56, .70, .68])
    wash += teeth[..., None] * [.22, .24, .23]
    return np.clip(wash, .08, 1.32) * [188, 123, 86]


def irises(x, y):
    """Paint Ren's bright, warm dark-brown eyes normalized to portrait.py's hazel base."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, y - 83.8
    radius = np.hypot(rx, ry * .98)
    ring = ramp(5.05, 4.32, radius)
    lower = ramp(82.6, 86.8, y)
    crescent = lower * ramp(4.35, 3.05, radius) * ramp(1.60, 2.50, radius)
    fibers = .96 + .04 * np.cos(12. * np.arctan2(ry, rx) + radius)
    # Keep the amber ring normalized to [166, 112, 55] so look.iris dyes cleanly to dark brown.
    iris = ([68, 46, 30] + lower[..., None] * [98, 66, 25] + crescent[..., None] * [38, 28, 14]) * fibers[..., None]
    rim = ramp(3.55, 4.35, radius) * ring
    pupil = ramp(2.45, 1.72, radius)
    iris *= (1. - .60 * rim[..., None]) * (1. - .78 * pupil[..., None])
    sclera = (1. - .09 * ramp(83.2, 80.5, y)[..., None]) * [254, 249, 243]
    paint = (1. - ring[..., None]) * sclera + ring[..., None] * iris
    glint = np.clip(
        ramp(1.42, .74, np.hypot(rx + 1.72, ry + 1.24))
        + .78 * ramp(.88, .38, np.hypot(rx - 1.68, ry - 1.94)),
        0., 1.,
    )
    return paint + (255. - paint) * glint[..., None]


def _jacket_front(x, y, lift=0.):
    w, d, _, z, _ = section_at(TORSO, y)
    wj, dj = w + _JACKET_DW, d + _JACKET_DD
    return (x, y, z + dj * sqrt(max(0., 1. - (x / wj)**2)) + lift)


def _jacket_back(x, y, lift=0.):
    w, d, _, z, _ = section_at(TORSO, y)
    wj, dj = w + _JACKET_DW, d + _JACKET_DD
    return (x, y, z - dj * sqrt(max(0., 1. - (x / wj)**2)) - lift)


def _hair(look):
    """Build Ren's parted, windswept dark-brown medium-short hair with lively back tufts."""
    hair = Part("Apprentice hair", "hair", panel="lock")
    tone = look.hair

    def sheen(t, a, pigment):
        glow = exp(-((t - .38 - .04 * sin(3. * a)) / .14)**2)
        return pigment * (1. + .05 * cos(4. * a + t * 7.) + glow * (.18 + .08 * cos(6. * a)))

    def tuft(points, widths, value=1., *, depth=.64, sides=8, steps=3):
        hair.stroke(points, widths, tone * value, depth=depth, sides=sides, steps=steps, brush=sheen)

    def scalp(p, color, a, i):
        # Recess the front hairline above the brow so the base scalp never pokes through.
        front = max(0., cos(a))
        if i < 6:
            p.y += front**2 * (.34, .25, .16, .09, .04, .01)[i]
            p.z -= front * (.046, .036, .026, .018, .010, .004)[i]
        flow = 10. * a + 3.6 * (3.12 - p.y)
        return p, color * (1. + .045 * sin(flow) - .15 * front)

    hair.loft([
        (2.535, .102, .095, 0, -.092, .74), (2.615, .182, .162, 0, -.076, .84),
        (2.700, .222, .196, 0, -.052, .94), (2.790, .240, .218, 0, -.032, 1.00),
        (2.885, .246, .232, 0, -.022, 1.06), (2.975, .234, .230, 0, -.018, 1.08),
        (3.048, .184, .188, 0, -.018, 1.02), (3.092, .106, .114, 0, -.018, .92),
        (3.124, .032, .034, 0, -.018, .88),
    ], tone, 36, scalp)

    # Parted, layered side-swept bangs framing the forehead with lively central wisps.
    bangs = (
        ([(.016, 3.01, .165), (-.044, 2.965, .222), (-.118, 2.905, .234),
          (-.184, 2.842, .206), (-.222, 2.795, .162)], [.014, .038, .038, .024, .005], 1.12),
        ([(.008, 3.00, .178), (-.024, 2.938, .234), (-.076, 2.868, .238),
          (-.122, 2.818, .224)], [.010, .028, .026, .004], 1.08),
        ([(.018, 3.01, .165), (.072, 2.962, .222), (.138, 2.898, .226),
          (.194, 2.838, .194), (.226, 2.792, .154)], [.014, .038, .038, .024, .005], 1.10),
        ([(.024, 2.995, .182), (.056, 2.932, .232), (.094, 2.862, .234),
          (.128, 2.814, .218)], [.010, .026, .024, .004], 1.06),
        # Playful center-part wisps dipping lightly toward the bridge of the nose.
        ([(.010, 2.985, .195), (-.004, 2.918, .238), (-.024, 2.852, .239),
          (-.036, 2.812, .234)], [.008, .019, .014, .003], 1.16),
        ([(.016, 2.982, .195), (.028, 2.916, .236), (.014, 2.848, .239),
          (.002, 2.816, .236)], [.007, .016, .012, .003], 1.14),
    )
    for path, widths, light in bangs:
        tuft(path, widths, light, depth=.56, sides=8, steps=3)

    # Crown volume and playful windswept cowlicks on top.
    tuft([(0., 3.05, .04), (-.06, 3.11, .02), (-.13, 3.10, -.01), (-.18, 3.05, -.03)],
         [.014, .036, .030, .006], 1.14, depth=.66)
    tuft([(.01, 3.06, .02), (.07, 3.11, .01), (.14, 3.08, -.02), (.20, 3.03, -.04)],
         [.014, .034, .028, .006], 1.12, depth=.66)
    tuft([(-.01, 3.07, -.02), (.02, 3.135, -.05), (.08, 3.145, -.09), (.13, 3.11, -.12)],
         [.008, .020, .014, .003], 1.18, depth=.60, sides=6)

    for s in (-1, 1):
        # Tapered sideburns tucked neatly in front of each ear.
        tuft([(s * .175, 2.91, .162), (s * .224, 2.835, .135), (s * .234, 2.752, .106),
              (s * .218, 2.685, .092)], [.012, .024, .018, .003], 1.02, depth=.56)
        # Layered temple and side-crown locks with windswept flicks.
        tuft([(s * .115, 3.00, .125), (s * .208, 2.945, .112), (s * .266, 2.872, .072),
              (s * .288, 2.815, .030), (s * .270, 2.780, -.005)],
             [.016, .038, .036, .022, .005], 1.08, depth=.66)
        tuft([(s * .130, 2.97, .045), (s * .228, 2.905, .018), (s * .284, 2.835, -.032),
              (s * .314, 2.805, -.072)], [.014, .034, .028, .005], 1.14, depth=.64, sides=7)
        tuft([(s * .168, 2.89, -.038), (s * .246, 2.815, -.085), (s * .292, 2.765, -.128),
              (s * .265, 2.732, -.156)], [.014, .034, .026, .005], 1.06, depth=.64, sides=7)
        # Outward flicked side tufts giving Ren's energetic silhouette.
        tuft([(s * .215, 2.84, .045), (s * .278, 2.798, .012), (s * .318, 2.785, -.026)],
             [.009, .018, .004], 1.16, depth=.58, sides=6)
        tuft([(s * .205, 2.755, -.035), (s * .260, 2.715, -.082), (s * .288, 2.700, -.122)],
             [.009, .018, .004], 1.12, depth=.58, sides=6)

    # Layered back crown and tapered nape locks hugging the neck cleanly.
    for j in range(-3, 4):
        x0 = .052 * j
        z_curve = -.212 + .008 * j * j
        tuft([(x0 * .85, 2.99, z_curve + .035), (x0 * 1.08, 2.88, z_curve - .028),
              (x0 * 1.12, 2.76, z_curve - .036), (x0 * .92, 2.64, z_curve + .002),
              (x0 * .62, 2.555, z_curve + .046)],
             [.016, .036, .034, .022, .005], 1.04 + .06 * cos(j * 1.5), depth=.62)
    # Two lively upper-back tousled flicks visible in profile and rear views.
    for s in (-1, 1):
        tuft([(s * .075, 2.94, -.195), (s * .125, 2.885, -.248), (s * .152, 2.855, -.286)],
             [.010, .020, .004], 1.16, depth=.60, sides=6)
        tuft([(s * .055, 2.82, -.215), (s * .095, 2.765, -.262), (s * .115, 2.742, -.290)],
             [.010, .018, .004], 1.12, depth=.60, sides=6)

    hair.fit_head(look.head_scale)
    return hair


def _sweater(look):
    """Build Ren's cream cable-knit sweater visible at neck, front opening and below the cropped jacket."""
    knit = Part("Cable-knit sweater", binding="body")
    cream = look.skirt

    def cable_sculpt(p, color, a, i):
        front = max(0., cos(a))
        # Ribbed hem below the cropped jacket (i <= 2) and braided vertical cables on the front chest.
        hem = 1. if i <= 2 else 0.
        rib = cos(28. * a) * hem
        cable = sin(16. * a + 1.1 * sin(24. * p.y)) * (front**2) * (1. - .65 * hem)
        bump = .0022 * rib + .0038 * cable
        p.x += bump * sin(a)
        p.z += bump * cos(a)
        shade = 1. + .065 * rib + .085 * cable
        return p, color * shade

    knit.loft(TORSO, cream, 56, cable_sculpt, panel="canvas")

    # Ribbed crew-neck collar band sitting cleanly around the base of the neck.
    def neck_rib(p, color, a, i):
        rib = cos(24. * a)
        p.y -= .018 * max(0., cos(a))**2 * (i / 3.)
        p.x += .0016 * rib * sin(a)
        p.z += .0016 * rib * cos(a)
        return p, color * (1. + .06 * rib)

    knit.loft([
        (2.585, .096, .106, 0, .004, .82), (2.608, .086, .098, 0, .005, 1.04),
        (2.634, .078, .092, 0, .005, 1.08), (2.648, .072, .086, 0, .004, .86),
    ], cream * .98, 40, neck_rib, panel="canvas")
    return knit


def _jacket(look):
    """Build Ren's cropped teal denim chore jacket, pockets, topstitching, buttons and apple pin."""
    denim = Part("Chore jacket", "coat", binding="jacket")
    stitch = Part("Jacket stitching and pin", binding="sprigs")
    brass = Part("Jacket buttons and buckle", binding="clasp")
    teal, seam, gold = look.coat, look.coat * .56, look.gold

    # Open-front cropped denim torso shell wrapping cleanly over the cable-knit sweater.
    rows, levels = [], []
    y_lo, y_hi = _OPENING[0][0], _OPENING[-1][0]
    for y, edge in _OPENING:
        w, d, _, z, light = section_at(TORSO, y)
        wj, dj = w + _JACKET_DW, d + _JACKET_DD
        angle = asin(min(.95, edge / wj))
        row = []
        for j in range(65):
            a = angle + (tau - 2. * angle) * j / 64.
            fold = sin(8. * a + 9. * y) * sin(2. * a)**2
            rx = wj + .003 * fold
            rz = dj + .003 * fold
            shade = light * (.94 + .10 * cos(a + .35) + .035 * fold)
            row.append(((rx * sin(a), y, z + rz * cos(a)), teal * shade))
        rows.append(row)
        levels.append((y_hi - y) / (y_hi - y_lo))
    denim.patch(rows, "shirt", levels)

    # Cropped waistband hem at the bottom edge of the jacket (open in front).
    hem_rows = []
    for y, lift, shade in ((2.082, .002, .74), (2.094, .006, 1.06), (2.126, .006, 1.04), (2.134, .002, .80)):
        w, d, _, z, _ = section_at(TORSO, y)
        wj, dj = w + _JACKET_DW + lift, d + _JACKET_DD + lift
        angle = asin(min(.95, .062 / wj))
        hem_rows.append([
            ((wj * sin(angle + (tau - 2. * angle) * j / 56.), y,
              z + dj * cos(angle + (tau - 2. * angle) * j / 56.)),
             teal * shade)
            for j in range(57)
        ])
    denim.patch(hem_rows, "canvas")

    # Fold-down denim chore collar around the neck opening with pointed front tips.
    collar_rows = []
    for height, width, depth, gap, light in (
        (2.582, .134, .132, .38, .68), (2.625, .122, .120, .44, .82),
        (2.695, .132, .118, .54, .98), (2.714, .136, .122, .56, 1.08),
        (2.718, .128, .115, .56, .74), (2.706, .118, .106, .54, .66),
        (2.628, .108, .102, .44, .62), (2.582, .120, .116, .38, .54),
    ):
        row = []
        for i in range(41):
            a = gap + (tau - 2. * gap) * i / 40.
            front = max(0., cos(a))
            y = height - .040 * front**4
            z = depth * cos(a) - .010 + .020 * front**4
            row.append(((width * sin(a), y, z), teal * light))
        collar_rows.append(row)
    denim.patch(collar_rows, "canvas")
    stitch.stroke([pt for pt, _ in collar_rows[3]], .0022, gold * .92, depth=.6, steps=1)

    for s in (-1, 1):
        # Crisp front button placket edges and gold topstitching.
        placket = [_jacket_front(s * e, y, .005) for y, e in _OPENING]
        denim.stroke(placket, .012, teal * 1.06, depth=.44, sides=8)
        stitch.stroke([_jacket_front(s * (e + .011), y, .006) for y, e in _OPENING],
                      .0020, gold * .90, depth=.5)

        # Vertical front trucker seams flanking the chest pocket down to the cropped hem.
        for dx_seam in (.095, .162):
            seam_pts = [_jacket_front(s * dx_seam, y, .003) for y in (2.10, 2.22, 2.34, 2.46, 2.55)]
            denim.stroke(seam_pts, .0028, seam, depth=.5)
            stitch.stroke([_jacket_front(s * (dx_seam + .004), y, .004) for y in (2.10, 2.22, 2.34, 2.46, 2.55)],
                          .0018, gold * .86, depth=.5)

        # Buttoned chest flap pocket on each side.
        px0, px1 = .092, .168
        py0, py1 = 2.326, 2.432
        pocket_rows = []
        for r in range(5):
            u = r / 4.
            py = py0 + (py1 - py0) * u
            row = []
            for c in range(7):
                v = c / 6.
                px = s * (px0 + (px1 - px0) * v)
                bevel = sin(pi * u) * sin(pi * v)
                row.append((_jacket_front(px, py, .005 + .004 * bevel), teal * (1.02 + .06 * bevel)))
            pocket_rows.append(row[::s])
        denim.patch(pocket_rows, "canvas")

        # Pointed overhanging chest pocket flap.
        flap_rows = []
        for r in range(4):
            u = r / 3.
            row = []
            for c in range(7):
                v = c / 6.
                px = s * (px0 - .003 + (px1 - px0 + .006) * v)
                point = .018 * (1. - abs(2. * v - 1.)) * (1. - u)
                py = 2.412 + .038 * u - point
                row.append((_jacket_front(px, py, .010 + .003 * (1. - u)), teal * (1.08 - .06 * u)))
            flap_rows.append(row[::s])
        denim.patch(flap_rows, "canvas")

        # Gold topstitching around the pocket body and flap, plus brass pocket button.
        pocket_border = [
            _jacket_front(s * px0, py1, .008), _jacket_front(s * px0, py0, .008),
            _jacket_front(s * px1, py0, .008), _jacket_front(s * px1, py1, .008),
        ]
        stitch.stroke(pocket_border, .0018, gold * .92, depth=.5, steps=1)
        flap_border = [
            _jacket_front(s * (px0 - .002), 2.448, .012),
            _jacket_front(s * (px0 - .002), 2.414, .013),
            _jacket_front(s * .5 * (px0 + px1), 2.398, .014),
            _jacket_front(s * (px1 + .002), 2.414, .013),
            _jacket_front(s * (px1 + .002), 2.448, .012),
        ]
        stitch.stroke(flap_border, .0018, gold * .94, depth=.5, steps=1)
        brass.oval(_jacket_front(s * .5 * (px0 + px1), 2.414, .016), (.0075, .0075, .0045), gold, 10, 5)

        # Back vertical panel seams from the back yoke down to the cropped hem.
        back_seam = [_jacket_back(s * (.102 + .032 * (y - 2.10) / .38), y, .003)
                     for y in (2.10, 2.22, 2.34, 2.48)]
        denim.stroke(back_seam, .0028, seam, depth=.5)
        stitch.stroke([(x + s * .004, y, z - .001) for x, y, z in back_seam], .0018, gold * .86, depth=.5)

    # Back horizontal yoke seam and gold topstitching across the upper back.
    yoke_xs = (-.205, -.135, -.065, 0., .065, .135, .205)
    yoke_pts = [_jacket_back(x, 2.482, .003) for x in yoke_xs]
    denim.stroke(yoke_pts, .0030, seam, depth=.5)
    stitch.stroke([(x, y + .005, z - .001) for x, y, z in yoke_pts], .0020, gold * .90, depth=.5)
    # Cropped hem topstitching around the back and sides.
    hem_stitch = []
    w_h, d_h, _, z_h, _ = section_at(TORSO, 2.122)
    wj_h, dj_h = w_h + _JACKET_DW + .007, d_h + _JACKET_DD + .007
    a_h = asin(min(.95, .064 / wj_h))
    for i in range(41):
        a = a_h + (tau - 2. * a_h) * i / 40.
        hem_stitch.append((wj_h * sin(a), 2.122, z_h + dj_h * cos(a)))
    stitch.stroke(hem_stitch, .0020, gold * .88, depth=.5, steps=1)

    # Four brass jacket buttons down the viewer-left (-x) placket.
    for by in (2.148, 2.256, 2.364, 2.472):
        bx = -section_at([(y, e) for y, e in _OPENING], by)[0] - .003
        brass.oval(_jacket_front(bx, by, .011), (.009, .009, .005), gold, 10, 5)
        brass.oval(_jacket_front(bx - .001, by + .002, .015), (.0035, .0035, .002), gold * 1.28, 7, 4)

    # Small red apple-and-green-leaves lapel pin on Ren's left chest (+x, above the pocket).
    ax, ay = .126, 2.496
    apple_red, leaf_green, stem_brown = rgb("c84336"), rgb("5c8f46"), rgb("64422a")
    stitch.oval(_jacket_front(ax, ay, .011), (.012, .0125, .007), apple_red, 12, 6)
    stitch.oval(_jacket_front(ax - .003, ay + .003, .017), (.0035, .004, .002), apple_red * 1.32, 8, 4)
    stitch.stroke([_jacket_front(ax, ay + .010, .012), _jacket_front(ax + .002, ay + .022, .013)],
                  [.0024, .0016], stem_brown, sides=6)
    for ls in (-1, 1):
        stitch.stroke([
            _jacket_front(ax + ls * .002, ay + .016, .013),
            _jacket_front(ax + ls * .014, ay + .023, .014),
            _jacket_front(ax + ls * .023, ay + .021, .013),
        ], [.0018, .0055, .0014], leaf_green * (1.04 if ls > 0 else .94), depth=.5, sides=6)

    return denim, stitch, brass


def _sleeves(look):
    """Build Ren's teal denim sleeves with chunky rolled olive-green cuffs and cream sweater cuff underneath."""
    cloth = Part("Jacket sleeves", "coat", binding="sleeves")
    cuffs = Part("Rolled cuffs", binding="sleeves", panel="canvas")
    teal, olive, cream = look.coat, rgb("8b8a5e"), look.skirt

    for s in (-1, 1):
        def sleeve_fold(p, pigment, a, i):
            roll = sin(4. * a + i * .78) + .45 * cos(7. * a - i)
            strength = .024 if i >= 5 else .070
            p.y += strength * .10 * roll
            p.x += strength * .080 * sin(a) * roll
            return p, pigment * (1. + strength * roll)

        shell = [(y, w + .015, d + .013, s * x, z, v) for y, x, w, d, z, v in ARM[ROLL:] if y <= 2.473]
        shell.extend([
            (2.524, .082, .088, s * .232, .001, 1.06),
            (2.564, .068, .076, s * .214, .002, 1.08),
            (2.592, .048, .058, s * .190, .002, 1.04),
            (2.606, .022, .030, s * .158, .001, .96),
        ])
        cloth.loft(shell, teal, 32, sleeve_fold, "sleeve", mirror=s < 0)

        # Chunky rolled olive-green lining cuff around mid-forearm.
        def olive_roll(p, pigment, a, i):
            wave = sin(3. * a + i * .65) + .4 * cos(6. * a - i * .4)
            p.y += .020 * s * sin(a) + .005 * wave
            p.x += .003 * sin(a) * wave
            p.z += .003 * cos(a) * wave
            return p, pigment * (1. + .065 * wave)

        cuffs.loft([
            (2.008, .070, .074, s * .360, -.010, .68),
            (2.022, .086, .090, s * .354, -.011, 1.04),
            (2.058, .089, .093, s * .341, -.013, 1.12),
            (2.094, .086, .090, s * .328, -.014, 1.02),
            (2.114, .082, .086, s * .320, -.015, .86),
            (2.126, .072, .076, s * .315, -.016, .68),
        ], olive, 28, olive_roll, panel="canvas", mirror=s < 0)

        # Ribbed cream sweater cuff peeking out cleanly below the rolled olive cuff.
        def knit_cuff(p, pigment, a, i):
            rib = cos(20. * a)
            p.y += .016 * s * sin(a)
            p.x += .0018 * rib * sin(a)
            p.z += .0018 * rib * cos(a)
            return p, pigment * (1. + .06 * rib)

        cuffs.loft([
            (1.946, .058, .063, s * .384, -.004, .78),
            (1.960, .064, .069, s * .379, -.005, 1.06),
            (1.994, .067, .072, s * .364, -.008, 1.04),
            (2.018, .068, .073, s * .354, -.010, .82),
        ], cream, 28, knit_cuff, panel="gaiter", mirror=s < 0)

    return cloth, cuffs


def _belt(look, brass):
    """Build Ren's reddish-brown leather belt, trouser loops and brass buckle."""
    belt = Part("Orchard belt", binding="body")
    leather = rgb("7f4232")
    loop_tone = look.trousers * .92
    belt.loft([
        (1.950, .232, .161, 0, 0, .64),
        (1.958, .235, .164, 0, 0, 1.04),
        (2.016, .223, .159, 0, 0, 1.12),
        (2.024, .219, .154, 0, 0, .74),
    ], leather, 28, panel="strap")
    # Leather keeper loop next to the brass buckle.
    belt.stroke([(.064, 1.951, .163), (.064, 2.021, .160)], .011, leather * 1.14, depth=.55)
    for s in (-1, 1):
        belt.stroke([(s * .110, 1.948, -.150), (s * .104, 2.028, -.145)], .013, loop_tone, depth=.55)
        belt.stroke([(s * .140, 1.947, .136), (s * .127, 2.028, .127)], .013, loop_tone, depth=.55)
        belt.stroke([(s * .234, 1.948, .004), (s * .224, 2.026, .004)], .012, loop_tone, depth=.55)
    # Rectangular brass buckle frame and prong on the clasp binding.
    brass.stroke([
        (-.040, 2.017, .166), (.040, 2.017, .166), (.040, 1.956, .171),
        (-.040, 1.956, .171), (-.040, 2.017, .166),
    ], .006, look.gold, steps=1)
    brass.stroke([(-.040, 1.986, .175), (.012, 1.986, .175)], .0048, look.gold)
    return belt


def _extend_trousers(pants, look):
    """Extend straight-leg trousers smoothly down over the work-boot shaft."""
    tone = look.trousers
    for s in (-1, 1):
        x = look.stance * s
        pants.loft([
            (.355, .097, .105, x, .002, .78),
            (.372, .101, .109, x, .002, 1.02),
            (.460, .102, .110, x, .002, 1.04),
            (.560, .104, .112, x, .002, 1.03),
            (.650, .107, .115, x, .003, 1.00),
            (.710, .108, .116, x, .004, .92),
        ], tone, 28, panel="leg", mirror=s < 0)


def _work_boot(pair, trim, x, s, look, dark):
    """Build Ren's two-tone dark brown and russet laced work-boot shaft."""
    russet = look.boots
    lace = rgb("c49762")
    # Dark espresso ankle shaft tucking cleanly inside the straight trouser hem.
    pair.loft([
        (.210, .075, .092, x, .004, .84),
        (.265, .078, .094, x, .003, 1.02),
        (.325, .080, .096, x, .002, 1.04),
        (.385, .083, .098, x, .001, 1.00),
        (.412, .080, .095, x, .001, .84),
    ], dark, 24, panel="leather", mirror=s < 0)

    # Russet-brown reinforced toe cap and heel counter accents (two-tone work boot).
    pair.oval((x, .088, .158), (.076, .036, .062), russet, sides=16, steps=6)
    pair.oval((x, .096, -.070), (.068, .042, .026), russet * .94, sides=14, steps=6)

    # Continuation brass eyelets and criss-cross tan laces up the boot shaft.
    for i in range(4):
        y = .216 + .036 * i
        for sign in (-1, 1):
            guide = []
            for t in (0., .5, 1.):
                h = y + .036 * t
                dx = sign * .034 * (1. - 2. * t)
                guide.append((x + dx, h, .098 + .004 * (1. - abs(1. - 2. * t))))
            trim.stroke(guide, .0036, lace, sides=6, steps=2)
            trim.oval(guide[0], (.0058, .0058, .0042), look.gold, 7, 4)


def orchard(look):
    """Build Ren's orchard apprentice outfit: hair, cable-knit sweater, chore jacket, trousers and boots."""
    denim, stitch, brass = _jacket(look)
    belt = _belt(look, brass)
    pants, _, _ = trousers(look, knee_pads=False, cargo_pockets=False)
    _extend_trousers(pants, look)
    return [
        _hair(look),
        _sweater(look),
        denim,
        stitch,
        brass,
        *_sleeves(look),
        arms(look, rolled=True),
        belt,
        pants,
        *boots(look, _work_boot, "5a4338"),
    ], []
