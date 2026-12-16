"""Seed Faire: a coral cardigan, knotted collar and calf-length plum skirt."""

from math import asin, cos, sin, sqrt, tau

from archivist import locks
from figure import TORSO, arms, bust_light
from garment_templates import contour_rows, open_hem_skirt
from heels import BOW, heels
from surface import Part, rgb, section_at

# Front edges of the cardigan. Both fabrics meet at this seam instead of
# layering a flat shirt over the rounded sweater.
OPENING = [(1.995,.001),(2.03,.001),(2.071,.001),(2.135,.001),(2.217,.001),
           (2.284,.001),(2.321,.001),(2.35,.034),(2.392,.072),(2.43,.094),
           (2.457,.109),(2.498,.121),(2.541,.132),(2.57,.126),(2.602,.106),
           (2.619,.089),(2.644,.069)]


def front(x, y, lift=0):
    w, d, _, z, _ = section_at(TORSO, y)
    return x, y, z + d*sqrt(max(0, 1-(x/w)**2)) + lift


def cardigan(look):
    top = Part("Coral cardigan", binding="blouse")
    pearl = Part("Tucked linen")
    buttons = Part("Brass buttons", binding="clasp")
    embroidery = Part("Cardigan wheat", binding="sprigs")
    cream, cord = rgb("fae6ce"), rgb("933535")
    rows, linen, levels = [], [], []
    opening = list(contour_rows(OPENING))
    for y, edge in opening:
        w, d, _, z, light = section_at(TORSO, y)
        angle = asin(edge/w) if y >= 2.321 else 0
        row = []
        for j in range(73):
            a = angle+(tau-2*angle)*j/72
            fold = sin(9*a+12*y)*sin(3*a)**2
            shade = light * (.95 + .09*cos(a+.4) + .04*fold) * bust_light(look, w*sin(a), y, cos(a))
            row.append(((w*sin(a), y, z+d*cos(a)), look.coat * shade))
        rows.append(row)
        levels.append((2.644-y)/(2.644-1.995))
        if y >= 2.321:
            linen.append([(front(edge*i/20,y),cream*(.97+.046*cos(i*1.43)-.18*(i/20)**6) * bust_light(look, edge*i/20, y, 1.))
                          for i in range(-20,21)])
    top.patch(rows,"shirt",levels)
    pearl.patch(linen)
    # Ribbed bottom and button placket cover the closed part of the seam.
    top.loft([(2.038,.222,.162,0,0,.68),(2.047,.221,.162,0,0,1.12),
              (2.102,.196,.149,0,.001,1.),(2.11,.19,.146,0,.002,.83)],look.coat,56,panel="gaiter")
    def ruffle(p, c, a, i):
        notch = max(0,cos(a))**22
        p.y += (.003*cos(16*a)-.035*notch)*i/3
        return p, c

    pearl.loft([(2.592,.094,.111,0,.007,.81),(2.631,.074,.096,0,.006,1.04),
                (2.663,.067,.088,0,.005,.99),(2.694,.069,.09,0,.006,1.08)],cream,40,
               ruffle)
    pearl.stroke([(.069*sin(a),2.694+.003*cos(16*a)-.035*max(0,cos(a))**22,
                   .006+.09*cos(a)) for a in [tau*i/72 for i in range(73)]], .0018,rgb("c7967a"),sides=6,steps=1)
    pearl.stroke([(.074*sin(a),2.639,.006+.097*cos(a)) for a in [tau*i/48 for i in range(49)]],
                 .006,cord,sides=7,steps=1)
    for s in (-1,1):
        edge = [front(s*e,y,.004) for y,e in opening if y >= 2.321]
        top.stroke(edge,.013,look.coat*1.08,depth=.61,sides=10)
        top.stroke([front(s*(e+.013),y,.006) for y,e in opening if y >= 2.321],
                   .0022,look.coat*.58,sides=6)
        top.stroke([front(s*.019,y,.009 if y<2.11 else .004) for y,e in OPENING if 2.03<=y<=2.321],
                   .0022,look.coat*.55,sides=5)
        # From the collar, the ties lie flat against the linen at each bend.
        bow = [(0,2.638,.111),(s*.052,2.61,.127),(s*.076,2.57,.156),
               (s*.047,2.558,.163),(s*.019,2.592,.141),(0,2.638,.111)]
        pearl.stroke(bow,.008,cord,depth=.57,sides=8,steps=4)
        pearl.stroke([front(s*x,y,.004) for x,y in [(0,2.628),(.019,2.577),(.028,2.54),
                     (.031,2.49),(.035,2.461),(.039,2.429)]],[.006,.007,.008,.009,.009,.009],cord,depth=.46)
        for k in range(8):
            y = 2.108 + k * .036
            x = .074 + .044 * (k / 7) ** 1.45
            for sign in (-1, 1):
                leaf = [(x, y), (x + .011 * sign, y + .013), (x + .018 * sign, y + .026)]
                embroidery.stroke([front(s * u, v, .0045) for u, v in leaf], [.0012, .0046, .001], look.gold * (1.06 if sign > 0 else .94), sides=5)
            if k in (1, 3, 5):
                embroidery.oval(front(s * (x + .016), y + .006, .005), (.0036, .0036, .0025), look.gold * 1.18, 6, 4)
        embroidery.stroke([front(s * (.074 + .044 * (k / 7) ** 1.45), 2.108 + k * .036, .0042) for k in range(8)],
                          .0018, look.gold * .90, sides=5)
        for i in range(10):
            x = s*(.009+.011*i)
            y = 2.58-.033*sin(i*.27)
            pearl.oval(front(x,y,.004),(.006,.006,.004),cream*.93,8,4)
    for k in range(3):
        pearl.oval(front(0,2.525-.072*k,.003),(.005,.006,.003),rgb("c9a283"),8,4)
    pearl.oval((0,2.634,.114),(.012,.012,.008),cord)
    for y in (2.283,2.186,2.086):
        for r,lift,color in [(.018,.006,look.coat*.49),(.014,.011,look.gold),(.006,.016,cream)]:
            buttons.oval(front(0,y,lift+(.008 if y<2.11 else 0)),(r,r,.006),color,12,6)
    return top, pearl, buttons, embroidery, *sleeves(look,cream), arms(look, rolled=True)


