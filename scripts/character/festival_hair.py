"""Mira's high festival ponytail, swept off-center fringe and silk bow."""

from math import cos, sin, tau

from garment_templates import hair_sheen, tapered_lock
from surface import Part, mix, rgb


def _crown(look):
    """Work in portrait space until the swept locks and hairline are fitted as one piece."""
    crown = Part("Festival updo", "hair", panel="lock")
    crown.occlusion = .60
    brown = look.hair

    def cap(p, tint, a, i):
        front = max(0., cos(a))**2
        p.y += front * (.374, .294, .195, .085, .018, 0., 0., 0.)[i]
        p.z -= .028 * front
        return p, tint * (.85 + .057 * cos(15*a + p.y*7))

    crown.loft([(2.597, .068, .081, 0., -.062, .78), (2.654, .187, .188, 0., -.056, .90),
                (2.768, .267, .238, 0., -.037, .98), (2.892, .280, .258, 0., -.032, 1.),
                (3.005, .250, .242, .014, -.026, 1.06), (3.098, .183, .186, .018, -.025, 1.12),
                (3.146, .105, .121, .022, -.031, 1.07), (3.166, .026, .035, .031, -.042, .89)],
               brown, 44, cap)

    def wave(path, widths, light, phase, depth=.59):
        warm = mix(brown, rgb("a05c37"), .10 if light > 1.14 else .035)
        crown.stroke(path, widths, warm * light, depth=depth, sides=10 if max(widths) > .02 else 6,
                     steps=4, brush=hair_sheen(phase=phase, wave_amp=.16, wave_freq=10., sheen_amp=.11))

    # The long sweep curls back up beyond the cheek. Break its edge with two finer arcs.
    wave([(.081, 2.972, .164), (.030, 3.068, .207), (-.063, 3.053, .236),
          (-.158, 2.94, .232), (-.248, 2.86, .189), (-.352, 2.791, .145),
          (-.417, 2.697, .087), (-.39, 2.659, .062), (-.363, 2.694, .053)],
         [.011, .046, .075, .067, .055, .037, .020, .007, .001], 1.16, .6)
    wave([(.067, 3.04, .135), (-.012, 3.124, .169), (-.131, 3.089, .187), (-.236, 2.984, .172),
          (-.317, 2.948, .104), (-.362, 2.957, .062), (-.38, 3.013, .063), (-.358, 3.046, .071)],
         [.013, .056, .064, .052, .027, .015, .006, .001], 1.29, 1.4)
    wave([(.055, 3.02, .189), (.008, 3.05, .243), (-.047, 2.992, .267), (-.124, 2.884, .241),
          (-.228, 2.803, .199), (-.346, 2.754, .157), (-.385, 2.673, .129)],
         [.005, .021, .034, .032, .027, .012, .001], 1.03, 2.9)
    wave([(.048, 3.035, .202), (.021, 2.997, .247), (-.012, 2.890, .259), (-.037, 2.823, .232),
          (-.080, 2.787, .222)], [.009, .019, .017, .008, .001], 1.24, 1.1)
    wave([(-.056, 3.064, .229), (-.136, 3.001, .246), (-.197, 2.931, .232),
          (-.338, 2.895, .151), (-.427, 2.842, .117), (-.446, 2.766, .084), (-.415, 2.747, .082)],
         [.004, .011, .014, .012, .008, .003, .001], 1.43, 3.7)
    wave([(-.203, 2.947, .132), (-.260, 2.821, .137), (-.331, 2.686, .107),
          (-.318, 2.581, .055), (-.265, 2.543, .023), (-.220, 2.587, .018)],
         [.016, .042, .030, .018, .008, .001], 1.07, 3.)
    wave([(.057, 2.968, .164), (.096, 3.042, .197), (.166, 3.012, .21), (.214, 2.91, .195),
          (.256, 2.828, .155), (.324, 2.767, .109), (.337, 2.682, .079), (.282, 2.617, .059)],
         [.012, .052, .064, .047, .027, .019, .009, .001], 1.21, 1.8)
    wave([(.052, 3.055, .103), (.116, 3.095, .15), (.211, 3.02, .143), (.255, 2.934, .116),
          (.316, 2.867, .074), (.35, 2.893, .018)],
         [.013, .033, .045, .031, .010, .001], 1.34, 3.2)
    wave([(.170, 2.98, .166), (.184, 2.902, .201), (.186, 2.801, .162), (.234, 2.703, .118),
          (.271, 2.619, .088), (.219, 2.503, .067), (.233, 2.459, .082)],
         [.011, .022, .017, .014, .010, .005, .001], .96, 4.)
    # Gather from both temples toward the high tie rather than down to the nape.
    for side in (-1, 1):
        wave([(side*.101, 2.86, .125), (side*.230, 2.847, .110), (side*.256, 2.849, -.009),
              (side*.232, 2.873, -.134), (side*.158, 2.956, -.211), (.072, 3.044, -.215)],
             [.018, .047, .088, .088, .063, .011], .94, side + .57)
        for i in range(6):
            u = i/5
            # Start inside the skull. The overlapping bands turn up from behind the ear.
            wave([(side * .154, 2.65 + .31*u, .065 + .061*u),
                  (side * (.207 + .042*u), 2.643 + .314*u, .007 + .107*u),
                  (side * (.222 + .041*u), 2.686 + .311*u, -.088 + .108*u),
                  (side * (.194 + .043*u), 2.78 + .260*u, -.186 + .101*u),
                  (side * .132, 2.921 + .161*u, -.242 + .073*u),
                  (.094, 3.073, -.216)], [.005, .052, .063, .060, .038, .009], .94 + .029*i, i + side)
        wave([(side*.158, 2.93, .139), (side*.238, 2.861, .108), (side*.264, 2.766, .03),
              (side*.252, 2.697, -.049), (side*.191, 2.693, -.141), (side*.139, 2.722, -.173)],
             [.012, .038, .030, .018, .008, .001], 1.10, 2.17 + side)
        wave([(side*.055, 2.762, -.138), (side*.140, 2.694, -.185), (side*.121, 2.594, -.199),
              (side*.063, 2.543, -.166), (-side*.023, 2.539, -.121), (-side*.069, 2.584, -.076)],
             [.024, .061, .043, .033, .018, .002], .99, side + 1.)
        wave([(side*.173, 2.714, -.091), (side*.154, 2.632, -.125), (side*.11, 2.556, -.097),
              (side*.083, 2.534, -.062), (side*.085, 2.515, -.071), (side*.102, 2.530, -.081)],
             [.011, .026, .019, .011, .006, .001], 1.25, side + 2.4)
        wave([(side*.205, 2.907, .115), (side*.229, 2.831, .132), (side*.217, 2.743, .108),
              (side*.235, 2.656, .092), (side*.188, 2.596, .076)],
             [.010, .022, .017, .009, .001], 1.20, side)
        wave([(side*.13, 3.03, .133), (side*.107, 3.149, .063), (side*.025, 3.192, -.057),
              (.097, 3.113, -.176)], [.011, .044, .037, .008], 1.19, side + .3)
    wave([(.114, 3.024, .167), (.048, 3.11, .143), (-.069, 3.143, .124),
          (-.161, 3.127, .090), (-.245, 3.068, .071), (-.314, 3.086, .038), (-.298, 3.142, .025)],
         [.011, .022, .025, .019, .015, .009, .001], 1.27, .7)
    wave([(.103, 2.99, .188), (.159, 2.98, .222), (.245, 2.855, .176), (.279, 2.793, .151),
          (.292, 2.725, .129), (.25, 2.656, .119), (.249, 2.591, .132)],
         [.010, .022, .018, .016, .011, .006, .001], 1.18, 3.6)
    # A few complete arcs separate the loose fringe from the gathered crown even at card size.
    wave([(.073, 3.005, .180), (.002, 3.101, .211), (-.109, 3.037, .260),
          (-.197, 2.933, .225), (-.285, 2.862, .189), (-.391, 2.855, .121),
          (-.417, 2.907, .073), (-.390, 2.951, .034)],
         [.006, .012, .012, .008, .006, .005, .003, .001], .63, 1.8)
    wave([(-.023, 3.05, .228), (-.081, 3.008, .276), (-.172, 2.917, .250),
          (-.245, 2.856, .215), (-.335, 2.816, .171), (-.403, 2.732, .132)],
         [.003, .009, .008, .005, .003, .001], 1.54, 2.1)
    wave([(-.185, 2.94, .155), (-.226, 2.838, .170), (-.292, 2.747, .153),
          (-.331, 2.627, .097), (-.271, 2.540, .080), (-.225, 2.551, .052), (-.224, 2.588, .029)],
         [.008, .023, .017, .015, .012, .006, .001], .87, .92)
    wave([(.156, 2.984, .153), (.219, 2.906, .185), (.226, 2.786, .145),
          (.264, 2.668, .108), (.247, 2.558, .102), (.189, 2.440, .118),
          (.223, 2.328, .157), (.207, 2.231, .225), (.155, 2.195, .247)],
         [.008, .031, .024, .027, .027, .021, .016, .008, .001], 1.10, 4.3)
    wave([(.234, 2.792, .123), (.287, 2.681, .096), (.264, 2.567, .119),
          (.217, 2.498, .135), (.201, 2.439, .142), (.231, 2.358, .146), (.221, 2.296, .179)],
         [.005, .009, .008, .007, .005, .003, .001], 1.41, 2.7)
    wave([(-.071, 3.101, .153), (-.153, 3.119, .117), (-.249, 3.09, .101),
          (-.331, 3.089, .078), (-.352, 3.147, .043), (-.312, 3.168, .023)],
         [.006, .013, .010, .007, .004, .001], .78, 4.8)
    crown.fit_head(look.head_scale)
    return crown


