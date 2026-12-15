"""Linnea: a sunlit half-up cut, grey-blue eyes and a brass rangefinder pin."""

from math import cos, sin

import numpy as np
from detail import ramp, stroke
from kit_blowout import _lengths, _part, _ribbon
from portrait import SHEET_MIDLINE
from surface import Part, mix, rgb


def expression(x, y):
    dx = x - SHEET_MIDLINE
    span = abs(dx)
    t = (span - 18.) / 11
    brow = 71.4 - .66*t + np.where(t > 0, 2.26, .57)*t**2 - .22*np.sign(dx)
    ink = .96*stroke(y - brow, 1.14 - .44*np.clip(t, 0, 1)) * ramp(8., 14., span) * ramp(30., 24., span)
    ink += .25*stroke(y - 77.4 + t - .8*t**2, .54) * ramp(9., 16., span) * ramp(29., 23., span)
    warm = stroke(span - 18.5, 8.) * stroke(y - 96.2 + t, 4.9)
    lip = 114.35 - .023*dx**2 + .22*stroke(dx, 2.) - .20*np.tanh(dx/4.)
    smile = stroke(y - lip, .69) * ramp(13.2, 10.1, span)
    blush = .44*warm + .78*stroke(y - lip + .8, 1.26)*stroke(span - 3., 4.8)
    blush += .71*stroke(y - lip - 1.17, 1.34)*stroke(dx, 6.)
    wash = 1 - ink[..., None]*[.50, .59, .66] - blush[..., None]*[.05, .37, .33]
    wash -= smile[..., None]*[.50, .65, .59]
    for px, py in [(-18., 94.), (-14., 95.), (13., 94.), (16., 92.), (20., 94.)]:
        wash -= stroke(dx-px, .52)[..., None]*stroke(y-py, .57)[..., None]*[.11, .16, .18]
    wash += stroke(dx+1., 3.)[..., None]*stroke(y-115.6, .55)[..., None]*[.15, .16, .14]
    return np.maximum(0, wash)*[188, 123, 86]


def half_up(look, front, *, loose=False):
    crown = _part(look, swept=True)
    crown.binding = "body"
    locks = _lengths(look, front, not loose, gathered=not loose)
    pin = Part("Sea glass barrette", binding="pins")
    pearl = rgb("ffedd4")
    for s in (-1, 1):
        # Sweep from the temple into the clasp, not straight down past the ear.
        for k in range(4):
            dy = k*.012
            path = [(s*.064, 3.067+dy, .093), (s*.137, 3.014+dy, .078),
                    (s*.161, 2.98+dy, -.011), (s*.146, 2.945+dy, -.109),
                    (s*.098, 2.914+dy, -.169), (s*.009, 2.923+dy*.39, -.205)]
            _ribbon(crown, path, [.007, .021, .025, .026, .019, .011], look.hair*(.91+.06*k),
                    s+k, .52, head=(0., 2.97, -.016))
        # A pair of light tips turned in towards the point collar.
        if not loose:
            for k in range(3):
                path = [(s*.142, 2.977, .029), (s*.156, 2.88, .036), (s*.156, 2.749, .074)]
                for j in range(8):
                    t = j/7
                    y = 2.642 - t*(.247-.032*k+.019*s)
                    x = s*(.164 + .008*k - .048*t**3 + .008*sin(5*t))
                    path.append((x, y, max(.142, front(x, y, .056+.012*cos(4*t+k))[2])))
                _ribbon(locks, path, [.009, .021, .027, .030, .031, .031, .028, .023, .017, .011, .001],
                        mix(look.hair, pearl, .06*k), s+k, .39, head=(0., 2.97, -.016))
        crown.oval((s*.139, 2.846, .059), (.011, .012, .010), pearl, 12, 6)
        pin.stroke([(s*.002, 2.934, -.211), (s*.045, 2.954, -.211), (s*.07, 2.944, -.201),
                    (s*.048, 2.925, -.208), (s*.002, 2.934, -.211)], .004, look.gold)
    pin.oval((0., 2.935, -.212), (.015, .016, .009), rgb("7fc3c5"), 14, 6)
    return [crown, locks], [(pin,)]


def camera_pin(part, front, gold):
    """An enamel rangefinder with a raised lens, viewfinder and shutter."""
    x, y = -.129, 2.39
    _, _, z = front(x, y, .012)
    ink = rgb("243347")
    part.loft([(y+h, w, d, x, z, v) for h, w, d, v in
               [(-.026, .035, .006, .70), (-.022, .044, .014, 1.), (.014, .044, .014, .95),
                (.016, .044, .014, 1.4), (.024, .044, .013, 1.1)]], gold, 20)
    part.oval((x-.023, y+.026, z), (.009, .005, .006), ink)
    for radius, lift, color in [(.024, .014, ink), (.019, .019, gold), (.014, .022, rgb("28566c"))]:
        part.oval((x, y-.002, z+lift), (radius, radius, .006), color, 18, 7)
    part.oval((x-.005, y+.004, z+.028), (.004, .004, .002), rgb("f3fbff"))
