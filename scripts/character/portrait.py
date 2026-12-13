"""Draw Mira's expression on the same curved planes that give her a profile."""

from math import atan2, cos, exp, pi, sin, sqrt, tau

import numpy as np
from mathutils import Vector

from detail import ramp, sample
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
HEAD_SIDES = 84
SMILE_HEIGHT = 2.588
SHEET_MIDLINE = 326.7


def relief(x, y, spacing):
    def bump(cx, cy, w, h):
        return exp(-((abs(x)-cx)/w)**2 - ((y-cy)/h)**2)
    cheek = .012*bump(.126, 2.679, .072, .057)
    socket = -.014*bump(spacing, EYE_HEIGHT+.004, .069, .037)
    bridge = .024*bump(0, 2.692, .031, .063) - .009*bump(0, 2.744, .033, .031)
    tip = .032*bump(0, 2.657, .028, .021) + .007*bump(.022, 2.641, .016, .012)
    lips = (.011*bump(.01, SMILE_HEIGHT+.009, .036, .012) + .013*bump(0, SMILE_HEIGHT-.009, .035, .009)
            - .002*bump(0, 2.62, .014, .012))
    return cheek + socket + bridge + tip + lips


def plane(x, y, look):
    for a, b in zip(PROFILE, PROFILE[1:]):
        if a[0] <= y <= b[0]:
            t = (y-a[0])/(b[0]-a[0])
            w, d, z = (p+t*(q-p) for p,q in zip(a[1:4], b[1:4]))
            return z + d*sqrt(max(0, 1-(x/(w*look.jaw))**2)) + relief(x, y, look.eye_spacing)
    raise ValueError(f"Facial landmark outside the portrait: {y}")


def lash(part, look, guide, color):
    """Paint a tapered stroke along the lid, following the face at both edges."""
    rows = []
    for edge in (-1, 0, 1):
        tint = mix(color, look.skin, .32*abs(edge))
        row = []
        for x, center, width in guide:
            y = center + edge*width
            row.append(((x, y, plane(x, y, look)+.006), tint))
        rows.append(row if guide[-1][0] > guide[0][0] else row[::-1])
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
    amber = mix(amber, rgb("f4d18c"), .91*exp(-((v+.62+.07*sin(8*u))/.21)**2))
    amber = mix(amber, rgb("2a1b1a"), (radius-.76)*6)
    pigment = mix(amber, rgb("ecddc7"), (radius-.93)*9)
    pigment = mix(pigment, paint, .39 + .42*exp(-radius**4))
    pigment = mix(pigment, rgb("201518"), (.49-radius)*6)
    for dx, dy, size in [(-.009, .008, .0053), (.009, -.011, .0023)]:
        pigment = mix(pigment, rgb("fffae8"), 1.4*exp(-((x-dx)**2+(y-dy)**2)/size**2))
    return pigment


def eye(ink, look, side, sheet):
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
            pigment = iris(Vector(paint[j,i]), width*(t-side*pupil), delta, look) * (1-.34*v**4)
            row.append(((x, y, z), pigment))
        rows.append(row)
    ink.patch(rows)

    def lid(row, weight, tint, flick=()):
        # Start at the tear duct on both eyes, then continue past the outer corner.
        margin = heights[row, ::side]
        points = [(2*i/across-1, h, weight(i/across)) for i,h in enumerate(margin)]
        points.extend(flick)
        guide = [(center+side*t*width, height+y, w) for t,y,w in points]
        lash(ink, look, guide, tint)

    lid(-1, lambda u: .003 + .006*sin(2.1*u) + .0013*sin(16*u), rgb("1f1215"),
        [(1.07,.017,.005), (1.13,.02,.003), (1.23,.024,.0003)])
    lid(0, lambda u: .00035 + .0065*u**3, rgb("422128"))


def face_ink(look, sheet, sections, u, v):
    """Fit the illustration's separate ink marks to the local skin coordinates."""
    levels, widths = np.asarray(sections).T[:2]
    angle = tau*(u-.5)
    y = levels[-1] - v*(levels[-1]-levels[0])
    x = np.sin(angle)*np.interp(y, levels, widths)
    front = ramp(.06, .44, np.cos(angle))
    color = np.ones((*u.shape, 3))

    def wash(column, row, mask):
        # The wash is relative to bare skin in the drawing, not Mira's chosen dye.
        visible = mask*front
        inside = visible > 0
        ink = sample(sheet, column[inside], row[inside]) / [188, 123, 86]
        # Dark ink is nearly neutral in the drawing. Retain warm skin hues under pale dyes.
        ink = np.minimum(ink, ink[..., :1] + .083)
        color[inside] *= 1 + (np.clip(ink, .06, 1.6)-1)*visible[inside,None]

    # Sample the cheeks below the lower lids and the nose above the upper lip.
    col = SHEET_MIDLINE + 188*x
    row = 84 + 184*(EYE_HEIGHT-y)
    cheeks = ramp(88.7,91,row)*ramp(110,106,row)*ramp(32,26,abs(col-SHEET_MIDLINE))
    wash(col, row, cheeks*(.55 + .45*ramp(.092,.035,abs(x))))

    # Align the illustrated smile corners to the recipe, leaving the chin unpainted.
    t = x/.06
    scale = 185
    row = 114 + scale*(SMILE_HEIGHT-y) + (look.smile*scale-.7)*np.minimum(1, abs(t))**6
    mouth = ramp(1.38,1.05,abs(t))*ramp(108,111,row)*ramp(124,121,row)
    wash(SHEET_MIDLINE+11.7*t, row, mouth)

    # The swept fringe obscures one brow. Use the clear arc, never the hair above it.
    side = np.sign(x)
    out = (abs(x)-look.eye_spacing)/look.eye_width
    col = 345+8.5*out
    row = 82.9 + (EYE_HEIGHT-y)*196 + .34*side + .22*np.sin(out*3)
    upper = np.interp(col, [330,336,342,350,354,359], [83,78,77.5,76,76,78])
    mask = ramp(330,333,col)*ramp(355.5,353.5,col)*ramp(66,69,row)*ramp(upper+2,upper,row)
    wash(col, row, mask*(.75 + .25*ramp(79,75,row)))
    # Turn the jaw with a narrow stroke rather than a gradient across the whole cheek.
    rim = ramp(.91,.966,abs(np.sin(angle))) * ramp(2.69,2.53,y)
    return color*(1-.88*rim[...,None])


