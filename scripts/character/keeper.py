"""Rowan's orchard keeper look: calm amber eyes, straw sun hat, rust work shirt, olive overalls and tool holster."""

from math import cos, exp, pi, sin, sqrt, tau

import numpy as np

from detail import ramp, stroke
from figure import ARM, ROLL, arms
from footwear import boots
from portrait import LIDS, SHEET_MIDLINE
from surface import Part, mix, rgb, section_at
from trail import _leg_point, trousers


# Sturdy work-shirt torso sections from hip tuck to collar base.
SHIRT = [
    (1.965, .218, .156, 0, .000, .72),
    (2.030, .214, .152, 0, .000, .92),
    (2.095, .202, .148, 0, .002, 1.00),
    (2.165, .192, .144, 0, .002, 1.02),
    (2.245, .196, .150, 0, .006, 1.05),
    (2.350, .218, .172, 0, .016, 1.08),
    (2.455, .240, .178, 0, .018, 1.12),
    (2.540, .262, .150, 0, .008, 1.08),
    (2.605, .212, .118, 0, .002, 1.00),
    (2.662, .076, .084, 0, .001, .86),
]

HAT_PIVOT_Y, HAT_PIVOT_Z, HAT_TILT = 2.88, -.02, .14
HAT_COS, HAT_SIN = cos(HAT_TILT), sin(HAT_TILT)


def expression(x, y):
    """Paint Rowan's steady espresso brows, warm sun-kissed cheeks and calm confident smile."""
    dx = x - SHEET_MIDLINE
    span = np.abs(dx)
    outer = (span - 18.0) / 10.
    brow = 71.1 - .55 * outer + 1.15 * outer**2 + .22 * np.sign(dx)
    weight = ramp(6.4, 11.8, span) * ramp(31.5, 23.5, span)
    brow_w = 1.24 + .24 * ramp(9.5, 15., span) * ramp(26., 20., span)
    brows = stroke(y - brow, brow_w) * weight * .92
    ink = .30 * stroke(y - 77.4 + .45 * outer - 1.35 * outer**2, .56) * weight
    ink += .28 * stroke(span - 1.5, 1.05) * stroke(y - 102.8 + .18 * span, .90)
    blush = stroke(span - 19.0, 7.6) * stroke(y - 96.4, 4.4)
    smile = 114.2 - .019 * dx**2
    mouth = stroke(y - smile, .68) * ramp(12.0, 9.2, span) * (1. - .42 * stroke(dx, 5.6))
    lip = stroke(y - smile - 1.05, 1.65) * stroke(dx, 7.6)
    warmth = .22 * blush + .34 * lip
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = (1. - brows[..., None] * [.74, .82, .86] - ink[..., None] * [.82, .84, .82]
            - warmth[..., None] * [.03, .12, .11] - mouth[..., None] * [.48, .64, .62])
    wash += stroke(dx, 3.6)[..., None] * stroke(y - 115.4, .66)[..., None] * [.18, .19, .17]
    return np.maximum(0., wash) * [188, 123, 86]


