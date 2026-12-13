"""Draw Mira's expression on the same curved planes that give her a profile."""

from math import cos, exp, pi, sin, sqrt, tau

import numpy as np
from mathutils import Vector

from detail import artwork, ramp, sample
from surface import Part, mix, rgb


# Height, half-width, depth, centre and light. The chin turns under the lip rather
# than continuing the slope of the nose down into the neck.
PROFILE = [
    (2.478, .009, .021, .14, .12), (2.483, .019, .035, .141, .27),
    (2.49, .032, .053, .135, .9), (2.501, .053, .076, .12, 1.),
    (2.521, .088, .118, .08, 1.), (2.545, .125, .151, .046, 1.),
    (2.568, .154, .171, .032, 1.02), (2.595, .177, .187, .024, 1.03),
    (2.626, .197, .204, .012, 1.04), (2.668, .218, .215, .002, 1.04),
    (2.718, .238, .208, .011, 1.02), (2.762, .247, .208, .012, 1.),
    (2.812, .252, .225, 0, 1.04), (2.886, .257, .233, -.006, .98),
    (2.966, .224, .21, -.012, .81), (3.05, .156, .161, -.027, .76),
    (3.089, .04, .055, -.03, .67),
]
EYE_HEIGHT = 2.749
HEAD_SIDES = 84
SMILE_HEIGHT = 2.59
SMILE_HALF_WIDTH = .06
SHEET_MIDLINE = 326.7


def face_plate(path):
    """Sample the SVG export in its viewBox coordinates, not in raster pixels."""
    left, top, width, height = 286, 44, 82, 92
    scale = 12
    pixels = artwork(path, width*scale, height*scale)

    # A texel on the face covers several source pixels. Filter across the ink
    # edge before sampling so fine strokes don't break into isolated flecks.
    for axis in (0, 1):
        rows = np.moveaxis(pixels, axis, 0)
        rows[1:-1] = (rows[:-2] + 2*rows[1:-1] + rows[2:])*.25

    def paint(x, y):
        col, row = (x-left)*scale-.5, (y-top)*scale-.5
        if ((col < 0) | (col > pixels.shape[1]-1) | (row < 0) | (row > pixels.shape[0]-1)).any():
            raise ValueError("Facial mark outside the illustration")
        return sample(pixels, col, row)

    return paint


