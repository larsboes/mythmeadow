"""Draw Mira's expression on the same curved planes that give her a profile."""

from math import atan2, cos, exp, pi, sin, sqrt

from surface import Part, mix, rgb


# Height, half-width, depth, centre and light. The chin turns under the lip rather
# than continuing the slope of the nose down into the neck.
PROFILE = [
    (2.471, .015, .034, .144, .48), (2.482, .042, .064, .129, .71),
    (2.509, .085, .104, .095, 1.), (2.545, .139, .157, .047, 1.),
    (2.572, .172, .178, .032, 1.02), (2.595, .19, .191, .023, 1.03),
    (2.626, .208, .207, .01, 1.04), (2.668, .226, .216, .001, 1.04),
    (2.718, .246, .22, -.002, 1.02), (2.762, .258, .221, -.004, 1.),
    (2.812, .26, .23, -.004, 1.04), (2.886, .257, .233, -.006, .98),
    (2.966, .224, .21, -.012, .81), (3.05, .156, .161, -.027, .76),
    (3.089, .04, .055, -.03, .67),
]
EYE_HEIGHT = 2.749


def relief(x, y, spacing):
    def bump(cx, cy, w, h):
        return exp(-((abs(x)-cx)/w)**2 - ((y-cy)/h)**2)
    cheek = .012*bump(.126, 2.679, .072, .057)
    socket = -.019*bump(spacing, EYE_HEIGHT+.004, .076, .042)
    bridge = .025*bump(0, 2.694, .034, .078)
    tip = .029*bump(0, 2.657, .034, .026) + .008*bump(.025, 2.641, .019, .013)
    lips = .014*bump(.011, 2.597, .042, .011) + .011*bump(0, 2.579, .043, .01)
    return cheek + socket + bridge + tip + lips


def plane(x, y, look):
    for a, b in zip(PROFILE, PROFILE[1:]):
        if a[0] <= y <= b[0]:
            t = (y-a[0])/(b[0]-a[0])
            w, d, z = (p+t*(q-p) for p,q in zip(a[1:4], b[1:4]))
            return z + d*sqrt(max(0, 1-(x/(w*look.jaw))**2)) + relief(x, y, look.eye_spacing)
    raise ValueError(f"Facial landmark outside the portrait: {y}")


def brush(part, look, guide, color, lift=.0025):
    """Taper a brush mark along the skin, evaluating depth at both edges of the nib."""
    rows = []
    for edge in (-1, 0, 1):
        row = []
        for (x0, y0, w0), (x1, y1, w1) in zip(guide, guide[1:]):
            for i in range(5):
                t = i/5
                x = x0 + t*(x1-x0)
                y = y0 + t*(y1-y0) + edge*(w0+t*(w1-w0))
                row.append(((x, y, plane(x, y, look)+lift), color))
        x, y, w = guide[-1]
        y += edge*w
        row.append(((x, y, plane(x, y, look)+lift), color))
        rows.append(row if x > guide[0][0] else row[::-1])
    part.patch(rows)


def iris(x, y, look):
    """Paint the limbal ring, amber fibres and reflected sky within one lid opening."""
    u, v = x/.024, (y-.003)/.025
    radius = sqrt(u*u+v*v)
    angle = atan2(v, u)
    shade = .7 - .43*v + .09*sin(19*angle) + .06*cos(31*angle)
    paint = mix(look.iris*shade, rgb("e9be78"), .4*exp(-((v+.63)/.25)**2))
    paint = mix(rgb("231818"), paint, (radius-.45)*9)
    paint = mix(paint, rgb("38211c"), (radius-.74)*6)
    white = mix(rgb("fff2d6"), rgb("977565"), .34+v*.52)
    paint = mix(paint, white, (radius-.96)*10)
    for a, b, size in [(-.009, .009, .0055), (.009, -.009, .003)]:
        paint = mix(paint, rgb("fffae8"), 1.3*exp(-((x-a)**2+(y-b)**2)/size**2))
    return paint