def irises(x, y):
    """Paint Rowan's warm golden-amber eyes with espresso limbal rim and crisp glints."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, y - 83.8
    radius = np.hypot(rx, ry * .98)
    ring = ramp(5.05, 4.30, radius)
    lower = ramp(82.4, 86.8, y)
    crescent = lower * ramp(4.40, 3.05, radius) * ramp(1.60, 2.50, radius)
    fibers = .94 + .06 * np.cos(14. * np.arctan2(ry, rx) + 1.2 * radius)
    iris = ([74, 46, 24] + lower[..., None] * [98, 70, 26]
            + crescent[..., None] * [54, 42, 16]) * fibers[..., None]
    rim = ramp(3.50, 4.35, radius) * ring
    pupil = ramp(2.48, 1.72, radius)
    iris *= (1. - .64 * rim[..., None]) * (1. - .78 * pupil[..., None])
    sclera = (1. - .10 * ramp(83.2, 80.5, y)[..., None]) * [253, 248, 240]
    paint = (1. - ring[..., None]) * sclera + ring[..., None] * iris
    glint = (ramp(1.34, .66, np.hypot(rx + 1.70, ry + 1.24))
             + .72 * ramp(.84, .36, np.hypot(rx - 1.64, ry - 1.98)))
    return paint + (255. - paint) * np.clip(glint, 0., 1.)[..., None]


def _hat_tilt(x, y, z):
    dy, dz = y - HAT_PIVOT_Y, z - HAT_PIVOT_Z
    return (x, HAT_PIVOT_Y + dy * HAT_COS + dz * HAT_SIN,
            HAT_PIVOT_Z - dy * HAT_SIN + dz * HAT_COS)


def _front(x, y, lift=0.):
    w, d, _, z, _ = section_at(SHIRT, y)
    return x, y, z + d * sqrt(max(0., 1. - (x / w) ** 2)) + lift


def _back(x, y, lift=0.):
    w, d, _, z, _ = section_at(SHIRT, y)
    return x, y, z - d * sqrt(max(0., 1. - (x / w) ** 2)) - lift


def _hair(look):
    """Build Rowan's tousled dark-espresso hair tucked cleanly under the straw hat."""
    hair = Part("Keeper hair", "hair", panel="lock")
    dark = look.hair

    def sheen(t, a, pigment):
        glow = exp(-((t - .40 - .04 * sin(3 * a)) / .15) ** 2)
        return pigment * (1. + .04 * cos(5 * a + t * 7.) + glow * (.14 + .06 * cos(6 * a)))

    def lock(points, widths, value=1., *, depth=.64, sides=8, steps=3):
        hair.stroke(points, widths, dark * value, depth=depth, sides=sides, steps=steps, brush=sheen)

    def scalp(p, color, a, i):
        # Keep the hairline recessed in front and compact on top so the straw hat clears it cleanly.
        front = max(0., cos(a))
        if i < 5:
            p.y += front ** 2 * (.26, .19, .11, .04, .01)[i]
            p.z -= front * (.048, .038, .026, .016, .008)[i]
        return p, color * (1. + .04 * sin(8 * a + 4. * (3.04 - p.y)) - .14 * front)

    hair.loft([
        (2.50, .114, .096, 0, -.106, .74), (2.59, .184, .150, 0, -.088, .84),
        (2.69, .224, .188, 0, -.060, .94), (2.79, .238, .212, 0, -.036, 1.00),
        (2.89, .236, .222, 0, -.026, 1.04), (2.97, .214, .212, 0, -.022, 1.04),
        (3.04, .162, .166, 0, -.022, .98), (3.08, .074, .078, 0, -.022, .92),
    ], dark, 32, scalp)

    # Tousled layered bangs peeking from beneath the hat brim, parting gently over the brow.
    bangs = [
        ([(-.015, 2.945, .195), (-.045, 2.905, .232), (-.092, 2.855, .236),
          (-.134, 2.815, .224), (-.158, 2.792, .206)], [.012, .030, .030, .020, .005], 1.12),
        ([(.012, 2.945, .198), (.052, 2.905, .232), (.100, 2.858, .234),
          (.142, 2.816, .220), (.166, 2.792, .200)], [.012, .030, .030, .020, .005], 1.10),
        ([(.005, 2.942, .202), (-.008, 2.892, .234), (-.032, 2.842, .236),
          (-.052, 2.804, .230)], [.010, .022, .018, .004], 1.16),
        ([(.018, 2.940, .200), (.030, 2.890, .233), (.020, 2.842, .235),
          (.006, 2.808, .232)], [.009, .019, .015, .004], 1.06),
        ([(-.068, 2.938, .202), (-.126, 2.895, .224), (-.180, 2.846, .200),
          (-.216, 2.800, .162), (-.228, 2.768, .128)], [.012, .028, .028, .018, .005], 1.04),
        ([(.070, 2.938, .200), (.128, 2.894, .222), (.182, 2.845, .196),
          (.218, 2.798, .160), (.230, 2.766, .126)], [.012, .028, .028, .018, .005], 1.04),
    ]
    for path, widths, light in bangs:
        lock(path, widths, light, depth=.54, sides=8, steps=3)

    for s in (-1, 1):
        # Tousled temple locks and windswept side tips curving around the ears.
        lock([(s * .152, 2.905, .172), (s * .218, 2.855, .156), (s * .256, 2.798, .112),
              (s * .264, 2.742, .062), (s * .252, 2.704, .036)],
             [.014, .032, .032, .022, .006], 1.10, depth=.64)
        lock([(s * .198, 2.860, .118), (s * .258, 2.798, .086), (s * .282, 2.740, .042),
              (s * .274, 2.685, .004), (s * .250, 2.658, -.016)],
             [.013, .028, .028, .018, .005], 1.14, depth=.66)
        # Casual outward-flicking side wisps.
        lock([(s * .238, 2.785, .078), (s * .280, 2.748, .048), (s * .302, 2.728, .014),
              (s * .292, 2.744, -.018)], [.008, .016, .012, .003], 1.18, depth=.58, sides=6)
        lock([(s * .224, 2.725, .012), (s * .260, 2.670, -.036), (s * .268, 2.625, -.078),
              (s * .246, 2.602, -.106)], [.010, .020, .016, .004], 1.08, depth=.60, sides=6)
        # Back-side tousled layers tapering toward the nape.
        for k, shift in enumerate((.028, -.010)):
            lock([(s * (.182 + .020 * k), 2.845 - .020 * k, -.045 - .055 * k),
                  (s * (.224 + .010 * k), 2.755 + shift, -.112 - .042 * k),
                  (s * (.206 - .010 * k), 2.668 + shift * .5, -.168 - .026 * k),
                  (s * (.168 - .015 * k), 2.605, -.188 - .012 * k),
                  (s * (.138 - .010 * k), 2.572, -.182)],
                 [.014, .030, .028, .018, .005], 1.06 - .06 * k, depth=.60)

    # Short tousled nape locks at the back of the neck.
    for j in range(-3, 4):
        x0 = .052 * j
        flick = .018 * sin(j * 1.9)
        lock([(x0, 2.835, -.208), (x0 * 1.08 + flick * .4, 2.750, -.226),
              (x0 * .98 + flick, 2.662, -.216), (x0 * .82 + flick * 1.3, 2.586, -.190),
              (x0 * .74 + flick * 1.6, 2.548, -.174)],
             [.014, .028, .026, .016, .004], 1.04 + .06 * cos(j * 1.5), depth=.58)

    hair.fit_head(look.head_scale)
    return hair


