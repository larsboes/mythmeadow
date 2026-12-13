"""Mira's fitted field shirt, rolled sleeves and creek guide's satchel."""

from math import cos, pi, sin

from surface import Part, rgb


def collar(cloth, trim, olive):
    """Fold one continuous strip from one lapel around the nape to the other."""
    rows = []
    for height, width, depth, gap, light in [
        (2.576, .138, .135, .30, .65), (2.626, .124, .122, .38, .77),
        (2.714, .145, .121, .59, .93), (2.728, .152, .124, .62, 1.07),
        (2.736, .151, .125, .63, .72), (2.736, .143, .118, .63, .65),
        (2.722, .136, .112, .63, .9), (2.624, .112, .104, .39, .64),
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

    def fold(p, tint, a, i):
        wave = sin(7*a + 3*p.y) + .5*cos(13*a - 5*p.y)
        crease = [.02, .03, .17, .12, .064, .035, .048, .07, .01, 0][i]
        p.z += cos(a) * crease * wave * .08
        if i >= 8:
            p.z -= .058 * max(0., cos(a))**10
        return p, tint*(1 + crease * wave)

    cloth.loft([(1.979,.209,.15,0,0,.7), (2.03,.203,.146,0,0,.89), (2.071,.219,.156,0,.002,1.04),
                (2.135,.174,.132,0,0,.97), (2.217,.161,.132,0,.004,1.04), (2.35,.20,.166,0,.019,1.08),
                (2.457,.226,.173,0,.021,1.13), (2.541,.256,.143,0,.008,1.06), (2.602,.247,.111,0,0,.99),
                (2.66,.064,.072,0,0,.81)], olive, 36, fold, "shirt")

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
        cloth.stroke([(s*.182,2.08,.101),(s*.119,2.097,.136),(s*.08,2.12,.136)],
                     [.001,.006,.001], olive*1.35)
    # The embroidered patch follows the chest, not the sleeve.
    trim.oval((-.119,2.476,.165), (.053,.048,.011), rgb("453b32"))
    for y in (2.448, 2.469, 2.49):
        trim.stroke([(-.163,y,.173),(-.119,y+.02,.18),(-.077,y,.177)], [.004,.007,.004], gold)
    cloth.stroke([(0,2.49,.195),(0,2.437,.196),(0,2.35,.188),(0,2.21,.139),
                  (0,2.139,.137),(0,2.067,.16),(0,2.031,.15)], .005, seam)
    for y,z in [(2.478,.2),(2.341,.191),(2.207,.144),(2.094,.157)]:
        trim.oval((0,y,z), (.008,.009,.005), gold, 8, 5)
    return cloth, trim


def sleeves(look):
    arm = Part("Arms and hands", "skin", "arm")
    cloth = Part("Sleeves", "coat", "arm")
    cuffs = Part("Turned cuffs", binding="arm", panel="canvas")
    for s in (-1, 1):
        def sleeve(rows):
            return [(y, r, r*1.12, x*s, 0, v) for y, r, x, v in rows]
        cloth.loft(sleeve([(2.083,.062,.332,.69),(2.135,.088,.317,1.13),(2.165,.069,.31,.89),
                           (2.214,.086,.302,1.1),(2.32,.066,.271,1.03),(2.437,.072,.258,1.06),
                           (2.529,.084,.233,.94),(2.597,.041,.225,.78)]), look.coat, 20, panel="sleeve")
        cloth.loft(sleeve([(2.404,.075,.258,.72),(2.425,.085,.255,.99),(2.537,.084,.235,.98),
                           (2.596,.058,.225,1.05),(2.61,.022,.209,.88)]), look.coat*.62, panel="canvas")
        cuffs.loft(sleeve([(2.029,.064,.359,.57),(2.044,.081,.353,.84),(2.081,.087,.341,1.08),
                           (2.101,.081,.339,.83),(2.117,.089,.336,1.02),(2.143,.081,.327,1.08)]), rgb("ebd1af"), 16)
        arm.loft(sleeve([(1.728,.035,.5,.89),(1.796,.034,.478,1.02),(1.913,.049,.424,1.05),
                         (2.021,.061,.37,.98),(2.049,.057,.353,.78),(2.119,.053,.337,.64)]), look.skin, 16)
        arm.loft([(1.623,.022,.045,s*.512,.019,.88),(1.656,.037,.057,s*.51,.014,1.),
                  (1.72,.041,.048,s*.501,.006,1.07),(1.786,.032,.036,s*.481,0,1.)], look.skin, 14)
        arm.stroke([(s*.483,1.705,.028),(s*.462,1.663,.054),(s*.459,1.604,.065)],
                   [.022,.018,.011], look.skin, sides=8)
        for i, length in enumerate([.118,.142,.133,.105]):
            z = .059-.028*i
            arm.stroke([(s*.514,1.66,z),(s*.524,1.613,z),(s*.51,1.68-length,z+.004),
                        (s*.483,1.66-length,z+.015)], [.014,.014,.011,.006], look.skin, sides=8)
    return cloth, cuffs, arm


def satchel(look):
    bag = Part("Crossbody and satchel")
    leather, edge, gold = rgb("bf874d"), rgb("52341f"), look.gold
    strap = [(-.22,1.924,.164),(-.14,2.059,.146),(-.062,2.23,.145),(.015,2.378,.207),
             (.082,2.51,.19),(.144,2.611,.114),(.149,2.648,.012),(.136,2.604,-.106),
             (.053,2.465,-.159),(-.062,2.242,-.135),(-.16,2.058,-.124),(-.234,1.95,-.106),(-.309,1.919,-.048),(-.326,1.891,.054)]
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
    return (bag,)
