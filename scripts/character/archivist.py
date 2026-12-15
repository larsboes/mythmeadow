"""Mei's painted features and long silky layered half-up hairstyle, in the portrait rig's coordinates."""

from math import cos, exp, sin

import numpy as np
from detail import ramp, stroke
from portrait import LIDS, SHEET_MIDLINE
from surface import Part


def expression(x, y):
    """Paint the brow arch, cheek color and rose lip wash on the shared face plate."""
    dx = x - SHEET_MIDLINE
    span = abs(dx)
    outer = (span - 18.) / 10
    brow = 72.6 - 2.0 * outer + np.where(outer > 0, 3.2, .38) * outer**2
    weight = ramp(8.4, 12.8, span) * ramp(30., 23., span)
    brow_w = .52 + .66 * ramp(8., 14., span) * ramp(26., 18., span)
    ink = stroke(y - brow, brow_w) * weight * .94
    ink += .33 * stroke(y - 77.3 + .8 * outer - 1.3 * outer**2, .53) * weight
    ink += .24 * stroke(span - 2.2, 1.05) * stroke(y - 102.6, .84)
    blush = stroke(span - 18.4, 7.6) * stroke(y - 95.6 + .17 * (span - 18), 4.1)
    # Let the lip color thin out at the corners, independently of the smile line.
    smile = 114.2 - .013 * dx**2 + .26 * stroke(dx, 2.4)
    mouth = stroke(y - smile, .65) * ramp(11.9, 8.5, span)
    bow = 112.9 + .66 * stroke(dx, 1.7)
    upper_lip = .87 * stroke(y - bow, 1.22) * ramp(10., 4.2, span)
    lower_lip = .76 * stroke(y - smile - 1.35, 1.65) * stroke(dx, 6.7)
    rose = .24 * blush + upper_lip + lower_lip
    # Neutral plate values correspond to a unit wash in portrait.face_ink.
    wash = 1 - ink[..., None] * [.72, .80, .86] - rose[..., None] * [.06, .48, .38] - mouth[..., None] * [.48, .66, .64]
    wash += stroke(dx, 1.3)[..., None] * stroke(y - 101.2, 1.1)[..., None] * [.10, .09, .08]
    wash += stroke(dx + .65, 2.8)[..., None] * stroke(y - 115.6, .58)[..., None] * [.16, .16, .14]
    return np.maximum(0, wash) * [188, 123, 86]


def irises(x, y):
    """Paint an amber crescent under the pupil and keep the reflections clear of the iris dye."""
    dx = x - SHEET_MIDLINE
    cx = np.where(dx < 0, LIDS[-1][2][0], LIDS[1][2][0])
    rx, ry = x - cx, y - 84.1
    radius = np.hypot(rx, ry)
    ring = ramp(4.64, 4.05, radius)
    # Deep warm espresso-brown iris with subtle honey-chestnut warmth below the pupil.
    lower = ramp(83.2, 87.0, y)
    crescent = lower * ramp(4.20, 3.10, radius) * ramp(1.60, 2.40, radius)
    fibers = .95 + .05 * np.cos(14 * np.arctan2(ry, rx) + 1.1 * radius)
    iris = ([44, 28, 20] + lower[..., None] * [92, 63, 26] + crescent[..., None] * [68, 51, 24]) * fibers[..., None]
    rim = ramp(3.45, 4.25, radius) * ring
    pupil = ramp(2.24, 1.58, radius)
    iris *= (1 - .68 * rim[..., None]) * (1 - .84 * pupil[..., None])
    lid_shadow = ramp(84.2, 80.5, y)
    sclera = (1 - .20 * lid_shadow[..., None]) * [252, 248, 242]
    iris *= 1 - .28 * lid_shadow[..., None]
    paint = (1 - ring[..., None]) * sclera + ring[..., None] * iris
    glint = np.minimum(1., ramp(1.32, .72, np.hypot(rx + 1.55, y - 82.6))
                       + ramp(.72, .35, np.hypot(rx - 1.60, y - 85.9)))
    return paint + (255 - paint) * glint[..., None]