def _straw_hat(look):
    """Build Rowan's wide-brim woven straw sun hat with terracotta ribbon band."""
    hat = Part("Straw sun hat")
    straw = look.gold
    straw_edge = look.gold * .74
    ribbon = look.coat * .94
    ribbon_trim = look.coat * .62

    # Monotonic loft heights keep all UVs inside the "gaiter" panel; brim droop is applied in weave_shape.
    sections = [
        (2.862, .258, .268, 0, -.016, .52),
        (2.866, .360, .362, 0, -.016, .66),
        (2.870, .475, .470, 0, -.016, .74),
        (2.874, .534, .526, 0, -.016, .84),
        (2.882, .540, .532, 0, -.016, 1.04),
        (2.888, .480, .475, 0, -.016, 1.12),
        (2.896, .368, .370, 0, -.016, 1.08),
        (2.904, .264, .274, 0, -.016, .92),
        (2.936, .260, .270, 0, -.016, .98),
        (2.998, .252, .260, 0, -.016, 1.04),
        (3.068, .238, .246, 0, -.016, 1.10),
        (3.132, .218, .224, 0, -.016, 1.16),
        (3.168, .182, .186, 0, -.016, 1.18),
        (3.186, .118, .120, 0, -.016, 1.14),
        (3.192, .034, .034, 0, -.016, 1.08),
    ]

    def weave_shape(p, color, a, i):
        # Gentle sun-hat brim droop, organic wave and woven texture variation.
        brim_weight = 1. if 1 <= i <= 6 else 0.
        outer = max(0., (hypot_r(p.x, p.z + .016) - .26) / .28)
        droop = -.036 * outer * outer * brim_weight
        wave = (.014 * sin(3. * a + .5) + .007 * cos(5. * a - .3)) * outer * brim_weight
        weave = .055 * cos(28. * a + i * 1.4) + .035 * sin(12. * a - i * .8)
        p.y += droop + wave - .016
        return _hat_tilt(p.x, p.y, p.z), color * (1. + weave)

    hat.loft(sections, straw, 56, weave_shape, panel="gaiter")

    # Woven straw binding around the outer brim edge.
    rim_ring = []
    for i in range(57):
        a = tau * i / 56
        wave = .014 * sin(3. * a + .5) + .007 * cos(5. * a - .3)
        rim_ring.append(_hat_tilt(.538 * sin(a), 2.826 + wave, -.016 + .530 * cos(a)))
    hat.stroke(rim_ring, .0065, straw_edge, depth=.75, sides=6, steps=1)

    # Terracotta ribbon band hugging the base of the crown.
    hat.loft([
        (2.889, .266, .276, 0, -.016, .76),
        (2.896, .270, .280, 0, -.016, 1.02),
        (2.952, .262, .272, 0, -.016, 1.06),
        (2.960, .258, .268, 0, -.016, .82),
    ], ribbon, 48, lambda p, c, a, i: (_hat_tilt(p.x, p.y, p.z), c), panel="canvas")

    for ry, rw, rd in ((2.894, .271, .281), (2.955, .263, .273)):
        hat.stroke([_hat_tilt(rw * sin(tau * i / 48), ry, -.016 + rd * cos(tau * i / 48))
                    for i in range(49)], .0030, ribbon_trim, depth=.7, sides=5, steps=1)

    hat.fit_head(look.head_scale)
    return hat


def hypot_r(x, z):
    return sqrt(x * x + z * z)