def low_twist(look):
    """Gather the swept fringe into a pinned roll below the boater brim."""
    crown = _crown(look)
    # The loose festival flyaways would otherwise puncture the tilted straw crown.
    def tuck(x, back, y):
        t = min(1., max(0., (y - .079*x - .028*back - 3.033)/.045))
        radius = (x*x + (back-.015)**2)**.5
        scale = 1 - t*max(0., 1 - .211/max(radius, .001))
        return x*scale, .015 + (back-.015)*scale, y

    crown.points = [tuck(*p) for p in crown.points]
    roll = Part("Low French twist", "hair", panel="lock")
    roll.oval((.039, 2.698, -.275), (.196, .152, .136), look.hair*.84, 32, 14)
    for i in range(10):
        phase = tau*i/10
        path, widths = [], []
        for j in range(15):
            t = j/14
            a = phase + 1.77*t
            r = 1.07 - .99*t**2
            path.append((.039 + .193*r*cos(a), 2.70 + .149*r*sin(a),
                         -.248 - .159*sin(t*1.72)))
            widths.append(.009 + .052*sin(t*3.06)**.64)
        tapered_lock(roll, path, widths, look.hair*(1.04 + .14*cos(3*phase)),
                     depth=.73, steps=2, brush=hair_sheen(phase=phase))
    comb = Part("Pearl comb", hair_trim=True)
    for j in range(5):
        x = -.137 + .040*j
        y = 2.734 + .022*j
        z = -.389 - .007*j
        comb.oval((x, y, z), (.026, .024, .023), look.gold*.87, 10, 6)
        comb.oval((x, y, z-.012), (.021, .020, .020), rgb("fff1d2"), 10, 6)
    roll.fit_head(look.head_scale)
    comb.fit_head(look.head_scale)
    return crown, roll, comb


