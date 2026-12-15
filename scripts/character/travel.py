"""Mira's day trips: a walking set, a jersey dress, a short-sleeved dress and a light coat."""

from math import cos, floor, sin, tau

from autumn_coat import trench_sleeves
from figure import TORSO, arms, bust_light
from garment_templates import (
    contour_rows,
    folded_collar,
    open_hem_skirt,
    section_surface,
)
from hair import hair
from heels import BUCKLE, heels
from summer import boater, crossbody
from surface import Part, rgb
from tapered import tapered_trousers
from travel_basics import bare_legs, cap_sleeves, dress_sleeves, knit, trainers
from waves import waves


def _waist(cloth, clasp, tone, gold, *, slim=False, offset=0.):
    # The lower turn covers the overlap between the skirt and knit.
    cloth.loft([(y, w, d, 0., 0., v) for y, w, d, v in (
        (1.951, .244, .175, .69), (1.960, .245, .178, 1.), (1.99, .233, .172, 1.07),
        (2.024, .226, .166, 1.), (2.046, .218, .161, 1.08), (2.051, .214, .158, .78),
    )], tone, 56, panel="canvas")
    if slim:
        cloth.loft([(1.986, .238, .175, 0., 0., .61), (1.993, .238, .176, 0., 0., 1.),
                    (2.016, .232, .171, 0., 0., 1.04), (2.021, .229, .169, 0., 0., .68)],
                   rgb("7a4434"), 52, panel="strap")
    front = .178 - 1.8*offset**2
    clasp.stroke([(offset+.025*cos(a), 2.003+.018*sin(a), front-.09*offset*cos(a))
                  for a in (tau*j/20 for j in range(21))], .004, gold, steps=1)
    clasp.oval((offset, 2.003, front), (.009, .009, .005), gold*1.14)


def creekside(look):
    shirt = Part("River jersey", "coat", "blouse")
    knit(look, shirt, shirt, look.coat, scoop=.052, piping=look.coat*1.26)
    pants = tapered_trousers(look, cropped=True)
    clasp = Part("Brass slider", binding="clasp")
    _waist(pants, clasp, look.trousers, look.gold, offset=-.083)
    return [*hair(look), shirt, cap_sleeves(look), arms(look), pants, clasp, bare_legs(look, ankle_only=True),
            trainers(look), crossbody(look, "ac6238", inset=.062)], [(boater(look),)]


# The dress flares from the waist seam and clears the leading thigh at full stride.
_MINI = ((1.385, .413, .314), (1.43, .408, .310), (1.521, .384, .292), (1.63, .361, .270))
_PANELLED = ((1.275, .444, .333), (1.344, .427, .319), (1.496, .391, .295), (1.63, .361, .270))
_FERRY = ((1.191, .455, .351), (1.316, .433, .337), (1.506, .398, .303), (1.63, .366, .272))
_CHIC = ((.997, .401, .345), (1.13, .384, .342), (1.28, .360, .322), (1.43, .342, .282), (1.63, .331, .253))


def _skirt(tone, cut, *, dye="coat", pattern=None):
    shell = Part("Travel skirt", dye, "skirt")
    seam = Part("Turned edge", binding="stitches")
    panelled = cut in (_MINI, _PANELLED)
    hem, width, depth = cut[0]
    sections = [(hem+.042, width-.015, depth-.014), (hem+.006, width-.011, depth-.012),
                *cut, (1.738, .324, .233), (1.823, .303, .205), (1.91, .259, .184), (1.992, .221, .159)]

    def ring(section, t):
        y, w, d = section
        row = []
        for j in range(72):
            a = tau*j/72
            fold = sin(8*a + .5*t + .4*sin(3*a)) + .44*sin(5*a-.6*t)
            flare = (.016 if panelled else .012)*t**1.4*fold
            sway = t*t*(.014*sin(3*a+.7)+.008*cos(6*a))
            light = (.96+.09*cos(a+.5))*(1+.11*fold*t)
            if pattern:
                light *= pattern(a, y)
            row.append((((w+flare)*sin(a), y+sway, (d+flare)*cos(a)), tone*light))
        return row

    rows, _ = open_hem_skirt(shell, sections, ring, panel="canvas")
    seam.stroke([point for point, _ in [*rows[2], rows[2][0]]], .003, tone*1.32, steps=1)
    edge = [(x*1.002, y+.027, z*1.002) for (x, y, z), _ in rows[2]]
    seam.stroke([*edge, edge[0]], .0025, tone*.74, steps=1)
    for side in (-1, 1):
        # In-seam pockets follow the flare below the high waist.
        shell.stroke([rows[i][side*j][0] for i, j in ((-5, 14), (-4, 13), (-3, 12), (-2, 11))],
                     [.002, .005, .004, .001], tone*.70, steps=1)
        if panelled:
            # Continue the bodice darts down the two front gores.
            for j, value in ((7, .76), (8, 1.10)):
                shell.stroke([row[side*j][0] for row in rows[2:]], .0018, tone*value, sides=5, steps=1)
    return shell, seam


