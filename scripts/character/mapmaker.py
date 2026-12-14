"""Kit's painted features, auburn rolled curls, plum field cap and bronze spectacles."""

from math import cos, exp, pi, sin, tau

import numpy as np

from detail import ramp, stroke
from portrait import EYE_HEIGHT, LIDS, SHEET_MIDLINE, plane
from surface import Part, rgb

# Asymmetric freckle coordinates (dx from midline, sheet y, radius, weight) across nose and cheeks.
FRECKLES = (
    (-14.2, 94.8, 1.02, .72), (-11.0, 96.4, .94, .66), (-16.8, 97.2, .98, .62),
    (-8.4, 94.2, .88, .58), (-13.1, 98.9, .90, .56), (-5.2, 95.6, .86, .54),
    (-2.1, 95.0, .82, .52), (1.8, 95.7, .86, .54), (5.5, 94.6, .88, .58),
    (9.1, 96.1, .96, .64), (12.4, 94.5, 1.02, .70), (15.4, 96.8, .98, .66),
    (11.3, 98.6, .90, .56), (17.2, 95.3, .88, .54),
)

CAP_PIVOT_Y, CAP_PIVOT_Z, CAP_TILT = 2.86, -.02, .28
CAP_COS, CAP_SIN = cos(CAP_TILT), sin(CAP_TILT)


def expression(x, y):
    """Paint Kit's arched auburn brows, freckles, warm blush and upturned smile."""
    dx = x - SHEET_MIDLINE
    span = np.abs(dx)
    outer = (span - 18.2) / 10
    brow = 70.6 - .9 * outer + 1.55 * outer**2 + .28 * np.sign(dx)
    weight = ramp(6.2, 12.2, span) * ramp(32., 24., span)
    brows = stroke(y - brow, 1.04) * weight * .84
    ink = .34 * stroke(y - 77.2 + .5 * outer - 1.55 * outer**2, .62) * weight
    ink += .44 * stroke(span - 2., .82) * stroke(y - 103. + .24 * span, .92)
    freckles = np.zeros_like(dx, dtype=float)
    for fx, fy, radius, strength in FRECKLES:
        freckles += strength * stroke(np.hypot(dx - fx, y - fy), radius)
    freckles = np.minimum(1., freckles)
    blush = stroke(span - 19.2, 7.4) * stroke(y - 96.2, 4.2)
    smile = 114.2 - .021 * dx**2
    mouth = stroke(y - smile, .72) * ramp(12.2, 9.4, span) * (1 - .45 * stroke(dx, 5.8))
    rose = .42 * blush + .50 * stroke(y - smile - 1., 1.75) * stroke(dx, 7.8)
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = (1 - brows[..., None] * [.66, .84, .90] - ink[..., None] * [.88, .87, .82]
            - freckles[..., None] * [.22, .44, .58] - rose[..., None] * [.02, .30, .24]
            - mouth[..., None] * [.52, .70, .68])
    wash += stroke(dx, 3.6)[..., None] * stroke(y - 115.4, .68)[..., None] * [.22, .24, .22]
    return np.maximum(0, wash) * [188, 123, 86]


