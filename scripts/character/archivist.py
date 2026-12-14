"""Mei's painted features and long silky layered half-up hairstyle, in the portrait rig's coordinates."""

from math import cos, exp, sin

import numpy as np

from detail import ramp, stroke
from portrait import LIDS, SHEET_MIDLINE
from surface import Part


def expression(x, y):
    """Paint Mei's delicate arched brows, tiny storybook nose, airy blush and gentle curved smile matching her cards."""
    dx = x - SHEET_MIDLINE
    span = abs(dx)
    outer = (span - 17.5) / 10
    # Delicate, softly arched espresso brows.
    brow = 72.4 - .95 * outer + np.where(outer > 0, 1.45, .38) * outer**2 + .16 * np.sign(dx)
    weight = ramp(9.2, 13.8, span) * ramp(29.8, 22.4, span)
    brow_w = .56 + .28 * ramp(9.0, 15.0, span) * ramp(25.8, 19.0, span)
    ink = stroke(y - brow, brow_w) * weight * .88
    # Delicate upper eyelid fold.
    ink += .24 * stroke(y - 77.6 + .40 * outer - 1.25 * outer**2, .45) * weight
    # Clean, delicate storybook nose dot (subtle shadow + soft tip highlight, no heavy bridge stripe).
    ink += .30 * stroke(dx - .4, 1.45) * stroke(y - 102.6, .88)
    blush = stroke(span - 18.8, 7.0) * stroke(y - 96.2, 3.8)
    # Gentle, clean curved smile line with minimal lip shading (matching mei-turnaround).
    smile = 114.3 - .024 * dx**2
    mouth = stroke(y - smile, .60) * ramp(11.6, 8.2, span) * (1 - .28 * stroke(dx, 5.2))
    upper_bow = 113.3 + .32 * stroke(dx, 2.2) + .018 * dx**2
    upper_lip = .24 * stroke(y - upper_bow, .80) * ramp(9.6, 5.4, span)
    lower_lip = .34 * stroke(y - smile - 1.35, 1.45) * stroke(dx, 6.4)
    rose = .18 * blush + upper_lip + lower_lip
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = 1 - ink[..., None] * [.72, .80, .86] - rose[..., None] * [.02, .30, .28] - mouth[..., None] * [.48, .66, .64]
    wash += stroke(dx, 1.3)[..., None] * stroke(y - 101.2, 1.1)[..., None] * [.10, .09, .08]
    wash += stroke(dx, 3.2)[..., None] * stroke(y - 115.4, .65)[..., None] * [.16, .16, .14]
    return np.maximum(0, wash) * [188, 123, 86]


