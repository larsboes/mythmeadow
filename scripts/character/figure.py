"""Mira's arm line, relaxed hands and fitted torso in the shared rest pose."""

from math import cos, sin

from surface import Part


# Height, horizontal center, half-width, depth, forward center and light of the bare arm at each landmark. A sleeve
# follows the same line as the skin it replaces, including at the rolled cuff.
ARM = [
    (1.63, .505, .019, .042, .019, .87), (1.655, .504, .026, .054, .016, 1.),
    (1.69, .497, .031, .051, .014, 1.07), (1.722, .486, .031, .043, .01, 1.02),
    (1.744, .479, .030, .036, .008, .98), (1.786, .463, .031, .035, .006, 1.04),
    (1.853, .433, .037, .043, .002, 1.05), (1.953, .383, .053, .059, -.004, 1.04),
    (2.03, .349, .061, .065, -.011, .99), (2.084, .330, .058, .06, -.014, .94),
    (2.126, .315, .049, .054, -.016, .86), (2.163, .304, .05, .06, -.019, .98),
    (2.215, .288, .055, .065, -.014, 1.01), (2.317, .268, .066, .077, -.006, 1.06),
    (2.405, .254, .068, .081, 0, .98), (2.473, .245, .075, .086, 0, 1.05),
    (2.524, .235, .072, .077, .001, 1.12), (2.56, .221, .059, .062, .002, 1.08),
    (2.586, .201, .034, .039, .001, 1.), (2.596, .186, .009, .014, 0, .98),
]

ROLL = next(i for i, row in enumerate(ARM) if row[0] >= 2.084)

# Waist to neck. Garment ease is applied before shaping folds and openings.
TORSO = [
    (1.979,.209,.15,0,0,.7), (2.03,.203,.146,0,0,.89), (2.071,.201,.148,0,.002,1.04),
    (2.135,.173,.132,0,0,.97), (2.217,.164,.132,0,.004,1.04), (2.35,.20,.166,0,.019,1.08),
    (2.457,.226,.173,0,.021,1.13), (2.541,.245,.143,0,.008,1.06), (2.602,.199,.111,0,0,.99),
    (2.66,.064,.072,0,0,.81),
]


def arms(look, *, rolled=False):
    skin = Part("Arms and hands", "skin", "arm")
    for side in (-1, 1):
        def anatomy(p, color, a, i):
            # Turn the forearm inwards at the wrist and pick out the elbow.
            light = 1 + .056*sin(2*a)*side - .065*cos(3*a)*sin(i*.46)
            if i == ROLL+1:
                p.z -= .01*max(0., -cos(a))**4
            if rolled:
                light *= 1 - .34*max(0, i-ROLL+2)
            return p, color*light

        rows = [(y,w,d,side*x,z,value) for y,x,w,d,z,value in ARM]
        skin.loft(rows[:ROLL+1] if rolled else rows, look.skin, 20, anatomy)
        hand(skin, look.skin, side)
    return skin


def hand(skin, tone, side):
    """Turn the palm toward the thigh. Stagger the knuckles and curl each fingertip."""
    def path(points):
        return [(side*x,y,z) for x,y,z in points]

    skin.stroke(path([(.485,1.718,.031),(.475,1.68,.057),(.457,1.644,.075),
                      (.453,1.613,.078),(.456,1.605,.076)]), [.021,.021,.015,.011,.004], tone, sides=9)
    for i, (length, curl) in enumerate([(.11,.022),(.127,.03),(.12,.035),(.099,.04)]):
        z = .054 - .025*i
        x = .503 + .006*sin(i*1.3)
        y = 1.653 - length
        radius = .014 - .00055*i
        skin.stroke(path([(x,1.66,z),(x+.009,1.622,z+.003),(x+.004,y+.048,z+.004),
                          (x-curl*.51,y+.015,z+.009),(x-curl,y,z+.014),(x-curl-.004,y,z+.014)]),
                    [radius*k for k in (1.,1.02,.91,.85,.67,.26)], tone*(1.025-.044*i), sides=8)
        skin.stroke(path([(x-.009,1.721,.012+.55*(z-.012)),(x+.016,1.675,z*.86),(x+.014,1.651,z)]),
                    [.001,.003,.001], tone*1.08, sides=5)
