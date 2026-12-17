"""Kit’s side part, face-framing curls and three lengths of auburn hair."""

from math import cos, pi, sin, tau

from garment_templates import hair_sheen, tapered_lock
from surface import Part, mix, rgb

CHESTNUT = rgb("582632")
HONEY = rgb("f6ae57")


def _lock(hair, tone, path, widths, phase, depth=.62, steps=3):
    sheen = hair_sheen(phase=phase, wave_amp=.21, wave_freq=11., ripple=.65, sheen_amp=.095)

    def brush(t, a, pigment):
        # Break reflections at the turn of a lock. Keep gold on the lit edge, not the whole strand.
        base = sheen(t, a, pigment)
        crest = cos(13 * t + phase - .7 * sin(a))
        glint = max(0., crest) ** 4 * max(0., cos(a + .6 * sin(phase + 8*t))) ** 3
        shade = .12 + .22 * max(0., -crest) + .09 * (1 - cos(a))
        return mix(mix(base, CHESTNUT, shade), HONEY, .52 * glint)

    tapered_lock(hair, path, widths, tone, depth=depth, steps=steps, brush=brush)


def root_layer(hair, tone):
    """Cover the skull behind the hairline, including the space behind each ear."""
    # Raise only the front of the hairline. Keep a continuous dark bed behind the ears.
    def roots(p, color, a, i):
        front = max(0., cos(a)) ** 2
        p.y += front * (.39, .31, .19, .075, .018, 0, 0, 0)[i]
        p.z -= .028 * front
        return p, color * (.82 + .075 * cos(13 * a + 8 * p.y) - .16 * front)

    hair.loft([
        (2.49, .070, .060, 0, -.090, .64), (2.57, .169, .157, 0, -.075, .78),
        (2.69, .222, .205, 0, -.052, .90), (2.80, .235, .218, 0, -.034, .96),
        (2.91, .230, .222, 0, -.022, 1.), (3.016, .205, .211, .006, -.022, 1.),
        (3.088, .141, .150, .012, -.022, 1.), (3.132, .039, .048, .014, -.022, .94),
    ], tone, 44, roots)


def _crown(hair, tone, cap):
    root_layer(hair, tone)
    if cap:
        return

    # Overlap the sweeps at the part. Each starts further back and rolls behind the previous one.
    for side in (-1, 1):
        for k in range(5):
            v = k / 4
            # Sweep diagonally from a curved part. The heavier side lifts at the root,
            # while the opposite side lies closer to the temple under the pins.
            lift = .033 * sin(pi * v) - .041 * v - .018 * side * (1 - v)
            lift += .011 * sin(4.7*k + side) - (.023 * (1 - v) if side > 0 else 0.)
            part = .044 - .050 * v + .011 * sin(tau * v)
            z = .172 - .272 * v
            roll = .023 * sin(2.4 * k + side)
            sweep = .036 * sin(3.9 * v + .85 * side)
            path = [(part, 3.044 + lift, z * .88), (part + side * .046, 3.090 + lift, z),
                    (side * .144, 3.060 + lift, z + sweep), (side * .220, 2.994 + lift, z + roll + sweep),
                    (side * (.254 - .023*v + roll), 2.889 + lift, z - .053 + sweep),
                    (side * (.218 + roll), 2.805, z - .121), (side * .160, 2.688, z - .104)]
            width = .063 + .009 * cos(2.3*k + side)
            widths = [.018, .041, width, width * .91, .047, .035, .006]
            _lock(hair, tone * (1.12 - .046*k), path, widths, k * 1.65 + side, .71, 5)
            if k in (0, 2):
                ridge = [(x + side*width*.49, y + width*.68, d + width*.23)
                         for (x, y, d), width in zip(path, widths, strict=True)]
                _lock(hair, tone * 1.25, ridge, [.002, .008, .012, .008, .006, .004, .001],
                      k + side, .58, 4)
        # A fine wisp rises from the part and disappears back into the outer sweep.
        h = 3.143 - .020 * side
        _lock(hair, tone * 1.24, [(.018, 3.081, .070), (side*.064, h, .067),
              (side*.148, h - .008, .041), (side*.233, 3.045, .008),
              (side*.239, 2.972, -.042)], [.002, .003, .0024, .0016, .001], side, .86, 5)
    for j in range(-3, 4):
        u = j / 3
        _lock(hair, tone * (.94 + .09 * cos(j * 2)), [
            (.027 + .06 * u, 3.101, -.014), (.146 * u, 3.102 - .022 * u*u, -.124),
            (.204 * u, 3.008, -.219 + .082 * u*u), (.235 * u, 2.851, -.257 + .098 * u*u),
            (.212 * u, 2.710, -.242 + .082 * u*u), (.148 * u, 2.593, -.193 + .06 * u*u),
        ], [.018, .046, .054, .061, .043, .008], j * 1.7)


