"""Fittings for the Promenade set, separate from the blouse and skirt."""

from dataclasses import replace
from math import cos, sin, tau

from heels import LACE, heels
from surface import Part, rgb


def walking_boots(look):
    """Match the removable riding shafts with a low lace-up boot."""
    return heels(replace(look, boots=rgb("352c37")), LACE)


def legs(look):
    thighs = Part("Thighs", "skin", "leg")
    stockings = Part("Ribbed stockings", binding="stocking")
    shafts = Part("Tall riding boots", binding="shaft")
    for side in (-1, 1):
        x = look.stance*side
        thighs.loft([(y,w,d,offset*x,z,v) for y,w,d,offset,z,v in [
            (1.186,.088,.097,.823,.008,.7),(1.252,.103,.119,.8,.006,.91),
            (1.302,.112,.127,.795,.003,1.08),(1.391,.12,.134,.782,-.003,.94),
            (1.472,.126,.14,.77,-.009,.72),(1.592,.132,.143,.752,-.014,.66),
            (1.736,.129,.124,.697,-.017,.63),(1.825,.099,.106,.61,-.015,.58)]], look.skin, 28)
        calf = [(.204,.050,.056,1.,0,.69),(.284,.054,.062,1.,0,.79),(.344,.058,.067,1.,-.006,1.),
                (.415,.061,.071,.995,-.012,1.04),(.537,.071,.082,.987,-.021,1.05),
                (.682,.087,.102,.976,-.031,1.08),(.784,.093,.106,.958,-.025,1.14),
                (.861,.088,.094,.92,-.017,1.),(.966,.077,.089,.88,.004,.92),
                (1.014,.078,.097,.871,.013,1.07),(1.055,.084,.103,.86,.021,1.19),
                (1.095,.084,.1,.847,.018,1.06),(1.148,.091,.11,.828,.012,1.),
                (1.225,.106,.123,.815,.007,1.16),(1.252,.108,.125,.801,.006,1.04)]
        for part, dye, ease, panel in [(stockings, rgb("46414c"),0,"sleeve"), (shafts, rgb("352c37"),.012,"leather")]:
            # The stocking and removable shaft both tuck into the same short boot.
            rows = []
            for y, w, d, offset, z, v in calf:
                extra = ease * min(1., max(0., (y - .26) / .20))
                rows.append((y, w + extra, d + extra, offset*x, z, v))
            part.loft(rows, dye, 28, panel=panel)
            part.loft([(y,w+ease,w+.017+ease,.803*x,.006,v) for y,w,v in [
                (1.207,.105,.63),(1.213,.111,1.02),(1.243,.112,.94),(1.25,.114,1.32),
                (1.257,.113,.91),(1.26,.105,.66)]], dye, 28, panel="canvas")
            if part is shafts:
                shafts.stroke([(cx+side*w,y,z) for y,w,_,cx,z,_ in rows], .003, rgb("8e634b"))
        shafts.oval((x*.803+side*.124,1.231,.008),(.005,.011,.012), look.gold, 8, 4)
    return thighs, stockings, shafts


def boater(look):
    hat = Part("Straw boater and folded shades", binding="hat")
    straw, lining = rgb("e6b874"), rgb("714436")

    def tilt(p, color, a, i):
        p.y += .079*p.x - .028*p.z
        if i < 5:
            p.y += .007*sin(a*3+.4)
        return p, color

    # Fit the low side of the tilted brim over the swept fringe. The band
    # follows the crown ellipse; the thinner outer welt follows the brim.
    hat.loft([(3.067,.230,.232,0,-.015,.55),(3.069,.305,.296,0,-.015,.72),
              (3.076,.311,.299,0,-.015,.96),(3.083,.309,.298,0,-.015,1.09),
              (3.093,.228,.230,0,-.015,.96),(3.11,.221,.224,0,-.015,.87),
              (3.208,.201,.202,0,-.015,1.12),(3.224,.187,.186,0,-.015,1.2),
              (3.226,.163,.162,0,-.015,.97)], straw, 56, tilt, "gaiter")
    for h, w, d, radius, tint, brim in (
        (3.116, .223, .226, .022, rgb("a64134"), False),
        (3.140, .216, .219, .003, lining, False),
        (3.076, .311, .299, .003, lining, True),
    ):
        edge = []
        for i in range(57):
            a = tau*i/56
            x, z = w*sin(a), d*cos(a)-.015
            y = h+.079*x-.028*z+(.007*sin(a*3+.4) if brim else 0)
            edge.append((x, y, z))
        hat.stroke(edge, radius, tint, sides=8, depth=.25)
    for s in (-1, 1):
        x, y = s*.066, 3.149+s*.006
        for z, r, shade in [(.208,.058,lining),(.213,.054,rgb("fff2ca")),(.220,.044,rgb("2f3540"))]:
            hat.oval((x,y,z),(r,.87*r,.009),shade,24,12)
        hat.stroke([(x-.026,y+.007,.228),(x-.013,y+.021,.23),(x+.012,y+.026,.229)],
                   [.001,.005,.001], rgb("9cadb2"))
        hat.stroke([(s*.113,y+.01,.21),(s*.177,y+.009,.148),(s*.214,y,.044)],.007,lining)
    hat.stroke([(-.018,3.151,.219),(0,3.159,.227),(.018,3.155,.219)], .006, straw)
    return hat


