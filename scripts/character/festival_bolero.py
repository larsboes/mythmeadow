"""River Festival: an open linen collar under a shaped, cropped riding jacket."""

from math import asin, cos, exp, sin, sqrt, tau

from figure import bust_light
from garment_templates import contour_rows
from surface import Part, rgb, section_at

# Height, half-width, depth, forward offset, light and half the opening.
# The shoulder widens over the sleeve before it slopes into the collar.
_CUT = (
    (2.074, .211, .156, .002, .70, .037),
    (2.084, .213, .158, .002, 1.06, .035),
    (2.103, .203, .154, .003, .98, .020),
    (2.164, .199, .150, .004, .92, .005),
    (2.220, .201, .149, .005, .87, .006),
    (2.279, .211, .151, .007, .96, .011),
    (2.332, .224, .158, .011, 1.01, .020),
    (2.381, .234, .167, .014, 1.06, .033),
    (2.425, .237, .169, .014, 1.11, .047),
    (2.471, .240, .166, .012, 1.09, .064),
    (2.523, .246, .151, .009, 1.03, .078),
    (2.565, .250, .136, .005, 1.05, .084),
    (2.587, .228, .128, .002, 1.10, .086),
    (2.607, .154, .111, .000, 1.12, .080),
    (2.628, .106, .098, .000, .92, .074),
)


def _panel(x, y):
    """Tailor the cloth across the side panels before the shared figure shapes every layer."""
    radius = abs(x)
    outer = exp(-((radius - .119) / .076)**2)
    dome = exp(-((y - 2.393) / .088)**2)
    fold = exp(-((y - 2.29 + .23 * radius) / .018)**2)
    return .031 * dome * outer - .006 * fold * outer


def _front(x, y, lift=0.):
    width, depth, z, _, _ = section_at(_CUT, y)
    facing = sqrt(max(0., 1 - (x / width)**2))
    return x, y, z + facing * (depth + _panel(x, y)) + lift


def _shell(look, jacket, lining, trim, *, waistband):
    rows, levels = [], []
    for y, w, d, z, light, gap in contour_rows(_CUT, high=2.63):
        start = asin(gap / w)
        row = []
        for i in range(113):
            a = start + (tau - 2 * start) * i / 112
            x, facing = w * sin(a), cos(a)
            depth = z + d * facing + max(0., facing) * _panel(x, y)
            wash = light * (.89 + .13 * cos(a + .36))
            strain = exp(-((y - 2.26 + .24*abs(x)) / .015)**2) * max(0., facing)
            wash *= 1 + .11 * strain
            if facing > 0:
                # A soft band of reflected light keeps the seam visible below the curved front.
                wash *= bust_light(look, x, y, facing)
                wash *= 1 + .21 * exp(-((y - 2.439) / .056)**2 - ((abs(x) - .123) / .076)**2)
                wash *= 1 - .23 * exp(-((y - 2.303) / .042)**2 - ((abs(x) - .126) / .081)**2)
            row.append(((x, y, depth), look.coat * wash))
        rows.append(row)
        levels.append((_CUT[-1][0] - y) / (_CUT[-1][0] - _CUT[0][0]))
    jacket.patch(rows, 'shirt', levels)
    trim.stroke([pt for pt, _ in rows[0]], .003, look.gold * .69, sides=5, steps=1)
    # The short jacket exposes the top of the wrap. Keep the waistband behind both points.
    lining.loft([(2.014, .207, .155, 0., 0., .73), (2.056, .204, .151, 0., 0., 1.02),
               (2.084, .201, .147, 0., 0., .61)], waistband, 48, panel="strap")
    for side in (-1, 1):
        edge = [row[0 if side > 0 else -1][0] for row in rows]
        jacket.stroke(edge, .004, look.coat * .52, sides=6, steps=1)
        trim.stroke([(x, y, z + .005) for x, y, z in edge], .0026, look.gold * .94, sides=5, steps=1)
        # Princess seams follow the same sampled surface as the bolero, not a chord through it.
        seam = [(side * x, y) for y, x in contour_rows([
            (2.076, .120), (2.176, .116), (2.313, .139), (2.396, .164), (2.49, .177), (2.532, .188)])]
        jacket.stroke([_front(x, y, .002) for x, y in seam], .004, look.coat * .48, steps=1, sides=5)
        trim.stroke([_front(x + side * .003, y, .006) for x, y in seam], .0021, look.gold * .74, steps=1, sides=5)
        yoke = [_front(side*x, y, .005) for x, y in (
            (.098, 2.552), (.138, 2.55), (.165, 2.544), (.186, 2.533), (.204, 2.518), (.215, 2.501))]
        jacket.stroke(yoke, .005, look.coat * .55, sides=6)
        trim.stroke([(x, y + .002, z + .005) for x, y, z in yoke], .0021, look.gold * .74, sides=5)
        back = []
        for y, w, d, z, _, _ in contour_rows(_CUT):
            x = side * w * .59
            back.append((x, y, z - d * sqrt(1 - (x/w)**2) - .002))
        jacket.stroke(back, .003, look.coat * .60, sides=5, steps=1)


