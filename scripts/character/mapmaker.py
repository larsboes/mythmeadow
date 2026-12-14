"""Kit's painted features, auburn rolled curls, plum field cap and bronze spectacles."""

from math import cos, exp, pi, sin, tau

import numpy as np

from detail import ramp, stroke
from garment_templates import hair_sheen, tapered_lock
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


def _hair(look, *, cap=True):
    hair = Part("Auburn curls", "hair", panel="lock")
    auburn = look.hair

    def curl(points, widths, value=1., *, depth=.58, sides=None, steps=None, phase=0.):
        tapered_lock(hair, points, widths, auburn * value, depth=depth, sides=sides, steps=steps,
                     brush=hair_sheen(phase=phase))

    def ringlet(start, end, amp_x, amp_z, turns, phase, widths, light=1.10, depth=.58, *, flare=0.):
        """Generate a true 3D corkscrew/S-wave curl between start and end with soft shoulder flare."""
        x0, y0, z0 = start
        x1, y1, z1 = end
        n = len(widths)
        pts = []
        for k in range(n):
            t = k / (n - 1)
            # Smooth envelope: rooted cleanly at start, full bounce through mid-length & tips.
            env = sin(min(1., t * 1.15) * pi * .5)
            ang = t * tau * turns + phase
            bx = x0 + (x1 - x0) * t + flare * sin(t * pi)
            by = y0 + (y1 - y0) * t
            bz = z0 + (z1 - z0) * t
            pts.append((bx + amp_x * env * sin(ang), by, bz + amp_z * env * cos(ang)))
        curl(pts, widths, light, depth=depth, phase=phase)

    def scalp(p, color, a, i):
        front = max(0., cos(a))
        if cap:
            if i < 5:
                p.y += front**2 * (.28, .20, .12, .05, .01)[i]
                p.z -= front * (.048, .038, .028, .018, .009)[i]
            return p, color * (1 + .04 * sin(9 * a + 4.2 * (3.05 - p.y)) - .16 * front)
        hairline = front**2
        p.y += hairline * (.42, .30, .15, .05, 0, 0, 0, 0)[i]
        p.z -= .022 * hairline
        if p.z < 0:
            p.z *= .82
            p.x *= .92
            p.y += .04 * max(0., (2.78 - p.y) / .26)
        return p, color * (.98 + .05 * cos(13 * a + p.y * 6) - .32 * hairline)

    if cap:
        hair.loft([
            (2.51, .112, .092, 0, -.110, .72), (2.59, .178, .144, 0, -.092, .82),
            (2.68, .216, .176, 0, -.064, .92), (2.78, .228, .196, 0, -.036, .98),
            (2.88, .226, .206, 0, -.026, 1.04), (2.97, .202, .198, 0, -.022, 1.06),
            (3.04, .145, .148, 0, -.022, 1.00), (3.08, .060, .068, 0, -.022, .92),
        ], auburn, 32, scalp)
        # Layered feathery bangs & soft curly temple puffs emerging under the plum cap band.
        for path, widths, light, ph in (
            ([(.044, 2.955, .196), (-.014, 2.926, .228), (-.076, 2.882, .236),
              (-.136, 2.842, .222), (-.182, 2.812, .190)], [.010, .028, .030, .022, .003], 1.12, .2),
            ([(.032, 2.952, .200), (-.006, 2.908, .232), (-.044, 2.856, .238),
              (-.086, 2.820, .228)], [.008, .022, .022, .003], 1.06, .9),
            ([(.022, 2.948, .204), (.014, 2.894, .234), (-.008, 2.838, .236),
              (-.028, 2.804, .230)], [.007, .018, .016, .002], 1.16, 1.5),
            ([(.038, 2.952, .200), (.074, 2.918, .230), (.118, 2.872, .228),
              (.164, 2.832, .206), (.196, 2.804, .178)], [.010, .028, .030, .020, .003], 1.10, 2.1),
            ([(.046, 2.948, .202), (.054, 2.896, .232), (.042, 2.844, .236),
              (.024, 2.812, .230)], [.006, .016, .014, .002], 1.20, 2.8),
        ):
            curl(path, widths, light, depth=.54, phase=ph)
    else:
        # Smooth recessed inner skull cap so layered curls build a fluffy, natural silhouette.
        hair.loft([
            (2.52, .118, .112, 0, -.088, .70), (2.59, .224, .222, 0, -.072, .80),
            (2.75, .268, .248, 0, -.054, .88), (2.89, .276, .262, 0, -.040, 1.00),
            (2.99, .248, .244, .006, -.032, 1.12), (3.075, .186, .188, .010, -.026, 1.16),
            (3.130, .092, .106, .014, -.026, 1.06), (3.142, .022, .028, .014, -.026, .96),
        ], auburn, 36, scalp)

        # Continuous wavy crown sweeps from an off-center part (x ~ +0.045) with plush curly volume.
        curl([(.050, 2.958, .176), (.024, 3.038, .206), (-.042, 3.074, .218),
              (-.124, 3.014, .232), (-.196, 2.918, .208), (-.248, 2.832, .162),
              (-.276, 2.748, .114), (-.258, 2.668, .088), (-.224, 2.608, .102)],
             [.012, .036, .052, .062, .054, .042, .030, .018, .002], 1.14, depth=.54, phase=.3)
        curl([(.046, 2.990, .124), (.024, 3.088, .150), (-.056, 3.102, .170),
              (-.146, 3.050, .192), (-.220, 2.944, .168), (-.268, 2.848, .096),
              (-.286, 2.752, .022), (-.268, 2.658, -.044)],
             [.024, .044, .056, .068, .068, .054, .038, .008], 1.16, depth=.54, phase=.9)
        curl([(.048, 2.952, .180), (.106, 3.020, .206), (.168, 2.966, .206),
              (.216, 2.868, .168), (.262, 2.778, .126), (.280, 2.696, .090),
              (.250, 2.626, .086), (.222, 2.584, .102)],
             [.010, .044, .058, .046, .036, .024, .014, .002], 1.12, depth=.54, phase=1.4)
        curl([(.044, 3.056, .124), (.128, 3.070, .144), (.208, 2.998, .158),
              (.264, 2.922, .104), (.284, 2.824, .028), (.266, 2.724, -.058)],
             [.022, .054, .064, .056, .042, .008], 1.16, depth=.54, phase=2.0)

        # Full, layered, feathery wavy bangs sweeping across her forehead above the spectacles.
        for path, widths, light, ph in (
            ([(.046, 2.958, .180), (.002, 2.976, .226), (-.054, 2.918, .244),
              (-.114, 2.862, .236), (-.162, 2.824, .210)], [.008, .026, .028, .020, .002], 1.12, .4),
            ([(.044, 2.954, .180), (.014, 2.958, .228), (-.024, 2.888, .248),
              (-.066, 2.826, .238), (-.096, 2.806, .224)], [.007, .022, .022, .014, .002], 1.06, 1.1),
            ([(.042, 2.952, .182), (.028, 2.926, .232), (.002, 2.862, .244),
              (-.024, 2.814, .234)], [.006, .018, .016, .002], 1.20, 1.8),
            ([(.048, 2.956, .180), (.068, 2.948, .228), (.062, 2.882, .242),
              (.038, 2.820, .234)], [.006, .019, .017, .002], 1.16, 2.5),
            ([(.052, 2.956, .180), (.098, 2.952, .226), (.142, 2.894, .228),
              (.184, 2.838, .204)], [.008, .024, .024, .002], 1.10, 3.1),
            ([(.044, 3.040, .180), (-.052, 3.052, .232), (-.152, 2.972, .224),
              (-.236, 2.900, .184), (-.290, 2.838, .134), (-.304, 2.866, .102)],
             [.004, .013, .016, .014, .008, .001], 1.32, 2.2),
            ([(.095, 3.040, .136), (.174, 3.008, .198), (.226, 2.922, .198),
              (.278, 2.860, .142), (.312, 2.804, .092)], [.006, .016, .015, .010, .001], 1.28, 3.4),
        ):
            curl(path, widths, light, depth=.50, phase=ph)

        # Top-back crown locks smoothly bridging the part into the back wavy curtain.
        curl([(.038, 3.025, .048), (.034, 3.102, -.038), (.008, 3.052, -.162),
              (-.012, 2.952, -.244), (-.008, 2.842, -.268), (.012, 2.742, -.258)],
             [.020, .048, .072, .080, .062, .014], 1.04, depth=.56, phase=.4)
        curl([(.058, 3.038, .018), (.064, 3.086, -.116), (.092, 2.992, -.212),
              (.112, 2.882, -.252), (.082, 2.768, -.258)],
             [.018, .044, .064, .068, .014], 1.08, depth=.56, phase=1.6)
        curl([(-.036, 3.032, .022), (-.068, 3.076, -.110), (-.114, 2.982, -.208),
              (-.128, 2.874, -.248), (-.096, 2.762, -.254)],
             [.018, .044, .064, .066, .014], 1.06, depth=.56, phase=2.7)

    # Fluffy, bouncy cheek & ear-level curl clusters eliminating any pinched waist at ear height.
    for s in (-1, 1):
        right = s > 0
        ph = .7 if right else -.4
        # Upper temple & cheekbone curls puffing softly around the ears (staying clear of spectacle arms).
        ringlet((s * .175, 2.90, .148), (s * .258, 2.62, .092),
                s * .026, .022, 1.55, ph + .2, [.010, .026, .030, .028, .022, .014, .003], 1.16, .58, flare=s * .036)
        ringlet((s * .202, 2.86, .098), (s * .274, 2.56, .048),
                s * .030, .024, 1.75, ph + 1.4, [.012, .028, .032, .030, .024, .015, .003], 1.12, .58, flare=s * .038)
        ringlet((s * .218, 2.82, .032), (s * .288, 2.50, -.016),
                s * .032, .026, 1.85, ph + 2.5, [.012, .028, .032, .030, .024, .014, .003], 1.08, .58, flare=s * .036)
        # Playful outer bouncy curl wisps around the cheekbones and jaw (Kit's signature curly frame).
        if not cap:
            ringlet((s * .226, 2.86, .112), (s * .294, 2.66, .046),
                    s * .022, .018, 1.6, ph + .9, [.005, .014, .016, .014, .009, .002], 1.28, .50, flare=s * .022)
        ringlet((s * .238, 2.74, .052), (s * .292, 2.52, .012),
                s * .024, .020, 1.8, ph + 2.1, [.005, .013, .015, .013, .008, .002], 1.26, .50, flare=s * .020)

        # Long cascading spiral ringlets draping past the shoulders & collar down to mid-chest (y = 2.16..2.28).
        h = -.018 if right else .026
        # Front-collarbone cascading corkscrew curl.
        ringlet((s * .168, 2.84, .016), (s * .246, 2.24 + h, .158),
                s * .030, .026, 2.35, ph + .5,
                [.010, .024, .032, .034, .032, .028, .022, .014, .002], 1.16, .58, flare=s * .048)
        # Mid-shoulder cascading corkscrew curl (fullest outer silhouette).
        ringlet((s * .192, 2.82, -.042), (s * .296, 2.18 + h, .044),
                s * .034, .028, 2.55, ph + 1.8,
                [.012, .026, .034, .036, .034, .030, .022, .013, .002], 1.12, .58, flare=s * .054)
        # Rear-shoulder cascading corkscrew curl bridging front and back cleanly.
        ringlet((s * .186, 2.82, -.104), (s * .298, 2.16 + h, -.092),
                s * .032, .028, 2.45, ph + 3.0,
                [.012, .026, .034, .036, .034, .028, .020, .012, .002], 1.06, .58, flare=s * .046)
        # Fine sunlit corkscrew wisps peeling off the shoulder curls.
        ringlet((s * .206, 2.72, .054), (s * .266, 2.26 + h, .178),
                s * .024, .022, 2.4, ph + 1.2,
                [.004, .010, .014, .015, .013, .009, .005, .001], 1.32, .50, flare=s * .038)
        ringlet((s * .224, 2.66, -.036), (s * .322, 2.22 + h, -.024),
                s * .026, .022, 2.5, ph + 2.7,
                [.004, .010, .014, .014, .011, .007, .004, .001], 1.30, .50, flare=s * .034)

    # Full wavy back curtain of 9 staggered corkscrew ringlets cascading down the upper back (y = 2.02..2.18).
    for i in range(-4, 5):
        u = i / 4
        x0 = .090 * u
        x1 = .240 * u + .012 * sin(i * 1.3)
        y_end = 2.02 + .11 * u * u + .042 * sin(i * 1.9 + .4)
        z0 = -.160 if cap else -.090
        z1 = -.248 + .046 * u * u - .018 * cos(2 * i + .4)
        ringlet((x0, 2.86 if cap else 3.00, z0), (x1, y_end, z1),
                .028, .024, 2.3 + .15 * abs(u), i * .95 + .4,
                [.008, .024, .034, .038, .038, .034, .028, .020, .010, .001],
                1.04 + .12 * cos(i * 2.0 + .4), .56, flare=.018 * u)
        if i % 2:
            ringlet((x0 * 1.1, 2.78, z0 - .04), (x1 * 1.06, y_end - .02, z1 - .028),
                    .022, .020, 2.5, i * 1.4 + 1.3,
                    [.004, .011, .014, .014, .012, .009, .005, .001],
                    1.28 + .04 * sin(i), .50, flare=.016 * u)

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
