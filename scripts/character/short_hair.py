"""Short cuts in portrait space. Keep the roots inside the scalp before fitting the head."""

from math import cos, sin

from garment_templates import hair_sheen, tapered_lock


def swept_crown(hair, tone, *, part, lift, wind):
    """Fan overlapping locks from an off-center part, with a second layer over the nape."""
    def lock(path, widths, light, phase):
        tapered_lock(hair, path, widths, tone * light, depth=.67,
                     brush=hair_sheen(phase=phase, wave_amp=.21, wave_freq=8., sheen_amp=.11))

    for side in (-1, 1):
        for k in range(6):
            t = k / 5
            phase = k * 1.83 + side
            z = .128 - .267*t
            arc = lift + .032*cos(phase) - .069*t*t
            turn = wind * (.7 + .3*sin(phase))
            tip = 2.891 + .063*sin(phase) - .07*t
            path = [(part, 2.976, z*.66), (part + side*.044, 3.081 + arc, z - .012*cos(phase)),
                    (side*.126 + turn, 3.091 + arc, z + .017),
                    (side*.213 + turn, 3.025 + arc, z + .012),
                    (side*.257, tip + .066, z - .020),
                    (side*(.29 + .018*cos(phase)), tip, z - .062),
                    (side*(.313 + .027*sin(phase)), tip + .025 + .037*cos(phase), z - .102)]
            lock(path, [.018, .055, .061, .054, .038, .017, .001], 1.13 + .16*sin(phase), phase)
            if k % 2 == 0:
                ridge = [(x, y + h, z + dz) for (x, y, z), h, dz in zip(
                    path, (0., .037, .042, .027, .018, .013, .035), (0., .027, .039, .042, .039, .020, .022),
                    strict=True)]
                lock(ridge, [.005, .012, .013, .011, .008, .004, .001], 1.55, phase + .6)
        for j in range(4):
            phase = 1.7*j + side
            x = side*(.035 + .043*j)
            lock([(x*.66, 2.996, -.113), (x, 3.037 + lift + .026*sin(phase), -.169 + .009*j),
                  (x*1.13, 2.989 + lift, -.236 + .011*j), (x*1.21, 2.924, -.259 + .010*j),
                  (x*1.32, 2.824 + .039*cos(phase), -.265 + .013*j),
                  (x*1.40 + .049*side, 2.818 + .067*sin(phase), -.283 + .013*j)],
                 [.009, .041, .047, .035, .019, .001], 1.1 + .21*sin(phase), phase)

    # Let the longer half of the part fall across the forehead in two unequal arcs.
    for i, size in enumerate((.039, .025, .014)):
        x = part - .022*i
        lock([(x, 2.985, .124), (x - .046, 3.036 + lift, .173),
              (x - .118, 3.017 + lift, .211), (x - .138, 2.940, .232),
              (x - .109, 2.861 - .021*i, .269), (x - .143 + .017*i, 2.797 - .011*i, .252)],
             [.009, size, size*1.06, size*.89, size*.44, .001], 1.38 - .18*i, 2.4*i)
    lock([(part, 2.991, .111), (part + .051, 3.022 + lift, .163),
          (.154, 3.005 + lift, .204), (.212, 2.948, .198), (.251, 2.904, .169),
          (.293, 2.918, .139), (.312, 2.944, .082)],
         [.012, .040, .046, .037, .025, .014, .001], 1.40, 1.2)
    lock([(part, 3.003, .075), (part - .032, 3.128 + lift, .080),
          (part - .092, 3.183 + lift, .072), (part - .161, 3.177 + lift, .057),
          (part - .192, 3.131 + lift, .052)], [.009, .024, .016, .009, .001], 1.30, .71)


def under_brim(hair, tone):
    """Separate the keeper's fringe from the brim and frame the ears with turned tips."""
    for side in (-1, 1):
        for k in range(4):
            x = side*(.013 + .034*k)
            z = .25 - .009*k
            tip = 2.781 + .018*sin(k*2.7 + side)
            path = [(x, 2.882, .113), (x, 2.914, z - .038), (x + .038*side, 2.86, z),
                    (x + .066*side, tip + .026, z - .007*k),
                    (x + .051*side, tip, z - .016*k)]
            tapered_lock(hair, path, [.010, .025, .027, .012, .001], tone*(1.18 + .19*cos(k)),
                         brush=hair_sheen(phase=k + side))
        for i in range(3):
            z = .093 - .065*i
            path = [(side*.158, 2.826, z), (side*.233, 2.826, z), (side*.277, 2.763, z - .014),
                    (side*.263, 2.732 - .023*i, z - .040), (side*.244, 2.677 - .019*i, z - .054),
                    (side*.287, 2.679 - .023*i, z - .075)]
            tapered_lock(hair, path, [.008, .033, .027, .023, .013, .001], tone*(1.34 - .13*i),
                         brush=hair_sheen(phase=side + 1.66*i))
