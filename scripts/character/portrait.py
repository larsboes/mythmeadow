"""Draw Mira's expression on the same curved planes that give her a profile."""

from collections.abc import Callable
from dataclasses import dataclass
from itertools import pairwise
from math import cos, exp, pi, sin, sqrt, tau

import numpy as np
from detail import artwork, ramp, sample
from figure import neckline
from mathutils import Vector
from surface import Part, mix, rgb

# Height, half-width, depth, centre and light. The chin turns under the lip rather
# than continuing the slope of the nose down into the neck.
PROFILE = [
    (2.488, .006, .021, .14, .22), (2.49, .021, .033, .142, .46),
    (2.495, .039, .05, .136, .94), (2.503, .066, .086, .107, 1.),
    (2.514, .091, .115, .082, 1.), (2.528, .118, .142, .056, 1.),
    (2.545, .143, .164, .033, 1.), (2.567, .168, .187, .017, 1.02),
    (2.595, .193, .205, .008, 1.03), (2.626, .212, .215, .001, 1.04),
    (2.668, .229, .215, .002, 1.04), (2.718, .243, .208, .011, 1.02),
    (2.762, .247, .208, .012, 1.),
    (2.812, .252, .225, 0, 1.04), (2.886, .257, .233, -.006, .98),
    (2.966, .224, .21, -.012, .81), (3.05, .156, .161, -.027, .76),
    (3.089, .04, .055, -.03, .67),
]
EYE_HEIGHT = 2.749
HEAD_SIDES = 84
SMILE_HEIGHT = 2.59
SMILE_HALF_WIDTH = .056
SHEET_MIDLINE = 326.7


@dataclass(frozen=True)
class FacePlate:
    features: Callable
    eyes: Callable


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

    return FacePlate(paint, paint)


def relief(x, y, spacing, feminine=0., masculine=0.):
    def bump(cx, cy, w, h):
        return exp(-((abs(x)-cx)/w)**2 - ((y-cy)/h)**2)
    cheek = .028*bump(.116, 2.668, .081, .071)
    socket = -.014*bump(spacing, EYE_HEIGHT+.004, .069, .037)
    bridge = .018*bump(0, 2.692, .032, .062) - .009*bump(0, 2.744, .033, .031)
    tip = .024*bump(0, 2.657, .029, .028) + .008*bump(.021, 2.641, .017, .013)
    lips = (.011*bump(.012, SMILE_HEIGHT+.011, .044, .014) + .013*bump(0, SMILE_HEIGHT-.012, .039, .013)
            - .002*bump(0, 2.62, .014, .012))
    if feminine:
        # Carry the brow into the bridge and turn the tip back before the upper lip.
        cheek += .0042*feminine*bump(.116, 2.670, .085, .081)
        bridge += .0035*feminine*bump(.037, 2.795, .068, .031) - .002*bump(0, 2.729, .046, .044)
        tip = (.019*bump(0, 2.654, .030, .022) + .008*bump(.024, 2.643, .018, .013)
               - .004*bump(0, 2.627, .025, .010))
        # The lower lip sits a little behind the upper one. Blend its shadow into a rounded chin.
        lips = (.008*bump(0, 2.593, .057, .034) + .006*feminine*bump(.009, 2.601, .036, .012)
                + .005*feminine*bump(0, 2.579, .035, .012) - .003*bump(0, 2.561, .042, .011)
                + .009*bump(0, 2.531, .068, .022))
    if masculine:
        # A brow ridge over each eye, a filled bridge root for a straight profile, flatter cheeks and a forward chin.
        brow = .009*bump(.062, 2.796, .08, .02) + .004*bump(0, 2.79, .045, .02)
        root = .008*bump(0, 2.734, .030, .047) + .004*bump(0, 2.667, .033, .031)
        flat = -.004*bump(.116, 2.668, .081, .071)
        chin = .008*bump(0, 2.525, .066, .035)
        return cheek + socket + bridge + tip + lips + masculine*(brow + root + flat + chin)
    return cheek + socket + bridge + tip + lips


