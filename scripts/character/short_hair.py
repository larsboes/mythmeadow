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
    """Raise the long side from the hairline, then roll it across the part and back."""
    for side in (-1, 1):
        reach = .204 - side*part
        count = round(reach/.038) + 1
        for k in range(count):
            t = (k+.2)/count
            phase = 2.4*k + side
            x = part + side*reach*t
            wave = sin(phase)
            z = .197 - 1.64*x*x + .009*wave
            root = 2.928 - .038*t + .018*cos(phase)
            top = 3.101 + lift + .154*reach - .089*t*t + .011*wave
            turn = side*reach*t*(1-t)*.66
            path = [(x*.85, root, z-.065), (x, root+.022, z+.004),
                    (x+.26*turn+wind*.4, root+.070, z+.019), (x+.63*turn+wind*.8, top-.039, z-.012),
                    (x+turn+wind, top, .082-.020*t), (x+turn+wind*1.1, top-.023, -.013),
                    (x*.92+turn+wind, 3.086-.064*t*t, -.12),
                    (x*.83+turn*.65, 3.003-.075*t*t, -.202+.058*t*t),
                    (x*.70+turn*.42, 2.884+.043*wave, -.227+.062*t*t)]
            tapered_lock(hair, path, [.016, .029, .037, .042, .043, .043, .046, .032, .002],
                         tone*(1.17+.19*wave), depth=.74, steps=3, brush=combed(phase))
            # The raised edge trails the turn instead of striping the whole crown.
            ridge = [(px+.008*side, py+dy, pz+dz) for (px, py, pz), dy, dz in zip(
                path[1:8], (0., .013, .024, .031, .031, .027, 0.),
                (.008, .025, .023, .008, -.005, -.022, 0.), strict=True)]
            tapered_lock(hair, ridge, [.003, .008, .013, .012, .009, .004, .001],
                         tone*(1.51+.19*wave), brush=combed(phase+.6))

    temples(hair, tone)


def temples(hair, tone):
    """Comb short overlapping layers flat against the temples, above the ears."""
    for side in (-1, 1):
        for j in range(5):
            y = 2.816+.037*j
            outer = .247-.001*j*j
            path = [(side*.145, y+.034, .084), (side*.207, y+.055, .118),
                    (side*outer, y+.048, .052), (side*(outer+.006), y+.015, -.045),
                    (side*.214, y-.018, -.124), (side*.157, y-.054, -.185)]
            tapered_lock(hair, path, [.012, .026, .029, .026, .016, .002],
                         tone*(.98+.11*cos(j)), depth=.68, brush=combed(j+side))
        tapered_lock(hair, [(side*.190, 2.876, .040), (side*.235, 2.83, .088),
                            (side*.233, 2.758, .084), (side*.217, 2.693, .066)],
                     [.014, .029, .023, .005], tone*.96, brush=combed(side))


def under_brim(hair, tone):
    """Tuck the hair back under the straw hat and leave the forehead clear."""
    for side in (-1, 1):
        for i in range(3):
            z = .093 - .065*i
            path = [(side*.158, 2.826, z), (side*.233, 2.826, z), (side*.261, 2.763, z - .014),
                    (side*.253, 2.732 - .023*i, z - .040), (side*.238, 2.677 - .019*i, z - .054),
                    (side*.248, 2.653 - .023*i, z - .095)]
            tapered_lock(hair, path, [.008, .033, .027, .023, .013, .001], tone*(1.43 - .13*i),
                         brush=combed(side + 1.66*i))