def festival_hair(look):
    """Build Mira's swept crown, high crown-back ponytail with a long curly tail, and teal silk ribbon, as on the sheet."""
    crown = _crown(look)
    ponytail = Part("Festival windswept ponytail", "hair", "waves", "lock")
    ribbon = Part("Festival silk ribbon", binding="sprigs")
    brown = look.hair
    ponytail.occlusion = .64

    def lock(path, widths, light=1.08, depth=.56, phase=0.):
        tapered_lock(
            ponytail, path, widths, brown * light, depth=depth, sides=8, steps=4,
            brush=hair_sheen(phase=phase, wave_freq=11., wave_offset=2.0, ripple=.4,
                             sheen_amp=.06, sheen_freq=5., sheen_phase=0.),
        )

    # The ponytail is gathered high on the back of the crown, slightly to her left. Below the crown the tail
    # keeps a fixed depth behind her back (z about -.21 to -.25), so it clears the collar and the arm swing.
    kx, ky, kz = .068, 3.068, -.152
    # Hair swept up from the temples, the nape and the top of the head into the tie.
    for ox, oy, oz, mx, my, mz, w_mid, light in (
        (.17, 2.90, -.02, .12, 2.99, -.10, .038, 1.12),
        (-.17, 2.90, -.02, -.10, 3.00, -.11, .038, 1.08),
        (-.06, 2.80, -.14, -.02, 2.92, -.16, .036, .98),
        (.08, 2.80, -.14, .07, 2.92, -.16, .036, 1.02),
        (.00, 3.08, -.02, .02, 3.07, -.10, .040, 1.18),
        (-.09, 3.05, -.04, -.04, 3.05, -.12, .040, 1.12),
    ):
        lock([(ox, oy, oz), (mx, my, mz), (kx, ky, kz)], [.014, w_mid, .022], light, .56)

    # Hair-wrapped tie band seated cleanly around the ponytail gather beneath the silk ribbon.
    wrap_ring = [(kx + .034 * cos(tau * i / 16), ky + .028 * sin(tau * i / 16), kz - .010 + .018 * sin(tau * i / 16))
                 for i in range(17)]
    lock(wrap_ring, [.011] * len(wrap_ring), .92, .65)

    # Ten wavy locks arc well back from the tie, as on the sheet's side view, then fall in loose curls down her
    # upper back to y = 2.24..2.42. They fan out sideways towards the ends and the tips flick out, so the tail
    # reads as full curls and not as a flat strip.
    for dx, dz, bottom, sway, z_wave, w_peak, light, ph in (
        (.000,  .000, 2.30,  .045, .033, .060, 1.14, .2),
        (.035, -.029, 2.26, -.047, .039, .056, 1.06, 1.0),
        (-.045, -.034, 2.34,  .047, .036, .054, 1.00, 1.8),
        (.042, -.019, 2.40,  .043, .030, .048, 1.18, 2.6),
        (.006, -.065, 2.24, -.043, .042, .052, .96, 3.4),
        (-.029, -.058, 2.36,  .047, .036, .046, 1.10, 4.2),
        (.019, -.046, 2.32, -.040, .033, .040, 1.24, 5.0),
        (-.058, -.012, 2.42, -.044, .030, .044, 1.04, 5.8),
        (.060, -.040, 2.38,  .046, .034, .044, .98, .6),
        (-.012, -.022, 2.28,  .038, .040, .050, 1.20, 2.2),
    ):
        # Spread the locks in depth as much as sideways, so the tail is round in profile and not a flat blade.
        dz = dz * 1.4 + .040
        pts = [
            (kx + dx * .3, ky, kz + dz * .3),
            (kx + .012 + dx * .5, ky + .065, -.232 + dz * .6),
            (kx + .038 + dx * .8 + sway * .5, 2.957, -.319 + dz + z_wave * cos(ph)),
            (kx + .052 + dx - sway * .9, 2.770, -.340 + dz - z_wave * sin(ph)),
            (kx + .034 + dx * 1.2 + sway * 1.2, 2.620, -.324 + dz - z_wave * .9),
            (kx + .018 + dx * 1.4 - sway * 1.1, bottom + .110, -.311 + dz + z_wave * .8),
            (kx + .009 + dx * 1.6 + sway * 1.3, bottom + .035, -.309 + dz - z_wave * .6),
            # The tips flick out and up, away from her back, as the curls do on the sheet.
            (kx - .012 + dx * 2.0 + sway * 1.6, bottom + .010, -.300 + dz - z_wave * .4),
        ]
        w = w_peak * .94
        lock(pts, [.016, w * .80, w, w * .96, w * .86, w * .64, w * .34, .002], light, .56, ph)

    # Let the outer curls break free of the tail in profile.
    for side in (-1, 1):
        lock([(kx, ky, kz), (kx + .032*side, 3.113, -.287), (kx + .064*side, 3.026, -.398),
              (kx + .049*side, 2.898, -.431), (kx + .052*side, 2.811, -.383),
              (kx + .077*side, 2.774, -.416), (kx + .082*side, 2.822, -.447)],
             [.008, .018, .027, .019, .013, .007, .001], 1.20, .64, side)
        lock([(kx, 2.931, -.309), (kx + .076*side, 2.793, -.381), (kx + .104*side, 2.679, -.422),
              (kx + .116*side, 2.604, -.375), (kx + .094*side, 2.572, -.352),
              (kx + .061*side, 2.533, -.376), (kx + .077*side, 2.574, -.402)],
             [.009, .020, .033, .020, .010, .005, .001], 1.17, .58, side + .44)
    # Let loose ends turn back on themselves instead of meeting at a solid tip.
    for side in (-1, 1):
        lock([(kx + .021*side, 2.852, -.280), (kx + .084*side, 2.771, -.338),
              (kx + .104*side, 2.701, -.392), (kx + .109*side, 2.596, -.348),
              (kx + .082*side, 2.515, -.343), (kx + .103*side, 2.427, -.391),
              (kx + .145*side, 2.430, -.428), (kx + .149*side, 2.472, -.423)],
             [.004, .010, .009, .011, .009, .009, .005, .001], 1.32, .61, side)
    # Thin highlights follow the larger waves.
    for dx, dz, bottom, sway, light, ph in (
        (.016, -.022, 2.34, .036, 1.32, 1.3),
        (-.020, -.042, 2.28, -.032, 1.28, 2.7),
        (.028, -.036, 2.42, .030, 1.34, 4.1),
    ):
        lock([
            (kx + dx * .5, ky - .03, kz - .02 + dz * .5),
            (kx + .026 + dx + sway * .5, 2.900, -.322 + dz),
            (kx + .034 + dx + sway, 2.700, -.322 + dz),
            (kx + .018 + dx + sway * .4, bottom + .07, -.290 + dz),
            (kx + .032 + dx + sway * .7, bottom, -.296 + dz),
        ], [.004, .012, .014, .010, .002], light, .48, ph)

    _bow(ribbon, (kx, ky, kz), teal=rgb("376b68"), gold=look.gold)
    return crown, ponytail, ribbon


