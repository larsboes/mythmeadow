"""Short cuts in portrait space. Keep the roots inside the scalp before fitting the head."""

from math import cos, sin

from garment_templates import hair_sheen, tapered_lock


def combed(phase=0.):
    """Shade the root, pick up a broken ribbon of light, then narrow it down the strand."""
    sheen = hair_sheen(phase=.24*sin(phase), wave_amp=.22, wave_freq=8., wave_offset=3.1, sheen_amp=.12)

    def brush(t, a, pigment):
        ridge = max(0., cos(3*a + 1.8*t + phase))**4
        light = .81 + .33*sin(3*t) + .42*ridge*sin(3*t)**2
        return sheen(t, a, pigment)*light
    return brush


def swept_crown(hair, tone, *, part, lift, wind):
    """Comb overlapping layers from a curved part toward the ears and the nape."""
    def lock(path, widths, light, phase):
        tapered_lock(hair, path, widths, tone * light, depth=.70, brush=combed(phase))

    # The long side rises at the part. Turn the ends back into the short temple layers.
    for side in (-1, 1):
        reach = .5 - side*part*4
        for k in range(6):
            t = k/5
            phase = k*1.83 + side
            z = .126 - .252*t
            start = part*(1 - .58*t)
            arc = lift + .017*cos(phase) - .066*t*t
            turn = wind*(.8 + .2*sin(phase))
            tip = 2.814 + .027*sin(phase) - .052*t
            path = [(start, 2.974, z*.68), (start + side*.026, 3.054 + arc, z),
                    (start*.56 + side*.096, 3.098 + arc + .024*reach, z + .026),
                    (side*.198 + turn, 3.045 + arc, z + .032),
                    (side*.246 + .45*turn, 2.965 + arc, z + .010),
                    (side*.272, tip + .063, z - .039),
                    (side*(.248 + .014*sin(phase)), tip, z - .091)]
            lock(path, [.016, .038, .054, .056, .046, .025, .001], 1.24 + .18*sin(phase), phase)
            if k % 2 == 0:
                ridge = [(x, y + h, z + dz) for (x, y, z), h, dz in zip(
                    path, (0., .023, .039, .026, .016, .012, .012),
                    (0., .020, .034, .041, .035, .017, .015), strict=True)]
                lock(ridge, [.005, .012, .013, .011, .008, .004, .001], 1.63, phase + .6)
        for j in range(4):
            phase = 1.7*j + side
            x = side*(.035 + .043*j)
            lock([(x*.66, 2.996, -.113), (x, 3.037 + lift + .021*sin(phase), -.169 + .009*j),
                  (x*1.13, 2.989 + lift, -.236 + .011*j), (x*1.21, 2.924, -.259 + .010*j),
                  (x*1.23, 2.824 + .034*cos(phase), -.265 + .013*j),
                  (x*1.12 + wind, 2.728 + .036*sin(phase), -.254 + .013*j)],
                 [.009, .041, .047, .035, .022, .001], 1.18 + .19*sin(phase), phase)

    # Split the forelock at the same part as the crown. Leave a wedge of forehead visible.
    for side in (-1, 1):
        for i in range(3):
            start = part + side*.012*i
            height = lift - .025*i
            lock([(start, 2.980, .112), (start + side*.022, 3.026 + height, .176),
                  (start*.67 + side*.082, 3.008 + height, .222),
                  (start*.32 + side*.158, 2.962 + height, .220),
                  (side*(.209 - .028*i), 2.895 - .025*i, .172 + .023*i),
                  (side*(.219 - .042*i), 2.832 - .017*i, .119 + .051*i)],
                 [.013, .034, .043, .035, .019, .001], 1.45 - .15*i, 1.41*i + side)


def under_brim(hair, tone):
    """Sweep the fringe below the brim and frame the ears with turned tips."""
    for side in (-1, 1):
        for k in range(4):
            x = -.044 + side*.031*k
            z = .237 - .008*k
            tip = 2.788 + .021*sin(k*2.7 + side)
            path = [(x*.75, 2.884, .109), (x, 2.889, z - .050), (x + .041*side, 2.854, z),
                    (x + .085*side, tip + .024, z - .008*k),
                    (x + .098*side, tip, z - .020*k)]
            tapered_lock(hair, path, [.010, .025, .028, .016, .001], tone*(1.39 + .22*cos(k)),
                         brush=combed(k + side))
        for i in range(3):
            z = .093 - .065*i
            path = [(side*.158, 2.826, z), (side*.233, 2.826, z), (side*.261, 2.763, z - .014),
                    (side*.253, 2.732 - .023*i, z - .040), (side*.238, 2.677 - .019*i, z - .054),
                    (side*.248, 2.653 - .023*i, z - .095)]
            tapered_lock(hair, path, [.008, .033, .027, .023, .013, .001], tone*(1.43 - .13*i),
                         brush=combed(side + 1.66*i))
