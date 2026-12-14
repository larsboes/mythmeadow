"""A petal-collar blouse and a wrap skirt with turned knife pleats."""

from math import cos, sin, tau

from figure import TORSO, arms
from surface import Part, rgb


def blouse(look):
    indigo, edge = rgb("393645"), rgb("231e2b")
    pearl, brass = rgb("ffe7bd"), look.gold*.9
    shell = Part("Summer blouse")
    facing = Part("Petal collar")

    def seam_stitch(t, a, tint):
        return tint * (.94 + .09 * sin(t * 46))

    def knit(p, color, a, i):
        front = max(0., cos(a))
        strain = sin(8*a + p.y*7) + .42*sin(13*a - p.y*8) + .24*cos(5*a + p.y*4)
        pinch = [.01, .022, .072, .064, .048, .024, .02, .026, .012, .008][i]
        # Soften the blouse tuck where it pools above the high waistband, while
        # keeping the tucked hem inside the band and the chest calm under the placket.
        blouse_ease = [0., .001, .0055, .0035, .0015, 0., 0., 0., 0., 0.][i]
        radial = blouse_ease * (.75 + .25*cos(2*a)) + pinch * strain * .068
        p.x += radial * sin(a)
        p.z += radial * cos(a) * (.65 if i in (5, 6, 7) and front > .5 else 1.)
        if i == 2:
            p.y += .0045 * sin(3*a + .5) + .0025 * cos(7*a - .4)
        if i >= 8:
            p.y -= .044*front**4 + .018*sin(a)**2
            p.z += .026*front**4
        return p, color*(1 + pinch*strain*.92 - .025*blouse_ease*10)

    shell.loft(TORSO, indigo*1.17, 48, knit, "shirt")
    for s in (-1, 1):
        def line(path, widths, tint, brush=None):
            facing.stroke([(x*s,y,z) for x,y,z in path], widths, tint, sides=6, brush=brush)
        # Fold a small petal lapel down from the neck. Piping follows its edge.
        rows = []
        for r_idx, (y, inner, outer, z, value) in enumerate([
            (2.498,.063,.068,.181,.73),(2.512,.036,.091,.179,.98),(2.534,.011,.113,.166,1.08),
            (2.574,.004,.144,.146,1.18),(2.603,.032,.123,.123,1.01),(2.629,.061,.092,.078,.9),
        ]):
            row = []
            curl = .003 * sin(r_idx * tau / 10)
            for i in range(13):
                u = i / 12
                x = inner+(outer-inner)*u
                tip = curl * (u * u)
                row.append(((s*x, y + tip*.4, z - .044*(x/.15)**2 + .009*sin(i*tau/24) + tip), indigo*value))
            rows.append(row[::s])
        facing.patch(rows)
        for end in (0,-1):
            facing.stroke([row[end][0] for row in rows], [.0022,.003,.0032,.0032,.0028,.002],
                          rgb("dbac76"), sides=6)
        line([(.006,2.573,.146),(.036,2.596,.127),(.072,2.618,.081),(.086,2.635,0),(.07,2.621,-.078)],
             [.004,.01,.011,.011,.006], edge)
        line([(.157,2.478,.15),(.135,2.368,.148),(.104,2.219,.111),(.12,2.088,.125)],
             .002, edge, brush=seam_stitch)
        # Staggered soft tuck folds where the blouse gathers into the high waist.
        for y, dx, dz, tilt, peak in [
            (2.094, .003, .002, .016, .0055),
            (2.122, -.004, .004, .021, .0058),
            (2.152, .002, -.002, .018, .0046),
        ]:
            line([(.162+dx, y, .070+dz), (.108+dx*.5, y+tilt, .114+dz), (.054, y+tilt+.006, .139)],
                 [.001, peak, .001], indigo*1.34)
    facing.stroke([(0,2.568,.146),(0,2.51,.181),(0,2.454,.197),(0,2.36,.189),(0,2.265,.16)],
                  [.009,.008,.007,.006,.004], edge, depth=.34, brush=seam_stitch)
    for y,z,r in [(2.566,.151,.012),(2.506,.191,.006),(2.443,.201,.006),(2.379,.197,.006)]:
        facing.oval((0,y,z),(r,r,.006), brass, 10, 5)
        facing.oval((0,y+.001,z+.004),(.56*r,.56*r,.004), pearl, 8, 4)
    return shell, facing, arms(look)


