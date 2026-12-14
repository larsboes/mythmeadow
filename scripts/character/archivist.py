"""Mei's painted features and long silky layered half-up hairstyle, in the portrait rig's coordinates."""

from math import cos, exp, sin

import numpy as np

from detail import ramp, stroke
from portrait import LIDS, SHEET_MIDLINE
from surface import Part


def expression(x, y):
    """Paint Mei's arched brows, delicate lid crease, warm blush and fuller rose lips."""
    dx = x - SHEET_MIDLINE
    span = abs(dx)
    outer = (span - 18.0) / 10
    # Softly arched, refined espresso brows tapering cleanly toward the temples.
    brow = 71.2 - 1.05 * outer + 1.68 * outer**2 + .24 * np.sign(dx)
    weight = ramp(6.8, 12.2, span) * ramp(30.8, 23.2, span)
    brow_w = .64 + .34 * ramp(9.2, 15.5, span) * ramp(26.5, 19.5, span)
    ink = stroke(y - brow, brow_w) * weight * .84
    ink += .26 * stroke(y - 77.1 + .50 * outer - 1.50 * outer**2, .50) * weight
    # Soft natural nose tip contour rather than stark marks.
    ink += .16 * stroke(span - .8, 1.40) * stroke(y - 102.5, .86)
    blush = stroke(span - 18.4, 6.8) * stroke(y - 95.4, 3.9)
    smile = 114.0 - .021 * dx**2
    mouth = stroke(y - smile, .58) * ramp(11.2, 8.4, span) * (1 - .42 * stroke(dx, 5.2))
    # Fuller sculpted rose-petal lips with soft Cupid's bow and lower-lip gleam.
    upper_bow = 112.90 + .46 * stroke(dx, 2.2) + .018 * dx**2
    upper_lip = .56 * stroke(y - upper_bow, 1.02) * ramp(10.2, 5.8, span)
    lower_lip = .76 * stroke(y - smile - 1.50, 1.80) * stroke(dx, 7.2)
    rose = .26 * blush + upper_lip + lower_lip
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = 1 - ink[..., None] * [.74, .81, .85] - rose[..., None] * [.01, .34, .30] - mouth[..., None] * [.44, .64, .62]
    wash += stroke(dx, 3.6)[..., None] * stroke(y - 115.55, .70)[..., None] * [.24, .25, .23]
    return np.maximum(0, wash) * [188, 123, 86]