def crossbody(look, leather="a04048", *, inset=0., shoulder=0., loose=False):
    bag = Part("Crossbody bag", binding="bag")
    berry, welt, brass = rgb(leather), rgb("582732"), look.gold*.94
    strap = [(.329,1.764,.231),(.259,1.876,.19),(.176,1.95,.189),(.072,2.032,.181),
             (.015,2.152,.143),(-.057,2.344,.194),(-.124,2.48,.181),(-.162+shoulder,2.581,.128),
             (-.164+shoulder,2.608+shoulder*.5,.006),(-.149+shoulder,2.592,-.092),(-.103,2.461,-.151),(.011,2.271,-.141),
             (.161,2.036,-.144),(.217,1.974,-.127),(.281,1.914,-.091),(.334,1.844,.025),(.37,1.761,.172)]
    if loose:
        # Bring the return strap around the hip below the widest part of a fuller forearm.
        drop = .18 * max(0., look.trunk_width)
        strap[13:16] = [(.233, 1.974, -.145), (.301, 1.914-drop, -.112), (.345, 1.844-drop, .025)]
        strap = [(x, y, z+extra) for (x, y, z), extra in zip(strap, (
            0., .015, .008, .013, .023, .008, .016, .018, 0., -.019, -.016, -.022, -.012, -.012, 0., 0., 0.,
        ), strict=True)]
    bag.stroke(strap, .016, welt, depth=.36, sides=10)
    bag.stroke([(x,y,z+(.004 if i < 8 else -.004)) for i,(x,y,z) in enumerate(strap)],
               .013, berry*1.17, depth=.29, panel="strap")
    # The keeper wraps around the diagonal strap just below the shoulder.
    if not loose:
        bag.stroke([(-.109, 2.464, .191), (-.138, 2.450, .192), (-.123, 2.419, .197),
                    (-.094, 2.433, .196), (-.109, 2.464, .191)], .0034, brass, sides=6, steps=1)
    # Turn the long edge along the hip and rest the flat back on the skirt.
    def turn(p, color, a, i):
        dx, dz = p.x-.349, p.z-.226
        p.x = .349+.60*dx+.80*dz
        p.z = .226-.80*dx+.60*dz
        return p, color
    bag.loft([(1.56,.068,.035,.349,.226,.63),(1.58,.116,.048,.349,.226,.84),
              (1.614,.12,.056,.349,.226,1.09),(1.727,.111,.05,.349,.226,1.),
              (1.785,.083,.034,.349,.226,.74)], berry, 24, turn, "pocket")
    bag.loft([(1.668,.114,.056,.349,.226,.59),(1.678,.12,.061,.349,.226,1.13),
              (1.749,.113,.054,.349,.226,1.21),(1.791,.08,.037,.349,.226,.97)], berry, 24, turn, "leather")
    bag.stroke([(.318,1.707,.325),(.356,1.68,.314),(.398,1.674,.264),(.421,1.683,.209),
                (.427,1.705,.16)],.004,welt)
    bag.stroke([(.319, 1.721, .327), (.353, 1.694, .318), (.4, 1.69, .266),
                (.424, 1.697, .208), (.429, 1.716, .165)], .0019, berry*1.52, sides=5)
    bag.oval((.398, 1.673, .268), (.016, .021, .014), welt)
    bag.oval((.403, 1.673, .272), (.014, .017, .012), brass)
    bag.oval((.411, 1.677, .277), (.006, .006, .005), brass*1.36)
    # Cropped trousers leave less volume under the pouch than a flared skirt.
    if inset:
        bag.points = [(x, y + inset*min(1., max(0., (1.94-z)/.16)), z) for x, y, z in bag.points]
    return bag