def _shirt_and_overalls(look):
    """Build Rowan's rust collared work shirt, olive garden overalls, embroidery and brass clasps."""
    shirt = Part("Work shirt", "coat", binding="body")
    overalls = Part("Garden overalls", binding="overalls")
    sprigs = Part("Botanical embroidery", binding="sprigs")
    clasp = Part("Overalls hardware", binding="clasp")

    rust, olive, gold = look.coat, look.skirt, look.gold
    rust_seam = rust * .58
    olive_seam = olive * .56
    stitch = mix(olive, gold, .48)
    fruit = rgb("d87838")

    # 1. Rust-terracotta collared work shirt.
    def shirt_fold(p, tint, a, i):
        wave = sin(6. * a + 3.5 * p.y) + .45 * cos(11. * a - 4. * p.y)
        crease = (.015, .025, .065, .055, .042, .032, .036, .048, .012, .0)[i]
        p.z += cos(a) * crease * wave * .06
        p.x += sin(a) * crease * wave * .05
        if i >= 8:
            p.z -= .042 * max(0., cos(a)) ** 8
        return p, tint * (1. + crease * wave)

    shirt.loft(SHIRT, rust, 48, shirt_fold, "shirt")

    # Folded-down work-shirt collar with open V-notch at the throat.
    collar_rows = []
    for height, width, depth, gap, light in [
        (2.582, .134, .128, .28, .72), (2.626, .120, .118, .36, .88),
        (2.688, .126, .116, .48, 1.04), (2.706, .124, .116, .52, 1.08),
        (2.704, .112, .106, .52, .74), (2.624, .104, .098, .38, .66),
        (2.582, .120, .114, .28, .56),
    ]:
        row = []
        for i in range(41):
            a = gap + (tau - 2. * gap) * i / 40
            front = max(0., cos(a))
            y = height - .042 * front ** 4
            z = depth * cos(a) - .010 + .020 * front ** 4
            row.append(((width * sin(a), y, z), rust * light))
        collar_rows.append(row)
    shirt.patch(collar_rows)
    for end in (0, -1):
        shirt.stroke([row[end][0] for row in collar_rows[:4]], .0038, rust_seam, depth=.7)

    # Front shirt collar lapels and center placket above the overall bib.
    for s in (-1, 1):
        shirt.stroke([(s * .078, 2.675, .092), (s * .086, 2.615, .128),
                      (s * .072, 2.555, .162), (s * .018, 2.515, .182)],
                     [.006, .022, .020, .006], rust * 1.08, depth=.38)
        shirt.stroke([(s * .016, 2.515, .184), (s * .016, 2.430, .196)], .0024, rust_seam, depth=.5)
    shirt.stroke([(0., 2.512, .185), (0., 2.430, .196)], .0032, rust_seam, depth=.5)
    for by in (2.492, 2.452):
        clasp.oval(_front(0., by, .009), (.0075, .0075, .004), rgb("d6b88e"), 9, 5)

    # 2. Olive-green canvas garden overalls (waistband, front bib, chest pocket, back bib, shoulder straps).
    overalls.loft([
        (1.958, .229, .163, 0, .000, .74),
        (1.968, .232, .166, 0, .000, 1.04),
        (2.032, .225, .161, 0, .001, 1.08),
        (2.042, .220, .157, 0, .001, .78),
    ], olive, 40, panel="canvas")

    # Waistband top/bottom contrast stitch lines and olive belt loops.
    for wy, wr, wd in ((1.976, .233, .167), (2.026, .226, .162)):
        overalls.stroke([(wr * sin(tau * i / 40), wy, wd * cos(tau * i / 40)) for i in range(41)],
                        .0020, stitch, depth=.5, steps=1)
    for s in (-1, 1):
        for lx, lz in ((s * .135, .138), (s * .226, .012), (s * .118, -.148)):
            overalls.stroke([(lx, 1.964, lz), (lx * .97, 2.038, lz * .98)], .012, olive * 1.08, depth=.45)
        # Side overall waist buttons.
        clasp.oval((s * .228, 2.002, .042), (.006, .011, .011), gold, 10, 5)
        clasp.oval((s * .231, 2.002, .042), (.003, .0045, .0045), gold * 1.28, 7, 4)

    # Front square overall bib hugging the chest cleanly.
    bib_levels = [
        (2.028, .154), (2.100, .148), (2.185, .142),
        (2.275, .136), (2.360, .130), (2.432, .125),
    ]
    bib_rows = []
    for r, (y, hw) in enumerate(bib_levels):
        v = r / (len(bib_levels) - 1)
        row = []
        for c in range(17):
            u = 2. * c / 16. - 1.
            x = hw * u
            edge = max(0., 1. - u * u)
            lift = .010 + .004 * edge ** .4
            shade = .96 + .08 * edge + .04 * v
            row.append((_front(x, y, lift), olive * shade))
        bib_rows.append(row)
    overalls.patch(bib_rows, "canvas", [r / (len(bib_levels) - 1) for r in range(len(bib_levels))])

    # Crisp dark edge and tan topstitch border around the front bib.
    bib_border = (
        [bib_rows[r][0][0] for r in range(len(bib_rows))]
        + [bib_rows[-1][c][0] for c in range(1, 17)]
        + [bib_rows[r][-1][0] for r in range(len(bib_rows) - 2, -1, -1)]
    )
    overalls.stroke(bib_border, .0042, olive_seam, depth=.65, steps=1)
    overalls.stroke([_front(x * .93, y - .006, .014) for y, hw in bib_levels for x in (-hw,)][::-1],
                    .0018, stitch, depth=.5, steps=1)
    overalls.stroke([_front(x * .93, y - .006, .014) for y, hw in bib_levels for x in (hw,)],
                    .0018, stitch, depth=.5, steps=1)
    overalls.stroke([_front(u * .118, 2.422, .014) for u in (-1., -.5, 0., .5, 1.)],
                    .0018, stitch, depth=.5, steps=1)

    # Centered rectangular chest pocket on the front bib.
    pocket_y = (2.135, 2.185, 2.245, 2.305, 2.332)
    pocket_rows = []
    for r, y in enumerate(pocket_y):
        v = r / (len(pocket_y) - 1)
        hw = .074 if r > 0 else .068
        row = []
        for c in range(11):
            u = 2. * c / 10. - 1.
            bevel = (max(0., 1. - u * u) * sin(pi * (0.08 + 0.84 * v))) ** .35
            lift = .013 + .0055 * bevel
            shade = 1.02 + .07 * bevel - .06 * (1. - v)
            row.append((_front(hw * u, y, lift), olive * shade))
        pocket_rows.append(row)
    overalls.patch(pocket_rows, "pocket", [r / (len(pocket_y) - 1) for r in range(len(pocket_y))])
    pkt_edge = (
        [pocket_rows[r][0][0] for r in range(len(pocket_rows))]
        + [pocket_rows[-1][c][0] for c in range(1, 11)]
        + [pocket_rows[r][-1][0] for r in range(len(pocket_rows) - 2, -1, -1)]
        + [pocket_rows[0][c][0] for c in range(9, -1, -1)]
    )
    overalls.stroke(pkt_edge, .0032, olive_seam, depth=.6, steps=1)
    overalls.stroke([_front(u * .071, 2.322, .019) for u in (-1., -.5, 0., .5, 1.)],
                    .0018, stitch, depth=.5, steps=1)

    # Back trapezoidal overall bib (columns run +x -> -x so normals face outward along -Z).
    back_levels = [
        (2.028, .158), (2.100, .142), (2.180, .124),
        (2.260, .106), (2.336, .092),
    ]
    back_rows = []
    for r, (y, hw) in enumerate(back_levels):
        v = r / (len(back_levels) - 1)
        row = []
        for c in range(15):
            u = 1. - 2. * c / 14.
            x = hw * u
            edge = max(0., 1. - u * u)
            lift = .010 + .004 * edge ** .4
            shade = .92 + .07 * edge + .04 * v
            row.append((_back(x, y, lift), olive * shade))
        back_rows.append(row)
    overalls.patch(back_rows, "canvas", [r / (len(back_levels) - 1) for r in range(len(back_levels))])
    back_border = (
        [back_rows[r][0][0] for r in range(len(back_rows))]
        + [back_rows[-1][c][0] for c in range(1, 15)]
        + [back_rows[r][-1][0] for r in range(len(back_rows) - 2, -1, -1)]
    )
    overalls.stroke(back_border, .0040, olive_seam, depth=.65, steps=1)

    # Overall shoulder straps hugging front chest, shoulder crest and back with zero air gap.
    for s in (-1, 1):
        strap = [
            _front(s * .114, 2.426, .012),
            _front(s * .118, 2.478, .011),
            _front(s * .124, 2.536, .010),
            _front(s * .128, 2.586, .009),
            (s * .132, 2.616, .062),
            (s * .134, 2.626, .006),
            (s * .132, 2.612, -.058),
            _back(s * .124, 2.565, .010),
            _back(s * .112, 2.488, .010),
            _back(s * .096, 2.410, .011),
            _back(s * .080, 2.332, .012),
        ]
        overalls.stroke(strap, .027, olive_seam, depth=.34, sides=10, steps=3)
        overalls.stroke([(px, py + .002, pz + (.003 if pz >= 0 else -.003)) for px, py, pz in strap],
                        .022, olive * 1.06, depth=.30, sides=10, steps=3, panel="strap")

        # Rectangular brass overall buckle and round brass bib button on front strap.
        bx, by, bz = _front(s * .116, 2.444, .019)
        clasp.stroke([
            (bx - .022, by + .016, bz), (bx + .022, by + .016, bz),
            (bx + .022, by - .015, bz + .002), (bx - .022, by - .015, bz + .002),
            (bx - .022, by + .016, bz),
        ], .0044, gold, depth=.8, sides=6, steps=1)
        clasp.stroke([(bx - .019, by + .001, bz + .002), (bx + .019, by + .001, bz + .002)],
                     .0034, gold * .92, depth=.8, sides=5, steps=1)
        btn = _front(s * .115, 2.412, .018)
        clasp.oval(btn, (.0125, .0125, .0055), gold, 12, 6)
        clasp.oval((btn[0], btn[1] + .002, btn[2] + .005), (.005, .005, .0025), gold * 1.32, 8, 4)

        # 3. Golden-leaf botanical embroidery on front shoulders (outside the straps).
        stem_f = [
            _front(s * .148, 2.430, .005),
            _front(s * .168, 2.474, .005),
            _front(s * .186, 2.518, .005),
            _front(s * .198, 2.556, .005),
        ]
        sprigs.stroke(stem_f, [.0018, .0022, .0020, .0012], gold * .92, depth=.55, sides=6, steps=2)
        for k, (lx, ly) in enumerate(((.156, 2.448), (.172, 2.482), (.186, 2.516), (.195, 2.544))):
            for side in (-1, 1):
                dx = s * (.016 * side + .008)
                leaf = [
                    _front(s * lx, ly, .005),
                    _front(s * lx + dx * .55, ly + .014, .006),
                    _front(s * lx + dx, ly + .026, .005),
                ]
                sprigs.stroke(leaf, [.0012, .0052, .0010], gold * (1.04 - .03 * k), depth=.48, sides=6, steps=2)

        # Back upper-shoulder botanical sprigs (flanking the straps).
        stem_b = [
            _back(s * .145, 2.465, .005),
            _back(s * .172, 2.502, .005),
            _back(s * .196, 2.536, .005),
        ]
        sprigs.stroke(stem_b, [.0016, .0020, .0012], gold * .90, depth=.55, sides=6, steps=2)
        for lx, ly in ((.156, 2.480), (.176, 2.508), (.192, 2.530)):
            for side in (-1, 1):
                dx = s * (.014 * side + .006)
                leaf = [
                    _back(s * lx, ly, .005),
                    _back(s * lx + dx * .55, ly + .012, .006),
                    _back(s * lx + dx, ly + .022, .005),
                ]
                sprigs.stroke(leaf, [.0010, .0048, .0010], gold, depth=.48, sides=6, steps=2)

        # Center-back yoke orchard motif (paired golden boughs + two warm orchard fruits).
        yoke_bough = [
            _back(0., 2.495, .005),
            _back(s * .034, 2.512, .005),
            _back(s * .068, 2.535, .005),
            _back(s * .088, 2.556, .005),
        ]
        sprigs.stroke(yoke_bough, [.0018, .0020, .0018, .0010], gold * .94, depth=.55, sides=6, steps=2)
        for lx, ly in ((.032, 2.514), (.062, 2.534)):
            sprigs.stroke([
                _back(s * lx, ly, .005),
                _back(s * (lx + .010), ly + .015, .006),
                _back(s * (lx + .016), ly + .028, .005),
            ], [.0010, .0048, .0010], gold * 1.06, depth=.48, sides=6, steps=2)
        sprigs.oval(_back(s * .020, 2.502, .007), (.010, .010, .005), fruit, 10, 5)

    return shirt, overalls, sprigs, clasp