def relief(x, y, spacing):
    def bump(cx, cy, w, h):
        return exp(-((abs(x)-cx)/w)**2 - ((y-cy)/h)**2)
    cheek = .019*bump(.124, 2.679, .075, .068)
    socket = -.014*bump(spacing, EYE_HEIGHT+.004, .069, .037)
    bridge = .021*bump(0, 2.692, .029, .063) - .009*bump(0, 2.744, .033, .031)
    tip = .027*bump(0, 2.657, .028, .024) + .007*bump(.022, 2.641, .016, .012)
    lips = (.014*bump(.01, SMILE_HEIGHT+.012, .04, .011) + .012*bump(0, SMILE_HEIGHT-.014, .04, .01)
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


# Follow the individual lid margins in SVG viewBox units, from inner corner
# to temple. Only paint between those curves belongs to the eye, never skin or hair.
LIDS = {
    -1: [(316,86,86.4), (313,82.25,87.45), (308,80.5,88), (303,80.6,86.9), (300,81.4,84.6), (299,82,82.5)],
     1: [(337,86,86.4), (340,82.45,87.4), (345,80.45,88.05), (350,80,86.95), (354,80.6,83.8), (355,81,81.5)],
}


def eyelids(sheet, look, side, across, vertical, pupil):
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
    # Round off the corners between landmarks without moving the tear duct or outer tip.
    height = (84-row)*.00625 - .0033*t*side
    height[:, 1:-1] = (height[:, :-2] + 2*height[:, 1:-1] + height[:, 2:])/4
    # Recolor the amber ring without tinting the whites, pupils or glints.
    paint = sheet(column, row)/255
    radius = np.hypot(column-x[2], row-84)
    amber = ramp(1.7,2.4,radius)*ramp(4.2,3.6,radius)*ramp(.8,.52,paint.min(axis=2))
    tint = np.asarray(look.iris)*255 / [166, 112, 55]  # Base hazel pigment in the drawing.
    return np.minimum(1, paint*(1 + amber[..., None]*(tint-1))), height


def eye(ink, look, side, sheet):
    center = side*look.eye_spacing
    height, width = EYE_HEIGHT+.001*side, look.eye_width
    rows = []
    across, vertical = 48, 20
    pupil = -.04  # Fraction of the half-width toward the nose, on both eyes.
    paint, heights = eyelids(sheet, look, side, across, vertical, pupil)
    for j in range(vertical+1):
        row = []
        v = j/vertical
        for i in range(across+1):
            t = 2*i/across-1
            arch = max(0., 1-t*t)
            delta = heights[j,i]
            x, y = center + width*t, height + delta
            z = plane(x, y, look) + .002 + .006*arch*sin(v*pi)
            pigment = Vector(paint[j,i]) * (1-.14*v**4)
            # Keep the whites bright around the pupil, not at the tear ducts.
            inner = max(0., -side*t)
            pigment = mix(pigment, look.skin, .74*(1-v)**5)
            pigment = mix(pigment, look.skin, .54*inner**3)
            row.append(((x, y, z), pigment))
        rows.append(row)
    ink.patch(rows)

    def lid(row, weight, tint, flick=(), start=0):
        # Measure the start of each stroke from the tear duct toward the temple.
        margin = heights[row, ::side]
        points = [(2*i/across-1, h, weight(i/across)) for i,h in enumerate(margin) if i/across >= start]
        points.extend(flick)
        guide = [(center+side*t*width, height+y, w) for t,y,w in points]
        lash(ink, look, guide, tint)

    lid(-1, lambda u: .00125 + .0081*sin(1.91*u) + .00075*sin(15*u), rgb("1f1215"),
        [(1.062,.016,.0061), (1.14,.02,.0043), (1.27,.028,.0003)])
    # Let the lower lid fade into the cheek under the iris.
    lid(0, lambda u: .0055*u**5 + .0024*exp(-((u-.79)/.125)**2), rgb("492525"), start=.61)


def face_light(x, y, look):
    """Paint the planes of the face in head space so the shadows turn with Mira."""
    dx = (abs(x)-look.eye_spacing)/look.eye_width
    dy = y-EYE_HEIGHT
    # Keep a bright plane over the cheekbone just below the socket.
    socket = np.exp(-(.69*dx)**4 - ((dy-.026-.011*dx)/.031)**2)
    outer = ramp(.135,.18,abs(x))*ramp(2.608,2.733,y)
    cheek = np.exp(-((abs(x)-.114)/.079)**2 - ((dy+.062-.008*dx)/.033)**2)
    lid = np.exp(-((dy+.026-.005*dx)/.009)**2 - (dx/.78)**4)
    # Let the fringe and nose cast tapered shapes with a narrow penumbra.
    fringe = ramp(.081,.087,dy-.43*x-.98*x*x)*ramp(.009,-.038,x)
    wisp = ramp(.013,.008,abs(x+.055-.72*(dy-.04)))*ramp(.032,.077,dy)*ramp(.161,.145,dy)
    temple = ramp(.117,.127,x+.085*dy+1.86*dy**2)*ramp(-.046,.042,dy)
    bridge = (ramp(.007,.014,x)*ramp(.032,.026,x+.235*(dy+.096))
              * ramp(-.024,-.064,dy)*ramp(-.112,-.104,dy-.33*x))
    tip = np.exp(-(x/.029)**2 - ((dy+.112)/.009)**2)
    lip = np.exp(-(x/.027)**2 - ((y-SMILE_HEIGHT+.031)/.009)**2)
    dimple = np.exp(-((abs(x)-SMILE_HALF_WIDTH)/.009)**2 - ((y-SMILE_HEIGHT-look.smile)/.008)**2)
    shadow = (.18*socket + .058*outer + .205*fringe + .155*temple + .12*wisp
              + .046*bridge + .087*tip + .12*lip + .048*lid + .085*dimple)
    return 1 - shadow[..., None]*[.84, 1., 1.04] + cheek[..., None]*[.061, .044, .029]


def face_ink(look, sheet, sections, u, v):
    """Fit the illustration's separate ink marks to the local skin coordinates."""
    levels, widths = np.asarray(sections).T[:2]
    angle = tau*(u-.5)
    y = levels[-1] - v*(levels[-1]-levels[0])
    x = np.sin(angle)*np.interp(y, levels, widths)
    front = ramp(.06, .44, np.cos(angle))
    color = 1 + (face_light(x, y, look)-1)*front[..., None]

    def wash(column, row, mask):
        # The wash is relative to bare skin in the drawing, not Mira's chosen dye.
        visible = mask*front
        inside = visible > 0
        ink = sheet(column[inside], row[inside]) / [188, 123, 86]
        # Dark ink is nearly neutral in the drawing. Retain warm skin hues under pale dyes.
        ink = np.minimum(ink, ink[..., :1] + .083)
        color[inside] *= 1 + (np.clip(ink, .06, 1.6)-1)*visible[inside,None]

    # Sample the cheeks below the lower lids and the nose above the upper lip.
    col = SHEET_MIDLINE + 188*x
    row = 84 + 184*(EYE_HEIGHT-y)
    cheeks = ramp(88.7,91,row)*ramp(110,106,row)*ramp(28,24,abs(col-SHEET_MIDLINE))
    wash(col, row, cheeks*(.55 + .45*ramp(.092,.035,abs(x))))

    # Align the illustrated smile corners to the recipe, leaving the chin unpainted.
    t = x/SMILE_HALF_WIDTH
    scale = 185
    row = 114 + scale*(SMILE_HEIGHT-y) + (look.smile*scale-.7)*np.minimum(1, abs(t))**6
    mouth = ramp(1.38,1.05,abs(t))*ramp(108,111,row)*ramp(124,121,row)
    wash(SHEET_MIDLINE+11.7*t, row, mouth)

    # Each brow has its own arch. Stop above the upper lash on the plate.
    side = np.sign(x)
    out = (abs(x)-look.eye_spacing)/look.eye_width
    col = np.where(x < 0, LIDS[-1][2][0], LIDS[1][2][0]) + side*8.5*out
    row = 83.3 + (EYE_HEIGHT-y)*205 + .38*side
    upper = np.interp(out, [-1.9,-1.15,-.6,.6,1.3,1.8], [86,83,80,78.5,79,79])
    mask = ramp(-1.95,-1.62,out)*ramp(1.65,1.31,out)*ramp(65,68,row)*ramp(upper,upper-1,row)
    wash(col, row, mask)
    # Widen the stroke in UV space as the rings narrow so the outline reaches the chin.
    edge = .975 - .29*ramp(2.55,2.48,y)**2
    rim = ramp(edge,.998,abs(np.sin(angle))) * ramp(2.676,2.538,y)
    return color*(1-.64*rim[...,None])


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
        wash = paint/interpolated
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
            color = mix(color, rgb("bd5944"), .205*rose)
            color = mix(color, rgb("f2ad78"), .14*exp(-((y-2.64)/.15)**2 - (x/.085)**2))
        # Turn the ink under the jaw, fading it out before it reaches the ear.
        underside = max(0., min(1., (2.628-y)/.11))
        color *= 1 - .36*underside*max(0., min(1., 1-cos(angle)*1.8))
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
        ear = s*.227*look.jaw
        skin.oval((ear, 2.683, .043), (.034, .057, .037), face*.92)
        fold = [(ear+s*dx, 2.684+dy, z) for dx, dy, z in
                [(-.006, .008, .08), (.009, .032, .074), (.021, .016, .073),
                 (.012, -.007, .078), (.002, -.016, .079), (.006, -.027, .076)]]
        skin.stroke(fold, [.001, .003, .0025, .004, .006, .001], face*.47)
        ink.oval((ear+s*.008, 2.638, .067), (.006, .007, .007), look.gold)
        eye(ink, look, s, sheet)
    for part in (skin, ink):
        part.fit_head(look.head_scale)

    def neck(point, pigment, angle, i):
        # Lift the shadow boundary at the sides without folding the next ring
        # back through it. Neck coordinates are already in fitted head space.
        if i in (3, 4, 5):
            point.y += .046*(sqrt(.01+sin(angle)**2)-.1)
        return point, pigment

    skin.loft([(2.48, .083, .081, 0, 0, .79), (2.602, .079, .102, 0, .006, .98),
               (2.652, .066, .085, 0, .004, 1.02), (2.7, .063, .079, 0, .003, 1.02),
               (2.705, .063, .079, 0, .003, .64), (2.749, .064, .08, 0, .003, .53),
               (2.799, .068, .083, 0, .005, .42), (2.815, .069, .084, 0, .006, .64)], face, 40, neck)
    return (skin, ink), detail