def skirt(look):
    rust = look.skirt
    band = Part("High waist", "coat")
    pleats = Part("Knife pleats", "coat", "skirt")
    button = Part("Enamel fastening")
    trim = Part("Hem stitches", binding="skirt")

    band_sections = [
        (1.944, .243, .175, 0, 0, .66),
        (1.954, .245, .178, 0, 0, .98),
        (1.974, .239, .175, 0, 0, 1.09),
        (1.994, .233, .171, 0, 0, 1.04),
        (2.006, .229, .169, 0, 0, .95),
        (2.018, .228, .169, 0, 0, 1.05),
        (2.038, .224, .165, 0, 0, 1.09),
        (2.053, .219, .162, 0, 0, 1.01),
        (2.061, .214, .158, 0, 0, .89),
        (2.065, .209, .154, 0, 0, .74),
    ]
    pull_w = [0., .001, .004, .009, .012, .011, .007, .003, .001, 0.]
    ease_w = [.25, .65, .95, 1., .9, 1., .95, .7, .35, .1]
    pleat_w = [.7, 1., .65, .25, 0., 0., 0., 0., 0., 0.]

    folds = look.pleat_count

    def band_offset(a, i):
        pull = sin(2*a - .9)
        dy = .011*pull + .0045*sin(4*a + 1.3) + pull_w[i]*sin(a + .3)
        gather = (.0022*sin(3*a - .7 + .35*i) + .0014*cos(5*a - .5*i)) * ease_w[i]
        # Echo the pleat heads along the lower edge so the waistband eases into the skirt.
        pleat_echo = .0014 * cos(folds*a) * pleat_w[i]
        return dy, gather + pleat_echo

    def wrap(p, tint, a, i):
        dy, radial = band_offset(a, i)
        p.y += dy
        p.x += radial * sin(a)
        p.z += radial * cos(a)
        fold_shade = .045*sin(3*a + .45*i) + .022*cos(9*a - .3*i) + radial*12
        return p, tint * (1 + fold_shade)

    band.loft(band_sections, rust, 56, wrap, "canvas")

    def running_stitch(t, a, tint):
        return tint * (.92 + .14 * sin(t * 170))

    # Fine tone-on-tone topstitching along the softly rolled upper and lower band hems.
    for ring_i in (2, 7):
        y, w, d, _, _, _ = band_sections[ring_i]
        seam_ring = []
        for j in range(29):
            a = tau * j / 28
            dy, radial = band_offset(a, ring_i)
            r_out = radial + .0012
            seam_ring.append(((w + r_out)*sin(a), y + dy, (d + r_out)*cos(a)))
        band.stroke(seam_ring, .0013, rust*1.18, sides=5, steps=1, brush=running_stitch)

    # The return of each pleat doubles back under the next face. At the
    # waistband the folds flatten. The underside turns up inside the hem.
    profile = [
        (0., -.021, .55), (.085, -.015, .66), (-.032, .004, .82),
        (-.024, .0115, 1.15), (.16, .013, 1.13), (.46, .0112, 1.07),
        (.75, .0075, 1.01), (.95, .002, .93), (.99, -.004, .69),
    ]
    rows, levels = [], []
    sections = [
        (1.468,.389,.297,.42),(1.416,.409,.307,.44),(1.406,.421,.318,.57),
        (1.413,.422,.319,.86),(1.427,.42,.316,1.11),(1.438,.417,.314,.96),
        (1.456,.414,.311,1.),(1.512,.391,.297,1.05),(1.603,.374,.274,1.1),(1.733,.341,.234,1.01),
        (1.816,.31,.208,1.),(1.915,.257,.18,.94),(1.985,.223,.159,.68),
    ]
    waist = sections[-1][0]
    length = waist - min(row[0] for row in sections)
    for y, width, depth, value in sections:
        row = []
        t = (waist-y)/length
        press = .20 + .86*(t**1.08)
        for k in range(folds):
            sway = .0035*sin(k*2.3 + .4) + .002*cos(k*3.7 - .8)
            for shift, ridge, ink in profile:
                a = tau*(k+shift-.5)/folds
                undulate = sin(3*a+.83)+.36*cos(7*a+.5)+.14*sin(5*a-1.1)
                flare = .014*sin(4*a-.6)+.010*cos(3*a+1.5*t)+.003*sin(6*a+2.2*t)
                radius = ridge*press + t*t*flare
                h = y + t*t*(.025*undulate-.008*cos(a*folds+.4)+.016*sin(a-.9)+sway)
                a += .095*t*t + .042*sin(3*a+1.6*t) + .022*cos(5*a+.6*t) + .012*t*t*sin(k*2.1)
                p = ((width+radius)*sin(a), h, (depth+radius)*cos(a)-.01*t)
                light = (.96+.09*cos(a+.56))*(1+.078*sin(3*a+4*t)+.054*cos(5*a-3*t))
                row.append((p, rust*(ink*light*value)))
        rows.append(row)
        levels.append(t)
    pleats.rings(rows, "leg", levels, capped=False)
    # Softened wrap tab and enamel centre.
    band.stroke([(.118,2.054,.143),(.121,2.022,.146),(.125,1.988,.151),
                 (.133,1.942,.161),(.145,1.898,.168)],
                [.018,.024,.025,.019,.004], rust*.87, depth=.26, panel="strap",
                brush=lambda t, a, tint: tint*(.96 + .06*sin(t*3.14)))
    button.oval((.123,2.008,.157),(.025,.027,.009), look.gold, 16, 8)
    button.oval((.123,2.008,.164),(.017,.019,.005),rgb("305757"), 14, 6)
    button.oval((.118,2.015,.168),(.005,.006,.002),rgb("ffdda1"),8,4)
    edge_widths = [.0012, .0016, .0019, .002, .002, .0019, .0017, .0014, .0011]
    for k in range(folds):
        ridge = k*len(profile)+4
        edge = [row[ridge][0] for row in rows[4:]]
        pleats.stroke(edge, edge_widths, rust*1.24, steps=1, sides=5,
                      brush=lambda t, a, tint: tint*(.94 + .09*sin(t*3.14)))
        # Paired copper seed stitches follow the turned-up hem across each pleat face.
        for start in (ridge, ridge + 1):
            a_pt, b_pt = rows[6][start][0], rows[6][start + 1][0]
            p0 = tuple(u + (v - u) * .12 for u, v in zip(a_pt, b_pt))
            p1 = tuple(u + (v - u) * .82 for u, v in zip(a_pt, b_pt))
            trim.stroke([p0, p1], [.0022, .0014], look.gold*.97, sides=5, steps=1)
    return band, button, pleats, trim