def sleeves(look, cream, *, lace=True):
    cuffs = Part("Gathered sleeves", binding="sleeves")
    trim = Part("Scalloped linen", binding="arm") if lace else None
    studs = Part("Cuff buttons", binding="studs")
    for s in (-1,1):
        def puff(p, color, a, i, s=s):
            outer = s * sin(a)
            roll = sin(6*a+i*.68)+.6*sin(3*a-i)
            gather = .005*roll if i<6 else .001*roll
            # Slope the cap into the torso. Keep the closing ring inside the shoulder.
            cap = min(1., max(0., (i-7)/4))
            slope = .009 * cap
            crown = max(0., 1. - abs(i-9.2)/2.2)
            pleat = sin(5*s*a+.4) + .45*cos(8*s*a-.3)
            radial = .0022 * crown * (.4 + .6*max(0., outer)) * pleat
            p.y += gather + .022*outer*max(0,1-i/7) - slope*outer
            p.x += (gather + radial)*sin(a)
            p.z += radial*cos(a)
            shade = 1 + .075*roll*(1 - .55*cap) + .045*crown*pleat
            return p, color*shade

        shell = [(2.001,.059,.067,.357*s,-.011,.68),(2.029,.079,.081,.35*s,-.012,.88),
                 (2.069,.093,.092,.335*s,-.016,1.12),(2.12,.086,.09,.323*s,-.016,1.04),
                 (2.165,.071,.08,.305*s,-.016,.9),(2.216,.066,.078,.287*s,-.012,1.),
                 (2.32,.075,.083,.263*s,-.006,1.06),(2.417,.08,.092,.244*s,.002,1.01),
                 (2.489,.081,.094,.23*s,.003,1.02),(2.531,.075,.087,.218*s,.003,1.06),
                 (2.566,.063,.08,.202*s,.003,1.08),(2.59,.049,.067,.182*s,.002,1.06),
                 (2.604,.02,.031,.146*s,.002,.99)]
        cuffs.loft(shell,look.coat,36,puff,"sleeve",mirror=s<0)
        def cuff(p, c, a, i, s=s):
            p.y += .022*s*sin(a)
            return p,c
        cuffs.loft([(1.943,.064,.067,.383*s,-.006,.67),(1.953,.066,.07,.38*s,-.006,1.12),
                    (2.012,.069,.077,.357*s,-.01,1.),(2.024,.069,.077,.353*s,-.012,.71)],
                   look.coat,32,cuff,"gaiter")
        if trim is not None:
            trim.loft([(1.911,.071,.072,.399*s,-.005,.9),(1.93,.069,.07,.39*s,-.005,1.),
                       (1.948,.061,.063,.382*s,-.006,.93)],cream,32,cuff)
            for i in range(12):
                a = tau*i/12
                trim.oval((.4*s+.066*sin(a),1.914+.022*s*sin(a),-.005+.066*cos(a)),
                           (.01,.008,.01),cream*.94,7,4)
        for i in range(2):
            x = .372+.014*i
            studs.oval((s*x,2.001-.032*i,.067),(.007,.008,.004),look.gold,10,5)
    return (cuffs, trim, studs) if trim is not None else (cuffs, studs)


