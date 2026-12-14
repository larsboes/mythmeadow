"""Seed Faire: a coral cardigan, knotted collar and calf-length plum skirt."""

from math import cos, sin, tau

from archivist import locks
from figure import ARM, ROLL, TORSO, arms
from footwear import ankle, boots
from surface import Part, rgb


def cardigan(look):
    top = Part("Coral cardigan", binding="blouse")
    cuffs = Part("Gathered sleeves", binding="sleeves")
    pearl = Part("Linen collar")
    buttons = Part("Brass buttons", binding="clasp")
    cream, cord = rgb("fff1dc"), rgb("913937")

    def knit(p, color, a, i):
        p.z += .004*sin(9*a+.68*i)
        return p, color*(1+.084*cos(13*a+.57*i))

    top.loft(TORSO, look.coat, 48, knit, "shirt")
    pearl.loft([(2.56,.105,.094,0,.014,.82),(2.608,.091,.105,0,.01,1.),
                (2.647,.085,.101,0,.007,1.14),(2.671,.081,.099,0,.006,1.)], cream, 32)
    for s in (-1,1):
        # The inset narrows toward the first button and wraps around the neck.
        edge = [(s*.002,2.335,.194),(s*.058,2.42,.194),(s*.11,2.524,.139),
                (s*.109,2.584,.098),(s*.079,2.637,.061)]
        inset = [[((x*j/12,y,z+.025*(1-(j/12)**2)*abs(x)/.11),cream*(1-.12*(j/12)**3))
                  for j in range(13)] for x,y,z in edge]
        pearl.patch(inset if s>0 else inset[::-1])
        top.stroke(edge, [.007,.011,.012,.014,.01],look.coat*1.14,depth=.68)
        pearl.stroke([(0,2.562,.171),(s*.05,2.589,.123),(s*.072,2.567,.125),
                      (s*.045,2.549,.153),(0,2.562,.172)], .007, cord)
        pearl.stroke([(0,2.563,.171),(s*.02,2.524,.168),(s*.031,2.477,.192),
                      (s*.04,2.424,.207)], [.006,.009,.008,.003], cord,depth=.45)
        for k in range(6):
            t = k/5
            x, y, z = .111-.044*t, 2.402-.26*t, .181-.052*t
            pearl.stroke([(s*x,y,z),(s*(x+.013),y+.009,z-.004),(s*(x+.018),y+.02,z-.008)],
                         [.001,.005,.001],look.gold,sides=6)

        def puff(p, color, a, i):
            roll = sin(6*a+i*.68)+.6*sin(3*a-i)
            p.y += .008*roll
            return p, color*(1+.095*roll)

        shell = [(2.011,.062,.07,.355*s,-.011,.66),(2.062,.081,.089,.34*s,-.015,.95),
                 (2.103,.094,.1,.325*s,-.016,1.13)]
        shell += [(y,w+.018,d+.015,s*x,z,v) for y,x,w,d,z,v in ARM[ROLL+1:]]
        cuffs.loft(shell,look.coat,28,puff,"sleeve")
        cuffs.loft([(1.955,.065,.065,.382*s,-.006,.74),(1.967,.067,.067,.379*s,-.005,1.14),
                    (2.026,.069,.075,.352*s,-.01,1.),(2.035,.068,.07,.349*s,-.012,.72)],look.coat,24)
        cuffs.loft([(1.93,.071,.071,.391*s,-.005,.92),(1.945,.065,.073,.384*s,-.006,1.),
                    (1.965,.059,.062,.379*s,-.006,1.1)],cream,24,puff)
        for i in range(2):
            x = .35+.018*i
            cuffs.oval((s*x,2.011-.034*i,.063),(.009,.009,.006),look.gold,10,5)
    pearl.stroke([(0,2.56,.122),(0,2.56,.173)],.014,cord)
    pearl.oval((0,2.56,.173),(.013,.014,.01),cord)
    for y,z in [(2.313,.188),(2.215,.145),(2.122,.141)]:
        buttons.oval((0,y,z),(.014,.014,.01),look.gold)
    return top, cuffs, pearl, buttons, arms(look, rolled=True)


def skirt(look):
    waistband = Part("Plum sash", "coat")
    pleats = Part("Fluted skirt", "coat", "skirt")
    thread = Part("Wheat border", binding="stitches")
    waistband.loft([(1.945,.246,.18,0,0,.7),(1.96,.246,.181,0,0,1.12),
                    (2.026,.225,.169,0,0,1.),(2.051,.222,.163,0,0,.8)],look.skirt,48,panel="canvas")
    rows, levels = [], []
    folds = look.pleat_count
    for y,w,d,light in [(.688,.465,.362,.48),(.642,.483,.383,.63),(.648,.49,.39,1.),
                        (.674,.488,.389,1.1),(.72,.481,.382,.96),(.8,.47,.369,1.),
                        (.91,.454,.355,1.09),(1.06,.432,.337,1.02),(1.22,.412,.311,1.),
                        (1.39,.389,.286,1.08),(1.53,.371,.267,1.05),(1.68,.343,.239,1.),
                        (1.795,.312,.219,1.),(1.904,.273,.197,.96),(1.984,.219,.156,.68)]:
        t = (1.984-y)/1.342
        row = []
        for j in range(folds*10):
            a = tau*j/(folds*10)
            ridge = cos(folds*a)
            r = (.015*ridge-.005*cos(2*folds*a))*(.2+.8*t)+.009*t*sin(3*a+3*t)
            a += .048*t+.012*sin(3*a+t)
            h = y + t*t*(.016*cos(5*a+.5)+.011*sin(2*a))
            shade = light*(1+.19*ridge+.08*sin(7*a+.5*t)-.09*cos(2*folds*a))
            row.append((((w+r)*sin(a),h,(d+r)*cos(a)-.008*t),look.skirt*shade))
        rows.append(row)
        levels.append(t)
    pleats.rings(rows, "leg", levels, capped=False)
    for k in range(folds):
        def stitch(i,j):
            x,y,z = rows[i][(k*10+j)%(folds*10)][0]
            return x*1.009,y,z*1.009
        thread.stroke([stitch(4,-2),stitch(5,0),stitch(5,2)],[.001,.005,.001],look.gold,sides=5)
        for s in (-1,1):
            thread.stroke([stitch(4,0),stitch(4,s),stitch(4,2*s)],[.001,.008,.001],look.gold,sides=6)
    return waistband, pleats, thread


def faire(look):
    calves = Part("Legs", "skin", "leg")
    for s in (-1,1):
        calves.loft([(y,w,w*1.13,s*look.stance*shift,z,v) for y,w,shift,z,v in [
            (.195,.057,1.,0,.79),(.34,.059,1.,-.01,1.),(.52,.069,.988,-.019,1.05),
            (.68,.085,.97,-.03,.96),(.79,.091,.95,-.025,.81),(.96,.078,.88,.004,.62),
            (1.06,.085,.86,.021,.63),(1.23,.105,.81,.006,.56),(1.54,.12,.76,-.01,.5),
            (1.79,.103,.64,-.016,.45)]],look.skin,24)
    return [*locks(look), *cardigan(look), *skirt(look), calves, *boots(look, ankle, "69313c")], []