def _fringe(hair, tone, cap):
    # The tucked roots sit behind the visor. The free ends turn back up outside the rims.
    for side in (-1, 1):
        start = (.028, 2.858, .168) if cap else (.044, 3.025, .154)
        high = 2.856 if cap else 3.007
        low = (2.802 if cap else 2.850) + .014 * side
        path = [start, (side * .058, high, .215), (side * .130, low + .043, .222),
                (side * .207, low, .183), (side * .254, low - .008, .132),
                (side * .274, low + .009, .116), (side * .276, low + .024, .106)]
        widths = [.014, .030, .032, .026, .013, .005, .001] if cap else [.017, .045, .052, .038, .017, .007, .001]
        _lock(hair, tone * 1.13, path, widths, side * .88, .53, 4)
        # Fill the triangle between the rolled fringe and the scalp with a darker undercurl.
        _lock(hair, tone * .88, [start, (side * .091, high - .004, .190),
              (side * .160, low + .020, .174), (side * .212, low - .035, .131),
              (side * .227, low - .106, .079)], [.014, .041, .052, .037, .006], side, .72)
        # Wind lifts the tip above the brim. A darker hook separates it from the side curl.
        _lock(hair, tone * 1.26, [(side*.12, low + .038, .192), (side*.202, low + .006, .207),
              (side*.274, low - .008, .165), (side*.313, low + .021, .112),
              (side*.302, low + .050, .098), (side*.279, low + .048, .095)],
              [.004, .013, .015, .011, .005, .001], 1.6*side, .60, 4)
        _lock(hair, tone * .71, [(side*.145, low + .024, .189), (side*.211, low - .013, .178),
              (side*.268, low - .028, .121), (side*.296, low - .057, .082),
              (side*.268, low - .082, .068)], [.003, .011, .009, .005, .001], side, .65, 4)
        if not cap:
            _lock(hair, tone * 1.22, [(.046, 3.008, .184), (side * .074, 3.022, .228),
                  (side * .150, 2.972, .232), (side * .218, 2.894, .197),
                  (side * .261, 2.882, .142)], [.005, .012, .011, .006, .001], 1.7 * side)

    y = 2.865 if cap else 2.983
    _lock(hair, tone * 1.16, [(.039, y, .181), (.010, y - .018, .235),
          (-.052, 2.831 if cap else 2.912, .249), (-.127, 2.809, .231),
          (-.192, 2.781, .194), (-.223, 2.794, .169)], [.010, .025, .031, .021, .010, .001], 2.8)
    _lock(hair, tone * 1.24, [(.039, y - .014, .202), (.022, y - .034, .245),
          (-.003, 2.821, .253), (-.033, 2.795, .247), (-.060, 2.791, .236)],
          [.006, .017, .014, .006, .001], .33, .54, 4)


