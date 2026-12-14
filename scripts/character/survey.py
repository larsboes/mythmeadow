"""Kit’s survey clothes: checked waistcoat, cravat, field trousers and a map case."""

from dataclasses import replace
from math import cos, sin, sqrt, tau

import numpy as np

from detail import stroke
from figure import arms
from footwear import boots
from seed_faire import sleeves
from surface import Part, rgb, section_at
from trail import trousers


# Vest sections run from the double-pointed tails to the nape.
VEST = [
    (1.826,.294,.209,0,0,.79),(1.862,.293,.206,0,0,1.04),
    (1.949,.275,.196,0,0,1.),(2.027,.239,.174,0,0,.95),
    (2.095,.197,.153,0,0,.91),(2.171,.177,.142,0,.002,1.),
    (2.253,.183,.148,0,.005,1.05),(2.361,.214,.175,0,.017,1.03),
    (2.453,.224,.176,0,.021,1.08),(2.54,.244,.145,0,.009,1.1),
    (2.602,.199,.112,0,.002,1.),(2.653,.07,.08,0,.001,.95),
]


def checks(u, v):
    """Warp, weft, pinstripe weave, princess seams and contrast topstitching on Kit's waistcoat."""
    a = tau * (u - .5)
    x_dir = np.sin(a)
    x, y = 18 * tau * u, 12 * tau * v
    window = stroke(np.sin(.5 * x), .134) + stroke(np.sin(.5 * y), .142)
    stripe = stroke(np.sin(x - .36), .12) + stroke(np.sin(y - .34), .14)
    pinstripe = .034 * np.cos(u * tau * 44)
    princess = stroke(abs(x_dir) - .44, .016)
    p_stitch = stroke(abs(x_dir) - .405, .009) * np.clip(np.cos(v * tau * 48) * 2.5, 0., 1.)
    hem_stitch = stroke(v - .915, .008) * np.clip(np.cos(u * tau * 54) * 2.5, 0., 1.)
    waist_cinch = .16 * stroke(v - .54, .036)
    cloth = (1 + .062 * np.sin(x) * np.sin(y) + .025 * np.sin(92 * x + 15 * y) + pinstripe
             - .19 * window - .26 * princess - waist_cinch)
    return cloth[..., None] + (stripe[..., None] * [.13, .14, .12]
                               + (p_stitch + hem_stitch)[..., None] * [.28, .26, .22])


def front(x, y, lift=0):
    w,d,_,z,_ = section_at(VEST,y)
    return x,y,z+d*sqrt(max(0.,1-(x/w)**2))+lift


def back(x, y, lift=0):
    w,d,_,z,_ = section_at(VEST,y)
    return x,y,z-d*sqrt(max(0.,1-(x/w)**2))-lift


def vest(look):
    wool = Part("Checked waistcoat","coat","vest")
    braid = Part("Wine piping", binding="sprigs")
    brass = Part("Vest buttons", binding="clasp")
    silk = Part("Linen and cravat")
    trim, claret = rgb("c28159"), rgb("903039")
    def hem(p,c,a,i):
        if i < 3:
            p.y += .093*abs(abs(sin(a))-.52)*max(0,1-i*.5)
        return p,c
    wool.loft(VEST,look.coat,64,hem,"shirt")
    for s in (-1,1):
        # The lapels sit on the rounded vest. Their notches turn out from the tie.
        rows = []
        for y, inner, outer in [(2.352,.001,.008),(2.443,.043,.091),(2.521,.084,.162),
                                (2.545,.092,.127),(2.558,.096,.155),(2.61,.086,.117)]:
            rows.append([(front(s*(inner+(outer-inner)*i/10),y,.009+.006*sin(i*.314)),
                          look.coat*(1.12+.14*cos(i*.314))) for i in range(11)][::s])
        wool.patch(rows)
        braid.stroke([row[0 if s==1 else -1][0] for row in rows],.0026,trim,steps=1)
        for k in range(2):
            x = s*(.135+.035*k)
            y = 2.118-.111*k
            wool.stroke([front(x+s*d,y-.22*d,.014) for d in (-.046,0,.046)],
                        [.008,.013,.009],look.coat*1.22,depth=.46)
            brass.oval(front(x,y,.022),(.009,.009,.005),look.gold,9,5)
        # Starched collar points, the undershirt and a knotted silk tie.
        panel = []
        for y, inner, outer in [(2.365,.001,.002),(2.46,.001,.052),(2.55,.001,.09),(2.622,.001,.081)]:
            panel.append([(front(s*(inner+(outer-inner)*i/10),y,.005),look.skirt) for i in range(11)][::s])
        silk.patch(panel)
        silk.stroke([(s*.065,2.658,.05),(s*.058,2.62,.104),(s*.061,2.538,.157)],
                    [.013,.039,.001],look.skirt*1.08,depth=.29,steps=5)
        braid.stroke([front(s*.014,y,.005) for y in (1.89,1.96,2.046,2.17,2.25,2.35)],.002,trim*.82)
        # Double-breasted brass waistcoat buttons (two crisp rows matching the tailored vest) + lapel brooch.
        for k in range(4):
            y = 2.312 - k * .088
            bx = s * .054
            brass.oval(front(bx, y, .011), (.0145, .0145, .0065), look.gold, 12, 6)
            brass.oval(front(bx - s * .002, y + .003, .017), (.005, .005, .0025), look.gold * 1.36, 8, 4)
        # Crisp contrast piping along the outer lapel edge and pocket welt.
        braid.stroke([row[-1 if s == 1 else 0][0] for row in rows], .0024, trim * 1.05, steps=1)
    # Gold botanical leaf brooch on the left lapel.
    brass.stroke([front(.092, 2.468, .016), front(.110, 2.495, .017), front(.124, 2.522, .016)],
                 [.003, .006, .003], look.gold * 1.12, depth=.5, sides=6, steps=2)
    brass.oval(front(.112, 2.496, .019), (.007, .011, .004), look.gold * 1.24, 8, 4)
    silk.loft([(2.605,.081,.099,0,.006,.84),(2.652,.074,.092,0,.005,1.),
               (2.677,.071,.089,0,.006,1.13)], look.skirt,36)
    silk.stroke([front(0,y,.024) for y in (2.354,2.452,2.53,2.585)],
                [.003,.041,.024,.012],claret,depth=.34,steps=6)
    silk.oval((0,2.595,.149),(.032,.032,.022),claret*1.16)
    return wool, braid, brass, silk