def locks(look, *, skirt_ease=.096, flare_start=2.12):
    cap = Part("Swept part", "hair", panel="lock")
    fall = Part("Silk lengths", "hair", "tresses", panel="lock")
    ribbon = Part("Coral knot")
    pins = Part("Gold barrettes", binding="pins")
    hair = look.hair
    # A pleated skirt flares at the hip, so long back hair must fall over it, not into it.
    # Recipes without pleats keep the original line. The offset grows from the shoulder blades down.
    flare = skirt_ease if look.pleat_count else 0.

    def draped(points, *args, **kwargs):
        def wave(x, y, z):
            weight = min(1., max(0., (2.68 - y) / .48))
            sway = sin(12 * (y - 1.72) + 10 * x)
            clear = flare * min(1., max(0., (flare_start-y)/(flare_start-1.70)))
            return x + weight * .038 * sway, y, z - clear - weight * (.023 + .025 * cos(13 * y + x * 8))
        return fall.stroke([wave(*p) for p in points], *args, **kwargs)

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
        # Connect the temple sweep to the crown above the ear.
        for k in range(3):
            cap.stroke([(s * .089, 3.124, .035), (s * .190, 3.045, -.010 * k),
                        (s * .232, 2.948, -.038 - .028 * k), (s * .228, 2.843, -.105 - .025 * k),
                        (s * .178, 2.740, -.205), (s * .084, 2.658, -.272)],
                       [.005, .029, .040, .035, .023, .001], hair * (1.1 - .09 * k),
                       depth=.40, sides=8, steps=3, brush=satin)
        # Cheek wisps.
        drop = .018 if s < 0 else 0.
        cap.stroke([(s * .148, 2.960, .178), (s * .206, 2.842, .134), (s * .198, 2.724, .112),
                    (s * .176, 2.642 - drop * .6, .102), (s * .154, 2.582 - drop, .096)],
                   [.010, .016, .014, .008, .001], hair * (.90 if s < 0 else .96), depth=.50, sides=7, steps=4, brush=satin)

    # Close the nape under the swept locks.
    cap.loft([(2.493, .080, .060, 0, -.186, .72), (2.563, .154, .100, 0, -.185, .76),
              (2.660, .208, .134, 0, -.174, .94), (2.800, .218, .124, 0, -.168, 1.06),
              (2.940, .190, .090, 0, -.146, .77)], hair, 36)

    # Sweep the longer side above the brow, then fold it back along the cheek.
    # The shorter side tucks under the removable barrettes.
    for side in (-1, 1):
        left = side < 0
        for k, shade in enumerate((1.16, .95, 1.24, 1.04)):
            t = k / 3
            drop = (.060 if left else .016) * (1 - t)
            sweep = [
                (.042, 3.097, .112),
                (.041 + side * (.039 + .018 * t), 3.061 + .038 * t, .180),
                (side * (.075 + .064 * t), 3.000 + .049 * t - drop, .235 - .024 * t),
                (side * (.167 + .044 * t), 2.910 + .062 * t - drop, .197 - .034 * t),
                (side * (.223 + .018 * t), 2.825 + .052 * t, .130 - .042 * t),
                (side * (.206 + .031 * t), 2.719 + .020 * t, .099 - .043 * t),
                (side * (.173 + .052 * t), 2.633 - drop, .113 - .045 * t),
                (side * (.197 + .046 * t), 2.545 - drop + .053 * t, .087 - .030 * t),
                (side * (.232 + .021 * t), 2.486 - drop + .092 * t, .039),
            ]
            cap.stroke(sweep, [.008, .029, .040, .035, .031, .023, .017, .010, .001],
                       hair * shade, depth=.62, sides=9, steps=4, brush=satin)
        # Loose tendrils break the outline above the ear and beside the jaw.
        cap.stroke([(.040, 3.112, .098), (side * .124, 3.121, .139),
                    (side * .225, 3.010, .126), (side * .256, 2.878, .072),
                    (side * .226, 2.752, .092), (side * .228, 2.656, .092),
                    (side * .260, 2.586, .065), (side * .237, 2.526, .037)],
                   [.004, .011, .012, .008, .012, .009, .005, .001], hair * 1.14,
                   depth=.7, sides=6, steps=4, brush=satin)
    cap.stroke([(.041, 3.053, .188), (.025, 2.963, .240), (-.025, 2.888, .250),
                (-.094, 2.842, .232), (-.154, 2.797, .181)],
               [.006, .015, .012, .007, .001], hair * 1.16, depth=.56, steps=4, brush=satin)
    # Let loose strands turn back past the temples without covering the gold pins.
    for side in (-1, 1):
        cap.stroke([(.041, 3.04, .156), (side*.108, 3.05, .203), (side*.189, 2.944, .180),
                    (side*.267, 2.794, .109), (side*.291, 2.697, .063), (side*.257, 2.629, .061),
                    (side*.230, 2.647, .081)],
                   [.004, .011, .013, .013, .009, .004, .001], hair*1.19,
                   depth=.58, sides=7, steps=4, brush=satin)
        cap.stroke([(side*.101, 2.982, .182), (side*.162, 2.876, .174),
                    (side*.195, 2.748, .140), (side*.213, 2.661, .126),
                    (side*.189, 2.563, .102), (side*.191, 2.471, .075)],
                   [.005, .012, .012, .009, .005, .001], hair*.72, depth=.60, sides=6, steps=4)
        cap.stroke([(.037, 3.095, .080), (side*.076, 3.122, .138), (side*.163, 3.054, .186),
                    (side*.236, 2.933, .147), (side*.259, 2.846, .087)],
                   [.002, .005, .006, .004, .001], hair*1.49, depth=.48, sides=6, steps=4)
    cap.fit_head(look.head_scale)

    # Two parallel gold hairpins seated flush on viewer-right (+x) temple hair.
    def pin_gleam(t, a, pigment):
        return pigment * (1.04 + .15 * cos(a - .4) + .06 * sin(t * 3.14159))

    # The upper pin crosses a higher ridge. Arch both bars and bury their tips in the hair.
    for dy, dx, dz in ((0., .004, .004), (.025, .001, .015)):
        pins.stroke([(.176 + dx, 2.889 + dy, .214 + dz), (.209 + dx, 2.904 + dy, .202 + dz),
                     (.235 + dx, 2.920 + dy, .177 + dz), (.252 + dx, 2.937 + dy, .144 + dz),
                     (.243 + dx, 2.950 + dy, .104 + dz)],
                    [.0032, .0076, .0080, .0076, .0032], look.gold,
                    depth=.48, sides=6, steps=2, brush=pin_gleam)
    pins.fit_head(look.head_scale)

    # Soft neck-framing side locks tucking cleanly behind the neck into the back hair (clear of sleeve caps).
    for s in (-1, 1):
        for k in range(3):
            t = k / 2
            fall.stroke([
                (s * (.102 + .008 * t), 2.946 - .008 * t, .016 + .008 * t),
                (s * (.136 + .006 * t), 2.842, .008 + .009 * t),
                (s * (.131 + .010 * t), 2.732, -.034 + .010 * t),
                (s * (.119 + .012 * t), 2.630, -.060 - .012 * t),
                (s * (.119 + .010 * t), 2.520, -.118 - .008 * t),
                (s * (.122 + .010 * t), 2.380, -.176 - .010 * t),
            ], [.008, .022, .021, .021, .016, .002],
                hair * (1.04 + .12 * sin(k * 1.9 + .5)), depth=.56, sides=8, steps=4, brush=satin)

    # Tapered inner back core, recessed behind the outer strands. It ends above the skirt waistband.
    fall.loft([(2.050, .047, .008, 0, -.286, .74), (2.160, .118, .026, 0, -.254, .88),
               (2.440, .148, .056, 0, -.196, .96), (2.660, .144, .068, 0, -.144, .92),
               (2.790, .132, .076, 0, -.132, .94), (2.883, .140, .076, 0, -.108, .82),
               (2.976, .092, .050, 0, -.086, .74)], hair, 36)

    # The long face-framing lock bends over the shoulder, then curls off the vest.
    for side in (-1, 1):
        drop = .049 if side < 0 else 0.
        path = [(side*.122, 2.859, .036), (side*.134, 2.766, .049),
                (side*.115, 2.667, .070), (side*.122, 2.589, .127),
                (side*.141, 2.51, .178), (side*.153, 2.443 - drop, .213),
                (side*.136, 2.380 - drop, .239), (side*.108, 2.350 - drop, .247)]
        fall.stroke(path, [.010, .020, .019, .017, .015, .012, .007, .001],
                    hair*1.12, depth=.62, sides=9, steps=4, brush=satin)
        fall.stroke([(x + .014*side, y, z + .006) for x, y, z in path[:-1]],
                    [.003, .005, .006, .005, .005, .003, .001], hair*1.38, depth=.54, sides=6, steps=4)
    # Stagger the tips so the longest locks form a shallow V.
    for j in range(-9, 10):
        x = j / 9
        edge = abs(x)
        tip = 1.635 + .206 * edge + .064 * cos(2.4 * j)
        draped([
            (.086 * x, 3.006, -.082),
            (.106 * x, 2.858, -.170 + .034 * edge),
            (.134 * x, 2.712, -.196),
            (.142 * x + .007 * sin(j), 2.518, -.226),
            (.154 * x + .011 * cos(2 * j), 2.300, -.236 - .014 * cos(j)),
            (.164 * x + .008 * sin(j * 1.3), 2.060, -.254 - .008 * sin(j)),
            (.158 * x + .013 * sin(j), tip + .105, -.270),
            (.136 * x + .016 * sin(j), tip + .036, -.260),
            (.122 * x + .036 * sin(j), tip, -.244),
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
