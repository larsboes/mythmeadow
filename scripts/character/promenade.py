"""A petal-collar blouse and a wrap skirt with turned knife pleats."""

from math import cos, sin, tau

from figure import TORSO, arms
from surface import Part, rgb


def blouse(look):
    indigo, edge = rgb("393645"), rgb("231e2b")
    pearl, brass = rgb("ffe7bd"), look.gold*.9
    shell = Part("Summer blouse")
    facing = Part("Petal collar")

    def knit(p, color, a, i):
        front = max(0., cos(a))
        strain = sin(8*a+p.y*7)+.4*sin(13*a-p.y*8)
        pinch = .065 if i in (2,3,4) else .014
        p.z += pinch*strain*cos(a)*.075
        if i >= 8:
            p.y -= .044*front**4 + .018*sin(a)**2
            p.z += .026*front**4
        return p, color*(1+pinch*strain)

    shell.loft(TORSO, indigo*1.17, 48, knit, "shirt")
    for s in (-1, 1):
        def line(path, widths, tint):
            facing.stroke([(x*s,y,z) for x,y,z in path], widths, tint, sides=6)
        # Fold a small petal lapel down from the neck. Piping follows its edge.
        rows = []
        for y, inner, outer, z, value in [
            (2.498,.063,.068,.181,.73),(2.512,.036,.091,.179,.98),(2.534,.011,.113,.166,1.08),
            (2.574,.004,.144,.146,1.18),(2.603,.032,.123,.123,1.01),(2.629,.061,.092,.078,.9),
        ]:
            row = []
            for i in range(13):
                x = inner+(outer-inner)*i/12
                row.append(((s*x,y,z-.044*(x/.15)**2+.009*sin(i*tau/24)), indigo*value))
            rows.append(row[::s])
        facing.patch(rows)
        for end in (0,-1):
            facing.stroke([row[end][0] for row in rows], .003, rgb("dbac76"), sides=6)
        line([(.006,2.573,.146),(.036,2.596,.127),(.072,2.618,.081),(.086,2.635,0),(.07,2.621,-.078)],
             [.004,.01,.011,.011,.006], edge)
        line([(.157,2.478,.15),(.135,2.368,.148),(.104,2.219,.111),(.12,2.088,.125)], .002, edge)
        for i in range(3):
            y = 2.097 + i*.027
            line([(.164,y,.068),(.109,y+.019,.113),(.055,y+.024,.138)], [.001,.006,.001], indigo*1.42)
    facing.stroke([(0,2.568,.146),(0,2.51,.181),(0,2.454,.197),(0,2.36,.189),(0,2.265,.16)],
                  [.009,.008,.007,.006,.004], edge, depth=.34)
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
    def wrap(p, tint, a, i):
        pull = sin(2*a-.9)
        p.y += .012*pull + .005*sin(4*a+1.3)
        p.y += [.0,.0,.004,.013,.013,.003,0,0][i]*sin(a+.3)
        return p, tint*(1+.05*sin(3*a+.6*i)+.025*cos(9*a))

    band.loft([(1.945,.244,.176,0,0,.62),(1.953,.244,.178,0,0,1.04),(1.989,.232,.17,0,0,1.12),
               (2.002,.225,.167,0,0,.84),(2.009,.227,.169,0,0,1.07),(2.048,.221,.162,0,0,1.1),
               (2.061,.214,.159,0,0,.91),(2.064,.209,.154,0,0,.72)], rust, 56, wrap, "canvas")
    # The return of each pleat doubles back under the next face. At the
    # waistband the folds flatten. The underside turns up inside the hem.
    folds = 14
    profile = [(0.,-.022,.53),(.09,-.016,.64),(-.035,.004,.81),(-.028,.012,1.18),
               (.18,.013,1.12),(.75,.008,1.04),(.96,.002,.96),(.99,-.004,.69)]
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
        for k in range(folds):
            for shift, ridge, ink in profile:
                a = tau*(k+shift-.5)/folds
                undulate = sin(3*a+.83)+.39*cos(7*a+.5)
                flare = .016*sin(4*a-.6)+.012*cos(3*a+1.5*t)
                radius = ridge*(.25+.84*t) + t*t*flare
                h = y + t*t*(.028*undulate-.009*cos(a*folds+.4) + .018*sin(a-.9))
                a += .095*t*t + .044*sin(3*a+1.6*t) + .024*cos(5*a+.6*t)
                p = ((width+radius)*sin(a), h, (depth+radius)*cos(a)-.01*t)
                light = (.96+.09*cos(a+.56))*(1+.084*sin(3*a+4*t)+.06*cos(5*a-3*t))
                row.append((p, rust*(ink*light*value)))
        rows.append(row)
        levels.append(t)
    pleats.rings(rows, "leg", levels, capped=False)
    # Wrap tab and enamel centre.
    band.stroke([(.119,2.056,.14),(.123,2.002,.145),(.133,1.936,.16),(.146,1.896,.168)],
                [.023,.026,.025,.004], rust*.85, depth=.27, panel="strap")
    button.oval((.123,2.008,.157),(.025,.027,.009), look.gold, 16, 8)
    button.oval((.123,2.008,.164),(.017,.019,.005),rgb("305757"), 14, 6)
    button.oval((.118,2.015,.168),(.005,.006,.002),rgb("ffdda1"),8,4)
    for k in range(folds):
        ridge = k*len(profile)+4
        edge = [row[ridge][0] for row in rows[4:]]
        pleats.stroke(edge, .0018, rust*1.28, steps=1, sides=5)
        # Copper seed stitches follow the turned-up hem.
        stitch = [point for point, _ in rows[6][ridge:ridge+2]]
        trim.stroke(stitch, [.0024,.0014], look.gold*.97, sides=5, steps=1)
    return band, button, pleats, trim
