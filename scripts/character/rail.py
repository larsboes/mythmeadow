"""Two independent day-trip cuts: a silk wrap blouse and a striped boat-neck knit."""

from math import cos, exp, sin, tau

from archivist import locks
from figure import TORSO, arms, bust_light
from garment_templates import contour_rows, open_hem_skirt, section_surface
from heels import PUMP, heels
from kit_insignia import compass
from mapmaker import chic_hair
from mira_shoes import _instep
from seed_faire import sleeves
from surface import Part, rgb
from tapered import tapered_trousers
from travel import _waist
from travel_basics import bare_legs, cap_sleeves, trainers


def _blouse(look, *, wrap):
    fabric = Part("Draped silk" if wrap else "Mariner knit", None if wrap else "coat", "blouse")
    edge = Part("Silk facing" if wrap else "Breton stripes", binding="sprigs" if wrap else "scarf")
    ink = rgb("62415e" if wrap else "213d50")
    profile = [*TORSO[:-1], (2.619, .151, .109, 0., .003, 1.03), (2.627, .110, .105, 0., .004, .91)]
    sections = list(contour_rows(profile, high=2.63))
    rows = []
    for y, w, d, _, z, light in sections:
        row = []
        for i in range(80):
            a = tau*i/80
            front = max(0., cos(a))
            turn = max(0., (y-2.457)/.17)
            scoop = (.136*max(0., 1-abs(sin(a))) if wrap else .038*front)*front
            x = w*sin(a)
            fall = turn*(scoop + .013*sin(a)**2)
            pull = exp(-((y-2.142-.32*x)/.111)**2)
            folds = pull*(sin(63*y-26*x) if wrap else .53*sin(7*a-22*y))
            depth = z + (d + .005*folds)*cos(a) + turn*scoop*.54
            value = light*(.93+.07*cos(a+.4)+.09*folds)*bust_light(look, x, y-fall, front)
            row.append(((x, y-fall, depth), look.coat*value))
        rows.append(row)
    fabric.rings(rows, "shirt", [(2.627-y)/.648 for y, *_ in sections], capped=False)

    def front(x, y, lift=0.):
        return section_surface(profile, x, y, lift=lift)

    neckline = [point for point, _ in rows[-1]]
    edge.stroke([*neckline, neckline[0]], .006 if wrap else .010, ink, steps=1)
    if wrap:
        # Draw the overlap from the base of the V into a small gold clasp at the side waist.
        fold = []
        for row in reversed(rows):
            if row[0][0][1] < 2.035:
                break
            # Intersect the laid-out seam with each distorted row of the scoop.
            strip = []
            for j in range(11):
                def distance(i, row=row, j=j):
                    x, y, _ = row[i][0]
                    return x+.374*(2.491-y)-j*.003*min(1., max(.08, (2.50-y)/.072))

                i = next(i for i in range(-19, 20) if distance(i) >= 0)
                v = -distance(i-1)/(distance(i)-distance(i-1))
                x, y, z = (a+(b-a)*v for a, b in zip(row[i-1][0], row[i][0], strict=True))
                strip.append(((x, y, z+.003+.004*sin(j*.314)), look.coat*(1.09-.13*sin(j*.26))))
            fold.append(strip)
        edge.patch(fold[::-1])
        edge.stroke([row[0][0] for row in fold], .004, ink, sides=6, steps=1)
        edge.stroke([row[2][0] for row in fold], .0022, look.gold*1.1, sides=5, steps=1)
        for side in (-1, 1):
            edge.stroke([row[side*7][0] for row in rows if row[0][0][1] <= 2.30],
                        .0019, look.coat*.76, sides=5, steps=1)
    else:
        for i in range(7):
            y = 2.074+i*.058
            stripe = []
            for h in (y, y+.018):
                k = next(k for k, section in enumerate(sections) if section[0] >= h)
                ratio = (h-sections[k-1][0])/(sections[k][0]-sections[k-1][0])
                ring = []
                for j in range(80):
                    p, q = rows[k-1][j][0], rows[k][j][0]
                    x, height, z = (a+(b-a)*ratio for a, b in zip(p, q, strict=True))
                    ring.append(((x*1.011, height, z*1.015), ink*(.92+.1*cos(tau*j/80))))
                stripe.append([*ring, ring[0]])
            edge.patch(stripe)
    return fabric, edge, front