def _linen(linen):
    cream = rgb('f5dcbc')
    # The two fronts part at the throat, leaving the skin visible down to the fold.
    sections = [(2.080, 0., .062), (2.162, 0., .043), (2.305, 0., .054), (2.42, 0., .071),
                (2.475, 0., .088), (2.526, .022, .101), (2.562, .041, .104),
                (2.595, .054, .095), (2.624, .058, .085)]
    for side in (-1, 1):
        rows = []
        for y, inside, outside in contour_rows(sections, high=2.63):
            row = []
            for i in range(11):
                t = i / 10
                x = side * (inside + t * (outside - inside))
                fold = cos(t * 11 + 3*y)
                row.append((_front(x, y, -.011 + .003 * fold), cream * (.99 + .07 * fold - .13*t)))
            rows.append(row if side > 0 else row[::-1])
        linen.patch(rows)
        edge = [row[0 if side > 0 else -1][0] for row in rows]
        linen.stroke(edge, .003, cream * .76, sides=6, steps=1)
        leaf = []
        for y, inner, outer in ((2.511, .049, .052), (2.544, .025, .067), (2.566, .034, .076),
                                (2.577, .037, .071), (2.588, .042, .072), (2.614, .051, .077), (2.631, .057, .073)):
            row = [(_front(side * (inner + (outer-inner)*i/6), y, .008 + .006*sin(i*tau/12)),
                    cream * (1.09 - .027*i)) for i in range(7)]
            leaf.append(row if side > 0 else row[::-1])
        linen.patch(leaf)


def _collar(look, jacket, trim):
    # Turn the stand back on itself, keeping the top edge wider and lower at the throat.
    rows = []
    for y, w, d, gap, light in ((2.586, .117, .112, .79, .79), (2.624, .107, .103, .81, 1.),
                                (2.686, .122, .110, .84, 1.14), (2.686, .115, .103, .84, .70),
                                (2.624, .099, .096, .81, .63), (2.586, .110, .105, .79, .56)):
        row = []
        for i in range(49):
            a = gap + (tau - 2*gap) * i/48
            row.append(((w*sin(a), y - .025 * max(0., cos(a))**2, d*cos(a)), look.coat * light))
        rows.append(row)
    jacket.patch(rows)
    trim.stroke([p for p, _ in rows[2]], .0025, look.gold * .78, sides=6, steps=1)
    for side in (-1, 1):
        end = 0 if side > 0 else -1
        cap = [[rows[o][end], rows[i][end]] for o, i in ((0, 5), (1, 4), (2, 3))]
        jacket.patch(cap if side > 0 else [row[::-1] for row in cap])
        # The lapel rolls out from the front edge into a notched point over the yoke.
        leaf = []
        for y, width, lift in ((2.426, .002, .003), (2.469, .016, .006), (2.517, .041, .012),
                               (2.547, .062, .015), (2.557, .032, .013), (2.570, .051, .012),
                               (2.598, .034, .009), (2.626, .017, .004)):
            start = section_at(_CUT, y)[-1]
            row = [(_front(side * (start + width*i/8), y, .005 + lift * sin(i*tau/16)),
                    look.coat * (1.21 - .048*i)) for i in range(9)]
            leaf.append(row if side > 0 else row[::-1])
        jacket.patch(leaf)
        outer = [row[-1 if side > 0 else 0][0] for row in leaf]
        jacket.stroke(outer, .004, look.coat * .50, sides=6, steps=1)
        trim.stroke([(x, y, z + .003) for x, y, z in outer], .0021, look.gold * .92, sides=5, steps=1)


def day_bodice(look):
    """Reuse the river cut, with a matching waist facing and a single row of pearl studs."""
    blouse = Part("Day bolero", binding="blouse")
    trim = Part("Day braid and pearls", binding="clasp")
    _shell(look, blouse, blouse, trim, waistband=look.coat * .83)
    _linen(blouse)
    _collar(look, blouse, trim)
    for y in (2.31, 2.227, 2.144):
        trim.oval(_front(.03, y, .006), (.012, .012, .006), look.gold * .74, 10, 5)
        trim.oval(_front(.03, y, .011), (.008, .008, .005), look.coat, 10, 5)
    return blouse, trim


def bolero(look):
    """Keep the linen separate from the jacket dye and hardware on its Studio bindings."""
    jacket = Part('Festival bolero', 'coat', binding='bolero')
    linen = Part('Folded linen', binding='bolero')
    trim = Part('Bolero braid', binding='sprigs')
    clasp = Part('Bolero buttons', binding='clasp')
    _shell(look, jacket, linen, trim, waistband=look.trousers * .61)
    _linen(linen)
    _collar(look, jacket, trim)
    for side in (-1, 1):
        for x, y in ((.092, 2.469), (.068, 2.353), (.055, 2.223), (.072, 2.121)):
            clasp.oval(_front(side*x, y, .005), (.012, .012, .006), look.gold * .79, 10, 5)
            clasp.oval(_front(side*x, y + .002, .010), (.007, .007, .004), look.gold * 1.17, 9, 4)
    return linen, jacket, trim, clasp