def _temples(hair, tone, side, bob):
    # The outside loop rolls behind the nearer lock. Leave air inside the hook at the cheek.
    def curl(path, widths, light, phase):
        points = []
        for i, (x, y, z) in enumerate(path):
            t = i / (len(path) - 1)
            offset = .014 * sin(pi * t) * sin(phase + 4 * t)
            # Sweep back from the spectacle arm so the near curl clears the cheek.
            sweep = .036 * min(1., max(0., (2.916 - y) / .094))
            points.append((side * x + offset, y + side * .023 * t, z - sweep))
        size = 1 + .12 * side * sin(phase * 2)
        _lock(hair, tone * light, points, [w * size for w in widths], phase + side, .74, 4)

    curl([(.118, 2.936, .029), (.145, 2.883, .024), (.160, 2.816, -.022),
          (.148, 2.741, -.062), (.111, 2.675, -.084), (.130, 2.635, -.113)],
         [.016, .046, .061, .058, .042, .007], .84, 1.9)
    curl([(.118, 2.934, .054), (.159, 2.881, .058), (.195, 2.825, .017),
          (.178, 2.752, -.012), (.193, 2.699, .025), (.232, 2.708, .047),
          (.241, 2.752, .036), (.218, 2.768, .027)],
         [.014, .031, .034, .030, .023, .014, .006, .001], 1.04, .35)
    curl([(.115, 2.94, .072), (.143, 2.902, .090), (.178, 2.858, .100),
          (.168, 2.812, .114), (.136, 2.767, .102), (.145, 2.720, .075),
          (.187, 2.698, .082), (.198, 2.727, .114), (.178, 2.748, .125)],
         [.012, .027, .029, .023, .019, .016, .011, .006, .001], 1.16, 2.25)
    curl([(.145, 2.899, .085), (.197, 2.864, .082), (.213, 2.818, .078),
          (.190, 2.790, .087), (.181, 2.762, .104), (.191, 2.754, .110)],
         [.005, .011, .009, .006, .003, .001], 1.28, 1.45)
    # Fine, open loop in front of the ear. Offset the two tips along the jaw.
    curl([(.131, 2.888, .093), (.146, 2.841, .116), (.126, 2.791, .125),
          (.118, 2.753, .103), (.138, 2.730, .091), (.150, 2.740, .102)],
         [.006, .011, .009, .006, .003, .001], 1.24, -.82)
    curl([(.126, 2.898, -.012), (.147, 2.825, -.038), (.152, 2.741, -.074),
          (.166, 2.719, -.034), (.184, 2.699, -.013), (.170, 2.676, -.051),
          (.144, 2.683, -.078)], [.023, .044, .046, .044, .032, .014, .002], .94, 2.1)
    curl([(.179, 2.845, .072), (.225, 2.811, .061), (.251, 2.763, .033),
          (.237, 2.713, .055), (.206, 2.725, .080)],
         [.002, .0035, .0025, .0018, .001], 1.34, .58)
    curl([(.136, 2.878, .108), (.163, 2.842, .135), (.191, 2.805, .113),
          (.207, 2.765, .063), (.191, 2.729, .046), (.155, 2.717, .079),
          (.152, 2.743, .104), (.177, 2.753, .103)],
         [.006, .014, .012, .009, .008, .006, .004, .001], 1.31, .75)
    if bob:
        curl([(.157, 2.834, .008), (.146, 2.756, .040), (.178, 2.691, .066),
              (.206, 2.635, .035), (.173, 2.609, -.014), (.127, 2.626, -.006),
              (.123, 2.654, .021), (.140, 2.660, .024)],
             [.017, .031, .036, .031, .023, .015, .007, .001], 1.14, 3.5)