def jaw_width(look, y):
    """Taper just the chin, keeping the cheek plane and the eye sockets in register."""
    base = look.jaw * (1-(1-look.chin)*max(0., (2.615-y)/.127)**1.45)
    if look.feminine_face:
        # Softly round the lower jaw-to-chin transition without pinching the cheekbones.
        jaw_t = max(0., (2.635-y)/.147)
        soften = 1. - .032*look.feminine_face*jaw_t*(1. - .45*jaw_t)
        return base * soften
    if look.masculine_face:
        # Square the jaw angle under the ears; the chin keeps its own taper.
        return base * (1 + .05*look.masculine_face*exp(-((y-2.6)/.035)**2))
    return base


def plane(x, y, look):
    for a, b in pairwise(PROFILE):
        if a[0] <= y <= b[0]:
            t = (y-a[0])/(b[0]-a[0])
            w, d, z = (p+t*(q-p) for p,q in zip(a[1:4], b[1:4]))
            return z + d*sqrt(max(0, 1-(x/(w*jaw_width(look,y)))**2)) + relief(x, y, look.eye_spacing, look.feminine_face, look.masculine_face)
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
    height = (84-row)*.00644 - .0038*t*side
    # Open the lids around the pupil, not around the slanted corner line.
    height += (look.eye_opening-1)*((84-row)*.00644-.034*t*side)
    # Round off the corners of the traced segments without moving the canthi.
    for _ in range(6):
        height[:, 1:-1] = (height[:, :-2] + 2*height[:, 1:-1] + height[:, 2:])/4
    # Recolor the amber ring without tinting the whites, pupils or glints.
    paint = sheet.eyes(column, row)/255
    radius = np.hypot(column-x[2], row-84)
    amber = ramp(1.7,2.4,radius)*ramp(4.2,3.6,radius)*ramp(.8,.52,paint.min(axis=2))
    tint = np.asarray(look.iris)*255 / [166, 112, 55]  # Base hazel pigment in the drawing.
    return np.minimum(1, paint*(1 + amber[..., None]*(tint-1))), height


def eye(ink, look, side, sheet):
    center = side*look.eye_spacing
    height, width = EYE_HEIGHT+.0017*side, look.eye_width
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
            pigment = mix(pigment, look.skin, .72*inner**3)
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

    if look.feminine_face:
        f = look.feminine_face
        lid(-1, lambda u: (.00105 + .0096*sin(2.42*u)**1.55 + .00062*sin(15*u)) * (1 + .14*f), rgb("1a0e12"),
            [(1.06,.0145,.0050*(1+.12*f)), (1.14,.019,.0030*(1+.1*f)), (1.24,.027,.0003)])
        lid(0, lambda u: (.0040*u**5.5 + .0016*exp(-((u-.78)/.14)**2)) * (1 + .1*f), rgb("5f3434"), start=.56)
    elif look.masculine_face:
        # Keep the upper lid close to the eye without a projecting lash at the temple.
        lid(-1, lambda u: .0009 + .0047*sin(2.76*u)**1.4, rgb("2d1b19"))
        lid(0, lambda u: .0018*u**3, rgb("764a39"), start=.45)
    else:
        lid(-1, lambda u: .00085 + .0082*sin(2.42*u)**1.6 + .00051*sin(15*u), rgb("1f1215"),
            [(1.06,.014,.0043), (1.13,.017,.0025), (1.22,.024,.0003)])
        # Let the lower lid fade into the cheek under the iris.
        lid(0, lambda u: .0037*u**6 + .0013*exp(-((u-.79)/.132)**2), rgb("693937"), start=.61)


