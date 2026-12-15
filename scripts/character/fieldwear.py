"""Mira's fitted field shirt, rolled sleeves and creek guide's satchel."""

from math import cos, pi, sin

from figure import ARM, ROLL, arms, fitted_shirt
from surface import Part, rgb


def collar(cloth, trim, olive):
    """Fold one continuous strip from one lapel around the nape to the other."""
    rows = []
    # The stand rises close to the neck, as on the sheet, from base rows that sit on the shoulders.
    # Its front edges stay clear of the throat so the chin shadow reads against bare skin.
    for height, width, depth, gap, light in [
        (2.576, .138, .135, .30, .65), (2.626, .112, .112, .38, .77),
        (2.714, .098, .100, .78, .93), (2.728, .101, .103, .82, 1.07),
        (2.736, .100, .102, .85, .72), (2.736, .094, .096, .85, .65),
        (2.722, .089, .092, .85, .9), (2.624, .100, .098, .39, .64),
        (2.576, .127, .12, .30, .53),
    ]:
        row = []
        for i in range(41):
            a = gap + (2*pi-2*gap)*i/40
            front = max(0., cos(a))
            y = height - .047*front**4
            z = depth*cos(a) - .014 + .022*front**4
            row.append(((width*sin(a), y, z), olive*light))
        rows.append(row)
    cloth.patch(rows)
    for end in (0, -1):
        trim.stroke([row[end][0] for row in rows[:5]], .003, rgb("ad905e"))
        cloth.stroke([row[end][0] for row in rows], .005, olive*.8)


def shirt(look):
    cloth = Part("Field shirt", "coat")
    trim = Part("Shirt facing and embroidery")
    olive, cream, gold = look.coat, rgb("eed6b6"), look.gold
    seam = olive * .53

    def fold(p, tint, a, i, crease):
        wave = sin(7*a + 3*p.y) + .5*cos(13*a - 5*p.y)
        p.z += cos(a) * crease * wave * .08
        p.x += sin(a)*(.007 + .009*crease*wave)
        if i == 2:
            p.x += .011*sin(a)
            p.y += .011*sin(4*a+.4)
        if i == 8:
            p.y -= .024*sin(a)**2
        if i >= 8:
            p.z -= .058 * max(0., cos(a))**10
        return p, tint*(1 + crease * wave)

    crease = [.02, .03, .17, .12, .064, .035, .048, .07, .01, 0]
    fitted_shirt(cloth, look, olive, [crease], fold)

    collar(cloth, trim, olive)
    # Let the undershirt dip below the bare neck between the lapels.
    def neckline(p, tint, a, i):
        if i >= 3:
            p.y -= .012 * max(0., cos(a))**2
        return p, tint

    trim.loft([(2.487,.004,.006,0,.19,.81), (2.535,.03,.021,0,.155,.98),
               (2.583,.044,.022,0,.127,1.), (2.609,.057,.018,0,.106,.89),
               (2.627,.061,.015,0,.097,1.)], cream, 16, neckline)
    for s in (-1, 1):
        trim.stroke([(s*.06,2.631,.102),(s*.039,2.579,.144),(0,2.497,.193)],
                    [.004,.006,.003], rgb("ae885c"))
        cloth.stroke([(s*.11,2.712,.082),(s*.091,2.654,.111),(s*.073,2.599,.138),
                      (s*.047,2.54,.166),(s*.003,2.486,.194)], [.009,.028,.026,.015,.003], olive, depth=.42)
        cloth.stroke([(s*.092,2.707,.1),(s*.077,2.646,.125),(s*.056,2.592,.15),
                      (s*.003,2.486,.199)], [.003,.004,.004,.002], seam)
        cloth.stroke([(s*.097,2.57,.148),(s*.181,2.529,.122),(s*.261,2.484,.099)], .005, seam)
        trim.stroke([(s*.097,2.577,.148),(s*.181,2.536,.123),(s*.261,2.491,.099)], .002, rgb("a69365"))
        cloth.stroke([(s*.15,2.493,.156),(s*.118,2.313,.147),(s*.089,2.188,.12),
                      (s*.111,2.072,.141),(s*.123,2.034,.122)], .003, seam)
        cloth.stroke([(s*.038,2.08,.165),(s*.121,2.113,.121),(s*.158,2.142,.068)],
                     [.001,.009,.002], olive*.73)
        cloth.stroke([(s*.169,2.082,.084),(s*.119,2.097,.118),(s*.08,2.12,.133)],
                     [.001,.004,.001], olive*1.24)
    # A small enamel river pin replaces the uniform badge.
    trim.oval((-.119, 2.476, .166), (.032, .022, .009), gold*.89)
    trim.oval((-.119, 2.476, .171), (.028, .018, .007), rgb("215258"))
    trim.stroke([(-.145, 2.472, .174), (-.129, 2.48, .178), (-.109, 2.472, .179),
                 (-.094, 2.48, .177)], [.001, .003, .003, .001], gold)
    cloth.stroke([(0,2.49,.195),(0,2.437,.196),(0,2.35,.188),(0,2.21,.139),
                  (0,2.139,.137),(0,2.067,.16),(0,2.031,.15)], .005, seam)
    for y,z in [(2.478,.2),(2.341,.191),(2.207,.144),(2.094,.157)]:
        trim.oval((0,y,z), (.008,.009,.005), gold, 8, 5)
    return cloth, trim


