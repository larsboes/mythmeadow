"""Kit's painted features, layered auburn spiral curls, plum field cap and bronze spectacles."""

from math import cos, exp, pi, sin, tau

import numpy as np

from detail import ramp, stroke
from garment_templates import hair_sheen, tapered_lock
from portrait import EYE_HEIGHT, LIDS, SHEET_MIDLINE, plane
from surface import Part, rgb

# Asymmetric freckle coordinates (dx from midline, sheet y, radius, weight) across nose and cheeks.
FRECKLES = (
    (-14.2, 94.8, 1.02, .62), (-11.0, 96.4, .94, .56), (-16.8, 97.2, .98, .54),
    (-8.4, 94.2, .88, .50), (-13.1, 98.9, .90, .48), (-5.2, 95.6, .86, .46),
    (-2.1, 95.0, .82, .44), (1.8, 95.7, .86, .46), (5.5, 94.6, .88, .50),
    (9.1, 96.1, .96, .56), (12.4, 94.5, 1.02, .60), (15.4, 96.8, .98, .58),
    (11.3, 98.6, .90, .48), (17.2, 95.3, .88, .46),
)

CAP_PIVOT_Y, CAP_PIVOT_Z, CAP_TILT = 2.832, -.018, .25
CAP_COS, CAP_SIN = cos(CAP_TILT), sin(CAP_TILT)


def expression(x, y):
    """Paint Kit's arched auburn brows, freckles, warm blush and fuller upturned lips."""
    dx = x - SHEET_MIDLINE
    span = np.abs(dx)
    outer = (span - 18.0) / 10
    # Gracefully arched auburn brows with defined inner head and tapered outer tail.
    # The inner head rises gently instead of hooking down toward the nose, which read as a frown.
    brow = 70.4 - 1.15 * outer + np.where(outer > 0, 1.75, .30) * outer**2 + .24 * np.sign(dx)
    weight = ramp(9.6, 14.4, span) * ramp(31.8, 23.8, span)
    brow_w = .68 + .38 * ramp(9.0, 15.5, span) * ramp(27.0, 19.5, span)
    brows = stroke(y - brow, brow_w) * weight * .88
    # Delicate upper eyelid crease and soft nose tip shadow (no harsh nostril dots).
    ink = .32 * stroke(y - 77.0 + .55 * outer - 1.55 * outer**2, .55) * weight
    ink += .18 * stroke(span - .8, 1.45) * stroke(y - 102.4, .88)
    freckles = np.zeros_like(dx, dtype=float)
    for fx, fy, radius, strength in FRECKLES:
        freckles += strength * stroke(np.hypot(dx - fx, y - fy), radius)
    freckles = np.minimum(1., freckles)
    blush = stroke(span - 18.8, 7.2) * stroke(y - 95.6, 4.1)
    smile = 114.1 - .022 * dx**2
    mouth = stroke(y - smile, .64) * ramp(11.8, 9.0, span) * (1 - .42 * stroke(dx, 5.4))
    # Fuller sculpted upper Cupid's bow and lower lip wash.
    upper_bow = 112.95 + .48 * stroke(dx, 2.2) + .018 * dx**2
    upper_lip = .58 * stroke(y - upper_bow, 1.05) * ramp(10.6, 6.2, span)
    lower_lip = .78 * stroke(y - smile - 1.55, 1.85) * stroke(dx, 7.4)
    rose = .36 * blush + upper_lip + lower_lip
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = (1 - brows[..., None] * [.56, .80, .88] - ink[..., None] * [.78, .82, .80]
            - freckles[..., None] * [.20, .42, .56] - rose[..., None] * [.01, .34, .31]
            - mouth[..., None] * [.48, .68, .66])
    # Warm lower-lip highlight catch.
    wash += stroke(dx, 3.8)[..., None] * stroke(y - 115.65, .72)[..., None] * [.26, .26, .24]
    return np.maximum(0, wash) * [188, 123, 86]