def _cascade(hair, tone, short, lapel, skirt_ease=0.):
    bob = lapel is None
    # World-space guides keep the lengths tied to the collar and belt, not the head scale.
    def wave(start, end, radius, width, turns, phase, light, flare=0., fine=False, sheet=False, lift=0.):
        x, y, z = start
        dx, dy, dz = (b - a for a, b in zip(start, end))
        front = end[2] > 0
        n = round(12 * turns)
        path, widths = [], []
        def turn(t):
            return phase + tau * turns * (.68 * t + .32 * t*t) + .36 * sin(tau * t + phase)

        for j in range(n + 1):
            t = j / n
            angle = turn(t)
            swell = min(1., 4 * t) * (1 + .21 * sin(9 * t + phase))
            # Slow down at the outside bend, then curl the cut end back up.
            rise = (.010 if front else .018) * swell * sin(angle + .4) + .038 * t**12
            height = y + (dy - .031)*t + rise
            across = x + dx*t + flare*sin(pi*t) + radius * swell * sin(angle)
            depth = z + dz*t + (.012 if sheet else .027) * swell * cos(angle)
            if not bob:
                # Sweep past the shoulder before the elbow swings across the lower curls.
                # Bend the guide, not individual vertices, to keep the ringlet round.
                ease = min(1., max(0., (2.78 - height) / .205))
                ease *= ease * (3 - 2*ease)
                drop = min(1., max(0., (2.61 - height) / .34))
                across *= 1 - .30 * drop
                if front:
                    # Follow the rounded lapel inward. Leave room for the backward swing of the tip.
                    across *= 1 - .12 * drop
                    seat = lapel(across, height, .028 + width * .75 + .027 * drop)[2]
                    depth += ease * (max(.155, seat) - depth + .009 * cos(angle))
                    depth -= .047 * max(0., 1 - abs(height - 2.752) / .119)
                else:
                    # Clear the back sheets with the guide, so the waves keep their depth. The side
                    # ringlets clamp the coil itself, which keeps them off the upper arm.
                    reach = z + dz*t if sheet else depth
                    depth -= ease * (max(0., .145 + .082 * drop + reach) + lift) - .014*ease*cos(angle)
                    depth -= skirt_ease * min(1., max(0., (2.18 - height)/.20))
            path.append((across, height, depth))
            taper = min(1., (.1 if sheet else .42) + 3.2*t, (1 - t) * 3.7)
            widths.append(max(.0012, width * taper * (1 + .13 * cos(angle))))
        if not sheet:
            _lock(hair, tone * light, path, widths, phase, .76, 1 if fine else 2)
            return

        def brush(t, a, pigment):
            # Undo the tube shading, which draws a pleat along every lock. Light the crest of each wave
            # instead, so the highlights line up across the back.
            flat = pigment / (.84 + .18 * cos(a + .35))
            crest = -cos(turn(t))
            lit = mix(flat * (.93 + .12 * crest), CHESTNUT, .08 + .16 * max(0., -crest))
            return mix(lit, HONEY, .2 * max(0., crest) ** 3)

        hair.stroke(path, widths, tone * light, depth=.42, sides=10, steps=2, brush=brush)

    bottom, turns = (2.63, 1.38) if bob else ((2.225, 2.35) if short else (1.917, 2.85))
    for i in range(-4, 5):
        u = i / 4
        x = (.166 if bob else .207) * u
        y = bottom + (.012 if bob else .125) * u*u + .032 * sin(2.16 * i + .4)
        z = (-.179 if bob else (-.222 if short else -.248)) + .065 * u*u
        if bob:
            wave((.114*u, 2.926, -.079), (.88*x, y + .022, z + .028),
                 .016, .044, turns * .82, i * .72, .82)
            phase = 1.02 * i + .81 * cos(2 * i)
            wave((.122*u, 2.933, -.116), (x, y, z), .034, .034 + .006*cos(2.5*i), turns + .21*sin(i),
                 phase, 1.08 + .12*cos(i * 2.2), .016*u)
            if i % 2:
                wave((.126*u, 2.916, -.132), (x, y - .013, z - .017), .036, .011,
                     turns + .12, phase + .6, 1.26, .022*u, fine=True)
            continue
        # A calm under-layer fills the back. The top waves turn together, so they nest and do not cross.
        if not i % 2:
            # Narrow the outer sheets. At full width they reached the swinging arms.
            wave((.114*u, 2.926, -.079), (.7*x, y + .022, z + .028),
                 0., .095 - .045*u*u, 2*turns, .9, .86, sheet=True)
        wave((.122*u, 2.933, -.116), (x, y, z), .034 - .012*u*u, .046 - .012*u*u + .005*cos(2.5*i), 2*turns,
             .9 + .5*sin(1.7*i), 1.04 + .05*cos(i * 2.2), .016*u, sheet=True, lift=.045)
    for s in (-1, 1):
        _temples(hair, tone, s, bob)
        if bob:
            continue
        # Split above the shoulder. The inner curl lands behind the sleeve, the outer one on the lapel.
        phase = .93 * s
        wave((s*.128, 2.905, -.052), (s*.215, bottom + .13, -.159), s*.036, .035,
             turns, phase, 1.04, s*.053)
        wave((s*.141, 2.866, -.014), (s*.161, 2.571, -.149), s*.031, .032,
             1.34, phase + .7, 1.10, s*.047)
        landing = 2.394 if short else 2.218
        phase += .37 * s + .44
        wave((s*.161, 2.819, .058), (s*.169, landing + .025*s, .204 if short else .226),
             s*.031, .030 - .003*s, turns - .66 + .07*s, phase, 1.15, s*.037)
        wave((s*.163, 2.792, .078), (s*.189, landing + .045*s, .214 if short else .236),
             s*.039, .009, turns - .59, phase + .53, 1.31, s*.035, fine=True)


def crown(look, *, cap=False):
    """The cap compresses only the crown and fringe, not the moving lengths."""
    hair = Part("Auburn curls", "hair", panel="lock")
    _crown(hair, look.hair, cap)
    _fringe(hair, look.hair, cap)
    hair.fit_head(look.head_scale)
    return hair


def curls(look, lapel=None, *, cap=False, short=False, skirt_ease=0.):
    hair = crown(look, cap=cap)
    if lapel is None:
        _cascade(hair, look.hair, cap, lapel)
        return (hair,)
    lengths = Part("Loose ringlets", "hair", "tresses", panel="lock")
    _cascade(lengths, look.hair, cap or short, lapel, skirt_ease)
    return hair, lengths