def face_light(x, y, look):
    """Paint the planes of the face in head space so the shadows turn with Mira."""
    dx = (abs(x)-look.eye_spacing)/look.eye_width
    dy = y-EYE_HEIGHT
    # Keep a bright plane over the cheekbone just below the socket.
    socket = np.exp(-(.69*dx)**4 - ((dy-.026-.011*dx)/.031)**2)
    outer = ramp(.135,.18,abs(x))*ramp(2.608,2.733,y)
    cheek = np.exp(-((abs(x)-.112)/.067)**2 - ((dy+.071-.011*dx)/.048)**2)
    lid = np.exp(-((dy+.026-.005*dx)/.009)**2 - (dx/.78)**4)
    # Let the fringe and nose cast tapered shapes with a narrow penumbra.
    fringe = ramp(.081,.087,dy-.43*x-.98*x*x)*ramp(.009,-.038,x)
    wisp = ramp(.013,.008,abs(x+.055-.72*(dy-.04)))*ramp(.032,.077,dy)*ramp(.161,.145,dy)
    temple = ramp(.117,.127,x+.085*dy+1.86*dy**2)*ramp(-.046,.042,dy)
    if look.fringe_shadow not in ("side", "center", "clear"):
        raise ValueError(f"Unknown fringe shadow: {look.fringe_shadow}")
    if look.fringe_shadow != "side":
        fringe = ramp(.109,.15,dy+.91*x*x)
        wisp = np.exp(-((x+.036-.28*dy)/.014)**2)*ramp(.01,.088,dy)*ramp(.18,.13,dy)
    if look.fringe_shadow == "clear":
        wisp = temple = 0.
    bridge = (ramp(.007,.014,x)*ramp(.032,.026,x+.235*(dy+.096))
              * ramp(-.024,-.064,dy)*ramp(-.112,-.104,dy-.33*x))
    tip = np.exp(-(x/.029)**2 - ((dy+.112)/.009)**2)
    lip = np.exp(-((x+.002)/.022)**2 - ((y-SMILE_HEIGHT+.027)/.007)**2)
    corner = SMILE_HEIGHT + look.smile + look.smirk*(x > 0)
    dimple = np.exp(-((abs(x)-SMILE_HALF_WIDTH)/.009)**2 - ((y-corner)/.008)**2)
    # Turn each cheek into the jaw below the smile. Keep the center of the chin in light.
    hollow = np.exp(-((abs(x)-.137)/.055)**2 - ((dy+.139-.021*dx)/.037)**2)
    chin = np.exp(-(x/.05)**2 - ((dy+.22)/.025)**2)
    shadow = (.164*socket + .067*outer + .205*fringe + .155*temple + .12*wisp
              + .039*bridge + .098*tip + .165*lip + .052*lid + .09*dimple + .067*hollow - .047*chin)
    # Let reflected warmth reach the jaw instead of tracing it in grey.
    bounce = ramp(.06,.172,abs(x))*ramp(-.09,-.18,dy)
    warmth = cheek + .48*bounce
    if look.feminine_face:
        # Lighter shadows and warmer cheeks read softer and closer to the illustrated sheets.
        soft = .16*min(1., look.feminine_face/1.6)
        # Keep the cast shadow under the fringe. A narrow edge on the nose and lower
        # lip catches the same warm light as the highlights painted on the hair.
        glint = np.exp(-((x+.007)/.010)**2 - ((dy+.091)/.007)**2)
        glint += .70*np.exp(-((x+.003)/.021)**2 - ((y-SMILE_HEIGHT+.013)/.005)**2)
        shadow = shadow*(1-soft) + .061*fringe + .046*temple - .26*glint
        warmth = warmth*(1+.9*soft)
    if look.masculine_face:
        # Cooler cheeks, firmer planes and a shadow band under the brow ridge (see relief).
        firm = min(1., look.masculine_face/1.5)
        ridge = np.exp(-((abs(x)-.062)/.075)**2 - ((dy-.032)/.012)**2)
        shadow = shadow*(1+.18*firm) + .05*firm*ridge
        warmth = warmth*(1-.55*firm)
        shadow += firm*(.082*bridge + .032*hollow + .059*tip - .056*chin)
        if look.stubble:
            # Keep the lip clear. Fade short whiskers into the sideburns above the jaw.
            jaw = ramp(2.589 + .75*abs(x), 2.532 + .46*abs(x), y)
            sideburn = ramp(.155, .194, abs(x))*ramp(2.775, 2.682, y)
            upper = np.exp(-((y - SMILE_HEIGHT - .027 + .14*abs(x))/.011)**2)
            upper *= ramp(.072, .039, abs(x))*ramp(.002, .017, abs(x))
            beard = np.maximum(jaw, sideburn) + .57*upper
            grain = np.sin(946*x + 5*np.sin(635*y)) * np.sin(393*y - 117*x)
            whiskers = look.stubble * beard * (.135 + .12*ramp(.24, .81, grain))
            shadow += whiskers
            warmth -= 2.6*whiskers
    return 1 - shadow[..., None]*[.74, 1., 1.04] + warmth[..., None]*[.096, .046, .033]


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
        ink = sheet.features(column[inside], row[inside]) / [188, 123, 86]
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
    row = (114 + scale*(SMILE_HEIGHT-y) + (look.smile*scale-.7)*np.minimum(1, abs(t))**6
           + look.smirk*scale*np.clip(t, 0, 1)**6)
    mouth = ramp(1.38,1.05,abs(t))*ramp(108,111,row)*ramp(124,121,row)
    wash(SHEET_MIDLINE+11.7*t, row, mouth)

    # Each brow has its own arch. Stop above the upper lash on the plate.
    side = np.sign(x)
    out = (abs(x)-look.eye_spacing)/look.eye_width
    col = np.where(x < 0, LIDS[-1][2][0], LIDS[1][2][0]) + side*8.5*out
    row = 83.3 + (EYE_HEIGHT-y)*205 + .32*side + 4*(look.eye_opening-1) + 205*look.brow_lift*(side > 0)
    upper = np.interp(out, [-1.9,-1.15,-.6,.6,1.3,1.8], [86,83,80,78.5,79,79])
    mask = ramp(-1.95,-1.62,out)*ramp(1.65,1.31,out)*ramp(65,68,row)*ramp(upper,upper-1,row)
    wash(col, row, mask)
    # Widen the stroke in UV space as the rings narrow so the outline reaches the chin.
    edge = .975 - .27*ramp(2.55,2.49,y)**2
    rim = ramp(edge,.998,abs(np.sin(angle))) * ramp(2.676,2.538,y)
    if look.feminine_face:
        # Fade the jaw outline toward the chin without reversing it on the softest profiles.
        rim *= 1. - .26*look.feminine_face*ramp(2.61, 2.51, y)
    return color*(1-rim[...,None]*[.12,.19,.2])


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
            point.z += relief(x, y, look.eye_spacing, look.feminine_face, look.masculine_face)
            rose = exp(-((abs(x)-.121)/.058)**2 - ((y-2.667)/.049)**2)
            blush = .196 + .035*look.feminine_face - .065*look.masculine_face
            color = mix(color, rgb("bd5944"), blush*rose)
            color = mix(color, rgb("f2ad78"), .14*exp(-((y-2.64)/.15)**2 - (x/.085)**2))
        # Lengthen the lower face below the sockets. Keep the ink on its original rings.
        if look.masculine_face:
            point.y -= .088 * look.masculine_face * max(0., 2.71-y) * min(1., max(0., 1.+cos(angle)))
        # Turn the ink under the jaw, fading it out before it reaches the ear.
        underside = max(0., min(1., (2.628-y)/.11))
        chin_shade = .09 * (1. - .45*look.feminine_face) if look.feminine_face else .09
        color *= 1 - chin_shade*underside*max(0., min(1., 1-cos(angle)*1.8))
        column = (round(angle/tau*HEAD_SIDES) + HEAD_SIDES//2) % HEAD_SIDES
        return point, color * Vector(base[ring, column])

    sections = []
    for a, b in pairwise(PROFILE):
        # Concentrate the fallback pigment samples around the lips and brows.
        rows = 6 if 2.54 < a[0] < 2.62 or 2.75 < a[0] < 2.82 else 4
        for i in range(rows):
            y, w, d, z, value = (p + (q-p) * i/rows for p, q in zip(a, b))
            sections.append((y, w*jaw_width(look,y), d, 0, z, value))
    base, detail = split_ink(look, sheet, sections)
    skin.loft(sections, face, HEAD_SIDES, sculpt, panel="skin")

    ear_offset = .227*look.jaw

    def lobe(p, tint, a, i):
        # Taper both lobes and shade the hollow inside the rim.
        p.x += (.085 if p.x > 0 else -.085)*(p.y-2.683)
        hollow = exp(-((p.y-2.685)/.028)**2 - ((abs(p.x)-ear_offset)/.018)**2)*max(0., cos(a))
        p.z -= .006*hollow
        return p, tint * (1-.32*hollow)

    for s in (-1, 1):
        ear = s*ear_offset
        skin.oval((ear, 2.683, .043), (.032, .055, .037), face*.94, sides=18, steps=10, sculpt=lobe)
        fold = [(ear+s*dx, 2.684+dy, z) for dx, dy, z in
                [(-.006, .008, .08), (.009, .032, .074), (.021, .016, .073),
                 (.012, -.007, .078), (.002, -.016, .079), (.006, -.027, .076)]]
        skin.stroke(fold, [.001, .0025, .0025, .003, .005, .001], face*.54)
        eye(ink, look, s, sheet)
    for part in (skin, ink):
        part.fit_head(look.head_scale)

    neckline(skin, look)
    return (skin, ink), detail