def _sleeves(look):
    """Build Rowan's rust work-shirt sleeves with folded cream-lined cuffs."""
    cloth = Part("Shirt sleeves", "coat", binding="sleeves")
    cuffs = Part("Rolled shirt cuffs", binding="sleeves", panel="canvas")
    rust = look.coat
    cream = rgb("e6d4b6")
    cream_fold = rgb("c4ae8c")

    for s in (-1, 1):
        def sleeve_fold(p, pigment, a, i):
            roll = sin(4. * a + i * .78) + .45 * cos(7. * a - i)
            strength = .024 if i >= 5 else .068
            p.y += strength * .11 * roll
            p.x += strength * .085 * sin(a) * roll
            return p, pigment * (1. + strength * roll)

        shell = [(y, w + .015, d + .012, s * x, z, v) for y, x, w, d, z, v in ARM[ROLL:] if y <= 2.473]
        shell.extend([
            (2.512, .088, .098, s * .244, .002, 1.04),
            (2.556, .078, .086, s * .226, .003, 1.10),
            (2.588, .056, .066, s * .198, .002, 1.06),
            (2.606, .026, .034, s * .162, .002, .98),
        ])
        cloth.loft(shell, rust, 28, sleeve_fold, "sleeve", mirror=s < 0)

        # Shoulder seam line anchoring sleeve cleanly to the work shirt.
        cloth.stroke([(s * .178, 2.596, .048), (s * .238, 2.558, .084),
                      (s * .274, 2.506, .094), (s * .288, 2.470, .088)],
                     [.002, .0032, .0032, .0014], rust * .62, depth=.6)

        # Thick rolled cream-lined cuff sitting cleanly above the bare forearm.
        def cuff_roll(p, pigment, a, i):
            p.y += .016 * s * sin(a) + .006 * sin(3. * a + i * .55)
            return p, pigment * (1. + .06 * sin(5. * a - i * .55))

        cuffs.loft([(y, w, w * 1.08, s * x, -.013, v) for y, w, x, v in [
            (2.036, .064, .348, .66), (2.048, .082, .345, .94), (2.076, .084, .338, 1.10),
            (2.104, .079, .329, .96), (2.114, .076, .326, .72), (2.122, .085, .324, .98),
            (2.144, .081, .318, 1.08), (2.158, .072, .312, .84),
        ]], cream, 24, cuff_roll)
        cuffs.stroke([(s * .332 + .081 * sin(tau * i / 24),
                       2.110 + .016 * s * sin(tau * i / 24),
                       -.013 + .086 * cos(tau * i / 24)) for i in range(25)],
                     .0028, cream_fold, depth=.6, sides=5, steps=1)

    return cloth, cuffs