def irises(x, y):
    """Paint Kit's bright, expressive steel-blue eyes with radial fibers, limbal depth and dual glints."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, y - 83.8
    radius = np.hypot(rx, ry)
    ring = ramp(5.18, 4.35, radius)
    lower = ramp(82.6, 86.8, y)
    crescent = lower * ramp(4.45, 3.30, radius) * ramp(1.65, 2.50, radius)
    fibers = .94 + .06 * np.cos(16 * np.arctan2(ry, rx) + 1.2 * radius)
    # Keep the amber ring normalized to portrait.py's hazel base so look.iris dyes cleanly to luminous blue.
    iris = ([44, 35, 26] + lower[..., None] * [142, 96, 47] + crescent[..., None] * [34, 24, 10]) * fibers[..., None]
    limbal = ramp(3.65, 4.50, radius) * ring
    pupil = ramp(2.45, 1.75, radius)
    iris = iris * (1 - .62 * limbal[..., None]) * (1 - .78 * pupil[..., None])
    sclera = (1 - .09 * ramp(83.2, 80.5, y)[..., None]) * [255, 249, 242]
    paint = (1 - ring[..., None]) * sclera + ring[..., None] * iris
    glint = np.minimum(1., ramp(1.42, .85, np.hypot(rx + 1.75, y - 82.8))
                       + ramp(.88, .44, np.hypot(rx - 1.85, y - 85.8)))
    return paint + (255 - paint) * glint[..., None]


def _tilt(x, y, z):
    dy, dz = y - CAP_PIVOT_Y, z - CAP_PIVOT_Z
    return (x, CAP_PIVOT_Y + dy * CAP_COS + dz * CAP_SIN,
            CAP_PIVOT_Z - dy * CAP_SIN + dz * CAP_COS)


# Organic curl proportions: fuller, softer S-waves and loose curls instead of tight mechanical springs.
RINGLET_SPREAD, RINGLET_TURNS, RINGLET_STRAND = 1.08, 1.02, 1.05


def _hair(look, *, cap=True, bob=False):
    """Build Kit's head-fitted layered curly crown and world-space cascading 3D copper curls (or chin-length bob)."""
    hair = Part("Auburn curls", "hair", panel="lock")
    auburn = look.hair

    def curl(points, widths, value=1., *, depth=.56, sides=None, steps=None, phase=0.):
        tapered_lock(hair, points, widths, auburn * value, depth=depth, sides=sides, steps=steps,
                     brush=hair_sheen(phase=phase, wave_amp=.14, wave_freq=12., wave_offset=2.0,
                                      ripple=.38, sheen_amp=.08, sheen_freq=5., sheen_phase=.5))

    def helix(start, end, rx, rz, turns, phase, w_peak, light=1.10, *,
              depth=.56, flare_x=0., flare_z=0., n=15, sides=8, steps=2, w_root=.012):
        """Soft organic 3D curl ribbon rooted cleanly at start with varied wave swell and tapered tip."""
        x0, y0, z0 = start
        x1, y1, z1 = end
        rx, rz, turns, w_peak = rx * RINGLET_SPREAD, rz * RINGLET_SPREAD, turns * RINGLET_TURNS, w_peak * RINGLET_STRAND
        n = max(n, round(turns * 9))
        pts, widths = [], []
        for k in range(n):
            t = k / (n - 1)
            # Zero radial offset at t=0 so the root sits strictly inside the skull/crown mass.
            swell = 1. + .22 * sin(t * pi * 2.4 + phase)
            env = sin(min(1., t * 1.35) * pi * .5) * (1. - .18 * t**3) * swell
            ang = t * tau * turns + phase + .28 * sin(t * pi * 2. + phase)
            arch = sin(t * pi)
            bx = x0 + (x1 - x0) * t + flare_x * arch
            by = y0 + (y1 - y0) * t
            bz = z0 + (z1 - z0) * t + flare_z * arch
            pts.append((bx + rx * env * sin(ang), by, bz + rz * env * cos(ang)))
            # Smooth taper: tucked root -> plush curled body -> crisp pointed curl tip.
            if k == 0:
                widths.append(w_root)
            elif k == n - 1:
                widths.append(.0018)
            elif cap:
                belly = sin((t ** .68) * pi) ** .72
                tip = 1. if t < .62 else max(0., (1. - t) / .38) ** 1.25
                widths.append(max(.0024, w_peak * (.30 * tip + .70 * belly * (.25 + .75 * tip))))
            else:
                belly = sin((t ** .68) * pi) ** .72
                widths.append(max(.0045, w_peak * (.30 + .70 * belly)))
        curl(pts, widths, light, depth=depth, sides=sides, steps=steps, phase=phase)

    def scalp(p, color, a, i):
        front = max(0., cos(a))
        if cap:
            if i < 5:
                p.y += front**2 * (.24, .18, .11, .04, .01)[i]
                p.z -= front * (.040, .032, .024, .015, .008)[i]
            # Taper and tuck the nape inward so no blunt horizontal edge can ever peek out.
            if p.z < 0 and i < 3:
                p.z *= .84
                p.x *= .88
            return p, color * (.84 + .05 * sin(12 * a + 5. * (3.05 - p.y)) - .16 * front)
        hairline = front**2
        p.y += hairline * (.40, .28, .14, .05, 0, 0, 0, 0)[i]
        p.z -= .024 * hairline
        if p.z < 0:
            p.z *= .78
            p.x *= .88
            p.y += .05 * max(0., (2.78 - p.y) / .26)
        return p, color * (.84 + .055 * cos(14 * a + p.y * 7) - .26 * hairline)

    # --- PART 1: HEAD-SPACE CROWN, PARTING, BANGS AND TEMPLE LAYERS (fitted with head_scale) ---
    if cap:
        hair.loft([
            (2.50, .062, .052, 0, -.092, .60), (2.58, .158, .134, 0, -.076, .74),
            (2.68, .214, .182, 0, -.052, .86), (2.79, .232, .204, 0, -.032, .94),
            (2.88, .228, .210, 0, -.024, 1.00), (2.97, .200, .196, 0, -.022, 1.02),
            (3.04, .142, .146, 0, -.022, .98), (3.08, .056, .064, 0, -.022, .90),
        ], auburn, 36, scalp)
        # Recessed dark-auburn under-cap backing closing the gaps between curl roots behind the ears,
        # tucked high and narrow so no horizontal edge ever peeks out at the nape in profile.
        hair.loft([
            (2.64, .022, .018, 0, -.074, .54),
            (2.72, .112, .084, 0, -.086, .66),
            (2.80, .178, .134, 0, -.092, .74),
            (2.86, .196, .148, 0, -.090, .76),
            (2.92, .184, .144, 0, -.084, .72),
        ], auburn * .78, 32)
        # Lush wavy bangs emerging cleanly from underneath the tilted cap visor (zero poke-through).
        for path, widths, light, ph in (
            ([(.040, 2.906, .162), (-.018, 2.894, .216), (-.088, 2.854, .232),
              (-.156, 2.812, .210), (-.208, 2.768, .164)], [.010, .030, .036, .026, .004], 1.14, .2),
            ([(.030, 2.904, .168), (-.008, 2.884, .222), (-.048, 2.840, .236),
              (-.094, 2.804, .226)], [.008, .024, .025, .003], 1.06, .9),
            ([(.020, 2.902, .172), (.012, 2.874, .226), (-.010, 2.828, .236),
              (-.032, 2.798, .228)], [.007, .019, .017, .002], 1.18, 1.5),
            ([(.038, 2.906, .166), (.080, 2.890, .218), (.130, 2.848, .220),
              (.182, 2.808, .192), (.222, 2.764, .152)], [.010, .030, .034, .024, .004], 1.12, 2.1),
            ([(.044, 2.902, .170), (.056, 2.874, .224), (.044, 2.830, .235),
              (.024, 2.800, .228)], [.006, .017, .015, .002], 1.22, 2.8),
        ):
            curl(path, widths, light, depth=.54, phase=ph)
    else:
        # Recessed inner skull base — completely covered by layered crown curls so no helmet shell shows.
        hair.loft([
            (2.50, .068, .062, 0, -.088, .62), (2.60, .196, .196, 0, -.072, .74),
            (2.75, .250, .234, 0, -.054, .84), (2.89, .260, .246, 0, -.040, .94),
            (2.99, .240, .236, .006, -.032, 1.04), (3.080, .188, .194, .010, -.026, 1.08),
            (3.132, .104, .116, .014, -.026, 1.00), (3.144, .026, .032, .014, -.026, .92),
        ], auburn, 36, scalp)

        # Smooth, plush layered crown waves fanning out from the off-center part (hx = +0.044) hugging the skull.
        crown_sweeps = (
            ([(.044, 2.982, .148), (.008, 3.046, .178), (-.076, 3.068, .182), (-.168, 3.012, .184),
              (-.238, 2.912, .154), (-.270, 2.806, .100), (-.258, 2.702, .068), (-.224, 2.616, .082)],
             [.014, .038, .052, .060, .056, .046, .032, .008], 1.14, .3),
            ([(.042, 3.020, .098), (-.020, 3.082, .118), (-.116, 3.078, .128), (-.208, 3.012, .120),
              (-.266, 2.900, .062), (-.282, 2.782, -.010), (-.258, 2.668, -.070)],
             [.018, .044, .058, .064, .062, .050, .016], 1.18, .9),
            ([(.046, 2.978, .152), (.106, 3.040, .180), (.180, 2.996, .178), (.238, 2.894, .146),
              (.270, 2.790, .096), (.260, 2.688, .066), (.226, 2.608, .080)],
             [.014, .040, .054, .056, .046, .032, .008], 1.12, 1.4),
            ([(.044, 3.046, .102), (.124, 3.076, .118), (.208, 3.018, .122), (.264, 2.912, .072),
              (.280, 2.796, .002), (.258, 2.682, -.066)],
             [.018, .044, .058, .060, .050, .016], 1.16, 2.0),
        )
        for pts, widths, light, ph in crown_sweeps:
            curl(pts, widths, light, depth=.56, phase=ph)

        # A soft side-swept fringe from the off-center part: two layers fall to her right temple and a short
        # one to her left, so the forehead reads as one smooth sweep and never as separate locks.
        for path, widths, light, ph in (
            ([(.044, 2.992, .150), (-.012, 3.002, .204), (-.084, 2.962, .228), (-.152, 2.902, .224),
              (-.212, 2.842, .192), (-.248, 2.780, .150)], [.012, .036, .044, .040, .028, .006], 1.06, 3.4),
            ([(.048, 2.968, .160), (.010, 2.972, .220), (-.050, 2.922, .240), (-.112, 2.868, .236),
              (-.170, 2.818, .210), (-.214, 2.770, .168)], [.010, .030, .036, .032, .022, .004], 1.14, .4),
            ([(.050, 2.964, .166), (.022, 2.946, .226), (-.022, 2.896, .244), (-.078, 2.850, .240),
              (-.134, 2.812, .224), (-.176, 2.786, .200)], [.008, .024, .028, .024, .014, .003], 1.20, 1.2),
            ([(.054, 2.966, .164), (.100, 2.952, .222), (.148, 2.900, .226), (.192, 2.842, .198),
              (.218, 2.790, .160)], [.009, .025, .028, .018, .003], 1.10, 2.6),
        ):
            curl(path, widths, light, depth=.52, phase=ph)

        # Layered crown-to-back waves wrapping cleanly over the entire top & back skull (zero valley, zero helmet).
        for j in range(-4, 5):
            u = j / 4.
            x_top = .036 * (1. - abs(u)) + .080 * u
            curl([
                (x_top, 3.096 - .028 * u * u, .062 - .04 * abs(u)),
                (u * .185, 3.076 - .036 * u * u, -.075 + .03 * u * u),
                (u * .248, 2.964 - .020 * u * u, -.198 + .08 * u * u),
                (u * .252, 2.828, -.244 + .11 * u * u),
                (u * .216, 2.692, -.238 + .10 * u * u),
                (u * .152, 2.586, -.206 + .08 * u * u),
            ], [.016, .048, .060, .062, .050, .018], 1.02 + .13 * cos(j * 1.9 + .3), depth=.56, phase=j * .75)

        # Smooth half-up twisted side bands hugging the temples into the back brass barrettes.
        for s in (-1, 1):
            curl([
                (s * .140, 2.948, .138), (s * .224, 2.888, .072), (s * .252, 2.832, -.036),
                (s * .228, 2.788, -.154), (s * .142, 2.762, -.230), (s * .030, 2.756, -.254),
            ], [.010, .028, .034, .034, .030, .020], 1.16, depth=.52, phase=.6 if s > 0 else 2.2)

    # Fit ONLY the crown & skull layers to head_scale so the cascading spirals below stay full-scale!
    hair.fit_head(look.head_scale)

    # --- PART 2: WORLD-SPACE CASCADING LAYERED 3D SPIRAL RINGLETS ---
    # Every start point is rooted deep inside the fitted head mass (wx in [-0.14, 0.14], wy in [2.82, 2.98], wz inside skull).
    if cap:
        # Field Survey (with burgundy cap): rich, voluminous, bouncy defined copper spirals emerging seamlessly
        # from under the cap band, covering behind the ear & nape cleanly, and cascading over the upper back (y = 2.24..2.46).
        for s in (-1, 1):
            ph = .6 if s > 0 else -.5
            # Cheek- and jaw-framing bouncy curls tucked right out from under the cap temple rim.
            helix((s * .106, 2.958, .072), (s * .168, 2.660, .076),
                  s * .018, .016, 1.90, ph + .2, .025, 1.16, flare_x=s * .022, flare_z=.016, n=14)
            helix((s * .120, 2.948, .032), (s * .216, 2.556, .082),
                  s * .022, .018, 2.20, ph + 1.5, .028, 1.12, flare_x=s * .040, flare_z=.024, n=15)
            # Behind-ear & nape-bridging spirals (draping outside the shoulder cap so tips never clip the sleeve).
            helix((s * .126, 2.942, -.016), (s * .238, 2.430, -.026),
                  s * .024, .020, 2.55, ph + 2.8, .031, 1.06, flare_x=s * .046, n=17)
            helix((s * .122, 2.936, -.058), (s * .196, 2.356, -.068),
                  s * .024, .022, 2.75, ph + 3.9, .032, .94, flare_x=s * .026, flare_z=-.016, n=17)
            # Collarbone & shoulder-length spirals draping gracefully forward and over the waistcoat shoulders.
            helix((s * .112, 2.946, -.018), (s * .176, 2.388, .168),
                  s * .022, .020, 2.70, ph + .9, .029, 1.18, flare_x=s * .034, flare_z=.046, n=18)
            helix((s * .120, 2.938, -.062), (s * .212, 2.334, .034),
                  s * .025, .022, 2.85, ph + 2.2, .031, 1.10, flare_x=s * .038, n=18)
            helix((s * .116, 2.928, -.104), (s * .202, 2.298, -.096),
                  s * .024, .022, 2.85, ph + 3.4, .031, 1.02, flare_x=s * .032, flare_z=-.020, n=18)
            # Fine sunlit copper spiral tendrils nested cleanly inside the cheek/shoulder clusters.
            helix((s * .116, 2.948, .052), (s * .186, 2.446, .176),
                  s * .018, .016, 2.60, ph + 1.9, .014, 1.32, depth=.50, flare_x=s * .030, flare_z=.044, n=16, sides=6)

        # Full layered back cascade of copper spirals completely covering the nape down to mid-upper back (y=2.24..2.40).
        for i in range(-4, 5):
            u = i / 4.
            x0 = .088 * u
            x1 = .178 * u + .010 * sin(i * 1.4)
            y_end = 2.24 + .12 * u * u + .035 * sin(i * 2.1 + .4)
            z1 = -.214 + .036 * u * u - .014 * cos(2 * i)
            # Inner darker volume spiral (prevents see-through gaps at the nape).
            helix((x0 * .88, 2.928, -.104), (x1 * .92, y_end + .035, z1 + .028),
                  .020 * (1 if i % 2 else -1), .018, 2.60, i * 1.1, .032,
                  .88 + .08 * cos(i * 1.5), flare_z=-.018, n=16)
            # Outer defined copper corkscrew spiral.
            helix((x0, 2.936, -.124), (x1, y_end, z1),
                  .025 * (-1 if i % 2 else 1), .022, 2.85 + .15 * abs(u), i * 1.3 + .6, .030,
                  1.06 + .14 * cos(i * 2.0 + .5), flare_x=.014 * u, flare_z=-.022, n=18)
            if i % 2:
                helix((x0 * 1.05, 2.930, -.128), (x1 * 1.04, y_end - .015, z1 - .016),
                      .020, .018, 3.0, i * 1.6 + 1.4, .014, 1.32 + .04 * sin(i),
                      depth=.50, flare_z=-.024, n=16, sides=6)
    elif bob:
        # Archive Evening: bouncy chin-length curly auburn bob framing the cheeks, jaw and nape (kit-personal-turnaround).
        for s in (-1, 1):
            ph = .5 if s > 0 else -.6
            # Cheek- and jaw-hugging bouncy bob curls flipping gently at the chin.
            helix((s * .108, 2.968, .072), (s * .156, 2.662, .084),
                  s * .018, .016, 1.45, ph + .2, .026, 1.18, flare_x=s * .026, flare_z=.018, n=14)
            helix((s * .124, 2.952, .030), (s * .178, 2.632, .042),
                  s * .022, .019, 1.65, ph + 1.4, .030, 1.12, flare_x=s * .034, flare_z=.012, n=15)
            helix((s * .128, 2.942, -.020), (s * .176, 2.616, -.024),
                  s * .024, .020, 1.75, ph + 2.6, .032, 1.04, flare_x=s * .036, n=15)
            helix((s * .122, 2.934, -.068), (s * .164, 2.618, -.086),
                  s * .024, .022, 1.80, ph + 3.8, .032, .94, flare_x=s * .030, flare_z=-.018, n=15)
            # Fine sunlit curl flips framing the jaw.
            helix((s * .114, 2.950, .054), (s * .170, 2.648, .092),
                  s * .018, .015, 1.55, ph + 2.1, .014, 1.32, depth=.50, flare_x=s * .032, flare_z=.020, n=14, sides=6)

        # Full rounded back-of-head bob curls ending cleanly at the nape (y = 2.61..2.67).
        for i in range(-4, 5):
            u = i / 4.
            x0 = .090 * u
            x1 = .152 * u + .010 * sin(i * 1.4)
            y_end = 2.615 + .035 * u * u + .018 * sin(i * 2.1 + .4)
            z1 = -.188 + .034 * u * u - .012 * cos(2 * i)
            helix((x0 * .85, 2.922, -.104), (x1 * .92, y_end + .022, z1 + .024),
                  .020 * (1 if i % 2 else -1), .018, 1.65, i * 1.1, .032,
                  .88 + .08 * cos(i * 1.5), flare_z=-.018, n=14)
            helix((x0, 2.938, -.124), (x1, y_end, z1),
                  .025 * (-1 if i % 2 else 1), .022, 1.85 + .10 * abs(u), i * 1.3 + .5, .030,
                  1.08 + .14 * cos(i * 2.0 + .4), flare_x=.014 * u, flare_z=-.026, n=16)
            if i % 2:
                helix((x0 * 1.05, 2.930, -.130), (x1 * 1.04, y_end - .010, z1 - .016),
                      .020, .018, 1.95, i * 1.55 + 1.3, .014, 1.32 + .04 * sin(i),
                      depth=.50, flare_x=.012 * u, flare_z=-.024, n=14, sides=6)
    else:
        # Chic (bare head, half-up with barrettes): LONG, lush, voluminous waterfall of defined copper spiral
        # ringlets cascading past her shoulders down to her waist belt (y = 1.94..2.22), matching kit-autumn-turnaround.
        for s in (-1, 1):
            ph = .7 if s > 0 else -.4
            h = -.020 if s > 0 else .024
            # Bouncy temple & cheek-framing corkscrew curls hugging the face gracefully.
            helix((s * .108, 2.968, .076), (s * .174, 2.648, .084),
                  s * .018, .016, 2.00, ph + .3, .025, 1.18, flare_x=s * .022, flare_z=.016, n=14)
            helix((s * .124, 2.952, .032), (s * .194, 2.418 + h, .062),
                  s * .022, .019, 2.65, ph + 1.6, .029, 1.12, flare_x=s * .028, flare_z=.012, n=17)
            # Behind-ear & side-nape bridging spirals (solid lush curl curtain down behind the ear — zero bare neck gap).
            helix((s * .128, 2.944, -.020), (s * .208, 2.260 + h, -.022),
                  s * .025, .021, 3.10, ph + 2.9, .032, 1.04, flare_x=s * .034, n=19)
            helix((s * .122, 2.934, -.068), (s * .206, 2.186 + h, -.082),
                  s * .026, .022, 3.25, ph + 4.1, .033, .92, flare_x=s * .032, flare_z=-.018, n=19)

            # Long front-shoulder & collarbone cascading corkscrew ringlets draping cleanly over the camel lapels.
            helix((s * .112, 2.944, -.016), (s * .176, 2.240 + h, .218),
                  s * .024, .022, 3.25, ph + .6, .030, 1.18, flare_x=s * .044, flare_z=.082, n=20)
            helix((s * .124, 2.936, -.056), (s * .218, 2.176 + h, .068),
                  s * .028, .024, 3.45, ph + 1.9, .032, 1.12, flare_x=s * .048, flare_z=.016, n=20)
            helix((s * .122, 2.926, -.102), (s * .224, 2.120 + h, -.088),
                  s * .028, .024, 3.55, ph + 3.1, .032, 1.04, flare_x=s * .042, flare_z=-.022, n=20)
            # Fine sunlit copper highlight spirals nested in the shoulder waterfall.
            helix((s * .116, 2.940, .012), (s * .192, 2.274 + h, .228),
                  s * .020, .018, 3.15, ph + 1.4, .014, 1.34, depth=.50, flare_x=s * .038, flare_z=.078, n=18, sides=6)
            helix((s * .126, 2.928, -.080), (s * .234, 2.170 + h, -.042),
                  s * .022, .020, 3.35, ph + 2.6, .014, 1.32, depth=.50, flare_x=s * .040, n=18, sides=6)

        # Full 3-layer cascading back waterfall of defined copper ringlets reaching the trench waist (y = 1.94..2.14).
        for i in range(-4, 5):
            u = i / 4.
            x0 = .094 * u
            x1 = .208 * u + .012 * sin(i * 1.3)
            y_end = 1.94 + .14 * u * u + .046 * sin(i * 1.9 + .4)
            z1 = -.244 + .044 * u * u - .018 * cos(2 * i + .4)
            # Inner deep-auburn volume spiral layer (solid lush mass from crown to waist, zero gaps).
            helix((x0 * .82, 2.918, -.104), (x1 * .90, y_end + .055, z1 + .034),
                  .022 * (1 if i % 2 else -1), .020, 3.25, i * 1.05, .033,
                  .86 + .08 * cos(i * 1.6), flare_z=-.022, n=18)
            # Outer showcase defined corkscrew ringlets with rich bounce & varied phase.
            helix((x0, 2.942, -.128), (x1, y_end, z1),
                  .028 * (-1 if i % 2 else 1), .024, 3.65 + .20 * abs(u), i * 1.25 + .5, .031,
                  1.08 + .14 * cos(i * 2.0 + .4), flare_x=.018 * u, flare_z=-.028, n=22)
            if i % 2:
                helix((x0 * 1.06, 2.930, -.134), (x1 * 1.05, y_end - .022, z1 - .022),
                      .022, .020, 3.85, i * 1.55 + 1.3, .015, 1.34 + .04 * sin(i),
                      depth=.50, flare_x=.016 * u, flare_z=-.030, n=20, sides=6)

        # Two tiny brass half-up barrettes pinned where the twisted side bands meet in back (kit-autumn-turnaround).
        for s in (-1, 1):
            hair.oval((s * .050, 2.902, -.160), (.017, .010, .008), look.gold, sides=10, steps=5)
            hair.oval((s * .050, 2.902, -.166), (.008, .005, .004), look.gold * 1.26, sides=8, steps=4)

    return hair