def split_ink(look, sheet, sections):
    """Leave a readable expression on the mesh even without its detail texture."""
    heights = np.asarray(sections)[:, 0]
    levels = (heights[-1]-heights)/(heights[-1]-heights[0])
    # The first column is the back seam. Repeat it so the last quad interpolates too.
    u, v = np.meshgrid(np.linspace(0, 1, HEAD_SIDES+1), levels)
    base = np.clip(face_ink(look, sheet, sections, u, v), .5, 1.)
    # Keep only broad tones on the triangles. Sharp detail belongs to the wash.
    base = .64*base + .18*(np.roll(base, -1, 1) + np.roll(base, 1, 1))

    def detail(u, v):
        # The renderer multiplies the atlas by the interpolated vertex tint. Divide it
        # out here or brows and lips would get two coats of ink.
        row = np.interp(v, levels[::-1], np.arange(len(levels))[::-1])
        interpolated = sample(base, u*HEAD_SIDES, row)
        paint = face_ink(look, sheet, sections, u, v)
        # Counter the softness of two bilinear samples on the tiny original marks.
        # The bottom of the chin is not adjacent to the crown in this island.
        padded = np.pad(paint, ((1, 1), (1, 1), (0, 0)), mode="edge")
        neighbors = padded[2:,1:-1] + padded[:-2,1:-1] + padded[1:-1,2:] + padded[1:-1,:-2]
        sharpen = .18*(4*paint-neighbors)
        wash = np.minimum(paint+sharpen, np.maximum(1., paint))/interpolated
        if not (np.isfinite(wash).all() and wash.min() >= 0 and wash.max() <= 255/128):
            raise ValueError(f"Facial ink outside detail range: {wash.min()} to {wash.max()}")
        return wash

    return base, detail


def portrait(look, sheet):
    """Build the head and return the matching dyeable skin panel for the atlas."""
    skin = Part("Complexion", "skin")
    ink = Part("Eyes and expression")
    face = look.skin

    def sculpt(point, color, angle, ring):
        x, y, _ = point
        if cos(angle) > 0:
            point.z += relief(x, y, look.eye_spacing)
            rose = exp(-((abs(x)-.136)/.056)**2 - ((y-2.672)/.04)**2)
            brow = exp(-((abs(x)-look.eye_spacing)/.075)**2 - ((y-2.776)/.035)**2)
            color = mix(color, rgb("bd5944"), .17*rose)
            color = mix(color, rgb("f2ad78"), .14*exp(-((y-2.64)/.15)**2 - (x/.085)**2))
            # The diagonal fringe casts a narrow shadow above her left eye.
            shade = min(1., max(0., (y-2.85-x*.52)/.028))*min(1., max(0., (-.028-x)/.03))
            nose = exp(-((x-.017)/.017)**2 - ((y-2.675)/.04)**2)
            color *= 1 - .15*brow - .19*shade - .055*nose
        # Turn the ink under the jaw, fading it out before it reaches the ear.
        underside = max(0., min(1., (2.628-y)/.11))
        color *= 1 - .49*underside*max(0., min(1., 1-cos(angle)*1.8))
        column = (round(angle/tau*HEAD_SIDES) + HEAD_SIDES//2) % HEAD_SIDES
        return point, color * Vector(base[ring, column])

    sections = []
    for a, b in zip(PROFILE, PROFILE[1:]):
        # Concentrate the fallback pigment samples around the lips and brows.
        rows = 6 if 2.54 < a[0] < 2.62 or 2.75 < a[0] < 2.82 else 4
        for i in range(rows):
            y, w, d, z, value = (p + (q-p) * i/rows for p, q in zip(a, b))
            sections.append((y, w*look.jaw, d, 0, z, value))
    base, detail = split_ink(look, sheet, sections)
    skin.loft(sections, face, HEAD_SIDES, sculpt, panel="skin")
    for s in (-1, 1):
        ear = s*.216*look.jaw
        skin.oval((ear, 2.683, .016), (.034, .062, .034), face)
        skin.oval((ear+s*.004, 2.688, .043), (.017, .032, .009), face*.69)
        ink.oval((ear+s*.012, 2.632, .044), (.006, .007, .007), look.gold)
        eye(ink, look, s, sheet)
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
    return (skin, ink), detail