def eye(ink, skin, look, side):
    # Shape the opening first. Painting the pupil in this grid clips it to both
    # lids, including at the far eye in the three-quarter view.
    center = side*look.eye_spacing
    height, width = EYE_HEIGHT, look.eye_width
    rows = []
    across, vertical = 48, 20
    for j in range(vertical+1):
        row = []
        v = j/vertical
        for i in range(across+1):
            t = 2*i/across-1
            out = t*side
            arch = max(.025, 1-t*t)**.66
            top = .021*arch + .006*out - .001
            bottom = -.019*arch + .006*out - .001
            delta = bottom + (top-bottom)*v
            x, y = center + width*t, height + delta
            z = plane(x, y, look) + .002 + .006*arch*sin(v*pi)
            pigment = iris(width*t+side*.003, delta, look) * (1-.39*v**4)
            row.append(((x, y, z), pigment))
        rows.append(row)
    ink.patch(rows)

    def line(points, color, lift=.004, part=ink):
        brush(part, look, [(center+side*t*width, height+y, w) for t,y,w in points], color, lift)

    dark = rgb("301d1c")
    line([(-1.06,-.011,.0006),(-.85,.001,.002),(-.55,.012,.0038),(-.19,.018,.0045),
          (.19,.021,.0055),(.55,.02,.0065),(.81,.015,.006),(1,.009,.004),(1.28,.017,.0004)], dark, .006)
    line([(.68,.015,.002),(.91,.018,.0025),(1.06,.025,.0004)], dark, .006)
    line([(-.64,-.021,.0004),(-.1,-.021,.001),(.55,-.014,.0015),(.85,-.005,.002),
          (1,.006,.003)], rgb("543029"))
    line([(-1.01,.003,.0004),(-.56,.022,.0015),(.06,.029,.002),(.6,.029,.001),
          (.94,.02,.0004)], look.skin*.55, part=skin)
    arch = .002*side
    line([(-1.29,.036,.001),(-1.18,.041,.006),(-.86,.046,.007),(-.23,.056+arch,.008),
          (.39,.063+arch,.007),(.72,.064+arch,.005),(1.16,.055,.0004)], look.hair*.64)


def portrait(look):
    skin = Part("Complexion", "skin")
    ink = Part("Eyes and expression")
    face = look.skin

    def sculpt(point, color, angle, _):
        x, y, _ = point
        if cos(angle) > 0:
            point.z += relief(x, y, look.eye_spacing)
            rose = exp(-((abs(x)-.137)/.061)**2 - ((y-2.668)/.04)**2)
            brow = exp(-((abs(x)-look.eye_spacing)/.075)**2 - ((y-2.776)/.035)**2)
            color = mix(color, rgb("c06545"), .1*rose)
            color = mix(color, rgb("f2ad78"), .14*exp(-((y-2.64)/.15)**2 - (x/.085)**2))
            color *= 1 - .26*brow - .12*exp(-((y-2.558)/.01)**2 - (x/.036)**2)
        return point, color

    sections = []
    for a, b in zip(PROFILE, PROFILE[1:]):
        for i in range(4):
            y, w, d, z, value = (p + (q-p) * i/4 for p, q in zip(a, b))
            sections.append((y, w*look.jaw, d, 0, z, value))
    skin.loft(sections, face, 84, sculpt, panel="skin")
    for s in (-1, 1):
        ear = s * .25 * look.jaw
        skin.oval((ear, 2.679, -.046), (.043, .066, .035), face)
        skin.oval((ear+s*.013, 2.682, -.018), (.022, .036, .01), face*.67)
        ink.oval((ear+s*.017, 2.626, -.02), (.013, .014, .012), look.gold)
        eye(ink, skin, look, s)
        brush(skin, look, [(s*.008,2.637,.0005),(s*.014,2.64,.003),(s*.02,2.641,.001)], face*.54)
    brush(skin, look, [(-.007,2.663,.001),(-.004,2.664,.003),(.001,2.664,.001)], rgb("f3b77f"))
    arc = [(x, 2.588 + look.smile*abs(x/.062)**4 + .0007*sin(78*x))
           for x in [-.062,-.056,-.045,-.027,-.012,0.,.012,.027,.045,.056,.062]]
    brush(skin, look, [(x, y-.004, .001+.007*(1-(x/.062)**2)) for x,y in arc], rgb("b86c53"))
    brush(skin, look, [(x, y, .0018 if abs(x)<.05 else .0025) for x,y in arc], rgb("68372c"), .004)
    brush(skin, look, [(-.025,2.561,.0007),(0,2.558,.003),(.025,2.561,.0007)], rgb("93523b"))
    for part in (skin, ink):
        part.fit_head(look.head_scale)

    def neck(point, pigment, angle, i):
        # Follow the jaw with two edge loops so the shadow stays smooth in profile.
        if i in (3, 4):
            point.y += .047*abs(sin(angle))
        return point, pigment

    skin.loft([(2.48, .083, .081, 0, 0, .79), (2.602, .079, .102, 0, .006, .98),
               (2.652, .066, .085, 0, .004, 1.02), (2.696, .063, .079, 0, .003, 1.02),
               (2.702, .063, .079, 0, .003, .74), (2.762, .065, .08, 0, .002, .68),
               (2.815, .069, .084, 0, .006, .78)], face, 40, neck)
    return skin, ink