def skirt(look):
    waistband = Part("Plum sash", "coat")
    pleats = Part("Fluted skirt", "coat", "skirt")
    thread = Part("Wheat border", binding="stitches")
    waistband.loft([(1.945,.246,.18,0,0,.7),(1.96,.246,.181,0,0,1.12),
                    (2.026,.225,.169,0,0,1.),(2.051,.222,.163,0,0,.8)],look.skirt,48,panel="canvas")
    # A narrow woven band seats the knot without dyeing the loose ribbons gold.
    waistband.loft([(1.951,.249,.186,0,0,.63),(1.963,.248,.185,0,0,1.3),
                    (1.997,.239,.181,0,0,1.14),(2.003,.236,.178,0,0,.75)],look.skirt,56,panel="strap")
    folds = look.pleat_count
    sections = [(.688,.465,.362,.48),(.642,.483,.383,.63),(.648,.49,.39,1.),
                (.674,.488,.389,1.1),(.72,.481,.382,.96),(.8,.47,.369,1.),
                (.91,.454,.355,1.09),(1.06,.432,.337,1.02),(1.22,.412,.311,1.),
                (1.39,.389,.286,1.08),(1.53,.371,.267,1.05),(1.68,.343,.239,1.),
                (1.795,.312,.219,1.),(1.904,.273,.197,.96),(1.984,.219,.156,.68)]

    def flute_ring(section, t):
        y, w, d, light = section
        row = []
        for j in range(folds*10):
            a = tau*j/(folds*10)
            ridge = cos(folds*a)
            r = (.015*ridge-.005*cos(2*folds*a))*(.2+.8*t)+.009*t*sin(3*a+3*t)
            a += .048*t+.012*sin(3*a+t)
            h = y + t*t*(.016*cos(5*a+.5)+.011*sin(2*a))
            shade = light*(1+.11*ridge+.075*sin(7*a+.5*t)-.043*cos(2*folds*a))
            row.append((((w+r)*sin(a),h,(d+r)*cos(a)-.008*t),look.skirt*shade))
        return row

    rows, _ = open_hem_skirt(pleats, sections, flute_ring)
    # Pin both tails along an actual pleat so the hem motion cannot
    # leave them behind when the player starts running.
    knot = (.146,1.989,.164)
    for s in (-1,1):
        bow = [knot,(.146+s*.034,1.983,.178-s*.021),(.146+s*.064,1.926,.166-s*.031),
               (.146+s*.037,1.924,.17-s*.021),knot]
        pleats.stroke(bow,[.009,.028,.023,.021,.01],look.skirt*1.38,depth=.45,sides=10,steps=4)
        guide = [knot]
        for i in range(len(rows)-2, 8+(s+1)//2, -1):
            x,y,z = rows[i][11+2*s][0]
            guide.append((x+.012,y,z+.024))
        pleats.stroke(guide,.014,look.skirt*1.37,depth=.41,sides=10,steps=3)
        thread.oval(guide[-1],(.009,.019,.009),look.gold,10,5)
    pleats.oval((.146,1.988,.178),(.02,.022,.015),look.skirt*1.55)
    for k in range(folds):
        def stitch(i, j, k=k):
            x, y, z = rows[i][(k * 10 + j) % (folds * 10)][0]
            return x * 1.009, y, z * 1.009

        # Upright wheat sheaf + golden seed bud + delicate connecting botanical vine arc across each pleat.
        thread.stroke([stitch(4, 0), stitch(5, 0), stitch(6, 0)], [.0022, .0018, .0012], look.gold * .96, sides=5)
        for s in (-1, 1):
            for i in (0, 1, 2):
                x, y, z = stitch(4, 0)
                tip = stitch(5, 2 * s)
                leaf = [(x + (tip[0] - x) * t, y + .022 * i + .044 * t, z + (tip[2] - z) * t) for t in (0, .38, .76)]
                thread.stroke(leaf, [.0012, .0075, .001], look.gold * (1.08 if s > 0 else .94), sides=6, steps=1)
        # Botanical vine garland linking adjacent pleat motifs + golden acorn/berry accent.
        vine = [stitch(4, 0), stitch(4, 3), stitch(4, 5), stitch(4, 7), stitch(4, 10)]
        thread.stroke([(vx, vy - .006 + .014 * sin(idx * .785), vz) for idx, (vx, vy, vz) in enumerate(vine)],
                      .0020, look.gold * .92, sides=5, steps=1)
        bx, by, bz = stitch(4, 5)
        thread.oval((bx, by + .010, bz), (.0065, .0085, .0065), look.gold * 1.18, 7, 4)
    return waistband, pleats, thread


def faire_set(look):
    calves = Part("Legs", "skin", "leg")
    for s in (-1,1):
        calves.loft([(y,w,w*1.13,s*look.stance*shift,z,v) for y,w,shift,z,v in [
            (.190,.050,1.,0,.79),(.34,.059,1.,-.01,1.),(.52,.069,.988,-.019,1.05),
            (.68,.085,.97,-.03,.96),(.79,.091,.95,-.025,.81),(.96,.078,.88,.004,.62),
            (1.06,.085,.86,.021,.63),(1.23,.105,.81,.006,.56),(1.54,.12,.76,-.01,.5),
            (1.79,.103,.64,-.016,.45)]],look.skin,24)
    return [*cardigan(look), *skirt(look), calves, *heels(look, BOW)]


def faire(look):
    cap, lengths, ribbon, pins = locks(look, skirt_ease=.096)
    return [cap, lengths, ribbon, *faire_set(look)], [(pins,)]