def sleeves(look):
    cloth = Part("Sleeves", "coat", "arm")
    cuffs = Part("Turned cuffs", binding="arm", panel="canvas")
    trim = Part("Cuff tabs and buttons", binding="arm")
    for s in (-1, 1):
        def sleeve(p, pigment, a, i):
            roll = sin(a*4+i*.83) + .42*cos(a*7-i)
            strength = .022 if i >= 5 else .078
            p.y += strength*.12*roll
            p.x += strength*.092*sin(a)*roll
            return p, pigment*(1+strength*roll)

        shell = [(y,w+.012,d+.009,s*x,z,v) for y,x,w,d,z,v in ARM[ROLL:] if y <= 2.473]
        shell.append((2.505,.062,.067,s*.239,0,.91))
        cloth.loft(shell, look.coat, 28, sleeve, "sleeve", mirror=s < 0)
        # Bind the folded yoke edge to the same swing as the shoulder seam.
        def yoke(p, pigment, a, i, s=s):
            p.y += .028*s*sin(a)*(1-i/5) + .008*cos(a*3)
            return p, pigment*(1+.05*sin(5*a))
        cloth.loft([(2.444,.09,.099,s*.251,0,.66),(2.454,.09,.101,s*.25,0,.97),
                    (2.513,.088,.1,s*.236,0,1.04),(2.56,.075,.081,s*.22,0,1.11),
                    (2.59,.05,.058,s*.195,0,1.08),(2.604,.026,.034,s*.163,0,1.)],
                   look.coat*.98, 28, yoke, panel="canvas")
        cloth.stroke([(s*.176,2.594,.045),(s*.232,2.557,.082),(s*.269,2.505,.094),
                      (s*.286,2.472,.089)], [.002,.003,.003,.001], look.coat*1.22)
        def turn(p, pigment, a, i, s=s):
            p.y += .018*s*sin(a) + .007*sin(3*a+i*.6)
            return p, pigment*(1+.07*sin(5*a-i*.6))

        cuffs.loft([(y,w,w*1.08,x*s,-.013,v) for y,w,x,v in [
            (2.028,.063,.35,.63),(2.039,.078,.347,.91),(2.063,.079,.341,1.09),
            (2.092,.075,.331,.96),(2.1,.074,.33,.68),(2.105,.082,.328,.95),
            (2.128,.078,.322,1.08),(2.145,.07,.316,.83)]], rgb("dcbf9b"), 24, turn)
        cloth.stroke([(s*.329,2.225,.041),(s*.356,2.147,.06),(s*.38,2.1,.057),
                      (s*.383,2.078,.054)], [.008,.015,.015,.004], look.coat*.94, depth=.32)
        trim.oval((s*.378,2.105,.064),(.007,.009,.005),look.gold*.87,8,4)
    return cloth, cuffs, trim, arms(look, rolled=True)


def satchel(look):
    bag = Part("Crossbody and satchel")
    leather, edge, gold = rgb("bf874d"), rgb("52341f"), look.gold
    strap = [(-.22,1.924,.164),(-.14,2.059,.146),(-.062,2.23,.145),(.015,2.378,.207),
             (.082,2.51,.19),(.144,2.611,.114),(.149,2.648,.012),(.136,2.604,-.106),
             (.053,2.465,-.159),(-.062,2.242,-.135),(-.16,2.058,-.124),(-.234,1.95,-.106),(-.277,1.917,-.035),(-.301,1.891,.054)]
    bag.stroke(strap, .027, edge, depth=.29, sides=12, steps=3)
    bag.stroke([(x,y,z+.006*(1 if i < 6 else -1)) for i,(x,y,z) in enumerate(strap)],
               .021, leather*1.06, depth=.24, sides=12, steps=3, panel="strap")
    for x,y,z in [(-.14,2.058,.16),(-.022,2.309,.202),(.055,2.469,-.178),(-.152,2.065,-.145)]:
        bag.stroke([(x-.036,y-.006,z),(x+.018,y-.03,z),(x+.033,y+.004,z+.008),
                    (x-.019,y+.025,z+.008),(x-.036,y-.006,z)], .004, gold, sides=6, steps=1)
    bag.loft([(1.732,.062,.074,-.298,.095,.64),(1.751,.078,.099,-.303,.098,.96),
              (1.802,.09,.11,-.292,.102,1.),(1.919,.086,.103,-.261,.113,.98),
              (1.962,.068,.101,-.247,.111,.73)], leather, 20, panel="leather")
    bag.loft([(1.855,.071,.11,-.288,.114,.56),(1.868,.089,.118,-.283,.11,1.08),
              (1.942,.088,.111,-.263,.113,1.15),(1.973,.065,.09,-.248,.11,.99)], leather, 20, panel="leather")
    bag.stroke([(-.363,1.913,.174),(-.34,1.88,.21),(-.286,1.861,.231),
                (-.23,1.88,.205),(-.203,1.92,.17)], .004, edge)
    for x in (-.312,-.256):
        bag.oval((x,1.893,.226), (.009,.012,.007), gold)
    for s in (-1, 1):
        x = -.286+s*.042
        bag.stroke([(x,1.929,.221),(x,1.883,.231),(x-.008,1.83,.218),(x-.013,1.807,.21)],
                   [.012,.014,.013,.004], leather*.68, depth=.34, panel="strap")
        bag.stroke([(x-.017,1.864,.231),(x+.012,1.864,.231),(x+.011,1.841,.227),
                    (x-.019,1.841,.227),(x-.017,1.864,.231)], .003, gold, sides=6, steps=1)
    return (bag,)