def _bow(ribbon, tie, *, teal, gold):
    """Turn the two loops toward the viewer and let the longer tail clear the shoulder."""
    x, y, z = tie
    knot = x + .050, y + .009, z + .003
    ribbon.stroke([tie, knot], .021, teal, depth=.72)
    for height, span, depth in ((.058, .097, .027), (-.010, .134, .011)):
        loop = [knot, (x + .092, y + .023 + height*.45, z + depth),
                (x + span + .040, y + height, z + depth), (x + span + .047, y + height - .024, z + .002),
                (x + span + .021, y + height - .036, z - .016), knot]
        ribbon.stroke(loop, [.011, .019, .022, .018, .011, .005], teal * 1.14, depth=.35, sides=8, steps=4)
    for side in (-1, 1):
        tail = [knot, (x + .092, y - .036, z + .018*side), (x + .126 + .029*side, y - .131, z + .040*side),
                (x + .135 + .032*side, y - .220, z + .027*side), (x + .147 + .049*side, y - .311, z + .015*side),
                (x + .124 + .026*side, y - .424 + .032*side, z + .044*side)]
        ribbon.stroke(tail, [.010, .019, .020, .015, .016, .002], teal * (1 + .13*side), depth=.31, sides=8, steps=4)
        ribbon.stroke([(px + .006, py, pz + .005) for px, py, pz in tail[:-1]] + [tail[-1]],
                      [.001, .0016, .0016, .0016, .0016, .0008], gold * .78, depth=.5, sides=5, steps=4)
    ribbon.oval(knot, (.030, .022, .024), teal * 1.18, 12, 6)