def map_case(look):
    hide = rgb("854a37")
    strap = Part("Diagonal harness")
    case = Part("Leather map case",binding="case")
    guide = [(-.146,2.6,-.084),(-.143,2.646,.004),(-.146,2.607,.084),
             *[front(x,y,.015) for x,y in [(-.111,2.534),(-.063,2.457),(.004,2.376),
                (.069,2.258),(.131,2.158),(.193,2.05),(.241,1.961)]],(.278,1.911,.07)]
    strap.stroke(guide,.027,hide*.57,depth=.36,steps=4)
    strap.stroke([(x,y,z+.005) for x,y,z in guide],.021,hide,depth=.32,steps=4,panel="strap")
    bx, by, bz = front(-.055, 2.458, .029)
    strap.stroke([(bx-.028,by+.002,bz),(bx+.028,by+.036,bz+.002),(bx+.049,by-.002,bz+.006),
                  (bx-.007,by-.036,bz+.006),(bx-.028,by+.002,bz)],.005,look.gold,steps=1)
    strap.stroke([(-.146,2.6,-.084),
                  *[back(x,y,.012) for x,y in [(-.096,2.5),(.011,2.34),(.1,2.19),
                     (.169,2.049),(.228,1.924)]],(.28,1.87,.045)],.023,hide,depth=.42,panel="strap")
    case.loft([(y,w,d,.287,.094,v) for y,w,d,v in [
        (1.566,.046,.069,.72),(1.587,.058,.086,1.),(1.823,.059,.089,.92),
        (1.844,.064,.094,.72),(1.865,.065,.094,1.15),(1.941,.059,.086,1.04),
        (1.954,.048,.077,.79)]],hide,24,panel="leather")
    for x in (.265,.309):
        case.stroke([(x,1.947,.17),(x,1.862,.19),(x,1.796,.184)],.008,hide*.71,depth=.52)
        case.oval((x,1.843,.195),(.009,.012,.005),look.gold,9,5)
    return strap,case


def laced(pair,trim,x,s,look,dark):
    pair.loft([(h,w,d,x,0,v) for h,w,d,v in [
        (.21,.076,.094,.84),(.273,.079,.094,1.),(.35,.076,.092,.89),(.53,.093,.104,1.15),
        (.647,.099,.112,.95),(.66,.107,.116,1.17),(.693,.104,.116,.86)]],dark,28,panel="leather")
    for i in range(9):
        y = .253+.044*i
        for sign in (-1,1):
            guide = []
            for t in (0,.5,1.):
                h = y+.044*t
                dx = sign*.037*(1-2*t)
                guide.append((x+dx,h,.103+.068*(h-.32)-.009*abs(1-2*t)))
            trim.stroke(guide,.0036,look.gold*.79,steps=2)
            trim.oval(guide[0],(.006,.006,.004),look.gold,7,4)


def survey(look):
    from mapmaker import millinery
    linen = replace(look,coat=look.skirt)
    pants, _, _ = trousers(look,knee_pads=False,cargo_pockets=True)
    # Crisp rolled trouser cuff bands resting neatly above her tall laced boots.
    for s in (-1, 1):
        x = s * look.stance
        pants.loft([
            (.672, .102, .112, x, .001, .78), (.684, .109, .118, x, .001, 1.08),
            (.714, .108, .117, x, .001, 1.04), (.726, .101, .111, x, .001, .80),
        ], look.trousers * 1.06, 28, panel="leg", mirror=s < 0)
    return [*millinery(look), *vest(look), *sleeves(linen,look.skirt,lace=False), arms(look,rolled=True),
            *map_case(look),pants,*boots(look,laced,"773e30",style="oxford")], []
