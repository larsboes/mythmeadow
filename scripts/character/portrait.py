"""Draw Mira's expression on the same curved planes that give her a profile."""

from math import atan2, cos, exp, pi, sin, sqrt

import numpy as np
from mathutils import Vector

from detail import sample
from surface import Part, mix, rgb


# Height, half-width, depth, centre and light. The chin turns under the lip rather
# than continuing the slope of the nose down into the neck.
PROFILE = [
    (2.47, .009, .024, .142, .12), (2.476, .029, .046, .146, .2),
    (2.486, .048, .063, .134, .98),
    (2.515, .095, .104, .095, 1.), (2.551, .146, .152, .046, 1.),
    (2.572, .168, .178, .032, 1.02), (2.595, .181, .191, .023, 1.03),
    (2.626, .194, .207, .01, 1.04), (2.668, .212, .216, .001, 1.04),
    (2.718, .236, .207, .011, 1.02), (2.762, .247, .208, .012, 1.),
    (2.812, .252, .225, 0, 1.04), (2.886, .257, .233, -.006, .98),
    (2.966, .224, .21, -.012, .81), (3.05, .156, .161, -.027, .76),
    (3.089, .04, .055, -.03, .67),
]
EYE_HEIGHT = 2.749
BRUSH_STEPS = 5


def relief(x, y, spacing):
    def bump(cx, cy, w, h):
        return exp(-((abs(x)-cx)/w)**2 - ((y-cy)/h)**2)
    cheek = .012*bump(.126, 2.679, .072, .057)
    socket = -.014*bump(spacing, EYE_HEIGHT+.004, .069, .037)
    bridge = .024*bump(0, 2.692, .031, .063) - .009*bump(0, 2.744, .033, .031)
    tip = .032*bump(0, 2.657, .028, .021) + .007*bump(.022, 2.641, .016, .012)
    lips = (.011*bump(.01, 2.597, .036, .012) + .013*bump(0, 2.579, .035, .009)
            - .002*bump(0, 2.62, .014, .012))
    return cheek + socket + bridge + tip + lips


def plane(x, y, look):
    for a, b in zip(PROFILE, PROFILE[1:]):
        if a[0] <= y <= b[0]:
            t = (y-a[0])/(b[0]-a[0])
            w, d, z = (p+t*(q-p) for p,q in zip(a[1:4], b[1:4]))
            return z + d*sqrt(max(0, 1-(x/(w*look.jaw))**2)) + relief(x, y, look.eye_spacing)
    raise ValueError(f"Facial landmark outside the portrait: {y}")


def brush(part, look, guide, color, lift=.0025, steps=BRUSH_STEPS):
    """Taper a brush mark along the skin, evaluating depth at both edges of the nib."""
    rows = []
    for edge in (-1, 0, 1):
        tint = mix(color, look.skin, .35*abs(edge))
        row = []
        for (x0, y0, w0), (x1, y1, w1) in zip(guide, guide[1:]):
            for i in range(steps):
                t = i/steps
                x = x0 + t*(x1-x0)
                y = y0 + t*(y1-y0) + edge*(w0+t*(w1-w0))
                row.append(((x, y, plane(x, y, look)+lift), tint))
        x, y, w = guide[-1]
        y += edge*w
        row.append(((x, y, plane(x, y, look)+lift), tint))
        rows.append(row if x > guide[0][0] else row[::-1])
    part.patch(rows)


# Follow the individual lid margins of the front drawing, from inner corner
# to temple. Only paint between those curves belongs to the eye, never skin or hair.
LIDS = {
    -1: [(316,86,86.4), (313,82,87.6), (308,80.8,87.7), (303,80.7,87), (300,81.4,84), (299,82,82.5)],
     1: [(337,86,86.4), (340,82.5,87.7), (345,80.6,87.8), (350,80,87), (354,80.6,84), (355,81,81.5)],
}