def _tool_belt_and_holster(look, clasp, sprigs):
    """Build Rowan's angled leather waist belt, right-hip tool holster, shears and folded rag."""
    gear = Part("Tool belt and holster", binding="holster")
    hide = rgb("7d4b31")
    hide_dark = rgb("4e2c1b")
    gold = look.gold
    steel = rgb("ccd4dc")
    steel_edge = rgb("7f8a96")
    grip = rgb("a24432")
    rag = rgb("e4d3b8")
    rag_stripe = rgb("b27252")

    # 1. Angled leather tool belt: higher on left hip (+X), dipping to right-hip holster (-X).
    belt_path = []
    for i in range(41):
        a = tau * i / 40
        sa, ca = sin(a), cos(a)
        y = 1.946 + .056 * sa
        w, d = .244 + .012 * max(0., -sa), .172 + .006 * max(0., -sa)
        belt_path.append((w * sa, y, d * ca))
    gear.stroke(belt_path, .026, hide_dark, depth=.34, sides=10, steps=1)
    gear.stroke([(x * 1.012, y, z * 1.018) for x, y, z in belt_path],
                .021, hide, depth=.28, sides=10, steps=1, panel="strap")

    # Brass buckle on the front of the angled tool belt.
    bx, by, bz = -.012, 1.944, .182
    clasp.stroke([
        (bx - .030, by + .022, bz), (bx + .030, by + .026, bz),
        (bx + .030, by - .022, bz + .002), (bx - .030, by - .026, bz + .002),
        (bx - .030, by + .022, bz),
    ], .0055, gold, depth=.8, sides=6, steps=1)
    clasp.stroke([(bx - .026, by, bz + .004), (bx + .010, by + .002, bz + .004)],
                 .0044, gold * .92, depth=.8, sides=5, steps=1)
    gear.stroke([(bx + .052, by - .025, bz - .002), (bx + .052, by + .027, bz - .004)],
                .010, hide * 1.12, depth=.45)

    # 2. Right-hip leather tool holster (-X side) hanging from the dipped belt.
    hx, hz = -.272, .054

    def holster_turn(p, color, a, i):
        dx, dz = p.x - hx, p.z - hz
        # Angle the pouch to lie smoothly against the right hip curve.
        p.x = hx + .82 * dx - .57 * dz
        p.z = hz + .57 * dx + .82 * dz
        return p, color

    gear.loft([
        (1.618, .042, .054, hx, hz, .66),
        (1.638, .058, .076, hx, hz, .96),
        (1.720, .064, .084, hx, hz, 1.04),
        (1.812, .068, .088, hx, hz, 1.06),
        (1.882, .066, .084, hx, hz, .92),
        (1.902, .054, .072, hx, hz, .70),
    ], hide, 24, holster_turn, panel="leather")

    # Stitched leather lip rim and dark pouch opening.
    rim = []
    for i in range(25):
        a = tau * i / 24
        dx, dz = .067 * sin(a), .086 * cos(a)
        rim.append((hx + .82 * dx - .57 * dz, 1.880, hz + .57 * dx + .82 * dz))
    gear.stroke(rim, .0065, hide_dark, depth=.75, sides=6, steps=1)
    gear.stroke([(hx - .022, 1.868, hz + .055), (hx - .028, 1.755, hz + .064),
                 (hx - .016, 1.648, hz + .046)], .0038, hide_dark, depth=.6)

    # Embossed golden leaf sprig and fruit motif on the outer front face of the holster.
    sprigs.stroke([(-.312, 1.688, .074), (-.326, 1.734, .088), (-.332, 1.782, .092)],
                  [.0018, .0024, .0014], gold, depth=.6, sides=6, steps=2)
    for lx, ly, lz, dy in ((-.320, 1.716, .082, .022), (-.329, 1.756, .090, .020)):
        sprigs.stroke([(lx, ly, lz), (lx - .010, ly + dy * .6, lz + .018),
                       (lx - .016, ly + dy, lz + .028)], [.0012, .0054, .0010], gold * 1.08, depth=.5, sides=6)
        sprigs.stroke([(lx, ly, lz), (lx + .004, ly + dy * .6, lz - .016),
                       (lx + .008, ly + dy, lz - .026)], [.0012, .0050, .0010], gold * .96, depth=.5, sides=6)
    sprigs.oval((-.326, 1.724, .094), (.009, .009, .006), rgb("d87838"), 9, 5)

    # 3. Silver pruning shears peeking out of the top of the holster.
    # Curved upper steel cutting blade + lower hook anvil blade.
    clasp.stroke([(-.266, 1.872, .052), (-.280, 1.928, .062), (-.294, 1.982, .068),
                  (-.286, 2.024, .062)], [.009, .011, .008, .002], steel, depth=.32, sides=8, steps=3)
    clasp.stroke([(-.276, 1.872, .044), (-.298, 1.922, .042), (-.314, 1.968, .048),
                  (-.304, 2.008, .056)], [.008, .010, .007, .002], steel_edge, depth=.30, sides=8, steps=3)
    clasp.oval((-.284, 1.924, .056), (.009, .009, .006), gold * .92, 9, 5)
    # Rust-red cushioned handles tucked down into the holster.
    clasp.stroke([(-.266, 1.882, .058), (-.258, 1.918, .086), (-.264, 1.952, .106)],
                 [.007, .009, .006], grip, depth=.65, sides=7, steps=2)
    clasp.stroke([(-.278, 1.880, .036), (-.292, 1.916, .014), (-.306, 1.946, .000)],
                 [.007, .009, .006], grip * .86, depth=.65, sides=7, steps=2)

    # 4. Folded cream work rag hanging from the belt just behind/beside the holster.
    rag_rows = []
    rag_levels = [
        (1.522, -.346, -.036, .034, .014, .88),
        (1.605, -.342, -.032, .044, .018, 1.00),
        (1.698, -.332, -.026, .046, .020, 1.04),
        (1.792, -.314, -.018, .038, .018, .98),
        (1.868, -.284, -.012, .022, .014, .82),
    ]
    for r, (y, cx, cz, w, d, light) in enumerate(rag_levels):
        row = []
        for j in range(16):
            a = tau * j / 16
            pleat = .005 * sin(3. * a + r * .6)
            px = cx + (d + pleat) * cos(a)
            pz = cz + (w + pleat) * sin(a)
            shade = light * (.92 + .10 * cos(a + .4))
            tint = rag_stripe if (r == 1 and abs(sin(a)) > .4) else rag
            row.append(((px, y, pz), tint * shade))
        rag_rows.append(row)
    gear.rings(rag_rows, "canvas", [r / (len(rag_levels) - 1) for r in range(len(rag_levels))])
    gear.stroke([(-.276, 1.872, -.012), (-.312, 1.790, -.018),
                 (-.336, 1.660, -.028), (-.348, 1.530, -.036)],
                [.003, .004, .004, .002], rag * .74, depth=.6)

    return gear