def irises(x, y):
    """Paint Kit's lively eye opening with cool limbal depth and hazel-normalized iris ring."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    radius = np.hypot(x - cx, y - 83.8)
    ring = ramp(5.15, 4.35, radius)
    gleam = ramp(83.2, 87., y) * ramp(4.55, 3.65, radius)
    limbal = ramp(3.75, 4.55, radius)
    # Keep the amber ring normalized to portrait.py's hazel base so look.iris dyes cleanly to gray-blue.
    iris = [42, 34, 26] + gleam[..., None] * [142, 96, 47]
    iris = iris * (1 - limbal[..., None]) + limbal[..., None] * [38, 48, 62]
    iris *= 1 - .74 * ramp(2.65, 2., radius)[..., None]
    paint = (1 - ring[..., None]) * [255, 249, 242] + ring[..., None] * iris
    glint = np.minimum(1., ramp(1.42, .85, np.hypot(x - cx + 1.75, y - 82.8))
                       + ramp(.92, .42, np.hypot(x - cx - 1.85, y - 85.8)))
    return paint + (255 - paint) * glint[..., None]


def _tilt(x, y, z):
    dy, dz = y - CAP_PIVOT_Y, z - CAP_PIVOT_Z
    return (x, CAP_PIVOT_Y + dy * CAP_COS + dz * CAP_SIN,
            CAP_PIVOT_Z - dy * CAP_SIN + dz * CAP_COS)


def _hair(look):
    hair = Part("Auburn curls", "hair", panel="lock")
    auburn = look.hair

    def sheen(t, a, pigment):
        glow = exp(-((t - .42 - .05 * sin(3 * a)) / .14)**2)
        return pigment * (1. + .05 * cos(4 * a + t * 8) + glow * (.16 + .08 * cos(6 * a)))

    def curl(points, widths, value=1., *, depth=.66, sides=8, steps=3):
        hair.stroke(points, widths, auburn * value, depth=depth, sides=sides, steps=steps, brush=sheen)

    def scalp(p, color, a, i):
        # Recess the hairline in front so the under-cap base never pokes through the brow.
        front = max(0., cos(a))
        if i < 5:
            p.y += front**2 * (.28, .20, .12, .05, .01)[i]
            p.z -= front * (.048, .038, .028, .018, .009)[i]
        return p, color * (1 + .04 * sin(9 * a + 4.2 * (3.05 - p.y)) - .16 * front)

    hair.loft([
        (2.51, .112, .092, 0, -.110, .72), (2.59, .178, .144, 0, -.092, .82),
        (2.68, .216, .176, 0, -.064, .92), (2.78, .228, .196, 0, -.036, .98),
        (2.88, .226, .206, 0, -.026, 1.04), (2.97, .202, .198, 0, -.022, 1.06),
        (3.04, .145, .148, 0, -.022, 1.00), (3.08, .060, .068, 0, -.022, .92),
    ], auburn, 32, scalp)

    # Rolled bangs emerge from under the cap band and stop cleanly above the spectacles.
    bangs = [
        ([(.035, 2.96, .195), (-.018, 2.93, .226), (-.076, 2.885, .232),
          (-.132, 2.845, .220), (-.168, 2.826, .196)], [.012, .034, .036, .025, .006], 1.12),
        ([(.025, 2.955, .200), (.002, 2.915, .228), (-.032, 2.865, .231),
          (-.066, 2.832, .225), (-.092, 2.822, .214)], [.010, .028, .028, .019, .004], 1.06),
        ([(.032, 2.955, .198), (.072, 2.925, .226), (.118, 2.880, .226),
          (.158, 2.842, .208), (.182, 2.825, .184)], [.012, .034, .035, .024, .006], 1.10),
        ([(.018, 2.948, .204), (.030, 2.898, .228), (.014, 2.846, .231),
          (-.006, 2.805, .228)], [.008, .019, .015, .003], 1.16),
        ([(-.045, 2.950, .205), (-.106, 2.910, .224), (-.166, 2.860, .204),
          (-.206, 2.812, .168), (-.222, 2.778, .132)], [.012, .032, .033, .022, .005], 1.02),
        ([(.058, 2.950, .202), (.114, 2.908, .220), (.172, 2.858, .198),
          (.210, 2.810, .162), (.224, 2.776, .128)], [.012, .031, .032, .021, .005], 1.04),
    ]
    for path, widths, light in bangs:
        curl(path, widths, light, depth=.56, sides=8, steps=3)

    for s in (-1, 1):
        # Temple rolls and face-framing curls stay clear of the bronze rims and temple arms.
        curl([(s * .145, 2.92, .178), (s * .218, 2.875, .165), (s * .258, 2.822, .122),
              (s * .264, 2.778, .072), (s * .246, 2.748, .032)],
             [.016, .036, .038, .028, .008], 1.12, depth=.68)
        curl([(s * .192, 2.87, .162), (s * .244, 2.805, .140), (s * .254, 2.735, .118),
              (s * .228, 2.668, .106), (s * .196, 2.634, .112)],
             [.012, .024, .022, .018, .004], 1.04, depth=.62)
        curl([(s * .212, 2.85, .112), (s * .276, 2.792, .086), (s * .298, 2.740, .048),
              (s * .284, 2.688, .012), (s * .258, 2.668, .026)],
             [.012, .028, .030, .019, .004], 1.16, depth=.70)
        # Bouncy outer flick curls give the signature lively silhouette around temples and jaw.
        curl([(s * .248, 2.815, .092), (s * .292, 2.772, .062), (s * .314, 2.752, .028),
              (s * .302, 2.774, -.004)], [.007, .016, .012, .003], 1.20, depth=.60, sides=6)
        curl([(s * .242, 2.742, .052), (s * .284, 2.695, .018), (s * .292, 2.652, -.022),
              (s * .272, 2.632, -.044)], [.008, .016, .013, .003], 1.14, depth=.60, sides=6)
        # Swept side-back locks gather from under the cap band into each low knot.
        for k, lift in enumerate((.032, .0, -.030)):
            curl([(s * (.195 + .018 * k), 2.855 - .022 * k, .04 - .055 * k),
                  (s * (.238 + .010 * k), 2.765 + lift, -.045 - .038 * k),
                  (s * (.226 - .008 * k), 2.672 + lift * .5, -.128 - .024 * k),
                  (s * (.182 - .010 * k), 2.600, -.168 - .012 * k),
                  (s * .152, 2.572, -.170)],
                 [.016, .036, .038, .028, .010], 1.08 - .06 * k, depth=.64)

    # Nape locks divide cleanly toward the left and right knots under the back cap band.
    for j in range(-2, 3):
        side = -1 if j < 0 else 1
        x0, tx = .062 * j, side * (.125 + .018 * abs(j))
        curl([(x0, 2.825, -.212), (x0 * 1.1 + side * .025, 2.745, -.228),
              (x0 * .6 + tx * .55, 2.660, -.215), (tx, 2.585, -.186)],
             [.016, .034, .032, .014], 1.04 + .06 * cos(j * 1.7), depth=.58)

    # Two small low rolled knots at the nape, each wrapped with spiral curls and stray wisps.
    for s in (-1, 1):
        kx, ky, kz = s * .155, 2.565, -.165
        hair.oval((kx, ky, kz), (.054, .050, .052), auburn * .94, sides=16, steps=8)
        for coil in range(3):
            phase = coil * tau / 3 + (.35 if s > 0 else -.2)
            ring = [(kx + s * (.008 + (.052 + .011 * sin(i / 9 * tau)) * cos(phase + i / 9 * tau * .95) * .95),
                     ky + (.052 + .011 * sin(i / 9 * tau)) * sin(phase + i / 9 * tau * .95) * .92,
                     kz - .010 + (.032 - .024 * i / 9) * cos((phase + i / 9 * tau * .95) * 1.5))
                    for i in range(10)]
            curl(ring, [.010, .022, .026, .028, .026, .025, .023, .019, .014, .006],
                 1.08 + .07 * cos(coil * 2.1), depth=.76, sides=8, steps=2)
        for dx, dy, dz, ox, oy, oz in ((.042, -.024, .012, .086, -.042, .024),
                                       (.032, .022, -.036, .068, .012, -.072),
                                       (-.012, -.038, -.032, -.030, -.066, -.058)):
            curl([(kx + s * dx * .4, ky + dy * .4, kz + dz * .4), (kx + s * dx, ky + dy, kz + dz),
                  (kx + s * ox, ky + oy, kz + oz), (kx + s * (ox + .010), ky + oy + .018, kz + oz + .008)],
                 [.006, .014, .009, .002], 1.18, depth=.62, sides=6, steps=2)
    return hair


def _cap(look):
    cap = Part("Plum field cap", "coat")
    trim = Part("Cap trim")
    plum, piping, tie_plum = look.coat, look.coat * .62, rgb("4e2836")

    # 8-panel puffed crown sections in pre-tilt local coordinates.
    crown = [
        (2.852, .240, .250, 0, -.005, .74), (2.882, .248, .258, 0, -.006, .92),
        (2.926, .276, .280, 0, -.010, 1.00), (2.978, .295, .292, 0, -.014, 1.06),
        (3.034, .294, .288, 0, -.016, 1.10), (3.088, .270, .265, 0, -.016, 1.12),
        (3.136, .224, .220, 0, -.015, 1.14), (3.174, .160, .158, 0, -.015, 1.12),
        (3.200, .092, .092, 0, -.015, 1.08), (3.214, .026, .026, 0, -.015, 1.00),
    ]

    def panel_puff(p, color, a, i):
        fullness = sin(i / (len(crown) - 1) * pi)
        lobe = abs(cos(4 * a)) ** .75
        puff = .013 * fullness * (lobe - .28)
        return _tilt(p.x + puff * sin(a), p.y + .006 * fullness * lobe, p.z + puff * cos(a)), color * (.90 + .12 * lobe)

    cap.loft(crown, plum, 48, panel_puff, panel="canvas")
    cap.loft([
        (2.838, .236, .246, 0, -.005, .68), (2.846, .244, .254, 0, -.005, .94),
        (2.874, .246, .256, 0, -.005, 1.02), (2.884, .242, .252, 0, -.005, .86),
    ], plum * .94, 48, lambda p, c, a, i: (_tilt(p.x, p.y, p.z), c), panel="canvas")

    # Short curved front visor built as a closed thin shell in the cap's tilted frame.
    visor_rows, visor_levels = [], []
    for i in range(25):
        u = i / 24
        a = -1.06 + 2.12 * u
        reach = .136 * max(0., cos(a * 1.44)) ** 1.18
        drop = -.044 * (reach / .136) - .014 * (1 - cos(a))
        rx, rz = .242 * sin(a), -.005 + .250 * cos(a)
        profile = (
            (.0, .012, .94), (.48, .005 + drop * .38, 1.06), (.92, .001 + drop * .92, 1.08),
            (1., -.004 + drop, .96), (.92, -.011 + drop * .94, .74),
            (.48, -.010 + drop * .40, .68), (.0, -.006, .62), (.0, .003, .78),
        )
        visor_rows.append([(_tilt(rx + f * reach * sin(a) * .92, 2.858 + dy, rz + f * reach * cos(a)),
                            plum * (.92 * light)) for f, dy, light in profile])
        visor_levels.append(u)
    cap.rings(visor_rows, "canvas", visor_levels)
    cap.oval(_tilt(0, 3.218, -.015), (.024, .013, .024), plum * .88, sides=14, steps=6)

    # Fixed trim: 8 radial panel seams, band piping, visor binding and knot hair-ties.
    for k in range(8):
        a = (k + .5) * tau / 8
        seam = [_tilt(w * sin(a), y, zc + d * cos(a)) for y, w, d, _, zc, _ in crown[1:]]
        trim.stroke(seam, .0034, piping, depth=1., sides=5, steps=2)
    trim.stroke([_tilt(.246 * sin(tau * i / 32), 2.882, -.005 + .256 * cos(tau * i / 32))
                 for i in range(33)], .0036, piping, depth=1., sides=5, steps=1)
    visor_edge = []
    for i in range(19):
        a = -1.04 + 2.08 * i / 18
        reach = .136 * max(0., cos(a * 1.44)) ** 1.18
        drop = -.044 * (reach / .136) - .014 * (1 - cos(a))
        visor_edge.append(_tilt((.242 + reach * .92) * sin(a), 2.854 + drop, -.005 + (.250 + reach) * cos(a)))
    trim.stroke(visor_edge, .0040, piping, depth=1., sides=5, steps=1)
    for s in (-1, 1):
        tie = [(s * (.128 + .018 * cos(tau * i / 12)), 2.588 + .042 * sin(tau * i / 12),
                -.148 + .040 * cos(tau * i / 12)) for i in range(13)]
        trim.stroke(tie, .0065, tie_plum, depth=.8, sides=6, steps=1)
    return cap, trim


def _glasses(look):
    glasses = Part("Bronze spectacles")
    bronze, dark_bronze, pad_tint = rgb("8e5e38"), rgb("5c3a22"), rgb("d8be9e")
    cy, rx, ry, ear_x = EYE_HEIGHT - .005, look.eye_width * 1.28, look.eye_width * 1.24, .227 * look.jaw

    def lens_z(x, y):
        # Curve gently back toward the temples while staying comfortably clear of the eye and cheek.
        return max(.248 - .52 * (abs(x) - .04)**2, plane(x, y, look) + .022)

    for s in (-1, 1):
        cx = s * look.eye_spacing
        rim = [(cx + rx * cos(tau * i / 32), cy + ry * sin(tau * i / 32),
                lens_z(cx + rx * cos(tau * i / 32), cy + ry * sin(tau * i / 32))) for i in range(33)]
        glasses.stroke(rim, .0042, bronze, depth=1., sides=8, steps=1)

        # Tiny nose pad stalk and pad resting gently beside the bridge.
        px, py = s * .022, cy - .010
        pz = plane(px, py, look) + .007
        ix = cx - s * rx * .98
        glasses.stroke([(ix, cy - .006, lens_z(ix, cy - .006)), (s * .026, cy - .009, pz + .010),
                        (px, py, pz)], .0020, dark_bronze, sides=5, steps=1)
        glasses.oval((px, py, pz), (.0045, .0085, .0035), pad_tint, sides=8, steps=4)

        # Hinge lug and slender temple arm running straight back over and behind the ear.
        ox = cx + s * rx
        oz = lens_z(ox, cy + .004)
        glasses.oval((ox + s * .006, cy + .004, oz - .002), (.006, .0045, .0045), dark_bronze, sides=8, steps=4)
        temple = [
            (ox + s * .007, cy + .004, oz - .003), (s * (ear_x + .018), cy + .003, .175),
            (s * (ear_x + .016), cy + .002, .110), (s * (ear_x + .016), 2.742, .058),
            (s * (ear_x + .012), 2.732, .028), (s * (ear_x + .008), 2.708, .012),
            (s * (ear_x + .006), 2.674, .006),
        ]
        glasses.stroke(temple, [.0032, .0030, .0030, .0032, .0034, .0038, .0032],
                       bronze, depth=.85, sides=6, steps=2)

    # Arched bridge connecting the inner edges of both rims clear of the nose.
    inner = look.eye_spacing - rx
    bridge = []
    for i in range(9):
        u = -1 + 2 * i / 8
        x, arch = inner * u, 1 - u * u
        y = cy + .007 + .010 * arch
        bridge.append((x, y, lens_z(x, y) + .004 * arch))
    glasses.stroke(bridge, .0036, bronze, depth=1., sides=6, steps=2)
    return glasses


def millinery(look):
    """Build Kit's auburn rolled curls, plum field cap, fixed trims and bronze spectacles."""
    parts = (_hair(look), *_cap(look), _glasses(look))
    for part in parts:
        part.fit_head(look.head_scale)
    return parts