def _cap(look):
    cap = Part("Plum field cap", "coat")
    trim = Part("Cap trim")
    plum, piping = look.coat, look.coat * .62

    # 8-panel puffed crown sections seated snugly over Kit's temples and nape (zero bare skin gap).
    crown = [
        (2.826, .242, .252, 0, -.006, .74), (2.860, .252, .262, 0, -.007, .92),
        (2.908, .282, .286, 0, -.011, 1.00), (2.962, .298, .296, 0, -.015, 1.06),
        (3.020, .294, .290, 0, -.017, 1.10), (3.076, .268, .264, 0, -.017, 1.12),
        (3.124, .220, .218, 0, -.016, 1.14), (3.164, .158, .156, 0, -.016, 1.12),
        (3.192, .090, .090, 0, -.016, 1.08), (3.206, .025, .025, 0, -.016, 1.00),
    ]

    def panel_puff(p, color, a, i):
        fullness = sin(i / (len(crown) - 1) * pi)
        lobe = abs(cos(4 * a)) ** .75
        puff = .014 * fullness * (lobe - .28)
        return _tilt(p.x + puff * sin(a), p.y + .006 * fullness * lobe, p.z + puff * cos(a)), color * (.90 + .12 * lobe)

    cap.loft(crown, plum, 48, panel_puff, panel="canvas")
    cap.loft([
        (2.812, .238, .248, 0, -.006, .68), (2.820, .246, .256, 0, -.006, .94),
        (2.852, .248, .258, 0, -.006, 1.02), (2.864, .244, .254, 0, -.006, .86),
    ], plum * .94, 48, lambda p, c, a, i: (_tilt(p.x, p.y, p.z), c), panel="canvas")

    # Short curved front visor built as a closed thin shell in the cap's tilted frame.
    visor_rows, visor_levels = [], []
    for i in range(25):
        u = i / 24
        a = -1.06 + 2.12 * u
        reach = .136 * max(0., cos(a * 1.44)) ** 1.18
        drop = -.044 * (reach / .136) - .014 * (1 - cos(a))
        rx, rz = .244 * sin(a), -.006 + .252 * cos(a)
        profile = (
            (.0, .012, .94), (.48, .005 + drop * .38, 1.06), (.92, .001 + drop * .92, 1.08),
            (1., -.004 + drop, .96), (.92, -.011 + drop * .94, .74),
            (.48, -.010 + drop * .40, .68), (.0, -.006, .62), (.0, .003, .78),
        )
        visor_rows.append([(_tilt(rx + f * reach * sin(a) * .92, 2.834 + dy, rz + f * reach * cos(a)),
                            plum * (.92 * light)) for f, dy, light in profile])
        visor_levels.append(u)
    cap.rings(visor_rows, "canvas", visor_levels)
    cap.oval(_tilt(0, 3.210, -.016), (.024, .013, .024), plum * .88, sides=14, steps=6)

    # Fixed trim: 8 radial panel seams, band piping and visor binding.
    for k in range(8):
        a = (k + .5) * tau / 8
        seam = [_tilt(w * sin(a), y, zc + d * cos(a)) for y, w, d, _, zc, _ in crown[1:]]
        trim.stroke(seam, .0032, piping, depth=1., sides=5, steps=2)
    trim.stroke([_tilt(.248 * sin(tau * i / 32), 2.858, -.006 + .258 * cos(tau * i / 32))
                 for i in range(33)], .0034, piping, depth=1., sides=5, steps=1)
    visor_edge = []
    for i in range(19):
        a = -1.04 + 2.08 * i / 18
        reach = .136 * max(0., cos(a * 1.44)) ** 1.18
        drop = -.044 * (reach / .136) - .014 * (1 - cos(a))
        visor_edge.append(_tilt((.244 + reach * .92) * sin(a), 2.830 + drop, -.006 + (.252 + reach) * cos(a)))
    trim.stroke(visor_edge, .0038, piping, depth=1., sides=5, steps=1)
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
    """Build Kit's layered auburn spirals, plum field cap, fixed trims and bronze spectacles."""
    hair = _hair(look, cap=True)
    headgear = (*_cap(look), _glasses(look))
    for part in headgear:
        part.fit_head(look.head_scale)
    return (hair, *headgear)


def evening_hair(look):
    """Build Kit's Archive Evening chin-length curly auburn bob, bronze spectacles and twin gold temple pins."""
    hair = _hair(look, cap=False, bob=True)
    glasses = _glasses(look)
    glasses.fit_head(look.head_scale)
    pins = Part("Gold barrettes", binding="pins")
    # Two parallel gold hairpins seated flush on her right temple (-x, viewer's left, matching kit-personal-turnaround).
    for dy, dx, dz in ((0., 0., 0.), (.026, .008, .005)):
        pins.stroke([(-.244 + dx, 2.922 + dy, .162 + dz), (-.266 + dx, 2.934 + dy, .142 + dz),
                     (-.278 + dx, 2.944 + dy, .118 + dz), (-.278 + dx, 2.952 + dy, .094 + dz),
                     (-.268 + dx, 2.958 + dy, .072 + dz)],
                    [.0032, .0076, .0080, .0076, .0032], look.gold,
                    depth=.48, sides=6, steps=2)
    pins.fit_head(look.head_scale)
    return (hair, glasses), [(pins,)]