def eyelids(sheet, side, across, vertical, pupil):
    """Use the same lid traces to shape the opening and to sample the drawing."""
    x, top, bottom = np.asarray(LIDS[side]).T
    # Patch columns run left to right. The sample guides run from the nose outward.
    t = np.linspace(-1, 1, across+1)
    column = np.interp(t*side, [-1, pupil, 1], [x[0], x[2], x[-1]])
    v = np.linspace(0, 1, vertical+1)[:, None]
    lower = np.interp(column*side, x*side, bottom)
    upper = np.interp(column*side, x*side, top)
    row = lower*(1-v) + upper*v
    # Convert the downward pixel axis to local height and soften the tilt at the corners.
    height = (84-row)*.0064 - .002*t*side
    return sample(sheet, column, row)/255, height


def iris(paint, x, y, look):
    """Retain the illustration's variation but redraw details smaller than a source pixel."""
    u, v = x/.025, (y-.001)/.025
    radius = sqrt(u*u+v*v)
    angle = atan2(v, u)
    amber = look.iris*(.67-.46*v+.135*sin(angle*13))
    amber = mix(amber, rgb("f4d18c"), .75*exp(-((v+.62+.07*sin(8*u))/.2)**2))
    amber = mix(amber, rgb("2a1b1a"), (radius-.76)*6)
    pigment = mix(amber, rgb("eee2c9"), (radius-.94)*12)
    pigment = mix(pigment, paint, .36)
    pigment = mix(pigment, rgb("201518"), (.56-radius)*8)
    for dx, dy, size in [(-.009, .009, .0055), (.009, -.011, .0017)]:
        pigment = mix(pigment, rgb("fffae8"), 1.4*exp(-((x-dx)**2+(y-dy)**2)/size**2))
    return pigment


def eye(ink, skin, look, side, sheet):
    center = side*look.eye_spacing
    height, width = EYE_HEIGHT+.001*side, look.eye_width
    rows = []
    across, vertical = 48, 20
    pupil = -.04  # Fraction of the half-width toward the nose, on both eyes.
    paint, heights = eyelids(sheet, side, across, vertical, pupil)
    for j in range(vertical+1):
        row = []
        v = j/vertical
        for i in range(across+1):
            t = 2*i/across-1
            arch = max(0., 1-t*t)
            delta = heights[j,i]
            x, y = center + width*t, height + delta
            z = plane(x, y, look) + .002 + .006*arch*sin(v*pi)
            pigment = iris(Vector(paint[j,i]), width*(t-side*pupil), delta, look) * (1-.28*v**5)
            row.append(((x, y, z), pigment))
        rows.append(row)
    ink.patch(rows)

    def line(points, color, lift=.004, part=ink, steps=BRUSH_STEPS):
        guide = [(center+side*t*width, height+y, w) for t,y,w in points]
        brush(part, look, guide, color, lift, steps)

    # Stroke the same boundary as the white. The outer lash is heavier than the tear duct.
    def lid(row, weight, tint):
        heights_out = heights[row, ::side]
        points = [(2*i/across-1, h, weight(i/across)) for i,h in enumerate(heights_out)]
        line(points, tint, .006, steps=1)

    dark = rgb("1f1215")
    lid(-1, lambda u: .002 + .0056*sin(2.1*u), dark)
    lid(0, lambda u: .0003 + .0047*u**3, rgb("42252a"))
    line([(.76,.019,.002),(1,.017,.006),(1.19,.024,.0003)], dark, .006)
    line([(-1.22,.006,.0004),(-.86,.024,.004),(-.44,.032,.0035),
          (.09,.037,.0025),(.74,.033,.0004)], look.skin*.49, part=skin)
    line([(-1.45,-.013,.0003),(-1.39,.003,.004),(-1.28,.018,.006),(-1.11,.03,.004),(-.85,.034,.0003)],
         look.skin*.71, part=skin)
    arch = .002*side
    line([(-1.31,.031,.001),(-1.29,.035,.005),(-1.22,.04,.008),(-1.10,.043,.009),(-.59,.052,.009),
          (.23,.065+arch,.009),(.54,.068+arch,.008),(.76,.067,.006),
          (1.24,.055,.0004)], look.hair*.49)