def _add_stitched_patch(pants, x_stance, y_lo, y_hi, a_center, a_span, cloth_color, stitch_color):
    """Lay a subtle stitched canvas knee patch directly onto a trouser leg."""
    n_rows, n_cols = 7, 7
    rows = []
    for r in range(n_rows):
        u = r / (n_rows - 1)
        y = y_lo + (y_hi - y_lo) * u
        edge_v = sin(pi * u)
        row = []
        for c in range(n_cols):
            v = 2. * c / (n_cols - 1) - 1.
            a = a_center + v * a_span
            edge_h = max(0., 1. - v * v)
            bevel = (edge_v * edge_h) ** .38
            lift = .0018 + .0042 * bevel
            shade = .94 + .12 * cos(a + .3) + .05 * (u - .5) - .08 * (1. - bevel)
            row.append((_leg_point(x_stance, y, a, lift), cloth_color * shade))
        rows.append(row)
    pants.patch(rows, "canvas", [r / (n_rows - 1) for r in range(n_rows)])

    border = (
        [rows[r][0][0] for r in range(n_rows)]
        + [rows[-1][c][0] for c in range(1, n_cols)]
        + [rows[r][-1][0] for r in range(n_rows - 2, -1, -1)]
        + [rows[0][c][0] for c in range(n_cols - 2, -1, -1)]
    )
    pants.stroke(border, .0026, stitch_color, depth=.55, steps=1)