def wayfarer(look):
    bodice = Part("White shirt front", binding="blouse")
    clasp = Part("Pearl buttons and gilt slide", binding="clasp")
    knit(look, bodice, bodice, look.coat, scoop=.075, piping=look.coat*1.12)

    def front(x, y, lift):
        return section_surface(TORSO, x, y, lift=lift)

    folded_collar(bodice, front, look.coat, look.coat*1.09, spread=.117)
    # A raised placket follows the shirt instead of bridging across the bust.
    for side in (-1, 1):
        bodice.stroke([front(.015*side, 2.048+.025*i, .006) for i in range(21)],
                      .0018, look.coat*.76, steps=1)
    for i in range(5):
        y = 2.105 + .098*i
        clasp.oval(front(0., y, .008), (.010, .010, .006), look.gold*.92)
        clasp.oval(front(0., y, .012), (.008, .008, .004), look.coat*1.15)
    skirt, seam = _skirt(look.skirt, _MINI)
    waist = Part("Shirt dress waist", "coat")
    _waist(waist, clasp, look.skirt, look.gold, offset=-.083)
    waist.loft([(1.985, .241, .177, 0., 0., .67), (1.992, .240, .176, 0., 0., 1.),
                (2.017, .233, .172, 0., 0., 1.06), (2.022, .231, .171, 0., 0., .78)],
               rgb("1a4d55"), 56, panel="strap")
    return [*hair(look), bodice, dress_sleeves(look), arms(look), skirt, seam, waist, clasp,
            bare_legs(look), trainers(look, low=True), crossbody(look, "804536", shoulder=.041)], [(boater(look),)]


def _dress(look, color, cut):
    bodice = Part("Travel dress", "coat" if cut is _FERRY else None, "bodice")
    knit(look, bodice, bodice, color, scoop=.095, piping=color*1.25)
    clasp = Part("Belt loop", binding="clasp")
    _waist(bodice, clasp, color, look.gold, slim=True)
    return [bodice, clasp, *_skirt(color, cut, dye=bodice.dye), arms(look)]


def ferry(look):
    crown, _, _ = hair(look)
    return [crown, waves(look, gathered=True), *_dress(look, look.coat, _FERRY),
            bare_legs(look), trainers(look)], [(boater(look),)]


def _open_coat(look):
    coat = Part("Sand walking coat", "coat", "trench")
    # Height, width, depth, half opening angle, light. The front edges separate over the hips.
    sections = [(1.407, .396, .335, .63, .76), (1.422, .396, .334, .62, 1.06),
                (1.576, .378, .305, .54, 1.03), (1.723, .351, .268, .47, 1.),
                (1.85, .313, .229, .41, 1.), (1.967, .266, .204, .36, .97),
                (2.064, .226, .173, .35, .91), (2.175, .211, .164, .37, 1.),
                (2.35, .244, .213, .39, 1.06), (2.456, .255, .222, .42, 1.12),
                (2.54, .268, .175, .45, 1.08), (2.60, .226, .132, .51, 1.04),
                (2.637, .116, .117, .75, .93)]
    rows = []
    levels = []
    for y, w, d, gap, light in contour_rows(sections, low=1.41, high=2.64):
        row = []
        for i in range(65):
            a = gap+(tau-2*gap)*i/64
            roll = max(0., 1-abs(y-2.505)/.33)*max(0., 1-min(i, 64-i)/7)
            drape = max(0., 2.02-y)*.012*sin(7*a+.3)
            x, z = (w+drape)*sin(a), (d+drape)*cos(a) + .022*roll
            value = light*(.96+.06*cos(a+.43)+.13*roll+4*drape)*bust_light(look, x, y, cos(a))
            row.append(((x, y, z), look.coat*value))
        rows.append(row)
        levels.append((2.637-y)/1.23)
    coat.patch(rows, "shirt", levels)
    lining = [[((x*.984, y+.004, z*.981), color*.68) for (x, y, z), color in row] for row in rows]
    coat.patch(lining[::-1])
    coat.patch([lining[0], rows[0]])
    for side in (-1, 1):
        edge = 0 if side > 0 else -1
        coat.patch([[row[edge], inner[edge]][::side] for row, inner in zip(rows, lining, strict=True)])
        coat.stroke([row[edge][0] for row in rows], .004, look.coat*1.16, steps=1)
        lapel = []
        for row in rows:
            (x, y, z), tint = row[edge]
            if y < 2.18:
                continue
            width = .093*max(.03, 1-abs(y-2.52)/(.36 if y < 2.52 else .145))
            lapel.append([((x+side*width*t, y-.023*t, z+.005+.013*sin(t*3.14)-width*t*.48),
                           tint*(1.05+.09*sin(t*3.14))) for t in (j/10 for j in range(11))][::side])
        # Set the pocket lips into the side front, below the natural waist.
        welt = []
        for row in rows:
            y = row[0][0][1]
            if 1.646 <= y <= 1.886:
                position = 4 + 7*(1.89-y)
                i = floor(position)
                a, b = row[::side][i:i+2]
                x, _, z = (u + (v-u)*(position-i) for u, v in zip(a[0], b[0], strict=True))
                welt.append((x*1.01, y, z*1.017))
        coat.stroke(welt, .007, look.coat*.64, depth=.48)
        coat.stroke([(x+side*.006, y, z) for x, y, z in welt], .004, look.coat*1.12)
        coat.patch(lapel)
        coat.stroke([row[-1 if side > 0 else 0][0] for row in lapel], .0024, look.coat*.75, steps=1)
    for y in (1.91, 2.082, 2.245):
        row = min(rows, key=lambda section: abs(section[0][0][1]-y))
        (x, height, z), _ = row[1]
        coat.oval((x, height, z+.004), (.013, .013, .007), rgb("845737"))
        coat.oval((x, height, z+.009), (.009, .009, .004), look.gold*.89)
    return coat


def mira_chic(look):
    crown, _, _ = hair(look)
    locks = waves(look, gathered=True)
    locks.binding = "body"
    return [crown, locks, *_dress(look, look.skirt, _CHIC), _open_coat(look), trench_sleeves(look),
            bare_legs(look, tights=True), *heels(look, BUCKLE)], []