def portrait(look, sheet):
    skin = Part("Complexion", "skin")
    ink = Part("Eyes and expression")
    face = look.skin

    def sculpt(point, color, angle, _):
        x, y, _ = point
        if cos(angle) > 0:
            point.z += relief(x, y, look.eye_spacing)
            rose = exp(-((abs(x)-.136)/.056)**2 - ((y-2.672)/.04)**2)
            brow = exp(-((abs(x)-look.eye_spacing)/.075)**2 - ((y-2.776)/.035)**2)
            color = mix(color, rgb("bd5944"), .17*rose)
            color = mix(color, rgb("f2ad78"), .14*exp(-((y-2.64)/.15)**2 - (x/.085)**2))
            # The diagonal fringe casts a narrow shadow above her left eye.
            shade = min(1., max(0., (y-2.85-x*.52)/.028))*min(1., max(0., (-.028-x)/.03))
            warm = .2*brow + .11*exp(-((y-2.558)/.01)**2 - (x/.036)**2)
            nose = exp(-((x-.017)/.017)**2 - ((y-2.675)/.04)**2)
            color *= 1 - warm - .11*shade - .08*nose
        # Turn the ink under the jaw, fading it out before it reaches the ear.
        underside = max(0., min(1., (2.628-y)/.11))
        color *= 1 - .43*underside*max(0., min(1., 1-cos(angle)*1.8))
        rim = min(1., max(0., (.41-abs(cos(angle)))/.19))
        color *= 1 - .68*rim*min(1., max(0., (2.69-y)/.145))
        return point, color

    sections = []
    for a, b in zip(PROFILE, PROFILE[1:]):
        for i in range(4):
            y, w, d, z, value = (p + (q-p) * i/4 for p, q in zip(a, b))
            sections.append((y, w*look.jaw, d, 0, z, value))
    skin.loft(sections, face, 84, sculpt, panel="skin")
    for s in (-1, 1):
        ear = s*.216*look.jaw
        skin.oval((ear, 2.683, .016), (.034, .062, .034), face)
        skin.oval((ear+s*.004, 2.688, .043), (.017, .032, .009), face*.69)
        ink.oval((ear+s*.012, 2.632, .044), (.006, .007, .007), look.gold)
        eye(ink, skin, look, s, sheet)
        brush(skin, look, [(s*.007,2.636,.0005),(s*.011,2.64,.005),(s*.017,2.643,.004),
                           (s*.02,2.644,.0005)], face*.48)
    brush(skin, look, [(-.006,2.662,.001),(-.002,2.664,.004),(.002,2.664,.001)], rgb("f3b77f"))
    half_smile = .06
    arc = [(half_smile*t, 2.588 + look.smile*abs(t)**6 + .0007*cos(9*t) + .0012*t)
           for t in [-1,-.96,-.87,-.77,-.47,-.22,0.,.22,.47,.77,.87,.96,1]]
    brush(skin, look, [(x, y-.004, .001+.006*(1-(x/half_smile)**2)) for x,y in arc], rgb("ba7754"))
    brush(skin, look, [(x, y, .0023 + .002*exp(-((abs(x)-.055)/.004)**2)) for x,y in arc], rgb("784030"), .004)
    brush(skin, look, [(-.023,2.561,.0004),(-.012,2.558,.003),(0,2.557,.0035),
                       (.012,2.558,.003),(.023,2.561,.0004)], rgb("764032"))
    for part in (skin, ink):
        part.fit_head(look.head_scale)

    def neck(point, pigment, angle, i):
        # Follow the jaw with two edge loops so the shadow stays smooth in profile.
        if i in (3, 4):
            point.y += .047*abs(sin(angle))
        return point, pigment

    skin.loft([(2.48, .083, .081, 0, 0, .79), (2.602, .079, .102, 0, .006, .98),
               (2.652, .066, .085, 0, .004, 1.02), (2.687, .063, .079, 0, .003, 1.02),
               (2.705, .063, .079, 0, .003, .76), (2.762, .065, .08, 0, .002, .68),
               (2.815, .069, .084, 0, .006, .78)], face, 40, neck)
    return skin, ink