def irises(x, y):
    """Paint Mei's warm, rounded deep espresso-brown eyes with soft upper-lid shadow and crisp glint."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, y - 84.1
    radius = np.hypot(rx, ry)
    ring = ramp(4.95, 4.25, radius)
    # Deep warm espresso-brown iris with subtle honey-chestnut warmth below the pupil.
    lower = ramp(83.2, 87.0, y)
    crescent = lower * ramp(4.20, 3.10, radius) * ramp(1.60, 2.40, radius)
    fibers = .95 + .05 * np.cos(14 * np.arctan2(ry, rx) + 1.1 * radius)
    iris = ([44, 28, 20] + lower[..., None] * [78, 50, 24] + crescent[..., None] * [38, 28, 14]) * fibers[..., None]
    rim = ramp(3.45, 4.25, radius) * ring
    pupil = ramp(2.40, 1.65, radius)
    iris *= (1 - .68 * rim[..., None]) * (1 - .84 * pupil[..., None])
    lid_shadow = ramp(84.2, 80.5, y)
    sclera = (1 - .20 * lid_shadow[..., None]) * [252, 248, 242]
    iris *= 1 - .28 * lid_shadow[..., None]
    paint = (1 - ring[..., None]) * sclera + ring[..., None] * iris
    glint = np.minimum(1., ramp(1.32, .72, np.hypot(rx + 1.55, y - 82.6))
                       + ramp(.72, .35, np.hypot(rx - 1.60, y - 85.9)))
    return paint + (255 - paint) * glint[..., None]


def locks(look, *, front_ease=0.):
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
        streak = .044 * cos(5 * a + t * 4.5) + .028 * sin(9 * a - t * 3)
        return pigment * (1 + streak + (gleam + gleam2) * (.09 + .05 * cos(6 * a)))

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

    # Sleek, close-fitting inner crown cap hugging the head (no bulbous mushroom dome or crown hot spot).
    cap.loft([(2.480, .090, .096, 0, -.077, .68), (2.604, .180, .186, 0, -.083, .79),
              (2.736, .226, .234, 0, -.062, .92), (2.841, .234, .248, 0, -.043, .98),
              (2.913, .228, .248, 0, -.039, 1.02), (2.974, .216, .238, 0, -.037, 1.05),
              (3.029, .196, .216, 0, -.036, 1.07), (3.076, .164, .186, 0, -.034, 1.08),
              (3.113, .126, .148, 0, -.031, 1.06), (3.139, .086, .104, 0, -.027, 1.02),
              (3.152, .044, .054, 0, -.024, .98), (3.158, .012, .014, 0, -.023, .94)], hair, 64, roots)

    for s in (-1, 1):
        # Sleek silky temple sweeps hugging the head cleanly back to the half-up gather.
        lift = .005 if s > 0 else .002
        for k in range(8):
            t = k / 7
            end = 2.612 + .032 * t
            sweep = [(.026, 3.120 - .044 * t, .078 + .042 * t),
                     (s * (.104 - .052 * t), 3.084 - .054 * t + lift, .156 + .046 * t),
                     (s * (.194 - .066 * t), 3.008 - .082 * t + lift, .140 + .076 * t),
                     (s * (.234 - .040 * t), 2.908 - .084 * t + lift, .092 + .074 * t),
                     (s * (.238 - .014 * t), 2.828 - .082 * t + .010 * s, .012 + .062 * t),
                     (s * .226, 2.766 - .060 * t, -.122 + .018 * t),
                     (s * .164, 2.710 - .040 * t, -.230), (s * .074, end + .028, -.280),
                     (.008, end, -.294)]
            # Eight narrower sweeps with uneven tone read as strands, not one sculpted shell.
            cap.stroke(sweep, [.006, .024, .030, .032, .030, .030, .027, .021, .006],
                       hair * (1.00 + .10 * cos(k * 2.3 + .4 * s)), depth=.48, sides=10, steps=4, brush=satin)
            # Thin lines just above the surface: dark gaps between strands, and a lighter sheen on alternate strands.
            groove = [(x * 1.012, y + .002, -.06 + (z + .06) * 1.012) for x, y, z in sweep[1:-2]]
            cap.stroke(groove, [.0012, .0030, .0036, .0036, .0034, .0012], hair * (.62 if k % 2 else 1.32),
                       depth=.40, sides=5, steps=4)
        # A darker underlayer kept strictly inside the sleek sweeps above.
        cap.stroke([(s * .108, 2.998, .170), (s * .170, 2.912, .142), (s * .206, 2.810, .096),
                    (s * .212, 2.750, .028), (s * .188, 2.708, -.050)],
                   [.010, .036, .038, .030, .008], hair * .84, depth=.62, steps=4)
        # Crown back layering locks hugging the skull cleanly (no helmet dome).
        for k in range(4):
            cap.stroke([(s * .028, 3.146, .008), (s * (.146 - .030 * k), 3.094, -.128 - .024 * k),
                        (s * (.206 - .056 * k), 2.978, -.198 - .034 * k),
                        (s * (.190 - .052 * k), 2.840, -.242 - .028 * k),
                        (s * (.140 - .036 * k), 2.724, -.260 - .016 * k),
                        (s * .020, 2.628, -.302)],
                       [.005, .026, .038, .042, .030, .003], hair * (1.14 - .065 * k),
                       depth=.36, sides=8, steps=4, brush=satin)
            back = [(.026 * s, 3.150, .012), (s * (.150 - .030 * k), 3.098, -.130 - .024 * k),
                    (s * (.211 - .056 * k), 2.981, -.202 - .034 * k),
                    (s * (.195 - .052 * k), 2.842, -.246 - .028 * k)]
            cap.stroke(back, [.0012, .0034, .0036, .0012], hair * (.64 if k % 2 else 1.28), depth=.40, sides=5, steps=4)
        # Softly curved ear- and cheek-framing rooted wisps (hugging the cheek, zero floating wires).
        drop = .018 if s < 0 else 0.
        cap.stroke([(s * .148, 2.960, .178), (s * .206, 2.842, .134), (s * .198, 2.724, .112),
                    (s * .176, 2.642 - drop * .6, .102), (s * .154, 2.582 - drop, .096)],
                   [.010, .016, .014, .008, .001], hair * (.90 if s < 0 else .96), depth=.50, sides=7, steps=4, brush=satin)

    # Close the nape under the swept locks.
    cap.loft([(2.493, .080, .060, 0, -.186, .72), (2.563, .154, .100, 0, -.185, .76),
              (2.660, .208, .134, 0, -.174, .94), (2.800, .218, .124, 0, -.168, 1.06),
              (2.940, .190, .090, 0, -.146, .77)], hair, 36)

    # Asymmetric side-swept bangs parted slightly to viewer's right (+x), sweeping softly over the left brow (matching cards).
    bangs = [
        # Main long side-sweep across viewer's left forehead down to cheek.
        ([(.032, 3.080, .156), (-.024, 3.020, .222), (-.096, 2.926, .242), (-.162, 2.834, .196),
          (-.192, 2.748, .134), (-.180, 2.668, .114)], [.011, .034, .034, .022, .011, .001], 1.14, .44),
        # Shorter sweep framing viewer's right temple down toward the pins.
        ([(.036, 3.076, .158), (.072, 3.026, .218), (.128, 2.944, .234), (.176, 2.862, .192),
          (.196, 2.778, .132), (.188, 2.704, .114)], [.011, .030, .030, .019, .010, .001], 1.16, .44),
        # Soft wispy forehead locks grazing right above the brows (asymmetric, airy, natural).
        ([(.030, 3.064, .174), (-.006, 2.986, .236), (-.044, 2.904, .250), (-.076, 2.830, .242)],
         [.007, .020, .018, .002], 1.08, .46),
        ([(.034, 3.062, .174), (.022, 2.982, .238), (.002, 2.900, .252), (-.018, 2.834, .246)],
         [.006, .015, .013, .002], 1.14, .46),
        ([(.038, 3.066, .172), (.074, 2.996, .234), (.108, 2.922, .244), (.134, 2.852, .228)],
         [.006, .015, .013, .002], 1.10, .46),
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
        pins.stroke([(.236 + dx, 2.914 + dy, .168 + dz), (.254 + dx, 2.925 + dy, .150 + dz),
                     (.264 + dx, 2.935 + dy, .130 + dz), (.262 + dx, 2.945 + dy, .108 + dz),
                     (.252 + dx, 2.953 + dy, .088 + dz)],
                    [.0032, .0076, .0080, .0076, .0032], look.gold,
                    depth=.48, sides=6, steps=2, brush=pin_gleam)
    pins.fit_head(look.head_scale)

    # Soft neck-framing side locks tucking cleanly behind the neck into the back hair (clear of sleeve caps).
    for s in (-1, 1):
        for k in range(3):
            t = k / 2
            fall.stroke([
                (s * (.102 + .008 * t), 2.946 - .008 * t, .016 + .008 * t),
                (s * (.114 + .008 * t), 2.842, .014 + .006 * t),
                (s * (.112 + .008 * t), 2.732, -.024 + .004 * t),
                (s * (.106 + .010 * t), 2.630, -.084 - .004 * t),
                (s * (.114 + .010 * t), 2.520, -.136 - .008 * t),
                (s * (.122 + .010 * t), 2.380, -.176 - .010 * t),
            ], [.008, .014, .013, .011, .009, .002],
                hair * (1.04 + .12 * sin(k * 1.9 + .5)), depth=.56, sides=8, steps=4, brush=satin)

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
