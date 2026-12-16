"""A softly gathered blouse dress. The two dye regions share the same waist ring."""

from math import cos, exp, sin, tau

from figure import arms
from garment_templates import contour_rows
from summer import crossbody
from surface import Part
from travel_basics import bare_legs, trainers


def _puffs(look):
    sleeves = Part("Gathered satin sleeves", binding="sleeves")
    for s in (-1, 1):
        def gather(p, tint, a, i, side=s):
            cuff = exp(-((p.y-2.27)/.076)**2)
            cap = exp(-((p.y-2.578)/.074)**2)
            fold = sin(9*a + 4*p.y) + .4*cos(6*a - 7*p.y)
            relief = (cuff*.005 + cap*.007) * fold
            p.x += relief*sin(a)
            p.z += relief*cos(a)
            p.y += .012*side*sin(a)*cuff
            return p, tint*(1 + 12*relief)

        sleeves.loft([(y, w, d, s*x, z, v) for y, x, w, d, z, v in (
            (2.27, .283, .073, .074, -.009, .58), (2.236, .286, .075, .078, -.011, .82),
            (2.239, .286, .081, .085, -.011, .97), (2.253, .285, .082, .086, -.011, .96),
            (2.266, .286, .102, .103, -.010, .84), (2.293, .282, .112, .110, -.009, 1.01),
            (2.335, .273, .111, .114, -.006, 1.04), (2.425, .258, .102, .113, 0., 1.06),
            (2.516, .245, .098, .103, 0., 1.03), (2.574, .228, .089, .088, .001, 1.06),
            (2.604, .209, .066, .064, 0., 1.08), (2.617, .188, .039, .039, 0., .98),
            (2.617, .178, .015, .015, 0., .86),
        )], look.coat, 48, gather, "canvas", open_hem=True)
    return sleeves


def blouse_dress(look):
    top = Part("Bias draped satin", binding="blouse")
    skirt = Part("Satin mini", "coat", "skirt")
    seam = Part("Rolled hem", binding="stitches")
    button = Part("Nape button", binding="clasp")
    sections = [
        (1.432, .369, .298), (1.394, .375, .301), (1.390, .381, .307),
        (1.409, .380, .306), (1.53, .367, .289), (1.65, .353, .264),
        (1.76, .333, .231), (1.88, .296, .207), (1.96, .272, .191),
        (2.04, .262, .181), (2.13, .249, .175), (2.22, .238, .171),
        (2.35, .234, .180), (2.457, .244, .184), (2.54, .244, .163),
        (2.598, .207, .127), (2.628, .125, .114), (2.634, .106, .105),
    ]
    rows = []
    levels = []
    for y, w, d in contour_rows(sections, low=1.95, high=2.64):
        row = []
        for j in range(72):
            a = tau*j/72
            front = max(0., cos(a))
            drop = max(0., (y-2.455)/.179)
            fall = max(0., (2.04-y)/.65)
            x = w*sin(a)
            # Broad folds run down the bias. Two softer rolls curve under the neckline.
            flute = sin(7*a+.45*sin(3*a)+2*y) + .41*cos(11*a-2*y)
            roll = y + .042*cos(11*x) - .17*x
            cowl = (exp(-((roll-2.599)/.022)**2) - .46*exp(-((roll-2.572)/.018)**2)
                    + .56*exp(-((roll-2.529)/.023)**2))*front**2
            fold = (.005 + .005*fall)*flute
            h = y - .064*drop*front**2 + (.039*sin(a)**2+.012*sin(3*a))*fall**3
            depth = (d+fold)*cos(a) + .040*drop*front**2 + .016*cowl
            light = (.96+.071*cos(a+.51))*(1+.068*flute+.087*cowl)
            row.append((((w+fold)*sin(a), h, depth), look.coat*light))
        if y == 2.04:
            join = len(rows)
        levels.append((2.634-y)/1.244)
        rows.append(row)
    skirt.rings(rows[:join+1], "shirt", levels[:join+1], capped=False)
    top.rings(rows[join:], "shirt", levels[join:], capped=False)
    inside = [((x*.55, h-.026, z*.74), tint*.76) for (x, h, z), tint in rows[-1]]
    top.rings([rows[-1], inside], "neutral", [0., 1.], capped=False)
    for part, edge, radius in ((top, rows[-1], .004), (seam, rows[2], .002)):
        part.stroke([point for point, _ in [*edge, edge[0]]], radius, look.coat*1.08, steps=1)
    x, y, z = rows[-1][36][0]
    button.oval((x, y-.006, z-.006), (.009, .009, .006), look.coat*1.12)
    return [top, _puffs(look), arms(look), skirt, seam, button, bare_legs(look), trainers(look, low=True),
            crossbody(look, "804536", shoulder=.041, loose=True)]