def _trousers_with_patches(look):
    """Build Rowan's olive canvas trousers with subtle stitched knee patches and rolled cuffs."""
    pants, _, _ = trousers(look, knee_pads=False, cargo_pockets=False)
    patch_tan = rgb("9e825c")
    stitch = rgb("d4be96")
    cuff_tan = mix(look.trousers, rgb("b8a27e"), .45)

    # Right knee (-X): rectangular stitched canvas patch.
    _add_stitched_patch(pants, -look.stance, 1.00, 1.18, .02, .34, patch_tan, stitch)
    # Left knee (+X): smaller outer patch + crossed darn stitches below.
    _add_stitched_patch(pants, look.stance, 1.06, 1.17, .24, .22, patch_tan * .94, stitch)
    for da in (-.08, .08):
        pants.stroke([
            _leg_point(look.stance, 1.012, .12 - da, .0035),
            _leg_point(look.stance, .976, .12 + da, .0035),
        ], .0024, stitch, depth=.55, steps=1)

    # Turned-up trouser cuffs resting cleanly above the laced work-boot collars.
    for s in (-1, 1):
        x = s * look.stance
        pants.loft([
            (.614, .098, .106, x, .002, .74),
            (.622, .106, .114, x, .002, 1.04),
            (.664, .108, .116, x, .003, 1.08),
            (.674, .102, .110, x, .003, .78),
        ], cuff_tan, 24, panel="canvas", mirror=s < 0)

    return pants


def _work_boot(pair, trim, x, s, look, dark):
    """Build Rowan's mid-calf laced brown leather work-boot shaft meeting the rolled trouser cuff."""
    lace = rgb("c49a62")
    collar = dark * 1.18
    pair.loft([(h, w, d, x, 0, v) for h, w, d, v in [
        (.210, .076, .094, .84), (.276, .080, .095, 1.00),
        (.362, .080, .094, .94), (.468, .088, .100, 1.06),
        (.565, .096, .108, 1.08), (.618, .102, .112, 1.14),
        (.642, .096, .108, .86),
    ]], dark, 26, panel="leather", mirror=s < 0)
    # Padded leather collar band at the top of the boot shaft.
    pair.loft([
        (.578, .098, .110, x, 0, .78),
        (.592, .104, .115, x, 0, 1.12),
        (.624, .103, .114, x, 0, 1.10),
        (.638, .096, .108, x, 0, .82),
    ], collar, 24, panel="leather", mirror=s < 0)
    # Brass speed-hooks and criss-cross work laces up the shin.
    for i in range(7):
        y = .254 + .048 * i
        for sign in (-1, 1):
            guide = []
            for t in (0., .5, 1.):
                h = y + .048 * t
                dx = sign * .036 * (1. - 2. * t)
                guide.append((x + dx, h, .102 + .055 * (h - .32) - .008 * abs(1. - 2. * t)))
            trim.stroke(guide, .0036, lace, sides=6, steps=2)
            trim.oval(guide[0], (.006, .006, .004), look.gold, 8, 4)


def keeper(look):
    """Assemble Rowan's orchard keeper character parts."""
    shirt, overalls, sprigs, clasp = _shirt_and_overalls(look)
    sleeves_cloth, cuffs = _sleeves(look)
    holster = _tool_belt_and_holster(look, clasp, sprigs)
    pants = _trousers_with_patches(look)
    return [
        _hair(look),
        _straw_hat(look),
        shirt,
        overalls,
        sprigs,
        clasp,
        sleeves_cloth,
        cuffs,
        arms(look, rolled=True),
        holster,
        pants,
        *boots(look, _work_boot, "66422c"),
    ], []