def irises(x, y):
    """Paint Mei's warm expressive dark-chestnut eyes with radial fibers, limbal depth and dual glints."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, y - 83.8
    radius = np.hypot(rx, ry)
    ring = ramp(5.05, 4.30, radius)
    # Rich warm dark-chestnut iris with luminous amber-honey crescent below the pupil.
    lower = ramp(82.4, 86.7, y)
    crescent = lower * ramp(4.35, 3.15, radius) * ramp(1.60, 2.45, radius)
    fibers = .94 + .06 * np.cos(15 * np.arctan2(ry, rx) + 1.1 * radius)
    iris = ([64, 40, 24] + lower[..., None] * [98, 66, 28] + crescent[..., None] * [44, 34, 16]) * fibers[..., None]
    rim = ramp(3.50, 4.35, radius) * ring
    pupil = ramp(2.42, 1.68, radius)
    iris *= (1 - .64 * rim[..., None]) * (1 - .80 * pupil[..., None])
    sclera = (1 - .10 * ramp(83.2, 80.5, y)[..., None]) * [254, 249, 242]
    paint = (1 - ring[..., None]) * sclera + ring[..., None] * iris
    glint = np.minimum(1., ramp(1.38, .76, np.hypot(rx + 1.72, y - 82.6))
                       + ramp(.86, .42, np.hypot(rx - 1.78, y - 85.8)))
    return paint + (255 - paint) * glint[..., None]


def locks(look):
    cap = Part("Centre part", "hair", panel="lock")
    fall = Part("Silk lengths", "hair", "tresses", panel="lock")
    ribbon = Part("Coral knot")
    pins = Part("Gold barrettes", binding="pins")
    hair = look.hair
    # A pleated skirt flares at the hip, so long back hair must fall over it, not into it.
    # Recipes without pleats keep the original line. The offset grows from the shoulder blades down.
    flare = .075 if look.pleat_count else 0.

    def draped(points, *args, **kwargs):
        lifted = [(x, y, z - flare*min(1., max(0., (2.12 - y)/.42))) for x, y, z in points]
        return fall.stroke(lifted, *args, **kwargs)

    def satin(t, a, pigment):
        gleam = exp(-((t - .32 - .032 * sin(3 * a)) / .108) ** 2)
        gleam2 = .48 * exp(-((t - .68 + .028 * cos(2 * a)) / .115) ** 2)
        streak = .052 * cos(5 * a + t * 4.5) + .032 * sin(9 * a - t * 3)
        return pigment * (1 + streak + (gleam + gleam2) * (.16 + .09 * cos(6 * a)))

    def roots(p, color, a, i):
        # Tuck the hairline smoothly into the forehead and slim the upper crown so it never looks bulbous.
        front = max(0, cos(a))
        if i < 7:
            lift, inset = ((.405, .037), (.296, .030), (.183, .021), (.105, .015),
                           (.054, .011), (.021, .009), (.004, .006))[i]
            p.y += front**2 * lift + .030 * front**6 * max(0., 1 - i / 5) * cos(8 * a + .4)
            p.z -= inset * front
            if 2 <= i <= 5:
                p.z += .018 * front * sin(a)**2
        flow = 11 * a + 4.0 * (3.15 - p.y) + .36 * sin(3 * a)
        ridge = .0032 * sin(flow)
        p.x += ridge * sin(a)
        p.z += ridge * cos(a)
        return p, color * (.94 + .052 * sin(flow) + .040 * sin(2 * flow) - .18 * front)

    # Sleeker, naturally arched inner crown cap (trimmed upper-side width vs old bulbous dome).
    cap.loft([(2.480, .092, .098, 0, -.077, .68), (2.604, .188, .192, 0, -.083, .79),
              (2.736, .240, .244, 0, -.062, .94), (2.841, .252, .262, 0, -.043, 1.02),
              (2.913, .248, .264, 0, -.039, 1.08), (2.974, .236, .256, 0, -.037, 1.14),
              (3.029, .214, .232, 0, -.036, 1.20), (3.076, .180, .200, 0, -.034, 1.22),
              (3.113, .138, .160, 0, -.031, 1.18), (3.139, .094, .112, 0, -.027, 1.12),
              (3.152, .048, .058, 0, -.024, 1.02), (3.158, .012, .014, 0, -.023, .94)], hair, 64, roots)

    for s in (-1, 1):
        # Layered silky temple sweeps fanning cleanly from the center part back to the half-up gather.
        lift = .006 if s > 0 else -.004
        for k, t in enumerate((0., .22, .48, .74, 1.)):
            end = 2.612 + .032 * t
            cap.stroke([(.012, 3.124 - .048 * t, .075 + .044 * t),
                        (s * (.114 - .058 * t), 3.092 - .058 * t + lift, .158 + .048 * t),
                        (s * (.212 - .074 * t), 3.016 - .086 * t + lift, .142 + .080 * t),
                        (s * (.254 - .046 * t), 2.914 - .086 * t + lift, .094 + .078 * t),
                        (s * (.258 - .016 * t), 2.834 - .084 * t + .012 * s, .012 + .064 * t),
                        (s * .244, 2.770 - .062 * t, -.124 + .018 * t),
                        (s * .174, 2.712 - .040 * t, -.234), (s * .078, end + .028, -.286),
                        (.008, end, -.300)],
                       [.008, .034, .042, .044, .042, .042, .038, .028, .008], hair * (1.04 + .12 * cos(k * 1.9 + .4 * s)),
                       depth=.50, sides=10, steps=4, brush=satin)
        cap.stroke([(s * .120, 3.008, .188), (s * .188, 2.922, .160), (s * .228, 2.816, .110),
                    (s * .234, 2.754, .036), (s * .204, 2.710, -.048)],
                   [.012, .042, .044, .034, .008], hair * .84, depth=.64, steps=4)
        # Crown back layering locks hugging the skull cleanly (no helmet dome).
        for k in range(4):
            cap.stroke([(s * .028, 3.146, .008), (s * (.146 - .030 * k), 3.094, -.128 - .024 * k),
                        (s * (.206 - .056 * k), 2.978, -.198 - .034 * k),
                        (s * (.190 - .052 * k), 2.840, -.242 - .028 * k),
                        (s * (.140 - .036 * k), 2.724, -.260 - .016 * k),
                        (s * .020, 2.628, -.302)],
                       [.005, .026, .038, .042, .030, .003], hair * (1.14 - .065 * k),
                       depth=.36, sides=8, steps=4, brush=satin)
        # Softly curved ear- and cheek-framing rooted wisps (hugging the cheek, zero floating wires).
        drop = .018 if s < 0 else 0.
        cap.stroke([(s * .148, 2.960, .178), (s * .206, 2.842, .134), (s * .198, 2.724, .112),
                    (s * .176, 2.642 - drop * .6, .102), (s * .154, 2.582 - drop, .096)],
                   [.010, .016, .014, .008, .001], hair * (.90 if s < 0 else .96), depth=.50, sides=7, steps=4, brush=satin)

    # Close the nape under the swept locks.
    cap.loft([(2.493, .080, .060, 0, -.186, .72), (2.563, .154, .100, 0, -.185, .76),
              (2.660, .208, .134, 0, -.174, .94), (2.800, .218, .124, 0, -.168, 1.06),
              (2.940, .190, .090, 0, -.146, .77)], hair, 36)

    # Softly parted, layered silky bangs curving gracefully from the center part over the brows.
    bangs = [
        ([(.012, 3.092, .152), (-.050, 3.044, .206), (-.120, 2.956, .228), (-.182, 2.864, .184),
          (-.208, 2.772, .124), (-.196, 2.684, .106)], [.011, .034, .034, .022, .012, .001], 1.14, .45),
        ([(.016, 3.088, .154), (.052, 3.048, .204), (.116, 2.970, .224), (.178, 2.892, .186),
          (.208, 2.800, .124), (.204, 2.720, .108)], [.011, .032, .032, .020, .011, .001], 1.16, .44),
        ([(.014, 3.104, .114), (-.002, 3.044, .190), (-.032, 2.986, .222), (-.050, 2.908, .236),
          (-.042, 2.834, .232), (-.028, 2.786, .227), (-.014, 2.762, .220)],
         [.006, .018, .014, .009, .0045, .002, .0008], .98, .46),
        ([(.012, 3.096, .132), (-.020, 3.030, .206), (-.060, 2.954, .233), (-.084, 2.880, .234),
          (-.076, 2.824, .228), (-.062, 2.794, .222)],
         [.005, .014, .012, .0075, .0038, .0008], 1.16, .46),
        ([(.018, 3.098, .126), (.042, 3.034, .202), (.066, 2.960, .232), (.070, 2.886, .234),
          (.058, 2.826, .229), (.044, 2.796, .223)],
         [.005, .014, .011, .0070, .0034, .0008], .96, .46),
        ([(.012, 3.070, .170), (-.056, 3.010, .220), (-.102, 2.942, .234), (-.136, 2.866, .214),
          (-.160, 2.800, .190), (-.172, 2.750, .172)],
         [.006, .015, .013, .0085, .0042, .0008], .92, .48),
        ([(.020, 3.072, .170), (.058, 3.014, .220), (.106, 2.952, .233), (.140, 2.884, .214),
          (.166, 2.820, .188), (.180, 2.770, .170)],
         [.005, .014, .012, .0075, .0038, .0008], 1.14, .48),
    ]
    for path, widths, shade, depth in bangs:
        cap.stroke(path, widths, hair * shade, depth=depth, sides=7, steps=4, brush=satin)

    # Layered cheek strands curving gently along the face (NO detached outer bracket wisps!).
    for s in (-1, 1):
        for k in range(3):
            t = k / 2
            asym = .014 if s < 0 else -.006
            cap.stroke([(.016, 3.094, .148), (s * (.084 + .014 * t), 3.012, .220),
                        (s * (.138 + .024 * t), 2.900 + asym - .015 * k, .216),
                        (s * (.194 + .020 * t), 2.802 + asym - .016 * k, .160),
                        (s * (.222 + .018 * t), 2.724 - .012 * k, .104),
                        (s * (.204 + .016 * t), 2.632 + asym * .7 + .024 * t, .098),
                        (s * (.168 + .018 * t), 2.576 + asym + .036 * t, .104)],
                       [.005, .022, .019, .015, .011, .006, .001], hair * (1.14 - .12 * k),
                       depth=.48, sides=7, steps=4, brush=satin)
    cap.fit_head(look.head_scale)

    # Two parallel gold hairpins seated flush on viewer-right (+x) temple hair.
    def pin_gleam(t, a, pigment):
        return pigment * (1.04 + .15 * cos(a - .4) + .06 * sin(t * 3.14159))

    for dy, dx, dz in ((0., 0., 0.), (.025, -.008, .006)):
        pins.stroke([(.256 + dx, 2.914 + dy, .174 + dz), (.276 + dx, 2.925 + dy, .156 + dz),
                     (.286 + dx, 2.935 + dy, .135 + dz), (.284 + dx, 2.945 + dy, .112 + dz),
                     (.274 + dx, 2.953 + dy, .091 + dz)],
                    [.0032, .0076, .0080, .0076, .0032], look.gold,
                    depth=.48, sides=6, steps=2, brush=pin_gleam)
    pins.fit_head(look.head_scale)

    # World-space silky front shoulder locks: rooted DEEP inside the fitted temple/crown (wx ~ 0.11..0.13, wy ~ 2.96,
    # wz ~ 0.03), curving softly beside the jaw/neck and draping gracefully over the collarbone (NO floating chin wires!).
    for s in (-1, 1):
        for k in range(5):
            t = k / 4
            sway = .008 * sin(k * 1.4 + s)
            fall.stroke([
                (s * (.114 + .012 * t), 2.952 - .008 * t, .028 + .012 * t),
                (s * (.134 + .012 * t), 2.848, .042 + .010 * t),
                (s * (.136 + .016 * t), 2.724, .064 + .012 * t),
                (s * (.132 + .018 * t), 2.600, .104 + .010 * t),
                (s * (.126 + .022 * t), 2.478, .156 + .006 * t),
                (s * (.134 + .024 * t) + sway, 2.368 + .014 * s, .174),
                (s * (.142 + .024 * t) + sway, 2.278 + .012 * s, .168),
                (s * (.132 + .028 * t), 2.212 + .028 * t + .010 * s, .158),
                (s * (.118 + .032 * t), 2.182 + .044 * t + .012 * s, .154),
            ], [.008, .014, .013, .012, .011, .010, .007, .0035, .0009],
                hair * (1.06 + .16 * sin(k * 1.9 + .5)), depth=.56, sides=8, steps=4, brush=satin)

    # Tapered inner back core, recessed behind the outer strands. It ends above the skirt waistband.
    fall.loft([(2.050, .112, .026, 0, -.224, .74), (2.160, .134, .034, 0, -.218, .88),
               (2.440, .148, .056, 0, -.196, .96), (2.660, .144, .068, 0, -.144, .92),
               (2.790, .132, .076, 0, -.132, .94), (2.883, .140, .076, 0, -.108, .82),
               (2.976, .092, .050, 0, -.086, .74)], hair, 36)

    # Longer, richer 19-strand layered silky back hair reaching hip level (y = 1.66..1.84) with graceful V-feathered tips.
    for j in range(-9, 10):
        x = j / 9
        edge = abs(x)
        tip = 1.665 + .175 * edge + .042 * cos(4.5 * j)
        draped([
            (.086 * x, 3.006, -.082),
            (.106 * x, 2.858, -.170 + .034 * edge),
            (.134 * x, 2.712, -.196),
            (.142 * x + .007 * sin(j), 2.518, -.226),
            (.154 * x + .011 * cos(2 * j), 2.300, -.236 - .014 * cos(j)),
            (.164 * x + .008 * sin(j * 1.3), 2.060, -.254 - .008 * sin(j)),
            (.158 * x + .013 * sin(j), tip + .105, -.270),
            (.136 * x + .016 * sin(j), tip + .036, -.260),
            (.112 * x + .018 * sin(j), tip, -.244),
        ], [.005, .027, .036, .040, .041, .036, .026, .012, .001], hair * (1.02 + .15 * sin(j * 3.7)),
            depth=.60, sides=10, steps=4,
            brush=lambda t, a, c, jj=j: c * (1 + .14 * cos(t * 17 + jj * .26) + .075 * sin(5 * a)))
        # Sunlit silky top-layer sheen ribbons on alternating back locks for rich layered depth.
        if j % 2 == 0:
            draped([
                (.078 * x, 2.940, -.126),
                (.112 * x, 2.740, -.208),
                (.140 * x + .008 * sin(j + 1), 2.480, -.244),
                (.156 * x + .012 * cos(2 * j), 2.180, -.264),
                (.148 * x + .016 * sin(j), tip + .075, -.280),
                (.124 * x + .014 * sin(j), tip + .018, -.262),
            ], [.004, .014, .018, .016, .010, .001], hair * 1.24, depth=.48, sides=6, steps=4, brush=satin)

    # Smooth side transition locks bridging the ears/nape into the long back cascade (clear of arm swing).
    for s in (-1, 1):
        for k in range(3):
            offset = s * (.134 + k * .010)
            draped([(offset * .74, 2.912, -.042), (offset * .88, 2.772, -.074), (offset, 2.584, -.138),
                         (offset, 2.448, -.182), (offset, 2.240, -.210), (offset * .96, 2.020, -.242),
                         (offset * .82, 1.820 + .045 * k, -.258)],
                        [.003, .019, .024, .022, .022, .018, .001], hair * (1.12 - .12 * k), depth=1.35, steps=4, brush=satin)
        draped([(s * .124, 2.860, -.112), (s * .136, 2.560, -.212),
                     (s * .162, 2.310, -.260), (s * .174, 2.070, -.288),
                     (s * .158, 1.880, -.282), (s * .120, 1.790, -.254)],
                    [.004, .010, .010, .008, .004, .001], hair * 1.24, depth=.64, steps=4, brush=satin)

    # Half-up coral ribbon bow seated snugly at the back gather (used on Mei's Seed Faire look).
    coral = look.coat * 1.16
    for s in (-1, 1):
        ribbon.stroke([(0, 2.811, -.201), (s * .046, 2.832, -.208), (s * .078, 2.826, -.202),
                       (s * .060, 2.800, -.212), (s * .034, 2.794, -.218), (0, 2.811, -.210)],
                      [.011, .024, .026, .022, .014, .011], coral, depth=.44, steps=4)
        ribbon.stroke([(0, 2.811, -.218), (s * .040, 2.821, -.226), (s * .072, 2.825, -.215)],
                      [.003, .004, .001], coral * .65, depth=.5)
        ribbon.stroke([(0, 2.815, -.213), (s * .028, 2.758, -.216), (s * .050, 2.676, -.230),
                       (s * .074, 2.592 + .024 * s, -.256)], [.017, .020, .018, .020], coral, depth=.28)
    ribbon.oval((0, 2.810, -.224), (.023, .021, .014), look.gold)
    return cap, fall, ribbon, pins