def _petals(look):
    skirt = Part("Aubergine fan skirt", "coat", "skirt")
    thread = Part("Woven hem", binding="stitches")
    sections = [(.997, .419, .354), (.952, .437, .367), (.945, .451, .382),
                (.973, .450, .382), (1.070, .437, .370), (1.231, .412, .354),
                (1.446, .376, .318), (1.643, .347, .272), (1.758, .318, .232),
                (1.858, .284, .194), (1.956, .235, .168), (1.995, .221, .164)]

    def ring(section, t):
        y, w, d = section
        result = []
        for j in range(96):
            a = tau*j/96
            fold = cos(look.pleat_count*a + .69*t)
            valley = .011*t**1.5*(fold - .34*cos(24*a+1.38*t))
            tint = (.94+.084*cos(a+.2)+.16*fold*t)*(.95+.08*sin(4*y))
            result.append((((w+valley)*sin(a), y+.012*t*t*sin(3*a), (d+valley)*cos(a)), look.skirt*tint))
        return result

    rings, _ = open_hem_skirt(skirt, sections, ring, panel="canvas")
    for j, tint in ((2, look.skirt*1.46), (3, look.gold*.87)):
        line = [point for point, _ in rings[j]]
        thread.stroke([*line, line[0]], .003, tint, sides=6, steps=1)
    # A pressed ginkgo sprig above the hem, on the same side as the clasp.
    def on_skirt(x, y):
        k = next(i for i in range(3, len(rings)) if sections[i][0] >= y)
        t = (y-sections[k-1][0])/(sections[k][0]-sections[k-1][0])
        def depth(row):
            j = next(j for j in range(-22, 21) if row[j][0][0] >= x)
            left, right = row[j-1][0], row[j][0]
            return left[2]+(right[2]-left[2])*(x-left[0])/(right[0]-left[0])
        return (x, y, .006+(1-t)*depth(rings[k-1])+t*depth(rings[k]))

    thread.stroke([on_skirt(-.226+.052*sin(2*t), 1.004+.147*t) for t in (i/10 for i in range(11))],
                  .0024, look.gold*.83, sides=6)
    for t, side in ((.22, 1), (.48, -1), (.79, 1), (1., -1)):
        x, y = -.226+.052*sin(2*t), 1.004+.147*t
        for j in range(-3, 4):
            a = .84*side+.22*j
            length = (.041-.001*j*j)
            thread.stroke([on_skirt(x+sin(a)*length*u, y+cos(a)*length*u)
                           for u in (0., .45, .90, 1.)], [.0014, .0022, .0036, .001],
                          look.gold*(1-.05*abs(j)), sides=5, steps=1)
    return skirt, thread


def gallery(look):
    crown, waves, _, pins = locks(look, skirt_ease=.172, flare_start=1.985)
    return [crown, waves, *gallery_set(look)], [(pins,)]


def gallery_set(look):
    silk, trim, _ = _blouse(look, wrap=True)
    band = Part("Plum silk waistband", "coat")
    clasp = Part("Gold fan clasp", binding="clasp")
    _waist(band, clasp, look.skirt, look.gold, offset=-.144)
    for i in range(5):
        a = (i-2)*.49
        clasp.stroke([(-.144+.034*t*sin(a), 2.012+.036*t*cos(a), .143+.018*t*sin(a))
                      for t in (0., .56, 1.)], [.002, .008, .004], look.gold*(1.05-.08*i), sides=6)
    foot = _instep(look, "leg", look.skin, skin=True)
    return [silk, trim, *sleeves(look, look.coat, lace=False), arms(look, rolled=True),
            *_petals(look), band, clasp, bare_legs(look), foot, *heels(look, PUMP)]


def harbour_set(look):
    blouse, trim, front = _blouse(look, wrap=False)
    pants = tapered_trousers(look, cropped=True, relaxed=True)
    buckle = Part("Brass belt loop", binding="clasp")
    _waist(pants, buckle, look.trousers, look.gold, slim=True, offset=.003)
    # A short neckerchief with its ends turned toward the opposite shoulder from the compass.
    trim.loft([(2.577, .144, .133, 0., .005, .80), (2.600, .151, .136, 0., .004, 1.15),
               (2.634, .131, .117, 0., .004, 1.03), (2.659, .094, .097, 0., 0., .91)],
              look.skirt, 48, panel="canvas")
    for s in (-1, 1):
        trim.stroke([front(-.064+s*t*.053, 2.586-t*(.179+s*.034), .035+.014*sin(4*t))
                     for t in (0., .32, .67, .92, 1.)], [.016, .027, .023, .017, .001],
                    look.skirt*(1+s*.12), depth=.38, sides=8)
    trim.oval((-.064, 2.588, .142), (.037, .031, .027), look.skirt*1.23)
    return [blouse, trim, compass(front, look.gold), cap_sleeves(look),
            arms(look), pants, buckle, bare_legs(look, ankle_only=True), trainers(look, low=True)], front


def harbour(look):
    garments, front = harbour_set(look)
    return [*chic_hair(look, front), *garments], []
